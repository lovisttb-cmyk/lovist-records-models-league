-- Secure Commissioner-only fixture date, venue and status scheduling.
create policy "Commissioners can update fixtures"
on public.fixtures for update to authenticated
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

grant update (scheduled_at, venue, status) on public.fixtures to authenticated;

create or replace function public.lrml_schedule_fixture(
  p_fixture_id uuid,
  p_scheduled_at timestamptz,
  p_venue text,
  p_status public.lrml_fixture_status default 'scheduled'
)
returns jsonb
language plpgsql
security invoker
set search_path = pg_catalog
as $$
declare
  v_fixture public.fixtures%rowtype;
  v_season public.seasons%rowtype;
  v_venue text;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if not exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.account_role = 'commissioner'::public.lrml_account_role
  ) then raise exception 'Commissioner access required'; end if;

  if p_status not in ('scheduled'::public.lrml_fixture_status, 'postponed'::public.lrml_fixture_status, 'cancelled'::public.lrml_fixture_status) then
    raise exception 'Only scheduled, postponed or cancelled status can be set in the scheduling module';
  end if;

  v_venue := nullif(pg_catalog.btrim(p_venue), '');
  if v_venue is not null and pg_catalog.char_length(v_venue) > 200 then raise exception 'Venue name cannot exceed 200 characters'; end if;
  if p_status = 'scheduled'::public.lrml_fixture_status and p_scheduled_at is null then raise exception 'A scheduled fixture must have a date and kick-off time'; end if;

  select f.* into v_fixture from public.fixtures f where f.id = p_fixture_id for update;
  if not found then raise exception 'Fixture not found'; end if;
  if v_fixture.status in ('in_progress'::public.lrml_fixture_status, 'completed'::public.lrml_fixture_status) then
    raise exception 'A fixture that has started or finished cannot be rescheduled here';
  end if;

  select s.* into v_season from public.seasons s where s.id = v_fixture.season_id;
  if v_season.status in ('completed'::public.lrml_season_status, 'archived'::public.lrml_season_status) then
    raise exception 'Fixtures in completed or archived seasons cannot be changed';
  end if;

  if p_scheduled_at is not null then
    if v_season.starts_at is not null and p_scheduled_at < v_season.starts_at then raise exception 'Fixture cannot be scheduled before the season start'; end if;
    if v_season.ends_at is not null and p_scheduled_at > v_season.ends_at then raise exception 'Fixture cannot be scheduled after the season end'; end if;

    if exists (
      select 1 from public.fixture_participants target_participant
      join public.fixture_participants other_participant on other_participant.model_id = target_participant.model_id
      join public.fixtures other_fixture on other_fixture.id = other_participant.fixture_id
      where target_participant.fixture_id = p_fixture_id
        and other_fixture.id <> p_fixture_id
        and other_fixture.scheduled_at = p_scheduled_at
        and other_fixture.status in ('scheduled'::public.lrml_fixture_status, 'in_progress'::public.lrml_fixture_status)
    ) then raise exception 'One or more models already have another fixture at this date and time'; end if;

    if v_venue is not null and exists (
      select 1 from public.fixtures other_fixture
      where other_fixture.id <> p_fixture_id
        and other_fixture.scheduled_at = p_scheduled_at
        and pg_catalog.lower(pg_catalog.btrim(other_fixture.venue)) = pg_catalog.lower(v_venue)
        and other_fixture.status in ('scheduled'::public.lrml_fixture_status, 'in_progress'::public.lrml_fixture_status)
    ) then raise exception 'This venue already has another fixture at the selected date and time'; end if;
  end if;

  update public.fixtures set scheduled_at = p_scheduled_at, venue = v_venue, status = p_status where id = p_fixture_id;
  return jsonb_build_object('fixture_id', p_fixture_id, 'scheduled_at', p_scheduled_at, 'venue', v_venue, 'status', p_status);
end;
$$;

revoke all on function public.lrml_schedule_fixture(uuid, timestamptz, text, public.lrml_fixture_status) from public;
revoke all on function public.lrml_schedule_fixture(uuid, timestamptz, text, public.lrml_fixture_status) from anon;
grant execute on function public.lrml_schedule_fixture(uuid, timestamptz, text, public.lrml_fixture_status) to authenticated;
