import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';

const { Client } = pg;

function loadEnv() {
  const envPath = path.resolve(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex === -1) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    const val = trimmed.slice(eqIndex + 1).trim();
    if (!(key in process.env)) process.env[key] = val;
  }
}

function parseConnectionString(rawUrl) {
  const schemeEnd = rawUrl.indexOf('://');
  if (schemeEnd === -1) return { connectionString: rawUrl };
  const rest = rawUrl.slice(schemeEnd + 3);
  const lastAt = rest.lastIndexOf('@');
  if (lastAt === -1) return { connectionString: rawUrl };

  const userInfo = rest.slice(0, lastAt);
  const hostPart = rest.slice(lastAt + 1);
  const firstColon = userInfo.indexOf(':');
  const user = firstColon === -1 ? userInfo : userInfo.slice(0, firstColon);
  const password = firstColon === -1 ? '' : userInfo.slice(firstColon + 1);

  const slashIdx = hostPart.indexOf('/');
  const hostPort = slashIdx === -1 ? hostPart : hostPart.slice(0, slashIdx);
  const database = slashIdx === -1 ? 'postgres' : hostPart.slice(slashIdx + 1).split('?')[0];

  const portColon = hostPort.lastIndexOf(':');
  const host = portColon === -1 ? hostPort : hostPort.slice(0, portColon);
  const port = portColon === -1 ? 5432 : Number(hostPort.slice(portColon + 1));

  return {
    user: decodeURIComponent(user),
    password,
    host,
    port,
    database,
    ssl: { rejectUnauthorized: false },
  };
}

async function main() {
  loadEnv();
  const backendUrl = process.env.BACKEND_URL;
  if (!backendUrl) {
    console.error('BACKEND_URL not set in .env');
    process.exit(1);
  }

  const client = new Client(parseConnectionString(backendUrl));
  try {
    await client.connect();
    await client.query('TRUNCATE TABLE public.task_events, public.tasks, public.profiles CASCADE;');
    const res = await client.query(`
      select
        (select count(*) from public.profiles) as profiles_count,
        (select count(*) from public.tasks) as tasks_count,
        (select count(*) from public.task_events) as events_count;
    `);
    console.log('Cleared all data:', res.rows[0]);
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error('Reset failed:', err.message);
  process.exit(1);
});
