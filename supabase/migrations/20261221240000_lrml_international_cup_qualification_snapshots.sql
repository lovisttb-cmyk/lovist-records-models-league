-- Auditable international cup qualification snapshots from approved model profiles.
-- Group membership is captured here; group draws, group sizes and fixtures are deliberately separate.

create table if not exists public.cup_international_qualification_entries (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.cup_qualification_runs(id) on delete cascade,
  season_id uuid not null references public.seasons(id) on delete cascade,
  cup_type_slug text not null references public.cup_types(slug),
  model_id uuid not null references public.models(id) on delete restrict,
  country_mapping_id uuid not null references public.lrml_country_continent_mappings(id) on delete restrict,
  country_name_snapshot text not null,
  continent_snapshot text not null check (continent_snapshot in ('Africa','Asia','Europe','North America','South America','Oceania')),
  created_at timestamptz not null default now(),
  constraint cup_international_qualification_allowed_cup check (
    cup_type_slug in ('models-nations-cup','models-intercontinental-cup','models-world-cup')
  ),
  unique (run_id, cup_type_slug, model_id)
);

create index if not exists cup_international_qualification_run_cup_idx
  on public.cup_international_qualification_entries(run_id, cup_type_slug);
create index if not exists cup_international_qualification_country_idx
  on public.cup_international_qualification_entries(run_id, country_name_snapshot);
create index if not exists cup_international_qualification_continent_idx
  on public.cup_international_qualification_entries(run_id, continent_snapshot);

alter table public.cup_international_qualification_entries enable row level security;
drop policy if exists "Commissioners read international cup qualification entries"
  on public.cup_international_qualification_entries;
create policy "Commissioners read international cup qualification entries"
  on public.cup_international_qualification_entries for select to authenticated
  using (exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.account_role = 'commissioner'
  ));
revoke all on public.cup_international_qualification_entries from anon, authenticated;
grant select on public.cup_international_qualification_entries to authenticated;

create or replace function public.lrml_generate_international_cup_qualifications(p_run_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog
as $function$
declare
  v_actor uuid := auth.uid();
  v_run public.cup_qualification_runs%rowtype;
  v_eligible_count integer := 0;
  v_unmapped_count integer := 0;
  v_country_count integer := 0;
  v_continent_count integer := 0;
  v_nations_count integer := 0;
  v_intercontinental_count integer := 0;
  v_world_count integer := 0;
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

  select * into v_run
  from public.cup_qualification_runs
  where id = p_run_id
  for update;
  if not found then raise exception 'Qualification snapshot not found'; end if;
  if v_run.status <> 'approved' then
    raise exception 'Approve the season qualification snapshot before generating international cup entries';
  end if;

  select count(*) into v_eligible_count
  from public.models m
  where m.status = 'approved'::public.lrml_model_status
    and m.adult_eligibility_confirmed is true
    and m.eligibility_verified_at is not null;

  if v_eligible_count = 0 then
    raise exception 'No approved models with independently verified adult eligibility are available';
  end if;

  select count(*) into v_unmapped_count
  from public.models m
  left join public.lrml_country_continent_mappings cm
    on cm.country_name_normalized =
       lower(regexp_replace(btrim(coalesce(m.country, '')), '\s+', ' ', 'g'))
       and cm.is_active
  where m.status = 'approved'::public.lrml_model_status
    and m.adult_eligibility_confirmed is true
    and m.eligibility_verified_at is not null
    and (nullif(btrim(m.country), '') is null or cm.id is null);

  if v_unmapped_count > 0 then
    raise exception 'International qualification blocked: % approved eligible model(s) have a blank, inactive or unmapped country. Review the Commissioner country registry and model profiles first.',
      v_unmapped_count;
  end if;

  delete from public.cup_international_qualification_entries
  where run_id = p_run_id;

  -- Nations Cup: each eligible model is assigned to the country group in its profile.
  insert into public.cup_international_qualification_entries
    (run_id, season_id, cup_type_slug, model_id, country_mapping_id,
     country_name_snapshot, continent_snapshot)
  select v_run.id, v_run.season_id, 'models-nations-cup', m.id, cm.id,
         cm.country_name, cm.continent
  from public.models m
  join public.lrml_country_continent_mappings cm
    on cm.country_name_normalized =
       lower(regexp_replace(btrim(m.country), '\s+', ' ', 'g'))
   and cm.is_active
  where m.status = 'approved'::public.lrml_model_status
    and m.adult_eligibility_confirmed is true
    and m.eligibility_verified_at is not null;
  get diagnostics v_nations_count = row_count;

  -- Intercontinental Cup: same geographic-continent group, independent of football confederations.
  insert into public.cup_international_qualification_entries
    (run_id, season_id, cup_type_slug, model_id, country_mapping_id,
     country_name_snapshot, continent_snapshot)
  select v_run.id, v_run.season_id, 'models-intercontinental-cup', m.id, cm.id,
         cm.country_name, cm.continent
  from public.models m
  join public.lrml_country_continent_mappings cm
    on cm.country_name_normalized =
       lower(regexp_replace(btrim(m.country), '\s+', ' ', 'g'))
   and cm.is_active
  where m.status = 'approved'::public.lrml_model_status
    and m.adult_eligibility_confirmed is true
    and m.eligibility_verified_at is not null;
  get diagnostics v_intercontinental_count = row_count;

  -- World Cup: all eligible models worldwide, retaining country/continent provenance.
  insert into public.cup_international_qualification_entries
    (run_id, season_id, cup_type_slug, model_id, country_mapping_id,
     country_name_snapshot, continent_snapshot)
  select v_run.id, v_run.season_id, 'models-world-cup', m.id, cm.id,
         cm.country_name, cm.continent
  from public.models m
  join public.lrml_country_continent_mappings cm
    on cm.country_name_normalized =
       lower(regexp_replace(btrim(m.country), '\s+', ' ', 'g'))
   and cm.is_active
  where m.status = 'approved'::public.lrml_model_status
    and m.adult_eligibility_confirmed is true
    and m.eligibility_verified_at is not null;
  get diagnostics v_world_count = row_count;

  select count(distinct country_name_snapshot), count(distinct continent_snapshot)
    into v_country_count, v_continent_count
  from public.cup_international_qualification_entries
  where run_id = p_run_id and cup_type_slug = 'models-world-cup';

  return jsonb_build_object(
    'run_id', p_run_id,
    'eligible_models', v_eligible_count,
    'nations_cup_entries', v_nations_count,
    'nations_cup_country_groups', (
      select count(distinct country_name_snapshot)
      from public.cup_international_qualification_entries
      where run_id = p_run_id and cup_type_slug = 'models-nations-cup'
    ),
    'intercontinental_cup_entries', v_intercontinental_count,
    'intercontinental_cup_continent_groups', (
      select count(distinct continent_snapshot)
      from public.cup_international_qualification_entries
      where run_id = p_run_id and cup_type_slug = 'models-intercontinental-cup'
    ),
    'world_cup_entries', v_world_count,
    'world_cup_country_count', v_country_count,
    'world_cup_continent_count', v_continent_count,
    'unmapped_models', 0
  );
end;
$function$;

revoke all on function public.lrml_generate_international_cup_qualifications(uuid) from public, anon;
grant execute on function public.lrml_generate_international_cup_qualifications(uuid) to authenticated;
