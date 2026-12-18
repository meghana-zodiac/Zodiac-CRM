begin;
create temp table automation_members as select id,display_name,access_role,gen_random_uuid()::text||gen_random_uuid()::text device_token from public.bd_team_members where active and access_status='approved';
grant select on automation_members to authenticated;
insert into public.crm_devices(user_id,device_label,device_type,token_hash,approved_by,expires_at) select id,'Transactional automation regression','other',encode(extensions.digest(device_token,'sha256'),'hex'),(select id from automation_members where access_role='primary_admin' limit 1),now()+interval '15 minutes' from automation_members;
create function pg_temp.metric(who text,on_date date,field_name text) returns integer language sql security invoker as $$select coalesce((select (metrics->>field_name)::int from public.performance_auto_counts(on_date,on_date) where owner_name=who and event_date=on_date),0)$$;

do $test$ declare m record; d date:=(now() at time zone 'Asia/Kolkata')::date-1; today date:=d+1; a uuid; duplicate_a uuid; l uuid; l2 uuid; cid uuid; review_case record; review_count integer:=0; other_a uuid; other_l uuid; manual_meeting uuid; converted uuid; again uuid; proposal_before int; onboarding_before int; leads_before int; vc_before int; calls_before int; connected_before int; follow_before int; rejected boolean; start_ts timestamptz; event jsonb; company text:='AUTOMATION TEST '||gen_random_uuid()::text; begin
 -- A different owner's records must never become visible through any automation path.
 insert into public.accounts(name,owner_name) values(company||' OTHER','debarati d') returning id into other_a;
 insert into public.leads(company_name,owner_name,performance_imported) values(company||' OTHER','debarati d',true) returning id into other_l;
 select * into strict m from automation_members where display_name='Edward D';
 perform set_config('request.jwt.claim.sub',m.id::text,true);perform set_config('request.jwt.claims',json_build_object('sub',m.id,'role','authenticated')::text,true);perform set_config('request.headers',json_build_object('x-zodiac-device-token',m.device_token)::text,true);
 execute 'set local role authenticated';
 proposal_before:=pg_temp.metric(m.display_name,d,'proposals_shared');onboarding_before:=pg_temp.metric(m.display_name,d,'clients_onboarded');leads_before:=pg_temp.metric(m.display_name,today,'actual_leads');vc_before:=pg_temp.metric(m.display_name,d,'vc_meetings');calls_before:=pg_temp.metric(m.display_name,today,'calls_made');connected_before:=pg_temp.metric(m.display_name,today,'calls_connected');follow_before:=pg_temp.metric(m.display_name,today,'follow_up_calls_connected');
 insert into public.accounts(name,owner_name,notes) values(company,m.display_name,'Proposal sent as on '||to_char(d,'DD.MM.YYYY')||'; Proposal shared on '||to_char(d,'DD.MM.YYYY')||'; No proposal sent on '||to_char(today,'DD.MM.YYYY')) returning id into a;
 insert into public.accounts(name,owner_name,notes) values(company,m.display_name,'Proposal shared on '||to_char(d,'DD.MM.YYYY')) returning id into duplicate_a;
 if pg_temp.metric(m.display_name,d,'proposals_shared')<>proposal_before+1 then raise exception 'Proposal dates were duplicated';end if;
 perform public.record_proposal_share(a,d);perform public.record_proposal_share(a,d);
 if pg_temp.metric(m.display_name,d,'proposals_shared')<>proposal_before+1 then raise exception 'Explicit action duplicated a parsed proposal';end if;
 if exists(select 1 from private.proposal_dates('Proposal to be sent on 09.11.2026; Proposal not sent on 09.11.2026; Proposal sent on 31.02.2026')) then raise exception 'Invalid or intended proposal counted';end if;
 update public.accounts set notes='Changed a contact detail',onboarded_on=d where id in(a,duplicate_a);
 if pg_temp.metric(m.display_name,d,'clients_onboarded')<>onboarding_before+1 then raise exception 'Company onboarded more than once';end if;
 update public.accounts set notes='Another ordinary update' where id=a;
 if pg_temp.metric(m.display_name,d,'clients_onboarded')<>onboarding_before+1 then raise exception 'Ordinary update increased onboarding';end if;
 insert into public.leads(company_name,owner_name,contact_name,email) values(company||' CONVERSION',m.display_name,'First HR','first@example.invalid') returning id into l;
 insert into public.leads(company_name,owner_name,contact_name,email,email_2) values(company||' CONVERSION',m.display_name,'Second HR','first@example.invalid','secondary@example.invalid') returning id into l2;
 insert into public.leads(company_name,owner_name,performance_imported) values(company||' BULK',m.display_name,true);
 if pg_temp.metric(m.display_name,today,'actual_leads')<>leads_before+2 then raise exception 'Manual leads missing or bulk import counted';end if;
 converted:=public.convert_lead_to_client(l,d);again:=public.convert_lead_to_client(l2,d);
 if converted<>again or not exists(select 1 from public.contacts where account_id=converted and 'secondary@example.invalid'=any(email_addresses)) or (select count(*) from public.contacts where account_id=converted)<>2 then raise exception 'Conversion did not reuse company and group both HR contacts';end if;
 if pg_temp.metric(m.display_name,d,'clients_onboarded')<>onboarding_before+2 then raise exception 'Retry conversion duplicated onboarding';end if;
 insert into public.call_logs(phone_number,rep_name,call_type) values('0000000000',m.display_name,'Call Initiated · Mobile') returning id into cid;
 insert into public.activities(activity_type,title,owner_name,status,service_details)
 values('Call','Untouched defaults and elapsed estimate',m.display_name,'Completed',
        jsonb_build_object('call_log_id',cid,'outcome','','is_follow_up',false,'next_action','Call Again','priority','Medium','elapsed_seconds',120));
 if pg_temp.metric(m.display_name,today,'calls_made')<>calls_before+1 or pg_temp.metric(m.display_name,today,'calls_connected')<>connected_before then raise exception 'Untouched form defaults or elapsed time counted as connected';end if;
 for review_case in
   select * from (values
     ('Outcome', null::text, '{"outcome":"Interested"}'::jsonb),
     ('Notes', 'Discussion recorded', '{}'::jsonb),
     ('Follow-up checkbox', null, '{"is_follow_up":true}'::jsonb),
     ('Next action', null, '{"next_action":"Send Proposal"}'::jsonb),
     ('Priority', null, '{"priority":"High"}'::jsonb),
     ('Follow-up date', null, '{"follow_up_at":"2026-12-19T04:30:00Z"}'::jsonb)
   ) as fields(label, notes, details)
 loop
   insert into public.call_logs(phone_number,rep_name,call_type) values('0000000001',m.display_name,'Call Initiated · Mobile') returning id into cid;
   insert into public.activities(activity_type,title,owner_name,status,notes,service_details)
   values('Call',review_case.label,m.display_name,'Completed',review_case.notes,jsonb_build_object('call_log_id',cid)||review_case.details);
   review_count:=review_count+1;
   if pg_temp.metric(m.display_name,today,'calls_connected')<>connected_before+review_count then raise exception 'Saved call update did not count: %',review_case.label;end if;
 end loop;
 insert into public.activities(activity_type,title,owner_name,status,notes,service_details)
 values('Call','Duplicate saved update',m.display_name,'Completed','More notes',jsonb_build_object('call_log_id',cid));
 insert into public.call_logs(phone_number,rep_name,call_type) values('0000000002',m.display_name,'Call Initiated · Mobile') returning id into cid;
 insert into public.activities(activity_type,title,owner_name,status,notes,service_details)
 values('Call','No response with updates',m.display_name,'Completed','Tried to call',
        jsonb_build_object('call_log_id',cid,'outcome','No Response','next_action','Send Email','is_follow_up',true)),
       ('Call','Additional notes for no response',m.display_name,'Completed','Try again later',
        jsonb_build_object('call_log_id',cid));
 if pg_temp.metric(m.display_name,today,'calls_connected')<>connected_before+6 or pg_temp.metric(m.display_name,today,'follow_up_calls_connected')<>follow_before+1 then raise exception 'A saved No Response counted as connected';end if;
 insert into public.activities(activity_type,title,owner_name,status,due_date,service_details)
 values('Task','Follow-up for a No Response call',m.display_name,'Pending',now()+interval '1 day',
        jsonb_build_object('source','Call follow-up','call_log_id',cid));
 if pg_temp.metric(m.display_name,today,'calls_connected')<>connected_before+6 then raise exception 'Follow-up task overrode No Response';end if;
 insert into public.call_logs(phone_number,rep_name,call_type) values('0000000003',m.display_name,'Call Initiated · Mobile') returning id into cid;
 insert into public.activities(activity_type,title,owner_name,status,due_date,service_details)
 values('Task','Follow-up edited in Tasks',m.display_name,'Pending',now()+interval '1 day',
        jsonb_build_object('source','Call follow-up','call_log_id',cid)),
       ('Task','Independent lead follow-up',m.display_name,'Pending',now()+interval '1 day',
        jsonb_build_object('source','CRM note follow-up'));
 if pg_temp.metric(m.display_name,today,'calls_connected')<>connected_before+7 then raise exception 'An explicitly linked follow-up task did not count';end if;
 insert into public.activities(activity_type,title,owner_name,status,notes,service_details)
 values('Call','Saved update for same follow-up call',m.display_name,'Completed','Follow-up discussed',
        jsonb_build_object('call_log_id',cid));
 if pg_temp.metric(m.display_name,today,'calls_made')<>calls_before+9 or pg_temp.metric(m.display_name,today,'calls_connected')<>connected_before+7 or pg_temp.metric(m.display_name,today,'follow_up_calls_connected')<>follow_before+1 then raise exception 'Saved call updates were duplicated or started calls changed';end if;
 start_ts:=(d::text||'T10:00:00+05:30')::timestamptz;
 insert into public.activities(activity_type,title,owner_name,status,due_date,related_to_type,related_to_id,meeting_mode) values('Meeting','Manual matching meeting',m.display_name,'Completed',start_ts,'Client',a,'virtual') returning id into manual_meeting;
 event:=jsonb_build_object('event_id','test-event','status','confirmed','title','Calendar matching meeting','starts_at',start_ts,'ends_at',start_ts+interval '1 hour','related_type','Client','related_id',a,'mode','virtual','updated','revision1','existing_activity_id',manual_meeting);
 perform public.save_calendar_meetings(jsonb_build_array(event));perform public.save_calendar_meetings(jsonb_build_array(event));
 if pg_temp.metric(m.display_name,d,'vc_meetings')<>vc_before+1 or (select count(*) from public.activities where calendar_event_id='test-event' and calendar_user_id=m.id)<>1 then raise exception 'Calendar/manual meeting duplicated';end if;
 perform public.save_calendar_meetings(jsonb_build_array(jsonb_build_object('event_id','test-event','status','cancelled','updated','revision2')));
 if pg_temp.metric(m.display_name,d,'vc_meetings')<>vc_before then raise exception 'Cancelled meeting counted as held';end if;
 event:=event||jsonb_build_object('updated','revision3');perform public.save_calendar_meetings(jsonb_build_array(event));perform public.confirm_calendar_meeting(manual_meeting,'Held','virtual');
 if pg_temp.metric(m.display_name,d,'vc_meetings')<>vc_before+1 then raise exception 'Held confirmation did not count';end if;
 event:=event||jsonb_build_object('starts_at',now()+interval '1 day','ends_at',now()+interval '2 days','updated','revision4');perform public.save_calendar_meetings(jsonb_build_array(event));
 if pg_temp.metric(m.display_name,d,'vc_meetings')<>vc_before then raise exception 'Rescheduled meeting retained old held credit';end if;
 rejected:=false;begin perform public.confirm_calendar_meeting(manual_meeting,'Held','virtual');exception when others then rejected:=true;end;if not rejected then raise exception 'Future meeting marked held';end if;
 rejected:=false;begin perform public.record_proposal_share(other_a,d);exception when others then rejected:=true;end;if not rejected then raise exception 'Cross-owner proposal allowed';end if;
 rejected:=false;begin perform public.convert_lead_to_client(other_l,d);exception when others then rejected:=true;end;if not rejected then raise exception 'Cross-owner conversion allowed';end if;
 rejected:=false;begin perform public.save_calendar_meetings(jsonb_build_array(jsonb_build_object('event_id','forbidden','related_type','Client','related_id',other_a,'starts_at',start_ts,'ends_at',start_ts,'status','confirmed')));exception when insufficient_privilege then rejected:=true;end;if not rejected then raise exception 'Calendar linked another owner';end if;
 rejected:=false;begin perform public.create_client_group_with_onboarding(jsonb_build_object('id',gen_random_uuid(),'name',company||' ROLLBACK','owner_name',m.display_name,'onboarded_on',today+1));exception when others then rejected:=true;end;
 if not rejected or exists(select 1 from public.accounts where name=company||' ROLLBACK') then raise exception 'Invalid onboarding left a partial client';end if;
 if exists(select 1 from public.accounts where id=other_a) or exists(select 1 from public.leads where id=other_l) then raise exception 'Cross-owner rows became visible';end if;
 a:=gen_random_uuid();
 converted:=public.create_client_group_with_onboarding(jsonb_build_object('id',a,'name',company||' ATOMIC','owner_name',m.display_name,'onboarded_on',d));
 again:=public.create_client_group_with_onboarding(jsonb_build_object('id',a,'name',company||' ATOMIC','owner_name',m.display_name,'onboarded_on',d));
 if converted<>again or not exists(select 1 from public.accounts where id=a and onboarded_on=d) then raise exception 'Atomic creation/onboarding retry failed';end if;
 execute 'reset role';
end $test$;
-- Public callers cannot invoke any of the automation endpoints.
do $$begin
 if has_function_privilege('anon','public.performance_auto_counts(date,date)','execute') or has_function_privilege('anon','public.save_calendar_meetings(jsonb)','execute') or has_function_privilege('anon','public.convert_lead_to_client(uuid,date)','execute') then raise exception 'Anonymous automation access';end if;
end $$;

select set_config('request.jwt.claim.sub',(select id::text from automation_members where display_name='Nuzhat K'),true);
select set_config('request.jwt.claims',json_build_object('sub',(select id from automation_members where display_name='Nuzhat K'),'role','authenticated')::text,true);
select set_config('request.headers',json_build_object('x-zodiac-device-token',(select device_token from automation_members where display_name='Nuzhat K'))::text,true);
set local role authenticated;
do $$declare d date:=(now() at time zone 'Asia/Kolkata')::date; b int;begin
 b:=pg_temp.metric('Nuzhat K',d,'proposals_shared');
 insert into public.accounts(name,owner_name,notes) values('Alias regression '||gen_random_uuid(),'Nuzhat','Proposal shared on '||to_char(d,'DD.MM.YYYY'));
 if pg_temp.metric('Nuzhat K',d,'proposals_shared')<>b+1 or (select count(*) from public.performance_auto_counts(d,d) where owner_name='Nuzhat K' and event_date=d)<>1 then raise exception 'Legacy owner alias lost its automatic count';end if;
end $$;
reset role;
select set_config('request.jwt.claim.sub',(select id::text from automation_members where display_name='Edward D'),true);
select set_config('request.headers','{}',true);
set local role authenticated;
do $$declare denied boolean:=false;begin
 if public.performance_access() then raise exception 'Device gate was bypassed';end if;
 begin perform public.performance_auto_counts(current_date,current_date);exception when insufficient_privilege then denied:=true;end;
 if not denied then raise exception 'Unapproved device read automated performance';end if;
end $$;
reset role;
rollback;
