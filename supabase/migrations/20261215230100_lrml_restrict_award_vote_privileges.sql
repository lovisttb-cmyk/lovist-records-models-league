-- Remove broad default table privileges: TRUNCATE and REFERENCES bypass row policies.
revoke all on public.award_votes from anon, authenticated;
grant select, insert on public.award_votes to authenticated;