-- Commissioner-confirmed end-of-season movement and next-season placements.
create policy "Commissioners can read all promotion records"
on public.promotions for select to authenticated
using (
  exists (select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.account_role = 'commissioner'::public.lrml_account_role)
);

create policy "Commissioners can insert promotion records"
on public.promotions for insert to authenticated
with check (
  exists (select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.account_role = 'commissioner'::public.lrml_account_role)
);

create policy "Commissioners can update promotion records"
on public.promotions for update to authenticated
using (
  exists (select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.account_role = 'commissioner'::public.lrml_account_role)
)
with check (
  exists (select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.account_role = 'commissioner'::public.lrml_account_role)
);

grant select, insert, update on public.promotions to authenticated;

create or replace function public.lrml_confirm_season_movements(
  p_source_season_id uuid,
  p_next_season_id uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = pg_catalog
as $$
declare
  v_source_status public.lrml_season_status;
  v_next_status public.lrml_season_status;
  v_divisions integer;
  v_memberships integer;
  v_standings integer;
  v_fixtures integer;
  v_result_rows integer;
  v_movement_rows integer;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if not exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.account_role = 'commissioner'::public.lrml_account_role
  ) then raise exception 'Commissioner access required'; end if;
  if p_source_season_id is null or p_next_season_id is null or p_source_season_id = p_next_season_id then
    raise exception 'Select two different seasons';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_source_season_id::text || ':' || p_next_season_id::text, 0)
  );

  select s.status into v_source_status from public.seasons s where s.id = p_source_season_id for update;
  if not found then raise exception 'Completed source season not found'; end if;
  select s.status into v_next_status from public.seasons s where s.id = p_next_season_id for update;
  if not found then raise exception 'Next season not found'; end if;
  if v_source_status <> 'completed'::public.lrml_season_status then
    raise exception 'The source season must be completed before movements can be confirmed';
  end if;
  if v_next_status not in ('draft'::public.lrml_season_status, 'registration'::public.lrml_season_status) then
    raise exception 'The next season must be in draft or registration status';
  end if;
  if exists (select 1 from public.division_memberships dm where dm.season_id = p_next_season_id) then
    raise exception 'The next season already has division assignments; movement confirmation requires an empty next-season register';
  end if;
  if exists (select 1 from public.promotions pr where pr.season_id = p_source_season_id) then
    raise exception 'Movements have already been recorded for this source season';
  end if;

  select count(*) into v_divisions from public.divisions;
  if v_divisions <> 6 then raise exception 'The LRML competition must contain exactly six divisions'; end if;
  select count(*) into v_memberships from public.division_memberships dm where dm.season_id = p_source_season_id;
  if v_memberships <> 60 then raise exception 'The source season must contain exactly 60 assigned models'; end if;
  if exists (
    select 1 from public.divisions d
    left join public.division_memberships dm on dm.division_id = d.id and dm.season_id = p_source_season_id
    group by d.id having count(dm.id) <> 10
  ) then raise exception 'Every division must contain exactly 10 models'; end if;

  select count(*) into v_standings from public.league_standings ls where ls.season_id = p_source_season_id;
  if v_standings <> 60 then raise exception 'Final standings must contain all 60 models'; end if;
  if exists (
    select 1 from public.division_memberships dm
    left join public.league_standings ls on ls.season_id=dm.season_id and ls.division_id=dm.division_id and ls.model_id=dm.model_id
    where dm.season_id=p_source_season_id and ls.id is null
  ) then raise exception 'A model is missing its final league standing'; end if;

  select count(*) into v_fixtures from public.fixtures f where f.season_id = p_source_season_id;
  if v_fixtures <> 540 then raise exception 'The source season must have all 540 league fixtures'; end if;
  if exists (
    select 1 from public.fixtures f
    where f.season_id=p_source_season_id and f.status <> 'completed'::public.lrml_fixture_status
  ) then raise exception 'Every source-season fixture must be completed before promotion and relegation'; end if;
  select count(*) into v_result_rows
  from public.results r join public.fixtures f on f.id=r.fixture_id
  where f.season_id=p_source_season_id and r.is_final=true and r.published_at is not null and r.score is not null;
  if v_result_rows <> 1080 then raise exception 'All 540 fixtures must have two published official final scores'; end if;

  if exists (
    with ranked as (
      select d.sort_order,
        rank() over (partition by d.id order by ls.points desc,(ls.score_for-ls.score_against) desc,ls.score_for desc) as top_rank,
        rank() over (partition by d.id order by ls.points asc,(ls.score_for-ls.score_against) asc,ls.score_for asc) as bottom_rank
      from public.league_standings ls join public.divisions d on d.id=ls.division_id
      where ls.season_id=p_source_season_id
    )
    select 1 from ranked group by sort_order
    having (sort_order>1 and count(*) filter(where top_rank<=2)<>2)
        or (sort_order<6 and count(*) filter(where bottom_rank<=2)<>2)
  ) then
    raise exception 'A tie crosses a promotion or relegation cutoff. Resolve the tie under Commissioner review before confirming movements.';
  end if;

  with ranked as (
    select d.id as division_id,d.sort_order,ls.model_id,
      rank() over(partition by d.id order by ls.points desc,(ls.score_for-ls.score_against) desc,ls.score_for desc) as top_rank,
      rank() over(partition by d.id order by ls.points asc,(ls.score_for-ls.score_against) asc,ls.score_for asc) as bottom_rank
    from public.league_standings ls join public.divisions d on d.id=ls.division_id
    where ls.season_id=p_source_season_id
  )
  insert into public.promotions(season_id,model_id,from_division_id,to_division_id,movement_type,confirmed_at)
  select p_source_season_id,r.model_id,r.division_id,destination.id,
    case when r.top_rank<=2 then 'promotion' else 'relegation' end,pg_catalog.now()
  from ranked r join public.divisions destination
    on destination.sort_order=r.sort_order+case when r.top_rank<=2 then -1 else 1 end
  where (r.sort_order>1 and r.top_rank<=2) or (r.sort_order<6 and r.bottom_rank<=2);

  get diagnostics v_movement_rows=row_count;
  if v_movement_rows<>20 then raise exception 'Expected 20 confirmed movements, found %',v_movement_rows; end if;

  with source_ranked as (
    select dm.model_id,dm.division_id as source_division_id,d.sort_order as source_order,
      rank() over(partition by d.id order by ls.points desc,(ls.score_for-ls.score_against) desc,ls.score_for desc) as top_rank,
      rank() over(partition by d.id order by ls.points asc,(ls.score_for-ls.score_against) asc,ls.score_for asc) as bottom_rank
    from public.division_memberships dm
    join public.divisions d on d.id=dm.division_id
    join public.league_standings ls on ls.season_id=dm.season_id and ls.division_id=dm.division_id and ls.model_id=dm.model_id
    where dm.season_id=p_source_season_id
  ),
  destinations as (
    select sr.model_id,
      case when pr.id is not null then pr.to_division_id else sr.source_division_id end as destination_division_id,
      case when pr.movement_type='promotion' then 1 when pr.movement_type='relegation' then 3 else 2 end as movement_order,
      case when pr.movement_type='relegation' then sr.bottom_rank else sr.top_rank end as source_rank
    from source_ranked sr
    left join public.promotions pr on pr.season_id=p_source_season_id and pr.model_id=sr.model_id
  ),
  numbered as (
    select model_id,destination_division_id,
      row_number() over(partition by destination_division_id order by movement_order,source_rank,model_id)::smallint as new_placement_rank
    from destinations
  )
  insert into public.division_memberships(season_id,division_id,model_id,placement_rank)
  select p_next_season_id,destination_division_id,model_id,new_placement_rank from numbered;

  return pg_catalog.jsonb_build_object(
    'source_season_id',p_source_season_id,'next_season_id',p_next_season_id,
    'movements_confirmed',v_movement_rows,'next_season_memberships_created',60,
    'ranking_order','points, score difference, scores for','status','confirmed'
  );
end;
$$;

revoke all on function public.lrml_confirm_season_movements(uuid,uuid) from public;
revoke all on function public.lrml_confirm_season_movements(uuid,uuid) from anon;
grant execute on function public.lrml_confirm_season_movements(uuid,uuid) to authenticated;
