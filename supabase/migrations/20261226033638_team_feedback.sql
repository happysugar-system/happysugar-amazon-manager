-- Staff collaboration, isolated from Amazon listings and existing workflows.
create table public.team_feedback (
 id uuid primary key default gen_random_uuid(),
 author_id uuid not null default auth.uid(),
 author_name text not null check(char_length(author_name) between 1 and 100),
 kind text not null check(kind in ('bug','idea','question','good')),
 app text not null check(app in ('registration','sales','inventory','other')),
 store text not null default 'all' check(store in ('all','HAPPYSUGAR','Akaaka','SunnyGlow')),
 sku text not null default '' check(char_length(sku)<=100),
 title text not null check(char_length(btrim(title)) between 1 and 120),
 body text not null default '' check(char_length(body)<=4000),
 images text[] not null default '{}' check(cardinality(images)<=3 and array_position(images,null) is null),
 status text not null default 'new' check(status in ('new','reviewing','working','verify','done','parked')),
 resolution text not null default '' check(char_length(resolution)<=2000),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check(status<>'done' or char_length(btrim(resolution))>0)
);
create index team_feedback_created_idx on public.team_feedback(created_at desc);
create index team_feedback_status_idx on public.team_feedback(status,created_at desc);
create table public.team_feedback_comments (
 id uuid primary key default gen_random_uuid(),
 report_id uuid not null references public.team_feedback(id) on delete cascade,
 author_id uuid not null default auth.uid(),
 author_name text not null check(char_length(author_name) between 1 and 100),
 body text not null check(char_length(btrim(body)) between 1 and 2000),
 created_at timestamptz not null default now()
);
create index team_feedback_comments_report_idx on public.team_feedback_comments(report_id,created_at);
create table public.team_feedback_reactions (
 report_id uuid not null references public.team_feedback(id) on delete cascade,
 user_id uuid not null default auth.uid(),
 created_at timestamptz not null default now(),
 primary key(report_id,user_id)
);
alter table public.team_feedback enable row level security;
alter table public.team_feedback_comments enable row level security;
alter table public.team_feedback_reactions enable row level security;
revoke all on public.team_feedback,public.team_feedback_comments,public.team_feedback_reactions from public,anon,authenticated;
grant select on public.team_feedback,public.team_feedback_comments,public.team_feedback_reactions to authenticated;
grant insert(id,author_id,author_name,kind,app,store,sku,title,body,images) on public.team_feedback to authenticated;
grant update(status,resolution) on public.team_feedback to authenticated;
grant insert(id,report_id,author_id,author_name,body) on public.team_feedback_comments to authenticated;
grant insert(report_id,user_id),delete on public.team_feedback_reactions to authenticated;
create policy team_feedback_read on public.team_feedback for select to authenticated using (exists(select 1 from public.staff_profiles p where p.user_id=(select auth.uid()) and p.active and p.display_name<>'スタッフテスト'));
create policy team_feedback_create on public.team_feedback for insert to authenticated with check (
 author_id=(select auth.uid()) and exists(select 1 from public.staff_profiles p where p.user_id=(select auth.uid()) and p.active and p.display_name=author_name and p.display_name<>'スタッフテスト')
 and status='new' and resolution='' and not exists(select 1 from unnest(images) a(path) where path not like author_id::text||'/'||id::text||'/%')
);
create policy team_feedback_admin_update on public.team_feedback for update to authenticated using (exists(select 1 from public.staff_profiles p where p.user_id=(select auth.uid()) and p.active and p.role='admin' and p.display_name<>'スタッフテスト')) with check (exists(select 1 from public.staff_profiles p where p.user_id=(select auth.uid()) and p.active and p.role='admin' and p.display_name<>'スタッフテスト'));
create policy team_feedback_comments_read on public.team_feedback_comments for select to authenticated using (exists(select 1 from public.staff_profiles p where p.user_id=(select auth.uid()) and p.active and p.display_name<>'スタッフテスト'));
create policy team_feedback_comments_create on public.team_feedback_comments for insert to authenticated with check(author_id=(select auth.uid()) and exists(select 1 from public.staff_profiles p where p.user_id=(select auth.uid()) and p.active and p.display_name=author_name and p.display_name<>'スタッフテスト'));
create policy team_feedback_reactions_read on public.team_feedback_reactions for select to authenticated using(exists(select 1 from public.staff_profiles p where p.user_id=(select auth.uid()) and p.active and p.display_name<>'スタッフテスト'));
create policy team_feedback_reactions_create on public.team_feedback_reactions for insert to authenticated with check(user_id=(select auth.uid()) and exists(select 1 from public.staff_profiles p where p.user_id=(select auth.uid()) and p.active and p.display_name<>'スタッフテスト'));
create policy team_feedback_reactions_remove on public.team_feedback_reactions for delete to authenticated using(user_id=(select auth.uid()) and exists(select 1 from public.staff_profiles p where p.user_id=(select auth.uid()) and p.active and p.display_name<>'スタッフテスト'));
create function public.team_feedback_touch() returns trigger language plpgsql security invoker set search_path='' as $$ begin new.updated_at=now();return new;end; $$;
revoke all on function public.team_feedback_touch() from public,anon,authenticated;
create trigger team_feedback_touch before update on public.team_feedback for each row execute function public.team_feedback_touch();
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('team-feedback','team-feedback',false,6291456,array['image/jpeg','image/png','image/webp']);
create policy team_feedback_image_upload on storage.objects for insert to authenticated with check(bucket_id='team-feedback' and (storage.foldername(name))[1]=(select auth.uid())::text and array_length(storage.foldername(name),1)=2 and exists(select 1 from public.staff_profiles p where p.user_id=(select auth.uid()) and p.active and p.display_name<>'スタッフテスト'));
create policy team_feedback_image_read on storage.objects for select to authenticated using(bucket_id='team-feedback' and exists(select 1 from public.staff_profiles p where p.user_id=(select auth.uid()) and p.active and p.display_name<>'スタッフテスト') and ((storage.foldername(name))[1]=(select auth.uid())::text or exists(select 1 from public.team_feedback f where name=any(f.images))));
create policy team_feedback_image_cleanup on storage.objects for delete to authenticated using(bucket_id='team-feedback' and (storage.foldername(name))[1]=(select auth.uid())::text and exists(select 1 from public.staff_profiles p where p.user_id=(select auth.uid()) and p.active and p.display_name<>'スタッフテスト') and not exists(select 1 from public.team_feedback f where name=any(f.images)));
