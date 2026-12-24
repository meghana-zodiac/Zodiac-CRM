alter table public.whatsapp_pilot_control
  add column repeat_test_destination text check (repeat_test_destination ~ '^\+[1-9][0-9]{7,14}$'),
  add column repeat_test_actor uuid,
  add column repeat_test_expires_at timestamptz,
  add constraint whatsapp_pilot_control_complete_repeat_test check (
    num_nonnulls(repeat_test_destination, repeat_test_actor, repeat_test_expires_at) in (0, 3)
  );

alter table public.whatsapp_pilot_attempts
  add column attempt_number smallint not null default 1 check (attempt_number in (1, 2)),
  drop constraint whatsapp_pilot_attempts_campaign_destination_key,
  add constraint whatsapp_pilot_attempts_campaign_destination_attempt_key
    unique (campaign, destination, attempt_number);

create or replace function public.manage_whatsapp_pilot(
  p_action text,
  p_actor uuid,
  p_destination text default null,
  p_paused boolean default null,
  p_attempt_id uuid default null,
  p_accepted boolean default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  paused_now boolean;
  opted_out boolean;
  attempt_id uuid;
  repeat_allowed boolean;
begin
  if p_actor is null or p_action is null then
    raise exception 'A WhatsApp pilot action and actor are required';
  end if;

  if p_action = 'finish' then
    if p_attempt_id is null or p_accepted is null then
      raise exception 'An attempt and result are required';
    end if;
    update public.whatsapp_pilot_attempts
      set state = case when p_accepted then 'accepted' else 'uncertain' end,
          finished_at = now()
      where id = p_attempt_id and requested_by = p_actor and state = 'reserved';
    if not found then
      raise exception 'The WhatsApp attempt could not be finalized';
    end if;
    return jsonb_build_object('status', 'finished');
  end if;

  -- Serialize pause, suppression and reservation through one row. An API request
  -- already reserved before a pause or opt-out may still be in flight.
  select paused, coalesce(repeat_test_destination = p_destination
    and repeat_test_actor = p_actor
    and repeat_test_expires_at > clock_timestamp(), false)
    into strict paused_now, repeat_allowed
  from public.whatsapp_pilot_control where singleton for update;

  if p_action = 'set_pause' then
    if p_paused is null then
      raise exception 'The pause state is required';
    end if;
    update public.whatsapp_pilot_control set paused = p_paused where singleton;
    return jsonb_build_object('status', 'ok', 'paused', p_paused);
  end if;

  select exists (
    select 1 from public.whatsapp_pilot_opt_outs where destination = p_destination
  ) into opted_out;

  if p_action = 'status' then
    return jsonb_build_object('status', 'ok', 'paused', paused_now, 'optedOut', opted_out);
  end if;

  if p_destination is null or p_destination !~ '^\+[1-9][0-9]{7,14}$' then
    raise exception 'A normalized WhatsApp destination is required';
  end if;

  if p_action = 'opt_out' then
    insert into public.whatsapp_pilot_opt_outs (destination, recorded_by)
    values (p_destination, p_actor) on conflict (destination) do nothing;
    return jsonb_build_object('status', 'opted_out');
  end if;

  if p_action <> 'reserve' then
    raise exception 'Unknown WhatsApp pilot action';
  end if;
  if opted_out then
    return jsonb_build_object('status', 'opted_out');
  end if;
  if paused_now then
    return jsonb_build_object('status', 'paused');
  end if;

  insert into public.whatsapp_pilot_attempts (destination, requested_by)
    values (p_destination, p_actor)
    on conflict (campaign, destination, attempt_number) do nothing
    returning id into attempt_id;

  if attempt_id is null and repeat_allowed and exists (
    select 1 from public.whatsapp_pilot_attempts
    where campaign = 'zodiac_crm_hiring_pilot' and destination = p_destination
      and attempt_number = 1 and state = 'accepted'
  ) then
    insert into public.whatsapp_pilot_attempts (destination, requested_by, attempt_number)
      values (p_destination, p_actor, 2)
      on conflict (campaign, destination, attempt_number) do nothing
      returning id into attempt_id;
    if attempt_id is not null then
      -- Reserve the repeat and close its window atomically before the provider call.
      update public.whatsapp_pilot_control
        set paused = true, repeat_test_destination = null,
            repeat_test_actor = null, repeat_test_expires_at = null
        where singleton;
    end if;
  end if;

  if attempt_id is null then
    return jsonb_build_object('status', 'duplicate');
  end if;
  return jsonb_build_object('status', 'reserved', 'attemptId', attempt_id);
end;
$$;

