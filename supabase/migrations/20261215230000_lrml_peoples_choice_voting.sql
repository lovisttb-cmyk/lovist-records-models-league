-- People's Choice public voting and privacy-safe published results.
-- Officially judged awards remain outside the voting workflow.

-- The awards table had overly broad anon table grants. Public users only need
-- to read awards already exposed by the existing public SELECT policy.
revoke all on table public.awards from anon;
grant select on table public.awards to anon;

-- Voting remains authenticated-account-only and relies on the existing
-- award_votes RLS policy and UNIQUE (award_id, voter_id) constraint.
revoke all on table public.award_votes from anon;
grant select, insert on table public.award_votes to authenticated;

create or replace function public.lrml_get_peoples_choice_results(p_award_id uuid)
returns table (
  nominee_model_id uuid,
  nominee_name text,
  vote_count bigint
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    m.id,
    m.public_name,
    count(v.id)::bigint
  from public.awards a
  join public.models m
    on m.status = 'approved'::public.lrml_model_status
   and m.is_public = true
   and m.eligibility_verified_at is not null
  left join public.award_votes v
    on v.award_id = a.id
   and v.nominee_model_id = m.id
  where a.id = p_award_id
    and a.award_type = 'peoples_choice'
    and a.status in ('closed'::public.lrml_award_status, 'announced'::public.lrml_award_status)
  group by m.id, m.public_name
  order by count(v.id) desc, m.public_name asc;
$$;

revoke all on function public.lrml_get_peoples_choice_results(uuid) from public;
revoke all on function public.lrml_get_peoples_choice_results(uuid) from anon;
grant execute on function public.lrml_get_peoples_choice_results(uuid) to anon, authenticated;

comment on function public.lrml_get_peoples_choice_results(uuid) is
  'Returns aggregate People''s Choice totals only after voting closes; never exposes voter identities.';
