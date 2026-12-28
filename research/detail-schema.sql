-- Optional structured draft details; current RLS and transition guard stay intact.
alter table public.hs_research_candidates add column research_details jsonb not null default '{}'::jsonb
 check (jsonb_typeof(research_details)='object' and octet_length(research_details::text)<=32000);
grant insert(research_details),update(research_details) on public.hs_research_candidates to authenticated;
-- Existing candidates remain intact. New/changed active reservations are exclusive across stores.
create schema if not exists hs_research_private;
revoke all on schema hs_research_private from public,anon,authenticated;
create function hs_research_private.guard_reservation() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.asin is null or new.status='rejected' then return new; end if;
 if tg_op='UPDATE' and old.asin is not distinct from new.asin and old.store=new.store and old.status<>'rejected' then return new; end if;
 perform pg_advisory_xact_lock(hashtextextended('hs-research:'||new.asin,0));
 if exists(select 1 from public.hs_research_candidates c where c.asin=new.asin and c.id<>new.id and c.status<>'rejected') then
   raise exception using errcode='23505',message='リサーチ候補は既に確保されています';
 end if;
 return new;
end $$;
revoke all on function hs_research_private.guard_reservation() from public,anon,authenticated;
create trigger hs_research_reservation before insert or update of asin,store,status on public.hs_research_candidates for each row execute function hs_research_private.guard_reservation();
