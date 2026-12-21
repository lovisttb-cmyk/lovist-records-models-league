-- Auditable non-league/external registrations for the Model's Challenge Cup.
-- League members are excluded from this pathway; league qualification remains separate.

create table public.cup_external_entries (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.cup_competitions(id) on delete cascade,
  model_id uuid not null references public.models(id) on delete restrict,
  applicant_user_id uuid not null references auth.users(id) on delete restrict,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  submitted_at timestamptz not null default now(),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  review_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (competition_id, model_id),
  check (review_notes is null or char_length(review_notes) <= 2000),
  check ((status = 'pending' and reviewed_by is null and reviewed_at is null)
      or (status in ('approved','rejected') and reviewed_by is not null and reviewed_at is not null))
);

create index cup_external_entries_competition_status_idx
  on public.cup_external_entries(competition_id, status);
create index cup_external_entries_applicant_idx
  on public.cup_external_entries(applicant_user_id, submitted_at desc);

alter table public.cup_external_entries enable row level security;
revoke all on public.cup_external_entries from anon, authenticated;
grant select on public.cup_external_entries to authenticated;

create policy "Applicants and Commissioners read Challenge Cup entries"
  on public.cup_external_entries for select to authenticated
  using (
    applicant_user_id = (select auth.uid())
    or exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.account_role = 'commissioner'
    )
  );

create or replace function public.lrml_submit_challenge_cup_entry(
  p_competition_id uuid,
  p_model_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog
as $function$
declare
  v_actor uuid := auth.uid();
  v_model public.models%rowtype;
  v_competition public.cup_competitions%rowtype;
  v_entry_id uuid;
begin
  if v_actor is null then
    raise exception 'Sign in before submitting a Challenge Cup entry' using errcode = '42501';
  end if;
  if p_competition_id is null or p_model_id is null then
    raise exception 'Select a Challenge Cup edition and model profile' using errcode = '22023';
  end if;

  select c.* into v_competition
  from public.cup_competitions c
  where c.id = p_competition_id
    and c.cup_type_slug = 'models-challenge-cup'
  for update;
  if not found then
    raise exception 'Challenge Cup edition not found' using errcode = 'P0002';
  end if;
  if v_competition.status <> 'registration' then
    raise exception 'This Challenge Cup edition is not accepting registrations';
  end if;
  if v_competition.opens_at is not null and v_competition.opens_at > now() then
    raise exception 'Challenge Cup registration has not opened yet';
  end if;

  select m.* into v_model
  from public.models m
  where m.id = p_model_id
    and m.user_id = v_actor
  for update;
  if not found then
    raise exception 'You can only register a model profile belonging to your account' using errcode = '42501';
  end if;
  if v_model.status <> 'approved'::public.lrml_model_status
     or v_model.adult_eligibility_confirmed is not true
     or v_model.eligibility_verified_at is null then
    raise exception 'Only approved models with independently verified adult eligibility can enter' using errcode = '23514';
  end if;
  if exists (
    select 1 from public.division_memberships dm
    where dm.season_id = v_competition.season_id
      and dm.model_id = p_model_id
  ) then
    raise exception 'League-registered models enter through the league qualification pathway, not external registration';
  end if;

  insert into public.cup_external_entries(competition_id, model_id, applicant_user_id)
  values (p_competition_id, p_model_id, v_actor)
  returning id into v_entry_id;

  return jsonb_build_object('entry_id', v_entry_id, 'status', 'pending');
exception
  when unique_violation then
    raise exception 'This model already has an entry for this Challenge Cup edition' using errcode = '23505';
end;
$function$;

create or replace function public.lrml_review_challenge_cup_entry(
  p_entry_id uuid,
  p_decision text,
  p_review_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog
as $function$
declare
  v_actor uuid := auth.uid();
  v_entry public.cup_external_entries%rowtype;
  v_model public.models%rowtype;
  v_competition public.cup_competitions%rowtype;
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
  if p_decision not in ('approve','reject') then
    raise exception 'Decision must be approve or reject' using errcode = '22023';
  end if;
  if p_review_notes is not null and char_length(p_review_notes) > 2000 then
    raise exception 'Review notes must be 2000 characters or fewer' using errcode = '22023';
  end if;

  select e.* into v_entry
  from public.cup_external_entries e
  where e.id = p_entry_id
  for update;
  if not found then
    raise exception 'External entry not found' using errcode = 'P0002';
  end if;
  if v_entry.status <> 'pending' then
    raise exception 'Only pending external entries can be reviewed';
  end if;

  select m.* into v_model from public.models m where m.id = v_entry.model_id for update;
  select c.* into v_competition from public.cup_competitions c where c.id = v_entry.competition_id;
  if p_decision = 'approve' then
    if v_competition.cup_type_slug <> 'models-challenge-cup'
       or v_competition.status not in ('registration','published') then
      raise exception 'The Challenge Cup edition is not eligible for external-entry approval';
    end if;
    if v_model.user_id <> v_entry.applicant_user_id
       or v_model.status <> 'approved'::public.lrml_model_status
       or v_model.adult_eligibility_confirmed is not true
       or v_model.eligibility_verified_at is null then
      raise exception 'The model no longer meets approved adult eligibility requirements';
    end if;
    if exists (
      select 1 from public.division_memberships dm
      where dm.season_id = v_competition.season_id
        and dm.model_id = v_entry.model_id
    ) then
      raise exception 'This model is now registered in a league division and cannot use the external-entry pathway';
    end if;
  end if;

  update public.cup_external_entries
  set status = p_decision,
      reviewed_by = v_actor,
      reviewed_at = now(),
      review_notes = nullif(btrim(p_review_notes),''),
      updated_at = now()
  where id = p_entry_id;

  return jsonb_build_object('entry_id',p_entry_id,'status',p_decision,'reviewed_at',now());
end;
$function$;

revoke all on function public.lrml_submit_challenge_cup_entry(uuid,uuid) from public, anon;
revoke all on function public.lrml_review_challenge_cup_entry(uuid,text,text) from public, anon;
grant execute on function public.lrml_submit_challenge_cup_entry(uuid,uuid) to authenticated;
grant execute on function public.lrml_review_challenge_cup_entry(uuid,text,text) to authenticated;
