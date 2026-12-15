-- Maintain public-safe aggregate totals without exposing ballot rows or
-- placing a SECURITY DEFINER view/function in the exposed public schema.
drop view if exists public.lrml_peoples_choice_results;

create table if not exists public.award_vote_totals (
  award_id uuid not null references public.awards(id) on delete cascade,
  nominee_model_id uuid not null references public.models(id) on delete cascade,
  vote_count bigint not null default 0 check (vote_count >= 0),
  primary key (award_id, nominee_model_id)
);

alter table public.award_vote_totals enable row level security;
revoke all on public.award_vote_totals from public;
grant select on public.award_vote_totals to anon, authenticated;

create policy "Public can read closed People's Choice totals"
on public.award_vote_totals
for select
to anon, authenticated
using (exists (
  select 1 from public.awards a
  where a.id = award_vote_totals.award_id
    and a.award_type = 'peoples_choice'
    and a.status in ('closed'::public.lrml_award_status, 'announced'::public.lrml_award_status)
));

-- Backfill any ballots that may have been cast before this tally table existed.
insert into public.award_vote_totals (award_id, nominee_model_id, vote_count)
select award_id, nominee_model_id, count(*)::bigint
from public.award_votes
group by award_id, nominee_model_id
on conflict (award_id, nominee_model_id)
do update set vote_count = excluded.vote_count;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create or replace function private.lrml_increment_award_vote_total()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.award_vote_totals (award_id, nominee_model_id, vote_count)
  values (new.award_id, new.nominee_model_id, 1)
  on conflict (award_id, nominee_model_id)
  do update set vote_count = public.award_vote_totals.vote_count + 1;
  return new;
end;
$$;

revoke all on function private.lrml_increment_award_vote_total() from public, anon, authenticated;

drop trigger if exists lrml_increment_award_vote_total on public.award_votes;
create trigger lrml_increment_award_vote_total
after insert on public.award_votes
for each row execute function private.lrml_increment_award_vote_total();

comment on table public.award_vote_totals is
  'Public-safe aggregate People''s Choice totals. Individual ballots and voter identities remain private.';
