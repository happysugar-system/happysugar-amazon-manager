-- Lease only the destination workbook, with no user-visible access.
create table public.hs_research_seller_sheet_locks(
 store text primary key check(store in ('HAPPYSUGAR','Akaaka','SunnyGlow')),
 claim_id uuid not null, expires_at timestamptz not null
);
alter table public.hs_research_seller_sheet_locks enable row level security;
revoke all on public.hs_research_seller_sheet_locks from public,anon,authenticated;
grant select,insert,update,delete on public.hs_research_seller_sheet_locks to service_role;
create function public.hs_research_seller_sheet_claim(p_store text,p_claim uuid) returns boolean
language plpgsql security invoker set search_path='' as $$
begin
 insert into public.hs_research_seller_sheet_locks(store,claim_id,expires_at)
 values(p_store,p_claim,clock_timestamp()+interval '3 minutes')
 on conflict(store) do update set claim_id=excluded.claim_id,expires_at=excluded.expires_at
 where hs_research_seller_sheet_locks.expires_at<clock_timestamp();
 return found;
end$$;
create function public.hs_research_seller_sheet_release(p_store text,p_claim uuid) returns boolean
language plpgsql security invoker set search_path='' as $$
begin
 delete from public.hs_research_seller_sheet_locks where store=p_store and claim_id=p_claim;
 return found;
end$$;
revoke all on function public.hs_research_seller_sheet_claim(text,uuid),public.hs_research_seller_sheet_release(text,uuid) from public,anon,authenticated;
grant execute on function public.hs_research_seller_sheet_claim(text,uuid),public.hs_research_seller_sheet_release(text,uuid) to service_role;
