-- Recognize an explicit follow-up instruction, with local dates and times in India.
create function private.crm_note_follow_up_time(instruction text, reference_day date)
returns timestamptz language plpgsql immutable security invoker set search_path = '' as $fn$
declare
  parts text[];
  date_text text;
  date_parts text[];
  due_day date;
  due_year integer;
  due_month integer;
  due_date integer;
  hour integer := 9;
  minute integer := 0;
  months constant text[] := array[
    'jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'
  ];
begin
  parts := regexp_match(instruction,
    $re$^(?:(?:[-*•]|[0-9]+[.)])[[:space:]]+)?(?:next[[:space:]]+)?(?:follow[ -]?up|call[ -]?back|call again|check[ -]?in|reconnect|remind me)(?:[[:space:]]+date)?(?:[[:space:]]+with[[:space:]]+.+?[[:space:]]+(?=on[[:space:]]))?(?:[[:space:]]*(?:on|by|for))?[[:space:]:-]+(.+)$re$);
  if parts is null then return null; end if;
  date_text := regexp_replace(parts[1], '[[:space:]]+(?:to|regarding|about)[[:space:]]+.+$', '');

  -- A time is optional. A bare hour without AM/PM is deliberately ambiguous.
  parts := regexp_match(date_text,
    $re$^(.+?)(?:[[:space:]]+at[[:space:]]+|,[[:space:]]*|[[:space:]]+)([0-9]{1,2})(?::([0-9]{2}))?[[:space:]]*(am|pm)?(?:[[:space:]]+ist)?$$re$);
  if parts is not null and (parts[3] is not null or parts[4] is not null) then
    date_text := parts[1];
    hour := parts[2]::integer;
    minute := coalesce(parts[3]::integer, 0);
    if minute > 59 or hour > 23 then return null; end if;
    if parts[4] is not null then
      if hour not between 1 and 12 then return null; end if;
      hour := hour % 12 + case parts[4] when 'pm' then 12 else 0 end;
    end if;
  end if;

  if date_text = 'today' then
    due_day := reference_day;
  elsif date_text = 'tomorrow' then
    due_day := reference_day + 1;
  else
    date_parts := regexp_match(date_text, '^([0-9]{4})-([0-9]{2})-([0-9]{2})$');
    if date_parts is not null then
      due_year := date_parts[1]::integer;
      due_month := date_parts[2]::integer;
      due_date := date_parts[3]::integer;
    else
      date_parts := regexp_match(date_text, '^([0-9]{1,2})[-/]([0-9]{1,2})(?:[-/]([0-9]{4}))?$');
      if date_parts is not null then
        due_date := date_parts[1]::integer;
        due_month := date_parts[2]::integer;
        due_year := date_parts[3]::integer;
      else
        date_parts := regexp_match(date_text,
          $re$^([0-9]{1,2})(?:st|nd|rd|th)?(?:[[:space:]]+|-)(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:(?:[[:space:]]+|-)([0-9]{4}))?$$re$);
        if date_parts is null then return null; end if;
        due_date := date_parts[1]::integer;
        due_month := array_position(months, left(date_parts[2], 3));
        due_year := date_parts[3]::integer;
      end if;
      due_year := coalesce(due_year, extract(year from reference_day)::integer);
    end if;
    if due_year < 1 then return null; end if;
    begin
      due_day := make_date(due_year, due_month, due_date);
    exception when datetime_field_overflow then
      return null;
    end;
  end if;
  if due_day < reference_day then return null; end if;
  return (due_day + make_time(hour, minute, 0)) at time zone 'Asia/Kolkata';
end;
$fn$;

create function private.crm_note_instructions(note text)
returns setof text language sql immutable security invoker set search_path = '' as $fn$
  select distinct lower(btrim(regexp_replace(part, '[.!?]+[[:space:]]*$', '')))
  from regexp_split_to_table(coalesce(note, ''), $re$[\r\n]+|[.!?;][[:blank:]]+$re$) as parts(part)
  where btrim(part) <> '';
$fn$;

create function private.capture_crm_note_follow_up()
returns trigger language plpgsql security invoker set search_path = '' as $fn$
declare
  source_row jsonb := to_jsonb(new);
  source_details jsonb := source_row->'service_details';
  previous_note text;
  owner text := source_row->>'owner_name';
  related_id uuid;
  related_type text;
  subject text;
  instruction record;
  scheduled_at timestamptz;
  task_id uuid;
  details jsonb;
  replaced_tasks uuid[];
  reference_day date := (statement_timestamp() at time zone 'Asia/Kolkata')::date;
begin
  if nullif(btrim(new.notes), '') is null or nullif(btrim(owner), '') is null then return new; end if;
  if tg_op = 'UPDATE' then
    if new.notes is not distinct from old.notes then return new; end if;
    previous_note := old.notes;
  end if;

  if tg_table_name = 'activities' then
    -- Ordinary dated tasks already have their date. A completed note entry can still schedule work.
    if (new.activity_type = 'Task' and (new.status <> 'Completed' or
          (new.due_date is not null and source_details->>'source' is distinct from 'Client update')))
      or source_details->>'source' = 'CRM note follow-up'
      or source_details->>'follow_up_at' is not null
      or (source_details->>'meeting_followup_id' is not null and exists (
        select 1 from public.activities task
        where task.id::text = source_details->>'meeting_followup_id'
          and task.updated_at = transaction_timestamp()
      ))
      or (source_details->>'source' = 'Client update' and (
        source_details->>'explicit_follow_up' = 'true' or exists (
          select 1 from public.activities task
          where task.activity_type = 'Task' and task.service_details->>'source' = 'Client follow-up'
            and task.created_at = new.created_at and task.related_to_id = new.related_to_id
            and task.owner_name = owner
        )
      ))
    then return new; end if;
    related_id := new.related_to_id;
    related_type := new.related_to_type;
    subject := new.title;
  else
    related_type := tg_argv[0];
    related_id := (source_row->>tg_argv[1])::uuid;
    subject := source_row->>tg_argv[2];
  end if;

  if previous_note is not null then
    select array_agg(task.id) into replaced_tasks
    from public.activities task
    where task.activity_type = 'Task' and task.owner_name = owner and task.status <> 'Completed'
      and task.service_details->>'note_source_table' = tg_table_name
      and task.service_details->>'note_source_id' = new.id::text
      and task.service_details->'note_due_at' = to_jsonb(task.due_date at time zone 'UTC')
      and task.service_details->>'note_instruction' in (
        select command from private.crm_note_instructions(previous_note) as previous(command)
        except
        select command from private.crm_note_instructions(new.notes) as incoming(command)
      );
  end if;

  for instruction in
    with added as (
      select command from private.crm_note_instructions(new.notes) as incoming(command)
      except
      select command from private.crm_note_instructions(previous_note) as previous(command)
    ), parsed as (
      select command, private.crm_note_follow_up_time(command, reference_day) as due from added
    )
    select command, due, count(*) over () as new_count
    from parsed where due is not null order by due, command
  loop
    scheduled_at := instruction.due;

    -- A saved task at the same time for this owner and record already covers the note.
    if exists (
      select 1 from public.activities task
      where task.activity_type = 'Task' and lower(btrim(task.owner_name)) = lower(btrim(owner))
        and task.due_date = scheduled_at
        and (
          (task.service_details->>'note_source_table' = tg_table_name
            and task.service_details->>'note_source_id' = new.id::text)
          or (related_id is not null and task.related_to_id = related_id
            and (task.related_to_type = related_type
              or (task.related_to_type in ('Lead','Corporate Lead') and related_type in ('Lead','Corporate Lead'))))
        )
    ) then continue; end if;

    details := jsonb_build_object(
      'source', 'CRM note follow-up', 'note_source_table', tg_table_name,
      'note_source_id', new.id, 'note_instruction', instruction.command
    );
    details := details || jsonb_build_object('note_due_at', scheduled_at at time zone 'UTC');
    if instruction.new_count = 1 and cardinality(replaced_tasks) = 1 then
      update public.activities task
      set due_date = scheduled_at, notes = instruction.command, updated_at = now(),
          service_details = task.service_details || details
      where task.id = replaced_tasks[1] and task.status <> 'Completed';
      if found then continue; end if;
    end if;

    task_id := md5(tg_table_name || ':' || new.id::text || ':' || extract(epoch from scheduled_at)::text)::uuid;

    -- A call's first task reuses its existing link, so an explicit date entered later can update it.
    if tg_table_name = 'activities' and source_details->>'source' = 'CRM call log'
      and pg_input_is_valid(source_details->>'follow_up_activity_id', 'uuid')
      and not exists (
        select 1 from public.activities task where task.id = (source_details->>'follow_up_activity_id')::uuid
      )
    then
      task_id := (source_details->>'follow_up_activity_id')::uuid;
      details := details || jsonb_build_object('call_log_id', source_details->>'call_log_id');
    end if;

    insert into public.activities (
      id, title, activity_type, status, priority, due_date, owner_name,
      related_to_id, related_to_type, service_details, notes
    ) values (
      task_id, 'Follow up: ' || coalesce(nullif(left(btrim(subject), 100), ''), related_type, 'CRM note'),
      'Task', 'Pending', 'Medium', scheduled_at, owner, related_id, related_type, details, instruction.command
    ) on conflict (id) do nothing;
  end loop;
  return new;
end;
$fn$;

create trigger capture_crm_note_follow_up
after insert or update of notes on public.leads
for each row execute function private.capture_crm_note_follow_up('Corporate Lead','id','company_name');

create trigger capture_crm_note_follow_up
after insert or update of notes on public.accounts
for each row execute function private.capture_crm_note_follow_up('Client','id','name');

create trigger capture_crm_note_follow_up
after insert or update of notes on public.activities
for each row execute function private.capture_crm_note_follow_up();

create trigger capture_crm_note_follow_up
after insert or update of notes on public.training_requests
for each row execute function private.capture_crm_note_follow_up('Training Request','id','course_topic');

create trigger capture_crm_note_follow_up
after insert or update of notes on public.training_batches
for each row execute function private.capture_crm_note_follow_up('Training Batch','id','course_topic');

create trigger capture_crm_note_follow_up
after insert or update of notes on public.client_contracts
for each row execute function private.capture_crm_note_follow_up('Client','account_id','client_name');

revoke all on function private.crm_note_follow_up_time(text,date) from public, anon;
revoke all on function private.crm_note_instructions(text) from public, anon;
revoke all on function private.capture_crm_note_follow_up() from public, anon;
grant execute on function private.crm_note_follow_up_time(text,date) to authenticated, service_role;
grant execute on function private.crm_note_instructions(text) to authenticated, service_role;
grant execute on function private.capture_crm_note_follow_up() to authenticated, service_role;
