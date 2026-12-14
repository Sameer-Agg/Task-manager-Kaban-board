import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';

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
