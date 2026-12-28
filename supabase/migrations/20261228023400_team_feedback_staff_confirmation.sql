-- Staff can acknowledge an existing review, not edit the report or its resolution.
-- Keep existing table RLS and grants intact; only a narrowly scoped RPC is exposed.
create schema team_feedback_private;
revoke all on schema team_feedback_private from public, anon, authenticated;
grant usage on schema team_feedback_private to authenticated;

create function team_feedback_private.confirm_review(p_report_id uuid, p_expected_updated_at timestamptz)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_name text;
begin
  select p.display_name into v_name
  from public.staff_profiles p
  where p.user_id = v_uid and p.active and p.display_name <> 'スタッフテスト';
  if v_uid is null or v_name is null then
    raise exception 'Active staff required' using errcode = '42501';
  end if;
  update public.team_feedback
  set status = 'done'
  where id = p_report_id and status = 'verify'
    and updated_at = p_expected_updated_at
    and pg_catalog.btrim(resolution) <> '';
  if not found then return false; end if;
  insert into public.team_feedback_comments(report_id,author_id,author_name,body)
    values(p_report_id,v_uid,v_name,'確認OK：改善内容を確認し、問題がないことを確認しました。');
  return true;
end;
$$;
revoke all on function team_feedback_private.confirm_review(uuid,timestamptz) from public, anon, authenticated;
grant execute on function team_feedback_private.confirm_review(uuid,timestamptz) to authenticated;

create function public.team_feedback_confirm_review(p_report_id uuid, p_expected_updated_at timestamptz)
returns boolean
language sql security invoker set search_path = ''
as $$
  select team_feedback_private.confirm_review(p_report_id,p_expected_updated_at);
$$;
revoke all on function public.team_feedback_confirm_review(uuid,timestamptz) from public, anon, authenticated;
grant execute on function public.team_feedback_confirm_review(uuid,timestamptz) to authenticated;
