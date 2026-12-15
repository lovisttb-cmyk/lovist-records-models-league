-- Separate People's Choice voting from official judged awards.
alter table public.awards
  add column award_type text not null default 'official_judged'
  check (award_type in ('official_judged', 'peoples_choice'));

-- Votes are private at voter level. Authenticated users can see only their own vote;
-- Commissioners can inspect the tally. No one can edit or delete a submitted vote.
drop policy if exists "Voters can read their own votes" on public.award_votes;
create policy "Voters can read their own votes"
on public.award_votes for select to authenticated
using ((select auth.uid()) = voter_id);

create policy "Commissioners can read award votes"
on public.award_votes for select to authenticated
using (exists (
  select 1 from public.profiles p
  where p.id = (select auth.uid())
    and p.account_role = 'commissioner'::public.lrml_account_role
));

create policy "Eligible members can cast People's Choice votes"
on public.award_votes for insert to authenticated
with check (
  voter_id = (select auth.uid())
  and exists (
    select 1 from public.awards a
    where a.id = award_id
      and a.award_type = 'peoples_choice'
      and a.status = 'open'::public.lrml_award_status
      and (a.opens_at is null or a.opens_at <= now())
      and (a.closes_at is null or a.closes_at > now())
  )
  and exists (
    select 1 from public.models m
    where m.id = nominee_model_id
      and m.status = 'approved'::public.lrml_model_status
      and m.is_public = true
      and m.eligibility_verified_at is not null
  )
);

alter table public.award_votes enable row level security;
revoke all on public.award_votes from anon;
revoke update, delete on public.award_votes from authenticated;
grant select, insert on public.award_votes to authenticated;
