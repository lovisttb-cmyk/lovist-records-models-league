-- Build auditable winner/runner-up qualification pathways from official cup outcomes.
create table if not exists public.cup_outcome_qualification_entries (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.cup_qualification_runs(id) on delete cascade,
  season_id uuid not null references public.seasons(id) on delete cascade,
  target_cup_type_slug text not null references public.cup_types(slug),
  qualification_route text not null check (qualification_route in ('cup_winner','cup_runner_up')),
  source_competition_id uuid not null references public.cup_competitions(id) on delete restrict,
  source_outcome_id uuid not null references public.cup_official_outcomes(id) on delete restrict,
  model_id uuid not null references public.models(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (run_id, target_cup_type_slug, source_competition_id),
  check (
    (target_cup_type_slug = 'models-champions-cup' and qualification_route = 'cup_winner')
    or
    (target_cup_type_slug = 'models-duel-cup' and qualification_route = 'cup_runner_up')
  )
);

create index if not exists cup_outcome_qualification_run_target_idx
  on public.cup_outcome_qualification_entries(run_id, target_cup_type_slug);

alter table public.cup_outcome_qualification_entries enable row level security;
create policy "Commissioners read cup outcome qualification entries"
  on public.cup_outcome_qualification_entries for select to authenticated
  using (exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.account_role = 'commissioner'
  ));
revoke all on public.cup_outcome_qualification_entries from anon, authenticated;
grant select on public.cup_outcome_qualification_entries to authenticated;

create or replace function public.lrml_generate_cup_outcome_qualifications(p_run_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog
as $function$
declare
  v_actor uuid := auth.uid();
  v_run public.cup_qualification_runs%rowtype;
  v_champions_sources integer := 0;
  v_duel_sources integer := 0;
  v_champions_models integer := 0;
  v_duel_models integer := 0;
  v_champions_duplicates integer := 0;
  v_duel_duplicates integer := 0;
  v_missing_champions text[];
  v_missing_duel text[];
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

  -- Champions Cup receives the declared winner of every other cup edition in this season.
  insert into public.cup_outcome_qualification_entries
    (run_id, season_id, target_cup_type_slug, qualification_route, source_competition_id, source_outcome_id, model_id)
  select v_run.id, v_run.season_id, 'models-champions-cup', 'cup_winner',
         c.id, o.id, o.winner_model_id
  from public.cup_competitions c
  join public.cup_official_outcomes o on o.competition_id = c.id
  join public.models m on m.id = o.winner_model_id
  where c.season_id = v_run.season_id
    and c.cup_type_slug <> 'models-champions-cup'
    and c.status = 'completed'
    and m.status = 'approved'::public.lrml_model_status
    and m.adult_eligibility_confirmed is true
    and m.eligibility_verified_at is not null
  on conflict (run_id, target_cup_type_slug, source_competition_id) do update
    set source_outcome_id = excluded.source_outcome_id, model_id = excluded.model_id;

  -- Duel Cup receives the declared runner-up of every other cup edition in this season.
  insert into public.cup_outcome_qualification_entries
    (run_id, season_id, target_cup_type_slug, qualification_route, source_competition_id, source_outcome_id, model_id)
  select v_run.id, v_run.season_id, 'models-duel-cup', 'cup_runner_up',
         c.id, o.id, o.runner_up_model_id
  from public.cup_competitions c
  join public.cup_official_outcomes o on o.competition_id = c.id
  join public.models m on m.id = o.runner_up_model_id
  where c.season_id = v_run.season_id
    and c.cup_type_slug <> 'models-duel-cup'
    and c.status = 'completed'
    and m.status = 'approved'::public.lrml_model_status
    and m.adult_eligibility_confirmed is true
    and m.eligibility_verified_at is not null
  on conflict (run_id, target_cup_type_slug, source_competition_id) do update
    set source_outcome_id = excluded.source_outcome_id, model_id = excluded.model_id;

  select count(*), count(distinct model_id)
    into v_champions_sources, v_champions_models
  from public.cup_outcome_qualification_entries
  where run_id = p_run_id and target_cup_type_slug = 'models-champions-cup';
  select count(*), count(distinct model_id)
    into v_duel_sources, v_duel_models
  from public.cup_outcome_qualification_entries
  where run_id = p_run_id and target_cup_type_slug = 'models-duel-cup';
  v_champions_duplicates := v_champions_sources - v_champions_models;
  v_duel_duplicates := v_duel_sources - v_duel_models;

  select array_agg(ct.name order by ct.sort_order) into v_missing_champions
  from public.cup_types ct
  where ct.slug <> 'models-champions-cup'
    and not exists (
      select 1 from public.cup_competitions c
      join public.cup_official_outcomes o on o.competition_id = c.id
      where c.season_id = v_run.season_id and c.cup_type_slug = ct.slug and c.status = 'completed'
    );
  select array_agg(ct.name order by ct.sort_order) into v_missing_duel
  from public.cup_types ct
  where ct.slug <> 'models-duel-cup'
    and not exists (
      select 1 from public.cup_competitions c
      join public.cup_official_outcomes o on o.competition_id = c.id
      where c.season_id = v_run.season_id and c.cup_type_slug = ct.slug and c.status = 'completed'
    );

  return jsonb_build_object(
    'run_id', p_run_id,
    'season_id', v_run.season_id,
    'champions_cup_source_outcomes', v_champions_sources,
    'champions_cup_distinct_winners', v_champions_models,
    'champions_cup_duplicate_winner_routes', v_champions_duplicates,
    'champions_cup_missing_sources', coalesce(to_jsonb(v_missing_champions), '[]'::jsonb),
    'duel_cup_source_outcomes', v_duel_sources,
    'duel_cup_distinct_runners_up', v_duel_models,
    'duel_cup_duplicate_runner_up_routes', v_duel_duplicates,
    'duel_cup_missing_sources', coalesce(to_jsonb(v_missing_duel), '[]'::jsonb)
  );
end;
$function$;

revoke all on function public.lrml_generate_cup_outcome_qualifications(uuid) from public, anon;
grant execute on function public.lrml_generate_cup_outcome_qualifications(uuid) to authenticated;
