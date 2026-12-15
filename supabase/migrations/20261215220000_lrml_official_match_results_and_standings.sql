-- Official LRML fixture scores, 3-1-0 league points, and automatic standings.
alter table public.results
  add column if not exists score numeric;

alter table public.results
  add constraint results_score_nonnegative_check
  check (score is null or score >= 0);

create policy "Commissioners can read all results"
on public.results for select to authenticated
using (
  exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.account_role = 'commissioner'::public.lrml_account_role
  )
);

create policy "Commissioners can insert official results"
on public.results for insert to authenticated
with check (
  exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.account_role = 'commissioner'::public.lrml_account_role
  )
);

create policy "Commissioners can update official results"
on public.results for update to authenticated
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

create policy "Commissioners can read all standings"
on public.league_standings for select to authenticated
using (
  exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.account_role = 'commissioner'::public.lrml_account_role
  )
);

create policy "Commissioners can insert standings"
on public.league_standings for insert to authenticated
with check (
  exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.account_role = 'commissioner'::public.lrml_account_role
  )
);

create policy "Commissioners can update standings"
on public.league_standings for update to authenticated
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

grant select, insert, update on public.results to authenticated;
grant select, insert, update on public.league_standings to authenticated;

create or replace function public.lrml_record_fixture_result(
  p_fixture_id uuid,
  p_score_slot_1 numeric,
  p_score_slot_2 numeric
)
returns jsonb
language plpgsql
security invoker
set search_path = pg_catalog
as $$
declare
  v_season_id uuid;
  v_division_id smallint;
  v_season_status public.lrml_season_status;
  v_fixture_status public.lrml_fixture_status;
  v_model_1 uuid;
  v_model_2 uuid;
  v_points_1 numeric;
  v_points_2 numeric;
  v_placement_1 smallint;
  v_placement_2 smallint;
  v_participant_count integer;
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

  if p_score_slot_1 is null or p_score_slot_2 is null
     or p_score_slot_1 < 0 or p_score_slot_2 < 0 then
    raise exception 'Both official scores must be zero or greater';
  end if;

  select f.season_id into v_season_id
  from public.fixtures f
  where f.id = p_fixture_id;

  if not found then
    raise exception 'Fixture not found';
  end if;

  -- Serialize result publication within a season so standings cannot be recalculated concurrently.
  select s.status into v_season_status
  from public.seasons s
  where s.id = v_season_id
  for update;

  if not found then
    raise exception 'Season not found';
  end if;

  if v_season_status <> 'active'::public.lrml_season_status then
    raise exception 'Official results can only be recorded for an active season';
  end if;

  select f.division_id, f.status
  into v_division_id, v_fixture_status
  from public.fixtures f
  where f.id = p_fixture_id and f.season_id = v_season_id
  for update;

  if not found then
    raise exception 'Fixture not found';
  end if;

  if v_fixture_status in (
    'postponed'::public.lrml_fixture_status,
    'cancelled'::public.lrml_fixture_status
  ) then
    raise exception 'A postponed or cancelled fixture cannot receive an official result';
  end if;

  select count(*) into v_participant_count
  from public.fixture_participants fp
  where fp.fixture_id = p_fixture_id;

  if v_participant_count <> 2 then
    raise exception 'The fixture must have exactly two registered participants';
  end if;

  select fp.model_id into v_model_1
  from public.fixture_participants fp
  where fp.fixture_id = p_fixture_id and fp.participant_slot = 1;

  select fp.model_id into v_model_2
  from public.fixture_participants fp
  where fp.fixture_id = p_fixture_id and fp.participant_slot = 2;

  if v_model_1 is null or v_model_2 is null or v_model_1 = v_model_2 then
    raise exception 'The fixture must contain two different models in participant slots 1 and 2';
  end if;

  if p_score_slot_1 > p_score_slot_2 then
    v_points_1 := 3;
    v_points_2 := 0;
    v_placement_1 := 1;
    v_placement_2 := 2;
  elsif p_score_slot_1 < p_score_slot_2 then
    v_points_1 := 0;
    v_points_2 := 3;
    v_placement_1 := 2;
    v_placement_2 := 1;
  else
    v_points_1 := 1;
    v_points_2 := 1;
    v_placement_1 := null;
    v_placement_2 := null;
  end if;

  insert into public.results
    (fixture_id, model_id, score, points, placement, is_final, published_at)
  values
    (p_fixture_id, v_model_1, p_score_slot_1, v_points_1, v_placement_1, true, pg_catalog.now()),
    (p_fixture_id, v_model_2, p_score_slot_2, v_points_2, v_placement_2, true, pg_catalog.now())
  on conflict (fixture_id, model_id) do update
    set score = excluded.score,
        points = excluded.points,
        placement = excluded.placement,
        is_final = true,
        published_at = excluded.published_at;

  update public.fixtures
  set status = 'completed'::public.lrml_fixture_status
  where id = p_fixture_id;

  with match_rows as (
    select
      r.fixture_id,
      f.season_id,
      f.division_id,
      r.model_id,
      r.points,
      r.score as score_for,
      opponent.score as score_against
    from public.results r
    join public.fixtures f on f.id = r.fixture_id
    join public.results opponent
      on opponent.fixture_id = r.fixture_id
     and opponent.model_id <> r.model_id
    where f.season_id = v_season_id
      and r.is_final = true
      and r.published_at is not null
      and opponent.is_final = true
      and opponent.published_at is not null
      and r.score is not null
      and opponent.score is not null
  ),
  stats as (
    select
      mr.season_id,
      mr.division_id,
      mr.model_id,
      count(*)::integer as played,
      count(*) filter (where mr.points = 3)::integer as wins,
      count(*) filter (where mr.points = 1)::integer as draws,
      count(*) filter (where mr.points = 0)::integer as losses,
      coalesce(sum(mr.points), 0)::integer as points,
      coalesce(sum(mr.score_for), 0) as score_for,
      coalesce(sum(mr.score_against), 0) as score_against
    from match_rows mr
    group by mr.season_id, mr.division_id, mr.model_id
  )
  insert into public.league_standings
    (season_id, division_id, model_id, played, wins, draws, losses, points, score_for, score_against, updated_at)
  select
    dm.season_id,
    dm.division_id,
    dm.model_id,
    coalesce(st.played, 0),
    coalesce(st.wins, 0),
    coalesce(st.draws, 0),
    coalesce(st.losses, 0),
    coalesce(st.points, 0),
    coalesce(st.score_for, 0),
    coalesce(st.score_against, 0),
    pg_catalog.now()
  from public.division_memberships dm
  left join stats st
    on st.season_id = dm.season_id
   and st.division_id = dm.division_id
   and st.model_id = dm.model_id
  where dm.season_id = v_season_id
  on conflict (season_id, division_id, model_id) do update
    set played = excluded.played,
        wins = excluded.wins,
        draws = excluded.draws,
        losses = excluded.losses,
        points = excluded.points,
        score_for = excluded.score_for,
        score_against = excluded.score_against,
        updated_at = excluded.updated_at;

  return pg_catalog.jsonb_build_object(
    'fixture_id', p_fixture_id,
    'season_id', v_season_id,
    'division_id', v_division_id,
    'model_1_id', v_model_1,
    'model_2_id', v_model_2,
    'score_1', p_score_slot_1,
    'score_2', p_score_slot_2,
    'points_1', v_points_1,
    'points_2', v_points_2,
    'published', true
  );
end;
$$;

revoke all on function public.lrml_record_fixture_result(uuid, numeric, numeric) from public;
revoke all on function public.lrml_record_fixture_result(uuid, numeric, numeric) from anon;
grant execute on function public.lrml_record_fixture_result(uuid, numeric, numeric) to authenticated;
