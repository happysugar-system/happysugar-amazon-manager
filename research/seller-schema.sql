-- Private per-researcher seller notes. Shared business roles are unchanged.
create table public.hs_research_sellers(
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null default auth.uid() references auth.users(id),
 seller_url text not null check(length(seller_url)<=1500 and seller_url ~ '^https://www\.amazon\.co\.jp/(sp\?seller=[A-Z0-9]{8,20}$|stores/)'),
 seller_id text check(seller_id is null or seller_id ~ '^[A-Z0-9]{8,20}$'),
 seller_name text not null default '' check(length(seller_name)<=200),
 brand text not null default '' check(length(brand)<=300),
 resilience text not null default '' check(length(resilience)<=300),
 company text not null default '' check(length(company)<=300),
 representative text not null default '' check(length(representative)<=200),
 updated_at timestamptz not null default now(),
 unique(owner_id,seller_url),
 check((seller_id is null and seller_url like 'https://www.amazon.co.jp/stores/%') or (seller_id is not null and seller_url='https://www.amazon.co.jp/sp?seller='||seller_id))
);
create index hs_research_sellers_owner_updated on public.hs_research_sellers(owner_id,updated_at desc,id);
alter table public.hs_research_sellers enable row level security;
revoke all on public.hs_research_sellers from public,anon,authenticated;
grant select on public.hs_research_sellers to authenticated;
grant insert(seller_url,seller_id,seller_name,brand,resilience,company,representative),update(seller_url,seller_id,seller_name,brand,resilience,company,representative) on public.hs_research_sellers to authenticated;
create policy seller_read on public.hs_research_sellers for select to authenticated using(
 ((select public.hs_research_access())->>'store' is not null or coalesce(((select public.hs_research_access())->>'all_stores')::boolean,false))
 and (owner_id=(select auth.uid()) or coalesce(((select public.hs_research_access())->>'all_stores')::boolean,false)));
create policy seller_insert on public.hs_research_sellers for insert to authenticated with check(owner_id=(select auth.uid()) and (((select public.hs_research_access())->>'store') is not null or coalesce(((select public.hs_research_access())->>'all_stores')::boolean,false)));
create policy seller_update on public.hs_research_sellers for update to authenticated using(owner_id=(select auth.uid()) and (((select public.hs_research_access())->>'store') is not null or coalesce(((select public.hs_research_access())->>'all_stores')::boolean,false))) with check(owner_id=(select auth.uid()) and (((select public.hs_research_access())->>'store') is not null or coalesce(((select public.hs_research_access())->>'all_stores')::boolean,false)));
create function hs_research_private.touch_seller() returns trigger language plpgsql set search_path='' as $$begin new.updated_at=clock_timestamp();return new;end$$;
revoke all on function hs_research_private.touch_seller() from public,anon,authenticated;
create trigger hs_research_seller_touch before update on public.hs_research_sellers for each row execute function hs_research_private.touch_seller();
create table public.hs_research_seller_cache(
 seller_id text primary key check(seller_id ~ '^[A-Z0-9]{8,20}$'),
 payload jsonb,
 fetched_at timestamptz not null,expires_at timestamptz not null
);
alter table public.hs_research_seller_cache enable row level security;
revoke all on public.hs_research_seller_cache from public,anon,authenticated;
grant select,insert,update on public.hs_research_seller_cache to service_role;
