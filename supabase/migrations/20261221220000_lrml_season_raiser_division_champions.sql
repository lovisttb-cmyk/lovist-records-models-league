-- Season Raiser Shield: derive the six divisional champions from completed,
-- automatically maintained league standings. A points tie is deliberately left
-- unresolved until LRML adopts an explicit league tie-break regulation.
alter table public.cup_outcome_qualification_entries
  alter column source_competition_id drop not null,
  alter column source_outcome_id drop not null,
  add column if not exists source_division_id smallint references public.divisions(id) on delete restrict;

alter table public.cup_outcome_qualification_entries
  drop constraint if exists cup_outcome_qualification_entries_route_check;

alter table public.cup_outcome_qualification_entries
  add constraint cup_outcome_qualification_entries_route_check
  check (
    (target_cup_type_slug = 'models-duel-cup' and qualification_route = 'cup_runner_up'
      and source_competition_id is not null and source_outcome_id is not null and source_division_id is null)
    or
    (target_cup_type_slug in ('models-champions-cup','models-super-cup','models-international-proshield')
      and qualification_route = 'cup_winner'
      and source_competition_id is not null and source_outcome_id is not null and source_division_id is null)
    or
    (target_cup_type_slug = 'models-season-raiser-shield' and qualification_route = 'cup_winner'
      and (
        (source_competition_id is not null and source_outcome_id is not null and source_division_id is null)
        or
        (source_competition_id is null and source_outcome_id is null and source_division_id is not null)
      ))
  );

create unique index if not exists cup_outcome_qualification_division_source_uidx
  on public.cup_outcome_qualification_entries(run_id, target_cup_type_slug, source_division_id)
  where source_division_id is not null;

create or replace function public.lrml_generate_season_raiser_division_champions(p_run_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog
as $function$
declare
  v_actor uuid := auth.uid();
  v_run public.cup_qualification_runs%rowtype;
  v_division record;
  v_rows integer;
  v_fully_played integer;
  v_top_points numeric;
  v_top_count integer;
  v_champion uuid;
  v_model_ok boolean;
  v_inserted integer := 0;
  v_ready integer := 0;
  v_unresolved text[] := array[]::text[];
  v_details jsonb := '[]'::jsonb;
begin
  if v_actor is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.profiles p
    where p.id = v_actor and p.account_role = 'commissioner'::public.lrml_account_role
  ) then
    raise exception 'Commissioner access required' using errcode = '42501';
  end if;

  select * into v_run
  from public.cup_qualification_runs
  where id = p_run_id
  for update;
  if not found then raise exception 'Qualification snapshot not found'; end if;
  if v_run.status <> 'approved' then
    raise exception 'Approve the league qualification snapshot before generating division champions';
  end if;

  delete from public.cup_outcome_qualification_entries
  where run_id = p_run_id
    and target_cup_type_slug = 'models-season-raiser-shield'
    and source_division_id is not null;

  for v_division in
    select d.id, d.name, d.sort_order
    from public.divisions d
    order by d.sort_order
  loop
    select count(*),
           count(*) filter (where ls.played = 18),
           max(ls.points)
      into v_rows, v_fully_played, v_top_points
    from public.division_memberships dm
    left join public.league_standings ls
      on ls.season_id = dm.season_id
     and ls.division_id = dm.division_id
     and ls.model_id = dm.model_id
    where dm.season_id = v_run.season_id
      and dm.division_id = v_division.id;

    if v_rows <> 10 or v_fully_played <> 10 or v_top_points is null then
      v_unresolved := array_append(v_unresolved, v_division.name || ' (all 10 models must complete 18 matches)');
      v_details := v_details || jsonb_build_array(jsonb_build_object(
        'division_id', v_division.id, 'division_name', v_division.name,
        'status', 'incomplete', 'assigned_models', v_rows, 'models_with_18_matches', v_fully_played
      ));
      continue;
    end if;

    select count(*) into v_top_count
    from public.division_memberships dm
    join public.league_standings ls
      on ls.season_id = dm.season_id
     and ls.division_id = dm.division_id
     and ls.model_id = dm.model_id
    where dm.season_id = v_run.season_id
      and dm.division_id = v_division.id
      and ls.played = 18
      and ls.points = v_top_points;

    if v_top_count <> 1 then
      v_unresolved := array_append(v_unresolved, v_division.name || ' (tie for highest points; tie-break regulation required)');
      v_details := v_details || jsonb_build_array(jsonb_build_object(
        'division_id', v_division.id, 'division_name', v_division.name,
        'status', 'points_tied', 'top_points', v_top_points, 'tied_models', v_top_count
      ));
      continue;
    end if;

    select dm.model_id into v_champion
    from public.division_memberships dm
    join public.league_standings ls
      on ls.season_id = dm.season_id
     and ls.division_id = dm.division_id
     and ls.model_id = dm.model_id
    where dm.season_id = v_run.season_id
      and dm.division_id = v_division.id
      and ls.played = 18
      and ls.points = v_top_points;

    select exists (
      select 1 from public.models m
      where m.id = v_champion
        and m.status = 'approved'::public.lrml_model_status
        and m.adult_eligibility_confirmed is true
        and m.eligibility_verified_at is not null
    ) into v_model_ok;

    if not v_model_ok then
      v_unresolved := array_append(v_unresolved, v_division.name || ' (points leader is not currently approved and eligibility-verified)');
      v_details := v_details || jsonb_build_array(jsonb_build_object(
        'division_id', v_division.id, 'division_name', v_division.name,
        'status', 'model_ineligible'
      ));
      continue;
    end if;

    insert into public.cup_outcome_qualification_entries
      (run_id, season_id, target_cup_type_slug, qualification_route,
       source_competition_id, source_outcome_id, source_division_id, model_id)
    values
      (v_run.id, v_run.season_id, 'models-season-raiser-shield', 'cup_winner',
       null, null, v_division.id, v_champion);

    v_inserted := v_inserted + 1;
    v_ready := v_ready + 1;
    v_details := v_details || jsonb_build_array(jsonb_build_object(
      'division_id', v_division.id, 'division_name', v_division.name,
      'status', 'qualified', 'model_id', v_champion, 'points', v_top_points
    ));
  end loop;

  return jsonb_build_object(
    'run_id', p_run_id,
    'season_id', v_run.season_id,
    'division_champions_qualified', v_inserted,
    'divisions_ready', v_ready,
    'divisions_unresolved', coalesce(to_jsonb(v_unresolved), '[]'::jsonb),
    'division_details', v_details
  );
end;
$function$;

revoke all on function public.lrml_generate_season_raiser_division_champions(uuid) from public, anon;
grant execute on function public.lrml_generate_season_raiser_division_champions(uuid) to authenticated;

create or replace function public.lrml_refresh_all_cup_qualification_pathways(p_run_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog
as $function$
declare
  v_cup_report jsonb;
  v_division_report jsonb;
begin
  v_cup_report := public.lrml_generate_cup_outcome_qualifications(p_run_id);
  v_division_report := public.lrml_generate_season_raiser_division_champions(p_run_id);
  return jsonb_build_object(
    'cup_outcomes', v_cup_report,
    'season_raiser_divisions', v_division_report,
    'champions_cup_source_outcomes', v_cup_report->'champions_cup_source_outcomes',
    'champions_cup_distinct_winners', v_cup_report->'champions_cup_distinct_winners',
    'champions_cup_duplicate_winner_routes', v_cup_report->'champions_cup_duplicate_winner_routes',
    'champions_cup_missing_sources', v_cup_report->'champions_cup_missing_sources',
    'duel_cup_source_outcomes', v_cup_report->'duel_cup_source_outcomes',
    'duel_cup_distinct_runners_up', v_cup_report->'duel_cup_distinct_runners_up',
    'duel_cup_duplicate_runner_up_routes', v_cup_report->'duel_cup_duplicate_runner_up_routes',
    'duel_cup_missing_sources', v_cup_report->'duel_cup_missing_sources'
  );
end;
$function$;

revoke all on function public.lrml_refresh_all_cup_qualification_pathways(uuid) from public, anon;
grant execute on function public.lrml_refresh_all_cup_qualification_pathways(uuid) to authenticated;
