-- Explicitly remove default table privileges; expose read-only aggregate access only.
revoke all on table public.award_vote_totals from public, anon, authenticated;
grant select on table public.award_vote_totals to anon, authenticated;
