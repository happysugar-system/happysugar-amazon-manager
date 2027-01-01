create table if not exists public.hs_sales_staff_monthly_cache (
 account_code text not null check (account_code in ('HAPPYSUGAR','AKAAKA','SUNNYGLOW')),
 data_from date not null, data_to date not null,
 status text not null check (status in ('creating','pending','reading','ready','error')),
 report_id text, attempts integer not null default 0 check (attempts>=0),
 checked_at timestamptz not null default now(), next_attempt_at timestamptz,
 success_at timestamptz, error_code text, payload jsonb,
 primary key(account_code,data_from,data_to),
 check (data_from=date_trunc('month',data_from)::date and data_to=(data_from+interval '1 month - 1 day')::date),
 check (status<>'ready' or (payload is not null and success_at is not null))
);
alter table public.hs_sales_staff_monthly_cache enable row level security;
revoke all on public.hs_sales_staff_monthly_cache from anon, authenticated;
grant select on public.hs_sales_staff_monthly_cache to authenticated;
grant select, insert, update on public.hs_sales_staff_monthly_cache to service_role;
create policy hs_sales_staff_monthly_admin_read on public.hs_sales_staff_monthly_cache for select to authenticated
 using (exists(select 1 from public.staff_profiles s where s.user_id=(select auth.uid()) and s.active and s.role='admin'));
