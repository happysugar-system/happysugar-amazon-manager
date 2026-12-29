-- Read-only SKU-linked additional references. The existing master view and its columns remain intact.
create view public.hs_research_master_additional_suppliers with (security_invoker=true) as
select d.our_sku,d.parent_sku,c.store,c.id as candidate_id,c.owner_id,p.ordinality as component_no,
       r.ordinality+1 as supplier_no,r.value->>'url' as supplier_url,
       r.value->>'purpose' as purpose,r.value->>'color' as color,r.value->>'size' as size
from public.hs_research_dispatch d join public.hs_research_candidates c on c.id=d.candidate_id
cross join lateral jsonb_array_elements(case when jsonb_typeof(c.research_details->'parts')='array' then c.research_details->'parts' else '[]'::jsonb end) with ordinality p(value,ordinality)
cross join lateral jsonb_array_elements(case
  when jsonb_typeof(p.value->'additional_suppliers')='array' then p.value->'additional_suppliers'
  when nullif(p.value->>'supplier_url2','') is not null then jsonb_build_array(jsonb_build_object('url',p.value->>'supplier_url2','purpose',p.value->>'supplier_url2_purpose','color',p.value->>'color2','size',p.value->>'size2'))
  else '[]'::jsonb end) with ordinality r(value,ordinality)
where d.status='complete' and d.our_sku is not null and nullif(r.value->>'url','') is not null;
revoke all on public.hs_research_master_additional_suppliers from public,anon,authenticated;
grant select on public.hs_research_master_additional_suppliers to authenticated,service_role;
