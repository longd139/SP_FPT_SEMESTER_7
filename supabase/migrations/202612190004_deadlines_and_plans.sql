-- Hệ thống quản lý Deadline & Lập kế hoạch nhiều giai đoạn với ChatGPT

create table if not exists public.deadlines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id uuid references public.courses(id) on delete set null,
  title text not null,
  description text not null default '',
  expected_output text not null default '',
  due_at timestamptz not null,
  rubric text not null default '',
  reference_materials text not null default '',
  completed_part text not null default '',
  estimated_total_minutes integer check (estimated_total_minutes is null or estimated_total_minutes > 0),
  planning_prefs jsonb not null default '{}'::jsonb,
  status text not null default 'open' check (status in ('open', 'completed')),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists deadlines_user_due_idx on public.deadlines(user_id, status, due_at);

alter table public.deadlines enable row level security;

drop policy if exists "deadlines_select_own" on public.deadlines;
create policy "deadlines_select_own" on public.deadlines
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "deadlines_insert_own" on public.deadlines;
create policy "deadlines_insert_own" on public.deadlines
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "deadlines_update_own" on public.deadlines;
create policy "deadlines_update_own" on public.deadlines
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "deadlines_delete_own" on public.deadlines;
create policy "deadlines_delete_own" on public.deadlines
  for delete to authenticated using ((select auth.uid()) = user_id);

create table if not exists public.deadline_phases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  deadline_id uuid not null references public.deadlines(id) on delete cascade,
  phase_order integer not null default 1 check (phase_order >= 1),
  title text not null,
  goal text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists deadline_phases_deadline_idx on public.deadline_phases(deadline_id, phase_order);

alter table public.deadline_phases enable row level security;

drop policy if exists "deadline_phases_all_own" on public.deadline_phases;
create policy "deadline_phases_all_own" on public.deadline_phases
  for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create table if not exists public.deadline_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  deadline_id uuid not null references public.deadlines(id) on delete cascade,
  phase_id uuid not null references public.deadline_phases(id) on delete cascade,
  task_order integer not null default 1 check (task_order >= 1),
  title text not null,
  goal text not null default '',
  expected_output text not null default '',
  completion_criteria text not null default '',
  estimated_minutes integer not null default 60 check (estimated_minutes > 0),
  depends_on_task_ids jsonb not null default '[]'::jsonb,
  status text not null default 'pending' check (status in ('pending', 'in_progress', 'done')),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists deadline_tasks_deadline_idx on public.deadline_tasks(deadline_id, task_order);

alter table public.deadline_tasks enable row level security;

drop policy if exists "deadline_tasks_all_own" on public.deadline_tasks;
create policy "deadline_tasks_all_own" on public.deadline_tasks
  for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create table if not exists public.deadline_plan_drafts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  deadline_id uuid not null references public.deadlines(id) on delete cascade,
  draft_payload jsonb not null,
  status text not null default 'draft' check (status in ('draft', 'applied', 'discarded')),
  apply_idempotency_key text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists deadline_plan_drafts_deadline_idx on public.deadline_plan_drafts(deadline_id, status);

alter table public.deadline_plan_drafts enable row level security;

drop policy if exists "deadline_plan_drafts_all_own" on public.deadline_plan_drafts;
create policy "deadline_plan_drafts_all_own" on public.deadline_plan_drafts
  for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

alter table public.schedule_events
  add column if not exists deadline_id uuid references public.deadlines(id) on delete set null,
  add column if not exists deadline_task_id uuid references public.deadline_tasks(id) on delete set null,
  add column if not exists client_session_key text unique;
