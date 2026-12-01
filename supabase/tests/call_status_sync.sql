-- Run inside a transaction and roll back. These synthetic records are never retained.
do $$
declare
  lead_id uuid := gen_random_uuid();
  other_id uuid := gen_random_uuid();
  first_call uuid := gen_random_uuid();
  last_call uuid := gen_random_uuid();
  actual text;
begin
  insert into public.leads(id,company_name,owner_name,call_status,call_status_recorded_at)
  values(lead_id,'CRM rollback-only status test','__CRM_ROLLBACK_TEST__',null,now()-interval '2 days'),
        (other_id,'CRM rollback-only unrelated lead','__CRM_ROLLBACK_TEST__','Wrong Number',now()-interval '2 days');
  insert into public.call_logs(id,phone_number,rep_name,created_at)
  values(first_call,'0000000000','__CRM_ROLLBACK_TEST__',now()-interval '1 hour'),
        (last_call,'0000000000','__CRM_ROLLBACK_TEST__',now()-interval '30 minutes');
  insert into public.activities(id,title,activity_type,status,owner_name,related_to_type,related_to_id,service_details)
  values(first_call,'Rollback-only call','Call','Completed','__CRM_ROLLBACK_TEST__','Lead',lead_id,jsonb_build_object('call_log_id',first_call,'outcome','Interested'));
  select call_status into actual from public.leads where id=lead_id;
  if actual <> 'Interested' then raise exception 'New call status did not sync: %',actual; end if;
  insert into public.activities(id,title,activity_type,status,owner_name,related_to_type,related_to_id,service_details)
  values(last_call,'Rollback-only later call','Call','Completed','__CRM_ROLLBACK_TEST__','Corporate Lead',lead_id,jsonb_build_object('call_log_id',last_call,'outcome','No Response'));
  update public.activities set service_details=service_details||'{"outcome":"Busy"}' where id=first_call;
  select call_status into actual from public.leads where id=lead_id;
  if actual <> 'No Response' then raise exception 'Old call overwrote the latest call'; end if;
  update public.activities set service_details=service_details||'{"outcome":"Not Interested"}' where id=last_call;
  select call_status into actual from public.leads where id=lead_id;
  if actual <> 'Not Interested' then raise exception 'Latest call edit did not sync'; end if;
  update public.leads set call_status='Call Back' where id=lead_id;
  update public.activities set service_details=service_details||'{"outcome":"Interested"}' where id=last_call;
  select call_status into actual from public.leads where id=lead_id;
  if actual <> 'Call Back' then raise exception 'Older call overwrote a newer manual status'; end if;
  select call_status into actual from public.leads where id=other_id;
  if actual <> 'Wrong Number' then raise exception 'Unrelated lead was modified'; end if;
  if (select duration_seconds from public.call_logs where id=last_call) is not null then raise exception 'Actual duration was invented'; end if;
end;
$$;
select 'PASS: sync, older calls, repeated edits, manual precedence, unrelated lead, duration' as checks;
