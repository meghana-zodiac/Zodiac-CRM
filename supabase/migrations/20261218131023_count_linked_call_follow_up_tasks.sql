-- Count a dated follow-up saved in Tasks when it is linked to a recorded call.
CREATE OR REPLACE FUNCTION public.performance_auto_counts(p_start date, p_end date)
 RETURNS TABLE(owner_name text, event_date date, metrics jsonb)
 LANGUAGE plpgsql
 STABLE
 SECURITY INVOKER
 SET search_path TO ''
AS $function$
begin
 if not private.crm_access_approved() then raise exception 'Approved device access required' using errcode='42501';end if;
 if p_start is null or p_end is null or p_end<p_start or p_end-p_start>370 then raise exception 'Choose a range of at most one financial year';end if;
 return query
 with members as materialized (
  select m.display_name,m.email from public.bd_team_members m where m.active and m.access_status='approved'
 ), calls as materialized (
  select c.id,c.rep_name,(c.created_at at time zone 'Asia/Kolkata')::date as report_date
  from public.call_logs c
  where c.created_at >= (p_start::timestamp at time zone 'Asia/Kolkata')
    and c.created_at < ((p_end+1)::timestamp at time zone 'Asia/Kolkata')
 ), connected_updates as materialized (
  select a.owner_name,a.service_details->>'call_log_id' as call_log_id,
   a.service_details->>'is_follow_up'='true' as is_follow_up,
   lower(btrim(a.service_details->>'outcome')) = 'no response' as is_no_response
  from public.activities a
  where a.activity_type='Call'
    and (
      nullif(btrim(a.service_details->>'outcome'), '') is not null
      or nullif(btrim(a.notes), '') is not null
      or a.service_details->>'is_follow_up'='true'
      or coalesce(lower(btrim(a.service_details->>'next_action')), '') not in ('', 'call again')
      or coalesce(lower(btrim(a.service_details->>'priority')), '') not in ('', 'medium')
      or nullif(btrim(a.service_details->>'follow_up_at'), '') is not null
    )
  union all
  select t.owner_name,t.service_details->>'call_log_id',false,false
  from public.activities t
  where t.activity_type='Task'
    and t.service_details->>'source'='Call follow-up'
    and nullif(t.service_details->>'call_log_id','') is not null
    and t.due_date is not null
 ), connected_calls as materialized (
  select c.rep_name,c.report_date,c.id,bool_or(a.is_follow_up) as is_follow_up
  from calls c join connected_updates a on c.id::text=a.call_log_id and c.rep_name=a.owner_name
  group by 1,2,3
  having not bool_or(coalesce(a.is_no_response, false))
 ), proposal_events as materialized (
  select s.owner_name,s.shared_on as report_date,
    lower(regexp_replace(a.name,'[^a-zA-Z0-9]','','g')) as company_key
  from public.proposal_shares s join public.accounts a on a.id=s.account_id
  where s.shared_on between p_start and p_end
  union all
  select e.owner_name,(e.due_date at time zone 'Asia/Kolkata')::date,
    lower(regexp_replace(coalesce(a.name,ca.name,l.company_name,e.service_details->>'recipient'),'[^a-zA-Z0-9]','','g'))
  from public.activities e
  left join public.accounts a on e.related_to_type='Client' and a.id=e.related_to_id
  left join public.contacts c on e.related_to_type='Client Contact' and c.id=e.related_to_id
  left join public.accounts ca on ca.id=c.account_id
  left join public.leads l on e.related_to_type in ('Lead','Corporate Lead') and l.id=e.related_to_id
  where e.activity_type='Task' and e.status='Completed'
    and e.service_details->>'source'='CRM email confirmed'
    and e.due_date >= (p_start::timestamp at time zone 'Asia/Kolkata')
    and e.due_date < ((p_end+1)::timestamp at time zone 'Asia/Kolkata')
 ), values_flat as (
  select m.display_name as owner_label,d::date as report_date,k.field as metric_name,0::bigint as metric_count
  from members m
  cross join generate_series(greatest(p_start,'2026-11-30'::date),least(p_end,(now() at time zone 'Asia/Kolkata')::date),'1 day'::interval) d
  cross join unnest(array['actual_leads','calls_made','calls_connected','follow_up_calls_connected','proposals_shared','vc_meetings','f2f_meetings','clients_onboarded']) k(field)
  union all
  select l.owner_name,(l.created_at at time zone 'Asia/Kolkata')::date,'actual_leads',count(*)
  from public.leads l where not l.performance_imported
   and l.created_at >= (p_start::timestamp at time zone 'Asia/Kolkata')
   and l.created_at < ((p_end+1)::timestamp at time zone 'Asia/Kolkata') group by 1,2
  union all select c.rep_name,c.report_date,'calls_made',count(*) from calls c group by 1,2
  union all select c.rep_name,c.report_date,'calls_connected',count(*) from connected_calls c group by 1,2
  union all select c.rep_name,c.report_date,'follow_up_calls_connected',count(*) from connected_calls c where c.is_follow_up group by 1,2
  union all
  select e.owner_name,e.report_date,'proposals_shared',count(distinct e.company_key)
  from proposal_events e group by 1,2
  union all
  select a.owner_name,a.onboarded_on,'clients_onboarded',count(*)
  from (select x.owner_name,min(x.onboarded_on) onboarded_on from public.accounts x where x.onboarded_on is not null
   group by x.owner_name,lower(regexp_replace(x.name,'[^a-zA-Z0-9]','','g'))) a
  where a.onboarded_on between p_start and p_end group by 1,2
  union all
  select a.owner_name,coalesce(a.meeting_held_on,(a.due_date at time zone 'Asia/Kolkata')::date),
   case when coalesce(a.meeting_mode,a.service_details->>'mode') in ('virtual','vc','online') then 'vc_meetings' else 'f2f_meetings' end,count(*)
  from public.activities a
  where a.activity_type='Meeting' and a.status='Completed' and coalesce(a.meeting_outcome,'Held')='Held'
   and (a.calendar_event_id is null or a.meeting_outcome='Held')
   and coalesce(a.meeting_held_on,(a.due_date at time zone 'Asia/Kolkata')::date)<=(now() at time zone 'Asia/Kolkata')::date
   and coalesce(a.meeting_mode,a.service_details->>'mode') in ('virtual','vc','online','in_person','f2f')
   and coalesce(a.meeting_held_on,(a.due_date at time zone 'Asia/Kolkata')::date) between p_start and p_end group by 1,2,3
 ), owner_labels as materialized (
  -- Resolve each distinct label once; member visibility is still governed by RLS.
  select labels.owner_label,coalesce((select m.display_name from members m
   where lower(btrim(labels.owner_label)) in (lower(btrim(m.display_name)),lower(btrim(m.email)))
    or lower(btrim(m.display_name))='nuzhat k' and lower(btrim(labels.owner_label))='nuzhat'
   limit 1),labels.owner_label) as canonical_owner
  from (select distinct v.owner_label from values_flat v where v.owner_label is not null) labels
 ), per_field as (
  select o.canonical_owner,v.report_date,v.metric_name,max(v.metric_count) as metric_count
  from values_flat v join owner_labels o on o.owner_label=v.owner_label group by 1,2,3
 )
 select f.canonical_owner,f.report_date,jsonb_object_agg(f.metric_name,f.metric_count)
 from per_field f group by 1,2;
end $function$;
