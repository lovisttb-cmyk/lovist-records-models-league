-- Support true in-place edits for Commissioner-managed country mappings.
-- Existing records are never silently merged or reassigned.
create or replace function public.lrml_commissioner_update_country_continent(
  p_country_id uuid,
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
  v_updated_id uuid;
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
  if p_country_id is null then
    raise exception 'Select a country record to update';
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
  if not exists (
    select 1 from public.lrml_country_continent_mappings c where c.id = p_country_id
  ) then
    raise exception 'The country mapping no longer exists. Refresh the registry and try again.';
  end if;
  if exists (
    select 1 from public.lrml_country_continent_mappings c
    where c.id <> p_country_id
      and c.country_name_normalized = lower(regexp_replace(btrim(v_country), '[[:space:]]+', ' ', 'g'))
  ) then
    raise exception 'Another country mapping already uses that normalized country name.';
  end if;
  if v_iso is not null and exists (
    select 1 from public.lrml_country_continent_mappings c
    where c.id <> p_country_id and upper(btrim(c.iso_alpha2::text)) = v_iso
  ) then
    raise exception 'That ISO alpha-2 code is already assigned to another country mapping.';
  end if;

  update public.lrml_country_continent_mappings
  set country_name = v_country,
      iso_alpha2 = v_iso,
      continent = v_continent,
      is_active = coalesce(p_is_active, true),
      updated_by = v_actor,
      updated_at = now()
  where id = p_country_id
  returning id into v_updated_id;

  return jsonb_build_object(
    'id', v_updated_id,
    'country_name', v_country,
    'continent', v_continent,
    'iso_alpha2', v_iso,
    'is_active', coalesce(p_is_active, true)
  );
end;
$function$;

revoke all on function public.lrml_commissioner_update_country_continent(uuid,text,text,text,boolean) from public, anon;
grant execute on function public.lrml_commissioner_update_country_continent(uuid,text,text,text,boolean) to authenticated;
