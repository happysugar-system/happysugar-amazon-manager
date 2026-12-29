-- Preserve global active reservations; allow same ASIN only inside one owner's store-scoped variation group.
-- The partial unique index retains database enforcement for ordinary candidates.
create index hs_research_asin_reservation_lookup on public.hs_research_candidates(asin) where asin is not null;
create unique index hs_research_store_asin_nonvariation_unique
 on public.hs_research_candidates(store,asin)
 where asin is not null and not coalesce(research_details->>'type'='variation' and research_details->>'variation_group' ~ '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$',false);
create or replace function hs_research_private.guard_reservation() returns trigger
language plpgsql security definer set search_path='' as $$
declare g text; old_g text;
begin
 if new.asin is null then return new; end if;
 if new.research_details->>'type'='variation' and new.research_details->>'variation_group' ~ '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$' then g:=new.research_details->>'variation_group';end if;
 if tg_op='UPDATE' then
  if old.research_details->>'type'='variation' and old.research_details->>'variation_group' ~ '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$' then old_g:=old.research_details->>'variation_group';end if;
  if old.asin is not distinct from new.asin and old.store=new.store and old.owner_id=new.owner_id and old_g is not distinct from g and (old.status<>'rejected' or new.status='rejected') then return new;end if;
 end if;
 perform pg_advisory_xact_lock(hashtextextended('hs-research:'||new.asin,0));
 if exists(select 1 from public.hs_research_candidates c
  where c.asin=new.asin and c.id<>new.id
  and (c.store=new.store or (new.status<>'rejected' and c.status<>'rejected'))
  and not coalesce(g is not null and c.store=new.store and c.owner_id=new.owner_id and c.research_details->>'type'='variation' and c.research_details->>'variation_group'=g,false)
 ) then raise exception using errcode='23505',message='リサーチ候補は既に確保されています';end if;
 return new;
end $$;
drop trigger hs_research_reservation on public.hs_research_candidates;
create trigger hs_research_reservation before insert or update of asin,store,status,research_details,owner_id on public.hs_research_candidates
 for each row execute function hs_research_private.guard_reservation();
drop index public.hs_research_store_asin_unique;
-- Join immutable submitted research to the exact allocated OurSKU, without overwriting procurement master fields.
-- Existing RLS is retained by security_invoker, including staff owner and admin rules.
create view public.hs_research_master_supplier_links with (security_invoker=true) as
 select d.our_sku,d.parent_sku,c.store,c.id as candidate_id,c.owner_id,p.ordinality as component_no,
 p.value->>'supplier_url' as primary_url,p.value->>'color' as primary_color,p.value->>'size' as primary_size,
 case when p.value->>'supplier_url2_purpose'='backup' then p.value->>'supplier_url2' end as backup_url,
 case when p.value->>'supplier_url2_purpose'='backup' then p.value->>'color2' end as backup_color,
 case when p.value->>'supplier_url2_purpose'='backup' then p.value->>'size2' end as backup_size,
 case when p.value->>'supplier_url2_purpose'='image' then p.value->>'supplier_url2' end as image_url2,
 case when p.value->>'supplier_url2_purpose'='image' then p.value->>'color2' end as image_color2,
 case when p.value->>'supplier_url2_purpose'='image' then p.value->>'size2' end as image_size2,
 p.value->>'image_reference_url' as image_reference_url,p.value->>'image_reference_color' as image_reference_color,p.value->>'image_reference_size' as image_reference_size,
 case when coalesce(p.value->>'supplier_url2_purpose','') not in ('backup','image') then p.value->>'supplier_url2' end as unclassified_url2
 from public.hs_research_dispatch d join public.hs_research_candidates c on c.id=d.candidate_id
 cross join lateral jsonb_array_elements(case when jsonb_typeof(c.research_details->'parts')='array' then c.research_details->'parts' else '[]'::jsonb end) with ordinality p(value,ordinality)
 where d.status='complete' and d.our_sku is not null;
revoke all on public.hs_research_master_supplier_links from public,anon,authenticated;
grant select on public.hs_research_master_supplier_links to authenticated,service_role;
create index hs_research_dispatch_sku_lookup on public.hs_research_dispatch(our_sku);
create index hs_research_dispatch_parent_lookup on public.hs_research_dispatch(parent_sku) where parent_sku is not null;
