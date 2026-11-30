begin;
create temp table performance_members as select id,display_name,access_role,gen_random_uuid()::text||gen_random_uuid()::text device_token from public.bd_team_members where active and access_status='approved';
create temp table performance_fixtures(owner_label text,daily_id uuid,monthly_id uuid);
grant select on performance_members,performance_fixtures to authenticated;
insert into public.crm_devices(user_id,device_label,device_type,token_hash,approved_by,expires_at) select id,'Transactional performance test','other',encode(extensions.digest(device_token,'sha256'),'hex'),(select id from performance_members where access_role='primary_admin' limit 1),now()+interval '10 minutes' from performance_members;
do $$ declare m record; d uuid; s uuid; begin
 for m in select * from performance_members where display_name in ('Edward D','debarati d','Nuzhat K') loop
  insert into public.poa_entries(date,team_member,target_leads,actual_leads) values('2098-01-02',m.display_name,5,2) returning id into d;
  insert into public.cag_monthly_summary(month,team_member,bookings_target,bookings_actual) values('2098-01-01',m.display_name,100,20) returning id into s;
  insert into performance_fixtures values(m.display_name,d,s);
 end loop;
end $$;
do $$ declare m record; f record; n integer; denied boolean; begin
 for m in select * from performance_members loop
  perform set_config('request.jwt.claim.sub',m.id::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',m.id,'role','authenticated')::text,true);
  perform set_config('request.headers',json_build_object('x-zodiac-device-token',m.device_token)::text,true);
  execute 'set local role authenticated';
  for f in select * from performance_fixtures loop
   select count(*) into n from public.poa_entries where id=f.daily_id;
   if n<>(case when m.access_role='primary_admin' or f.owner_label=m.display_name then 1 else 0 end) then raise exception 'Daily read isolation failed for %',m.display_name; end if;
   select count(*) into n from public.cag_monthly_summary where id=f.monthly_id;
   if n<>(case when m.access_role='primary_admin' or f.owner_label=m.display_name then 1 else 0 end) then raise exception 'Monthly read isolation failed for %',m.display_name; end if;
   if m.access_role='primary_admin' then
    update public.poa_entries set target_leads=6 where id=f.daily_id;
    update public.cag_monthly_summary set bookings_target=200 where id=f.monthly_id;
   elsif f.owner_label=m.display_name then
    update public.poa_entries set actual_leads=4,calls_connected=1 where id=f.daily_id;
    update public.cag_monthly_summary set bookings_actual=40 where id=f.monthly_id;
    denied:=false;begin update public.poa_entries set target_leads=99 where id=f.daily_id;exception when insufficient_privilege then denied:=true;end;
    if not denied then raise exception 'Executive changed daily target'; end if;
    denied:=false;begin update public.cag_monthly_summary set bookings_target=999 where id=f.monthly_id;exception when insufficient_privilege then denied:=true;end;
    if not denied then raise exception 'Executive changed monthly target'; end if;
    denied:=false;begin insert into public.poa_entries(date,team_member,target_leads) values('2098-01-03',m.display_name,99);exception when insufficient_privilege then denied:=true;end;
    if not denied then raise exception 'Executive created own target'; end if;
    delete from public.poa_entries where id=f.daily_id;get diagnostics n=row_count;if n<>0 then raise exception 'Executive deleted target-bearing report';end if;
    denied:=false;begin update public.poa_entries set date='2098-01-04' where id=f.daily_id;exception when insufficient_privilege then denied:=true;end;
    if not denied then raise exception 'Executive moved targets to another date';end if;
   else
    update public.poa_entries set actual_leads=100 where id=f.daily_id;get diagnostics n=row_count;if n<>0 then raise exception 'Cross-owner write allowed';end if;
   end if;
  end loop;
  execute 'reset role';
 end loop;
end $$;
select set_config('request.jwt.claim.sub',(select id::text from performance_members where display_name='Edward D'),true);
select set_config('request.headers','{}',true);
set local role authenticated;
do $$ begin if exists(select 1 from public.poa_entries) or exists(select 1 from public.cag_monthly_summary) then raise exception 'Device gate bypassed';end if;end $$;
reset role;
rollback;
