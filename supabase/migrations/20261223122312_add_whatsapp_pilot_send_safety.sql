create table public.whatsapp_pilot_control (
  singleton boolean primary key default true check (singleton),
  paused boolean not null default true
);
insert into public.whatsapp_pilot_control default values;

create table public.whatsapp_pilot_opt_outs (
  destination text primary key check (destination ~ '^\+[1-9][0-9]{7,14}$'),
  recorded_by uuid not null,
  recorded_at timestamptz not null default now()
);

create table public.whatsapp_pilot_attempts (
  id uuid primary key default gen_random_uuid(),
  campaign text not null default 'zodiac_crm_hiring_pilot' check (campaign = 'zodiac_crm_hiring_pilot'),
  destination text not null check (destination ~ '^\+[1-9][0-9]{7,14}$'),
  requested_by uuid not null,
  state text not null default 'reserved' check (state in ('reserved', 'accepted', 'uncertain')),
  created_at timestamptz not null default now(),
  finished_at timestamptz,
  unique (campaign, destination)
);

alter table public.whatsapp_pilot_control enable row level security;
alter table public.whatsapp_pilot_opt_outs enable row level security;
alter table public.whatsapp_pilot_attempts enable row level security;

revoke all on public.whatsapp_pilot_control, public.whatsapp_pilot_opt_outs,
  public.whatsapp_pilot_attempts from public, anon, authenticated;
grant select, update on public.whatsapp_pilot_control to service_role;
grant select, insert on public.whatsapp_pilot_opt_outs to service_role;
grant select, insert, update on public.whatsapp_pilot_attempts to service_role;

create function public.manage_whatsapp_pilot(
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
  select paused into strict paused_now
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
    on conflict (campaign, destination) do nothing
    returning id into attempt_id;
  if attempt_id is null then
    return jsonb_build_object('status', 'duplicate');
  end if;
  return jsonb_build_object('status', 'reserved', 'attemptId', attempt_id);
end;
$$;

revoke all on function public.manage_whatsapp_pilot(text, uuid, text, boolean, uuid, boolean)
from public, anon, authenticated;
grant execute on function public.manage_whatsapp_pilot(text, uuid, text, boolean, uuid, boolean)
to service_role;
