-- Commissioner-controlled award administration. Voting rules are deliberately not enabled here.
create policy "Commissioners can read all awards"
on public.awards for select to authenticated
using (exists (
  select 1 from public.profiles p
  where p.id=(select auth.uid()) and p.account_role='commissioner'::public.lrml_account_role
));

create policy "Commissioners can create awards"
on public.awards for insert to authenticated
with check (exists (
  select 1 from public.profiles p
  where p.id=(select auth.uid()) and p.account_role='commissioner'::public.lrml_account_role
));

create policy "Commissioners can update awards"
on public.awards for update to authenticated
using (exists (
  select 1 from public.profiles p
  where p.id=(select auth.uid()) and p.account_role='commissioner'::public.lrml_account_role
))
with check (exists (
  select 1 from public.profiles p
  where p.id=(select auth.uid()) and p.account_role='commissioner'::public.lrml_account_role
));

create policy "Commissioners can delete draft awards"
on public.awards for delete to authenticated
using (
  status='draft'::public.lrml_award_status
  and exists (
    select 1 from public.profiles p
    where p.id=(select auth.uid()) and p.account_role='commissioner'::public.lrml_account_role
  )
);

grant select,insert,update,delete on public.awards to authenticated;
