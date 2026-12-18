-- FPT Kỳ 7 – Kế hoạch học tập: Initial Schema, RLS, Private Storage & Auth Trigger

create extension if not exists pgcrypto;

create schema if not exists private;

-- 1. Profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null default 'Sinh viên FPT',
  student_code text,
  major text not null default 'Kỹ thuật phần mềm',
  semester text not null default 'Kỳ 7',
  timezone text not null default 'Asia/Ho_Chi_Minh',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "profiles_select_own" on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id);

create policy "profiles_insert_own" on public.profiles
  for insert to authenticated
  with check ((select auth.uid()) = id);

create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- 2. Courses
create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  code text not null,
  name text not null,
  english_name text,
  credits integer not null default 3,
  lecturer text,
  passing_total numeric(4,2) not null default 5.00,
  final_exam_min numeric(4,2),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, code)
);

alter table public.courses enable row level security;

create policy "courses_select_own" on public.courses
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "courses_insert_own" on public.courses
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "courses_update_own" on public.courses
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "courses_delete_own" on public.courses
  for delete to authenticated using ((select auth.uid()) = user_id);

-- 3. Roadmap Items (Lộ trình từng môn)
create table if not exists public.roadmap_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  week_number integer not null default 1 check (week_number >= 1 and week_number <= 20),
  sort_order integer not null default 0,
  topic text not null,
  todo text not null default '',
  deliverable text not null default '',
  status text not null default 'pending' check (status in ('pending', 'in_progress', 'done')),
  source text not null default 'syllabus' check (source in ('syllabus', 'lecturer', 'self_study')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.roadmap_items enable row level security;

create policy "roadmap_select_own" on public.roadmap_items
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "roadmap_insert_own" on public.roadmap_items
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "roadmap_update_own" on public.roadmap_items
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "roadmap_delete_own" on public.roadmap_items
  for delete to authenticated using ((select auth.uid()) = user_id);

-- 4. Materials (Học liệu từng môn)
create table if not exists public.materials (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  title text not null,
  material_type text not null default 'link' check (material_type in ('pdf', 'slide', 'link', 'video', 'doc', 'file')),
  url text,
  storage_path text,
  source text not null default 'syllabus' check (source in ('syllabus', 'lecturer', 'self_study')),
  created_at timestamptz not null default now()
);

alter table public.materials enable row level security;

create policy "materials_select_own" on public.materials
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "materials_insert_own" on public.materials
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "materials_update_own" on public.materials
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "materials_delete_own" on public.materials
  for delete to authenticated using ((select auth.uid()) = user_id);

-- 5. Schedule Events (Kế hoạch tuần & Lịch hôm nay)
create table if not exists public.schedule_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id uuid references public.courses(id) on delete set null,
  title text not null,
  event_type text not null check (event_type in ('class', 'self_study', 'deadline', 'exam_prep', 'exam')),
  event_date date,
  start_time text,
  end_time text,
  location text,
  lecturer text,
  description text,
  is_date_tbd boolean not null default false,
  is_sample boolean not null default false,
  status text not null default 'planned' check (status in ('planned', 'done', 'moved')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.schedule_events enable row level security;

create policy "schedule_select_own" on public.schedule_events
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "schedule_insert_own" on public.schedule_events
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "schedule_update_own" on public.schedule_events
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "schedule_delete_own" on public.schedule_events
  for delete to authenticated using ((select auth.uid()) = user_id);

-- 6. Daily Plans (Hôm nay)
create table if not exists public.daily_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_date date not null,
  course_id uuid references public.courses(id) on delete set null,
  goal_title text not null,
  primary_output text not null default '',
  completion_criteria text not null default '',
  estimated_minutes integer not null default 90,
  tasks jsonb not null default '[]'::jsonb,
  status text not null default 'proposed' check (status in ('proposed', 'approved', 'completed')),
  source text not null default 'user' check (source in ('user', 'chatgpt_mcp')),
  quick_note text,
  logged_summary text,
  evidence_url text,
  evidence_storage_path text,
  logged_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, plan_date)
);

alter table public.daily_plans enable row level security;

create policy "daily_plans_select_own" on public.daily_plans
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "daily_plans_insert_own" on public.daily_plans
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "daily_plans_update_own" on public.daily_plans
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "daily_plans_delete_own" on public.daily_plans
  for delete to authenticated using ((select auth.uid()) = user_id);

-- 7. Notes (Ghi chú: Buổi học & Khám phá)
create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  note_type text not null check (note_type in ('session', 'discovery')),
  course_id uuid references public.courses(id) on delete set null,
  daily_plan_id uuid references public.daily_plans(id) on delete set null,
  note_date date not null default current_date,
  title text,
  goal_context text,
  learned text,
  accomplished text,
  blockers text,
  lecturer_notes text,
  self_check_question text,
  self_check_answer text,
  next_step text,
  discovery_url text,
  why_good text,
  how_to_apply text,
  attachment_url text,
  attachment_storage_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.notes enable row level security;

create policy "notes_select_own" on public.notes
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "notes_insert_own" on public.notes
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "notes_update_own" on public.notes
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "notes_delete_own" on public.notes
  for delete to authenticated using ((select auth.uid()) = user_id);

-- 8. Grade Items (Điểm môn học theo syllabus)
create table if not exists public.grade_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  name text not null,
  category text,
  weight numeric(5,2) not null check (weight > 0 and weight <= 100),
  actual_score numeric(4,2) check (actual_score is null or (actual_score >= 0 and actual_score <= 10)),
  simulated_score numeric(4,2) check (simulated_score is null or (simulated_score >= 0 and simulated_score <= 10)),
  min_required numeric(4,2),
  exam_group text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.grade_items enable row level security;

create policy "grade_items_select_own" on public.grade_items
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "grade_items_insert_own" on public.grade_items
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "grade_items_update_own" on public.grade_items
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "grade_items_delete_own" on public.grade_items
  for delete to authenticated using ((select auth.uid()) = user_id);

-- 9. Practice Exams & Attempts (Luyện đề — khởi tạo trống)
create table if not exists public.practice_exams (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  title text not null,
  exam_format text not null check (exam_format in ('pdf', 'image', 'link', 'text')),
  exe_type text check (exe_type is null or exe_type in ('case_study', 'checkpoint', 'pitch_critique')),
  content_text text,
  resource_url text,
  storage_path text,
  answer_key text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.practice_exams enable row level security;

create policy "practice_exams_select_own" on public.practice_exams
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "practice_exams_insert_own" on public.practice_exams
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "practice_exams_update_own" on public.practice_exams
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "practice_exams_delete_own" on public.practice_exams
  for delete to authenticated using ((select auth.uid()) = user_id);

create table if not exists public.practice_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  exam_id uuid not null references public.practice_exams(id) on delete cascade,
  attempt_number integer not null default 1,
  score numeric(4,2) check (score is null or (score >= 0 and score <= 10)),
  duration_minutes integer,
  wrong_questions jsonb not null default '[]'::jsonb,
  weak_topics text[] not null default '{}',
  notes text,
  attempted_at timestamptz not null default now()
);

alter table public.practice_attempts enable row level security;

create policy "practice_attempts_select_own" on public.practice_attempts
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "practice_attempts_insert_own" on public.practice_attempts
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "practice_attempts_update_own" on public.practice_attempts
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "practice_attempts_delete_own" on public.practice_attempts
  for delete to authenticated using ((select auth.uid()) = user_id);

-- 10. MCP Proposals & Audit Logs (Tách tạo đề xuất khỏi áp dụng kế hoạch)
create table if not exists public.mcp_proposals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  proposal_type text not null check (proposal_type in ('daily_plan', 'schedule_update', 'roadmap_update')),
  title text not null,
  summary text,
  payload jsonb not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_by text not null default 'chatgpt_mcp',
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);

alter table public.mcp_proposals enable row level security;

create policy "mcp_proposals_select_own" on public.mcp_proposals
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "mcp_proposals_insert_own" on public.mcp_proposals
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "mcp_proposals_update_own" on public.mcp_proposals
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "mcp_proposals_delete_own" on public.mcp_proposals
  for delete to authenticated using ((select auth.uid()) = user_id);

create table if not exists public.mcp_audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  changes jsonb,
  actor text not null default 'chatgpt_mcp',
  created_at timestamptz not null default now()
);

alter table public.mcp_audit_logs enable row level security;

create policy "mcp_audit_logs_select_own" on public.mcp_audit_logs
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "mcp_audit_logs_insert_own" on public.mcp_audit_logs
  for insert to authenticated with check ((select auth.uid()) = user_id);

-- 11. Private Storage Bucket for Study Documents & Attachments
insert into storage.buckets (id, name, public)
values ('study-docs', 'study-docs', false)
on conflict (id) do update set public = false;

create policy "study_docs_select_own" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'study-docs'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

create policy "study_docs_insert_own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'study-docs'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

create policy "study_docs_update_own" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'study-docs'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  )
  with check (
    bucket_id = 'study-docs'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

create policy "study_docs_delete_own" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'study-docs'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

-- 12. Auth trigger to auto-create profile on signup (in private schema)
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data->>'full_name', split_part(coalesce(new.email, 'Sinh viên'), '@', 1))
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Explicit grants for Data API
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
