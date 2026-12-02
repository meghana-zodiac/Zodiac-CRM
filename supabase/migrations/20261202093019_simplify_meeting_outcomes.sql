-- Add an atomic review operation; existing meetings and policies are unchanged.
create or replace function public.save_meeting_review(
 p_id uuid, p_review_id uuid, p_expected_updated_at timestamptz, p_outcome text,
 p_mode text, p_notes text, p_rescheduled_at timestamptz default null,
 p_followup_id uuid default null, p_followup_at timestamptz default null,
 p_followup_title text default null
) returns void language plpgsql security invoker set search_path='' as $$
declare a public.activities; task public.activities; task_id uuid; info jsonb;begin
 if not private.crm_access_approved() then raise exception 'Approved device access required' using errcode='42501';end if;
 select * into strict a from public.activities where id=p_id and activity_type='Meeting' for update;
 if p_review_id is null or p_outcome is null or p_outcome not in ('Held','Cancelled','Rescheduled') then raise exception 'Choose a meeting outcome';end if;
 if a.service_details->>'meeting_review_id'=p_review_id::text then return;end if;
 if a.updated_at is distinct from p_expected_updated_at then raise exception 'This meeting changed. Close this form and reopen it before saving.';end if;
 if p_mode is not null and p_mode not in ('virtual','in_person') then raise exception 'Choose the meeting type';end if;
 if p_followup_at is not null and (p_followup_id is null or nullif(btrim(p_followup_title),'') is null) then raise exception 'Add a follow-up action and date';end if;
 if p_followup_at is not null and p_followup_at<=now() then raise exception 'Choose a future follow-up date';end if;
 if p_outcome='Rescheduled' and a.calendar_event_id is null and (p_rescheduled_at is null or p_rescheduled_at<=now()) then raise exception 'Choose the new meeting date and time';end if;
 if p_outcome='Held' and (a.due_date is null or a.due_date>now() or coalesce((a.service_details->>'ends_at')::timestamptz,a.due_date)>now() and a.calendar_event_id is not null or a.service_details->>'calendar_status'='cancelled') then raise exception 'Confirm Held only after the meeting has ended';end if;
 info:=coalesce(a.service_details,'{}'::jsonb)||jsonb_build_object('meeting_review_id',p_review_id);
 if p_outcome='Rescheduled' and a.calendar_event_id is null then
  info:=info||jsonb_build_object('meeting_previous_dates',coalesce(info->'meeting_previous_dates','[]'::jsonb)||jsonb_build_array(a.due_date));
 end if;
 if p_followup_at is not null then
  task_id:=coalesce(nullif(info->>'meeting_followup_id','')::uuid,p_followup_id);
  select * into task from public.activities where id=task_id for update;
  if found then
   if task.activity_type<>'Task' or task.service_details->>'source_meeting_id' is distinct from a.id::text or task.owner_name is distinct from a.owner_name then raise exception 'Follow-up record conflict';end if;
   update public.activities set title=btrim(p_followup_title),due_date=p_followup_at,updated_at=now() where id=task.id;
  else
   insert into public.activities(id,activity_type,title,owner_name,status,priority,due_date,related_to_id,related_to_type,service_details)
   values(task_id,'Task',btrim(p_followup_title),a.owner_name,'Pending','Medium',p_followup_at,a.related_to_id,a.related_to_type,jsonb_build_object('source_meeting_id',a.id));
  end if;
  info:=info||jsonb_build_object('meeting_followup_id',task_id);
 end if;
 update public.activities set
  meeting_outcome=p_outcome, meeting_mode=coalesce(p_mode,meeting_mode),notes=nullif(btrim(p_notes),''),
  due_date=case when p_outcome='Rescheduled' and calendar_event_id is null then p_rescheduled_at else due_date end,
  meeting_held_on=case when p_outcome='Held' then (due_date at time zone 'Asia/Kolkata')::date else null end,
  status=case when p_outcome='Held' then 'Completed'::public.activity_status else 'Pending'::public.activity_status end,
  completed_at=case when p_outcome='Held' then now() else null end,
  service_details=info,updated_at=now() where id=a.id;
end $$;
revoke all on function public.save_meeting_review(uuid,uuid,timestamptz,text,text,text,timestamptz,uuid,timestamptz,text) from public,anon;
grant execute on function public.save_meeting_review(uuid,uuid,timestamptz,text,text,text,timestamptz,uuid,timestamptz,text) to authenticated;
