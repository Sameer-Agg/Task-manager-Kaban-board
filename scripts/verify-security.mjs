import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

function loadEnv() {
  const envPath = path.resolve(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const k = trimmed.slice(0, eq).trim();
    const v = trimmed.slice(eq + 1).trim();
    if (!(k in process.env)) process.env[k] = v;
  }
}

async function main() {
  loadEnv();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const pubKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !pubKey) {
    console.error('Missing Supabase URL or publishable key in .env');
    process.exit(1);
  }

  const anonClient = createClient(url, pubKey, {
    auth: { persistSession: false },
  });

  // 1. Direct anon read on tasks must return 0 rows due to RLS
  const { data: tasks, error: tasksErr } = await anonClient.from('tasks').select('*');
  console.log('Anon SELECT tasks:', { count: tasks?.length ?? 0, error: tasksErr?.message ?? null });
  if ((tasks?.length ?? 0) > 0) {
    console.error('SECURITY FAIL: Anon client was able to read tasks!');
    process.exit(1);
  }

  // 2. Direct anon read on profiles must return 0 rows due to RLS
  const { data: profiles, error: profErr } = await anonClient.from('profiles').select('*');
  console.log('Anon SELECT profiles:', { count: profiles?.length ?? 0, error: profErr?.message ?? null });
  if ((profiles?.length ?? 0) > 0) {
    console.error('SECURITY FAIL: Anon client was able to read profiles!');
    process.exit(1);
  }

  // 3. Direct anon insert on task_events must fail due to RLS
  const { error: eventErr } = await anonClient.from('task_events').insert({
    task_id: '00000000-0000-0000-0000-000000000000',
    to_status: 'done',
  });
  console.log('Anon INSERT task_events blocked:', eventErr?.message ?? 'NOT BLOCKED');
  if (!eventErr) {
    console.error('SECURITY FAIL: Anon client was able to insert into task_events!');
    process.exit(1);
  }

  console.log('\nSecurity verification passed: RLS blocks direct unauthenticated/unauthorized access.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
