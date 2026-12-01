-- Permission context is constant for a request. Cache it once instead of
-- re-running device/member lookups for every row in a full lead listing.
-- No SECURITY DEFINER, service role, or row-security bypass is introduced.
create or replace function private.crm_request_owner_labels() returns text[]
language sql stable security invoker set search_path='' as $$
 select coalesce((select array[lower(btrim(m.display_name)),lower(btrim(m.email))] ||
  case when lower(btrim(m.display_name))='nuzhat k' then array['nuzhat'] else '{}'::text[] end
 from public.bd_team_members m where m.id=(select auth.uid()) and m.active and m.access_status='approved'),'{}'::text[])
$$;
revoke all on function private.crm_request_owner_labels() from public,anon;
grant execute on function private.crm_request_owner_labels() to authenticated;
alter policy "Assigned BD members and admins can access leads" on public.leads using ((select private.crm_access_approved()) and ((select private.crm_access_admin()) or lower(btrim(coalesce(owner_name,'')))=any ((select private.crm_request_owner_labels())::text[]))) with check ((select private.crm_access_approved()) and ((select private.crm_access_admin()) or lower(btrim(coalesce(owner_name,'')))=any ((select private.crm_request_owner_labels())::text[])));
alter policy "Owner or admin only" on public.accounts using ((select private.crm_access_approved()) and ((select private.crm_access_admin()) or lower(btrim(coalesce(owner_name,'')))=any ((select private.crm_request_owner_labels())::text[]))) with check ((select private.crm_access_approved()) and ((select private.crm_access_admin()) or lower(btrim(coalesce(owner_name,'')))=any ((select private.crm_request_owner_labels())::text[])));
alter policy "Owner or admin only" on public.activities using ((select private.crm_access_approved()) and ((select private.crm_access_admin()) or lower(btrim(coalesce(owner_name,'')))=any ((select private.crm_request_owner_labels())::text[]))) with check ((select private.crm_access_approved()) and ((select private.crm_access_admin()) or lower(btrim(coalesce(owner_name,'')))=any ((select private.crm_request_owner_labels())::text[])));
alter policy "Owner or admin only" on public.call_logs using ((select private.crm_access_approved()) and ((select private.crm_access_admin()) or lower(btrim(coalesce(rep_name,'')))=any ((select private.crm_request_owner_labels())::text[]))) with check ((select private.crm_access_approved()) and ((select private.crm_access_admin()) or lower(btrim(coalesce(rep_name,'')))=any ((select private.crm_request_owner_labels())::text[])));
alter policy "Contract owners and admins can read" on public.client_contracts using ((select private.crm_access_approved()) and ((select private.crm_access_admin()) or lower(btrim(coalesce(owner_name,'')))=any ((select private.crm_request_owner_labels())::text[])));
alter policy "Contract owners and admins can insert" on public.client_contracts with check (
 (select private.crm_access_approved()) and ((select private.crm_access_admin()) or lower(btrim(coalesce(owner_name,'')))=any ((select private.crm_request_owner_labels())::text[])) and exists(select 1 from public.accounts a where a.id=client_contracts.account_id));
alter policy "Contract owners and admins can update" on public.client_contracts using ((select private.crm_access_approved()) and ((select private.crm_access_admin()) or lower(btrim(coalesce(owner_name,'')))=any ((select private.crm_request_owner_labels())::text[]))) with check (
 (select private.crm_access_approved()) and ((select private.crm_access_admin()) or lower(btrim(coalesce(owner_name,'')))=any ((select private.crm_request_owner_labels())::text[])) and exists(select 1 from public.accounts a where a.id=client_contracts.account_id));
create index leads_created_at_id_desc_idx on public.leads(created_at desc,id desc);
