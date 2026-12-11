begin;

create table public.amazon_ads_oauth_flows (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references public.staff_profiles(user_id) on delete cascade,
  account_code text not null references public.amazon_accounts(code),
  launch_hash text not null unique,
  state_hash text unique,
  browser_hash text,
  verifier text,
  expires_at timestamptz not null default (now() + interval '10 minutes'),
  candidates jsonb,
  secret_id uuid
);

create table public.amazon_ads_connections (
  account_code text primary key references public.amazon_accounts(code),
  profile_id text not null unique check (profile_id ~ '^[0-9]{1,30}$'),
  secret_id uuid not null unique,
  connected_by uuid references public.staff_profiles(user_id) on delete set null,
  connected_at timestamptz not null default now()
);

alter table public.amazon_ads_oauth_flows enable row level security;
alter table public.amazon_ads_connections enable row level security;
revoke all on public.amazon_ads_oauth_flows, public.amazon_ads_connections from public, anon, authenticated;
grant select, insert, update, delete on public.amazon_ads_oauth_flows to service_role;
grant select on public.amazon_ads_connections to service_role;

create function public.amazon_ads_prune_flows() returns void
language sql security definer set search_path = ''
as $$
  with expired as (
    delete from public.amazon_ads_oauth_flows where expires_at <= now()
    returning secret_id
  )
  delete from vault.secrets
  where id in (select secret_id from expired);
$$;

create function public.amazon_ads_stage_grant(p_flow uuid, p_candidates jsonb, p_token text)
returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  perform 1 from public.amazon_ads_oauth_flows f
    join public.staff_profiles s on s.user_id = f.admin_id
    where f.id = p_flow and f.expires_at > now() and f.state_hash is null
      and f.browser_hash is not null and f.secret_id is null
      and s.active and s.role = 'admin'
    for update of f;
  if not found then return false; end if;

  update public.amazon_ads_oauth_flows
    set candidates = p_candidates, expires_at = now() + interval '30 minutes',
        secret_id = vault.create_secret(p_token)
    where id = p_flow;
  return true;
end;
$$;

create function public.amazon_ads_confirm_profile(p_flow uuid, p_admin uuid, p_profile text)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  flow public.amazon_ads_oauth_flows%rowtype;
  previous_secret uuid;
begin
  select f.* into flow
    from public.amazon_ads_oauth_flows f join public.staff_profiles s on s.user_id = f.admin_id
    where f.id = p_flow and f.admin_id = p_admin and f.expires_at > now()
      and f.secret_id is not null and f.candidates @> jsonb_build_array(jsonb_build_object('id', p_profile))
      and s.active and s.role = 'admin'
    for update of f;
  if not found then return false; end if;

  -- Serialize replacements for the same store even when there is no existing connection.
  perform 1 from public.amazon_accounts where code = flow.account_code for no key update;
  select secret_id into previous_secret from public.amazon_ads_connections where account_code = flow.account_code;
  insert into public.amazon_ads_connections(account_code, profile_id, secret_id, connected_by)
    values (flow.account_code, p_profile, flow.secret_id, p_admin)
    on conflict (account_code) do update
      set profile_id = excluded.profile_id, secret_id = excluded.secret_id,
          connected_by = excluded.connected_by, connected_at = now();

  delete from public.amazon_ads_oauth_flows where id = flow.id;
  delete from vault.secrets where id = previous_secret;
  return true;
end;
$$;

revoke all on function public.amazon_ads_prune_flows(),
  public.amazon_ads_stage_grant(uuid,jsonb,text),
  public.amazon_ads_confirm_profile(uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.amazon_ads_prune_flows(),
  public.amazon_ads_stage_grant(uuid,jsonb,text),
  public.amazon_ads_confirm_profile(uuid,uuid,text) to service_role;

commit;
