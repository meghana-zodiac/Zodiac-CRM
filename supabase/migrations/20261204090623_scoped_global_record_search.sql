-- Read-only search. Caller permissions and existing RLS remain in force.
create or replace function public.search_crm_records(p_query text, p_owner text default 'all', p_limit integer default 10)
returns table(id uuid,kind text,title text,subtitle text,owner_name text,total_count bigint)
language plpgsql stable security invoker set search_path=''
as $function$
declare
 needle text:=lower(left(regexp_replace(btrim(coalesce(p_query,'')),'[[:space:]]+',' ','g'),120));
 scoped_owner text;
 digits text;
 cap integer:=greatest(1,least(coalesce(p_limit,10),50));
begin
 if auth.uid() is null or not private.crm_access_approved() then raise exception 'Approved CRM access is required' using errcode='42501'; end if;
 if length(needle)<2 then return;end if;
 if private.crm_access_admin() then
  scoped_owner:=case when p_owner is null or p_owner='all' then null else lower(btrim(p_owner)) end;
 else
  scoped_owner:=lower(btrim(private.crm_current_owner()));
  if scoped_owner is null or scoped_owner='' then return;end if;
 end if;
 if scoped_owner='nuzhat' then scoped_owner:='nuzhat k';end if;
 digits:=case when needle ~ '^[+()0-9 .-]+$' then nullif(regexp_replace(needle,'[^0-9]','','g'),'') else null end;
 return query
 with records as (
  select l.id,'Lead'::text as kind,coalesce(nullif(l.company_name,''),l.contact_name,'Lead') as title,
   concat_ws(' · ',nullif(l.contact_name,''),nullif(l.designation,''),nullif(l.email,''),nullif(l.phone,'')) as subtitle,l.owner_name,
   lower(concat_ws(' ',l.company_name,l.contact_name,l.designation,l.city,l.email,l.email_2,l.phone,l.phone_2,l.landline)) as haystack,
   concat_ws(' ',regexp_replace(l.phone,'[^0-9]','','g'),regexp_replace(l.phone_2,'[^0-9]','','g'),regexp_replace(l.landline,'[^0-9]','','g')) as phones
  from public.leads l
  union all
  select a.id,'Client',a.name,concat_ws(' · ',nullif(a.industry,''),nullif(a.city,''),nullif(a.phone,'')),a.owner_name,
   lower(concat_ws(' ',a.name,a.industry,a.city,a.website,a.phone,a.phone_2,a.landline,array_to_string(a.email_addresses,' '))),
   concat_ws(' ',regexp_replace(a.phone,'[^0-9]','','g'),regexp_replace(a.phone_2,'[^0-9]','','g'),regexp_replace(a.landline,'[^0-9]','','g'))
  from public.accounts a
  union all
  select c.id,'Contact',concat_ws(' ',c.first_name,c.last_name),concat_ws(' · ',a.name,nullif(c.title,''),nullif(c.email,''),nullif(c.phone,'')),c.owner_name,
   lower(concat_ws(' ',c.first_name,c.last_name,c.title,a.name,c.email,array_to_string(c.email_addresses,' '),c.phone,c.phone_2,c.landline)),
   concat_ws(' ',regexp_replace(c.phone,'[^0-9]','','g'),regexp_replace(c.phone_2,'[^0-9]','','g'),regexp_replace(c.landline,'[^0-9]','','g'))
  from public.contacts c left join public.accounts a on a.id=c.account_id
 ), matches as (
  select r.*,case when lower(r.title)=needle then 0 when strpos(lower(r.title),needle)=1 then 1 else 2 end as relevance
  from records r
  where (scoped_owner is null or case when lower(btrim(r.owner_name))='nuzhat' then 'nuzhat k' else lower(btrim(r.owner_name)) end=scoped_owner)
   and ((length(digits)>=3 and strpos(r.phones,digits)>0) or not exists(select 1 from regexp_split_to_table(needle,'[[:space:]]+') t(word) where strpos(r.haystack,t.word)=0))
 ), ranked as (
  select m.*,count(*) over(partition by m.kind) as found_count,row_number() over(partition by m.kind order by m.relevance,lower(m.title),m.id) as row_num from matches m
 )
 select r.id,r.kind,r.title,r.subtitle,r.owner_name,r.found_count from ranked r where r.row_num<=cap order by r.kind,r.relevance,lower(r.title),r.id;
end;
$function$;
revoke all on function public.search_crm_records(text,text,integer) from public,anon;
grant execute on function public.search_crm_records(text,text,integer) to authenticated;
