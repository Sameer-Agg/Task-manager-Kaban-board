-- Phase 1: TeamBoard Database Schema & Authentication Setup
-- Tables: profiles, tasks, task_events
-- Indexes: tasks(task_date), tasks(assignee_id), tasks(status)

-- Enable pgcrypto for gen_random_uuid() if not already enabled
create extension if not exists "pgcrypto";

-- 1. Profiles table (linked to Supabase auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text not null unique,
  role text not null default 'employee' check (role in ('admin', 'manager', 'employee')),
  job_title text not null default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 2. Tasks table
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) > 0),
  description text,
  assignee_id uuid references public.profiles(id) on delete restrict,
  created_by uuid references public.profiles(id) on delete set null,
  status text not null default 'assigned' check (status in ('assigned', 'in_progress', 'done')),
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high')),
  task_date date not null,
  due_date date,
  position integer not null default 0,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Task Events table (immutable audit log)
create table if not exists public.task_events (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  from_status text check (from_status is null or from_status in ('assigned', 'in_progress', 'done')),
  to_status text not null check (to_status in ('assigned', 'in_progress', 'done')),
  note text,
  created_at timestamptz not null default now()
);

-- Required indexes on tasks
create index if not exists idx_tasks_task_date on public.tasks(task_date);
create index if not exists idx_tasks_assignee_id on public.tasks(assignee_id);
create index if not exists idx_tasks_status on public.tasks(status);

-- Helpful indexes on task_events
create index if not exists idx_task_events_task_id on public.task_events(task_id);
create index if not exists idx_task_events_created_at on public.task_events(created_at);

-- Auto-update updated_at on tasks
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_tasks_updated_at on public.tasks;
create trigger trg_tasks_updated_at
  before update on public.tasks
  for each row
  execute function public.set_updated_at();

-- Automatically create a profile row when a new auth.users row is created.
-- The very first registered user automatically becomes 'admin'.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  user_count integer;
  assigned_role text;
  requested_role text;
begin
  -- Serialize first-user check to prevent race conditions
  lock table public.profiles in share row exclusive mode;

  select count(*) into user_count from public.profiles;

  if user_count = 0 then
    assigned_role := 'admin';
  else
    requested_role := new.raw_user_meta_data->>'role';
    if requested_role in ('admin', 'manager', 'employee') then
      assigned_role := requested_role;
    else
      assigned_role := 'employee';
    end if;
  end if;

  insert into public.profiles (id, full_name, email, role, job_title, is_active)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'), ''), split_part(new.email, '@', 1)),
    new.email,
    assigned_role,
    coalesce(new.raw_user_meta_data->>'job_title', ''),
    true
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();

-- Helper RPC to check if at least one user/admin already exists (used by login/setup UI)
create or replace function public.has_users()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (select 1 from public.profiles);
$$;

grant execute on function public.has_users() to anon, authenticated;
