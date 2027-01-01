alter table public.hs_sales_staff_monthly_cache add column if not exists sale_month boolean;
grant update (sale_month) on public.hs_sales_staff_monthly_cache to authenticated;
create policy hs_sales_staff_monthly_admin_sale_update on public.hs_sales_staff_monthly_cache for update to authenticated
 using (exists(select 1 from public.staff_profiles s where s.user_id=(select auth.uid()) and s.active and s.role='admin'))
 with check (exists(select 1 from public.staff_profiles s where s.user_id=(select auth.uid()) and s.active and s.role='admin'));
