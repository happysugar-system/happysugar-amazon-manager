-- Only the verified, blank test-only Google workbook is registered here.
create table public.hs_research_qa_book (
 lock_key integer primary key default 1 check(lock_key=1),
 book_id text not null unique,
 book_title text not null check(book_title like 'HAPPYSUGAR QA ONLY - %')
);
alter table public.hs_research_qa_book enable row level security;
revoke all on public.hs_research_qa_book from public,anon,authenticated;
grant select on public.hs_research_qa_book to service_role;
