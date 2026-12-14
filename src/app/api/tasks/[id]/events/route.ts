import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import type { Profile, TaskEvent } from '@/types/database';

export interface EnrichedTaskEvent extends TaskEvent {
  actor: Pick<Profile, 'id' | 'full_name' | 'role'> | null;
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const supabase = createAdminClient();

    const { data: events, error } = await supabase
      .from('task_events')
      .select('*')
      .eq('task_id', id)
      .order('created_at', { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const actorIds = Array.from(
      new Set(
        ((events ?? []) as TaskEvent[])
          .map((e) => e.actor_id)
          .filter((aid): aid is string => Boolean(aid))
      )
    );

    const actorMap = new Map<string, Pick<Profile, 'id' | 'full_name' | 'role'>>();
    if (actorIds.length > 0) {
      const { data: actors } = await supabase
        .from('profiles')
        .select('id, full_name, role')
        .in('id', actorIds);

      for (const a of actors ?? []) {
        actorMap.set(a.id, a);
      }
    }

    const enriched: EnrichedTaskEvent[] = ((events ?? []) as TaskEvent[]).map((ev) => ({
      ...ev,
      actor: ev.actor_id ? actorMap.get(ev.actor_id) ?? null : null,
    }));

    return NextResponse.json({ events: enriched });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load task history.' },
      { status: 500 }
    );
  }
}
