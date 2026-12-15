-- Commissioner-controlled award result selection and the source metrics for final season scores.
create or replace view public.lrml_final_model_judging_scores with (security_invoker=true) as
with mf as (
 select dm.season_id,dm.model_id,count(distinct fp.fixture_id)::int fixture_count,
 count(distinct fp.fixture_id) filter(where f.status='completed')::int completed_fixture_count
 from public.division_memberships dm join public.fixture_participants fp on fp.model_id=dm.model_id
 join public.fixtures f on f.id=fp.fixture_id and f.season_id=dm.season_id group by dm.season_id,dm.model_id
), ex as (
 select mf.*,count(fja.judge_id)::int expected_assessments
 from mf join public.fixture_participants fp on fp.model_id=mf.model_id
 join public.fixtures f on f.id=fp.fixture_id and f.season_id=mf.season_id
 join public.fixture_judge_assignments fja on fja.fixture_id=f.id
 group by mf.season_id,mf.model_id,mf.fixture_count,mf.completed_fixture_count
), sc as (
 select ex.season_id,ex.model_id,ex.fixture_count,ex.completed_fixture_count,ex.expected_assessments,
 count(a.id)::int submitted_assessments,avg(a.photogenic_score) photogenic_avg,avg(a.runway_score) runway_avg,
 avg(a.confidence_score) confidence_avg,avg(a.creativity_score) creativity_avg,
 avg(a.commercial_score) commercial_avg,avg(a.professionalism_score) professionalism_avg
 from ex join public.fixture_participants fp on fp.model_id=ex.model_id
 join public.fixtures f on f.id=fp.fixture_id and f.season_id=ex.season_id
 join public.fixture_judge_assignments fja on fja.fixture_id=f.id
 left join public.assessments a on a.fixture_id=f.id and a.model_id=ex.model_id and a.judge_id=fja.judge_id
 group by ex.season_id,ex.model_id,ex.fixture_count,ex.completed_fixture_count,ex.expected_assessments
)
select sc.season_id,sc.model_id,m.public_name,m.gender_category,sc.fixture_count,sc.completed_fixture_count,
sc.expected_assessments,sc.submitted_assessments,sc.photogenic_avg,sc.runway_avg,sc.confidence_avg,sc.creativity_avg,
sc.commercial_avg,sc.professionalism_avg,
(sc.photogenic_avg*.20+sc.runway_avg*.20+sc.confidence_avg*.15+sc.creativity_avg*.15+sc.commercial_avg*.15+sc.professionalism_avg*.15)::numeric(6,2) weighted_score,
(sc.fixture_count>0 and sc.completed_fixture_count=sc.fixture_count and sc.expected_assessments>0
 and sc.submitted_assessments=sc.expected_assessments and sc.photogenic_avg is not null and sc.runway_avg is not null
 and sc.confidence_avg is not null and sc.creativity_avg is not null and sc.commercial_avg is not null
 and sc.professionalism_avg is not null) is_final
from sc join public.models m on m.id=sc.model_id
where exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.account_role='commissioner'::public.lrml_account_role);
revoke all on public.lrml_final_model_judging_scores from public,anon;
grant select on public.lrml_final_model_judging_scores to authenticated;

create table public.award_results(
 id uuid primary key default gen_random_uuid(),award_id uuid not null unique references public.awards(id) on delete cascade,
 model_id uuid not null references public.models(id),
 metric_key text not null check(metric_key in('model_of_year','best_male_model','best_female_model','best_runway','most_photogenic','best_commercial','best_creative','most_improved','peoples_choice')),
 score numeric(8,2),vote_count bigint,selection_note text,selected_by uuid not null references public.profiles(id),selected_at timestamptz not null default now(),
 constraint award_results_note_length check(selection_note is null or char_length(selection_note)<=2000)
);
alter table public.award_results enable row level security;
revoke all on public.award_results from public,anon,authenticated;
grant select on public.award_results to anon,authenticated;
grant insert,update,delete on public.award_results to authenticated;
create policy "Commissioners can manage award results" on public.award_results for all to authenticated
using(exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.account_role='commissioner'::public.lrml_account_role))
with check(exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.account_role='commissioner'::public.lrml_account_role));
create policy "Public can read announced award results" on public.award_results for select to anon,authenticated
using(exists(select 1 from public.awards a where a.id=award_results.award_id and a.status='announced'::public.lrml_award_status));

create or replace function public.lrml_select_award_winner(p_award_id uuid,p_model_id uuid,p_metric_key text,p_selection_note text default null)
returns void language plpgsql security invoker set search_path=public,pg_temp as $$
declare v_award public.awards%rowtype;v_score numeric(8,2);v_votes bigint;v_gender text;
begin
 if not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.account_role='commissioner'::public.lrml_account_role) then raise exception 'Commissioner access required';end if;
 if p_selection_note is not null and char_length(p_selection_note)>2000 then raise exception 'Selection note must be 2,000 characters or fewer';end if;
 select * into v_award from public.awards where id=p_award_id for update;
 if not found or v_award.status<>'closed'::public.lrml_award_status then raise exception 'Award must be closed before a winner can be selected';end if;
 if p_metric_key='peoples_choice' then
  if v_award.award_type<>'peoples_choice' then raise exception 'People''s Choice requires a People''s Choice award';end if;
  select vote_count into v_votes from public.award_vote_totals where award_id=p_award_id and nominee_model_id=p_model_id;
  if coalesce(v_votes,0)=0 then raise exception 'The selected model has no eligible votes';end if;
  if v_votes<(select max(vote_count) from public.award_vote_totals where award_id=p_award_id) then raise exception 'Only a model with the highest vote total can be selected';end if;
  if (select count(*) from public.award_vote_totals where award_id=p_award_id and vote_count=v_votes)>1 then raise exception 'People''s Choice is tied; resolve the tie before announcing';end if;
 else
  if v_award.award_type<>'official_judged' then raise exception 'This award requires official judging';end if;
  select gender_category into v_gender from public.models where id=p_model_id;
  select case p_metric_key when 'model_of_year' then weighted_score
   when 'best_male_model' then case when lower(coalesce(v_gender,''))='male' then weighted_score end
   when 'best_female_model' then case when lower(coalesce(v_gender,''))='female' then weighted_score end
   when 'best_runway' then runway_avg when 'most_photogenic' then photogenic_avg
   when 'best_commercial' then commercial_avg when 'best_creative' then creativity_avg else null end
   into v_score from public.lrml_final_model_judging_scores where season_id=v_award.season_id and model_id=p_model_id and is_final;
  if p_metric_key='most_improved' then
   if v_award.season_id is null or p_selection_note is null or length(trim(p_selection_note))=0 then raise exception 'Most Improved requires a season and a documented Commissioner rationale';end if;
   if not exists(select 1 from public.division_memberships where season_id=v_award.season_id and model_id=p_model_id) then raise exception 'Selected model is not registered in this award season';end if;
  elsif v_score is null then raise exception 'The selected model has no final eligible score for this award';end if;
 end if;
 insert into public.award_results(award_id,model_id,metric_key,score,vote_count,selection_note,selected_by)
 values(p_award_id,p_model_id,p_metric_key,v_score,v_votes,nullif(trim(p_selection_note),''),(select auth.uid()))
 on conflict(award_id) do update set model_id=excluded.model_id,metric_key=excluded.metric_key,score=excluded.score,vote_count=excluded.vote_count,selection_note=excluded.selection_note,selected_by=excluded.selected_by,selected_at=now();
end;$$;
revoke all on function public.lrml_select_award_winner(uuid,uuid,text,text) from public,anon;
grant execute on function public.lrml_select_award_winner(uuid,uuid,text,text) to authenticated;
comment on table public.award_results is 'Commissioner-selected LRML award winners. Publicly readable only after the parent award is announced.';
comment on view public.lrml_final_model_judging_scores is 'Commissioner-only final season judging metrics for official award selection.';
