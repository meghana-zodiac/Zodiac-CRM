lock table public.leads in access exclusive mode;
create temporary table call_status_before on commit drop as select count(*) as rows, sum(hashtextextended((to_jsonb(l)-'call_status_recorded_at'-'call_status_call_id')::text,0)::numeric) as checksum from public.leads l;
-- Add ordering metadata only. No existing business values are rewritten or removed.
-- Existing rows start at migration time, protecting their saved status from old-call edits.
alter table public.leads
  add column if not exists call_status_recorded_at timestamptz not null default now(),
  add column if not exists call_status_call_id uuid;

create or replace function private.track_manual_lead_call_status()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if pg_trigger_depth() = 1 and new.call_status is distinct from old.call_status then
    new.call_status_recorded_at := clock_timestamp();
    new.call_status_call_id := null;
  end if;
  return new;
end;
$$;
create trigger track_manual_lead_call_status
before update of call_status on public.leads
for each row execute function private.track_manual_lead_call_status();

create or replace function private.sync_call_outcome_to_lead()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare
  call_id uuid;
  call_time timestamptz;
  outcome text := new.service_details->>'outcome';
begin
  if new.activity_type <> 'Call' or new.related_to_id is null
     or coalesce(new.related_to_type,'') not in ('Lead','Corporate Lead')
     or coalesce(outcome,'') not in ('Interested','Not Interested','Follow-up Required','Call Back','No Response','Busy','Wrong Number') then
    return new;
  end if;
  -- Only a real, visible call log may drive the latest status. Unlinked/manual entries do not.
  select c.id,c.created_at into call_id,call_time
  from public.call_logs c
  where c.id::text = new.service_details->>'call_log_id'
    and c.rep_name = new.owner_name;
  if call_id is null then return new; end if;
  -- RLS still applies. Lock/update only the linked lead, never a phone-number match.
  -- Same-call retries may refresh its outcome; an older call cannot replace a newer result.
  update public.leads l
  set call_status=outcome, call_status_recorded_at=call_time, call_status_call_id=call_id
  where l.id=new.related_to_id
    and (call_time>l.call_status_recorded_at
      or (call_time=l.call_status_recorded_at and l.call_status_call_id=call_id))
    and (l.call_status,l.call_status_recorded_at,l.call_status_call_id)
        is distinct from (outcome,call_time,call_id);
  return new;
end;
$$;
create trigger sync_call_outcome_to_lead
  after insert or update of service_details,related_to_id,related_to_type on public.activities
  for each row execute function private.sync_call_outcome_to_lead();

-- Trigger functions have no public RPC surface and never elevate caller permissions.
revoke all on function private.track_manual_lead_call_status() from public,anon;
revoke all on function private.sync_call_outcome_to_lead() from public,anon;
grant execute on function private.track_manual_lead_call_status() to authenticated,service_role;
grant execute on function private.sync_call_outcome_to_lead() to authenticated,service_role;

do $$ begin if exists (select 1 from call_status_before b cross join (select count(*) as rows,sum(hashtextextended((to_jsonb(l)-'call_status_recorded_at'-'call_status_call_id')::text,0)::numeric) as checksum from public.leads l) a where a.rows<>b.rows or a.checksum is distinct from b.checksum) then raise exception 'Existing lead data changed unexpectedly; migration rolled back'; end if; end $$;
