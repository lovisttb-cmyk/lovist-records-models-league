-- Enforce one ISO alpha-2 code per country mapping at the database layer.
-- The Commissioner UI also validates this, but the unique index protects
-- against concurrent requests and writes made outside that interface.

do $migration$
begin
  if exists (
    select 1
    from public.lrml_country_continent_mappings
    where iso_alpha2 is not null
    group by upper(btrim(iso_alpha2))
    having count(*) > 1
  ) then
    raise exception 'Duplicate ISO alpha-2 codes exist in lrml_country_continent_mappings. Resolve the duplicate country records before applying this migration.';
  end if;
end;
$migration$;

create unique index if not exists lrml_country_continent_iso_alpha2_unique
  on public.lrml_country_continent_mappings (upper(btrim(iso_alpha2)))
  where iso_alpha2 is not null;
