-- Calculate Most Improved as the positive gain in final weighted score versus the preceding season with a final score.
create or replace function public.lrml_select_award_winner(p_award_id uuid,p_model_id uuid,p_metric_key text,p_selection_note text default null)
returns void language plpgsql security invoker set search_path=public,pg_temp as $$
declare v_award public.awards%rowtype;v_score numeric;v_max_score numeric;v_tied_count integer;v_votes bigint;v_gender text;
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
  if p_metric_key='most_improved' then
   if v_award.season_id is null then raise exception 'Most Improved requires a season';end if;
   with ranked as (
    select s.model_id,s.season_id,s.weighted_score,
     lag(s.weighted_score) over(partition by s.model_id order by coalesce(se.starts_at,se.created_at),se.created_at) as previous_score
    from public.lrml_final_model_judging_scores s join public.seasons se on se.id=s.season_id where s.is_final
   )
   select weighted_score-previous_score into v_score from ranked where season_id=v_award.season_id and model_id=p_model_id;
   if v_score is null or v_score<=0 then raise exception 'Most Improved requires a positive gain between this season and a preceding comparable season';end if;
   with ranked as (
    select s.model_id,s.season_id,s.weighted_score,
     lag(s.weighted_score) over(partition by s.model_id order by coalesce(se.starts_at,se.created_at),se.created_at) as previous_score
    from public.lrml_final_model_judging_scores s join public.seasons se on se.id=s.season_id where s.is_final
   ), changes as (
    select weighted_score-previous_score as improvement from ranked where season_id=v_award.season_id and previous_score is not null
   )
   select max(improvement),count(*) filter(where improvement=v_score) into v_max_score,v_tied_count from changes;
   if v_score<v_max_score then raise exception 'The selected model does not have the greatest improvement between comparable seasons';end if;
   if v_tied_count>1 then raise exception 'The Most Improved award is tied; resolve the tie before announcing';end if;
  else
   select gender_category into v_gender from public.models where id=p_model_id;
   select case p_metric_key when 'model_of_year' then weighted_score
    when 'best_male_model' then case when lower(coalesce(v_gender,''))='male' then weighted_score end
    when 'best_female_model' then case when lower(coalesce(v_gender,''))='female' then weighted_score end
    when 'best_runway' then runway_avg when 'most_photogenic' then photogenic_avg
    when 'best_commercial' then commercial_avg when 'best_creative' then creativity_avg else null end
   into v_score from public.lrml_final_model_judging_scores where season_id=v_award.season_id and model_id=p_model_id and is_final;
   if v_score is null then raise exception 'The selected model has no final eligible score for this award';end if;
   select max(case p_metric_key when 'model_of_year' then weighted_score
    when 'best_male_model' then case when lower(coalesce(gender_category,''))='male' then weighted_score end
    when 'best_female_model' then case when lower(coalesce(gender_category,''))='female' then weighted_score end
    when 'best_runway' then runway_avg when 'most_photogenic' then photogenic_avg
    when 'best_commercial' then commercial_avg when 'best_creative' then creativity_avg else null end),
    count(*) filter(where case p_metric_key when 'model_of_year' then weighted_score
     when 'best_male_model' then case when lower(coalesce(gender_category,''))='male' then weighted_score end
     when 'best_female_model' then case when lower(coalesce(gender_category,''))='female' then weighted_score end
     when 'best_runway' then runway_avg when 'most_photogenic' then photogenic_avg
     when 'best_commercial' then commercial_avg when 'best_creative' then creativity_avg else null end=v_score)
   into v_max_score,v_tied_count from public.lrml_final_model_judging_scores
   where season_id=v_award.season_id and is_final
    and (p_metric_key<>'best_male_model' or lower(coalesce(gender_category,''))='male')
    and (p_metric_key<>'best_female_model' or lower(coalesce(gender_category,''))='female');
   if v_score<v_max_score then raise exception 'The selected model does not have the highest eligible score for this award';end if;
   if v_tied_count>1 then raise exception 'The award score is tied; resolve the tie before announcing';end if;
  end if;
 end if;
 insert into public.award_results(award_id,model_id,metric_key,score,vote_count,selection_note,selected_by)
 values(p_award_id,p_model_id,p_metric_key,v_score,v_votes,nullif(trim(p_selection_note),''),(select auth.uid()))
 on conflict(award_id) do update set model_id=excluded.model_id,metric_key=excluded.metric_key,score=excluded.score,vote_count=excluded.vote_count,selection_note=excluded.selection_note,selected_by=excluded.selected_by,selected_at=now();
end;$$;
revoke all on function public.lrml_select_award_winner(uuid,uuid,text,text) from public,anon;
grant execute on function public.lrml_select_award_winner(uuid,uuid,text,text) to authenticated;