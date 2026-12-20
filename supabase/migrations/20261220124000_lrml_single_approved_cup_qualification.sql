-- Ensure only one approved cup qualification snapshot is active per season.
-- Superseding the previous approval and approving its replacement happen in
-- the same transaction after all completeness and eligibility checks pass.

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
  v_champions_count integer;
  v_duel_count integer;
  v_ineligible_count integer;
begin
  if v_actor is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.profiles p
    where p.id = v_actor and p.account_role = 'commissioner'
  ) then
    raise exception 'Commissioner access required' using errcode = '42501';
  end if;
  if p_action is null or p_action not in ('review', 'approve') then
    raise exception 'Action must be review or approve';
  end if;

  select * into v_run
  from public.cup_qualification_runs
  where id = p_run_id
  for update;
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

    select count(*) filter (where cup_type_slug = 'models-league-cup'),
           count(*) filter (where cup_type_slug = 'models-champions-cup'),
           count(*) filter (where cup_type_slug = 'models-duel-cup')
    into v_league_count, v_champions_count, v_duel_count
    from public.cup_qualification_entries
    where run_id = p_run_id;

    select count(*) into v_ineligible_count
    from public.cup_qualification_entries e
    join public.models m on m.id = e.model_id
    where e.run_id = p_run_id
      and (m.status <> 'approved'::public.lrml_model_status
        or m.eligibility_verified_at is null);

    if v_league_count <> 60 or v_champions_count <> 18 or v_duel_count <> 18 then
      raise exception 'Snapshot is incomplete: expected 60 League Cup, 18 Champions Cup and 18 Duel Cup entries; found %, %, %',
        v_league_count, v_champions_count, v_duel_count;
    end if;
    if v_ineligible_count > 0 then
      raise exception 'Approval blocked: % qualified model(s) are no longer approved or eligibility-verified',
        v_ineligible_count;
    end if;

    -- Serialize approvals for a season so concurrent Commissioners cannot
    -- leave two approved snapshots active.
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_run.season_id::text, 73));

    -- Keep exactly one approved qualification snapshot per season.
    -- Superseding the previous approval and approving its replacement are
    -- atomic, after all completeness and eligibility checks have passed.
    update public.cup_qualification_runs
    set status = 'superseded',
        notes = coalesce(notes || E'\\n', '') || 'Superseded by approved qualification snapshot ' || p_run_id::text
    where season_id = v_run.season_id
      and id <> p_run_id
      and status = 'approved';

    update public.cup_qualification_runs
    set status = 'approved',
        approved_by = v_actor,
        approved_at = now(),
        notes = case when nullif(btrim(p_note), '') is null then notes
          else coalesce(notes || E'\\n', '') || 'Approval: ' || btrim(p_note) end
    where id = p_run_id;
  end if;

  return jsonb_build_object('run_id', p_run_id, 'status',
    case when p_action = 'review' then 'reviewed' else 'approved' end);
end;
$function$;

revoke all on function public.lrml_transition_cup_qualification_run(uuid, text, text) from public, anon;
grant execute on function public.lrml_transition_cup_qualification_run(uuid, text, text) to authenticated;
