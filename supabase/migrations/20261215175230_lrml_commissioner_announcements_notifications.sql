-- Secure Commissioner broadcast announcements and member notification inbox.
revoke all on public.notifications from anon, authenticated;
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
drop policy if exists "Users can read own notifications" on public.notifications;
drop policy if exists "Users can mark own notifications read" on public.notifications;
create policy "Users can read own notifications" on public.notifications
 for select to authenticated using (user_id=(select auth.uid()));
create policy "Users can mark own notifications read" on public.notifications
 for update to authenticated using (user_id=(select auth.uid()))
 with check (user_id=(select auth.uid()));
create index if not exists notifications_user_created_idx on public.notifications(user_id,created_at desc);
create or replace function public.lrml_send_announcement(p_title text,p_message text,p_audience text)
returns integer
language plpgsql
security definer
set search_path=pg_catalog
as $function$
declare
 v_count integer;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 if not exists (
  select 1 from public.profiles p
  where p.id=auth.uid() and p.account_role='commissioner'::public.lrml_account_role
 ) then raise exception 'Commissioner access required'; end if;
 if p_title is null or char_length(btrim(p_title)) not between 1 and 160 then
  raise exception 'Title must contain between 1 and 160 characters';
 end if;
 if p_message is null or char_length(btrim(p_message)) not between 1 and 3000 then
  raise exception 'Message must contain between 1 and 3000 characters';
 end if;
 if p_audience not in ('all','model','judge','league_staff') then
  raise exception 'Unsupported announcement audience';
 end if;
 insert into public.notifications(user_id,title,message)
 select p.id,btrim(p_title),btrim(p_message)
 from public.profiles p
 where (
  (p_audience='all' and p.account_role::text in ('model','judge','league_staff','commissioner'))
  or p.account_role::text=p_audience
 );
 get diagnostics v_count=row_count;
 return v_count;
end;
$function$;
revoke all on function public.lrml_send_announcement(text,text,text) from public,anon;
grant execute on function public.lrml_send_announcement(text,text,text) to authenticated;
