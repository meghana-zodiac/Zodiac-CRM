begin;

do $$
declare
  actor uuid := 'f1fb1d80-f521-4eb0-b703-a6dbfea1da41';
  test_number text := '+919000010011';
  opted_out_number text := '+919000010022';
  response jsonb;
  attempt_id uuid;
begin
  response := public.manage_whatsapp_pilot('status', actor);
  if response->>'paused' is distinct from 'true' then raise exception 'Pilot is not paused by default'; end if;
  response := public.manage_whatsapp_pilot('reserve', actor, test_number);
  if response->>'status' is distinct from 'paused' then raise exception 'Paused pilot accepted a reservation'; end if;

  perform public.manage_whatsapp_pilot('set_pause', actor, p_paused := false);
  perform public.manage_whatsapp_pilot('opt_out', actor, opted_out_number);
  perform public.manage_whatsapp_pilot('opt_out', actor, opted_out_number);
  response := public.manage_whatsapp_pilot('status', actor, opted_out_number);
  if response->>'optedOut' is distinct from 'true' then raise exception 'Opt-out did not persist'; end if;
  response := public.manage_whatsapp_pilot('reserve', actor, opted_out_number);
  if response->>'status' is distinct from 'opted_out' then raise exception 'Opt-out did not block reservation'; end if;

  response := public.manage_whatsapp_pilot('reserve', actor, test_number);
  if response->>'status' is distinct from 'reserved' then raise exception 'First reservation failed'; end if;
  attempt_id := (response->>'attemptId')::uuid;
  response := public.manage_whatsapp_pilot('reserve', actor, test_number);
  if response->>'status' is distinct from 'duplicate' then raise exception 'Duplicate reservation was allowed'; end if;
  perform public.manage_whatsapp_pilot('finish', actor, p_attempt_id := attempt_id, p_accepted := false);
  response := public.manage_whatsapp_pilot('reserve', actor, test_number);
  if response->>'status' is distinct from 'duplicate' then raise exception 'Uncertain attempt could be retried'; end if;

  perform public.manage_whatsapp_pilot('set_pause', actor, p_paused := true);
  response := public.manage_whatsapp_pilot('reserve', actor, '+919000010033');
  if response->>'status' is distinct from 'paused' then raise exception 'Pause button action did not block a new number'; end if;

  if has_function_privilege('authenticated', 'public.manage_whatsapp_pilot(text, uuid, text, boolean, uuid, boolean)', 'EXECUTE')
    or has_function_privilege('anon', 'public.manage_whatsapp_pilot(text, uuid, text, boolean, uuid, boolean)', 'EXECUTE') then
    raise exception 'Non-server role can execute pilot controls';
  end if;
end $$;

rollback;
