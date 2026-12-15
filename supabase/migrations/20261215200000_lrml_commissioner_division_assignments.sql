-- Commissioner-controlled model placement in the six LRML divisions.
create policy "Commissioners can read approved model records"
on public.models
for select
to authenticated
using (
  exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.account_role = 'commissioner'::public.lrml_account_role
  )
  and status = 'approved'::public.lrml_model_status
  and eligibility_verified_at is not null
);

create policy "Commissioners can read all division memberships"
on public.division_memberships
for select
to authenticated
using (
  exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.account_role = 'commissioner'::public.lrml_account_role
  )
);

create or replace function public.lrml_assign_model_to_division(
  p_season_id uuid,
  p_model_id uuid,
  p_division_id smallint,
  p_placement_rank smallint
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  v_membership_id uuid;
  v_season_status public.lrml_season_status;
  v_current_division smallint;
  v_count integer;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if not exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and p.account_role = 'commissioner'::public.lrml_account_role
  ) then
    raise exception 'Commissioner access required';
  end if;

  if p_placement_rank is null or p_placement_rank < 1 or p_placement_rank > 10 then
    raise exception 'Placement rank must be between 1 and 10';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_season_id::text, 0));

  select s.status into v_season_status
  from public.seasons s
  where s.id = p_season_id
  for update;

  if not found then
    raise exception 'Season not found';
  end if;

  if v_season_status not in ('draft'::public.lrml_season_status, 'registration'::public.lrml_season_status) then
    raise exception 'Division assignments are locked once a season becomes active';
  end if;

  if not exists (
    select 1 from public.divisions d where d.id = p_division_id
  ) then
    raise exception 'Invalid LRML division';
  end if;

  if not exists (
    select 1 from public.models m
    where m.id = p_model_id
      and m.status = 'approved'::public.lrml_model_status
      and m.eligibility_verified_at is not null
  ) then
    raise exception 'Only approved models with verified adult eligibility can be assigned';
  end if;

  select dm.id, dm.division_id
  into v_membership_id, v_current_division
  from public.division_memberships dm
  where dm.season_id = p_season_id
    and dm.model_id = p_model_id
  for update;

  select count(*) into v_count
  from public.division_memberships dm
  where dm.season_id = p_season_id
    and dm.division_id = p_division_id
    and dm.model_id <> p_model_id;

  if v_count >= 10 then
    raise exception 'This division already has its 10 model places filled';
  end if;

  if exists (
    select 1 from public.division_memberships dm
    where dm.season_id = p_season_id
      and dm.division_id = p_division_id
      and dm.placement_rank = p_placement_rank
      and dm.model_id <> p_model_id
  ) then
    raise exception 'That placement rank is already occupied in this division';
  end if;

  if v_membership_id is null then
    insert into public.division_memberships (season_id, division_id, model_id, placement_rank)
    values (p_season_id, p_division_id, p_model_id, p_placement_rank)
    returning id into v_membership_id;
  else
    update public.division_memberships
    set division_id = p_division_id,
        placement_rank = p_placement_rank
    where id = v_membership_id;
  end if;

  return v_membership_id;
end;
$$;

revoke all on function public.lrml_assign_model_to_division(uuid, uuid, smallint, smallint) from public;
revoke all on function public.lrml_assign_model_to_division(uuid, uuid, smallint, smallint) from anon;
grant execute on function public.lrml_assign_model_to_division(uuid, uuid, smallint, smallint) to authenticated;
