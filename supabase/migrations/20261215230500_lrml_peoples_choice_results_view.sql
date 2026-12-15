-- Replace the exposed SECURITY DEFINER RPC with a read-only aggregate view.
-- The view deliberately exposes only public model names and vote totals after
-- voting has closed; voter IDs and individual ballot rows remain private.
drop function if exists public.lrml_get_peoples_choice_results(uuid);

create or replace view public.lrml_peoples_choice_results
with (security_barrier = true, security_invoker = false)
as
select
  a.id as award_id,
  m.id as nominee_model_id,
  m.public_name as nominee_name,
  count(v.id)::bigint as vote_count
from public.awards a
join public.models m
  on m.status = 'approved'::public.lrml_model_status
 and m.is_public = true
 and m.eligibility_verified_at is not null
left join public.award_votes v
  on v.award_id = a.id
 and v.nominee_model_id = m.id
where a.award_type = 'peoples_choice'
  and a.status in ('closed'::public.lrml_award_status, 'announced'::public.lrml_award_status)
group by a.id, m.id, m.public_name;

revoke all on public.lrml_peoples_choice_results from public;
grant select on public.lrml_peoples_choice_results to anon, authenticated;

comment on view public.lrml_peoples_choice_results is
  'Public aggregate People''s Choice totals for closed or announced awards only; no voter identity or ballot-level data is exposed.';
