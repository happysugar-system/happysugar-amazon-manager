create table public.hs_research_dispatch(
 candidate_id uuid primary key references public.hs_research_candidates(id),
 status text not null check(status in ('sending','master_registered','complete','needs_check')),
 our_sku text, jan text, message text not null default '',
 started_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
alter table public.hs_research_dispatch enable row level security;
revoke all on public.hs_research_dispatch from public,anon,authenticated;
grant select on public.hs_research_dispatch to authenticated;
grant select,insert,update on public.hs_research_dispatch to service_role;
grant select on public.hs_research_candidates to service_role;
create policy research_dispatch_read on public.hs_research_dispatch for select to authenticated
 using(exists(select 1 from public.hs_research_candidates c where c.id=candidate_id));
-- Claim only from trusted Edge Function. Check own draft and exact saved version under row lock.
create function public.hs_research_dispatch_claim(p_id uuid,p_owner uuid,p_updated timestamptz) returns jsonb
language plpgsql security definer set search_path='' as $$
declare c public.hs_research_candidates%rowtype;
begin
 select * into c from public.hs_research_candidates where id=p_id and owner_id=p_owner and status='draft' and updated_at=p_updated for update;
 if not found or not exists(select 1 from public.staff_profiles s where s.user_id=p_owner and s.active and s.display_name<>'スタッフテスト') then return null;end if;
 insert into public.hs_research_dispatch(candidate_id,status) values(c.id,'sending') on conflict do nothing;
 if not found then return null;end if;
 return to_jsonb(c);
end $$;
revoke all on function public.hs_research_dispatch_claim(uuid,uuid,timestamptz) from public,anon,authenticated;
grant execute on function public.hs_research_dispatch_claim(uuid,uuid,timestamptz) to service_role;
create function hs_research_private.guard_dispatch() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.hs_research_dispatch d where d.candidate_id=old.id) then raise exception '提出処理が開始済みです。再送せず管理者へ確認してください。';end if;
 return new;
end $$;
revoke all on function hs_research_private.guard_dispatch() from public,anon,authenticated;
create trigger hs_research_dispatch_guard before update on public.hs_research_candidates for each row execute function hs_research_private.guard_dispatch();
-- Legacy credentials are Vault secrets and are never visible to any client.
create function public.hs_research_gas_config() returns jsonb language sql security definer set search_path='' as $$
 select jsonb_build_object('url',(select decrypted_secret from vault.decrypted_secrets where name='hs_research_legacy_gas_url'),
 'token',(select decrypted_secret from vault.decrypted_secrets where name='hs_research_legacy_gas_token'))
$$;
revoke all on function public.hs_research_gas_config() from public,anon,authenticated;
grant execute on function public.hs_research_gas_config() to service_role;
