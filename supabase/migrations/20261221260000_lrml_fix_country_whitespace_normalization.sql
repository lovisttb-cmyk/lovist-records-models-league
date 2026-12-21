-- Correct country-name whitespace normalization for registry/profile matching.
-- Refuse to collapse distinct existing records into one normalized key without review.
do $migration$
begin
  if exists (
    select 1
    from public.lrml_country_continent_mappings
    group by lower(regexp_replace(btrim(country_name), '[[:space:]]+', ' ', 'g'))
    having count(*) > 1
  ) then
    raise exception 'Country registry contains names that become duplicates after whitespace normalization. Review and reconcile those records before applying this migration.';
  end if;
end;
$migration$;

alter table public.lrml_country_continent_mappings
  drop constraint if exists lrml_country_continent_name_unique;

alter table public.lrml_country_continent_mappings
  drop column country_name_normalized;

alter table public.lrml_country_continent_mappings
  add column country_name_normalized text
  generated always as (
    lower(regexp_replace(btrim(country_name), '[[:space:]]+', ' ', 'g'))
  ) stored;

alter table public.lrml_country_continent_mappings
  add constraint lrml_country_continent_name_unique unique (country_name_normalized);

create or replace function public.lrml_commissioner_upsert_country_continent(
  p_country_name text,
  p_continent text,
  p_iso_alpha2 text default null,
  p_is_active boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog
as $function$
declare
  v_actor uuid := auth.uid();
  v_country text := regexp_replace(btrim(coalesce(p_country_name, '')), '[[:space:]]+', ' ', 'g');
  v_continent text := btrim(coalesce(p_continent, ''));
  v_iso text := nullif(upper(btrim(coalesce(p_iso_alpha2, ''))), '');
  v_id uuid;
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
  if v_country = '' or length(v_country) > 100 then
    raise exception 'Enter a country name of 1 to 100 characters';
  end if;
  if v_continent not in ('Africa','Asia','Europe','North America','South America','Oceania') then
    raise exception 'Select one of the six geographic continents';
  end if;
  if v_iso is not null and v_iso !~ '^[A-Z]{2}$' then
    raise exception 'ISO alpha-2 code must contain exactly two letters';
  end if;

  insert into public.lrml_country_continent_mappings
    (country_name, iso_alpha2, continent, is_active, created_by, updated_by)
  values (v_country, v_iso, v_continent, coalesce(p_is_active, true), v_actor, v_actor)
  on conflict (country_name_normalized) do update
    set country_name = excluded.country_name,
        iso_alpha2 = excluded.iso_alpha2,
        continent = excluded.continent,
        is_active = excluded.is_active,
        updated_by = v_actor,
        updated_at = now()
  returning id into v_id;

  return jsonb_build_object(
    'id', v_id,
    'country_name', v_country,
    'continent', v_continent,
    'iso_alpha2', v_iso,
    'is_active', coalesce(p_is_active, true)
  );
end;
$function$;

revoke all on function public.lrml_commissioner_upsert_country_continent(text,text,text,boolean) from public, anon;
grant execute on function public.lrml_commissioner_upsert_country_continent(text,text,text,boolean) to authenticated;
