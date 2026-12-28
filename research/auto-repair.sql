-- Allow only ASIN reads for the backend cross-store duplicate check, no user permission changes.
grant select(asin) on public.hs_research_candidates to service_role;
-- Permit a single explicitly requested retry after a failed scheduled run; never retry completed/partial runs.
create or replace function public.hs_research_auto_claim(p_kind text) returns uuid language plpgsql security invoker set search_path='' as $$
declare d date := (now() at time zone 'Asia/Tokyo')::date; k uuid;
begin
 if p_kind not in('daily','manual') or not pg_try_advisory_xact_lock(71228117) then return null;end if;
 if p_kind='daily' and not exists(select 1 from public.hs_research_auto_settings where id=1 and enabled) then return null;end if;
 if exists(select 1 from public.hs_research_auto_runs where status='running' and started_at>now()-interval '5 minutes') then return null;end if;
 update public.hs_research_auto_runs set status='failed',finished_at=now(),summary=jsonb_build_object('error','前回実行が中断されました') where status='running' and started_at<=now()-interval '5 minutes';
 if p_kind='daily' then
  if exists(select 1 from public.hs_research_auto_runs where day_jst=d and kind=p_kind and status in('complete','partial','running')) or (select count(*) from public.hs_research_auto_runs where day_jst=d and kind=p_kind)>=2 then return null;end if;
 else
  if (select count(*) from public.hs_research_auto_runs where day_jst=d and kind=p_kind)>=3 then return null;end if;
 end if;
 insert into public.hs_research_auto_runs(day_jst,kind) values(d,p_kind) returning id into k;
 return k;
end $$;
revoke all on function public.hs_research_auto_claim(text) from public,anon,authenticated;
grant execute on function public.hs_research_auto_claim(text) to service_role;
