import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import type { UserRole } from '@/types/database';

const VALID_ROLES: UserRole[] = ['admin', 'manager', 'employee'];

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const supabase = createAdminClient();
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', id)
      .single();

    if (error || !data) {
      return NextResponse.json({ error: 'Employee not found.' }, { status: 404 });
    }

    return NextResponse.json({ employee: data });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load employee.' },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await request.json()) as {
      full_name?: string;
      job_title?: string;
      role?: string;
      is_active?: boolean;
    };

    const updates: Record<string, unknown> = {};

    if (body.full_name !== undefined) {
      const trimmed = body.full_name.trim();
      if (!trimmed) {
        return NextResponse.json({ error: 'Full name cannot be empty.' }, { status: 400 });
      }
      updates.full_name = trimmed;
    }

    if (body.job_title !== undefined) {
      updates.job_title = body.job_title.trim();
    }

    if (body.role !== undefined) {
      if (!VALID_ROLES.includes(body.role as UserRole)) {
        return NextResponse.json({ error: 'Invalid role selected.' }, { status: 400 });
      }
      updates.role = body.role;
    }

    if (body.is_active !== undefined) {
      updates.is_active = Boolean(body.is_active);
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: 'No fields provided to update.' }, { status: 400 });
    }

    const supabase = createAdminClient();
    const { data, error } = await supabase
      .from('profiles')
      .update(updates)
      .eq('id', id)
      .select('*')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ employee: data });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update employee.' },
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

    // Unassign any tasks referencing this employee so FK RESTRICT does not block deletion
    const { error: unassignErr } = await supabase
      .from('tasks')
      .update({ assignee_id: null })
      .eq('assignee_id', id);

    if (unassignErr) {
      return NextResponse.json({ error: unassignErr.message }, { status: 400 });
    }

    const { error: deleteErr } = await supabase
      .from('profiles')
      .delete()
      .eq('id', id);

    if (deleteErr) {
      return NextResponse.json({ error: deleteErr.message }, { status: 400 });
    }

    return NextResponse.json({ deleted: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to delete employee.' },
      { status: 500 }
    );
  }
}
