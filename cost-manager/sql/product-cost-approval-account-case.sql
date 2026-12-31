-- Normalize only verified product identity matching; preserve legacy fallback, columns, and grants.
create or replace view public.hs_cost_product_approval_current with(security_invoker=true) as
with listing as (
 select upper(account_code) as account_code,our_sku,min(amazon_sku) sku,min(asin) asin
 from public.oem_amazon_listings
 where active and coalesce(parentage,'')<>'parent' and coalesce(our_sku,'')<>'' and coalesce(amazon_sku,'')<>'' and coalesce(asin,'')<>''
 group by upper(account_code),our_sku having count(*)=1
), unique_listing as (
 select l.* from listing l where (select count(*) from public.oem_amazon_listings a where a.active and coalesce(a.parentage,'')<>'parent' and upper(a.account_code)=l.account_code and a.amazon_sku=l.sku and a.asin=l.asin)=1
)
select distinct on (p.account_code,p.sku,p.asin) p.digest,p.account_code,p.sku,p.asin,p.our_sku,p.coverage_start,p.coverage_end,p.source_date,p.total_cents::numeric/100/p.sales as landed_cost,p.sales,p.details,p.evidence,p.approved_at
from public.hs_cost_product_approvals p join unique_listing l using(account_code,our_sku,sku,asin)
where p.revoked_at is null and p.coverage_end<=(now() at time zone 'Asia/Tokyo')::date
order by p.account_code,p.sku,p.asin,p.coverage_end desc,p.approved_at desc,p.digest desc;
create or replace view public.hs_cost_sales_reference with(security_invoker=true) as
with legacy as (WITH listing AS (
         SELECT oem_amazon_listings.account_code,
            oem_amazon_listings.our_sku,
            min(oem_amazon_listings.amazon_sku) AS sku,
            min(oem_amazon_listings.asin) AS asin
           FROM oem_amazon_listings
          WHERE oem_amazon_listings.active AND COALESCE(oem_amazon_listings.parentage, ''::text) <> 'parent'::text AND COALESCE(oem_amazon_listings.our_sku, ''::text) <> ''::text AND COALESCE(oem_amazon_listings.amazon_sku, ''::text) <> ''::text AND COALESCE(oem_amazon_listings.asin, ''::text) <> ''::text
          GROUP BY oem_amazon_listings.account_code, oem_amazon_listings.our_sku
         HAVING count(*) = 1
        ), calc AS (
         SELECT s.account_code,
            r.sku AS our_sku,
            sum(r."totalCents") / 100::numeric / NULLIF(sum(r.sales), 0::numeric) AS landed_cost,
            max(r.date) AS source_date
           FROM hs_cost_approved_snapshot s
             JOIN hs_cost_import_batches b ON b.id = s.batch_id AND NOT b.is_test
             CROSS JOIN LATERAL jsonb_to_recordset(b.results) r(account text, sku text, date date, sales bigint, "totalCents" bigint)
          WHERE r.account = s.account_code AND r.sales > 0 AND r."totalCents" >= 0 AND r.date >= (s.coverage_end - 89) AND r.date <= s.coverage_end AND s.coverage_end = (now() AT TIME ZONE 'Asia/Tokyo'::text)::date AND s.coverage_start <= (s.coverage_end - 89)
          GROUP BY s.account_code, r.sku
        )
 SELECT l.account_code,
    l.sku,
    l.asin,
    c.landed_cost,
    c.source_date
   FROM calc c
     JOIN listing l ON l.account_code = c.account_code AND l.our_sku = c.our_sku), product as (
 select account_code,sku,asin,landed_cost,source_date from public.hs_cost_product_approval_current
)
select account_code,sku,asin,landed_cost,source_date from product
union all
select l.account_code,l.sku,l.asin,l.landed_cost,l.source_date from legacy l where not exists(select 1 from product p where p.account_code=upper(l.account_code) and p.sku=l.sku and p.asin=l.asin);
