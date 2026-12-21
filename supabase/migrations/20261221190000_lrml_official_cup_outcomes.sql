-- Commissioner-attested official cup outcomes.
-- These records are an explicit source of truth; they are never inferred from league tables.
create table if not exists public.cup_official_outcomes (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null unique references public.cup_competitions(id) on delete cascade,
  winner_model_id uuid not null references public.models(id) on delete restrict,
  runner_up_model_id uuid not null references public.models(id) on delete restrict,
  outcome_notes text not null,
  declared_by uuid not null references auth.users(id) on delete restrict,
  declared_at timestamptz not null default now(),
  check (winner_model_id <> runner_up_model_id),
  check (length(btrim(outcome_notes)) between 10 and 4000)
);

create index if not exists cup_official_outcomes_competition_idx
  on public.cup_official_outcomes(competition_id);

alter table public.cup_official_outcomes enable row level security;
create policy "Official cup outcomes are publicly readable"
  on public.cup_official_outcomes for select to anon, authenticated using (true);
revoke all on public.cup_official_outcomes from anon, authenticated;
grant select on public.cup_official_outcomes to anon, authenticated;

create or replace function public.lrml_declare_cup_official_outcome(
  p_competition_id uuid,
  p_winner_model_id uuid,
  p_runner_up_model_id uuid,
  p_outcome_notes text
) returns jsonb
language plpgsql
security definer
set search_path = pg_catalog
as $function$
declare
  v_actor uuid := auth.uid();
  v_status text;
  v_winner_ok boolean;
  v_runner_ok boolean;
  v_outcome_id uuid;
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
  if p_winner_model_id is null or p_runner_up_model_id is null
     or p_winner_model_id = p_runner_up_model_id then
    raise exception 'Winner and runner-up must be two different models';
  end if;
  if p_outcome_notes is null or length(btrim(p_outcome_notes)) < 10
     or length(btrim(p_outcome_notes)) > 4000 then
    raise exception 'Provide an official outcome note between 10 and 4000 characters';
  end if;

  select c.status into v_status
  from public.cup_competitions c
  where c.id = p_competition_id
  for update;
  if not found then raise exception 'Cup edition not found'; end if;
  if v_status <> 'completed' then
    raise exception 'Only a completed cup edition can receive an official outcome';
  end if;

  select exists (
    select 1 from public.models m
    where m.id = p_winner_model_id
      and m.status = 'approved'::public.lrml_model_status
      and m.adult_eligibility_confirmed is true
      and m.eligibility_verified_at is not null
  ) into v_winner_ok;
  select exists (
    select 1 from public.models m
    where m.id = p_runner_up_model_id
      and m.status = 'approved'::public.lrml_model_status
      and m.adult_eligibility_confirmed is true
      and m.eligibility_verified_at is not null
  ) into v_runner_ok;
  if not v_winner_ok or not v_runner_ok then
    raise exception 'Winner and runner-up must both be approved models with verified adult eligibility';
  end if;

  insert into public.cup_official_outcomes
    (competition_id, winner_model_id, runner_up_model_id, outcome_notes, declared_by)
  values
    (p_competition_id, p_winner_model_id, p_runner_up_model_id, btrim(p_outcome_notes), v_actor)
  on conflict (competition_id) do update
    set winner_model_id = excluded.winner_model_id,
        runner_up_model_id = excluded.runner_up_model_id,
        outcome_notes = excluded.outcome_notes,
        declared_by = excluded.declared_by,
        declared_at = now()
  returning id into v_outcome_id;

  return jsonb_build_object('outcome_id', v_outcome_id, 'competition_id', p_competition_id, 'declared_at', now());
end;
$function$;

revoke all on function public.lrml_declare_cup_official_outcome(uuid, uuid, uuid, text) from public, anon;
grant execute on function public.lrml_declare_cup_official_outcome(uuid, uuid, uuid, text) to authenticated;
