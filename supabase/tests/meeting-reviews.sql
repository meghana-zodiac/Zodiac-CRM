-- All records and device approvals below are rolled back.
begin;
create temp table meeting_test_members as select id,display_name,access_role,gen_random_uuid()::text||gen_random_uuid()::text as token from public.bd_team_members where active and access_status='approved';
grant select on meeting_test_members to authenticated;
insert into public.crm_devices(user_id,device_label,device_type,token_hash,approved_by,expires_at) select id,'Meeting review rollback test','other',encode(extensions.digest(token,'sha256'),'hex'),(select id from meeting_test_members where access_role='primary_admin' limit 1),now()+interval '15 minutes' from meeting_test_members;
do $$ declare m record; a uuid; other_id uuid; task_id uuid:=gen_random_uuid(); review_id uuid:=gen_random_uuid(); stamp timestamptz; rejected boolean;begin
 select * into strict m from meeting_test_members where display_name='Edward D';
 insert into public.activities(activity_type,title,owner_name,due_date,meeting_mode,status,service_details) values('Meeting','ROLLBACK own meeting',m.display_name,now()-interval '1 day','virtual','Pending','{"keep":"history"}') returning id,updated_at into a,stamp;
 insert into public.activities(activity_type,title,owner_name,due_date,meeting_mode,status) values('Meeting','ROLLBACK other meeting','debarati d',now()-interval '1 day','virtual','Pending') returning id into other_id;
 perform set_config('request.jwt.claim.sub',m.id::text,true);perform set_config('request.jwt.claims',json_build_object('sub',m.id,'role','authenticated')::text,true);perform set_config('request.headers',json_build_object('x-zodiac-device-token',m.token)::text,true);
 execute 'set local role authenticated';
 -- Invalid follow-up rejects the entire operation.
 rejected:=false;begin perform public.save_meeting_review(a,review_id,stamp,'Held','virtual','not saved',null,task_id,now()-interval '1 day','Follow up');exception when others then rejected:=true;end;
 if not rejected or (select notes from public.activities where id=a) is not null then raise exception 'Partial save on invalid follow-up';end if;
 perform public.save_meeting_review(a,review_id,stamp,'Held','virtual','Held notes',null,task_id,now()+interval '1 day','Follow up');
 perform public.save_meeting_review(a,review_id,stamp,'Held','virtual','Held notes',null,task_id,now()+interval '1 day','Follow up');
 if (select count(*) from public.activities where service_details->>'source_meeting_id'=a::text)<>1 then raise exception 'Duplicate follow-up on retry';end if;
 if not exists(select 1 from public.activities where id=a and status='Completed' and meeting_outcome='Held' and meeting_held_on is not null and service_details->>'keep'='history') then raise exception 'Held state or history lost';end if;
 rejected:=false;begin perform public.save_meeting_review(other_id,gen_random_uuid(),stamp,'Held','virtual','forbidden');exception when others then rejected:=true;end;if not rejected then raise exception 'Cross-owner update permitted';end if;
 select updated_at into stamp from public.activities where id=a;
 perform public.save_meeting_review(a,gen_random_uuid(),stamp,'Rescheduled','virtual','Moved',now()+interval '2 days');
 if not exists(select 1 from public.activities where id=a and status='Pending' and meeting_outcome='Rescheduled' and meeting_held_on is null and jsonb_array_length(service_details->'meeting_previous_dates')=1) then raise exception 'Reschedule retained held credit';end if;
 select updated_at into stamp from public.activities where id=a;
 rejected:=false;begin perform public.save_meeting_review(a,gen_random_uuid(),stamp,'Held','virtual','future');exception when others then rejected:=true;end;if not rejected then raise exception 'Future meeting marked Held';end if;
 rejected:=false;begin perform public.save_meeting_review(a,gen_random_uuid(),stamp-interval '1 hour','Cancelled','virtual','stale');exception when others then rejected:=true;end;if not rejected then raise exception 'Stale review overwrote meeting';end if;
 execute 'reset role';
end $$;
do $$begin if has_function_privilege('anon','public.save_meeting_review(uuid,uuid,timestamptz,text,text,text,timestamptz,uuid,timestamptz,text)','execute') then raise exception 'Anonymous review access';end if;end $$;
select 'Meeting review transaction and access checks passed' as result;
rollback;
