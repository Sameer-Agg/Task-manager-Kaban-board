import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { computeTimestampsForStatus } from '@/lib/board-helpers';
import type { Task, TaskStatus } from '@/types/database';

const PLACEHOLDER_ID = '00000000-0000-0000-0000-000000000000';

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      task_id?: string;
      to_status?: TaskStatus;
      ordered_ids?: string[];
      actor_id?: string | null;
    };

    const taskId = body.task_id;
    const toStatus = body.to_status;
    const orderedIds = Array.isArray(body.ordered_ids) ? body.ordered_ids : [];
    const actorId =
      body.actor_id && body.actor_id !== PLACEHOLDER_ID ? body.actor_id : null;

    if (!taskId || !toStatus) {
      return NextResponse.json(
        { error: 'Valid task_id and to_status are required.' },
        { status: 400 }
      );
    }

    const supabase = createAdminClient();
    const { data: colExists } = await supabase
      .from('board_columns')
      .select('key')
      .eq('key', toStatus)
      .maybeSingle();

    if (!colExists) {
      return NextResponse.json(
        { error: 'Target column does not exist.' },
        { status: 400 }
      );
    }

    const { data: existingData, error: fetchErr } = await supabase
      .from('tasks')
      .select('*')
      .eq('id', taskId)
      .single();

    if (fetchErr || !existingData) {
      return NextResponse.json({ error: 'Task not found.' }, { status: 404 });
    }

    const existing = existingData as Task;
    const nowIso = new Date().toISOString();
    const { started_at: startedAt, completed_at: completedAt } =
      computeTimestampsForStatus(existing, toStatus, nowIso);

    const targetIndex = orderedIds.indexOf(taskId);
    const newPosition = targetIndex >= 0 ? targetIndex : existing.position;

    const { data: updated, error: updateErr } = await supabase
      .from('tasks')
      .update({
        status: toStatus,
        started_at: startedAt,
        completed_at: completedAt,
        position: newPosition,
      })
      .eq('id', taskId)
      .select('*')
      .single();

    if (updateErr || !updated) {
      return NextResponse.json(
        { error: updateErr?.message ?? 'Failed to move task.' },
        { status: 400 }
      );
    }

    // Persist positions for sibling tasks in the target column
    if (orderedIds.length > 0) {
      await Promise.all(
        orderedIds.map((id, idx) =>
          id === taskId
            ? Promise.resolve()
            : supabase.from('tasks').update({ position: idx }).eq('id', id)
        )
      );
    }

    // Log employee-based status change to task_events
    const eventActorId = actorId ?? existing.assignee_id;
    if (existing.status !== toStatus && eventActorId) {
      const { error: eventErr } = await supabase.from('task_events').insert({
        task_id: taskId,
        actor_id: eventActorId,
        from_status: existing.status,
        to_status: toStatus,
        note: `Moved from ${existing.status.replace('_', ' ')} to ${toStatus.replace('_', ' ')}`,
      });
      if (eventErr) {
        return NextResponse.json({ error: eventErr.message }, { status: 500 });
      }
    }

    return NextResponse.json({ task: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to move task.' },
      { status: 500 }
    );
  }
}
