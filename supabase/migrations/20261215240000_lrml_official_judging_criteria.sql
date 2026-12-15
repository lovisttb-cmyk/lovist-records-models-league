-- Official LRML judging standard approved 15 December 2026.
-- The criteria are read-only for all API roles; only migrations may change weights.
create table public.lrml_judging_criteria (
  criterion_key text primary key,
  criterion_name text not null,
  weight numeric(5,2) not null check (weight > 0 and weight <= 100),
  display_order smallint not null unique,
  created_at timestamptz not null default now()
);

insert into public.lrml_judging_criteria (criterion_key, criterion_name, weight, display_order)
values
  ('photogenic_score', 'Photogenic / Posing', 20.00, 1),
  ('runway_score', 'Runway', 20.00, 2),
  ('confidence_score', 'Confidence / Presentation', 15.00, 3),
  ('creativity_score', 'Creativity', 15.00, 4),
  ('commercial_score', 'Commercial Modelling', 15.00, 5),
  ('professionalism_score', 'Professionalism / Discipline', 15.00, 6);

alter table public.lrml_judging_criteria enable row level security;
revoke all on public.lrml_judging_criteria from public, anon, authenticated;
grant select on public.lrml_judging_criteria to anon, authenticated;
create policy "Public can read official LRML judging criteria"
on public.lrml_judging_criteria
for select to anon, authenticated
using (true);

-- Commissioners may review submitted assessments; judges retain their own
-- existing read policy and submission remains RPC-controlled.
grant select on public.assessments to authenticated;
create policy "Commissioners can read all judge assessments"
on public.assessments
for select to authenticated
using (exists (
  select 1 from public.profiles p
  where p.id = (select auth.uid())
    and p.account_role = 'commissioner'::public.lrml_account_role
));

comment on table public.lrml_judging_criteria is
  'Official read-only LRML scoring weights: 20, 20, 15, 15, 15, 15 percent (100 total).';
