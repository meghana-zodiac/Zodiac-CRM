begin;
create temp table automation_members as select id,display_name,access_role,gen_random_uuid()::text||gen_random_uuid()::text device_token from public.bd_team_members where active and access_status='approved';
grant select on automation_members to authenticated;
insert into public.crm_devices(user_id,device_label,device_type,token_hash,approved_by,expires_at) select id,'Transactional automation regression','other',encode(extensions.digest(device_token,'sha256'),'hex'),(select id from automation_members where access_role='primary_admin' limit 1),now()+interval '15 minutes' from automation_members;
-- Exercise full monthly/year-to-date ranges as real authenticated roles.
-- Single-day correctness tests alone missed the repeated-scan regression.
create temp table performance_timings(member_name text,period text,elapsed_ms numeric);
grant insert on performance_timings to authenticated;
do $$declare m record;r record;t timestamptz;elapsed numeric;total_rows bigint;leaked bigint;begin
 for m in select * from automation_members loop
  perform set_config('request.jwt.claim.sub',m.id::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',m.id,'role','authenticated')::text,true);
  perform set_config('request.headers',json_build_object('x-zodiac-device-token',m.device_token)::text,true);
  execute 'set local role authenticated';
  for r in select * from (values
   ('month',date '2026-12-01',date '2026-12-31'),
   ('year-to-date',date '2026-04-01',date '2026-12-31')
  ) bounds(period,starts,ends) loop
   t:=clock_timestamp();
   select count(*),count(*) filter(where m.access_role<>'primary_admin' and x.owner_name<>m.display_name)
    into total_rows,leaked from public.performance_auto_counts(r.starts,r.ends) x;
   elapsed:=extract(epoch from clock_timestamp()-t)*1000;
   if leaked>0 then raise exception 'Performance data leaked for %',m.display_name;end if;
   if elapsed>=1000 then raise exception 'Performance query exceeded 1 second for % (%)',m.display_name,r.period;end if;
   insert into performance_timings values(m.display_name,r.period,elapsed);
  end loop;
  execute 'reset role';
 end loop;
end $$;
select * from performance_timings;
rollback;
