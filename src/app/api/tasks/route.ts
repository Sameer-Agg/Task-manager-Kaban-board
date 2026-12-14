import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { validateActorRole } from '@/lib/security';
import type { Profile, Task, TaskPriority } from '@/types/database';

const VALID_PRIORITIES: TaskPriority[] = ['low', 'medium', 'high'];
const PLACEHOLDER_ID = '00000000-0000-0000-0000-000000000000';

export interface TaskWithAssignee extends Task {
  assignee: Pick<Profile, 'id' | 'full_name' | 'email' | 'role' | 'job_title'> | null;
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const assigneeId = searchParams.get('assignee_id');

    const supabase = createAdminClient();
    let tasksQuery = supabase
      .from('tasks')
      .select('*')
      .order('position', { ascending: true })
      .order('created_at', { ascending: true });

    if (assigneeId) {
      tasksQuery = tasksQuery.eq('assignee_id', assigneeId);
    }

    const [{ data: tasks, error: tasksErr }, { data: profiles, error: profilesErr }] =
      await Promise.all([
        tasksQuery,
        supabase
          .from('profiles')
          .select('id, full_name, email, role, job_title, is_active')
          .order('full_name', { ascending: true }),
      ]);

    if (tasksErr) {
      return NextResponse.json({ error: tasksErr.message }, { status: 500 });
    }
    if (profilesErr) {
      return NextResponse.json({ error: profilesErr.message }, { status: 500 });
    }

    const profileMap = new Map<
      string,
      Pick<Profile, 'id' | 'full_name' | 'email' | 'role' | 'job_title'>
    >();
    for (const p of profiles ?? []) {
      profileMap.set(p.id, {
        id: p.id,
        full_name: p.full_name,
        email: p.email,
        role: p.role,
        job_title: p.job_title,
      });
    }

    const enriched: TaskWithAssignee[] = ((tasks ?? []) as Task[]).map((t) => ({
      ...t,
      assignee: t.assignee_id ? profileMap.get(t.assignee_id) ?? null : null,
    }));

    return NextResponse.json({ tasks: enriched });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load tasks.' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      title?: string;
      description?: string | null;
      links?: string[];
      assignee_ids?: string[];
      priority?: string;
      task_date?: string;
      due_date?: string | null;
      actor_id?: string | null;
    };

    const title = body.title?.trim() ?? '';
    const description = body.description?.trim() || null;
    const links = Array.isArray(body.links)
      ? body.links.map((l) => l.trim()).filter(Boolean)
      : [];
    const priority = (body.priority ?? 'medium') as TaskPriority;
    const taskDate = body.task_date?.trim() ?? '';
    const dueDate = body.due_date?.trim() || null;
    const assigneeIds = Array.isArray(body.assignee_ids)
      ? body.assignee_ids.filter(Boolean)
      : [];
    const actorId =
      body.actor_id && body.actor_id !== PLACEHOLDER_ID ? body.actor_id : null;

    const perm = await validateActorRole(body.actor_id, ['admin', 'manager']);
    if (!perm.ok) {
      return NextResponse.json({ error: perm.error }, { status: perm.status ?? 403 });
    }

    if (!title) {
      return NextResponse.json({ error: 'Task title is required.' }, { status: 400 });
    }
    if (!VALID_PRIORITIES.includes(priority)) {
      return NextResponse.json({ error: 'Invalid priority selected.' }, { status: 400 });
    }
    if (!taskDate) {
      return NextResponse.json({ error: 'Task date is required.' }, { status: 400 });
    }

    const supabase = createAdminClient();

    // Find current max position in the 'assigned' column
    const { data: maxPosRow } = await supabase
      .from('tasks')
      .select('position')
      .eq('status', 'assigned')
      .order('position', { ascending: false })
      .limit(1)
      .maybeSingle();

    let nextPosition = (maxPosRow?.position ?? -1) + 1;

    const targets: (string | null)[] =
      assigneeIds.length > 0 ? assigneeIds : [null];

    const rowsToInsert = targets.map((assigneeId) => {
      const row = {
        title,
        description,
        links,
        assignee_id: assigneeId,
        created_by: actorId,
        status: 'assigned' as const,
        priority,
        task_date: taskDate,
        due_date: dueDate,
        position: nextPosition,
      };
      nextPosition += 1;
      return row;
    });

    const { data: createdTasks, error: insertErr } = await supabase
      .from('tasks')
      .insert(rowsToInsert)
      .select('*');

    if (insertErr || !createdTasks) {
      return NextResponse.json(
        { error: insertErr?.message ?? 'Failed to create task(s).' },
        { status: 400 }
      );
    }

    // Write employee-based audit events in task_events
    const eventsToInsert = (createdTasks as Task[])
      .filter((t) => Boolean(t.assignee_id || actorId))
      .map((t) => ({
        task_id: t.id,
        actor_id: actorId ?? t.assignee_id,
        from_status: null,
        to_status: 'assigned' as const,
        note:
          targets.length > 1
            ? `Task created (bulk assigned to ${targets.length} employees)`
            : 'Task created',
      }));

    if (eventsToInsert.length > 0) {
      const { error: eventErr } = await supabase
        .from('task_events')
        .insert(eventsToInsert);

      if (eventErr) {
        return NextResponse.json({ error: eventErr.message }, { status: 500 });
      }
    }

    // Fetch assignees to return enriched tasks
    const validIds = targets.filter((id): id is string => Boolean(id));
    const profileMap = new Map<
      string,
      Pick<Profile, 'id' | 'full_name' | 'email' | 'role' | 'job_title'>
    >();

    if (validIds.length > 0) {
      const { data: profiles } = await supabase
        .from('profiles')
        .select('id, full_name, email, role, job_title')
        .in('id', validIds);

      for (const p of profiles ?? []) {
        profileMap.set(p.id, p);
      }
    }

    const enriched: TaskWithAssignee[] = (createdTasks as Task[]).map((t) => ({
      ...t,
      assignee: t.assignee_id ? profileMap.get(t.assignee_id) ?? null : null,
    }));

    return NextResponse.json({ tasks: enriched }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to create task.' },
      { status: 500 }
    );
  }
}
