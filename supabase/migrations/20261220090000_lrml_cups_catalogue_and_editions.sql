create table if not exists public.cup_types (
 slug text primary key, name text not null unique,
 format text not null check(format in ('knockout','group_stage')),
 qualification_rule text not null, sort_order smallint not null unique check(sort_order between 1 and 10),
 created_at timestamptz not null default now()
);
insert into public.cup_types(slug,name,format,qualification_rule,sort_order) values
('models-league-cup','Model''s League Cup','knockout','All league models across the six divisions.',1),
('models-challenge-cup','Model''s Challenge Cup','knockout','League models and approved non-league/external models.',2),
('models-champions-cup','Model''s Champions Cup','group_stage','Top three models in each league division and winners of all cup competitions.',3),
('models-duel-cup','Model''s Duel Cup','group_stage','Models finishing 4th–6th in each division and runners-up of all cup competitions.',4),
('models-super-cup','Model''s Super Cup','knockout','Winners of the Champions Cup, Duel Cup, Challenge Cup and League Cup.',5),
('models-nations-cup','Model''s Nations Cup','group_stage','Models representing the same country.',6),
('models-intercontinental-cup','Model''s Intercontinental Cup','group_stage','Models representing countries within the same continent.',7),
('models-world-cup','Model''s World Cup','group_stage','Eligible models representing countries throughout the world.',8),
('models-international-proshield','Model''s International Proshield','knockout','Winners of the Nations Cup, Intercontinental Cup and World Cup.',9),
('models-season-raiser-shield','Model''s Season Raiser Shield','knockout','Winners of the Challenge Cup, League Cup and each of the six divisional leagues.',10)
on conflict(slug) do update set name=excluded.name,format=excluded.format,qualification_rule=excluded.qualification_rule,sort_order=excluded.sort_order;
create table if not exists public.cup_competitions (
 id uuid primary key default gen_random_uuid(),
 season_id uuid not null references public.seasons(id) on delete cascade,
 cup_type_slug text not null references public.cup_types(slug) on update cascade,
 status text not null default 'draft' check(status in ('draft','published','registration','in_progress','completed','cancelled')),
 opens_at timestamptz, starts_at timestamptz, ends_at timestamptz,
 created_by uuid references public.profiles(id) on delete set null,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(season_id,cup_type_slug), check(ends_at is null or starts_at is null or ends_at>=starts_at)
);
create index if not exists cup_competitions_season_status_idx on public.cup_competitions(season_id,status);
alter table public.cup_types enable row level security;
alter table public.cup_competitions enable row level security;
create policy "Cup catalogue is publicly readable" on public.cup_types for select to anon,authenticated using(true);
create policy "Published cup editions are publicly readable" on public.cup_competitions for select to anon,authenticated using(status<>'draft' or exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.account_role='commissioner'));
create policy "Commissioners manage cup editions" on public.cup_competitions for all to authenticated using(exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.account_role='commissioner')) with check(exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.account_role='commissioner'));
grant select on public.cup_types to anon,authenticated;
grant select on public.cup_competitions to anon,authenticated;
grant insert,update,delete on public.cup_competitions to authenticated;
