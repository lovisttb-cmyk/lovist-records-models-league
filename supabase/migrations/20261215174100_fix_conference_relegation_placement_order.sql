-- Keep incoming relegated models at the top of the Conference Division's next-season seed order.
do $$
declare v_definition text;
begin
  select pg_catalog.pg_get_functiondef(
    'public.lrml_confirm_season_movements(uuid,uuid)'::regprocedure
  ) into v_definition;

  v_definition := pg_catalog.replace(
    v_definition,
    'when pr.movement_type = ''relegation'' then 3',
    'when pr.movement_type = ''relegation'' and destination.sort_order = 6 then 1 when pr.movement_type = ''relegation'' then 3'
  );
  v_definition := pg_catalog.replace(
    v_definition,
    'on pr.season_id = p_source_season_id and pr.model_id = sr.model_id',
    'on pr.season_id = p_source_season_id and pr.model_id = sr.model_id
    left join public.divisions destination on destination.id = case when pr.id is not null then pr.to_division_id else sr.source_division_id end'
  );

  if v_definition not like '%destination.sort_order = 6 then 1%' then
    raise exception 'Could not safely update Conference Division placement ordering';
  end if;
  execute v_definition;
end;
$$;
