-- Prevent self-service changes to privileged LRML account roles.
-- Members may update only their own non-privileged contact/profile fields.
REVOKE INSERT, UPDATE, DELETE ON TABLE public.profiles FROM anon, authenticated;
GRANT UPDATE (display_name, contact_email, contact_phone) ON TABLE public.profiles TO authenticated;
