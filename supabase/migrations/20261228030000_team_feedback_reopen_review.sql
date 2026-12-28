-- Narrowly scoped rework request. Existing admin update, confirmation, RLS and grants remain unchanged.
create function team_feedback_private.reopen_review(p_report_id uuid, p_expected_updated_at timestamptz, p_reason text)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_name text;
  v_reason text := pg_catalog.btrim(p_reason, E' \t\n\r\f\v　');
begin
  select p.display_name into v_name from public.staff_profiles p
  where p.user_id = v_uid and p.active and p.display_name <> 'スタッフテスト';
  if v_uid is null or v_name is null then
    raise exception 'Active staff required' using errcode = '42501';
  end if;
  if v_reason is null or pg_catalog.char_length(v_reason) not between 1 and 1900 then
    raise exception 'Reason required (1-1900 characters)' using errcode = '23514';
  end if;
  update public.team_feedback set status = 'reviewing'
  where id = p_report_id and status = 'verify' and updated_at = p_expected_updated_at;
  if not found then return false; end if;
  insert into public.team_feedback_comments(report_id,author_id,author_name,body)
  values(p_report_id,v_uid,v_name,'再修正依頼：'||v_reason);
  return true;
end;
$$;
revoke all on function team_feedback_private.reopen_review(uuid,timestamptz,text) from public,anon,authenticated;
grant execute on function team_feedback_private.reopen_review(uuid,timestamptz,text) to authenticated;

create function public.team_feedback_reopen_review(p_report_id uuid, p_expected_updated_at timestamptz, p_reason text)
returns boolean
language sql security invoker set search_path = ''
as $$
  select team_feedback_private.reopen_review(p_report_id,p_expected_updated_at,p_reason);
$$;
revoke all on function public.team_feedback_reopen_review(uuid,timestamptz,text) from public,anon,authenticated;
grant execute on function public.team_feedback_reopen_review(uuid,timestamptz,text) to authenticated;
