-- Extend official cup-winner pathways to Super Cup, International Proshield and
-- the cup-winner portion of Season Raiser Shield. Divisional league champions
-- remain a separate, explicitly reported source until their tie-break rules are formalised.
alter table public.cup_outcome_qualification_entries
  drop constraint if exists cup_outcome_qualification_entries_check;

alter table public.cup_outcome_qualification_entries
  add constraint cup_outcome_qualification_entries_route_check
  check (
    (target_cup_type_slug in ('models-champions-cup','models-super-cup','models-international-proshield','models-season-raiser-shield')
      and qualification_route = 'cup_winner')
    or (target_cup_type_slug = 'models-duel-cup' and qualification_route = 'cup_runner_up')
  );

create or replace function public.lrml_generate_cup_outcome_qualifications(p_run_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog
as $function$
declare
  v_actor uuid := auth.uid();
  v_run public.cup_qualification_runs%rowtype;
  v_targets text[] := array[
    'models-champions-cup','models-duel-cup','models-super-cup',
    'models-international-proshield','models-season-raiser-shield'
  ];
  v_target text;
  v_sources integer;
  v_distinct integer;
  v_duplicates integer;
  v_missing text[];
  v_reports jsonb := '{}'::jsonb;
begin
  if v_actor is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles p where p.id = v_actor and p.account_role = 'commissioner') then
    raise exception 'Commissioner access required' using errcode = '42501';
  end if;

  select * into v_run from public.cup_qualification_runs where id = p_run_id for update;
  if not found then raise exception 'Qualification snapshot not found'; end if;
  if v_run.status <> 'approved' then
    raise exception 'Approve the league qualification snapshot before generating cup-outcome pathways';
  end if;

  delete from public.cup_outcome_qualification_entries where run_id = p_run_id;

  -- Champions Cup: winners of all other cup competitions.
  insert into public.cup_outcome_qualification_entries
    (run_id, season_id, target_cup_type_slug, qualification_route, source_competition_id, source_outcome_id, model_id)
  select v_run.id, v_run.season_id, 'models-champions-cup', 'cup_winner', c.id, o.id, o.winner_model_id
  from public.cup_competitions c
  join public.cup_official_outcomes o on o.competition_id = c.id
  join public.models m on m.id = o.winner_model_id
  where c.season_id = v_run.season_id and c.cup_type_slug <> 'models-champions-cup'
    and c.status = 'completed' and m.status = 'approved'::public.lrml_model_status
    and m.adult_eligibility_confirmed is true and m.eligibility_verified_at is not null;

  -- Duel Cup: runners-up of all other cup competitions.
  insert into public.cup_outcome_qualification_entries
    (run_id, season_id, target_cup_type_slug, qualification_route, source_competition_id, source_outcome_id, model_id)
  select v_run.id, v_run.season_id, 'models-duel-cup', 'cup_runner_up', c.id, o.id, o.runner_up_model_id
  from public.cup_competitions c
  join public.cup_official_outcomes o on o.competition_id = c.id
  join public.models m on m.id = o.runner_up_model_id
  where c.season_id = v_run.season_id and c.cup_type_slug <> 'models-duel-cup'
    and c.status = 'completed' and m.status = 'approved'::public.lrml_model_status
    and m.adult_eligibility_confirmed is true and m.eligibility_verified_at is not null;

  -- Super Cup: winners of Champions, Duel, Challenge and League Cups.
  insert into public.cup_outcome_qualification_entries
    (run_id, season_id, target_cup_type_slug, qualification_route, source_competition_id, source_outcome_id, model_id)
  select v_run.id, v_run.season_id, 'models-super-cup', 'cup_winner', c.id, o.id, o.winner_model_id
  from public.cup_competitions c
  join public.cup_official_outcomes o on o.competition_id = c.id
  join public.models m on m.id = o.winner_model_id
  where c.season_id = v_run.season_id
    and c.cup_type_slug in ('models-champions-cup','models-duel-cup','models-challenge-cup','models-league-cup')
    and c.status = 'completed' and m.status = 'approved'::public.lrml_model_status
    and m.adult_eligibility_confirmed is true and m.eligibility_verified_at is not null;

  -- International Proshield: winners of Nations, Intercontinental and World Cups.
  insert into public.cup_outcome_qualification_entries
    (run_id, season_id, target_cup_type_slug, qualification_route, source_competition_id, source_outcome_id, model_id)
  select v_run.id, v_run.season_id, 'models-international-proshield', 'cup_winner', c.id, o.id, o.winner_model_id
  from public.cup_competitions c
  join public.cup_official_outcomes o on o.competition_id = c.id
  join public.models m on m.id = o.winner_model_id
  where c.season_id = v_run.season_id
    and c.cup_type_slug in ('models-nations-cup','models-intercontinental-cup','models-world-cup')
    and c.status = 'completed' and m.status = 'approved'::public.lrml_model_status
    and m.adult_eligibility_confirmed is true and m.eligibility_verified_at is not null;

  -- Season Raiser Shield: cup winners of Challenge and League Cups.
  -- Six divisional league champions are not inferred here.
  insert into public.cup_outcome_qualification_entries
    (run_id, season_id, target_cup_type_slug, qualification_route, source_competition_id, source_outcome_id, model_id)
  select v_run.id, v_run.season_id, 'models-season-raiser-shield', 'cup_winner', c.id, o.id, o.winner_model_id
  from public.cup_competitions c
  join public.cup_official_outcomes o on o.competition_id = c.id
  join public.models m on m.id = o.winner_model_id
  where c.season_id = v_run.season_id
    and c.cup_type_slug in ('models-challenge-cup','models-league-cup')
    and c.status = 'completed' and m.status = 'approved'::public.lrml_model_status
    and m.adult_eligibility_confirmed is true and m.eligibility_verified_at is not null;

  foreach v_target in array v_targets loop
    select count(*), count(distinct model_id)
      into v_sources, v_distinct
    from public.cup_outcome_qualification_entries
    where run_id = p_run_id and target_cup_type_slug = v_target;
    v_duplicates := v_sources - v_distinct;

    if v_target = 'models-champions-cup' then
      select array_agg(ct.name order by ct.sort_order) into v_missing
      from public.cup_types ct
      where ct.slug <> v_target and not exists (
        select 1 from public.cup_competitions c join public.cup_official_outcomes o on o.competition_id=c.id
        where c.season_id=v_run.season_id and c.cup_type_slug=ct.slug and c.status='completed'
      );
    elsif v_target = 'models-duel-cup' then
      select array_agg(ct.name order by ct.sort_order) into v_missing
      from public.cup_types ct
      where ct.slug <> v_target and not exists (
        select 1 from public.cup_competitions c join public.cup_official_outcomes o on o.competition_id=c.id
        where c.season_id=v_run.season_id and c.cup_type_slug=ct.slug and c.status='completed'
      );
    elsif v_target = 'models-super-cup' then
      select array_agg(ct.name order by ct.sort_order) into v_missing
      from public.cup_types ct where ct.slug in ('models-champions-cup','models-duel-cup','models-challenge-cup','models-league-cup')
      and not exists (select 1 from public.cup_competitions c join public.cup_official_outcomes o on o.competition_id=c.id
        where c.season_id=v_run.season_id and c.cup_type_slug=ct.slug and c.status='completed');
    elsif v_target = 'models-international-proshield' then
      select array_agg(ct.name order by ct.sort_order) into v_missing
      from public.cup_types ct where ct.slug in ('models-nations-cup','models-intercontinental-cup','models-world-cup')
      and not exists (select 1 from public.cup_competitions c join public.cup_official_outcomes o on o.competition_id=c.id
        where c.season_id=v_run.season_id and c.cup_type_slug=ct.slug and c.status='completed');
    else
      select array_agg(ct.name order by ct.sort_order) into v_missing
      from public.cup_types ct where ct.slug in ('models-challenge-cup','models-league-cup')
      and not exists (select 1 from public.cup_competitions c join public.cup_official_outcomes o on o.competition_id=c.id
        where c.season_id=v_run.season_id and c.cup_type_slug=ct.slug and c.status='completed');
      v_missing := coalesce(v_missing, array[]::text[]) || array['Six divisional league champions (separate standings pathway not yet configured)'];
    end if;

    v_reports := v_reports || jsonb_build_object(v_target, jsonb_build_object(
      'source_outcomes', v_sources, 'distinct_models', v_distinct,
      'duplicate_routes', v_duplicates, 'missing_sources', coalesce(to_jsonb(v_missing), '[]'::jsonb)
    ));
  end loop;

  return jsonb_build_object(
    'run_id', p_run_id, 'season_id', v_run.season_id, 'pathways', v_reports,
    'champions_cup_source_outcomes', (v_reports->'models-champions-cup'->>'source_outcomes')::integer,
    'champions_cup_distinct_winners', (v_reports->'models-champions-cup'->>'distinct_models')::integer,
    'champions_cup_duplicate_winner_routes', (v_reports->'models-champions-cup'->>'duplicate_routes')::integer,
    'champions_cup_missing_sources', v_reports->'models-champions-cup'->'missing_sources',
    'duel_cup_source_outcomes', (v_reports->'models-duel-cup'->>'source_outcomes')::integer,
    'duel_cup_distinct_runners_up', (v_reports->'models-duel-cup'->>'distinct_models')::integer,
    'duel_cup_duplicate_runner_up_routes', (v_reports->'models-duel-cup'->>'duplicate_routes')::integer,
    'duel_cup_missing_sources', v_reports->'models-duel-cup'->'missing_sources'
  );
end;
$function$;

revoke all on function public.lrml_generate_cup_outcome_qualifications(uuid) from public, anon;
grant execute on function public.lrml_generate_cup_outcome_qualifications(uuid) to authenticated;
