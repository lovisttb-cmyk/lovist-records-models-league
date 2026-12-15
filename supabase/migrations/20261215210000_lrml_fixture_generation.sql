-- Generate a complete double round-robin schedule for all six LRML divisions.
create policy "Commissioners can read all fixtures"
on public.fixtures for select to authenticated
using (exists (
  select 1 from public.profiles p
  where p.id = (select auth.uid())
    and p.account_role = 'commissioner'::public.lrml_account_role
));

create policy "Commissioners can create fixtures"
on public.fixtures for insert to authenticated
with check (exists (
  select 1 from public.profiles p
  where p.id = (select auth.uid())
    and p.account_role = 'commissioner'::public.lrml_account_role
));

create policy "Commissioners can read all fixture participants"
on public.fixture_participants for select to authenticated
using (exists (
  select 1 from public.profiles p
  where p.id = (select auth.uid())
    and p.account_role = 'commissioner'::public.lrml_account_role
));

create policy "Commissioners can create fixture participants"
on public.fixture_participants for insert to authenticated
with check (exists (
  select 1 from public.profiles p
  where p.id = (select auth.uid())
    and p.account_role = 'commissioner'::public.lrml_account_role
));

grant select, insert on public.fixtures to authenticated;
grant select, insert on public.fixture_participants to authenticated;

create or replace function public.lrml_generate_season_fixtures(p_season_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = pg_catalog
as $$
declare
  v_status public.lrml_season_status;
  v_division record;
  v_models uuid[];
  v_rotating uuid[];
  v_tmp uuid;
  v_a uuid;
  v_b uuid;
  v_fixture_id uuid;
  v_round integer;
  v_pair integer;
  v_leg integer;
  v_count integer;
  v_division_count integer := 0;
  v_fixture_count integer := 0;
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

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_season_id::text, 0));

  select s.status into v_status
  from public.seasons s
  where s.id = p_season_id
  for update;

  if not found then
    raise exception 'Season not found';
  end if;

  if v_status not in ('draft'::public.lrml_season_status, 'registration'::public.lrml_season_status) then
    raise exception 'Fixtures can only be generated before the season becomes active';
  end if;

  if exists (select 1 from public.fixtures f where f.season_id = p_season_id) then
    raise exception 'Fixtures already exist for this season; duplicate generation is blocked';
  end if;

  select count(*) into v_count from public.divisions;
  if v_count <> 6 then
    raise exception 'The LRML schedule requires exactly six divisions';
  end if;

  select count(*) into v_count
  from public.division_memberships dm
  where dm.season_id = p_season_id;
  if v_count <> 60 then
    raise exception 'Exactly 60 model assignments are required: 10 in each of six divisions';
  end if;

  if exists (
    select 1
    from public.division_memberships dm
    join public.models m on m.id = dm.model_id
    where dm.season_id = p_season_id
      and (m.status <> 'approved'::public.lrml_model_status or m.eligibility_verified_at is null)
  ) then
    raise exception 'All 60 assigned models must be approved and have independently verified adult eligibility';
  end if;

  for v_division in
    select d.id, d.name
    from public.divisions d
    order by d.sort_order
  loop
    select array_agg(dm.model_id order by dm.placement_rank)
    into v_models
    from public.division_memberships dm
    where dm.season_id = p_season_id
      and dm.division_id = v_division.id;

    if coalesce(array_length(v_models, 1), 0) <> 10 then
      raise exception 'Division % must contain exactly 10 assigned models', v_division.name;
    end if;

    if exists (
      select 1
      from public.division_memberships dm
      where dm.season_id = p_season_id
        and dm.division_id = v_division.id
        and dm.placement_rank is null
    ) then
      raise exception 'Every model in division % must have a placement rank', v_division.name;
    end if;

    v_division_count := v_division_count + 1;

    for v_leg in 0..1 loop
      v_rotating := v_models;

      for v_round in 1..9 loop
        for v_pair in 1..5 loop
          v_a := v_rotating[v_pair];
          v_b := v_rotating[11 - v_pair];

          insert into public.fixtures (season_id, division_id, round_number, status)
          values (p_season_id, v_division.id, v_round + (v_leg * 9), 'scheduled'::public.lrml_fixture_status)
          returning id into v_fixture_id;

          if v_leg = 0 then
            insert into public.fixture_participants (fixture_id, model_id, participant_slot)
            values (v_fixture_id, v_a, 1), (v_fixture_id, v_b, 2);
          else
            insert into public.fixture_participants (fixture_id, model_id, participant_slot)
            values (v_fixture_id, v_b, 1), (v_fixture_id, v_a, 2);
          end if;

          v_fixture_count := v_fixture_count + 1;
        end loop;

        -- Circle-method rotation: keep the first model fixed and rotate the other nine.
        v_tmp := v_rotating[10];
        for v_pair in reverse 10..3 loop
          v_rotating[v_pair] := v_rotating[v_pair - 1];
        end loop;
        v_rotating[2] := v_tmp;
      end loop;
    end loop;
  end loop;

  if v_division_count <> 6 or v_fixture_count <> 540 then
    raise exception 'Schedule generation did not produce the expected 540 fixtures';
  end if;

  return jsonb_build_object(
    'season_id', p_season_id,
    'divisions', v_division_count,
    'rounds_per_division', 18,
    'fixtures_per_division', 90,
    'fixtures_created', v_fixture_count,
    'participants_created', v_fixture_count * 2
  );
end;
$$;

revoke all on function public.lrml_generate_season_fixtures(uuid) from public;
revoke all on function public.lrml_generate_season_fixtures(uuid) from anon;
grant execute on function public.lrml_generate_season_fixtures(uuid) to authenticated;
