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
   insert into public.contacts(account_id,owner_name,last_name,title,phone,phone_2,landline,email,email_addresses)
    values(a.id,a.owner_name,c.contact_name,c.designation,c.phone,c.phone_2,c.landline,coalesce(nullif(c.email,''),nullif(c.email_2,'')),array(select distinct e from unnest(array[c.email,c.email_2]) e where nullif(btrim(e),'') is not null));
  end if;
 end loop;
 update public.leads set converted_account_id=a.id,status='Converted' where owner_name=l.owner_name and lower(btrim(company_name))=lower(btrim(l.company_name));
 return a.id;
end $$;
