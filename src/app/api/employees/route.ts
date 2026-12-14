import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import type { Profile, UserRole } from '@/types/database';

const VALID_ROLES: UserRole[] = ['admin', 'manager', 'employee'];

export async function GET() {
  try {
    const supabase = createAdminClient();

    const [{ data: profiles, error: profilesErr }, { data: openTasks, error: tasksErr }] =
      await Promise.all([
        supabase.from('profiles').select('*').order('created_at', { ascending: true }),
        supabase.from('tasks').select('assignee_id').neq('status', 'done'),
      ]);

    if (profilesErr) {
      return NextResponse.json({ error: profilesErr.message }, { status: 500 });
    }
    if (tasksErr) {
      return NextResponse.json({ error: tasksErr.message }, { status: 500 });
    }

    const counts = new Map<string, number>();
    for (const row of openTasks ?? []) {
      if (row.assignee_id) {
        counts.set(row.assignee_id, (counts.get(row.assignee_id) ?? 0) + 1);
      }
    }

    const employees = ((profiles ?? []) as Profile[]).map((p) => ({
      ...p,
      open_tasks_count: counts.get(p.id) ?? 0,
    }));

    return NextResponse.json({ employees });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load employees.' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      full_name?: string;
      email?: string;
      job_title?: string;
      role?: string;
    };

    const fullName = body.full_name?.trim() ?? '';
    const rawEmail = body.email?.trim().toLowerCase() ?? '';
    const email = rawEmail || null;
    const jobTitle = body.job_title?.trim() ?? '';
    const role = (body.role || 'employee') as UserRole;

    if (!fullName) {
      return NextResponse.json({ error: 'Full name is required.' }, { status: 400 });
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400 });
    }
    if (!VALID_ROLES.includes(role)) {
      return NextResponse.json({ error: 'Invalid role selected.' }, { status: 400 });
    }

    const supabase = createAdminClient();

    // Check email uniqueness when an email is provided
    if (email) {
      const { data: existing } = await supabase
        .from('profiles')
        .select('id')
        .ilike('email', email)
        .maybeSingle();

      if (existing) {
        return NextResponse.json(
          { error: 'An employee with this email already exists.' },
          { status: 409 }
        );
      }
    }

    const { data, error } = await supabase
      .from('profiles')
      .insert({
        full_name: fullName,
        email,
        job_title: jobTitle,
        role,
        is_active: true,
      })
      .select('*')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json(
      { employee: { ...(data as Profile), open_tasks_count: 0 } },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to create employee.' },
      { status: 500 }
    );
  }
}
