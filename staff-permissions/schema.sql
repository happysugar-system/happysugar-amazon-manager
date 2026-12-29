-- Dedicated role-management surface. No changes to existing profile rows, grants or RLS.
create schema hs_staff_permissions_private;
revoke all on schema hs_staff_permissions_private from public,anon,authenticated;
create table hs_staff_permissions_private.owner(
 user_id uuid primary key
);
insert into hs_staff_permissions_private.owner(user_id)
 select user_id from public.staff_profiles where display_name='さち' and active and role='admin';
do $$begin if (select count(*) from hs_staff_permissions_private.owner)<>1 then raise exception '最高管理者を確認してください';end if;end$$;
create table hs_staff_permissions_private.audit(
 id bigint generated always as identity primary key,
 changed_at timestamptz not null default now(),
 actor_id uuid not null, actor_name text not null,
 target_id uuid not null, target_name text not null,
 old_role text not null check(old_role in ('admin','staff')),
 new_role text not null check(new_role in ('admin','staff')),
 check(old_role<>new_role)
);
alter table hs_staff_permissions_private.owner enable row level security;
alter table hs_staff_permissions_private.audit enable row level security;
revoke all on all tables in schema hs_staff_permissions_private from public,anon,authenticated;
create function public.hs_staff_permissions_can_manage() returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from hs_staff_permissions_private.owner o join public.staff_profiles s using(user_id)
 where o.user_id=(select auth.uid()) and s.active and s.role='admin' and s.display_name<>'スタッフテスト')
$$;
revoke all on function public.hs_staff_permissions_can_manage() from public,anon,authenticated;
grant execute on function public.hs_staff_permissions_can_manage() to authenticated;

create function public.hs_staff_permissions_list() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if not public.hs_staff_permissions_can_manage() then raise exception using errcode='42501',message='権限管理の利用権限がありません';end if;
 return jsonb_build_object(
 'staff',coalesce((select jsonb_agg(jsonb_build_object('user_id',s.user_id,'display_name',s.display_name,'role',s.role,'active',s.active,
 'protected',o.user_id is not null or not s.active or s.display_name='スタッフテスト','owner',o.user_id is not null,'store',h.store)
 order by (o.user_id is not null) desc,s.active desc,s.display_name)
 from public.staff_profiles s left join hs_staff_permissions_private.owner o using(user_id)
 left join public.hs_research_hint_staff h using(user_id)),'[]'::jsonb),
 'history',coalesce((select jsonb_agg(to_jsonb(a) order by a.id desc) from
 (select id,changed_at,actor_name,target_name,old_role,new_role from hs_staff_permissions_private.audit order by id desc limit 50) a),'[]'::jsonb));
end $$;
revoke all on function public.hs_staff_permissions_list() from public,anon,authenticated;
grant execute on function public.hs_staff_permissions_list() to authenticated;

create function public.hs_staff_permissions_set_role(p_user_id uuid,p_expected_role text,p_role text) returns boolean
language plpgsql security definer set search_path='' as $$
declare actor public.staff_profiles%rowtype; target public.staff_profiles%rowtype;
begin
 if not public.hs_staff_permissions_can_manage() then raise exception using errcode='42501',message='権限管理の利用権限がありません';end if;
 if p_role is null or p_expected_role is null or p_role not in ('admin','staff') or p_expected_role not in ('admin','staff') or p_role=p_expected_role then raise exception using errcode='22023',message='変更する権限を確認してください';end if;
 -- Lock the owner row, then the target. Check access again after taking the lock.
 select * into actor from public.staff_profiles where user_id=(select auth.uid()) for update;
 if not found or not actor.active or actor.role<>'admin' or not public.hs_staff_permissions_can_manage() then raise exception using errcode='42501',message='権限管理の利用権限がありません';end if;
 if p_user_id is null or p_user_id=actor.user_id or exists(select 1 from hs_staff_permissions_private.owner where user_id=p_user_id) then raise exception using errcode='42501',message='最高管理者の権限は変更できません';end if;
 select * into target from public.staff_profiles where user_id=p_user_id for update;
 if not found or not target.active or target.display_name='スタッフテスト' then raise exception using errcode='22023',message='有効なスタッフを確認してください';end if;
 if target.role<>p_expected_role then raise exception using errcode='40001',message='他の操作で権限が変更されました。再読込してください';end if;
 update public.staff_profiles set role=p_role where user_id=p_user_id;
 insert into hs_staff_permissions_private.audit(actor_id,actor_name,target_id,target_name,old_role,new_role)
 values(actor.user_id,actor.display_name,target.user_id,target.display_name,target.role,p_role);
 return true;
end $$;
revoke all on function public.hs_staff_permissions_set_role(uuid,text,text) from public,anon,authenticated;
grant execute on function public.hs_staff_permissions_set_role(uuid,text,text) to authenticated;
