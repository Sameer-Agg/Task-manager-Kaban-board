import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import type { Profile, Task, TaskEvent } from '@/types/database';

export interface TimelineEntry {
  id: string;
  task_id: string;
  task_title: string;
  from_status: TaskEvent['from_status'];
  to_status: TaskEvent['to_status'];
  note: string | null;
  created_at: string;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { searchParams } = new URL(request.url);
    const date = searchParams.get('date');

    const supabase = createAdminClient();

    const [{ data: employee, error: empErr }, { data: empTasks, error: tasksErr }] =
      await Promise.all([
        supabase.from('profiles').select('id, full_name, job_title, role').eq('id', id).single(),
        supabase.from('tasks').select('id, title').eq('assignee_id', id),
      ]);

    if (empErr || !employee) {
      return NextResponse.json({ error: 'Employee not found.' }, { status: 404 });
    }
    if (tasksErr) {
      return NextResponse.json({ error: tasksErr.message }, { status: 500 });
    }

    const taskList = (empTasks ?? []) as Pick<Task, 'id' | 'title'>[];
    const taskTitleMap = new Map<string, string>();
    for (const t of taskList) {
      taskTitleMap.set(t.id, t.title);
    }

    const taskIds = taskList.map((t) => t.id);

    let eventsQuery = supabase
      .from('task_events')
      .select('*')
      .order('created_at', { ascending: true });

    if (taskIds.length > 0) {
      eventsQuery = eventsQuery.or(`actor_id.eq.${id},task_id.in.(${taskIds.join(',')})`);
    } else {
      eventsQuery = eventsQuery.eq('actor_id', id);
    }

    if (date) {
      eventsQuery = eventsQuery
        .gte('created_at', `${date}T00:00:00.000Z`)
        .lte('created_at', `${date}T23:59:59.999Z`);
    }

    const { data: events, error: eventsErr } = await eventsQuery;
    if (eventsErr) {
      return NextResponse.json({ error: eventsErr.message }, { status: 500 });
    }

    const rawEvents = (events ?? []) as TaskEvent[];
    const missingTaskIds = Array.from(
      new Set(rawEvents.map((e) => e.task_id).filter((tid) => !taskTitleMap.has(tid)))
    );

    if (missingTaskIds.length > 0) {
      const { data: extraTasks } = await supabase
        .from('tasks')
        .select('id, title')
        .in('id', missingTaskIds);
      for (const t of extraTasks ?? []) {
        taskTitleMap.set(t.id, t.title);
      }
    }

    const timeline: TimelineEntry[] = rawEvents.map((ev) => ({
      id: ev.id,
      task_id: ev.task_id,
      task_title: taskTitleMap.get(ev.task_id) ?? 'Untitled task',
      from_status: ev.from_status,
      to_status: ev.to_status,
      note: ev.note,
      created_at: ev.created_at,
    }));

    return NextResponse.json({
      employee: employee as Pick<Profile, 'id' | 'full_name' | 'job_title' | 'role'>,
      timeline,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load employee timeline.' },
      { status: 500 }
    );
  }
}
