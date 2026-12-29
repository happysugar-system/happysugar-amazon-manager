-- Additive group submission claim. Existing single submission and ASIN policy unchanged.
alter table public.hs_research_dispatch add column if not exists parent_sku text;
create or replace function hs_research_private.guard_new_variation() returns trigger
language plpgsql security definer set search_path='' as $$
declare g text;
begin
 if new.research_details->>'type' is distinct from 'variation' then return new; end if;
 g:=new.research_details->>'variation_group';
 if g is null or g !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return new; end if;
 perform pg_advisory_xact_lock(hashtextextended('hs-var:'||new.owner_id||':'||new.store||':'||g,0));
 if exists(select 1 from public.hs_research_candidates c join public.hs_research_dispatch d on d.candidate_id=c.id
 where c.owner_id=new.owner_id and c.store=new.store and c.research_details->>'variation_group'=g and c.research_details->>'type'='variation') then
 raise exception '提出処理が開始済みのグループです'; end if;
 return new;
end $$;
revoke all on function hs_research_private.guard_new_variation() from public,anon,authenticated;
create trigger hs_research_variation_guard before insert or update of research_details,store on public.hs_research_candidates for each row execute function hs_research_private.guard_new_variation();
create or replace function public.hs_research_variation_claim(p_owner uuid,p_store text,p_group text,p_expected jsonb) returns boolean
language plpgsql security definer set search_path='' as $$
declare n int; c record; members jsonb:='[]'::jsonb;
begin
 if p_group is null or p_group !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' or jsonb_typeof(p_expected) is distinct from 'array' then return false;end if;
 n:=jsonb_array_length(p_expected);if n<2 or n>4 then return false;end if;
 if not exists(select 1 from public.staff_profiles s where s.user_id=p_owner and s.active and s.display_name<>'スタッフテスト') then return false;end if;
 perform pg_advisory_xact_lock(hashtextextended('hs-var:'||p_owner||':'||p_store||':'||p_group,0));
 for c in select a.id,a.updated_at,a.status from public.hs_research_candidates a where a.owner_id=p_owner and a.store=p_store and a.research_details->>'type'='variation' and a.research_details->>'variation_group'=p_group order by a.created_at,a.id for update loop
  if c.status<>'draft' or exists(select 1 from public.hs_research_dispatch d where d.candidate_id=c.id) then return false;end if;
  members:=members||jsonb_build_array(jsonb_build_object('id',c.id,'updated_at',c.updated_at));
 end loop;
 if jsonb_array_length(members)<>n then return false;end if;
 for c in select m.value as actual,e.value as expected from jsonb_array_elements(members) with ordinality m(value,i) join jsonb_array_elements(p_expected) with ordinality e(value,i) using(i) loop
  if c.actual->>'id' is distinct from c.expected->>'id' or (c.actual->>'updated_at')::timestamptz is distinct from (c.expected->>'updated_at')::timestamptz then return false;end if;
 end loop;
 insert into public.hs_research_dispatch(candidate_id,status) select (x->>'id')::uuid,'sending' from jsonb_array_elements(members) x;
 return true;
end $$;
revoke all on function public.hs_research_variation_claim(uuid,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.hs_research_variation_claim(uuid,text,text,jsonb) to service_role;
