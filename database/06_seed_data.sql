-- ============================================================
-- MCUT University SMS — Seed: promote one user to admin
-- IMPORTANT: Replace the email below with the email you created
-- in Supabase Dashboard → Authentication → Users
-- ============================================================

update public.profiles
set role = 'admin'
where email = 'admin@mcut.edu.pk';

-- Verify:
-- select id, email, role, is_active from public.profiles;
