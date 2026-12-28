create table public.hs_research_amazon_cache(
 cache_key text primary key check(length(cache_key)<=300),
 payload jsonb not null check(octet_length(payload::text)<=75000),
 fetched_at timestamptz not null,
 expires_at timestamptz not null
);
create index hs_research_amazon_expiry on public.hs_research_amazon_cache(expires_at);
create table public.hs_research_amazon_budget(
 id integer primary key check(id=1),
 day_jst date not null,
 used integer not null check(used between 0 and 120),
 latest timestamptz not null
);
alter table public.hs_research_amazon_cache enable row level security;
alter table public.hs_research_amazon_budget enable row level security;
revoke all on public.hs_research_amazon_cache,public.hs_research_amazon_budget from public,anon,authenticated;
grant select,insert,update,delete on public.hs_research_amazon_cache,public.hs_research_amazon_budget to service_role;
create function public.hs_research_take_amazon_slot() returns boolean language plpgsql security invoker set search_path='' as $$
declare d date := (now() at time zone 'Asia/Tokyo')::date;
begin
 insert into public.hs_research_amazon_budget(id,day_jst,used,latest) values(1,d,1,now())
 on conflict(id) do update set day_jst=d,used=case when hs_research_amazon_budget.day_jst=d then hs_research_amazon_budget.used+1 else 1 end,latest=now()
 where (hs_research_amazon_budget.day_jst<>d or hs_research_amazon_budget.used<120) and hs_research_amazon_budget.latest<now()-interval '3 seconds';
 if not found then return false; end if;
 delete from public.hs_research_amazon_cache where expires_at<now()-interval '1 day';
 return true;
end $$;
revoke all on function public.hs_research_take_amazon_slot() from public,anon,authenticated;
grant execute on function public.hs_research_take_amazon_slot() to service_role;
