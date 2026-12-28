-- New research-only objects. Existing authentication, tables and jobs unchanged.
create table public.hs_research_auto_settings(
 id integer primary key check(id=1), enabled boolean not null default true,
 keywords text[] not null check(cardinality(keywords) between 1 and 12 and length(array_to_string(keywords,','))<=1200),
 min_price integer not null check(min_price between 100 and 100000),
 max_price integer not null check(max_price between 100 and 100000 and max_price>=min_price),
 max_rank integer not null check(max_rank between 1 and 1000000),
 max_offers integer not null check(max_offers between 1 and 100),
 max_weight_g integer not null check(max_weight_g between 0 and 30000),
 max_side_cm integer not null check(max_side_cm between 0 and 300),
 require_dimensions boolean not null default false
);
insert into public.hs_research_auto_settings values(1,true,array['ケーブル 収納 クリップ','引き出し 仕切り','園芸 支柱 クリップ','バッグ 収納 ポーチ','キッチン 小物 収納','洗濯 小物 収納','文房具 収納 ケース','旅行 小物 整理'],900,3500,100000,10,500,35,false);
create table public.hs_research_auto_runs(
 id uuid primary key default gen_random_uuid(), day_jst date not null, kind text not null check(kind in('daily','manual')),
 status text not null default 'running' check(status in('running','complete','partial','failed')),
 started_at timestamptz not null default now(), finished_at timestamptz,
 terms text[] not null default '{}', criteria jsonb not null default '{}', summary jsonb not null default '{}', proposals jsonb not null default '[]',
 check (octet_length(proposals::text)<=100000)
);
create index hs_research_auto_run_recent on public.hs_research_auto_runs(started_at desc);
create index hs_research_auto_run_day on public.hs_research_auto_runs(day_jst,kind);
create table public.hs_research_auto_secret(id integer primary key check(id=1), sha256 text not null);
alter table public.hs_research_auto_settings enable row level security;
alter table public.hs_research_auto_runs enable row level security;
alter table public.hs_research_auto_secret enable row level security;
revoke all on public.hs_research_auto_settings,public.hs_research_auto_runs,public.hs_research_auto_secret from public,anon,authenticated;
grant select on public.hs_research_auto_settings,public.hs_research_auto_runs to authenticated;
grant update(enabled,keywords,min_price,max_price,max_rank,max_offers,max_weight_g,max_side_cm,require_dimensions) on public.hs_research_auto_settings to authenticated;
grant select,insert,update,delete on public.hs_research_auto_settings,public.hs_research_auto_runs,public.hs_research_auto_secret to service_role;
create policy hs_research_auto_settings_read on public.hs_research_auto_settings for select to authenticated using(exists(select 1 from public.staff_profiles s where s.user_id=(select auth.uid()) and s.active and s.display_name<>'スタッフテスト'));
create policy hs_research_auto_settings_admin on public.hs_research_auto_settings for update to authenticated using(exists(select 1 from public.staff_profiles s where s.user_id=(select auth.uid()) and s.active and s.role='admin' and s.display_name<>'スタッフテスト')) with check(exists(select 1 from public.staff_profiles s where s.user_id=(select auth.uid()) and s.active and s.role='admin' and s.display_name<>'スタッフテスト'));
create policy hs_research_auto_runs_read on public.hs_research_auto_runs for select to authenticated using(exists(select 1 from public.staff_profiles s where s.user_id=(select auth.uid()) and s.active and s.display_name<>'スタッフテスト'));
create function public.hs_research_auto_claim(p_kind text) returns uuid language plpgsql security invoker set search_path='' as $$
declare d date := (now() at time zone 'Asia/Tokyo')::date; k uuid;
begin
 if p_kind not in('daily','manual') or not pg_try_advisory_xact_lock(71228117) then return null; end if;
 if p_kind='daily' and not exists(select 1 from public.hs_research_auto_settings where id=1 and enabled) then return null;end if;
 if exists(select 1 from public.hs_research_auto_runs where status='running' and started_at>now()-interval '5 minutes') then return null;end if;
 if (select count(*) from public.hs_research_auto_runs where day_jst=d and kind=p_kind)>=(case when p_kind='daily' then 1 else 3 end) then return null;end if;
 update public.hs_research_auto_runs set status='failed',finished_at=now(),summary=jsonb_build_object('error','前回実行が中断されました') where status='running' and started_at<=now()-interval '5 minutes';
 insert into public.hs_research_auto_runs(day_jst,kind) values(d,p_kind) returning id into k;
 return k;
end $$;
revoke all on function public.hs_research_auto_claim(text) from public,anon,authenticated;
grant execute on function public.hs_research_auto_claim(text) to service_role;
-- Separate credential for this task only; never return plaintext to client or logs.
do $$ declare secret text := encode(extensions.gen_random_bytes(32),'hex');
begin
 perform vault.create_secret(secret,'hs_research_auto_cron_token','Only for daily read-only product research');
 insert into public.hs_research_auto_secret values(1,encode(extensions.digest(secret,'sha256'),'hex'));
end $$;
