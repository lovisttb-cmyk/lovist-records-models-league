-- Commissioner-managed geographical country registry for international cup pathways.
-- Countries are grouped by geographic continent, not football confederation.
create table if not exists public.lrml_country_continent_mappings (
  id uuid primary key default gen_random_uuid(),
  country_name text not null,
  country_name_normalized text generated always as (lower(regexp_replace(btrim(country_name), '\\s+', ' ', 'g'))) stored,
  iso_alpha2 char(2),
  continent text not null check (continent in ('Africa','Asia','Europe','North America','South America','Oceania')),
  is_active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint lrml_country_continent_country_name_check check (btrim(country_name) <> '' and length(country_name) <= 100),
  constraint lrml_country_continent_iso_check check (iso_alpha2 is null or iso_alpha2 ~ '^[A-Z]{2}$'),
  constraint lrml_country_continent_name_unique unique (country_name_normalized)
);

create index if not exists lrml_country_continent_active_idx
  on public.lrml_country_continent_mappings(continent, country_name)
  where is_active;

alter table public.lrml_country_continent_mappings enable row level security;
drop policy if exists "Country continent mappings are publicly readable" on public.lrml_country_continent_mappings;
create policy "Country continent mappings are publicly readable"
  on public.lrml_country_continent_mappings for select to anon, authenticated using (is_active or exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.account_role = 'commissioner'
  ));

revoke all on public.lrml_country_continent_mappings from anon, authenticated;
grant select on public.lrml_country_continent_mappings to anon, authenticated;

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
  v_country text := regexp_replace(btrim(coalesce(p_country_name, '')), '\\s+', ' ', 'g');
  v_continent text := btrim(coalesce(p_continent, ''));
  v_iso text := nullif(upper(btrim(coalesce(p_iso_alpha2, ''))), '');
  v_id uuid;
begin
  if v_actor is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles p where p.id = v_actor and p.account_role = 'commissioner') then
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

  return jsonb_build_object('id', v_id, 'country_name', v_country,
    'continent', v_continent, 'iso_alpha2', v_iso, 'is_active', coalesce(p_is_active, true));
end;
$function$;

revoke all on function public.lrml_commissioner_upsert_country_continent(text,text,text,boolean) from public, anon;
grant execute on function public.lrml_commissioner_upsert_country_continent(text,text,text,boolean) to authenticated;
