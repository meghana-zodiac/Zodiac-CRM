begin;

do $$
declare
  call_id uuid := gen_random_uuid();
  other_call_id uuid := gen_random_uuid();
  task_id uuid := gen_random_uuid();
  alternate_id uuid := gen_random_uuid();
  follow_up timestamptz := now() + interval '1 day';
  details jsonb;
  rejected boolean := false;
begin
  insert into public.call_logs(id, phone_number, rep_name)
  values (call_id, '0000000000', '__CRM_FOLLOW_UP_TEST__'),
         (other_call_id, '0000000000', '__CRM_FOLLOW_UP_TEST__');

  details := jsonb_build_object(
    'source', 'CRM call log', 'call_log_id', call_id,
    'follow_up_at', follow_up, 'follow_up_activity_id', task_id
  );
  insert into public.activities(id, title, activity_type, status, owner_name, service_details)
  values (call_id, 'Call test', 'Call', 'Completed', '__CRM_FOLLOW_UP_TEST__', details);
  if not exists (
    select 1 from public.activities where id = task_id and activity_type = 'Task'
      and status = 'Pending' and due_date = follow_up and owner_name = '__CRM_FOLLOW_UP_TEST__'
  ) then
    raise exception 'Saving the call did not create the assigned task';
  end if;

  update public.activities
  set status = 'Completed', completed_at = now(), due_date = follow_up + interval '1 hour',
      service_details = service_details || '{"keep":"task details"}'
  where id = task_id;
  update public.activities
  set service_details = details || jsonb_build_object('follow_up_activity_id', alternate_id)
  where id = call_id;
  if exists (select 1 from public.activities where id = alternate_id) or not exists (
    select 1 from public.activities where id = task_id and status = 'Completed'
      and due_date = follow_up + interval '1 hour' and service_details->>'keep' = 'task details'
  ) then
    raise exception 'Retry duplicated the task or overwrote a task edit';
  end if;

  update public.activities
  set service_details = details || jsonb_build_object('follow_up_at', follow_up + interval '1 day')
  where id = call_id;
  if not exists (
    select 1 from public.activities where id = task_id and status = 'Pending'
      and completed_at is null and due_date = follow_up + interval '1 day'
  ) then
    raise exception 'Rescheduling did not reopen the linked task';
  end if;

  update public.activities set service_details = details - 'follow_up_at' where id = call_id;
  if not exists (select 1 from public.activities where id = task_id) then
    raise exception 'Clearing the call date deleted the saved task';
  end if;

  begin
    insert into public.activities(id, title, activity_type, status, owner_name, service_details)
    values (
      other_call_id, 'Conflicting call test', 'Call', 'Completed', '__CRM_FOLLOW_UP_TEST__',
      details || jsonb_build_object('call_log_id', other_call_id)
    );
  exception when raise_exception then
    rejected := sqlerrm = 'The call follow-up conflicts with an existing activity';
  end;
  if not rejected or exists (select 1 from public.activities where id = other_call_id) then
    raise exception 'A task conflict did not roll back the call update';
  end if;
end;
$$;

select 'Call follow-up creation, retry, reschedule, preservation and rollback passed' as result;
rollback;
