-- First-stage automated qualification from completed league tables.
-- Cup-winner, external-entry and international pathways remain explicitly pending
-- until their respective official result/registration sources are implemented.

create table if not exists public.cup_qualification_runs (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.seasons(id) on delete cascade,
  status text not null default 'generated' check (status in ('generated','reviewed','approved','superseded')),
  generated_by uuid not null references auth.users(id) on delete restrict,
  generated_at timestamptz not null default now(),
  notes text,
  unique (season_id, id)
);

create table if not exists public.cup_qualification_entries (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.cup_qualification_runs(id) on delete cascade,
  season_id uuid not null references public.seasons(id) on delete cascade,
  cup_type_slug text not null references public.cup_types(slug),
  model_id uuid not null references public.models(id) on delete restrict,
  qualification_source text not null check (qualification_source in ('league_membership','league_position')),
  division_id smallint references public.divisions(id) on delete set null,
  finishing_position smallint,
  eligibility_verified_at timestamptz not null,
  created_at timestamptz not null default now(),
  unique (run_id, cup_type_slug, model_id),
  check (finishing_position is null or finishing_position between 1 and 10)
);

create index if not exists cup_qualification_entries_run_cup_idx
  on public.cup_qualification_entries(run_id, cup_type_slug);

alter table public.cup_qualification_runs enable row level security;
alter table public.cup_qualification_entries enable row level security;

create policy "Commissioners read cup qualification runs"
  on public.cup_qualification_runs for select to authenticated
  using (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.account_role = 'commissioner'));

create policy "Commissioners read cup qualification entries"
  on public.cup_qualification_entries for select to authenticated
  using (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.account_role = 'commissioner'));

revoke all on public.cup_qualification_runs from anon, authenticated;
revoke all on public.cup_qualification_entries from anon, authenticated;
grant select on public.cup_qualification_runs, public.cup_qualification_entries to authenticated;

create or replace function public.lrml_generate_cup_qualifications(p_season_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog
as $function$
declare
  v_actor uuid := auth.uid();
  v_status public.lrml_season_status;
  v_run_id uuid;
  v_memberships integer;
  v_standings integer;
  v_divisions integer;
  v_league_count integer := 0;
  v_champions_count integer := 0;
  v_duel_count integer := 0;
begin
  if v_actor is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles p where p.id = v_actor and p.account_role = 'commissioner') then
    raise exception 'Commissioner access required' using errcode = '42501';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_season_id::text, 71));

  select s.status into v_status from public.seasons s where s.id = p_season_id for update;
  if not found then raise exception 'Season not found'; end if;
  if v_status <> 'completed'::public.lrml_season_status then
    raise exception 'Cup qualification can only be generated from a completed season';
  end if;

  select count(*) into v_memberships from public.division_memberships dm where dm.season_id = p_season_id;
  select count(*) into v_standings from public.league_standings ls where ls.season_id = p_season_id;
  select count(*) into v_divisions from public.divisions;
  if v_divisions <> 6 or v_memberships <> 60 or v_standings <> 60 then
    raise exception 'A complete season register and all 60 final standings rows are required (memberships %, standings %, divisions %)',
      v_memberships, v_standings, v_divisions;
  end if;

  insert into public.cup_qualification_runs(season_id, generated_by, notes)
  values (p_season_id, v_actor, 'League-table pathways only. Cup-winner, external-entry and international pathways remain pending.')
  returning id into v_run_id;

  -- Model's League Cup: every eligible model registered in one of the six divisions.
  insert into public.cup_qualification_entries
    (run_id, season_id, cup_type_slug, model_id, qualification_source, division_id, eligibility_verified_at)
  select v_run_id, dm.season_id, 'models-league-cup', m.id, 'league_membership', dm.division_id, m.eligibility_verified_at
  from public.division_memberships dm
  join public.models m on m.id = dm.model_id
  where dm.season_id = p_season_id
    and m.status = 'approved'::public.lrml_model_status
    and m.eligibility_verified_at is not null
  on conflict (run_id, cup_type_slug, model_id) do nothing;
  get diagnostics v_league_count = row_count;

  -- Champions Cup: top three in each division, using the published table order.
  with ranked as (
    select ls.season_id, ls.division_id, ls.model_id,
      pg_catalog.row_number() over (
        partition by ls.division_id
        order by ls.points desc,
          (ls.score_for - ls.score_against) desc,
          ls.score_for desc
      )::smallint as finish
    from public.league_standings ls
    where ls.season_id = p_season_id
  )
  insert into public.cup_qualification_entries
    (run_id, season_id, cup_type_slug, model_id, qualification_source, division_id, finishing_position, eligibility_verified_at)
  select v_run_id, r.season_id, 'models-champions-cup', m.id, 'league_position', r.division_id, r.finish, m.eligibility_verified_at
  from ranked r
  join public.models m on m.id = r.model_id
  where r.finish <= 3
    and m.status = 'approved'::public.lrml_model_status
    and m.eligibility_verified_at is not null
  on conflict (run_id, cup_type_slug, model_id) do nothing;
  get diagnostics v_champions_count = row_count;

  -- Duel Cup: 4th–6th in each division. Cup runners-up are a later result-driven pathway.
  with ranked as (
    select ls.season_id, ls.division_id, ls.model_id,
      pg_catalog.row_number() over (
        partition by ls.division_id
        order by ls.points desc,
          (ls.score_for - ls.score_against) desc,
          ls.score_for desc
      )::smallint as finish
    from public.league_standings ls
    where ls.season_id = p_season_id
  )
  insert into public.cup_qualification_entries
    (run_id, season_id, cup_type_slug, model_id, qualification_source, division_id, finishing_position, eligibility_verified_at)
  select v_run_id, r.season_id, 'models-duel-cup', m.id, 'league_position', r.division_id, r.finish, m.eligibility_verified_at
  from ranked r
  join public.models m on m.id = r.model_id
  where r.finish between 4 and 6
    and m.status = 'approved'::public.lrml_model_status
    and m.eligibility_verified_at is not null
  on conflict (run_id, cup_type_slug, model_id) do nothing;
  get diagnostics v_duel_count = row_count;

  if v_league_count <> 60 or v_champions_count <> 18 or v_duel_count <> 18 then
    raise exception 'Eligibility or source data incomplete: League Cup %, Champions Cup %, Duel Cup %; expected 60, 18, 18',
      v_league_count, v_champions_count, v_duel_count;
  end if;

  return pg_catalog.jsonb_build_object(
    'run_id', v_run_id,
    'season_id', p_season_id,
    'league_cup_qualifiers', v_league_count,
    'champions_cup_league_qualifiers', v_champions_count,
    'duel_cup_league_qualifiers', v_duel_count,
    'pending_pathways', pg_catalog.jsonb_build_array(
      'Challenge Cup external registrations',
      'Champions Cup winners of all cup competitions',
      'Duel Cup runners-up of all cup competitions',
      'Super Cup winners',
      'Nations Cup country qualification',
      'Intercontinental Cup continent qualification',
      'World Cup eligible worldwide entries',
      'International Proshield winners',
      'Season Raiser Shield winners'
    )
  );
end;
$function$;

revoke all on function public.lrml_generate_cup_qualifications(uuid) from public, anon;
grant execute on function public.lrml_generate_cup_qualifications(uuid) to authenticated;
