-- Commissioner-only season administration.
-- Public season reads remain limited to non-draft seasons.

create policy "Commissioners can read all seasons"
on public.seasons
for select
to authenticated
using (
  exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.account_role = 'commissioner'::public.lrml_account_role
  )
);

create or replace function public.lrml_save_season(
  p_season_id uuid,
  p_name text,
  p_status text,
  p_registration_opens_at timestamptz,
  p_registration_closes_at timestamptz,
  p_starts_at timestamptz,
  p_ends_at timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog
as $function$
declare
  v_actor uuid := auth.uid();
  v_season_id uuid;
  v_status public.lrml_season_status;
  v_name text := pg_catalog.btrim(p_name);
begin
  if v_actor is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.profiles p
    where p.id = v_actor
      and p.account_role = 'commissioner'::public.lrml_account_role
  ) then
    raise exception 'Commissioner permission required' using errcode = '42501';
  end if;

  if v_name is null or pg_catalog.char_length(v_name) < 3 or pg_catalog.char_length(v_name) > 120 then
    raise exception 'Season name must be between 3 and 120 characters' using errcode = '22023';
  end if;

  begin
    v_status := p_status::public.lrml_season_status;
  exception when invalid_text_representation then
    raise exception 'Invalid season status' using errcode = '22023';
  end;

  if p_registration_opens_at is not null and p_registration_closes_at is not null
     and p_registration_closes_at < p_registration_opens_at then
    raise exception 'Registration closing time must be after opening time' using errcode = '22023';
  end if;

  if p_starts_at is not null and p_ends_at is not null and p_ends_at < p_starts_at then
    raise exception 'Season end must be after season start' using errcode = '22023';
  end if;

  if p_registration_closes_at is not null and p_starts_at is not null
     and p_registration_closes_at > p_starts_at then
    raise exception 'Registration must close before the season starts' using errcode = '22023';
  end if;

  if v_status = 'registration'::public.lrml_season_status
     and (p_registration_opens_at is null or p_registration_closes_at is null) then
    raise exception 'Set both registration dates before opening registration' using errcode = '22023';
  end if;

  if v_status = 'active'::public.lrml_season_status and p_starts_at is null then
    raise exception 'Set a season start date before making the season active' using errcode = '22023';
  end if;

  if v_status in ('completed'::public.lrml_season_status, 'archived'::public.lrml_season_status)
     and p_ends_at is null then
    raise exception 'Set a season end date before completing or archiving it' using errcode = '22023';
  end if;

  if p_season_id is null then
    insert into public.seasons (
      name, status, registration_opens_at, registration_closes_at, starts_at, ends_at
    ) values (
      v_name, v_status, p_registration_opens_at, p_registration_closes_at, p_starts_at, p_ends_at
    )
    returning id into v_season_id;
  else
    update public.seasons
    set name = v_name,
        status = v_status,
        registration_opens_at = p_registration_opens_at,
        registration_closes_at = p_registration_closes_at,
        starts_at = p_starts_at,
        ends_at = p_ends_at
    where id = p_season_id
    returning id into v_season_id;

    if v_season_id is null then
      raise exception 'Season not found' using errcode = 'P0002';
    end if;
  end if;

  return v_season_id;
end;
$function$;

revoke all on function public.lrml_save_season(uuid, text, text, timestamptz, timestamptz, timestamptz, timestamptz) from public, anon;
grant execute on function public.lrml_save_season(uuid, text, text, timestamptz, timestamptz, timestamptz, timestamptz) to authenticated;
