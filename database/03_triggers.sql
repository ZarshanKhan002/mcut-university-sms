-- ============================================================
-- MCUT University SMS — Triggers
-- ============================================================

-- 1. Auto-create profile on new auth user
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, role, full_name, email)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'role', 'student'),
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    new.email
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 2. Prevent role self-escalation and protect sensitive fields
create or replace function public.guard_profile_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- If role is changing, only admins may do it
  if new.role is distinct from old.role and not public.is_admin() then
    raise exception 'Only administrators may change a user role';
  end if;
  -- If is_active is changing, only admins may do it
  if new.is_active is distinct from old.is_active and not public.is_admin() then
    raise exception 'Only administrators may change account activation';
  end if;
  return new;
end;
$$;

drop trigger if exists guard_profile_update on public.profiles;
create trigger guard_profile_update
  before update on public.profiles
  for each row execute function public.guard_profile_update();

-- 3. Auto update updated_at
drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();


-- ============================================================
-- Phase 2 — Triggers
-- ============================================================

-- Auto employee number if not provided
create or replace function public.assign_employee_number()
returns trigger
language plpgsql
as $$
begin
  if new.employee_number is null or new.employee_number = '' then
    new.employee_number := public.generate_employee_number();
  end if;
  return new;
end;
$$;

drop trigger if exists trg_teachers_emp_number on public.teachers;
create trigger trg_teachers_emp_number
  before insert on public.teachers
  for each row execute function public.assign_employee_number();

-- updated_at triggers
drop trigger if exists trg_departments_updated_at on public.departments;
create trigger trg_departments_updated_at
  before update on public.departments
  for each row execute function public.set_updated_at();

drop trigger if exists trg_terms_updated_at on public.academic_terms;
create trigger trg_terms_updated_at
  before update on public.academic_terms
  for each row execute function public.set_updated_at();

drop trigger if exists trg_teachers_updated_at on public.teachers;
create trigger trg_teachers_updated_at
  before update on public.teachers
  for each row execute function public.set_updated_at();

drop trigger if exists trg_courses_updated_at on public.courses;
create trigger trg_courses_updated_at
  before update on public.courses
  for each row execute function public.set_updated_at();

drop trigger if exists trg_offerings_updated_at on public.course_offerings;
create trigger trg_offerings_updated_at
  before update on public.course_offerings
  for each row execute function public.set_updated_at();

-- Only one current term at a time
create or replace function public.enforce_single_current_term()
returns trigger
language plpgsql
as $$
begin
  if new.is_current then
    update public.academic_terms
    set is_current = false
    where is_current = true and id <> new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_terms_single_current on public.academic_terms;
create trigger trg_terms_single_current
  before insert or update of is_current on public.academic_terms
  for each row execute function public.enforce_single_current_term();
