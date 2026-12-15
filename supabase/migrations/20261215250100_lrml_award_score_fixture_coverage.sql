-- A model needs at least one assigned judge on every fixture for its score to be final.
create or replace view public.lrml_final_model_judging_scores with (security_invoker=true) as
with mf as (
 select dm.season_id,dm.model_id,count(distinct fp.fixture_id)::int fixture_count,
 count(distinct fp.fixture_id) filter(where f.status='completed')::int completed_fixture_count
 from public.division_memberships dm join public.fixture_participants fp on fp.model_id=dm.model_id
 join public.fixtures f on f.id=fp.fixture_id and f.season_id=dm.season_id group by dm.season_id,dm.model_id
), ex as (
 select mf.*,count(fja.judge_id)::int expected_assessments,
 count(distinct f.id) filter(where fja.judge_id is not null)::int assigned_fixture_count
 from mf join public.fixture_participants fp on fp.model_id=mf.model_id
 join public.fixtures f on f.id=fp.fixture_id and f.season_id=mf.season_id
 left join public.fixture_judge_assignments fja on fja.fixture_id=f.id
 group by mf.season_id,mf.model_id,mf.fixture_count,mf.completed_fixture_count
), sc as (
 select ex.season_id,ex.model_id,ex.fixture_count,ex.completed_fixture_count,ex.expected_assessments,ex.assigned_fixture_count,
 count(a.id)::int submitted_assessments,avg(a.photogenic_score) photogenic_avg,avg(a.runway_score) runway_avg,
 avg(a.confidence_score) confidence_avg,avg(a.creativity_score) creativity_avg,
 avg(a.commercial_score) commercial_avg,avg(a.professionalism_score) professionalism_avg
 from ex join public.fixture_participants fp on fp.model_id=ex.model_id
 join public.fixtures f on f.id=fp.fixture_id and f.season_id=ex.season_id
 join public.fixture_judge_assignments fja on fja.fixture_id=f.id
 left join public.assessments a on a.fixture_id=f.id and a.model_id=ex.model_id and a.judge_id=fja.judge_id
 group by ex.season_id,ex.model_id,ex.fixture_count,ex.completed_fixture_count,ex.expected_assessments,ex.assigned_fixture_count
)
select sc.season_id,sc.model_id,m.public_name,m.gender_category,sc.fixture_count,sc.completed_fixture_count,
sc.expected_assessments,sc.submitted_assessments,sc.photogenic_avg,sc.runway_avg,sc.confidence_avg,sc.creativity_avg,
sc.commercial_avg,sc.professionalism_avg,
(sc.photogenic_avg*.20+sc.runway_avg*.20+sc.confidence_avg*.15+sc.creativity_avg*.15+sc.commercial_avg*.15+sc.professionalism_avg*.15)::numeric(6,2) weighted_score,
(sc.fixture_count>0 and sc.completed_fixture_count=sc.fixture_count and sc.assigned_fixture_count=sc.fixture_count
 and sc.expected_assessments>0 and sc.submitted_assessments=sc.expected_assessments
 and sc.photogenic_avg is not null and sc.runway_avg is not null and sc.confidence_avg is not null
 and sc.creativity_avg is not null and sc.commercial_avg is not null and sc.professionalism_avg is not null) is_final
from sc join public.models m on m.id=sc.model_id
where exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.account_role='commissioner'::public.lrml_account_role);
