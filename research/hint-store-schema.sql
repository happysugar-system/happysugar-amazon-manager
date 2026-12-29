-- Research hints only: keep general application roles, candidate workflow and API budgets intact.
create table public.hs_research_hint_staff (
 user_id uuid primary key, store text check(store in ('HAPPYSUGAR','Akaaka','SunnyGlow')), all_stores boolean not null default false,
 check((all_stores and store is null) or (not all_stores and store is not null))
);
insert into public.hs_research_hint_staff(user_id,store,all_stores)
select user_id,case display_name when '今' then 'HAPPYSUGAR' when '山田' then 'Akaaka' when '坂井' then 'SunnyGlow' end,display_name='さち'
from public.staff_profiles where active and display_name in ('さち','今','山田','坂井');
do $$begin if (select count(*) from public.hs_research_hint_staff)<>4 or (select count(distinct store) from public.hs_research_hint_staff)<>3 then raise exception '担当者の割当を確認してください';end if;end$$;
alter table public.hs_research_hint_staff enable row level security;
revoke all on public.hs_research_hint_staff from public,anon,authenticated;
grant select on public.hs_research_hint_staff to service_role;
create function hs_research_private.hint_can_access(p_store text) returns boolean
language sql stable security definer set search_path='' as $$
select exists(select 1 from public.hs_research_hint_staff h join public.staff_profiles s on s.user_id=h.user_id
 where h.user_id=(select auth.uid()) and s.active and s.display_name<>'スタッフテスト'
 and (h.all_stores or h.store=p_store))
$$;
revoke all on function hs_research_private.hint_can_access(text) from public,anon,authenticated;
grant execute on function hs_research_private.hint_can_access(text) to authenticated;
create table public.hs_research_hint_settings (
 like public.hs_research_auto_settings including defaults including constraints,
 store text primary key check(store in ('HAPPYSUGAR','Akaaka','SunnyGlow'))
);
insert into public.hs_research_hint_settings select old.*,v.store from public.hs_research_auto_settings old cross join (values ('HAPPYSUGAR'),('Akaaka'),('SunnyGlow')) v(store) where old.id=1;
alter table public.hs_research_hint_settings enable row level security;
revoke all on public.hs_research_hint_settings from public,anon,authenticated;
grant select on public.hs_research_hint_settings to authenticated,service_role;
grant update(enabled,keywords,min_price,max_price,max_rank,max_offers,max_weight_g,max_side_cm,require_dimensions,screen_cost,screen_fee_rate,screen_fba,screen_other,screen_max_results,screen_max_offers,keepa_enabled) on public.hs_research_hint_settings to authenticated;
create policy hint_settings_read on public.hs_research_hint_settings for select to authenticated using(hs_research_private.hint_can_access(store));
create policy hint_settings_update on public.hs_research_hint_settings for update to authenticated using(hs_research_private.hint_can_access(store)) with check(hs_research_private.hint_can_access(store));
alter table public.hs_research_auto_runs add column store text check(store in ('HAPPYSUGAR','Akaaka','SunnyGlow'));
create index hs_research_auto_store_recent on public.hs_research_auto_runs(store,started_at desc);
drop policy hs_research_auto_runs_read on public.hs_research_auto_runs;
create policy hs_research_auto_runs_read on public.hs_research_auto_runs for select to authenticated using(hs_research_private.hint_can_access(store));
drop policy hs_research_auto_settings_read on public.hs_research_auto_settings;
create policy hs_research_auto_settings_read on public.hs_research_auto_settings for select to authenticated using(hs_research_private.hint_can_access(null));
drop policy hs_research_auto_settings_admin on public.hs_research_auto_settings;
create policy hs_research_auto_settings_admin on public.hs_research_auto_settings for update to authenticated using(hs_research_private.hint_can_access(null)) with check(hs_research_private.hint_can_access(null));
create table public.hs_research_hint_archive (
 asin text primary key check(asin ~ '^[A-Z0-9]{10}$'),
 family text not null check(family ~ '^[A-Z0-9]{10}$'),
 store text not null check(store in ('HAPPYSUGAR','Akaaka','SunnyGlow')),
 proposal jsonb not null, first_seen timestamptz not null, last_seen timestamptz not null
);
create index hs_research_hint_archive_store_recent on public.hs_research_hint_archive(store,last_seen desc,asin);
create index hs_research_hint_archive_family on public.hs_research_hint_archive(family);
alter table public.hs_research_hint_archive enable row level security;
revoke all on public.hs_research_hint_archive from public,anon,authenticated;
grant select on public.hs_research_hint_archive to authenticated;
grant select,insert,update on public.hs_research_hint_archive to service_role;
create policy hint_archive_read on public.hs_research_hint_archive for select to authenticated using(hs_research_private.hint_can_access(store));
-- The old shared history remains unchanged. Assign each old ASIN/family to only one store.
with a as (
 select *,case when proposal#>>'{keepa,parentAsin}' ~ '^[A-Z0-9]{10}$' then proposal#>>'{keepa,parentAsin}' else asin end as family
 from public.hs_research_auto_archive
), families as (
 select family,row_number() over(order by min(first_seen),family)-1 as rn from a group by family
)
insert into public.hs_research_hint_archive(asin,family,store,proposal,first_seen,last_seen)
select a.asin,a.family,(array['HAPPYSUGAR','Akaaka','SunnyGlow'])[1+(f.rn%3)::int],a.proposal,a.first_seen,a.last_seen
from a join families f using(family);
-- One global daily run (with one failed retry), three manual runs globally, one manual per store per JST day.
create function public.hs_research_hint_claim(p_kind text,p_store text) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare d date := (now() at time zone 'Asia/Tokyo')::date; k uuid; target text;
begin
 if p_kind not in ('daily','manual') or not pg_try_advisory_xact_lock(71228117) then return null;end if;
 if exists(select 1 from public.hs_research_auto_runs where status='running' and started_at>now()-interval '5 minutes') then return null;end if;
 update public.hs_research_auto_runs set status='failed',finished_at=now(),summary=jsonb_build_object('error','前回実行が中断されました') where status='running' and started_at<=now()-interval '5 minutes';
 if p_kind='daily' then
  if not exists(select 1 from public.hs_research_auto_settings where id=1 and enabled) or exists(select 1 from public.hs_research_auto_runs where day_jst=d and kind=p_kind and status in('complete','partial','running')) or (select count(*) from public.hs_research_auto_runs where day_jst=d and kind=p_kind)>=2 then return null;end if;
  select s.store into target from public.hs_research_hint_settings s where s.enabled order by (select max(r.started_at) from public.hs_research_auto_runs r where r.store=s.store and r.kind='daily' and r.status in ('complete','partial')) nulls first, s.store limit 1;
 else
  if (select count(*) from public.hs_research_auto_runs where day_jst=d and kind=p_kind)>=3 or exists(select 1 from public.hs_research_auto_runs where day_jst=d and kind=p_kind and store=p_store) then return null;end if;
  select store into target from public.hs_research_hint_settings where store=p_store;
 end if;
 if target is null then return null;end if;
 insert into public.hs_research_auto_runs(day_jst,kind,store) values(d,p_kind,target) returning id into k;
 return jsonb_build_object('id',k,'store',target);
end $$;
revoke all on function public.hs_research_hint_claim(text,text) from public,anon,authenticated;
grant execute on function public.hs_research_hint_claim(text,text) to service_role;
-- Reserve proposals and publish the run atomically. Exact ASIN and known parent family are global.
create function public.hs_research_hint_publish(p_id uuid,p_status text,p_summary jsonb,p_proposals jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare target text; item jsonb; a text; f text; accepted jsonb:='[]'::jsonb;
begin
 perform pg_advisory_xact_lock(71228117);
 select store into target from public.hs_research_auto_runs where id=p_id and status='running' for update;
 if target is null or p_status not in ('complete','partial','failed') or jsonb_typeof(p_proposals)<>'array' or jsonb_array_length(p_proposals)>6 then raise exception 'invalid run';end if;
 for item in select value from jsonb_array_elements(p_proposals) loop
  a:=item->>'asin';if a is null or a !~ '^[A-Z0-9]{10}$' then continue;end if;
  f:=case when item#>>'{keepa,parentAsin}' ~ '^[A-Z0-9]{10}$' then item#>>'{keepa,parentAsin}' else a end;
  if exists(select 1 from public.hs_research_hint_archive h where h.asin=a or (h.store<>target and (h.family=f or h.asin=f or h.family=a))) or exists(select 1 from public.hs_research_candidates c where c.asin in (a,f)) or exists(select 1 from public.oem_amazon_listings l where l.asin in (a,f)) then continue;end if;
  insert into public.hs_research_hint_archive(asin,family,store,proposal,first_seen,last_seen) values(a,f,target,item,now(),now()) on conflict(asin) do nothing;
  if found then accepted:=accepted||jsonb_build_array(item);end if;
 end loop;
 update public.hs_research_auto_runs set status=p_status,summary=p_summary||jsonb_build_object('duplicate',coalesce((p_summary->>'duplicate')::int,0)+jsonb_array_length(p_proposals)-jsonb_array_length(accepted)),proposals=accepted,finished_at=now() where id=p_id;
 return accepted;
end $$;
revoke all on function public.hs_research_hint_publish(uuid,text,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.hs_research_hint_publish(uuid,text,jsonb,jsonb) to service_role;
-- A manual keyword search can omit already allocated or listed ASINs without revealing other stores.
create function public.hs_research_hint_filter(p_store text,p_asins text[]) returns text[]
language sql stable security definer set search_path='' as $$
select coalesce(array_agg(a),array[]::text[]) from unnest(p_asins) a
where hs_research_private.hint_can_access(p_store) and cardinality(p_asins)<=10 and a ~ '^[A-Z0-9]{10}$'
and not exists(select 1 from public.hs_research_hint_archive h where h.asin=a and h.store<>p_store)
and not exists(select 1 from public.hs_research_candidates c where c.asin=a and c.store<>p_store)
and not exists(select 1 from public.oem_amazon_listings l where l.asin=a)
$$;
revoke all on function public.hs_research_hint_filter(text,text[]) from public,anon,authenticated;
grant execute on function public.hs_research_hint_filter(text,text[]) to authenticated;
