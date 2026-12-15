create table if not exists public.judge_access_reviews (
 id uuid primary key default gen_random_uuid(),
 judge_id uuid not null references public.judges(id) on delete cascade,
 reviewer_id uuid not null references auth.users(id) on delete restrict,
 is_active boolean not null,
 review_notes text,
 created_at timestamptz not null default now(),
 constraint judge_access_reviews_notes_length check (review_notes is null or char_length(review_notes)<=2000)
);
alter table public.judge_access_reviews enable row level security;
revoke all on table public.judges from anon, authenticated;
grant select (id,user_id,is_active,created_at) on public.judges to authenticated;
grant update (is_active) on public.judges to authenticated;
revoke all on table public.judge_access_reviews from anon, authenticated;
grant select, insert on table public.judge_access_reviews to authenticated;
drop policy if exists "Commissioners can read judge records" on public.judges;
create policy "Commissioners can read judge records" on public.judges for select to authenticated
using (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.account_role='commissioner'));
drop policy if exists "Commissioners can update judge access" on public.judges;
create policy "Commissioners can update judge access" on public.judges for update to authenticated
using (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.account_role='commissioner'))
with check (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.account_role='commissioner'));
create policy "Commissioners can read judge access reviews" on public.judge_access_reviews for select to authenticated
using (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.account_role='commissioner'));
create policy "Commissioners can insert judge access reviews" on public.judge_access_reviews for insert to authenticated
with check (reviewer_id=(select auth.uid()) and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.account_role='commissioner'));
create or replace function public.lrml_set_judge_access(p_judge_id uuid,p_is_active boolean,p_review_notes text default null)
returns jsonb language plpgsql security invoker set search_path=pg_catalog as $$
declare v_reviewer uuid:=auth.uid(); v_judge record;
begin
 if v_reviewer is null then raise exception 'Authentication required'; end if;
 if not exists(select 1 from public.profiles p where p.id=v_reviewer and p.account_role='commissioner') then raise exception 'Commissioner access required'; end if;
 if p_judge_id is null or p_is_active is null then raise exception 'Judge and access state are required'; end if;
 if p_review_notes is not null and char_length(p_review_notes)>2000 then raise exception 'Review notes must not exceed 2000 characters'; end if;
 select id,user_id into v_judge from public.judges where id=p_judge_id for update;
 if not found then raise exception 'Judge record not found'; end if;
 if not exists(select 1 from public.profiles p where p.id=v_judge.user_id and p.account_role='judge') then raise exception 'Associated account is not an approved LRML judge'; end if;
 update public.judges set is_active=p_is_active where id=p_judge_id;
 insert into public.judge_access_reviews(judge_id,reviewer_id,is_active,review_notes)
 values(p_judge_id,v_reviewer,p_is_active,nullif(btrim(p_review_notes),''));
 return jsonb_build_object('judge_id',p_judge_id,'is_active',p_is_active);
end; $$;
revoke all on function public.lrml_set_judge_access(uuid,boolean,text) from public,anon;
grant execute on function public.lrml_set_judge_access(uuid,boolean,text) to authenticated;