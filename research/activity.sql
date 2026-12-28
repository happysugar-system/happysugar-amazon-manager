-- Research only. No changes to registration, dispatch guards or existing records.
create table public.hs_research_activity(
 candidate_id uuid primary key references public.hs_research_candidates(id),
 owner_id uuid not null, store text not null, group_key text not null,
 submitted_at timestamptz not null default now(),
 outcome text not null default 'pending' check(outcome in ('pending','accepted','rejected')),
 reason text not null default '' check(length(reason)<=500),
 reason_history jsonb not null default '[]'::jsonb,
 check(outcome<>'rejected' or length(trim(reason))>0)
);
create index hs_research_activity_owner_month on public.hs_research_activity(owner_id,submitted_at);
alter table public.hs_research_activity enable row level security;
revoke all on public.hs_research_activity from public,anon,authenticated;
grant select on public.hs_research_activity to authenticated;
grant update(outcome,reason,reason_history) on public.hs_research_activity to authenticated;
create policy hs_research_activity_read on public.hs_research_activity for select to authenticated using (
 exists(select 1 from public.staff_profiles s where s.user_id=(select auth.uid()) and s.active and s.display_name<>'スタッフテスト' and (s.role='admin' or owner_id=s.user_id)));
create policy hs_research_activity_admin on public.hs_research_activity for update to authenticated using (
 exists(select 1 from public.staff_profiles s where s.user_id=(select auth.uid()) and s.active and s.role='admin' and s.display_name<>'スタッフテスト')) with check (
 exists(select 1 from public.staff_profiles s where s.user_id=(select auth.uid()) and s.active and s.role='admin' and s.display_name<>'スタッフテスト'));
create table public.hs_research_goals(
 owner_id uuid primary key, target integer not null check(target between 1 and 500));
alter table public.hs_research_goals enable row level security;
revoke all on public.hs_research_goals from public,anon,authenticated;
grant select,insert,update on public.hs_research_goals to authenticated;
create policy hs_research_goals_read on public.hs_research_goals for select to authenticated using (
 exists(select 1 from public.staff_profiles s where s.user_id=(select auth.uid()) and s.active and s.display_name<>'スタッフテスト' and (s.role='admin' or owner_id=s.user_id)));
create policy hs_research_goals_admin on public.hs_research_goals for all to authenticated using (
 exists(select 1 from public.staff_profiles s where s.user_id=(select auth.uid()) and s.active and s.role='admin' and s.display_name<>'スタッフテスト')) with check (
 exists(select 1 from public.staff_profiles s where s.user_id=(select auth.uid()) and s.active and s.role='admin' and s.display_name<>'スタッフテスト'));
create function hs_research_private.track_research_submission() returns trigger language plpgsql security definer set search_path='' as $$
declare c public.hs_research_candidates%rowtype; g text; t timestamptz;
begin
 if tg_table_name='hs_research_dispatch' then
  select * into c from public.hs_research_candidates where id=new.candidate_id;
  t:=new.started_at;
 else
  c:=new;
  if new.status=old.status or new.status='draft' then return new; end if;
  t:=now();
 end if;
 g:=case when c.research_details->>'type'='variation' and length(coalesce(c.research_details->>'variation_group','')) between 1 and 100 then 'v:'||(c.research_details->>'variation_group') else 'c:'||c.id::text end;
 insert into public.hs_research_activity(candidate_id,owner_id,store,group_key,submitted_at)
 values(c.id,c.owner_id,c.store,g,t) on conflict(candidate_id) do nothing;
 if tg_table_name='hs_research_candidates' then
  if c.status='approved' then update public.hs_research_activity set outcome='accepted',reason='' where candidate_id=c.id;
  elsif c.status='rejected' then update public.hs_research_activity set outcome='rejected',reason='理由未登録' where candidate_id=c.id;
  elsif c.status='review' then update public.hs_research_activity set outcome='pending',reason='' where candidate_id=c.id;
  end if;
 end if;
 return new;
end $$;
revoke all on function hs_research_private.track_research_submission() from public,anon,authenticated;
create trigger hs_research_track_review after update of status on public.hs_research_candidates for each row execute function hs_research_private.track_research_submission();
create trigger hs_research_track_dispatch after insert on public.hs_research_dispatch for each row execute function hs_research_private.track_research_submission();
-- Admin decisions for already dispatched items are recorded independently from the immutable dispatch.
create function public.hs_research_record_outcome(p_id uuid,p_outcome text,p_reason text) returns void language plpgsql security invoker set search_path='' as $$
declare r text:=trim(coalesce(p_reason,'')); st text;
begin
 if not exists(select 1 from public.staff_profiles s where s.user_id=auth.uid() and s.active and s.role='admin' and s.display_name<>'スタッフテスト') then raise exception 'permission denied'; end if;
 if p_outcome not in ('accepted','rejected') or length(r)>500 or (p_outcome='rejected' and r='') then raise exception '理由を確認してください'; end if;
 select status into st from public.hs_research_candidates where id=p_id;
 if st='review' and not exists(select 1 from public.hs_research_dispatch where candidate_id=p_id) then
  update public.hs_research_candidates set status=case when p_outcome='accepted' then 'approved' else 'rejected' end where id=p_id and status='review';
  if not found then raise exception '進捗が変更されました'; end if;
 end if;
 update public.hs_research_activity set outcome=p_outcome,reason=case when p_outcome='rejected' then r else '' end,
 reason_history=case when p_outcome='rejected' then reason_history||jsonb_build_array(jsonb_build_object('at',now(),'reason',r)) else reason_history end where candidate_id=p_id;
 if not found then raise exception '提出実績がありません';end if;
end $$;
revoke all on function public.hs_research_record_outcome(uuid,text,text) from public,anon;
grant execute on function public.hs_research_record_outcome(uuid,text,text) to authenticated;
create function public.hs_research_monthly(p_month date) returns table(owner_id uuid,display_name text,target integer,total bigint,accepted bigint,rejected bigint,pending bigint,sku_count bigint) language sql stable security invoker set search_path='' as $$
 with groups as (
 select a.owner_id,a.store,a.group_key,min(a.submitted_at) as first_at,count(*) as skus,
 bool_or(a.outcome='accepted') as adopted,bool_and(a.outcome='rejected') as refused
 from public.hs_research_activity a group by a.owner_id,a.store,a.group_key
 ), counts as (
 select g.owner_id,count(*) total,count(*) filter(where adopted) accepted,count(*) filter(where refused) rejected,
 count(*) filter(where not adopted and not refused) pending,sum(skus)::bigint sku_count
 from groups g where g.first_at >= (p_month::timestamp at time zone 'Asia/Tokyo') and g.first_at < ((p_month+interval '1 month')::timestamp at time zone 'Asia/Tokyo') group by g.owner_id
 )
 select s.user_id,s.display_name,coalesce(t.target,40),coalesce(c.total,0),coalesce(c.accepted,0),coalesce(c.rejected,0),coalesce(c.pending,0),coalesce(c.sku_count,0)
 from public.staff_profiles s left join counts c on c.owner_id=s.user_id left join public.hs_research_goals t on t.owner_id=s.user_id
 where s.active and s.display_name<>'スタッフテスト' and exists(select 1 from public.staff_profiles me where me.user_id=auth.uid() and me.active and me.display_name<>'スタッフテスト' and (me.role='admin' or me.user_id=s.user_id))
 order by s.display_name
$$;
revoke all on function public.hs_research_monthly(date) from public,anon;
grant execute on function public.hs_research_monthly(date) to authenticated;
-- Group original submission month; return reason history via candidate relation, not global data.
create function public.hs_research_monthly_details(p_month date) returns table(candidate_id uuid,owner_id uuid,display_name text,title text,store text,outcome text,reason text,reason_history jsonb,submitted_at timestamptz) language sql stable security invoker set search_path='' as $$
 with g as(select a.owner_id,a.store,a.group_key,min(a.submitted_at) first_at from public.hs_research_activity a group by a.owner_id,a.store,a.group_key)
 select a.candidate_id,a.owner_id,s.display_name,c.title,a.store,a.outcome,a.reason,a.reason_history,a.submitted_at
 from public.hs_research_activity a join g using(owner_id,store,group_key) join public.hs_research_candidates c on c.id=a.candidate_id left join public.staff_profiles s on s.user_id=a.owner_id
 where g.first_at >= (p_month::timestamp at time zone 'Asia/Tokyo') and g.first_at < ((p_month+interval '1 month')::timestamp at time zone 'Asia/Tokyo')
 order by a.submitted_at desc
$$;
revoke all on function public.hs_research_monthly_details(date) from public,anon;
grant execute on function public.hs_research_monthly_details(date) to authenticated;
-- One shared cache with auto research. Max 20 new ASIN lookups per JST day, max 2 tokens per request.
create table public.hs_research_keepa_budget(id integer primary key check(id=1),day_jst date not null,used integer not null check(used between 0 and 20),latest timestamptz not null);
alter table public.hs_research_keepa_budget enable row level security;
revoke all on public.hs_research_keepa_budget from public,anon,authenticated;
grant select,insert,update on public.hs_research_keepa_budget to service_role;
create function public.hs_research_take_keepa_slot() returns boolean language plpgsql security invoker set search_path='' as $$
declare d date:=(now() at time zone 'Asia/Tokyo')::date;
begin
 insert into public.hs_research_keepa_budget values(1,d,1,now()) on conflict(id) do update set day_jst=d,used=case when hs_research_keepa_budget.day_jst=d then hs_research_keepa_budget.used+1 else 1 end,latest=now()
 where (hs_research_keepa_budget.day_jst<>d or hs_research_keepa_budget.used<20) and hs_research_keepa_budget.latest<now()-interval '3 seconds';
 return found;
end $$;
revoke all on function public.hs_research_take_keepa_slot() from public,anon,authenticated;
grant execute on function public.hs_research_take_keepa_slot() to service_role;
