-- Prevent an award from being announced before a winner has been saved.
create or replace function public.lrml_require_award_winner_before_announcement()
returns trigger language plpgsql security invoker set search_path=public,pg_temp as $$
begin
 if new.status='announced'::public.lrml_award_status and old.status<>'announced'::public.lrml_award_status
 and not exists(select 1 from public.award_results r where r.award_id=new.id) then
  raise exception 'Select and save the award winner before announcing this award';
 end if;
 return new;
end;$$;
revoke all on function public.lrml_require_award_winner_before_announcement() from public,anon,authenticated;
drop trigger if exists lrml_require_award_winner_before_announcement on public.awards;
create trigger lrml_require_award_winner_before_announcement before update of status on public.awards
for each row execute function public.lrml_require_award_winner_before_announcement();
