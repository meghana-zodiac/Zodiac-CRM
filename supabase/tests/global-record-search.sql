begin;
-- Transactional fixtures and test devices are always rolled back.
create temp table search_test_members as select id,display_name,access_role,device_access_required,gen_random_uuid()::text||gen_random_uuid()::text as token from public.bd_team_members where active and access_status='approved';
grant select on search_test_members to authenticated;
insert into public.crm_devices(user_id,device_label,device_type,token_hash,approved_by,expires_at)
select id,'Global search rollback test','other',encode(extensions.digest(token,'sha256'),'hex'),(select id from search_test_members where access_role='primary_admin' limit 1),now()+interval '15 minutes' from search_test_members;
create temp table search_fixture_ids(kind text,id uuid,owner_name text);
grant select on search_fixture_ids to authenticated;
do $test$
declare m record;aid uuid; lid uuid;cid uuid;denied boolean;n integer;
begin
 for m in select * from search_test_members where access_role='bd_member' loop
  insert into public.accounts(name,owner_name,phone,email_addresses) values('ROLLBACK Search Anchor',m.display_name,'+91 (98765) 43210',array['literal%_address@example.com']) returning id into aid;
  insert into public.contacts(account_id,first_name,last_name,owner_name,email,phone) values(aid,'Anchor','Person',m.display_name,'anchor.person@example.com','9876543210') returning id into cid;
  insert into public.leads(company_name,contact_name,owner_name,performance_imported,created_at) values('ROLLBACK Search Anchor','Anchor Person',m.display_name,true,'2020-01-01') returning id into lid;
  insert into search_fixture_ids values('Client',aid,m.display_name),('Contact',cid,m.display_name),('Lead',lid,m.display_name);
 end loop;
 insert into public.leads(company_name,contact_name,owner_name,performance_imported)
 select 'ROLLBACK Search Bulk '||g,'Bulk Person','Edward D',true from generate_series(1,1050) g;
 insert into public.accounts(name,owner_name,phone,phone_2) values('ROLLBACK Split Phones','Edward D','1111111','2222222');
 for m in select * from search_test_members where access_role='bd_member' or access_role='primary_admin' loop
  perform set_config('request.jwt.claim.sub',m.id::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',m.id,'role','authenticated')::text,true);
  perform set_config('request.headers',json_build_object('x-zodiac-device-token',m.token)::text,true);
  execute 'set local role authenticated';
  if private.crm_access_admin() then
   if (select count(*) from public.search_crm_records('ROLLBACK Search Anchor','all',10))<>(select count(*) from search_fixture_ids) then raise exception 'Admin all-member results incomplete';end if;
   if exists(select 1 from public.search_crm_records('Anchor Person','Edward D',10) where owner_name<>'Edward D') then raise exception 'Admin member filter leaked another owner';end if;
  else
   if exists(select 1 from public.search_crm_records('Anchor','all',10) where owner_name<>m.display_name) then raise exception 'Executive saw another owner';end if;
   if exists(select 1 from public.search_crm_records('Anchor','Meghana M',10) where owner_name<>m.display_name) then raise exception 'Client-supplied owner bypass';end if;
   if (select count(*) from public.search_crm_records('ROLLBACK Search Anchor','all',10))<>3 then raise exception 'Older records or full company/contact search missing';end if;
   if not exists(select 1 from public.search_crm_records('98765-43210','all',10) where kind='Client') then raise exception 'Formatted phone search failed';end if;
   if not exists(select 1 from public.search_crm_records('%_','all',10) where kind='Client') then raise exception 'Literal wildcard search failed';end if;
   if exists(select 1 from public.search_crm_records('11112222','all',10)) then raise exception 'Phone search crossed separate numbers';end if;
   if m.display_name='Edward D' then
    if (select count(*) from public.search_crm_records('ROLLBACK Search Bulk','all',10))<>10 then raise exception 'Result limit failed';end if;
    if not exists(select 1 from public.search_crm_records('ROLLBACK Search Bulk','all',10) where total_count=1050) then raise exception 'Search limited rows before matching';end if;
    if (select count(*) from public.search_crm_records('ROLLBACK Search Bulk','all',9999))<>50 then raise exception 'Maximum result cap failed';end if;
   end if;
  end if;
  if exists(select 1 from public.search_crm_records('a','all',10)) then raise exception 'Short query was not bounded';end if;
  if m.device_access_required then
   perform set_config('request.headers','{}',true);denied:=false;
   begin perform public.search_crm_records('Anchor','all',10);exception when insufficient_privilege then denied:=true;end;
   if not denied then raise exception 'Unapproved device searched records';end if;
  end if;
  execute 'reset role';
 end loop;
 perform set_config('request.jwt.claim.sub','',true);perform set_config('request.jwt.claims','{}',true);denied:=false;
 begin perform public.search_crm_records('Anchor','all',10);exception when insufficient_privilege then denied:=true;end;
 if not denied then raise exception 'Unauthenticated search was allowed';end if;
end $test$;
select 'Search matching, pagination, owner isolation and device checks passed' as result;

rollback;
