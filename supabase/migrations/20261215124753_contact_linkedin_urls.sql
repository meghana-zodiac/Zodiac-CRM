-- Optional personal profile URLs; preserve all existing records and RLS policies.
alter table public.leads add column linkedin_url text;
alter table public.contacts add column linkedin_url text;
alter table public.leads add constraint leads_linkedin_url_check check(linkedin_url is null or (length(linkedin_url)<=2048 and linkedin_url ~* '^https://([a-z0-9-]+\.)*linkedin\.com/'));
alter table public.contacts add constraint contacts_linkedin_url_check check(linkedin_url is null or (length(linkedin_url)<=2048 and linkedin_url ~* '^https://([a-z0-9-]+\.)*linkedin\.com/'));

-- Preserve separate named HR contacts even if they share an email, and retain secondary emails.
create or replace function public.convert_lead_to_client(p_lead uuid,p_onboarded date) returns uuid language plpgsql security invoker set search_path='' as $$
declare l public.leads;a public.accounts;c public.leads; contact_id uuid;begin
 if not private.crm_access_approved() then raise exception 'Approved device access required' using errcode='42501';end if;
 if p_onboarded is null or p_onboarded>(now() at time zone 'Asia/Kolkata')::date then raise exception 'Choose a confirmed onboarding date';end if;
 select * into strict l from public.leads where id=p_lead for update;
 if l.owner_name is null then raise exception 'Assign a BD owner first';end if;
 perform pg_advisory_xact_lock(hashtextextended(lower(btrim(l.company_name))||'|'||lower(l.owner_name),0));
 if l.converted_account_id is not null then return l.converted_account_id;end if;
 if (select count(*) from public.accounts where lower(btrim(name))=lower(btrim(l.company_name)) and owner_name=l.owner_name)>1 then raise exception 'More than one matching client exists. Review Clients first.';end if;
 select * into a from public.accounts where lower(btrim(name))=lower(btrim(l.company_name)) and owner_name=l.owner_name for update;
 if not found then
  insert into public.accounts(name,owner_name,industry,city,phone,phone_2,landline,notes,onboarded_on)
   values(l.company_name,l.owner_name,l.industry,l.city,l.phone,l.phone_2,l.landline,l.notes,p_onboarded) returning * into a;
 elsif a.onboarded_on is null then update public.accounts set onboarded_on=p_onboarded where id=a.id;end if;
 for c in select * from public.leads where owner_name=l.owner_name and lower(btrim(company_name))=lower(btrim(l.company_name)) loop
  if nullif(btrim(c.contact_name),'') is not null and not exists(select 1 from public.contacts where account_id=a.id and (lower(regexp_replace(btrim(concat_ws(' ',first_name,last_name)),'^(mr|mrs|ms|dr)[.]?[[:space:]]+','','i'))=lower(regexp_replace(btrim(c.contact_name),'^(mr|mrs|ms|dr)[.]?[[:space:]]+','','i')))) then
   insert into public.contacts(account_id,owner_name,last_name,title,phone,phone_2,landline,email,linkedin_url,email_addresses)
    values(a.id,a.owner_name,c.contact_name,c.designation,c.phone,c.phone_2,c.landline,coalesce(nullif(c.email,''),nullif(c.email_2,'')),c.linkedin_url,array(select distinct e from unnest(array[c.email,c.email_2]) e where nullif(btrim(e),'') is not null));
  end if;
  if c.linkedin_url is not null then
   update public.contacts x set linkedin_url=c.linkedin_url where x.account_id=a.id and x.linkedin_url is null
    and lower(regexp_replace(btrim(concat_ws(' ',x.first_name,x.last_name)),'^(mr|mrs|ms|dr)[.]?[[:space:]]+','','i'))=lower(regexp_replace(btrim(c.contact_name),'^(mr|mrs|ms|dr)[.]?[[:space:]]+','','i'));
  end if;
 end loop;
 update public.leads set converted_account_id=a.id,status='Converted' where owner_name=l.owner_name and lower(btrim(company_name))=lower(btrim(l.company_name));
 return a.id;
end $$;

create or replace function public.create_client_group(p_client jsonb,p_contract jsonb default null,p_contacts jsonb default '[]')
returns uuid language plpgsql security invoker set search_path='' as $$
declare aid uuid; a public.accounts; c public.contacts; saved public.contacts; item jsonb; was_existing boolean; priority_value text; shared text[]; remarks text;
begin
 if auth.uid() is null or not private.crm_access_approved() then raise exception 'Approved CRM access is required' using errcode='42501'; end if;
 if jsonb_typeof(p_client) is distinct from 'object' or jsonb_typeof(p_contacts) is distinct from 'array' then raise exception 'Invalid client or contacts'; end if;
 aid:=(p_client->>'id')::uuid;
 if aid is null then raise exception 'Request ID required'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(aid::text,0));
 select * into a from public.accounts where id=aid; was_existing:=found;
 priority_value:=nullif(btrim(p_client->>'priority'),''); remarks:=nullif(btrim(p_client->>'notes'),'');
 if p_client ? 'email_addresses' and jsonb_typeof(p_client->'email_addresses') is distinct from 'array' then raise exception 'Company emails must be a list'; end if;
 select coalesce(array_agg(value),'{}') into shared from jsonb_array_elements_text(coalesce(p_client->'email_addresses','[]'::jsonb));
 if was_existing and (row(a.priority,a.email_addresses,a.notes) is distinct from row(priority_value,shared,remarks)) then raise exception 'This request was saved with different company details. Refresh Clients before retrying.'; end if;
 if was_existing and exists(select 1 from public.contacts x where x.account_id=aid and not exists(select 1 from jsonb_array_elements(p_contacts) j where (j->>'id')::uuid=x.id)) then raise exception 'This request already has different contacts. Refresh Clients before retrying.'; end if;
 aid:=public.create_client_with_contract(p_client-array['priority','email_addresses','notes'],p_contract);
 select * into a from public.accounts where id=aid;
 if not was_existing then update public.accounts set priority=priority_value,email_addresses=shared,notes=remarks where id=aid; end if;
 for item in select value from jsonb_array_elements(p_contacts) loop
  if jsonb_typeof(item) is distinct from 'object' or exists(select 1 from jsonb_object_keys(item) k where k<>all(array['id','first_name','last_name','title','phone','landline','email','email_addresses','linkedin_url'])) then raise exception 'Unsupported contact details'; end if;
  c:=jsonb_populate_record(null::public.contacts,item); c.account_id:=aid; c.owner_name:=a.owner_name;
  if c.id is null or nullif(btrim(concat_ws(' ',c.first_name,c.last_name)),'') is null then raise exception 'Each HR contact needs a name and request ID'; end if;
  c.email_addresses:=coalesce(c.email_addresses,'{}');
  insert into public.contacts(id,account_id,owner_name,first_name,last_name,title,phone,landline,email,email_addresses,linkedin_url)
   values(c.id,c.account_id,c.owner_name,c.first_name,c.last_name,c.title,c.phone,c.landline,c.email,c.email_addresses,c.linkedin_url)
   on conflict(id) do nothing returning * into saved;
  if not found then
   select * into saved from public.contacts where id=c.id;
   if not found or row(saved.account_id,saved.owner_name,saved.first_name,saved.last_name,saved.title,saved.phone,saved.landline,saved.email,saved.email_addresses,saved.linkedin_url)
    is distinct from row(c.account_id,c.owner_name,c.first_name,c.last_name,c.title,c.phone,c.landline,c.email,c.email_addresses,c.linkedin_url) then raise exception 'A contact was saved with different details. Refresh Clients before retrying.'; end if;
  end if;
 end loop;
 return aid;
end;
$$;
