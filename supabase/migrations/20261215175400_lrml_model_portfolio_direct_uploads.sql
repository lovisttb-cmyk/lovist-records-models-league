-- Direct upload support for model-owned portfolio media.
alter table public.model_portfolios alter column media_url drop not null;
alter table public.model_portfolios add column if not exists storage_path text;
alter table public.model_portfolios add constraint model_portfolios_media_source_check
 check ((media_url is not null and storage_path is null and media_url ~ '^https://')
 or (media_url is null and storage_path is not null and storage_path like 'models/%'));
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('lrml-model-portfolios','lrml-model-portfolios',false,104857600,array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm'])
on conflict(id) do update set public=false,file_size_limit=104857600,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists "Model owners read portfolio objects" on storage.objects;
drop policy if exists "Model owners upload portfolio objects" on storage.objects;
drop policy if exists "Model owners update portfolio objects" on storage.objects;
drop policy if exists "Model owners delete portfolio objects" on storage.objects;
create policy "Model owners read portfolio objects" on storage.objects for select to anon,authenticated using(bucket_id='lrml-model-portfolios' and exists(select 1 from public.model_portfolios mp join public.models m on m.id=mp.model_id where mp.storage_path=name and ((mp.is_public and m.status='approved'::public.lrml_model_status and m.is_public) or m.user_id=(select auth.uid()))));
create policy "Model owners upload portfolio objects" on storage.objects for insert to authenticated with check(bucket_id='lrml-model-portfolios' and (storage.foldername(name))[1]='models' and (storage.foldername(name))[2]=(select auth.uid())::text and exists(select 1 from public.models m where m.user_id=(select auth.uid()) and m.status in ('pending'::public.lrml_model_status,'approved'::public.lrml_model_status)));
create policy "Model owners update portfolio objects" on storage.objects for update to authenticated using(bucket_id='lrml-model-portfolios' and (storage.foldername(name))[1]='models' and (storage.foldername(name))[2]=(select auth.uid())::text) with check(bucket_id='lrml-model-portfolios' and (storage.foldername(name))[1]='models' and (storage.foldername(name))[2]=(select auth.uid())::text);
create policy "Model owners delete portfolio objects" on storage.objects for delete to authenticated using(bucket_id='lrml-model-portfolios' and (storage.foldername(name))[1]='models' and (storage.foldername(name))[2]=(select auth.uid())::text);