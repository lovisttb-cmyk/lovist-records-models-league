-- Official LRML media gallery with public delivery and Commissioner-only publishing.
create table public.league_media (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 160),
  description text check (description is null or char_length(description) <= 2000),
  category text not null default 'gallery' check (category in ('gallery','competition','announcement','campaign')),
  media_type text not null check (media_type in ('image','video')),
  storage_path text not null unique,
  status text not null default 'draft' check (status in ('draft','published','archived')),
  display_order integer not null default 0,
  published_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.league_media enable row level security;
revoke all on public.league_media from anon, authenticated;
grant select on public.league_media to anon, authenticated;
grant insert, update, delete on public.league_media to authenticated;
create policy "Public can read published LRML media" on public.league_media
 for select to anon, authenticated using (status='published');
create policy "Commissioners can read all LRML media" on public.league_media
 for select to authenticated using (exists (select 1 from public.profiles p where p.id=(select auth.uid()) and p.account_role='commissioner'::public.lrml_account_role));
create policy "Commissioners can add LRML media" on public.league_media
 for insert to authenticated with check (created_by=(select auth.uid()) and exists (select 1 from public.profiles p where p.id=(select auth.uid()) and p.account_role='commissioner'::public.lrml_account_role));
create policy "Commissioners can update LRML media" on public.league_media
 for update to authenticated using (exists (select 1 from public.profiles p where p.id=(select auth.uid()) and p.account_role='commissioner'::public.lrml_account_role))
 with check (exists (select 1 from public.profiles p where p.id=(select auth.uid()) and p.account_role='commissioner'::public.lrml_account_role));
create policy "Commissioners can delete LRML media" on public.league_media
 for delete to authenticated using (exists (select 1 from public.profiles p where p.id=(select auth.uid()) and p.account_role='commissioner'::public.lrml_account_role));
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('lrml-media','lrml-media',true,104857600,array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm'])
on conflict (id) do nothing;
create policy "Public can view LRML media files" on storage.objects
 for select to anon, authenticated using (bucket_id='lrml-media');
create policy "Commissioners can upload LRML media files" on storage.objects
 for insert to authenticated with check (
  bucket_id='lrml-media'
  and exists (select 1 from public.profiles p where p.id=(select auth.uid()) and p.account_role='commissioner'::public.lrml_account_role)
 );
create policy "Commissioners can update LRML media files" on storage.objects
 for update to authenticated using (
  bucket_id='lrml-media'
  and exists (select 1 from public.profiles p where p.id=(select auth.uid()) and p.account_role='commissioner'::public.lrml_account_role)
 ) with check (
  bucket_id='lrml-media'
  and exists (select 1 from public.profiles p where p.id=(select auth.uid()) and p.account_role='commissioner'::public.lrml_account_role)
 );
create policy "Commissioners can delete LRML media files" on storage.objects
 for delete to authenticated using (
  bucket_id='lrml-media'
  and exists (select 1 from public.profiles p where p.id=(select auth.uid()) and p.account_role='commissioner'::public.lrml_account_role)
 );
