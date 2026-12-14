-- Add project links array to tasks
alter table public.tasks
  add column if not exists links jsonb not null default '[]'::jsonb;
