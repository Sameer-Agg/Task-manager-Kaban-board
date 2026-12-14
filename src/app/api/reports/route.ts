import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import type { TaskEvent } from '@/types/database';

export interface EmployeeReportRow {
  employee_id: string;
  full_name: string;
  email: string;
  job_title: string;
  tasks_assigned: number;
  tasks_started: number;
  tasks_completed: number;
  tasks_overdue: number;
  completion_rate: number;
  avg_duration_minutes: number | null;
  assigned_count: number;
  in_progress_count: number;
  done_count: number;
}

export interface DailyCompletedRow {
  day: string;
  completed_count: number;
}

export interface ActivityLogRow {
  id: string;
  task_id: string;
  task_title: string;
  actor_id: string | null;
  actor_name: string;
  assignee_id: string | null;
  from_status: string | null;
  to_status: string;
  note: string | null;
  created_at: string;
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const start = searchParams.get('start');
    const end = searchParams.get('end');

    if (!start || !end) {
      return NextResponse.json(
        { error: 'start and end date query params are required (YYYY-MM-DD).' },
        { status: 400 }
      );
    }

    const supabase = createAdminClient();

    const [
      { data: empRows, error: empErr },
      { data: dailyRows, error: dailyErr },
      { data: events, error: eventsErr },
    ] = await Promise.all([
      supabase.rpc('get_employee_report', {
        p_start_date: start,
        p_end_date: end,
      }),
      supabase.rpc('get_daily_completed_report', {
        p_start_date: start,
        p_end_date: end,
      }),
      supabase
        .from('task_events')
        .select('*')
        .gte('created_at', `${start}T00:00:00.000Z`)
        .lte('created_at', `${end}T23:59:59.999Z`)
        .order('created_at', { ascending: false }),
    ]);

    if (empErr) {
      return NextResponse.json({ error: empErr.message }, { status: 500 });
    }
    if (dailyErr) {
      return NextResponse.json({ error: dailyErr.message }, { status: 500 });
    }
    if (eventsErr) {
      return NextResponse.json({ error: eventsErr.message }, { status: 500 });
    }

    const rawEvents = (events ?? []) as TaskEvent[];
    const taskIds = Array.from(new Set(rawEvents.map((e) => e.task_id)));

    const taskMap = new Map<string, { title: string; assignee_id: string | null }>();
    const profileMap = new Map<string, string>();

    if (taskIds.length > 0) {
      const { data: tasks } = await supabase
        .from('tasks')
        .select('id, title, assignee_id')
        .in('id', taskIds);
      for (const t of tasks ?? []) {
        taskMap.set(t.id, { title: t.title, assignee_id: t.assignee_id });
      }
    }

    const profileIds = Array.from(
      new Set([
        ...rawEvents.map((e) => e.actor_id).filter((id): id is string => Boolean(id)),
        ...Array.from(taskMap.values())
          .map((t) => t.assignee_id)
          .filter((id): id is string => Boolean(id)),
      ])
    );

    if (profileIds.length > 0) {
      const { data: actors } = await supabase
        .from('profiles')
        .select('id, full_name')
        .in('id', profileIds);
      for (const a of actors ?? []) {
        profileMap.set(a.id, a.full_name);
      }
    }

    const activityLog: ActivityLogRow[] = rawEvents
      .filter((ev) => {
        const taskInfo = taskMap.get(ev.task_id);
        return Boolean(taskInfo?.assignee_id || ev.actor_id);
      })
      .map((ev) => {
        const taskInfo = taskMap.get(ev.task_id);
        const employeeId = taskInfo?.assignee_id ?? ev.actor_id;
        return {
          id: ev.id,
          task_id: ev.task_id,
          task_title: taskInfo?.title ?? 'Deleted task',
          actor_id: ev.actor_id,
          actor_name: employeeId ? profileMap.get(employeeId) ?? 'Employee' : 'Employee',
          assignee_id: taskInfo?.assignee_id ?? null,
          from_status: ev.from_status,
          to_status: ev.to_status,
          note: ev.note,
          created_at: ev.created_at,
        };
      });

    const employeeStats: EmployeeReportRow[] = ((empRows ?? []) as Record<string, unknown>[]).map(
      (r) => ({
        employee_id: String(r.employee_id),
        full_name: String(r.full_name ?? ''),
        email: String(r.email ?? ''),
        job_title: String(r.job_title ?? ''),
        tasks_assigned: Number(r.tasks_assigned ?? 0),
        tasks_started: Number(r.tasks_started ?? 0),
        tasks_completed: Number(r.tasks_completed ?? 0),
        tasks_overdue: Number(r.tasks_overdue ?? 0),
        completion_rate: Number(r.completion_rate ?? 0),
        avg_duration_minutes:
          r.avg_duration_minutes !== null && r.avg_duration_minutes !== undefined
            ? Number(r.avg_duration_minutes)
            : null,
        assigned_count: Number(r.assigned_count ?? 0),
        in_progress_count: Number(r.in_progress_count ?? 0),
        done_count: Number(r.done_count ?? 0),
      })
    );

    const dailyCompleted: DailyCompletedRow[] = ((dailyRows ?? []) as Record<string, unknown>[]).map(
      (r) => ({
        day: String(r.day).slice(0, 10),
        completed_count: Number(r.completed_count ?? 0),
      })
    );

    return NextResponse.json({ employeeStats, dailyCompleted, activityLog });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load reports.' },
      { status: 500 }
    );
  }
}
