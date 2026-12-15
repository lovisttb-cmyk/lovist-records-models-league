-- Keep the assignment RPC under caller privileges; RLS enforces Commissioner writes.
alter function public.lrml_assign_model_to_division(uuid, uuid, smallint, smallint) security invoker;

grant select, insert, update on public.division_memberships to authenticated;

create policy "Commissioners can insert division memberships"
on public.division_memberships
for insert
to authenticated
with check (
  exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.account_role = 'commissioner'::public.lrml_account_role
  )
);

create policy "Commissioners can update division memberships"
on public.division_memberships
for update
to authenticated
using (
  exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.account_role = 'commissioner'::public.lrml_account_role
  )
)
with check (
  exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.account_role = 'commissioner'::public.lrml_account_role
  )
);
