-- New CRM automation is separate from the imported/manual performance history.
alter table public.leads add column performance_imported boolean not null default false;
-- Existing datasets predate this automation. Do not reinterpret a bulk upload as today's prospecting.
update public.leads set performance_imported=true;
alter table public.leads add column converted_account_id uuid references public.accounts(id) on delete set null;
alter table public.accounts add column onboarded_on date;
alter table public.activities add column calendar_event_id text;
alter table public.activities add column calendar_user_id uuid references auth.users(id);
alter table public.activities add column meeting_outcome text check(meeting_outcome in ('Scheduled','Held','Cancelled','Rescheduled'));
alter table public.activities add column meeting_mode text check(meeting_mode in ('virtual','in_person'));
alter table public.activities add column meeting_held_on date;
create unique index activities_calendar_instance_unique on public.activities(calendar_user_id,calendar_event_id) where calendar_event_id is not null;
create policy "Converted client must be accessible" on public.leads as restrictive for all to authenticated using (converted_account_id is null or exists(select 1 from public.accounts a where a.id=converted_account_id)) with check (converted_account_id is null or exists(select 1 from public.accounts a where a.id=converted_account_id));
create policy "Calendar row identity" on public.activities as restrictive for all to authenticated using (calendar_user_id is null or calendar_user_id=auth.uid() or exists(select 1 from public.bd_team_members where id=auth.uid() and active and access_status='approved' and access_role='primary_admin')) with check (calendar_user_id is null or calendar_user_id=auth.uid() or exists(select 1 from public.bd_team_members where id=auth.uid() and active and access_status='approved' and access_role='primary_admin'));

create table public.proposal_shares(
 id uuid primary key default gen_random_uuid(),account_id uuid not null references public.accounts(id) on delete cascade,
 owner_name text not null,shared_on date not null,source text not null check(source in ('notes','confirmed')),
 created_at timestamptz not null default now(),unique(account_id,shared_on)
);
alter table public.proposal_shares enable row level security;
grant select,insert,update,delete on public.proposal_shares to authenticated;
create policy "Proposal owner read" on public.proposal_shares for select to authenticated using(private.crm_owner_access(owner_name));
create policy "Proposal owner write" on public.proposal_shares for all to authenticated using(private.crm_owner_access(owner_name) and exists(select 1 from public.accounts a where a.id=account_id and a.owner_name=proposal_shares.owner_name)) with check(private.crm_owner_access(owner_name) and exists(select 1 from public.accounts a where a.id=account_id and a.owner_name=proposal_shares.owner_name));
create index proposal_shares_owner_date on public.proposal_shares(owner_name,shared_on);

create or replace function private.proposal_dates(remarks text) returns setof date language plpgsql immutable security invoker set search_path='' as $$
declare clause text; m text[]; d date; begin
 for clause in select regexp_split_to_table(coalesce(remarks,''),E'[\\n;]+') loop
  -- Explicit affirmative phrases only. Intentions/negations must not become sent proposals.
  if clause ~* '(^|[[:space:]])(no|not|never)[[:space:]]+(a[[:space:]]+)?proposal' then continue;end if;
  for m in select regexp_matches(clause,'\mproposal[[:space:]]+(?:has[[:space:]]+been[[:space:]]+)?(?:sent|shared)[[:space:]]+(?:(?:as[[:space:]]+on|on|dated)[[:space:]]+)?([0-9]{1,2})[./-]([0-9]{1,2})[./-]([0-9]{4})','gi') loop
   begin d:=make_date(m[3]::int,m[2]::int,m[1]::int);return next d;exception when datetime_field_overflow then null;end;
  end loop;
 end loop;
end $$;
revoke all on function private.proposal_dates(text) from public,anon;
grant execute on function private.proposal_dates(text) to authenticated;
create or replace function private.capture_proposal_history() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='UPDATE' and new.notes is not distinct from old.notes then return new;end if;
 delete from public.proposal_shares where account_id=new.id and source='notes';
 if new.owner_name is not null then
  insert into public.proposal_shares(account_id,owner_name,shared_on,source)
   select distinct new.id,new.owner_name,d,'notes' from private.proposal_dates(new.notes) d
   where d<=(now() at time zone 'Asia/Kolkata')::date on conflict(account_id,shared_on) do nothing;
 end if;return new;
end $$;
revoke all on function private.capture_proposal_history() from public,anon;grant execute on function private.capture_proposal_history() to authenticated;
create trigger capture_proposal_history after insert or update of notes on public.accounts for each row execute function private.capture_proposal_history();
-- Backfill on the date written in the remarks, never the import date.
insert into public.proposal_shares(account_id,owner_name,shared_on,source)
 select distinct a.id,a.owner_name,d,'notes' from public.accounts a cross join lateral private.proposal_dates(a.notes) d where a.owner_name is not null and d<=(now() at time zone 'Asia/Kolkata')::date on conflict do nothing;

create or replace function public.record_proposal_share(p_account uuid,p_date date) returns void language plpgsql security invoker set search_path='' as $$
declare a public.accounts;begin
 if not private.crm_access_approved() then raise exception 'Approved device access required' using errcode='42501';end if;
 select * into strict a from public.accounts where id=p_account;
 if a.owner_name is null or p_date is null or p_date>(now() at time zone 'Asia/Kolkata')::date then raise exception 'Choose a valid date and assigned client';end if;
 insert into public.proposal_shares(account_id,owner_name,shared_on,source) values(a.id,a.owner_name,p_date,'confirmed') on conflict(account_id,shared_on) do update set source='confirmed';
end $$;
revoke all on function public.record_proposal_share(uuid,date) from public,anon;grant execute on function public.record_proposal_share(uuid,date) to authenticated;

create or replace function public.convert_lead_to_client(p_lead uuid,p_onboarded date) returns uuid language plpgsql security invoker set search_path='' as $$
declare l public.leads;a public.accounts;c public.leads; contact_id uuid;begin
 if not private.crm_access_approved() then raise exception 'Approved device access required' using errcode='42501';end if;
 if p_onboarded is null or p_onboarded>(now() at time zone 'Asia/Kolkata')::date then raise exception 'Choose a confirmed onboarding date';end if;
 select * into strict l from public.leads where id=p_lead for update;
 if l.owner_name is null then raise exception 'Assign a BD owner first';end if;
 perform pg_advisory_xact_lock(hashtextextended(lower(btrim(l.company_name))||'|'||lower(l.owner_name),0));
 if l.converted_account_id is not null then return l.converted_account_id;end if;
 if (select count(*) from public.accounts where lower(btrim(name))=lower(btrim(l.company_name)) and owner_name=l.owner_name)>1 then raise exception 'More than one matching client exists. Review Clients first.';end if;
 select * into a from public.accounts where lower(btrim(name))=lower(btrim(l.company_name)) and owner_name=l.owner_name for update;
 if not found then
  insert into public.accounts(name,owner_name,industry,city,phone,phone_2,landline,notes,onboarded_on)
   values(l.company_name,l.owner_name,l.industry,l.city,l.phone,l.phone_2,l.landline,l.notes,p_onboarded) returning * into a;
 elsif a.onboarded_on is null then update public.accounts set onboarded_on=p_onboarded where id=a.id;end if;
 for c in select * from public.leads where owner_name=l.owner_name and lower(btrim(company_name))=lower(btrim(l.company_name)) loop
  if nullif(btrim(c.contact_name),'') is not null and not exists(select 1 from public.contacts where account_id=a.id and (lower(btrim(concat_ws(' ',first_name,last_name)))=lower(btrim(c.contact_name)) or (c.email is not null and lower(email)=lower(c.email)))) then
   insert into public.contacts(account_id,owner_name,last_name,title,phone,phone_2,landline,email,email_addresses)
    values(a.id,a.owner_name,c.contact_name,c.designation,c.phone,c.phone_2,c.landline,c.email,case when c.email is null then '{}'::text[] else array[c.email] end);
  end if;
 end loop;
 update public.leads set converted_account_id=a.id,status='Converted' where owner_name=l.owner_name and lower(btrim(company_name))=lower(btrim(l.company_name));
 return a.id;
end $$;
revoke all on function public.convert_lead_to_client(uuid,date) from public,anon;grant execute on function public.convert_lead_to_client(uuid,date) to authenticated;

create or replace function public.performance_access() returns boolean language sql stable security invoker set search_path='' as $$select auth.uid() is not null and private.crm_access_approved()$$;
revoke all on function public.performance_access() from public,anon;grant execute on function public.performance_access() to authenticated;

create or replace function private.performance_owner_label(label text) returns text language sql stable security invoker set search_path='' as $$
 select coalesce((select m.display_name from public.bd_team_members m where m.active and m.access_status='approved' and (lower(btrim(label)) in (lower(btrim(m.display_name)),lower(btrim(m.email))) or lower(btrim(m.display_name))='nuzhat k' and lower(btrim(label))='nuzhat') limit 1),label)
$$;
revoke all on function private.performance_owner_label(text) from public,anon;grant execute on function private.performance_owner_label(text) to authenticated;
create or replace function public.performance_auto_counts(p_start date,p_end date)
returns table(owner_name text,event_date date,metrics jsonb) language plpgsql stable security invoker set search_path='' as $$
begin
 if not private.crm_access_approved() then raise exception 'Approved device access required' using errcode='42501';end if;
 if p_start is null or p_end is null or p_end<p_start or p_end-p_start>370 then raise exception 'Choose a range of at most one financial year';end if;
 return query with values_flat as (
  select m.display_name as owner_label,d::date as report_date,k.field as metric_name,0::bigint as metric_count from public.bd_team_members m cross join generate_series(greatest(p_start,'2026-11-30'::date),least(p_end,(now() at time zone 'Asia/Kolkata')::date),'1 day'::interval) d cross join unnest(array['actual_leads','calls_made','calls_connected','follow_up_calls_connected','proposals_shared','vc_meetings','f2f_meetings','clients_onboarded']) k(field) where m.active and m.access_status='approved'
  union all select l.owner_name,(l.created_at at time zone 'Asia/Kolkata')::date,'actual_leads',count(*) from public.leads l where not l.performance_imported and (l.created_at at time zone 'Asia/Kolkata')::date between p_start and p_end group by 1,2
  union all select c.rep_name,(c.created_at at time zone 'Asia/Kolkata')::date,'calls_made',count(*) from public.call_logs c where (c.created_at at time zone 'Asia/Kolkata')::date between p_start and p_end group by 1,2
  union all select a.owner_name,(c.created_at at time zone 'Asia/Kolkata')::date,'calls_connected',count(distinct c.id) from public.activities a join public.call_logs c on c.id::text=a.service_details->>'call_log_id' and c.rep_name=a.owner_name where a.activity_type='Call' and lower(a.service_details->>'outcome') in ('connected','connected to hr','connected to receptionist') and (c.created_at at time zone 'Asia/Kolkata')::date between p_start and p_end group by 1,2
  union all select a.owner_name,(c.created_at at time zone 'Asia/Kolkata')::date,'follow_up_calls_connected',count(distinct c.id) from public.activities a join public.call_logs c on c.id::text=a.service_details->>'call_log_id' and c.rep_name=a.owner_name where a.activity_type='Call' and a.service_details->>'is_follow_up'='true' and lower(a.service_details->>'outcome') in ('connected','connected to hr','connected to receptionist') and (c.created_at at time zone 'Asia/Kolkata')::date between p_start and p_end group by 1,2
  union all select s.owner_name,s.shared_on,'proposals_shared',count(distinct lower(regexp_replace(a.name,'[^a-zA-Z0-9]','','g'))) from public.proposal_shares s join public.accounts a on a.id=s.account_id where s.shared_on between p_start and p_end group by 1,2
  union all select a.owner_name,a.onboarded_on,'clients_onboarded',count(*) from (select x.owner_name,min(x.onboarded_on) onboarded_on from public.accounts x where x.onboarded_on is not null group by x.owner_name,lower(regexp_replace(x.name,'[^a-zA-Z0-9]','','g'))) a where a.onboarded_on between p_start and p_end group by 1,2
  union all select a.owner_name,coalesce(a.meeting_held_on,(a.due_date at time zone 'Asia/Kolkata')::date),case when coalesce(a.meeting_mode,a.service_details->>'mode') in ('virtual','vc','online') then 'vc_meetings' else 'f2f_meetings' end,count(*) from public.activities a where a.activity_type='Meeting' and a.status='Completed' and coalesce(a.meeting_outcome,'Held')='Held' and (a.calendar_event_id is null or a.meeting_outcome='Held') and coalesce(a.meeting_held_on,(a.due_date at time zone 'Asia/Kolkata')::date)<=(now() at time zone 'Asia/Kolkata')::date and coalesce(a.meeting_mode,a.service_details->>'mode') in ('virtual','vc','online','in_person','f2f') and coalesce(a.meeting_held_on,(a.due_date at time zone 'Asia/Kolkata')::date) between p_start and p_end group by 1,2,3
 ), per_field as(select private.performance_owner_label(owner_label) as owner_label,report_date,metric_name,max(metric_count) as metric_count from values_flat where owner_label is not null group by 1,2,3)
 select owner_label,report_date,jsonb_object_agg(metric_name,metric_count) from per_field group by 1,2;
end $$;
revoke all on function public.performance_auto_counts(date,date) from public,anon;grant execute on function public.performance_auto_counts(date,date) to authenticated;
CREATE OR REPLACE FUNCTION public.create_client_with_contract(p_client jsonb, p_contract jsonb DEFAULT NULL::jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
 c public.accounts;
 saved public.accounts;
 d public.client_contracts;
 existing_contract public.client_contracts;
 expected_client jsonb;
begin
 if auth.uid() is null or not private.crm_access_approved() then
  raise exception 'Approved CRM access is required' using errcode='42501';
 end if;
 if jsonb_typeof(p_client) is distinct from 'object' then raise exception 'Invalid client details'; end if;
 if exists(select 1 from jsonb_each(p_client) x where x.key<>all(array['id','name','industry','client_type','city','website','phone','phone_2','landline','owner_name']) or jsonb_typeof(x.value) not in ('string','null')) then raise exception 'Unsupported client field'; end if;
 c:=jsonb_populate_record(null::public.accounts,p_client);
 c.name:=nullif(btrim(c.name),'');
 c.owner_name:=coalesce(nullif(btrim(c.owner_name),''),private.crm_current_owner());
 if c.id is null or c.name is null then raise exception 'Client name and request ID are required'; end if;
 if p_contract='null'::jsonb then p_contract:=null; end if;
 if p_contract is not null then
  if jsonb_typeof(p_contract) is distinct from 'object' then raise exception 'Invalid contract details'; end if;
  if exists(select 1 from jsonb_each(p_contract) x where x.key<>all(array['activity_status','recruiter','approach_date','visit_date','mandate_received_date','terms','notes']) or jsonb_typeof(x.value) not in ('string','null')) then raise exception 'Unsupported contract field'; end if;
  d:=jsonb_populate_record(null::public.client_contracts,p_contract);
  if c.owner_name is null then raise exception 'Choose a BD owner to save contract details'; end if;
  if nullif(btrim(d.activity_status),'') is null then raise exception 'Choose Active or Non-active for the contract'; end if;
 end if;
 expected_client:=to_jsonb(c)-array['created_at','ceipal_id','ceipal_client_number','ceipal_last_synced_at','priority','email_addresses','notes','onboarded_on'];
 insert into public.accounts(id,name,industry,client_type,city,website,phone,phone_2,landline,owner_name)
 values(c.id,c.name,c.industry,c.client_type,c.city,c.website,c.phone,c.phone_2,c.landline,c.owner_name)
 on conflict(id) do nothing returning * into saved;
 if not found then
  select * into saved from public.accounts where id=c.id;
  if not found or not(to_jsonb(saved) @> expected_client) then
   raise exception 'This client request was already saved with different details. Refresh Clients before retrying.';
  end if;
 end if;
 if p_contract is not null then
  insert into public.client_contracts(account_id,owner_name,activity_status,recruiter,approach_date,visit_date,mandate_received_date,terms,notes)
  values(saved.id,saved.owner_name,d.activity_status,d.recruiter,d.approach_date,d.visit_date,d.mandate_received_date,d.terms,d.notes)
  on conflict(account_id) do nothing returning * into existing_contract;
  if not found then
   select * into existing_contract from public.client_contracts where account_id=saved.id;
   if not found or row(existing_contract.owner_name,existing_contract.activity_status,existing_contract.recruiter,existing_contract.approach_date,existing_contract.visit_date,existing_contract.mandate_received_date,existing_contract.terms,existing_contract.notes)
     is distinct from row(saved.owner_name,d.activity_status,d.recruiter,d.approach_date,d.visit_date,d.mandate_received_date,d.terms,d.notes) then
    raise exception 'This client already has different contract details. Refresh Clients before retrying.';
   end if;
  end if;
 end if;
 return saved.id;
end;
$function$;

create or replace function private.validate_onboarding() returns trigger language plpgsql security invoker set search_path='' as $$begin
 if new.onboarded_on is not null and (new.owner_name is null or new.onboarded_on>(now() at time zone 'Asia/Kolkata')::date) then raise exception 'A confirmed onboarding needs an owner and a date that is not in the future';end if;return new;end $$;
revoke all on function private.validate_onboarding() from public,anon;grant execute on function private.validate_onboarding() to authenticated;
create trigger validate_onboarding before insert or update of onboarded_on,owner_name on public.accounts for each row execute function private.validate_onboarding();
create or replace function public.create_client_group_with_onboarding(p_client jsonb,p_contract jsonb default null,p_contacts jsonb default '[]'::jsonb) returns uuid language plpgsql security invoker set search_path='' as $$declare aid uuid;d date;old_date date;begin
 aid:=public.create_client_group(p_client-'onboarded_on',p_contract,p_contacts);d:=nullif(p_client->>'onboarded_on','')::date;
 if d is not null then
  select onboarded_on into old_date from public.accounts where id=aid for update;
  if old_date is not null and old_date<>d then raise exception 'This request was saved with another onboarding date. Review the client.';end if;
  update public.accounts set onboarded_on=d where id=aid;
 end if;return aid;end $$;
revoke all on function public.create_client_group_with_onboarding(jsonb,jsonb,jsonb) from public,anon;grant execute on function public.create_client_group_with_onboarding(jsonb,jsonb,jsonb) to authenticated;

create or replace function public.save_calendar_meetings(p_events jsonb) returns integer language plpgsql security invoker set search_path='' as $$
declare item jsonb;uid uuid:=auth.uid();owner text;old public.activities;key uuid;start_time timestamptz;mode text;cancelled boolean;changed boolean;n integer:=0;begin
 if not private.crm_access_approved() or jsonb_typeof(p_events)<>'array' or jsonb_array_length(p_events)>1000 then raise exception 'Invalid calendar request' using errcode='42501';end if;
 select display_name into strict owner from public.bd_team_members where id=uid and active and access_status='approved';
 perform pg_advisory_xact_lock(hashtextextended(uid::text||':calendar',0));
 for item in select * from jsonb_array_elements(p_events) loop
  if length(item->>'event_id') not between 1 and 1024 then raise exception 'Invalid calendar event';end if;
  key:=md5(uid::text||':primary:'||(item->>'event_id'))::uuid;
  select * into old from public.activities where calendar_user_id=uid and calendar_event_id=item->>'event_id' for update;
  if found then key:=old.id;
  elsif nullif(item->>'existing_activity_id','') is not null then
   select * into strict old from public.activities where id=(item->>'existing_activity_id')::uuid and private.performance_owner_label(owner_name)=owner and activity_type='Meeting' and calendar_event_id is null and related_to_id=(item->>'related_id')::uuid and related_to_type=item->>'related_type' and abs(extract(epoch from(due_date-(item->>'starts_at')::timestamptz)))<=300 for update;
   key:=old.id;
  end if;
  cancelled:=item->>'status'='cancelled';
  if old.calendar_event_id is not null and old.service_details->>'google_updated' is not distinct from item->>'updated' and old.service_details->>'calendar_status' is not distinct from item->>'status' then n:=n+1;continue;end if;
  if cancelled and old.id is null then continue;end if;
  if not cancelled then
   if item->>'related_type'='Client' then
    if not exists(select 1 from public.accounts where id=(item->>'related_id')::uuid and private.performance_owner_label(owner_name)=owner) then raise exception 'Client is not owned by this calendar user' using errcode='42501';end if;
   elsif item->>'related_type' in ('Lead','Corporate Lead') then
    if not exists(select 1 from public.leads where id=(item->>'related_id')::uuid and private.performance_owner_label(owner_name)=owner) then raise exception 'Lead is not owned by this calendar user' using errcode='42501';end if;
   else raise exception 'Calendar meeting must link to a lead or client';end if;
  end if;
  start_time:=coalesce((item->>'starts_at')::timestamptz,old.due_date);mode:=nullif(item->>'mode','');
  if not cancelled and (start_time is null or mode is not null and mode not in ('virtual','in_person')) then raise exception 'Invalid meeting time or mode';end if;
  changed:=old.due_date is distinct from start_time or mode is not null and old.meeting_mode is not null and mode<>old.meeting_mode;
  insert into public.activities(id,activity_type,title,owner_name,due_date,status,related_to_type,related_to_id,calendar_event_id,calendar_user_id,meeting_mode,meeting_outcome,service_details)
   values(key,'Meeting',coalesce(nullif(item->>'title',''),old.title,'Client meeting'),owner,start_time,'Pending',coalesce(item->>'related_type',old.related_to_type),coalesce((item->>'related_id')::uuid,old.related_to_id),item->>'event_id',uid,mode,case when cancelled then 'Cancelled' else 'Scheduled' end,jsonb_build_object('source','Google Calendar','calendar_status',item->>'status','ends_at',item->>'ends_at','meeting_url',item->>'meeting_url','location',item->>'location','google_updated',item->>'updated'))
   on conflict(id) do update set title=excluded.title,due_date=excluded.due_date,calendar_event_id=excluded.calendar_event_id,calendar_user_id=excluded.calendar_user_id,
    status=case when cancelled or changed then 'Pending'::public.activity_status else old.status end,
    meeting_outcome=case when cancelled then 'Cancelled' when changed then 'Scheduled' when old.calendar_event_id is null and old.status='Completed' then 'Held' else old.meeting_outcome end,
    meeting_held_on=case when cancelled or changed then null else old.meeting_held_on end,
    meeting_mode=coalesce(excluded.meeting_mode,old.meeting_mode),service_details=coalesce(old.service_details,'{}'::jsonb)||excluded.service_details;
  n:=n+1;
 end loop;return n;end $$;
revoke all on function public.save_calendar_meetings(jsonb) from public,anon;grant execute on function public.save_calendar_meetings(jsonb) to authenticated;

create or replace function public.confirm_calendar_meeting(p_id uuid,p_outcome text,p_mode text default null) returns void language plpgsql security invoker set search_path='' as $$declare a public.activities;begin
 if not private.crm_access_approved() then raise exception 'Approved device access required' using errcode='42501';end if;
 select * into strict a from public.activities where id=p_id and calendar_user_id=auth.uid() for update;
 if p_outcome not in ('Held','Cancelled','Rescheduled') then raise exception 'Choose a meeting outcome';end if;
 if p_outcome='Held' and (a.service_details->>'calendar_status'='cancelled' or a.due_date>now() or coalesce((a.service_details->>'ends_at')::timestamptz,a.due_date)>now() or p_mode is null or p_mode not in ('virtual','in_person')) then raise exception 'After the meeting ends, confirm its type and whether it was held';end if;
 update public.activities set meeting_outcome=p_outcome,meeting_mode=coalesce(p_mode,meeting_mode),meeting_held_on=case when p_outcome='Held' then (due_date at time zone 'Asia/Kolkata')::date else null end,status=case when p_outcome='Held' then 'Completed'::public.activity_status else 'Pending'::public.activity_status end where id=a.id;
end $$;
revoke all on function public.confirm_calendar_meeting(uuid,text,text) from public,anon;grant execute on function public.confirm_calendar_meeting(uuid,text,text) to authenticated;

create or replace function private.validate_held_meeting() returns trigger language plpgsql security invoker set search_path='' as $$begin
 if new.activity_type='Meeting' and new.status='Completed' then
  if new.due_date is null or new.due_date>now() then raise exception 'Use the actual meeting date after the meeting has happened';end if;
  if coalesce(new.meeting_mode,new.service_details->>'mode') not in ('virtual','vc','online','in_person','f2f') or coalesce(new.meeting_mode,new.service_details->>'mode') is null then raise exception 'Choose the meeting type before marking it held';end if;
  if new.service_details->>'calendar_status'='cancelled' or new.calendar_event_id is not null and (new.service_details->>'ends_at')::timestamptz>now() then raise exception 'This calendar meeting is cancelled or has not ended';end if;new.meeting_outcome:='Held';new.meeting_held_on:=coalesce(new.meeting_held_on,(new.due_date at time zone 'Asia/Kolkata')::date);
 end if;return new;end $$;
revoke all on function private.validate_held_meeting() from public,anon;grant execute on function private.validate_held_meeting() to authenticated;
create trigger validate_held_meeting before insert or update on public.activities for each row execute function private.validate_held_meeting();

create index leads_manual_performance on public.leads(owner_name,created_at) where not performance_imported;
