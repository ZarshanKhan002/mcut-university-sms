-- ============================================================
-- MCUT University SMS — Functions
-- ============================================================

-- Get the role of the currently authenticated user
create or replace function public.current_role_of()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid();
$$;

-- Is the current user an admin?
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and is_active = true
  );
$$;

-- Auto-update updated_at on row changes (used on many tables later)
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ============================================================
-- Phase 2 — Functions
-- ============================================================

-- Employee number generator: MCUT-T-0001
create sequence if not exists teacher_emp_seq;

create or replace function public.generate_employee_number()
returns text
language plpgsql
as $$
declare
  seq_val bigint;
begin
  seq_val := nextval('teacher_emp_seq');
  return format('MCUT-T-%s', lpad(seq_val::text, 4, '0'));
end;
$$;

-- Helper: does the current teacher own this offering?
create or replace function public.teacher_owns_offering(p_offering_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.course_offerings o
    join public.teachers t on t.id = o.teacher_id
    where o.id = p_offering_id
      and t.profile_id = auth.uid()
  );
$$;

-- Helper: is the current user an active teacher?
create or replace function public.is_teacher()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'teacher' and is_active = true
  );
$$;

-- Helper: is the current user an active student?
create or replace function public.is_student()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'student' and is_active = true
  );
$$;
