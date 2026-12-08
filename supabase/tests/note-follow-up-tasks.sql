begin;

do $$
declare
  ref date := date '2026-12-08';
  today_local date := (now() at time zone 'Asia/Kolkata')::date;
  lead_id uuid := gen_random_uuid();
  account_id uuid := gen_random_uuid();
  contact_id uuid := gen_random_uuid();
  call_id uuid := gen_random_uuid();
  call_task_id uuid := gen_random_uuid();
  explicit_task_id uuid := gen_random_uuid();
  meeting_id uuid := gen_random_uuid();
  inferred_note text := 'Call back tomorrow at 3 pm';
  expected_due timestamptz := (today_local + 1 + time '15:00') at time zone 'Asia/Kolkata';
begin
  if private.crm_note_follow_up_time('call back on 12 december at 3 pm', ref)
    is distinct from timestamptz '2026-12-12 15:00:00+05:30' then
    raise exception 'Failed to recognize a written date and time';
  end if;
  if private.crm_note_follow_up_time('follow-up: 13/12/2026', ref)
    is distinct from timestamptz '2026-12-13 09:00:00+05:30' then
    raise exception 'Failed to apply the default time on an Indian numeric date';
  end if;
  if private.crm_note_follow_up_time('follow up tomorrow at 18:30', ref)
    is distinct from timestamptz '2026-12-09 18:30:00+05:30' then
    raise exception 'Failed to apply the relative date and 24-hour time';
  end if;
  if private.crm_note_follow_up_time('follow up with hr on 15-dec at 3 pm to discuss the vacancy', ref)
    is distinct from timestamptz '2026-12-15 15:00:00+05:30' then
    raise exception 'Failed to read an action with a contact and a short written date';
  end if;
  if private.crm_note_follow_up_time('spoke to hr on 12 december', ref) is not null
    or private.crm_note_follow_up_time('call back on 31 february 2027', ref) is not null
    or private.crm_note_follow_up_time('call back on 12 december at 3', ref) is not null
    or private.crm_note_follow_up_time('call back on 12 december at 15:00 pm', ref) is not null
    or private.crm_note_follow_up_time('call back on 1 december', ref) is not null then
    raise exception 'Scheduled an ordinary, invalid, ambiguous or past date';
  end if;

  insert into public.leads(id,company_name,owner_name,notes)
  values (lead_id,'Rollback lead','__CRM_NOTE_TEST__','Spoke to HR on 12 December.');
  if exists (select 1 from public.activities where related_to_id=lead_id) then
    raise exception 'An ordinary date created a task';
  end if;
  update public.leads set notes=notes || ' ' || inferred_note || '.' where id=lead_id;
  update public.leads set notes=notes || E'\nOther note.' where id=lead_id;
  if (select count(*) from public.activities where related_to_id=lead_id) <> 1 or not exists (
    select 1 from public.activities where related_to_id=lead_id and activity_type='Task'
      and related_to_type='Corporate Lead' and owner_name='__CRM_NOTE_TEST__'
      and status='Pending' and due_date=expected_due
  ) then raise exception 'A dated lead note did not produce exactly one assigned task'; end if;

  update public.leads set notes=replace(notes,'3 pm','4 pm') where id=lead_id;
  if (select count(*) from public.activities where related_to_id=lead_id) <> 1 or not exists (
    select 1 from public.activities where related_to_id=lead_id and due_date=expected_due + interval '1 hour'
  ) then raise exception 'Editing one follow-up date did not reschedule the linked task'; end if;

  insert into public.accounts(id,name,owner_name,notes)
  values (account_id,'Rollback client','__CRM_NOTE_TEST__','Follow up tomorrow');
  if (select count(*) from public.activities where related_to_id=account_id) <> 1 then
    raise exception 'A client note did not create a task';
  end if;

  insert into public.activities(title,activity_type,status,owner_name,related_to_type,related_to_id,notes)
  values ('Rollback contact note','Task','Completed','__CRM_NOTE_TEST__','Client Contact',contact_id,inferred_note);
  if (select count(*) from public.activities where related_to_id=contact_id and status='Pending') <> 1 then
    raise exception 'A contact note did not create a task';
  end if;

  insert into public.activities(id,title,activity_type,status,owner_name,notes,service_details)
  values (meeting_id,'Rollback meeting','Meeting','Pending','__CRM_NOTE_TEST__',inferred_note,'{}'::jsonb);
  if (select count(*) from public.activities where service_details->>'note_source_id'=meeting_id::text) <> 1 then
    raise exception 'A dated meeting note did not create a task';
  end if;

  insert into public.call_logs(id,phone_number,rep_name)
  values (call_id,'0000000000','__CRM_NOTE_TEST__');
  insert into public.activities(id,title,activity_type,status,owner_name,notes,service_details)
  values (
    call_id,'Rollback call','Call','Completed','__CRM_NOTE_TEST__',inferred_note,
    jsonb_build_object('source','CRM call log','call_log_id',call_id,'follow_up_activity_id',call_task_id)
  );
  if not exists (select 1 from public.activities where id=call_task_id and due_date=expected_due) then
    raise exception 'The call note did not use the linked task';
  end if;
  update public.activities set notes=inferred_note || '.', service_details=service_details ||
    jsonb_build_object('follow_up_at',expected_due + interval '1 day')
  where id=call_id;
  if (select count(*) from public.activities where activity_type='Task' and service_details->>'call_log_id'=call_id::text) <> 1
    or not exists (select 1 from public.activities where id=call_task_id and due_date=expected_due + interval '1 day') then
    raise exception 'An explicit call date did not take priority or duplicated the task';
  end if;

  insert into public.activities(id,title,activity_type,status,owner_name,related_to_type,related_to_id,notes,due_date,service_details)
  values
    (gen_random_uuid(),'Client update','Task','Completed','__CRM_NOTE_TEST__','Client',account_id,inferred_note,now(),
      '{"source":"Client update","explicit_follow_up":true}'),
    (explicit_task_id,'Explicit client task','Task','Pending','__CRM_NOTE_TEST__','Client',account_id,inferred_note,
      expected_due + interval '1 day','{"source":"Client follow-up"}');
  if (select count(*) from public.activities where related_to_id=account_id and status='Pending') <> 2 then
    raise exception 'An explicit client date created an extra task from the source note';
  end if;
end;
$$;

select 'Note parsing, task creation, duplicate prevention and explicit dates passed' as result;
rollback;
