-- Separate research visibility from existing shared business roles.
create or replace function public.hs_research_access() returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('store',h.store,'all_stores',coalesce(h.all_stores,false))
 from public.staff_profiles s left join public.hs_research_hint_staff h using(user_id)
 where s.user_id=(select auth.uid()) and s.active and s.display_name<>'スタッフテスト'
$$;
revoke all on function public.hs_research_access() from public,anon,authenticated;
grant execute on function public.hs_research_access() to authenticated;
-- All-person authority is independent of the business role.
create function hs_research_private.can_review() returns boolean
language sql stable security definer set search_path='' as $$
 select hs_research_private.hint_can_access(null)
$$;
revoke all on function hs_research_private.can_review() from public,anon,authenticated;
grant execute on function hs_research_private.can_review() to authenticated;
alter policy hs_research_read on public.hs_research_candidates using (exists(select 1 from public.staff_profiles s where s.user_id=(select auth.uid()) and s.active and s.display_name<>'スタッフテスト' and (hs_research_candidates.owner_id=s.user_id or (select hs_research_private.can_review()))));
alter policy hs_research_update on public.hs_research_candidates using (exists(select 1 from public.staff_profiles s where s.user_id=(select auth.uid()) and s.active and s.display_name<>'スタッフテスト' and (hs_research_candidates.owner_id=s.user_id or (select hs_research_private.can_review())))) with check (exists(select 1 from public.staff_profiles s where s.user_id=(select auth.uid()) and s.active and s.display_name<>'スタッフテスト' and (hs_research_candidates.owner_id=s.user_id or (select hs_research_private.can_review()))));
alter policy hs_research_activity_read on public.hs_research_activity using (exists(select 1 from public.staff_profiles s where s.user_id=(select auth.uid()) and s.active and s.display_name<>'スタッフテスト' and (hs_research_activity.owner_id=s.user_id or (select hs_research_private.can_review()))));
alter policy hs_research_goals_read on public.hs_research_goals using (exists(select 1 from public.staff_profiles s where s.user_id=(select auth.uid()) and s.active and s.display_name<>'スタッフテスト' and (hs_research_goals.owner_id=s.user_id or (select hs_research_private.can_review()))));
alter policy hs_research_activity_admin on public.hs_research_activity using ((select hs_research_private.can_review())) with check ((select hs_research_private.can_review()));
alter policy hs_research_goals_admin on public.hs_research_goals using ((select hs_research_private.can_review())) with check ((select hs_research_private.can_review()));
-- Existing drafts remain editable after a reassignment; a new store must be authorized.
alter policy hs_research_insert on public.hs_research_candidates with check(owner_id=(select auth.uid()) and status='draft' and hs_research_private.hint_can_access(store));
CREATE OR REPLACE FUNCTION public.hs_research_guard_update()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare is_admin boolean; is_owner boolean;
begin
 select coalesce((public.hs_research_access()->>'all_stores')::boolean,false) into is_admin;
 if new.store is distinct from old.store and not coalesce(is_admin or (public.hs_research_access()->>'store')=new.store,false) then raise exception '担当店舗を確認してください';end if;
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
end $function$
;
CREATE OR REPLACE FUNCTION public.hs_research_record_outcome(p_id uuid, p_outcome text, p_reason text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare r text:=trim(coalesce(p_reason,'')); st text;
begin
 if not coalesce((public.hs_research_access()->>'all_stores')::boolean,false) then raise exception 'permission denied'; end if;
 if p_outcome not in ('accepted','rejected') or length(r)>500 or (p_outcome='rejected' and r='') then raise exception '理由を確認してください'; end if;
 select status into st from public.hs_research_candidates where id=p_id;
 if st='review' and not exists(select 1 from public.hs_research_dispatch where candidate_id=p_id) then
  update public.hs_research_candidates set status=case when p_outcome='accepted' then 'approved' else 'rejected' end where id=p_id and status='review';
  if not found then raise exception '進捗が変更されました'; end if;
 end if;
 update public.hs_research_activity set outcome=p_outcome,reason=case when p_outcome='rejected' then r else '' end,
 reason_history=case when p_outcome='rejected' then reason_history||jsonb_build_array(jsonb_build_object('at',now(),'reason',r)) else reason_history end where candidate_id=p_id;
 if not found then raise exception '提出実績がありません';end if;
end $function$
;
CREATE OR REPLACE FUNCTION public.hs_research_monthly(p_month date)
 RETURNS TABLE(owner_id uuid, display_name text, target integer, total bigint, accepted bigint, rejected bigint, pending bigint, sku_count bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
 where s.active and s.display_name<>'スタッフテスト' and exists(select 1 from public.staff_profiles me where me.user_id=auth.uid() and me.active and me.display_name<>'スタッフテスト' and (hs_research_private.can_review() or me.user_id=s.user_id))
 order by s.display_name
$function$
;
CREATE OR REPLACE FUNCTION public.hs_research_monthly_details(p_month date)
 RETURNS TABLE(candidate_id uuid, owner_id uuid, display_name text, title text, store text, outcome text, reason text, reason_history jsonb, submitted_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 with g as(select a.owner_id,a.store,a.group_key,min(a.submitted_at) first_at from public.hs_research_activity a group by a.owner_id,a.store,a.group_key)
 select a.candidate_id,a.owner_id,s.display_name,c.title,a.store,a.outcome,a.reason,a.reason_history,a.submitted_at
 from public.hs_research_activity a join g using(owner_id,store,group_key) join public.hs_research_candidates c on c.id=a.candidate_id left join public.staff_profiles s on s.user_id=a.owner_id
 where exists(select 1 from public.staff_profiles me where me.user_id=auth.uid() and me.active and me.display_name<>'スタッフテスト' and (hs_research_private.can_review() or a.owner_id=me.user_id)) and g.first_at >= (p_month::timestamp at time zone 'Asia/Tokyo') and g.first_at < ((p_month+interval '1 month')::timestamp at time zone 'Asia/Tokyo')
 order by a.submitted_at desc
$function$
;
create function hs_research_private.hs_research_master_additional_suppliers_shared() returns setof public.hs_research_master_additional_suppliers language sql stable security definer set search_path='' as $fn$
SELECT d.our_sku,
    d.parent_sku,
    c.store,
    c.id AS candidate_id,
    c.owner_id,
    p.ordinality AS component_no,
    r.ordinality + 1 AS supplier_no,
    r.value ->> 'url'::text AS supplier_url,
    r.value ->> 'purpose'::text AS purpose,
    r.value ->> 'color'::text AS color,
    r.value ->> 'size'::text AS size
   FROM public.hs_research_dispatch d
     JOIN public.hs_research_candidates c ON c.id = d.candidate_id
     CROSS JOIN LATERAL jsonb_array_elements(
        CASE
            WHEN jsonb_typeof(c.research_details -> 'parts'::text) = 'array'::text THEN c.research_details -> 'parts'::text
            ELSE '[]'::jsonb
        END) WITH ORDINALITY p(value, ordinality)
     CROSS JOIN LATERAL jsonb_array_elements(
        CASE
            WHEN jsonb_typeof(p.value -> 'additional_suppliers'::text) = 'array'::text THEN p.value -> 'additional_suppliers'::text
            WHEN NULLIF(p.value ->> 'supplier_url2'::text, ''::text) IS NOT NULL THEN jsonb_build_array(jsonb_build_object('url', p.value ->> 'supplier_url2'::text, 'purpose', p.value ->> 'supplier_url2_purpose'::text, 'color', p.value ->> 'color2'::text, 'size', p.value ->> 'size2'::text))
            ELSE '[]'::jsonb
        END) WITH ORDINALITY r(value, ordinality)
  WHERE d.status = 'complete'::text AND d.our_sku IS NOT NULL AND NULLIF(r.value ->> 'url'::text, ''::text) IS NOT NULL and (current_setting('role',true)='service_role' or exists(select 1 from public.staff_profiles me where me.user_id=auth.uid() and me.active and me.display_name<>'スタッフテスト' and (me.role='admin' or me.user_id=c.owner_id)))
$fn$;
revoke all on function hs_research_private.hs_research_master_additional_suppliers_shared() from public,anon,authenticated;
grant execute on function hs_research_private.hs_research_master_additional_suppliers_shared() to authenticated,service_role;
create or replace view public.hs_research_master_additional_suppliers with (security_invoker=true) as select * from hs_research_private.hs_research_master_additional_suppliers_shared();
create function hs_research_private.hs_research_master_supplier_links_shared() returns setof public.hs_research_master_supplier_links language sql stable security definer set search_path='' as $fn$
SELECT d.our_sku,
    d.parent_sku,
    c.store,
    c.id AS candidate_id,
    c.owner_id,
    p.ordinality AS component_no,
    p.value ->> 'supplier_url'::text AS primary_url,
    p.value ->> 'color'::text AS primary_color,
    p.value ->> 'size'::text AS primary_size,
        CASE
            WHEN (p.value ->> 'supplier_url2_purpose'::text) = 'backup'::text THEN p.value ->> 'supplier_url2'::text
            ELSE NULL::text
        END AS backup_url,
        CASE
            WHEN (p.value ->> 'supplier_url2_purpose'::text) = 'backup'::text THEN p.value ->> 'color2'::text
            ELSE NULL::text
        END AS backup_color,
        CASE
            WHEN (p.value ->> 'supplier_url2_purpose'::text) = 'backup'::text THEN p.value ->> 'size2'::text
            ELSE NULL::text
        END AS backup_size,
        CASE
            WHEN (p.value ->> 'supplier_url2_purpose'::text) = 'image'::text THEN p.value ->> 'supplier_url2'::text
            ELSE NULL::text
        END AS image_url2,
        CASE
            WHEN (p.value ->> 'supplier_url2_purpose'::text) = 'image'::text THEN p.value ->> 'color2'::text
            ELSE NULL::text
        END AS image_color2,
        CASE
            WHEN (p.value ->> 'supplier_url2_purpose'::text) = 'image'::text THEN p.value ->> 'size2'::text
            ELSE NULL::text
        END AS image_size2,
    p.value ->> 'image_reference_url'::text AS image_reference_url,
    p.value ->> 'image_reference_color'::text AS image_reference_color,
    p.value ->> 'image_reference_size'::text AS image_reference_size,
        CASE
            WHEN COALESCE(p.value ->> 'supplier_url2_purpose'::text, ''::text) <> ALL (ARRAY['backup'::text, 'image'::text]) THEN p.value ->> 'supplier_url2'::text
            ELSE NULL::text
        END AS unclassified_url2
   FROM public.hs_research_dispatch d
     JOIN public.hs_research_candidates c ON c.id = d.candidate_id
     CROSS JOIN LATERAL jsonb_array_elements(
        CASE
            WHEN jsonb_typeof(c.research_details -> 'parts'::text) = 'array'::text THEN c.research_details -> 'parts'::text
            ELSE '[]'::jsonb
        END) WITH ORDINALITY p(value, ordinality)
  WHERE d.status = 'complete'::text AND d.our_sku IS NOT NULL and (current_setting('role',true)='service_role' or exists(select 1 from public.staff_profiles me where me.user_id=auth.uid() and me.active and me.display_name<>'スタッフテスト' and (me.role='admin' or me.user_id=c.owner_id)))
$fn$;
revoke all on function hs_research_private.hs_research_master_supplier_links_shared() from public,anon,authenticated;
grant execute on function hs_research_private.hs_research_master_supplier_links_shared() to authenticated,service_role;
create or replace view public.hs_research_master_supplier_links with (security_invoker=true) as select * from hs_research_private.hs_research_master_supplier_links_shared();

-- Research changes have separate audit trail and optimistic concurrency checks.
create table hs_staff_permissions_private.research_audit(
 id bigint generated always as identity primary key, changed_at timestamptz not null default now(),
 actor_name text not null,target_name text not null, target_id uuid not null,
 old_scope text not null,new_scope text not null,check(old_scope<>new_scope));
alter table hs_staff_permissions_private.research_audit enable row level security;
revoke all on hs_staff_permissions_private.research_audit from public,anon,authenticated;
create function public.hs_staff_permissions_set_research(p_user_id uuid,p_expected_scope text,p_scope text) returns boolean
language plpgsql security definer set search_path='' as $$
declare t public.staff_profiles%rowtype; actor text; old_scope text;
begin
 if not public.hs_staff_permissions_can_manage() then raise exception using errcode='42501',message='権限管理の利用権限がありません';end if;
 if p_scope is null or p_scope not in ('HAPPYSUGAR','Akaaka','SunnyGlow','all') or p_expected_scope is null or p_scope=p_expected_scope then raise exception using errcode='22023',message='担当を確認してください';end if;
 select display_name into actor from public.staff_profiles where user_id=auth.uid() for update;
 if not public.hs_staff_permissions_can_manage() or p_user_id is null or exists(select 1 from hs_staff_permissions_private.owner where user_id=p_user_id) then raise exception using errcode='42501',message='変更できません';end if;
 select * into t from public.staff_profiles where user_id=p_user_id for update;
 if not found or not t.active or t.display_name='スタッフテスト' then raise exception using errcode='22023',message='有効なスタッフを確認してください';end if;
 select case when all_stores then 'all' else store end into old_scope from public.hs_research_hint_staff where user_id=p_user_id for update;
 old_scope:=coalesce(old_scope,'none');
 if old_scope<>p_expected_scope then raise exception using errcode='40001',message='最新の権限を確認してください';end if;
 insert into public.hs_research_hint_staff(user_id,store,all_stores) values(p_user_id,case when p_scope='all' then null else p_scope end,p_scope='all')
 on conflict(user_id) do update set store=excluded.store,all_stores=excluded.all_stores;
 insert into hs_staff_permissions_private.research_audit(actor_name,target_name,target_id,old_scope,new_scope) values(actor,t.display_name,t.user_id,old_scope,p_scope);
 return true;
end $$;
revoke all on function public.hs_staff_permissions_set_research(uuid,text,text) from public,anon,authenticated;
grant execute on function public.hs_staff_permissions_set_research(uuid,text,text) to authenticated;
create or replace function public.hs_staff_permissions_list() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if not public.hs_staff_permissions_can_manage() then raise exception using errcode='42501',message='権限管理の利用権限がありません';end if;
 return jsonb_build_object(
 'staff',coalesce((select jsonb_agg(jsonb_build_object('user_id',s.user_id,'display_name',s.display_name,'role',s.role,'active',s.active,
 'protected',o.user_id is not null or not s.active or s.display_name='スタッフテスト','owner',o.user_id is not null,'store',h.store,'research_scope',case when h.all_stores then 'all' else coalesce(h.store,'none') end)
 order by (o.user_id is not null) desc,s.active desc,s.display_name)
 from public.staff_profiles s left join hs_staff_permissions_private.owner o using(user_id)
 left join public.hs_research_hint_staff h using(user_id)),'[]'::jsonb),
 'research_history',coalesce((select jsonb_agg(to_jsonb(a) order by a.id desc) from (select id,changed_at,actor_name,target_name,old_scope,new_scope from hs_staff_permissions_private.research_audit order by id desc limit 50) a),'[]'::jsonb),
 'history',coalesce((select jsonb_agg(to_jsonb(a) order by a.id desc) from
 (select id,changed_at,actor_name,target_name,old_role,new_role from hs_staff_permissions_private.audit order by id desc limit 50) a),'[]'::jsonb));
end $$;
