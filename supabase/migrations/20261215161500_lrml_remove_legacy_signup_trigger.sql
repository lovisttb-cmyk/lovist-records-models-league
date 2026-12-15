-- Remove the legacy auth trigger so every new account is created as an applicant
-- by the current registration workflow only.
DROP TRIGGER IF EXISTS lrml_on_auth_user_created ON auth.users;
DROP FUNCTION IF EXISTS private.lrml_handle_new_user();

-- Fail closed: profiles created without an explicit trusted role start as applicants.
ALTER TABLE public.profiles
  ALTER COLUMN account_role SET DEFAULT 'applicant'::public.lrml_account_role;
