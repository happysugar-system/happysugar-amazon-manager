alter table public.hs_research_dispatch add column if not exists sheet_components jsonb;
alter table public.hs_research_dispatch add column if not exists staff_sheet_synced_at timestamptz;
alter table public.hs_research_dispatch add column if not exists staff_sheet_message text;
