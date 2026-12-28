-- Draft: apply only after staging RLS and regression checks. Existing tables are untouched.
begin;
create table public.hs_research_candidates (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null default auth.uid(),
 store text not null check (store in ('HAPPYSUGAR','Akaaka','SunnyGlow')),
 title text not null check (length(trim(title)) between 1 and 300),
 asin text check (asin is null or asin ~ '^[A-Z0-9]{10}$'),
 supplier_url text check (supplier_url is null or (length(supplier_url)<=2000 and supplier_url ~ '^https://')),
 keyword text not null default '',
 notes text not null default '',
 differentiation text not null default '',
 price numeric check(price>=0), cost numeric check(cost>=0), fee_rate numeric check(fee_rate between 0 and 100),
 fba numeric check(fba>=0), ad_rate numeric check(ad_rate between 0 and 100), other numeric check(other>=0),
 rank integer check(rank>=0), reviews integer check(reviews>=0), monthly_sales integer check(monthly_sales>=0),
 evidence text not null default '',
 status text not null default 'draft' check(status in ('draft','review','approved','rejected')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 approved_at timestamptz,
 approved_by uuid
);
create unique index hs_research_store_asin_unique on public.hs_research_candidates(store,asin) where asin is not null;
create index hs_research_owner_updated on public.hs_research_candidates(owner_id,updated_at desc);
create index hs_research_status_updated on public.hs_research_candidates(status,updated_at desc);
alter table public.hs_research_candidates enable row level security;
revoke all on public.hs_research_candidates from public, anon, authenticated;
grant select on public.hs_research_candidates to authenticated;
grant insert(store,title,asin,supplier_url,keyword,notes,differentiation,price,cost,fee_rate,fba,ad_rate,other,rank,reviews,monthly_sales,evidence) on public.hs_research_candidates to authenticated;
grant update(store,title,asin,supplier_url,keyword,notes,differentiation,price,cost,fee_rate,fba,ad_rate,other,rank,reviews,monthly_sales,evidence,status) on public.hs_research_candidates to authenticated;
create policy hs_research_read on public.hs_research_candidates for select to authenticated using (
 exists(select 1 from public.staff_profiles s where s.user_id=(select auth.uid()) and s.active and s.display_name<>'スタッフテスト' and (s.role='admin' or owner_id=s.user_id))
);
create policy hs_research_insert on public.hs_research_candidates for insert to authenticated with check (
 owner_id=(select auth.uid()) and status='draft' and exists(select 1 from public.staff_profiles s where s.user_id=(select auth.uid()) and s.active and s.display_name<>'スタッフテスト')
);
create policy hs_research_update on public.hs_research_candidates for update to authenticated using (
 exists(select 1 from public.staff_profiles s where s.user_id=(select auth.uid()) and s.active and s.display_name<>'スタッフテスト' and (s.role='admin' or owner_id=s.user_id))
) with check (
 exists(select 1 from public.staff_profiles s where s.user_id=(select auth.uid()) and s.active and s.display_name<>'スタッフテスト' and (s.role='admin' or owner_id=s.user_id))
);
create function public.hs_research_guard_update() returns trigger language plpgsql security invoker set search_path='' as $$
declare is_admin boolean; is_owner boolean;
begin
 select exists(select 1 from public.staff_profiles s where s.user_id=auth.uid() and s.active and s.role='admin' and s.display_name<>'スタッフテスト') into is_admin;
 is_owner := old.owner_id=auth.uid();
 if new.status=old.status then
   if old.status<>'draft' or not is_owner then raise exception '編集不可'; end if;
 else
   if (to_jsonb(new)-'status') is distinct from (to_jsonb(old)-'status') then raise exception '承認と編集は別操作'; end if;
   if not coalesce((is_owner and old.status='draft' and new.status='review') or (is_admin and old.status='review' and new.status in ('draft','approved','rejected')) or (is_owner and old.status='rejected' and new.status='draft'),false) then raise exception '遷移不可'; end if;
   if new.status='approved' then new.approved_at=now(); new.approved_by=auth.uid(); end if;
 end if;
 new.updated_at=now();
 return new;
end $$;
revoke all on function public.hs_research_guard_update() from public,anon,authenticated;
create trigger hs_research_guard before update on public.hs_research_candidates for each row execute function public.hs_research_guard_update();
commit;
