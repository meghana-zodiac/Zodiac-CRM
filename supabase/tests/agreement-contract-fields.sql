-- All fixtures and devices are rolled back. Run after the migration.
begin;
create temp table creation_members as
 select id,display_name,access_role,device_access_required,gen_random_uuid()::text||gen_random_uuid()::text as token
 from public.bd_team_members where active and access_status='approved';
grant select on creation_members to authenticated;
insert into public.crm_devices(user_id,device_label,device_type,token_hash,approved_by,expires_at)
 select id,'Transactional client creation test','other',encode(extensions.digest(token,'sha256'),'hex'),
 (select id from creation_members where access_role='primary_admin' limit 1),now()+interval '5 minutes' from creation_members;
do $tests$
declare m record; aid uuid; failed_id uuid; cid uuid; n integer; blocked boolean; payload jsonb; details jsonb; agreement jsonb;
begin
 for m in select * from creation_members where display_name in ('Edward D','debarati d','Nuzhat K') or access_role='primary_admin' loop
  perform set_config('request.jwt.claim.sub',m.id::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',m.id,'role','authenticated')::text,true);
  perform set_config('request.headers',json_build_object('x-zodiac-device-token',m.token)::text,true);
  execute 'set local role authenticated';
  aid:=gen_random_uuid();
  payload:=jsonb_build_object('id',aid,'name','Agreement fixture (rolled back)','owner_name',m.display_name);
  agreement:='{"agreement_date":"2026-11-25","effective_date":"2026-11-25","signing_status":"Pending","ctc_range":"All CTC levels","recruitment_fee":"8.33%","fee_basis":"Annual CTC","payment_days":"30","payment_starts_from":"Invoice date","gst":"Applicable","replacement_days":"60","replacement_starts_from":"Candidate joining","replacement_conditions":"Subject to the agreement"}'::jsonb;
  details:=jsonb_build_object('recruiter','Fixture','agreement_details',agreement);
  perform public.create_client_group_with_agreement(payload,details,'[]'::jsonb);
  select id into cid from public.client_contracts where account_id=aid;
  if cid is null or (select agreement_details from public.client_contracts where id=cid) is distinct from agreement then raise exception 'Agreement round trip failed'; end if;
  if (select activity_status from public.client_contracts where id=cid) is not null then raise exception 'Activity status was invented'; end if;
  perform public.create_client_group_with_agreement(payload,details,'[]'::jsonb);
  select count(*) into n from public.client_contract_history where contract_id=cid;
  if n<>1 then raise exception 'Retry created duplicate history'; end if;
  update public.client_contracts set agreement_details=jsonb_set(agreement_details,'{signing_status}','"Signed"'),recruiter='Updated fixture' where id=cid;
  if (select count(*) from public.client_contract_history where contract_id=cid)<>2 then raise exception 'Agreement update was not audited'; end if;
  failed_id:=gen_random_uuid(); blocked:=false;
  begin perform public.create_client_group_with_agreement(payload||jsonb_build_object('id',failed_id),'{"agreement_details":[]}'::jsonb,'[]'); exception when raise_exception then blocked:=true; end;
  if not blocked or exists(select 1 from public.accounts where id=failed_id) then raise exception 'Invalid agreement left an orphan'; end if;
  if m.access_role<>'primary_admin' then
   blocked:=false;
   begin perform public.create_client_group_with_agreement(payload||jsonb_build_object('id',gen_random_uuid(),'owner_name','Meghana M'),details,'[]'); exception when insufficient_privilege then blocked:=true; end;
   if not blocked then raise exception 'Cross-owner agreement creation allowed'; end if;
  end if;
  perform set_config('request.headers','{}',true); blocked:=false;
  begin perform public.create_client_group_with_agreement(payload||jsonb_build_object('id',gen_random_uuid()),details,'[]'); exception when insufficient_privilege then blocked:=true; end;
  if m.device_access_required and not blocked then raise exception 'Unapproved device created agreement'; end if;
  execute 'reset role';
 end loop;
 if has_function_privilege('anon','public.create_client_group_with_agreement(jsonb,jsonb,jsonb)','EXECUTE') then raise exception 'Anonymous execution allowed'; end if;
 if (select prosecdef from pg_proc where oid='public.create_client_group_with_agreement(jsonb,jsonb,jsonb)'::regprocedure) then raise exception 'Function bypasses RLS'; end if;
end $tests$;
rollback;
select 'Agreement creation, retry, editing, audit, owner and device checks passed; all fixtures rolled back' as result;
