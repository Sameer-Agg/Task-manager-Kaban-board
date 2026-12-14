-- Phase 6: SQL RPC functions for fast Reports & Dashboard aggregations

create or replace function public.get_employee_report(
  p_start_date date,
  p_end_date date
)
returns table (
  employee_id uuid,
  full_name text,
  email text,
  job_title text,
  tasks_assigned bigint,
  tasks_started bigint,
  tasks_completed bigint,
  tasks_overdue bigint,
  completion_rate numeric,
  avg_duration_minutes numeric,
  assigned_count bigint,
  in_progress_count bigint,
  done_count bigint
)
language sql
stable
security definer
set search_path = public
as $$
  select
    p.id as employee_id,
    p.full_name,
    p.email,
    p.job_title,
    count(t.id) as tasks_assigned,
    count(t.id) filter (where t.started_at is not null or t.status in ('in_progress', 'done')) as tasks_started,
    count(t.id) filter (where t.status = 'done') as tasks_completed,
    count(t.id) filter (where t.due_date is not null and t.due_date < current_date and t.status <> 'done') as tasks_overdue,
    coalesce(
      round(
        (count(t.id) filter (where t.status = 'done'))::numeric * 100.0 / nullif(count(t.id), 0),
        1
      ),
      0
    ) as completion_rate,
    round(
      avg(extract(epoch from (t.completed_at - t.started_at)) / 60.0)
      filter (where t.status = 'done' and t.started_at is not null and t.completed_at is not null),
      1
    ) as avg_duration_minutes,
    count(t.id) filter (where t.status = 'assigned') as assigned_count,
    count(t.id) filter (where t.status = 'in_progress') as in_progress_count,
    count(t.id) filter (where t.status = 'done') as done_count
  from public.profiles p
  left join public.tasks t
    on t.assignee_id = p.id
    and t.task_date between p_start_date and p_end_date
  group by p.id, p.full_name, p.email, p.job_title
  order by tasks_assigned desc, p.full_name asc;
$$;

create or replace function public.get_daily_completed_report(
  p_start_date date,
  p_end_date date
)
returns table (
  day date,
  completed_count bigint
)
language sql
stable
security definer
set search_path = public
as $$
  select
    gs::date as day,
    count(t.id) filter (where t.status = 'done') as completed_count
  from generate_series(p_start_date::timestamp, p_end_date::timestamp, interval '1 day') as gs
  left join public.tasks t
    on t.task_date = gs::date
  group by gs::date
  order by gs::date asc;
$$;
