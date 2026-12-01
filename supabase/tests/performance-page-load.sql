-- Mirror the listing, pagination and JSON serialization used by Team Performance.
-- Execute with real authenticated RLS and temporary approved devices; roll back all fixtures.
begin;
create temp table automation_members as select id,display_name,email,access_role,gen_random_uuid()::text||gen_random_uuid()::text device_token from public.bd_team_members where active and access_status='approved';
grant select on automation_members to authenticated;
insert into public.crm_devices(user_id,device_label,device_type,token_hash,approved_by,expires_at) select id,'Transactional automation regression','other',encode(extensions.digest(device_token,'sha256'),'hex'),(select id from automation_members where access_role='primary_admin' limit 1),now()+interval '15 minutes' from automation_members;

create temp table expected_leads as
 select m.id,count(l.id)::int as total from automation_members m left join public.leads l on
 m.access_role='primary_admin' or lower(btrim(coalesce(l.owner_name,''))) in
 (lower(btrim(m.display_name)),lower(btrim(m.email))) or lower(btrim(m.display_name))='nuzhat k' and lower(btrim(coalesce(l.owner_name,'')))='nuzhat'
 group by m.id;
create temp table page_timings(member_name text,request_name text,elapsed_ms numeric,row_count int);
grant select on expected_leads to authenticated;
grant insert on page_timings to authenticated;
do $$declare m record;q record;t timestamptz;body json;n int;offset_rows int;total_rows int;expected int;begin
 for m in select * from automation_members loop
  select total into expected from expected_leads where id=m.id;
  perform set_config('request.jwt.claim.sub',m.id::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',m.id,'role','authenticated')::text,true);
  perform set_config('request.headers',json_build_object('x-zodiac-device-token',m.device_token)::text,true);
  execute 'set local role authenticated';
  offset_rows:=0;total_rows:=0;
  loop
   t:=clock_timestamp();
   select json_agg(x) into body from (select * from public.leads order by created_at desc,id desc limit 1000 offset offset_rows) x;
   n:=coalesce(json_array_length(body),0);
   if m.access_role<>'primary_admin' and exists(select 1 from json_array_elements(body) x where
    lower(btrim(coalesce(x->>'owner_name',''))) not in (lower(btrim(m.display_name)),lower(btrim(m.email))) and
    not(lower(btrim(m.display_name))='nuzhat k' and lower(btrim(coalesce(x->>'owner_name','')))='nuzhat')) then
    raise exception 'Another owner leaked into % leads',m.display_name;
   end if;
   if extract(epoch from clock_timestamp()-t)>=1 then raise exception 'Lead page timed out for % at offset %',m.display_name,offset_rows;end if;
   insert into page_timings values(m.display_name,'leads offset '||offset_rows,extract(epoch from clock_timestamp()-t)*1000,n);
   total_rows:=total_rows+n;exit when n<1000;offset_rows:=offset_rows+1000;
  end loop;
  if total_rows<>expected then raise exception 'Incomplete lead listing for %: % instead of %',m.display_name,total_rows,expected;end if;
  for q in select * from (values
   ('clients','select json_agg(x) from (select * from public.accounts order by created_at desc limit 1000) x'),
   ('contracts','select json_agg(x) from (select * from public.client_contracts order by created_at limit 1000) x'),
   ('monthly reports','select json_agg(x) from (select * from public.cag_monthly_summary order by month desc,id limit 1000) x'),
   ('daily reports','select json_agg(x) from (select * from public.poa_entries where date between date ''2026-04-01'' and date ''2026-12-31'' order by date,id limit 1000) x'),
   ('automatic performance','select json_agg(x) from public.performance_auto_counts(date ''2026-04-01'',date ''2026-12-31'') x')
  ) requests(name,sql) loop
   t:=clock_timestamp();execute q.sql into body;n:=coalesce(json_array_length(body),0);
   if extract(epoch from clock_timestamp()-t)>=1 then raise exception '% timed out for %',q.name,m.display_name;end if;
   insert into page_timings values(m.display_name,q.name,extract(epoch from clock_timestamp()-t)*1000,n);
  end loop;
  execute 'reset role';
 end loop;
end $$;
select member_name,count(*) as requests,max(elapsed_ms) as slowest_ms,sum(row_count) filter(where request_name like 'leads offset %') as leads_loaded from page_timings group by member_name;
rollback;
