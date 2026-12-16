create table if not exists public.league_news (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  excerpt text,
  body text not null,
  category text not null default 'league news',
  cover_storage_path text,
  status text not null default 'draft' check (status in ('draft','published','archived')),
  is_featured boolean not null default false,
  published_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint league_news_title_length check (char_length(title) between 1 and 180),
  constraint league_news_slug_format check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  constraint league_news_excerpt_length check (excerpt is null or char_length(excerpt) <= 360)
);
create index if not exists league_news_public_idx on public.league_news(status, published_at desc);
create index if not exists league_news_featured_idx on public.league_news(is_featured, published_at desc) where status = 'published';
alter table public.league_news enable row level security;
grant select on public.league_news to anon, authenticated;
grant insert, update, delete on public.league_news to authenticated;
create policy "Public can read published LRML news" on public.league_news for select to anon, authenticated
using (status = 'published' and published_at is not null and published_at <= now());
create policy "Commissioners can read all LRML news" on public.league_news for select to authenticated
using (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.account_role::text = 'commissioner'));
create policy "Commissioners can create LRML news" on public.league_news for insert to authenticated
with check (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.account_role::text = 'commissioner') and (created_by is null or created_by = (select auth.uid())));
create policy "Commissioners can update LRML news" on public.league_news for update to authenticated
using (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.account_role::text = 'commissioner'))
with check (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.account_role::text = 'commissioner') and (created_by is null or created_by = (select auth.uid())));
create policy "Commissioners can delete LRML news" on public.league_news for delete to authenticated
using (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.account_role::text = 'commissioner'));
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('lrml-news', 'lrml-news', true, 8388608, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true, file_size_limit = 8388608, allowed_mime_types = excluded.allowed_mime_types;
create policy "Public can view published LRML news covers" on storage.objects for select to anon, authenticated
using (bucket_id = 'lrml-news' and exists (
 select 1 from public.league_news n where n.cover_storage_path = storage.objects.name and n.status = 'published' and n.published_at is not null and n.published_at <= now()
));
create policy "Commissioners can view all LRML news covers" on storage.objects for select to authenticated
using (bucket_id = 'lrml-news' and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.account_role::text = 'commissioner'));
create policy "Commissioners can upload LRML news covers" on storage.objects for insert to authenticated
with check (bucket_id = 'lrml-news' and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.account_role::text = 'commissioner'));
create policy "Commissioners can update LRML news covers" on storage.objects for update to authenticated
using (bucket_id = 'lrml-news' and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.account_role::text = 'commissioner'))
with check (bucket_id = 'lrml-news' and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.account_role::text = 'commissioner'));
create policy "Commissioners can delete LRML news covers" on storage.objects for delete to authenticated
using (bucket_id = 'lrml-news' and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.account_role::text = 'commissioner'));
