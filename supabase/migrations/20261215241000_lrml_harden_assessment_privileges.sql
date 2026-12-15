-- Assessment rows contain judge submissions and must never be directly writable
-- or anonymously readable through the Data API. The validated submission RPC
-- remains the only judge write path.
revoke all on table public.assessments from public, anon, authenticated;
grant select on table public.assessments to authenticated;

comment on table public.assessments is
  'Private judge submissions. Judges may read their own rows, Commissioners may read all rows, and validated submissions are written through lrml_submit_assessment.';
