-- Add agreement inputs without rewriting any historical contract values.
alter table public.client_contracts add column agreement_details jsonb not null default '{}'::jsonb
  check (jsonb_typeof(agreement_details) = 'object');
-- An agreement's signing status is independent of client activity status.
alter table public.client_contracts alter column activity_status drop not null;

create function public.create_client_group_with_agreement(p_client jsonb,p_contract jsonb default null,p_contacts jsonb default '[]'::jsonb)
returns uuid language plpgsql security invoker set search_path='' as $$
declare aid uuid; a public.accounts; d public.client_contracts; saved public.client_contracts;
begin
 if auth.uid() is null or not private.crm_access_approved() then raise exception 'Approved CRM access is required' using errcode='42501'; end if;
 if p_contract is not null and p_contract<>'null'::jsonb then
  if jsonb_typeof(p_contract) is distinct from 'object' or jsonb_typeof(p_contract->'agreement_details') is distinct from 'object' then raise exception 'Invalid agreement details'; end if;
  if exists(select 1 from jsonb_each(p_contract) x where x.key<>all(array['activity_status','recruiter','approach_date','visit_date','mandate_received_date','terms','notes','agreement_details']) or (x.key<>'agreement_details' and jsonb_typeof(x.value) not in ('string','null'))) then raise exception 'Unsupported contract field'; end if;
  d:=jsonb_populate_record(null::public.client_contracts,p_contract);
 end if;
 if p_client ? 'onboarded_on' then aid:=public.create_client_group_with_onboarding(p_client,null,p_contacts);
 else aid:=public.create_client_group(p_client,null,p_contacts); end if;
 if p_contract is null or p_contract='null'::jsonb then return aid; end if;
 select * into a from public.accounts where id=aid;
 if not found then raise exception 'Client is unavailable'; end if;
 insert into public.client_contracts(account_id,owner_name,activity_status,recruiter,approach_date,visit_date,mandate_received_date,terms,notes,agreement_details)
 values(aid,a.owner_name,d.activity_status,d.recruiter,d.approach_date,d.visit_date,d.mandate_received_date,d.terms,d.notes,d.agreement_details)
 on conflict(account_id) do nothing returning * into saved;
 if not found then
  select * into saved from public.client_contracts where account_id=aid;
  if not found or row(saved.owner_name,saved.activity_status,saved.recruiter,saved.approach_date,saved.visit_date,saved.mandate_received_date,saved.terms,saved.notes,saved.agreement_details)
    is distinct from row(a.owner_name,d.activity_status,d.recruiter,d.approach_date,d.visit_date,d.mandate_received_date,d.terms,d.notes,d.agreement_details) then
   raise exception 'This request was saved with different agreement details. Refresh Clients before retrying.';
  end if;
 end if;
 return aid;
end $$;
revoke all on function public.create_client_group_with_agreement(jsonb,jsonb,jsonb) from public,anon;
grant execute on function public.create_client_group_with_agreement(jsonb,jsonb,jsonb) to authenticated;
