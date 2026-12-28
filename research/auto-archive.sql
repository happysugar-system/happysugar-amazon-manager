-- Read-only archive of existing successful research runs, with ASIN deduplication.
-- Invoker security preserves exactly the existing run-table RLS.
create view public.hs_research_auto_archive with (security_invoker=true) as
select distinct on (p.item->>'asin')
 p.item->>'asin' as asin,
 p.item as proposal,
 r.started_at as last_seen,
 min(r.started_at) over(partition by p.item->>'asin') as first_seen
from public.hs_research_auto_runs r
cross join lateral jsonb_array_elements(case when jsonb_typeof(r.proposals)='array' then r.proposals else '[]'::jsonb end) with ordinality as p(item,ordinal)
where r.status in ('complete','partial') and p.item->>'asin' ~ '^[A-Z0-9]{10}$'
order by p.item->>'asin',r.started_at desc,r.id desc,p.ordinal;
revoke all on public.hs_research_auto_archive from public,anon,authenticated;
grant select on public.hs_research_auto_archive to authenticated,service_role;
