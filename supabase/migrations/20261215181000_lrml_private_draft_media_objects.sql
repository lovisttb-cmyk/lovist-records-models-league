-- Keep draft and archived media private even when their object paths are known.
update storage.buckets set public=false where id='lrml-media';
drop policy if exists "Public can view LRML media files" on storage.objects;
create policy "Published LRML media files are readable" on storage.objects
 for select to anon, authenticated using (
  bucket_id='lrml-media' and exists (
   select 1 from public.league_media m where m.storage_path=name and m.status='published'
  )
 );
create policy "Commissioners can read all LRML media files" on storage.objects
 for select to authenticated using (
  bucket_id='lrml-media' and exists (
   select 1 from public.profiles p where p.id=(select auth.uid()) and p.account_role='commissioner'::public.lrml_account_role
  )
 );
