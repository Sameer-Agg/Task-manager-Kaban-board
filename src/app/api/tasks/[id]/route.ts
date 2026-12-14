import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import type { Profile, Task, TaskPriority } from '@/types/database';

const VALID_PRIORITIES: TaskPriority[] = ['low', 'medium', 'high'];
const PLACEHOLDER_ID = '00000000-0000-0000-0000-000000000000';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await request.json()) as {
      title?: string;
      description?: string | null;
      links?: string[];
      assignee_id?: string | null;
      priority?: string;
      task_date?: string;
      due_date?: string | null;
      actor_id?: string | null;
    };

    const supabase = createAdminClient();

    const { data: existing, error: fetchErr } = await supabase
      .from('tasks')
      .select('*')
      .eq('id', id)
      .single();

    if (fetchErr || !existing) {
      return NextResponse.json({ error: 'Task not found.' }, { status: 404 });
    }

    const updates: Record<string, unknown> = {};

    if (body.title !== undefined) {
      const trimmed = body.title.trim();
      if (!trimmed) {
        return NextResponse.json({ error: 'Task title is required.' }, { status: 400 });
      }
      updates.title = trimmed;
    }

    if (body.description !== undefined) {
      updates.description = body.description?.trim() || null;
    }

    if (body.links !== undefined) {
      updates.links = Array.isArray(body.links)
        ? body.links.map((l) => l.trim()).filter(Boolean)
        : [];
    }

    if (body.assignee_id !== undefined) {
      updates.assignee_id = body.assignee_id || null;
    }

    if (body.priority !== undefined) {
      if (!VALID_PRIORITIES.includes(body.priority as TaskPriority)) {
        return NextResponse.json({ error: 'Invalid priority selected.' }, { status: 400 });
      }
      updates.priority = body.priority;
    }

    if (body.task_date !== undefined) {
      if (!body.task_date.trim()) {
        return NextResponse.json({ error: 'Task date is required.' }, { status: 400 });
      }
      updates.task_date = body.task_date.trim();
    }

    if (body.due_date !== undefined) {
      updates.due_date = body.due_date?.trim() || null;
    }

    const { data: updated, error: updateErr } = await supabase
      .from('tasks')
      .update(updates)
      .eq('id', id)
      .select('*')
      .single();

    if (updateErr || !updated) {
      return NextResponse.json(
        { error: updateErr?.message ?? 'Failed to update task.' },
        { status: 400 }
      );
    }

    const actorId =
      body.actor_id && body.actor_id !== PLACEHOLDER_ID
        ? body.actor_id
        : (updated as Task).assignee_id;

    if (actorId) {
      await supabase.from('task_events').insert({
        task_id: id,
        actor_id: actorId,
        from_status: (existing as Task).status,
        to_status: (updated as Task).status,
        note: 'Task details updated',
      });
    }

    let assignee: Pick<Profile, 'id' | 'full_name' | 'email' | 'role' | 'job_title'> | null =
      null;
    if ((updated as Task).assignee_id) {
      const { data: prof } = await supabase
        .from('profiles')
        .select('id, full_name, email, role, job_title')
        .eq('id', (updated as Task).assignee_id!)
        .maybeSingle();
      assignee = prof ?? null;
    }

    return NextResponse.json({ task: { ...(updated as Task), assignee } });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update task.' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const supabase = createAdminClient();

    const { error } = await supabase.from('tasks').delete().eq('id', id);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ deleted: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to delete task.' },
      { status: 500 }
    );
  }
}
