import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import type { BoardColumn } from '@/types/database';

function slugifyLabel(label: string): string {
  const base = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return base || `col_${Date.now()}`;
}

export async function GET() {
  try {
    const supabase = createAdminClient();
    const { data, error } = await supabase
      .from('board_columns')
      .select('*')
      .order('position', { ascending: true })
      .order('created_at', { ascending: true });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ columns: (data ?? []) as BoardColumn[] });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load columns.' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      label?: string;
      color?: string;
    };

    const label = body.label?.trim() ?? '';
    const color = body.color?.trim() || '#6366f1';

    if (!label) {
      return NextResponse.json({ error: 'Column name is required.' }, { status: 400 });
    }

    const supabase = createAdminClient();
    const { data: existing } = await supabase
      .from('board_columns')
      .select('key, position')
      .order('position', { ascending: false });

    const rows = (existing ?? []) as { key: string; position: number }[];
    const existingKeys = new Set(rows.map((r) => r.key));
    let key = slugifyLabel(label);
    if (existingKeys.has(key)) {
      key = `${key}_${Date.now().toString().slice(-4)}`;
    }

    const nextPosition = rows.length > 0 ? rows[0].position + 1 : 0;

    const { data, error } = await supabase
      .from('board_columns')
      .insert({
        key,
        label,
        color,
        position: nextPosition,
        is_default: false,
      })
      .select('*')
      .single();

    if (error || !data) {
      return NextResponse.json(
        { error: error?.message ?? 'Failed to create column.' },
        { status: 400 }
      );
    }

    return NextResponse.json({ column: data as BoardColumn }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to create column.' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const body = (await request.json()) as { ordered_keys?: string[] };
    const orderedKeys = Array.isArray(body.ordered_keys) ? body.ordered_keys : [];

    if (orderedKeys.length === 0) {
      return NextResponse.json({ error: 'ordered_keys is required.' }, { status: 400 });
    }

    const supabase = createAdminClient();
    await Promise.all(
      orderedKeys.map((key, idx) =>
        supabase.from('board_columns').update({ position: idx }).eq('key', key)
      )
    );

    return NextResponse.json({ updated: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to reorder columns.' },
      { status: 500 }
    );
  }
}
