import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import type { BoardColumn } from '@/types/database';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await request.json()) as {
      label?: string;
      color?: string;
    };

    const updates: Record<string, string> = {};
    if (body.label !== undefined) {
      const trimmed = body.label.trim();
      if (!trimmed) {
        return NextResponse.json({ error: 'Column name is required.' }, { status: 400 });
      }
      updates.label = trimmed;
    }
    if (body.color !== undefined && body.color.trim()) {
      updates.color = body.color.trim();
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: 'No fields to update.' }, { status: 400 });
    }

    const supabase = createAdminClient();
    const { data, error } = await supabase
      .from('board_columns')
      .update(updates)
      .eq('id', id)
      .select('*')
      .single();

    if (error || !data) {
      return NextResponse.json(
        { error: error?.message ?? 'Failed to update column.' },
        { status: 400 }
      );
    }

    return NextResponse.json({ column: data as BoardColumn });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update column.' },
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

    const { data: col, error: fetchErr } = await supabase
      .from('board_columns')
      .select('id, key, is_default')
      .eq('id', id)
      .single();

    if (fetchErr || !col) {
      return NextResponse.json({ error: 'Column not found.' }, { status: 404 });
    }

    if (col.is_default || col.key === 'assigned' || col.key === 'done') {
      return NextResponse.json(
        { error: 'Default columns cannot be deleted.' },
        { status: 400 }
      );
    }

    // Move any tasks in this column back to 'assigned' before deleting the column
    const { error: moveErr } = await supabase
      .from('tasks')
      .update({ status: 'assigned' })
      .eq('status', col.key);

    if (moveErr) {
      return NextResponse.json({ error: moveErr.message }, { status: 400 });
    }

    const { error: delErr } = await supabase
      .from('board_columns')
      .delete()
      .eq('id', id);

    if (delErr) {
      return NextResponse.json({ error: delErr.message }, { status: 400 });
    }

    return NextResponse.json({ deleted: true, key: col.key });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to delete column.' },
      { status: 500 }
    );
  }
}
