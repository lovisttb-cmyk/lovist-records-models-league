-- Commissioner-controlled regulations for each cup edition.
-- All sporting values are entered by LRML; no draw or format assumptions are prefilled.

create table if not exists public.cup_competition_rules (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null unique references public.cup_competitions(id) on delete cascade,
  format_details text not null default '',
  draw_method text not null default '',
  progression_rules text not null default '',
  tie_break_rules text not null default '',
  eligibility_notes text not null default '',
  regulations text not null default '',
  status text not null default 'draft' check (status in ('draft','approved')),
  created_by uuid references auth.users(id) on delete set null,
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status = 'draft' and approved_by is null and approved_at is null)
      or (status = 'approved' and approved_by is not null and approved_at is not null))
);

create index if not exists cup_competition_rules_status_idx
  on public.cup_competition_rules(status, competition_id);

alter table public.cup_competition_rules enable row level security;

create policy "Approved cup regulations and Commissioner drafts are readable"
  on public.cup_competition_rules for select to anon, authenticated
  using (
    status = 'approved'
    or exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.account_role = 'commissioner'
    )
  );

create policy "Commissioners create cup regulation drafts"
  on public.cup_competition_rules for insert to authenticated
  with check (
    status = 'draft'
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.account_role = 'commissioner'
    )
  );

create policy "Commissioners edit cup regulation drafts"
  on public.cup_competition_rules for update to authenticated
  using (
    status = 'draft'
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.account_role = 'commissioner'
    )
  )
  with check (
    status = 'draft'
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.account_role = 'commissioner'
    )
  );

revoke all on public.cup_competition_rules from anon, authenticated;
grant select on public.cup_competition_rules to anon, authenticated;
grant insert (competition_id, format_details, draw_method, progression_rules, tie_break_rules, eligibility_notes, regulations, created_by)
  on public.cup_competition_rules to authenticated;
grant update (format_details, draw_method, progression_rules, tie_break_rules, eligibility_notes, regulations, updated_at)
  on public.cup_competition_rules to authenticated;

create or replace function public.lrml_approve_cup_regulations(p_competition_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog
as $function$
declare
  v_actor uuid := auth.uid();
  v_rule public.cup_competition_rules%rowtype;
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

  select * into v_rule
  from public.cup_competition_rules
  where competition_id = p_competition_id
  for update;

  if not found then
    raise exception 'Save a regulations draft before approval';
  end if;
  if v_rule.status <> 'draft' then
    raise exception 'Only draft cup regulations can be approved';
  end if;
  if pg_catalog.length(pg_catalog.btrim(v_rule.format_details)) = 0
     or pg_catalog.length(pg_catalog.btrim(v_rule.draw_method)) = 0
     or pg_catalog.length(pg_catalog.btrim(v_rule.progression_rules)) = 0
     or pg_catalog.length(pg_catalog.btrim(v_rule.tie_break_rules)) = 0
     or pg_catalog.length(pg_catalog.btrim(v_rule.regulations)) = 0 then
    raise exception 'Complete format, draw, progression, tie-break and full regulations before approval';
  end if;

  update public.cup_competition_rules
  set status = 'approved',
      approved_by = v_actor,
      approved_at = now(),
      updated_at = now()
  where id = v_rule.id;

  return pg_catalog.jsonb_build_object(
    'competition_id', p_competition_id,
    'status', 'approved',
    'approved_at', now()
  );
end;
$function$;

revoke all on function public.lrml_approve_cup_regulations(uuid) from public, anon;
grant execute on function public.lrml_approve_cup_regulations(uuid) to authenticated;
