-- Reuse the daily and monthly history; retain the exact sheet provenance.
alter table public.poa_entries add column source_meta jsonb not null default '{}'::jsonb;
alter table public.poa_entries add column calls_connected integer check (calls_connected >= 0);
alter table public.cag_monthly_summary add column source_meta jsonb not null default '{}'::jsonb;

-- Targets are readable by the owner but may only be changed by approved admins.
-- Invoker semantics preserve existing device and record-ownership checks.
create or replace function private.protect_performance_targets()
returns trigger language plpgsql security invoker set search_path='' as $$
declare old_values jsonb := '{}'::jsonb; new_values jsonb; fields text[]; field text; admin boolean;
begin
 if current_user not in ('authenticated','anon') then return new; end if;
 select exists(select 1 from public.bd_team_members where id=(select auth.uid()) and active and access_status='approved' and access_role='primary_admin' and private.crm_access_approved()) into admin;
 if admin then return new; end if;
 if tg_op='UPDATE' then old_values:=to_jsonb(old); end if;
 new_values:=to_jsonb(new);
 fields:=case when tg_table_name='poa_entries' then array['target_leads','target_follow_up_calls','target_calls_connected','target_proposals_shared','target_vc_meetings','target_f2f_meetings','target_clients_onboarded'] else array['clients_acquired_target','bookings_target','recruitment_revenue_target'] end;
 foreach field in array fields loop
  if coalesce((new_values->>field)::numeric,0)<>coalesce((old_values->>field)::numeric,0) then
   raise exception 'Only an approved administrator can change performance targets' using errcode='42501';
  end if;
 end loop;
 -- Historical attribution and ownership cannot be altered by an executive.
 if tg_op='UPDATE' and (new_values->>'team_member' is distinct from old_values->>'team_member' or new_values->>'date' is distinct from old_values->>'date' or new_values->>'month' is distinct from old_values->>'month') then
  raise exception 'The report owner and period cannot be changed' using errcode='42501';
 end if;
 return new;
end $$;
revoke all on function private.protect_performance_targets() from public,anon;
grant execute on function private.protect_performance_targets() to authenticated;
create trigger protect_performance_targets before insert or update on public.poa_entries for each row execute function private.protect_performance_targets();
create trigger protect_performance_targets before insert or update on public.cag_monthly_summary for each row execute function private.protect_performance_targets();

-- Replacing an ALL policy prevents an executive deleting a target-bearing report.
do $$ declare tab text; begin
 foreach tab in array array['poa_entries','cag_monthly_summary'] loop
  execute format('drop policy "Owner or admin only" on public.%I',tab);
  execute format('create policy "Performance read" on public.%I for select to authenticated using ((select private.crm_owner_access(team_member)))',tab);
  execute format('create policy "Performance insert" on public.%I for insert to authenticated with check ((select private.crm_owner_access(team_member)))',tab);
  execute format('create policy "Performance update" on public.%I for update to authenticated using ((select private.crm_owner_access(team_member))) with check ((select private.crm_owner_access(team_member)))',tab);
  execute format('create policy "Performance admin delete" on public.%I for delete to authenticated using (private.crm_access_approved() and exists(select 1 from public.bd_team_members where id=(select auth.uid()) and active and access_status=''approved'' and access_role=''primary_admin''))',tab);
 end loop;
end $$;
drop policy "Owner or admin only" on public.kra_targets;
create policy "KRA read" on public.kra_targets for select to authenticated using ((select private.crm_owner_access(team_member)));
create policy "KRA admin write" on public.kra_targets for all to authenticated using (private.crm_access_approved() and exists(select 1 from public.bd_team_members where id=(select auth.uid()) and active and access_status='approved' and access_role='primary_admin')) with check (private.crm_access_approved() and exists(select 1 from public.bd_team_members where id=(select auth.uid()) and active and access_status='approved' and access_role='primary_admin'));
