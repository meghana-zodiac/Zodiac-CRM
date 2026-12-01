-- Keep invoker row security; narrow scans and cache request-constant identity checks.
alter policy "Calendar row identity" on public.activities
 using (calendar_user_id is null or calendar_user_id=(select auth.uid()) or exists(
  select 1 from public.bd_team_members where id=(select auth.uid()) and active and access_status='approved' and access_role='primary_admin'))
 with check (calendar_user_id is null or calendar_user_id=(select auth.uid()) or exists(
  select 1 from public.bd_team_members where id=(select auth.uid()) and active and access_status='approved' and access_role='primary_admin'));

create index activities_connected_performance on public.activities(owner_name,(service_details->>'call_log_id'))
 where activity_type='Call' and lower(service_details->>'outcome') in ('connected','connected to hr','connected to receptionist');
create index activities_held_performance on public.activities(owner_name,meeting_held_on,due_date)
 where activity_type='Meeting' and status='Completed' and coalesce(meeting_outcome,'Held')='Held';
create index call_logs_performance_date on public.call_logs(created_at,rep_name);
create index accounts_onboarding_performance on public.accounts(owner_name,onboarded_on) where onboarded_on is not null;
create index leads_converted_account_id_idx on public.leads(converted_account_id) where converted_account_id is not null;

create or replace function public.performance_auto_counts(p_start date,p_end date)
returns table(owner_name text,event_date date,metrics jsonb)
language plpgsql stable security invoker set search_path='' as $$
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
   a.service_details->>'is_follow_up'='true' as is_follow_up
  from public.activities a
  where a.activity_type='Call'
    and lower(a.service_details->>'outcome') in ('connected','connected to hr','connected to receptionist')
 ), connected_calls as materialized (
  select c.rep_name,c.report_date,c.id,bool_or(a.is_follow_up) as is_follow_up
  from connected_updates a join calls c on c.id::text=a.call_log_id and c.rep_name=a.owner_name
  group by 1,2,3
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
  select s.owner_name,s.shared_on,'proposals_shared',count(distinct lower(regexp_replace(a.name,'[^a-zA-Z0-9]','','g')))
  from public.proposal_shares s join public.accounts a on a.id=s.account_id
  where s.shared_on between p_start and p_end group by 1,2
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
end $$;
revoke all on function public.performance_auto_counts(date,date) from public,anon;
grant execute on function public.performance_auto_counts(date,date) to authenticated;
