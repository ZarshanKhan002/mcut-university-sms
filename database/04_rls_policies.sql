-- ============================================================
-- MCUT University SMS — RLS Policies: Profiles
-- ============================================================

alter table public.profiles enable row level security;

-- SELECT: users see own profile; admins see all
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
  on public.profiles for select
  to authenticated
  using (id = auth.uid() or public.is_admin());

-- INSERT: only service role (auth trigger uses security definer); no direct inserts
-- (no policy = no access for anon/authenticated direct inserts)

-- UPDATE: users can update own profile (non-guarded fields); admins can update any
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

-- DELETE: only admins
drop policy if exists "profiles_delete_admin" on public.profiles;
create policy "profiles_delete_admin"
  on public.profiles for delete
  to authenticated
  using (public.is_admin());

-- ============================================================
-- Phase 2 — RLS Policies
-- ============================================================

-- ---------- departments ----------
alter table public.departments enable row level security;

drop policy if exists "departments_select_all_auth" on public.departments;
create policy "departments_select_all_auth"
  on public.departments for select
  to authenticated
  using (true);  -- all authenticated users can view departments

drop policy if exists "departments_admin_write" on public.departments;
create policy "departments_admin_write"
  on public.departments for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------- academic_terms ----------
alter table public.academic_terms enable row level security;

drop policy if exists "terms_select_all_auth" on public.academic_terms;
create policy "terms_select_all_auth"
  on public.academic_terms for select
  to authenticated
  using (true);

drop policy if exists "terms_admin_write" on public.academic_terms;
create policy "terms_admin_write"
  on public.academic_terms for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------- teachers ----------
alter table public.teachers enable row level security;

drop policy if exists "teachers_select" on public.teachers;
create policy "teachers_select"
  on public.teachers for select
  to authenticated
  using (
    public.is_admin()
    or profile_id = auth.uid()
    or public.is_teacher() or public.is_student()  -- public directory info
  );

drop policy if exists "teachers_admin_write" on public.teachers;
create policy "teachers_admin_write"
  on public.teachers for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Teacher can update own non-sensitive fields
drop policy if exists "teachers_self_update" on public.teachers;
create policy "teachers_self_update"
  on public.teachers for update
  to authenticated
  using (profile_id = auth.uid())
  with check (profile_id = auth.uid());

-- ---------- courses ----------
alter table public.courses enable row level security;

drop policy if exists "courses_select_all_auth" on public.courses;
create policy "courses_select_all_auth"
  on public.courses for select
  to authenticated
  using (true);

drop policy if exists "courses_admin_write" on public.courses;
create policy "courses_admin_write"
  on public.courses for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------- course_offerings ----------
alter table public.course_offerings enable row level security;

drop policy if exists "offerings_select" on public.course_offerings;
create policy "offerings_select"
  on public.course_offerings for select
  to authenticated
  using (
    public.is_admin()
    or public.teacher_owns_offering(id)
    or public.is_student()
  );

drop policy if exists "offerings_admin_write" on public.course_offerings;
create policy "offerings_admin_write"
  on public.course_offerings for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());
