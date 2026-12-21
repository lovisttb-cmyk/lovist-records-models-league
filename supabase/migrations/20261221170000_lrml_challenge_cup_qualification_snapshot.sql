-- Add the approved external-registration pathway to the auditable Challenge Cup
-- qualification snapshot. Existing League Cup, Champions Cup and Duel Cup
-- qualification rules and expected counts remain unchanged.

alter table public.cup_qualification_entries
  drop constraint if exists cup_qualification_entries_qualification_source_check;

alter table public.cup_qualification_entries
  add constraint cup_qualification_entries_qualification_source_check
  check (qualification_source in ('league_membership', 'league_position', 'external_registration'));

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
  v_challenge_league_count integer := 0;
  v_challenge_external_count integer := 0;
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
  values (p_season_id, v_actor, 'League qualification pathways plus approved Challenge Cup external registrations. Other cup-winner and international pathways remain pending.')
  returning id into v_run_id;

  -- Model's League Cup: every eligible model registered in one of the six divisions.
  insert into public.cup_qualification_entries
    (run_id, season_id, cup_type_slug, model_id, qualification_source, division_id, eligibility_verified_at)
  select v_run_id, dm.season_id, 'models-league-cup', m.id, 'league_membership', dm.division_id, m.eligibility_verified_at
  from public.division_memberships dm
  join public.models m on m.id = dm.model_id
  where dm.season_id = p_season_id
    and m.status = 'approved'::public.lrml_model_status
    and m.adult_eligibility_confirmed is true
    and m.eligibility_verified_at is not null
  on conflict (run_id, cup_type_slug, model_id) do nothing;
  get diagnostics v_league_count = row_count;

  -- Model's Challenge Cup includes every eligible league model.
  insert into public.cup_qualification_entries
    (run_id, season_id, cup_type_slug, model_id, qualification_source, division_id, eligibility_verified_at)
  select v_run_id, dm.season_id, 'models-challenge-cup', m.id, 'league_membership', dm.division_id, m.eligibility_verified_at
  from public.division_memberships dm
  join public.models m on m.id = dm.model_id
  where dm.season_id = p_season_id
    and m.status = 'approved'::public.lrml_model_status
    and m.adult_eligibility_confirmed is true
    and m.eligibility_verified_at is not null
  on conflict (run_id, cup_type_slug, model_id) do nothing;
  get diagnostics v_challenge_league_count = row_count;

  -- Add only approved, independently verified non-league Challenge Cup entries.
  insert into public.cup_qualification_entries
    (run_id, season_id, cup_type_slug, model_id, qualification_source, eligibility_verified_at)
  select v_run_id, p_season_id, 'models-challenge-cup', m.id, 'external_registration', m.eligibility_verified_at
  from public.cup_external_entries ce
  join public.cup_competitions cc
    on cc.id = ce.competition_id
   and cc.season_id = p_season_id
   and cc.cup_type_slug = 'models-challenge-cup'
  join public.models m on m.id = ce.model_id
  where ce.status = 'approved'
    and ce.applicant_user_id = m.user_id
    and m.status = 'approved'::public.lrml_model_status
    and m.adult_eligibility_confirmed is true
    and m.eligibility_verified_at is not null
    and not exists (
      select 1 from public.division_memberships dm
      where dm.season_id = p_season_id and dm.model_id = m.id
    )
  on conflict (run_id, cup_type_slug, model_id) do nothing;
  get diagnostics v_challenge_external_count = row_count;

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
    and m.adult_eligibility_confirmed is true
    and m.eligibility_verified_at is not null
  on conflict (run_id, cup_type_slug, model_id) do nothing;
  get diagnostics v_champions_count = row_count;

  -- Duel Cup: 4th–6th in each division. Cup runners-up remain a later pathway.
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
    and m.adult_eligibility_confirmed is true
    and m.eligibility_verified_at is not null
  on conflict (run_id, cup_type_slug, model_id) do nothing;
  get diagnostics v_duel_count = row_count;

  if v_league_count <> 60 or v_challenge_league_count <> 60
     or v_champions_count <> 18 or v_duel_count <> 18 then
    raise exception 'Eligibility or source data incomplete: League Cup %, Challenge Cup league %, Champions Cup %, Duel Cup %; expected 60, 60, 18, 18',
      v_league_count, v_challenge_league_count, v_champions_count, v_duel_count;
  end if;

  return pg_catalog.jsonb_build_object(
    'run_id', v_run_id,
    'season_id', p_season_id,
    'league_cup_qualifiers', v_league_count,
    'challenge_cup_league_qualifiers', v_challenge_league_count,
    'challenge_cup_external_qualifiers', v_challenge_external_count,
    'challenge_cup_total_qualifiers', v_challenge_league_count + v_challenge_external_count,
    'champions_cup_league_qualifiers', v_champions_count,
    'duel_cup_league_qualifiers', v_duel_count,
    'pending_pathways', pg_catalog.jsonb_build_array(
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

create or replace function public.lrml_transition_cup_qualification_run(
  p_run_id uuid,
  p_action text,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog
as $function$
declare
  v_actor uuid := auth.uid();
  v_run public.cup_qualification_runs%rowtype;
  v_league_count integer;
  v_challenge_league_count integer;
  v_challenge_external_count integer;
  v_expected_external_count integer;
  v_champions_count integer;
  v_duel_count integer;
  v_ineligible_count integer;
  v_invalid_external_count integer;
begin
  if v_actor is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles p where p.id = v_actor and p.account_role = 'commissioner') then
    raise exception 'Commissioner access required' using errcode = '42501';
  end if;
  if p_action is null or p_action not in ('review', 'approve') then
    raise exception 'Action must be review or approve';
  end if;

  select * into v_run from public.cup_qualification_runs where id = p_run_id for update;
  if not found then raise exception 'Qualification snapshot not found'; end if;

  if p_action = 'review' then
    if v_run.status <> 'generated' then
      raise exception 'Only a generated snapshot can be marked reviewed';
    end if;
    update public.cup_qualification_runs
    set status = 'reviewed',
        reviewed_by = v_actor,
        reviewed_at = now(),
        notes = case when nullif(btrim(p_note), '') is null then notes
          else coalesce(notes || E'\\n', '') || 'Review: ' || btrim(p_note) end
    where id = p_run_id;
  else
    if v_run.status <> 'reviewed' then
      raise exception 'A snapshot must be reviewed before approval';
    end if;

    select
      count(*) filter (where cup_type_slug = 'models-league-cup'),
      count(*) filter (where cup_type_slug = 'models-challenge-cup' and qualification_source = 'league_membership'),
      count(*) filter (where cup_type_slug = 'models-challenge-cup' and qualification_source = 'external_registration'),
      count(*) filter (where cup_type_slug = 'models-champions-cup'),
      count(*) filter (where cup_type_slug = 'models-duel-cup')
    into v_league_count, v_challenge_league_count, v_challenge_external_count, v_champions_count, v_duel_count
    from public.cup_qualification_entries where run_id = p_run_id;

    select count(*) into v_expected_external_count
    from public.cup_external_entries ce
    join public.cup_competitions cc on cc.id = ce.competition_id
    where cc.season_id = v_run.season_id
      and cc.cup_type_slug = 'models-challenge-cup'
      and ce.status = 'approved';

    select count(*) into v_ineligible_count
    from public.cup_qualification_entries e
    join public.models m on m.id = e.model_id
    where e.run_id = p_run_id
      and (m.status <> 'approved'::public.lrml_model_status
        or m.adult_eligibility_confirmed is not true
        or m.eligibility_verified_at is null);

    select count(*) into v_invalid_external_count
    from public.cup_qualification_entries e
    join public.cup_competitions cc
      on cc.season_id = e.season_id and cc.cup_type_slug = 'models-challenge-cup'
    left join public.cup_external_entries ce
      on ce.competition_id = cc.id and ce.model_id = e.model_id
    join public.models m on m.id = e.model_id
    where e.run_id = p_run_id
      and e.cup_type_slug = 'models-challenge-cup'
      and e.qualification_source = 'external_registration'
      and (ce.id is null or ce.status <> 'approved'
        or ce.applicant_user_id <> m.user_id
        or exists (
          select 1 from public.division_memberships dm
          where dm.season_id = v_run.season_id and dm.model_id = e.model_id
        ));

    if v_league_count <> 60 or v_challenge_league_count <> 60
       or v_challenge_external_count <> v_expected_external_count
       or v_champions_count <> 18 or v_duel_count <> 18 then
      raise exception 'Snapshot incomplete or stale: expected 60 League Cup, 60 Challenge Cup league, all % approved external Challenge Cup, 18 Champions Cup and 18 Duel Cup entries; found %, %, %, %, %',
        v_expected_external_count, v_league_count, v_challenge_league_count, v_challenge_external_count, v_champions_count, v_duel_count;
    end if;
    if v_ineligible_count > 0 or v_invalid_external_count > 0 then
      raise exception 'Approval blocked: % model(s) no longer meet verified eligibility and % external entry record(s) are invalid',
        v_ineligible_count, v_invalid_external_count;
    end if;

    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_run.season_id::text, 73));

    update public.cup_qualification_runs
    set status = 'superseded',
        notes = coalesce(notes || E'\\n', '') || 'Superseded by approved qualification snapshot ' || p_run_id::text
    where season_id = v_run.season_id and id <> p_run_id and status = 'approved';

    update public.cup_qualification_runs
    set status = 'approved',
        approved_by = v_actor,
        approved_at = now(),
        notes = case when nullif(btrim(p_note), '') is null then notes
          else coalesce(notes || E'\\n', '') || 'Approval: ' || btrim(p_note) end
    where id = p_run_id;
  end if;

  return pg_catalog.jsonb_build_object('run_id', p_run_id,
    'status', case when p_action = 'review' then 'reviewed' else 'approved' end);
end;
$function$;

revoke all on function public.lrml_generate_cup_qualifications(uuid) from public, anon;
revoke all on function public.lrml_transition_cup_qualification_run(uuid, text, text) from public, anon;
grant execute on function public.lrml_generate_cup_qualifications(uuid) to authenticated;
grant execute on function public.lrml_transition_cup_qualification_run(uuid, text, text) to authenticated;
