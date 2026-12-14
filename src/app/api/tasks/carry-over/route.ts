import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { validateActorRole } from '@/lib/security';
import type { Task } from '@/types/database';

const PLACEHOLDER_ID = '00000000-0000-0000-0000-000000000000';

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      from_date?: string;
      to_date?: string;
      actor_id?: string | null;
    };

    const fromDate = body.from_date?.trim();
    const toDate = body.to_date?.trim();
    const actorId =
      body.actor_id && body.actor_id !== PLACEHOLDER_ID ? body.actor_id : null;

    const perm = await validateActorRole(body.actor_id, ['admin', 'manager']);
    if (!perm.ok) {
      return NextResponse.json({ error: perm.error }, { status: perm.status ?? 403 });
    }

    if (!fromDate || !toDate) {
      return NextResponse.json(
        { error: 'from_date and to_date are required.' },
        { status: 400 }
      );
    }

    if (fromDate === toDate) {
      return NextResponse.json({ moved_count: 0 });
    }

    const supabase = createAdminClient();

    const { data: unfinished, error: fetchErr } = await supabase
      .from('tasks')
      .select('id, status, assignee_id')
      .eq('task_date', fromDate)
      .neq('status', 'done');

    if (fetchErr) {
      return NextResponse.json({ error: fetchErr.message }, { status: 500 });
    }

    const tasksToMove = (unfinished ?? []) as Pick<
      Task,
      'id' | 'status' | 'assignee_id'
    >[];
    if (tasksToMove.length === 0) {
      return NextResponse.json({ moved_count: 0 });
    }

    const ids = tasksToMove.map((t) => t.id);
    const { error: updateErr } = await supabase
      .from('tasks')
      .update({ task_date: toDate })
      .in('id', ids);

    if (updateErr) {
      return NextResponse.json({ error: updateErr.message }, { status: 500 });
    }

    const events = tasksToMove
      .filter((t) => Boolean(actorId || t.assignee_id))
      .map((t) => ({
        task_id: t.id,
        actor_id: actorId ?? t.assignee_id,
        from_status: t.status,
        to_status: t.status,
        note: `Moved unfinished task from ${fromDate} to ${toDate}`,
      }));

    if (events.length > 0) {
      await supabase.from('task_events').insert(events);
    }

    return NextResponse.json({ moved_count: tasksToMove.length });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to move unfinished tasks.' },
      { status: 500 }
    );
  }
}
