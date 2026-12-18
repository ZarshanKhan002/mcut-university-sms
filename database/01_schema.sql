-- ============================================================
-- MCUT University SMS — Schema: Profiles
-- Run this in Supabase SQL Editor
-- ============================================================

create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  role        text not null check (role in ('admin','teacher','student')),
  full_name   text not null,
  email       text not null unique,
  phone       text,
  photo_path  text,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists idx_profiles_role on public.profiles(role);
create index if not exists idx_profiles_email on public.profiles(email);

-- ============================================================
-- Phase 2 — University Structure tables
-- ============================================================

create table if not exists public.departments (
  id              uuid primary key default gen_random_uuid(),
  code            text not null unique,
  name            text not null,
  description     text,
  head_teacher_id uuid,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create table if not exists public.academic_terms (
  id            uuid primary key default gen_random_uuid(),
  academic_year int not null check (academic_year between 2000 and 2100),
  semester      int not null check (semester in (1,2,3)),
  start_date    date not null,
  end_date      date not null,
  is_current    boolean not null default false,
  status        text not null default 'planned'
                check (status in ('planned','active','closed')),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (academic_year, semester),
  check (end_date > start_date)
);

create table if not exists public.teachers (
  id              uuid primary key default gen_random_uuid(),
  profile_id      uuid unique references public.profiles(id) on delete set null,
  employee_number text not null unique,
  first_name      text not null,
  last_name       text not null,
  department_id   uuid references public.departments(id) on delete restrict,
  designation     text,
  phone           text,
  photo_path      text,
  status          text not null default 'active'
                  check (status in ('active','inactive','archived')),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

-- Now add the FK from departments.head_teacher_id
alter table public.departments
  drop constraint if exists departments_head_teacher_fk;
alter table public.departments
  add constraint departments_head_teacher_fk
  foreign key (head_teacher_id) references public.teachers(id) on delete set null;

create table if not exists public.courses (
  id            uuid primary key default gen_random_uuid(),
  code          text not null unique,
  title         text not null,
  credit_hours  int not null check (credit_hours > 0 and credit_hours <= 12),
  department_id uuid not null references public.departments(id) on delete restrict,
  description   text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table if not exists public.course_offerings (
  id          uuid primary key default gen_random_uuid(),
  course_id   uuid not null references public.courses(id) on delete restrict,
  term_id     uuid not null references public.academic_terms(id) on delete restrict,
  section     text not null default 'A',
  teacher_id  uuid references public.teachers(id) on delete set null,
  capacity    int check (capacity is null or capacity > 0),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (course_id, term_id, section)
);

create index if not exists idx_departments_code on public.departments(code);
create index if not exists idx_teachers_employee on public.teachers(employee_number);
create index if not exists idx_teachers_department on public.teachers(department_id);
create index if not exists idx_courses_code on public.courses(code);
create index if not exists idx_courses_department on public.courses(department_id);
create index if not exists idx_offerings_course on public.course_offerings(course_id);
create index if not exists idx_offerings_term on public.course_offerings(term_id);
create index if not exists idx_offerings_teacher on public.course_offerings(teacher_id);
