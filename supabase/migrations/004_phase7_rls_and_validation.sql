-- Phase 7: Row Level Security (RLS) & Server-Side / DB Validation

-- Helper functions for RLS policies
create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid();
$$;

create or replace function public.current_user_is_active()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select is_active from public.profiles where id = auth.uid()), false);
$$;

-- Enable RLS on all core tables
alter table public.profiles enable row level security;
alter table public.tasks enable row level security;
alter table public.task_events enable row level security;

-- Drop existing policies if re-running
drop policy if exists "profiles_select_policy" on public.profiles;
drop policy if exists "profiles_insert_policy" on public.profiles;
drop policy if exists "profiles_update_policy" on public.profiles;

drop policy if exists "tasks_select_policy" on public.tasks;
drop policy if exists "tasks_insert_policy" on public.tasks;
drop policy if exists "tasks_update_policy" on public.tasks;
drop policy if exists "tasks_delete_policy" on public.tasks;

drop policy if exists "task_events_select_policy" on public.task_events;
drop policy if exists "task_events_insert_policy" on public.task_events;

-- PROFILES policies
create policy "profiles_select_policy"
  on public.profiles for select
  to authenticated
  using (
    public.current_user_is_active()
    and (
      public.current_user_role() in ('admin', 'manager')
      or id = auth.uid()
    )
  );

create policy "profiles_insert_policy"
  on public.profiles for insert
  to authenticated
  with check (
    public.current_user_is_active()
    and public.current_user_role() in ('admin', 'manager')
  );

create policy "profiles_update_policy"
  on public.profiles for update
  to authenticated
  using (
    public.current_user_is_active()
    and public.current_user_role() in ('admin', 'manager')
  )
  with check (
    public.current_user_is_active()
    and public.current_user_role() in ('admin', 'manager')
  );

-- TASKS policies
create policy "tasks_select_policy"
  on public.tasks for select
  to authenticated
  using (
    public.current_user_is_active()
    and (
      public.current_user_role() in ('admin', 'manager')
      or assignee_id = auth.uid()
    )
  );

create policy "tasks_insert_policy"
  on public.tasks for insert
  to authenticated
  with check (
    public.current_user_is_active()
    and public.current_user_role() in ('admin', 'manager')
  );

create policy "tasks_update_policy"
  on public.tasks for update
  to authenticated
  using (
    public.current_user_is_active()
    and (
      public.current_user_role() in ('admin', 'manager')
      or assignee_id = auth.uid()
    )
  )
  with check (
    public.current_user_is_active()
    and (
      public.current_user_role() in ('admin', 'manager')
      or assignee_id = auth.uid()
    )
  );

create policy "tasks_delete_policy"
  on public.tasks for delete
  to authenticated
  using (
    public.current_user_is_active()
    and public.current_user_role() in ('admin', 'manager')
  );

-- TASK_EVENTS policies (insert-only; no UPDATE or DELETE policies)
create policy "task_events_select_policy"
  on public.task_events for select
  to authenticated
  using (
    public.current_user_is_active()
    and (
      public.current_user_role() in ('admin', 'manager')
      or exists (
        select 1 from public.tasks t
        where t.id = task_events.task_id
          and t.assignee_id = auth.uid()
      )
    )
  );

create policy "task_events_insert_policy"
  on public.task_events for insert
  to authenticated
  with check (
    public.current_user_is_active()
    and (
      public.current_user_role() in ('admin', 'manager')
      or exists (
        select 1 from public.tasks t
        where t.id = task_events.task_id
          and t.assignee_id = auth.uid()
      )
    )
  );

-- Trigger: enforce task_events immutability (insert-only)
create or replace function public.prevent_task_events_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception 'task_events is immutable and cannot be updated or deleted';
end;
$$;

drop trigger if exists trg_task_events_immutable on public.task_events;
create trigger trg_task_events_immutable
  before update or delete on public.task_events
  for each row
  execute function public.prevent_task_events_mutation();

-- Trigger: validate allowed status values and active assignee on task assignment
create or replace function public.validate_task_write()
returns trigger
language plpgsql
as $$
declare
  assignee_active boolean;
begin
  if new.status not in ('assigned', 'in_progress', 'done') then
    raise exception 'Invalid task status: %', new.status;
  end if;

  if new.assignee_id is not null and (tg_op = 'INSERT' or new.assignee_id is distinct from old.assignee_id) then
    select is_active into assignee_active from public.profiles where id = new.assignee_id;
    if assignee_active is not true then
      raise exception 'Cannot assign task to an inactive or nonexistent employee';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_validate_task_write on public.tasks;
create trigger trg_validate_task_write
  before insert or update on public.tasks
  for each row
  execute function public.validate_task_write();
