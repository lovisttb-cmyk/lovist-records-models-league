create table if not exists public.model_verification_reviews (
  id uuid primary key default gen_random_uuid(),
  model_id uuid not null references public.models(id) on delete cascade,
  reviewer_id uuid not null references auth.users(id) on delete restrict,
  decision public.lrml_model_status not null,
  eligibility_verified boolean not null default false,
  profile_published boolean not null default false,
  review_notes text,
  created_at timestamptz not null default now(),
  constraint model_verification_reviews_notes_length check (review_notes is null or char_length(review_notes) <= 2000)
);
alter table public.model_verification_reviews enable row level security;
revoke all on table public.model_verification_reviews from anon, authenticated;
grant select, insert on table public.model_verification_reviews to authenticated;
drop policy if exists "Commissioners can read approved model records" on public.models;
create policy "Commissioners can read all model records for review" on public.models for select to authenticated
using (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.account_role = 'commissioner'));
create policy "Commissioners can update model approval fields" on public.models for update to authenticated
using (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.account_role = 'commissioner'))
with check (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.account_role = 'commissioner'));
create policy "Commissioners can read model verification reviews" on public.model_verification_reviews for select to authenticated
using (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.account_role = 'commissioner'));
create policy "Commissioners can insert model verification reviews" on public.model_verification_reviews for insert to authenticated
with check (reviewer_id = (select auth.uid()) and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.account_role = 'commissioner'));
grant update (status, eligibility_verified_at, is_public, updated_at) on public.models to authenticated;
create or replace function public.lrml_review_model(p_model_id uuid,p_status public.lrml_model_status,p_verify_adult boolean,p_publish_profile boolean,p_review_notes text default null)
returns jsonb language plpgsql security invoker set search_path = pg_catalog as $$
declare v_reviewer uuid := auth.uid(); v_model public.models%rowtype;
begin
 if v_reviewer is null then raise exception 'Authentication required'; end if;
 if not exists (select 1 from public.profiles p where p.id=v_reviewer and p.account_role='commissioner') then raise exception 'Commissioner access required'; end if;
 if p_model_id is null or p_status not in ('pending','approved','suspended','withdrawn') then raise exception 'Invalid model review request'; end if;
 if p_review_notes is not null and char_length(p_review_notes)>2000 then raise exception 'Review notes must not exceed 2000 characters'; end if;
 select * into v_model from public.models where id=p_model_id for update;
 if not found then raise exception 'Model profile not found'; end if;
 if p_verify_adult and not v_model.adult_eligibility_confirmed then raise exception 'The model has not confirmed the adult eligibility declaration'; end if;
 if p_status='approved' and not p_verify_adult then raise exception 'Independent adult eligibility verification is required before approval'; end if;
 if p_publish_profile and (p_status<>'approved' or not p_verify_adult) then raise exception 'Only an approved model with verified adult eligibility can be published'; end if;
 update public.models set status=p_status, eligibility_verified_at=case when p_verify_adult then coalesce(eligibility_verified_at,now()) else null end, is_public=p_publish_profile, updated_at=now() where id=p_model_id;
 insert into public.model_verification_reviews(model_id,reviewer_id,decision,eligibility_verified,profile_published,review_notes)
 values(p_model_id,v_reviewer,p_status,p_verify_adult,p_publish_profile,nullif(btrim(p_review_notes),''));
 return jsonb_build_object('model_id',p_model_id,'status',p_status,'eligibility_verified',p_verify_adult,'profile_published',p_publish_profile);
end; $$;
revoke all on function public.lrml_review_model(uuid,public.lrml_model_status,boolean,boolean,text) from public,anon;
grant execute on function public.lrml_review_model(uuid,public.lrml_model_status,boolean,boolean,text) to authenticated;