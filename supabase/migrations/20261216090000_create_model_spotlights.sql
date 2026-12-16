create table if not exists public.model_spotlights (
  id uuid primary key default gen_random_uuid(),
  model_id uuid not null references public.models(id) on delete cascade,
  headline text,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  display_order integer not null default 0,
  is_active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint model_spotlights_valid_window check (starts_at < ends_at),
  constraint model_spotlights_headline_length check (headline is null or char_length(headline) <= 160)
);
create index if not exists model_spotlights_public_window_idx on public.model_spotlights (is_active, starts_at, ends_at, display_order);
alter table public.model_spotlights enable row level security;
grant select on public.model_spotlights to anon, authenticated;
grant insert, update, delete on public.model_spotlights to authenticated;
create policy "Public can read current active model spotlights" on public.model_spotlights for select to anon, authenticated
using (is_active = true and starts_at <= now() and ends_at > now() and exists (
 select 1 from public.models m where m.id = model_spotlights.model_id and m.status = 'approved'::public.lrml_model_status and m.is_public = true and m.adult_eligibility_confirmed = true
));
create policy "Commissioners can read all model spotlights" on public.model_spotlights for select to authenticated
using (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.account_role = 'commissioner'::public.lrml_account_role));
create policy "Commissioners can create model spotlights" on public.model_spotlights for insert to authenticated
with check (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.account_role = 'commissioner'::public.lrml_account_role) and (created_by is null or created_by = (select auth.uid())));
create policy "Commissioners can update model spotlights" on public.model_spotlights for update to authenticated
using (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.account_role = 'commissioner'::public.lrml_account_role))
with check (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.account_role = 'commissioner'::public.lrml_account_role) and (created_by is null or created_by = (select auth.uid())));
create policy "Commissioners can delete model spotlights" on public.model_spotlights for delete to authenticated
using (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.account_role = 'commissioner'::public.lrml_account_role));