-- Keep one task per saved call follow-up, in the same transaction as the call update.
create function private.keep_call_follow_up_id()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare
  task_id text;
begin
  if tg_op = 'UPDATE' then
    task_id := nullif(old.service_details->>'follow_up_activity_id', '');
  end if;
  task_id := coalesce(task_id, nullif(new.service_details->>'follow_up_activity_id', ''));
  if task_id is null and new.service_details->>'follow_up_at' is not null then
    task_id := gen_random_uuid()::text;
  end if;
  if task_id is not null then
    new.service_details := coalesce(new.service_details, '{}'::jsonb)
      || jsonb_build_object('follow_up_activity_id', task_id);
  end if;
  return new;
end;
$$;

create function private.write_call_follow_up(
  call_activity public.activities, date_changed boolean, update_existing boolean
)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  task_id uuid;
  call_log public.call_logs;
  follow_up text := call_activity.service_details->>'follow_up_at';
begin
  if follow_up is null then return; end if;
  select * into call_log from public.call_logs
  where id = (call_activity.service_details->>'call_log_id')::uuid
    and rep_name = call_activity.owner_name;
  if not found then
    if update_existing then raise exception 'The linked call log could not be found'; end if;
    return;
  end if;

  task_id := (call_activity.service_details->>'follow_up_activity_id')::uuid;
  insert into public.activities as task (
    id, title, activity_type, status, due_date, notes, owner_name, priority,
    related_to_type, related_to_id, service_details
  ) values (
    task_id,
    coalesce(nullif(btrim(call_activity.service_details->>'next_action'), ''), 'Follow up')
      || ': ' || coalesce(call_log.phone_number, 'Call follow-up'),
    'Task', 'Pending', follow_up::timestamptz, call_activity.notes,
    call_activity.owner_name, call_activity.priority,
    call_activity.related_to_type, call_activity.related_to_id,
    jsonb_build_object('source', 'Call follow-up', 'call_log_id', call_log.id)
  )
  on conflict (id) do update set
    title = excluded.title,
    due_date = case when date_changed then excluded.due_date else task.due_date end,
    status = case when date_changed then excluded.status else task.status end,
    completed_at = case when date_changed then null else task.completed_at end,
    notes = excluded.notes,
    priority = excluded.priority,
    related_to_type = excluded.related_to_type,
    related_to_id = excluded.related_to_id,
    updated_at = now()
  where update_existing
    and task.activity_type = 'Task'
    and task.owner_name = excluded.owner_name
    and task.service_details->>'call_log_id' = call_log.id::text;
  if not found and update_existing then
    raise exception 'The call follow-up conflicts with an existing activity';
  end if;
end;
$$;

create function private.sync_call_follow_up_task()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare
  previous_follow_up text;
begin
  if tg_op = 'UPDATE' then
    previous_follow_up := old.service_details->>'follow_up_at';
  end if;
  perform private.write_call_follow_up(
    new, previous_follow_up::timestamptz is distinct from
      (new.service_details->>'follow_up_at')::timestamptz, true
  );
  return new;
end;
$$;

create trigger keep_call_follow_up_id
before insert or update of service_details on public.activities
for each row
when (new.activity_type = 'Call' and new.service_details->>'source' = 'CRM call log')
execute function private.keep_call_follow_up_id();

create trigger sync_call_follow_up_task
after insert or update of service_details on public.activities
for each row
when (new.activity_type = 'Call' and new.service_details->>'source' = 'CRM call log'
  and new.service_details->>'follow_up_at' is not null)
execute function private.sync_call_follow_up_task();

revoke all on function private.keep_call_follow_up_id() from public, anon;
revoke all on function private.write_call_follow_up(public.activities, boolean, boolean) from public, anon;
revoke all on function private.sync_call_follow_up_task() from public, anon;
grant execute on function private.keep_call_follow_up_id() to authenticated, service_role;
grant execute on function private.write_call_follow_up(public.activities, boolean, boolean) to authenticated, service_role;
grant execute on function private.sync_call_follow_up_task() to authenticated, service_role;

-- Recover dates left behind by the old two-request save. Keep all existing tasks intact.
select private.write_call_follow_up(a, false, false)
from public.activities a
where a.activity_type = 'Call'
  and a.service_details->>'source' = 'CRM call log'
  and pg_input_is_valid(a.service_details->>'follow_up_at', 'timestamp with time zone')
  and pg_input_is_valid(a.service_details->>'follow_up_activity_id', 'uuid')
  and pg_input_is_valid(a.service_details->>'call_log_id', 'uuid')
  and not exists (
    select 1 from public.activities t
    where t.activity_type = 'Task' and (
      t.id::text = a.service_details->>'follow_up_activity_id'
      or t.service_details->>'call_log_id' = a.service_details->>'call_log_id'
    )
  );
