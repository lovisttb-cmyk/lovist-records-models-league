-- LRML judge assessment submission: judges may submit or revise only their own
-- assessment for a model assigned to an in-progress fixture.
create or replace function public.lrml_submit_assessment(
  p_fixture_id uuid,
  p_model_id uuid,
  p_photogenic_score numeric,
  p_runway_score numeric,
  p_confidence_score numeric,
  p_creativity_score numeric,
  p_commercial_score numeric,
  p_professionalism_score numeric,
  p_comments text default null
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  v_judge_id uuid;
  v_assessment_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if p_photogenic_score is null or p_runway_score is null
     or p_confidence_score is null or p_creativity_score is null
     or p_commercial_score is null or p_professionalism_score is null then
    raise exception 'All six assessment scores are required';
  end if;

  if p_photogenic_score < 0 or p_photogenic_score > 100
     or p_runway_score < 0 or p_runway_score > 100
     or p_confidence_score < 0 or p_confidence_score > 100
     or p_creativity_score < 0 or p_creativity_score > 100
     or p_commercial_score < 0 or p_commercial_score > 100
     or p_professionalism_score < 0 or p_professionalism_score > 100 then
    raise exception 'Scores must be between 0 and 100';
  end if;

  if p_comments is not null and char_length(p_comments) > 2000 then
    raise exception 'Comments must not exceed 2000 characters';
  end if;

  select j.id into v_judge_id
  from public.judges j
  join public.profiles p on p.id = j.user_id
  where j.user_id = auth.uid()
    and j.is_active = true
    and p.account_role = 'judge'::public.lrml_account_role;

  if v_judge_id is null then
    raise exception 'An active judge account is required';
  end if;

  if not exists (
    select 1 from public.fixtures f
    where f.id = p_fixture_id
      and f.status = 'in_progress'::public.lrml_fixture_status
  ) then
    raise exception 'Assessments can only be submitted for in-progress fixtures';
  end if;

  if not exists (
    select 1 from public.fixture_participants fp
    where fp.fixture_id = p_fixture_id and fp.model_id = p_model_id
  ) then
    raise exception 'The selected model is not registered for this fixture';
  end if;

  insert into public.assessments (
    fixture_id, model_id, judge_id, photogenic_score, runway_score,
    confidence_score, creativity_score, commercial_score,
    professionalism_score, comments, submitted_at
  ) values (
    p_fixture_id, p_model_id, v_judge_id, p_photogenic_score, p_runway_score,
    p_confidence_score, p_creativity_score, p_commercial_score,
    p_professionalism_score, p_comments, pg_catalog.now()
  )
  on conflict (fixture_id, model_id, judge_id) do update set
    photogenic_score = excluded.photogenic_score,
    runway_score = excluded.runway_score,
    confidence_score = excluded.confidence_score,
    creativity_score = excluded.creativity_score,
    commercial_score = excluded.commercial_score,
    professionalism_score = excluded.professionalism_score,
    comments = excluded.comments,
    submitted_at = pg_catalog.now()
  returning id into v_assessment_id;

  return v_assessment_id;
end;
$$;

revoke all on function public.lrml_submit_assessment(uuid, uuid, numeric, numeric, numeric, numeric, numeric, numeric, text) from public, anon;
grant execute on function public.lrml_submit_assessment(uuid, uuid, numeric, numeric, numeric, numeric, numeric, numeric, text) to authenticated;
