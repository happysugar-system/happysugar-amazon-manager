-- Additive research-only settings; existing RLS policies still govern changes.
alter table public.hs_research_auto_settings
 add column screen_cost integer not null default 300 check(screen_cost between 0 and 100000),
 add column screen_fee_rate numeric(5,2) not null default 16.50 check(screen_fee_rate between 0 and 50),
 add column screen_fba integer not null default 500 check(screen_fba between 0 and 100000),
 add column screen_other integer not null default 0 check(screen_other between 0 and 100000),
 add column screen_max_results integer not null default 1000 check(screen_max_results between 1 and 1000000),
 add column screen_max_offers integer not null default 3 check(screen_max_offers between 1 and 100),
 add column keepa_enabled boolean not null default true;
grant update(screen_cost,screen_fee_rate,screen_fba,screen_other,screen_max_results,screen_max_offers,keepa_enabled) on public.hs_research_auto_settings to authenticated;
