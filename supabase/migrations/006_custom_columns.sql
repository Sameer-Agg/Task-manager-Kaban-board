-- Phase 11: Custom Kanban Columns & Reordering

create table if not exists public.board_columns (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  label text not null,
  color text not null default '#6366f1',
  position integer not null default 0,
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);

-- Seed default 3 columns if not present
insert into public.board_columns (key, label, color, position, is_default)
values
  ('assigned', 'Assigned', '#94a3b8', 0, true),
  ('in_progress', 'In Progress', '#f59e0b', 1, true),
  ('done', 'Done', '#10b981', 2, true)
on conflict (key) do nothing;

-- Relax hardcoded 3-status CHECK constraints so custom columns work
alter table public.tasks drop constraint if exists tasks_status_check;
alter table public.task_events drop constraint if exists task_events_from_status_check;
alter table public.task_events drop constraint if exists task_events_to_status_check;

-- Update task write trigger to validate against board_columns
create or replace function public.validate_task_write()
returns trigger
language plpgsql
as $$
declare
  assignee_active boolean;
  col_exists boolean;
begin
  select exists (select 1 from public.board_columns where key = new.status) into col_exists;
  if not col_exists then
    raise exception 'Invalid task status/column: %', new.status;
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
