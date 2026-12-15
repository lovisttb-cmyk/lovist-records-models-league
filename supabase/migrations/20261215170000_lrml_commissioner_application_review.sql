-- Secure Commissioner-only registration application review.
-- The function is SECURITY DEFINER so it can perform the multi-table approval
-- atomically despite the protected profile-role column grants. It performs an
-- explicit database-backed Commissioner check on every invocation.

create policy "Commissioners can review registration applications"
on public.registration_applications
for select
to authenticated
using (
  exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.account_role = 'commissioner'::public.lrml_account_role
  )
);

create or replace function public.lrml_review_registration_application(
  p_application_id uuid,
  p_decision text,
  p_review_notes text default null
)
returns void
language plpgsql
security definer
set search_path = pg_catalog
as $function$
declare
  v_actor uuid := auth.uid();
  v_application public.registration_applications%rowtype;
  v_role public.lrml_account_role;
begin
  if v_actor is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.profiles p
    where p.id = v_actor
      and p.account_role = 'commissioner'::public.lrml_account_role
  ) then
    raise exception 'Commissioner permission required' using errcode = '42501';
  end if;

  if p_decision not in ('approve', 'reject') then
    raise exception 'Decision must be approve or reject' using errcode = '22023';
  end if;

  if p_review_notes is not null and length(p_review_notes) > 2000 then
    raise exception 'Review notes must be 2000 characters or fewer' using errcode = '22023';
  end if;

  select * into v_application
  from public.registration_applications
  where id = p_application_id
  for update;

  if not found then
    raise exception 'Application not found' using errcode = 'P0002';
  end if;

  if v_application.status <> 'pending' then
    raise exception 'Only pending applications can be reviewed' using errcode = '55000';
  end if;

  if v_application.user_id = v_actor then
    raise exception 'Commissioners cannot review their own applications' using errcode = '42501';
  end if;

  if p_decision = 'reject' then
    update public.registration_applications
    set status = 'rejected',
        reviewed_by = v_actor,
        reviewed_at = pg_catalog.now(),
        review_notes = p_review_notes,
        updated_at = pg_catalog.now()
    where id = p_application_id;
    return;
  end if;

  if v_application.requested_account_type = 'model' then
    if v_application.adult_eligibility_confirmed is not true then
      raise exception 'Model applicants must confirm they are at least 18' using errcode = '23514';
    end if;
    v_role := 'model'::public.lrml_account_role;
    insert into public.models (user_id, public_name, adult_eligibility_confirmed, status, is_public)
    values (v_application.user_id, v_application.full_name, true, 'pending'::public.lrml_model_status, false);
  elsif v_application.requested_account_type = 'judge' then
    v_role := 'judge'::public.lrml_account_role;
    insert into public.judges (user_id, is_active)
    values (v_application.user_id, false);
  elsif v_application.requested_account_type = 'staff' then
    v_role := 'league_staff'::public.lrml_account_role;
  else
    raise exception 'Unsupported application type' using errcode = '22023';
  end if;

  update public.profiles
  set account_role = v_role,
      updated_at = pg_catalog.now()
  where id = v_application.user_id;

  update public.registration_applications
  set status = 'approved',
      reviewed_by = v_actor,
      reviewed_at = pg_catalog.now(),
      review_notes = p_review_notes,
      updated_at = pg_catalog.now()
  where id = p_application_id;
end;
$function$;

revoke all on function public.lrml_review_registration_application(uuid, text, text) from public, anon;
grant execute on function public.lrml_review_registration_application(uuid, text, text) to authenticated;
