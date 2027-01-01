-- GradePoint School System — Supabase (PostgreSQL) Production Schema
-- Matches the TypeScript types in src/types/school.ts
-- Run this entire file in your Supabase Dashboard -> SQL Editor -> New Query.

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- 1. Core Identity & Roles (linked to Supabase Auth)
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  full_name text not null default '',
  role text not null default 'learner' check (role in ('admin', 'teacher', 'adviser', 'learner')),
  teacher_id text,
  learner_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.school_meta (
  id text primary key default 'default',
  name text not null,
  division text not null,
  region text not null,
  school_id text not null,
  school_year text not null,
  principal_name text not null default '',
  grading_mode text not null default 'deped_transmuted' check (grading_mode in ('deped_transmuted', 'weighted_raw')),
  attendance_deadline_day int not null default 30,
  attendance_auto_submit boolean not null default true,
  current_week_number int not null default 6,
  updated_at timestamptz not null default now()
);

create table if not exists public.track_configs (
  id text primary key,
  name text not null,
  specializations jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.terms (
  id text primary key check (id in ('T1', 'T2', 'T3')),
  label text not null,
  short_label text not null,
  semester text not null,
  start_date date,
  end_date date,
  description text,
  locked boolean not null default false,
  locked_at timestamptz,
  locked_by text
);

-- ---------------------------------------------------------------------------
-- 2. Faculty, Sections, Subjects & Assignments
-- ---------------------------------------------------------------------------
create table if not exists public.teachers (
  id text primary key,
  name text not null,
  employee_id text not null,
  department text not null default '',
  email text unique not null,
  grade_leader_level text,
  is_shs_coordinator boolean not null default false,
  permissions jsonb not null default '{}'::jsonb,
  avatar_data_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.sections (
  id text primary key,
  name text not null,
  grade_level text not null,
  track text not null,
  specialization text,
  room text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.subjects (
  id text primary key,
  code text unique not null,
  title text not null,
  category text not null check (category in ('Core', 'Applied', 'Specialized')),
  default_weights jsonb not null default '{"WW":25,"PT":50,"QA":25}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.assignments (
  id text primary key,
  section_id text not null references public.sections(id) on delete cascade,
  subject_id text not null references public.subjects(id) on delete cascade,
  teacher_id text not null references public.teachers(id) on delete cascade,
  schedule text not null default '',
  weights jsonb not null default '{"WW":25,"PT":50,"QA":25}'::jsonb,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.advisers (
  id text primary key,
  section_id text not null references public.sections(id) on delete cascade,
  teacher_id text not null references public.teachers(id) on delete cascade,
  assigned_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 3. Learners, Assessments, Scores & Grades
-- ---------------------------------------------------------------------------
create table if not exists public.learners (
  id text primary key,
  lrn text unique not null,
  last_name text not null,
  first_name text not null,
  middle_initial text not null default '',
  gender text not null check (gender in ('Male', 'Female')),
  section_id text not null references public.sections(id) on delete restrict,
  guardian_name text not null default '',
  guardian_relation text not null default '',
  guardian_contact text not null default '',
  portal_username text unique not null,
  portal_pin_hash text not null default '',
  status text not null default 'active' check (status in ('active', 'dropped', 'transferred')),
  avatar_data_url text,
  auth_user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.assessments (
  id text primary key,
  assignment_id text not null references public.assignments(id) on delete cascade,
  term_id text not null references public.terms(id),
  category text not null check (category in ('WW', 'PT', 'QA')),
  title text not null,
  max_score numeric not null check (max_score > 0),
  date date,
  created_at timestamptz not null default now()
);

create table if not exists public.scores (
  assessment_id text not null references public.assessments(id) on delete cascade,
  learner_id text not null references public.learners(id) on delete cascade,
  score numeric,
  updated_at timestamptz not null default now(),
  updated_by text,
  primary key (assessment_id, learner_id)
);

create table if not exists public.posted_grades (
  id text primary key,
  assignment_id text not null references public.assignments(id) on delete cascade,
  term_id text not null references public.terms(id),
  learner_id text not null references public.learners(id) on delete cascade,
  initial_grade numeric not null,
  final_grade numeric not null,
  grading_mode text not null check (grading_mode in ('deped_transmuted', 'weighted_raw')),
  visible_to_learners boolean not null default false,
  posted_at timestamptz not null default now(),
  posted_by_teacher_id text,
  unique (assignment_id, term_id, learner_id)
);

create table if not exists public.grade_approvals (
  id text primary key,
  assignment_id text not null references public.assignments(id) on delete cascade,
  section_id text not null references public.sections(id) on delete cascade,
  subject_id text not null references public.subjects(id) on delete cascade,
  term_id text not null references public.terms(id),
  teacher_id text not null references public.teachers(id) on delete cascade,
  status text not null check (status in ('draft', 'submitted', 'approved', 'returned')),
  submitted_at timestamptz,
  reviewed_by text,
  reviewed_at timestamptz,
  adviser_notes text,
  comments jsonb not null default '[]'::jsonb,
  visible_to_learners boolean not null default false
);

-- ---------------------------------------------------------------------------
-- 4. Attendance, Announcements, Activity Logs & Flexible Modules
-- ---------------------------------------------------------------------------
create table if not exists public.attendance (
  id text primary key,
  assignment_id text not null references public.assignments(id) on delete cascade,
  term_id text not null references public.terms(id),
  date date not null,
  learner_id text not null references public.learners(id) on delete cascade,
  status text not null check (status in ('P', 'L', 'A', 'E')),
  note text,
  unique (assignment_id, date, learner_id)
);

create table if not exists public.attendance_submissions (
  id text primary key,
  section_id text not null references public.sections(id) on delete cascade,
  assignment_id text not null references public.assignments(id) on delete cascade,
  month_key text not null,
  term_id text not null references public.terms(id),
  submitted_by text not null,
  submitted_by_name text not null,
  submitted_at timestamptz not null default now(),
  status text not null check (status in ('submitted', 'verified')),
  auto_submitted boolean not null default false,
  verified_by text,
  verified_at timestamptz,
  remarks text,
  summary jsonb not null default '{}'::jsonb
);

create table if not exists public.announcements (
  id text primary key,
  title text not null,
  body text not null,
  audience text not null check (audience in ('all_learners', 'section', 'all_teachers', 'everyone')),
  section_id text references public.sections(id) on delete cascade,
  author_id text not null,
  author_name text not null,
  author_role text not null,
  pinned boolean not null default false,
  comments_enabled boolean not null default true,
  until_date date,
  comments jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.activity_logs (
  id text primary key,
  actor_id text not null,
  actor_name text not null,
  actor_role text not null,
  action text not null,
  category text not null,
  details text not null,
  term_id text,
  section_id text,
  subject_id text,
  timestamp timestamptz not null default now()
);

-- Flexible storage for auxiliary modules:
-- schedules, holidays, depEdCalendar, dllSubmissions, dllReminders,
-- itlPosts, jdvpRecords, monthlyEnrollments, medicalRequests,
-- anecdotalRecords, behaviorRecords, guidanceReports, notebookEntries,
-- labInventory, signatories, generatedForms, schoolArchives, chatMessages, etc.
create table if not exists public.school_data_slices (
  slice_key text primary key,
  payload jsonb not null default '{}'::jsonb,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 5. Indexes
-- ---------------------------------------------------------------------------
create index if not exists idx_assignments_teacher on public.assignments(teacher_id);
create index if not exists idx_assignments_section on public.assignments(section_id);
create index if not exists idx_learners_section on public.learners(section_id);
create index if not exists idx_assessments_assignment_term on public.assessments(assignment_id, term_id);
create index if not exists idx_scores_learner on public.scores(learner_id);
create index if not exists idx_posted_grades_learner_term on public.posted_grades(learner_id, term_id);
create index if not exists idx_attendance_learner_date on public.attendance(learner_id, date);
create index if not exists idx_logs_timestamp on public.activity_logs(timestamp desc);

-- ---------------------------------------------------------------------------
-- 6. Auth Helpers & Auto-Profile Bootstrap
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(coalesce(new.email, ''));
  v_teacher_id text;
  v_role text := 'learner';
begin
  -- Bootstrapped School Admin (verified email only)
  if v_email = 'deesatorrecampo0518@gmail.com' and new.email_confirmed_at is not null then
    v_role := 'admin';
  else
    select id into v_teacher_id from public.teachers where lower(email) = v_email limit 1;
    if v_teacher_id is not null and new.email_confirmed_at is not null then
      v_role := 'teacher';
    end if;
  end if;

  insert into public.profiles (id, email, full_name, role, teacher_id)
  values (
    new.id,
    v_email,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(v_email, '@', 1)),
    v_role,
    v_teacher_id
  )
  on conflict (id) do update
    set email = excluded.email,
        updated_at = now();

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid();
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.current_user_role() = 'admin', false);
$$;

create or replace function public.is_faculty()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.current_user_role() in ('admin', 'teacher', 'adviser'), false);
$$;

-- ---------------------------------------------------------------------------
-- 7. Row Level Security (RLS)
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.school_meta enable row level security;
alter table public.track_configs enable row level security;
alter table public.terms enable row level security;
alter table public.teachers enable row level security;
alter table public.sections enable row level security;
alter table public.subjects enable row level security;
alter table public.assignments enable row level security;
alter table public.advisers enable row level security;
alter table public.learners enable row level security;
alter table public.assessments enable row level security;
alter table public.scores enable row level security;
alter table public.posted_grades enable row level security;
alter table public.grade_approvals enable row level security;
alter table public.attendance enable row level security;
alter table public.attendance_submissions enable row level security;
alter table public.announcements enable row level security;
alter table public.activity_logs enable row level security;
alter table public.school_data_slices enable row level security;

-- profiles: users read own profile; admin manages all
create policy "profiles_select_own_or_admin" on public.profiles
  for select using (id = auth.uid() or public.is_admin());
create policy "profiles_admin_all" on public.profiles
  for all using (public.is_admin()) with check (public.is_admin());

-- school_meta, track_configs, terms, sections, subjects: authenticated read, admin write
create policy "school_meta_read" on public.school_meta for select using (auth.role() = 'authenticated');
create policy "school_meta_admin" on public.school_meta for all using (public.is_admin()) with check (public.is_admin());

create policy "track_configs_read" on public.track_configs for select using (auth.role() = 'authenticated');
create policy "track_configs_admin" on public.track_configs for all using (public.is_admin()) with check (public.is_admin());

create policy "terms_read" on public.terms for select using (auth.role() = 'authenticated');
create policy "terms_admin" on public.terms for all using (public.is_admin()) with check (public.is_admin());

create policy "sections_read" on public.sections for select using (auth.role() = 'authenticated');
create policy "sections_admin" on public.sections for all using (public.is_admin()) with check (public.is_admin());

create policy "subjects_read" on public.subjects for select using (auth.role() = 'authenticated');
create policy "subjects_admin" on public.subjects for all using (public.is_admin()) with check (public.is_admin());

-- teachers & assignments & advisers: faculty read, admin write
create policy "teachers_faculty_read" on public.teachers for select using (public.is_faculty());
create policy "teachers_admin_write" on public.teachers for all using (public.is_admin()) with check (public.is_admin());

create policy "assignments_faculty_read" on public.assignments for select using (public.is_faculty());
create policy "assignments_admin_write" on public.assignments for all using (public.is_admin()) with check (public.is_admin());

create policy "advisers_faculty_read" on public.advisers for select using (public.is_faculty());
create policy "advisers_admin_write" on public.advisers for all using (public.is_admin()) with check (public.is_admin());

-- learners: faculty manage; learners read only own record
create policy "learners_faculty_all" on public.learners for all using (public.is_faculty()) with check (public.is_faculty());
create policy "learners_select_own" on public.learners for select using (auth_user_id = auth.uid());

-- assessments & scores & attendance & approvals: faculty only
create policy "assessments_faculty_all" on public.assessments for all using (public.is_faculty()) with check (public.is_faculty());
create policy "scores_faculty_all" on public.scores for all using (public.is_faculty()) with check (public.is_faculty());
create policy "grade_approvals_faculty_all" on public.grade_approvals for all using (public.is_faculty()) with check (public.is_faculty());
create policy "attendance_faculty_all" on public.attendance for all using (public.is_faculty()) with check (public.is_faculty());
create policy "attendance_submissions_faculty_all" on public.attendance_submissions for all using (public.is_faculty()) with check (public.is_faculty());

-- attendance: learners read own
create policy "attendance_learner_read_own" on public.attendance
  for select using (
    exists (select 1 from public.learners l where l.id = attendance.learner_id and l.auth_user_id = auth.uid())
  );

-- posted_grades: faculty manage; learners read only own visible grades
create policy "posted_grades_faculty_all" on public.posted_grades for all using (public.is_faculty()) with check (public.is_faculty());
create policy "posted_grades_learner_read_own" on public.posted_grades
  for select using (
    visible_to_learners = true
    and exists (select 1 from public.learners l where l.id = posted_grades.learner_id and l.auth_user_id = auth.uid())
  );

-- announcements: faculty manage; learners read public/all_learners/own section
create policy "announcements_faculty_all" on public.announcements for all using (public.is_faculty()) with check (public.is_faculty());
create policy "announcements_learner_read" on public.announcements
  for select using (
    audience in ('everyone', 'all_learners')
    or (
      audience = 'section'
      and exists (select 1 from public.learners l where l.section_id = announcements.section_id and l.auth_user_id = auth.uid())
    )
  );

-- activity_logs: admin reads all, faculty inserts
create policy "logs_admin_read" on public.activity_logs for select using (public.is_admin());
create policy "logs_faculty_insert" on public.activity_logs for insert with check (public.is_faculty());

-- school_data_slices: faculty only
create policy "slices_faculty_all" on public.school_data_slices for all using (public.is_faculty()) with check (public.is_faculty());

-- ---------------------------------------------------------------------------
-- 8. Initial Seed Metadata (zero prototype users)
-- ---------------------------------------------------------------------------
insert into public.school_meta (id, name, division, region, school_id, school_year)
values ('default', 'Lapasan National High School', 'Cagayan de Oro City', 'Region X', '304118', '2026–2027')
on conflict (id) do nothing;

insert into public.terms (id, label, short_label, semester, locked) values
  ('T1', 'Term 1', 'T1', '1st Semester', false),
  ('T2', 'Term 2', 'T2', '1st Semester', false),
  ('T3', 'Term 3', 'T3', '2nd Semester', false)
on conflict (id) do nothing;

insert into public.track_configs (id, name, specializations) values
  ('academic', 'Academic', '["HUMSS","GAS","STEM","ABM"]'::jsonb),
  ('techpro', 'TechPro', '["CSS / ICT","HE","AFA","IA"]'::jsonb)
on conflict (id) do nothing;
