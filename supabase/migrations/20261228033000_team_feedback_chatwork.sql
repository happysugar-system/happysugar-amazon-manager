-- Notifications only on entry into staff verification. No polling and no backfill.
create table team_feedback_private.chatwork_outbox (
 id uuid primary key default gen_random_uuid(),
 report_id uuid not null references public.team_feedback(id) on delete cascade,
 review_at timestamptz not null,
 capability uuid not null default gen_random_uuid(),
 status text not null default 'queued' check(status in ('queued','sending','sent','needs_setup','failed','uncertain','skipped','dispatch_failed')),
 request_id bigint,
 message_id text,
 result_code text,
 created_at timestamptz not null default now(),
 finished_at timestamptz,
 unique(report_id,review_at)
);
alter table team_feedback_private.chatwork_outbox enable row level security;
revoke all on team_feedback_private.chatwork_outbox from public,anon,authenticated;
grant usage on schema team_feedback_private to service_role;

create function team_feedback_private.enqueue_chatwork() returns trigger
language plpgsql security definer set search_path='' as $$
declare v_id uuid; v_cap uuid; v_request bigint;
begin
 if new.status <> 'verify' or old.status = 'verify' or pg_catalog.btrim(new.resolution) = '' then return new; end if;
 insert into team_feedback_private.chatwork_outbox(report_id,review_at)
 values(new.id,new.updated_at) on conflict(report_id,review_at) do nothing returning id,capability into v_id,v_cap;
 if v_id is null then return new; end if;
 begin
  select net.http_post(url:='https://osldblrpjmcpmxmucqwo.supabase.co/functions/v1/team-feedback-chatwork',
    body:=pg_catalog.jsonb_build_object('id',v_id,'capability',v_cap),
    headers:='{"Content-Type":"application/json"}'::jsonb,timeout_milliseconds:=25000) into v_request;
  update team_feedback_private.chatwork_outbox set request_id=v_request where id=v_id;
 exception when others then
  update team_feedback_private.chatwork_outbox set status='dispatch_failed',finished_at=now(),result_code='dispatch_error' where id=v_id;
 end;
 return new;
exception when others then
 -- A failure of an isolated notification must never undo a report update.
 raise warning 'team feedback notification enqueue failed (%).', SQLSTATE;
 return new;
end; $$;
revoke all on function team_feedback_private.enqueue_chatwork() from public,anon,authenticated;
create trigger team_feedback_chatwork_notify after update of status on public.team_feedback
 for each row when (new.status='verify' and old.status is distinct from new.status)
 execute function team_feedback_private.enqueue_chatwork();

create function team_feedback_private.claim_chatwork(p_id uuid,p_capability uuid,p_ready boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare j team_feedback_private.chatwork_outbox%rowtype; r public.team_feedback%rowtype;
begin
 select * into j from team_feedback_private.chatwork_outbox where id=p_id and capability=p_capability and status='queued' for update;
 if not found then return null; end if;
 select * into r from public.team_feedback where id=j.report_id;
 if r.status is distinct from 'verify' or exists(select 1 from team_feedback_private.chatwork_outbox x where x.report_id=j.report_id and x.review_at>j.review_at) then
  update team_feedback_private.chatwork_outbox set status='skipped',finished_at=now(),result_code='outdated' where id=j.id;return null;
 end if;
 if not coalesce(p_ready,false) then
  update team_feedback_private.chatwork_outbox set status='needs_setup',finished_at=now(),result_code='token_missing' where id=j.id;return null;
 end if;
 update team_feedback_private.chatwork_outbox set status='sending' where id=j.id;
 return pg_catalog.jsonb_build_object('title',r.title);
end; $$;
revoke all on function team_feedback_private.claim_chatwork(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function team_feedback_private.claim_chatwork(uuid,uuid,boolean) to service_role;
create function public.team_feedback_chatwork_claim(p_id uuid,p_capability uuid,p_ready boolean)
returns jsonb language sql security invoker set search_path='' as $$
 select team_feedback_private.claim_chatwork(p_id,p_capability,p_ready);
$$;
revoke all on function public.team_feedback_chatwork_claim(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.team_feedback_chatwork_claim(uuid,uuid,boolean) to service_role;

create function team_feedback_private.finish_chatwork(p_id uuid,p_capability uuid,p_status text,p_message_id text,p_code text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if p_status not in ('sent','failed','uncertain') or p_status is null or (p_status='sent' and (p_message_id is null or p_message_id !~ '^[0-9]+$')) then return false; end if;
 update team_feedback_private.chatwork_outbox set status=p_status,message_id=case when p_status='sent' then p_message_id else null end,
 result_code=pg_catalog.left(p_code,50),finished_at=now() where id=p_id and capability=p_capability and status='sending';
 return found;
end; $$;
revoke all on function team_feedback_private.finish_chatwork(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function team_feedback_private.finish_chatwork(uuid,uuid,text,text,text) to service_role;
create function public.team_feedback_chatwork_finish(p_id uuid,p_capability uuid,p_status text,p_message_id text,p_code text)
returns boolean language sql security invoker set search_path='' as $$
 select team_feedback_private.finish_chatwork(p_id,p_capability,p_status,p_message_id,p_code);
$$;
revoke all on function public.team_feedback_chatwork_finish(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.team_feedback_chatwork_finish(uuid,uuid,text,text,text) to service_role;

create function team_feedback_private.chatwork_delivery(p_report_id uuid)
returns text language plpgsql security definer set search_path='' as $$
declare v text;
begin
 if not exists(select 1 from public.staff_profiles p where p.user_id=auth.uid() and p.active and p.role='admin' and p.display_name<>'スタッフテスト') then
  raise exception 'Admin required' using errcode='42501';
 end if;
 select case when status in ('queued','sending') and created_at<now()-interval '2 minutes' then 'uncertain' else status end into v
 from team_feedback_private.chatwork_outbox where report_id=p_report_id order by review_at desc limit 1;
 return coalesce(v,'not_queued');
end; $$;
revoke all on function team_feedback_private.chatwork_delivery(uuid) from public,anon,authenticated;
grant execute on function team_feedback_private.chatwork_delivery(uuid) to authenticated;
create function public.team_feedback_chatwork_delivery(p_report_id uuid)
returns text language sql security invoker set search_path='' as $$
 select team_feedback_private.chatwork_delivery(p_report_id);
$$;
revoke all on function public.team_feedback_chatwork_delivery(uuid) from public,anon,authenticated;
grant execute on function public.team_feedback_chatwork_delivery(uuid) to authenticated;
