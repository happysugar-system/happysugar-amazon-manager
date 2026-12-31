-- Product-level verified costs; legacy store snapshots remain the fallback.
create table public.hs_cost_product_approvals (
 digest text primary key check(digest ~ '^[0-9a-f]{64}$'),
 account_code text not null check(account_code in ('HAPPYSUGAR','AKAAKA','SUNNYGLOW')),
 sku text not null check(length(sku)>0),
 asin text not null check(asin ~ '^[A-Z0-9]{10}$'),
 our_sku text not null check(length(our_sku)>0),
 coverage_start date not null,
 coverage_end date not null,
 source_date date not null,
 total_cents bigint not null check(total_cents>0),
 sales bigint not null check(sales>0),
 details jsonb not null check(jsonb_typeof(details)='array' and jsonb_array_length(details)>0),
 evidence jsonb not null check(jsonb_typeof(evidence)='object' and coalesce(jsonb_typeof(evidence->'originals'),'')='array' and jsonb_array_length(evidence->'originals')>0 and coalesce(jsonb_typeof(evidence->'pending_deliveries'),'')='array'),
 approved_at timestamptz not null default now(),
 revoked_at timestamptz,
 check(coverage_start=coverage_end-89 and source_date between coverage_start and coverage_end),
 check(revoked_at is null or revoked_at>=approved_at)
);
alter table public.hs_cost_product_approvals enable row level security;
revoke all on public.hs_cost_product_approvals from public, anon, authenticated, service_role;
grant select on public.hs_cost_product_approvals to authenticated;
create policy hs_cost_product_approvals_admin_read on public.hs_cost_product_approvals for select to authenticated using (exists(select 1 from public.staff_profiles s where s.user_id=(select auth.uid()) and s.active and s.role='admin'));
create index hs_cost_product_approvals_lookup on public.hs_cost_product_approvals(account_code,sku,asin,coverage_end desc,approved_at desc) where revoked_at is null;
create function public.hs_cost_validate_product_approval() returns trigger language plpgsql security invoker set search_path='' as $fn$
declare n bigint; bad bigint; sum_sales numeric; sum_cents numeric; max_day date; distinct_ship_groups bigint;
begin
 select count(*),count(*) filter(where x.account is null or upper(x.account)<>new.account_code or x.sku is distinct from new.our_sku or x.date is null or x.date not between new.coverage_start and new.coverage_end or x.sales is null or x.sales<=0 or x."totalCents" is null or x."totalCents"<=0 or coalesce(x.tracking,'')='' or coalesce(x."saleGroup",'')=''),sum(x.sales),sum(x."totalCents"),max(x.date),count(distinct (x.tracking,x."saleGroup"))
 into n,bad,sum_sales,sum_cents,max_day,distinct_ship_groups
 from jsonb_to_recordset(new.details) x(account text,sku text,date date,sales bigint,"totalCents" bigint,tracking text,"saleGroup" text);
 if n=0 or bad<>0 or n<>distinct_ship_groups or sum_sales is distinct from new.sales::numeric or sum_cents is distinct from new.total_cents::numeric or max_day is distinct from new.source_date then raise exception 'invalid product approval detail totals'; end if;
 if exists(select 1 from jsonb_to_recordset(new.evidence->'originals') o(sha256 text,drive_id text) where o.sha256 is null or o.sha256 !~ '^[0-9a-f]{64}$' or coalesce(o.drive_id,'')='') then raise exception 'invalid original evidence'; end if;
 if exists(select 1 from jsonb_array_elements(new.evidence->'pending_deliveries') p join jsonb_to_recordset(new.details) s(tracking text) on p->>2=s.tracking) then raise exception 'pending shipment cannot be approved'; end if;
 if new.coverage_end>(now() at time zone 'Asia/Tokyo')::date then raise exception 'future coverage'; end if;
 return new;
end $fn$;
revoke all on function public.hs_cost_validate_product_approval() from public, anon, authenticated, service_role;
create trigger hs_cost_validate_product_approval before insert or update on public.hs_cost_product_approvals for each row execute function public.hs_cost_validate_product_approval();
create view public.hs_cost_product_approval_current with(security_invoker=true) as
with listing as (
 select account_code,our_sku,min(amazon_sku) sku,min(asin) asin
 from public.oem_amazon_listings
 where active and coalesce(parentage,'')<>'parent' and coalesce(our_sku,'')<>'' and coalesce(amazon_sku,'')<>'' and coalesce(asin,'')<>''
 group by account_code,our_sku having count(*)=1
), unique_listing as (
 select l.* from listing l where (select count(*) from public.oem_amazon_listings a where a.active and coalesce(a.parentage,'')<>'parent' and a.account_code=l.account_code and a.amazon_sku=l.sku and a.asin=l.asin)=1
)
select distinct on (p.account_code,p.sku,p.asin) p.digest,p.account_code,p.sku,p.asin,p.our_sku,p.coverage_start,p.coverage_end,p.source_date,p.total_cents::numeric/100/p.sales as landed_cost,p.sales,p.details,p.evidence,p.approved_at
from public.hs_cost_product_approvals p join unique_listing l using(account_code,our_sku,sku,asin)
where p.revoked_at is null and p.coverage_end<=(now() at time zone 'Asia/Tokyo')::date
order by p.account_code,p.sku,p.asin,p.coverage_end desc,p.approved_at desc,p.digest desc;
revoke all on public.hs_cost_product_approval_current from public, anon, authenticated, service_role;
grant select on public.hs_cost_product_approval_current to authenticated;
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
select l.account_code,l.sku,l.asin,l.landed_cost,l.source_date from legacy l where not exists(select 1 from product p where p.account_code=l.account_code and p.sku=l.sku and p.asin=l.asin);
