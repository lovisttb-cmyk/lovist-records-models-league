create table if not exists public.fixture_judge_assignments (
 fixture_id uuid not null references public.fixtures(id) on delete cascade,
 judge_id uuid not null references public.judges(id) on delete cascade,
 assigned_by uuid not null references auth.users(id) on delete restrict,
 assigned_at timestamptz not null default now(),
 primary key(fixture_id,judge_id)
);
alter table public.fixture_judge_assignments enable row level security;
revoke all on table public.fixture_judge_assignments from anon,authenticated;
grant select on table public.fixture_judge_assignments to authenticated;
create policy "Commissioners can read fixture judge assignments" on public.fixture_judge_assignments for select to authenticated
using(exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.account_role='commissioner'));
create policy "Assigned judges can read their own assignments" on public.fixture_judge_assignments for select to authenticated
using(exists(select 1 from public.judges j where j.id=judge_id and j.user_id=(select auth.uid()) and j.is_active));
create or replace function public.lrml_set_fixture_judges(p_fixture_id uuid,p_judge_ids uuid[])
returns jsonb language plpgsql security invoker set search_path=pg_catalog as $$
declare v_user uuid:=auth.uid(); v_status public.lrml_fixture_status; v_count integer;
begin
 if v_user is null then raise exception 'Authentication required'; end if;
 if not exists(select 1 from public.profiles p where p.id=v_user and p.account_role='commissioner') then raise exception 'Commissioner access required'; end if;
 if p_fixture_id is null or p_judge_ids is null then raise exception 'Fixture and judge list are required'; end if;
 if cardinality(p_judge_ids)>20 then raise exception 'A fixture may have at most 20 assigned judges'; end if;
 if cardinality(p_judge_ids)<>(select count(distinct x) from unnest(p_judge_ids) x) then raise exception 'Duplicate judge selections are not allowed'; end if;
 select status into v_status from public.fixtures where id=p_fixture_id for update;
 if not found then raise exception 'Fixture not found'; end if;
 if v_status not in ('scheduled','postponed') then raise exception 'Judges can only be assigned before a fixture starts'; end if;
 select count(*) into v_count from public.judges j join public.profiles p on p.id=j.user_id where j.id=any(p_judge_ids) and j.is_active and p.account_role='judge';
 if v_count<>cardinality(p_judge_ids) then raise exception 'Every selected judge must have an active approved judge account'; end if;
 delete from public.fixture_judge_assignments where fixture_id=p_fixture_id;
 insert into public.fixture_judge_assignments(fixture_id,judge_id,assigned_by) select p_fixture_id,x,v_user from unnest(p_judge_ids) x;
 return jsonb_build_object('fixture_id',p_fixture_id,'assigned_judges',v_count);
end; $$;
revoke all on function public.lrml_set_fixture_judges(uuid,uuid[]) from public,anon;
grant execute on function public.lrml_set_fixture_judges(uuid,uuid[]) to authenticated;