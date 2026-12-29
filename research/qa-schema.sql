-- Isolated QA data only. No trigger, foreign key, or link to product tables.
create table public.hs_research_qa_runs (
 lock_key integer primary key default 1 check(lock_key=1),
 run_id uuid not null unique,
 started_at timestamptz not null default now(),
 book_id text,
 book_title text not null,
 payload jsonb not null default '{}'::jsonb
);
alter table public.hs_research_qa_runs enable row level security;
revoke all on public.hs_research_qa_runs from public, anon, authenticated;
grant select,insert,update,delete on public.hs_research_qa_runs to service_role;
