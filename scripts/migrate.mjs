import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';

const { Client } = pg;

function loadEnv() {
  const envPath = path.resolve(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex === -1) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    const val = trimmed.slice(eqIndex + 1).trim();
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

function parseConnectionString(rawUrl) {
  // Handle passwords containing unencoded '@' or '#'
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
    console.error('Error: BACKEND_URL is not set in .env');
    process.exit(1);
  }

  const config = parseConnectionString(backendUrl);
  const client = new Client(config);

  try {
    await client.connect();
    console.log('Connected to PostgreSQL database.');

    const migrationsDir = path.resolve(process.cwd(), 'supabase', 'migrations');
    const files = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.endsWith('.sql'))
      .sort();

    for (const file of files) {
      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
      console.log(`Applying migration: ${file}...`);
      await client.query(sql);
      console.log(`Applied ${file} successfully.`);
    }

    // Verify tables and columns
    const res = await client.query(`
      select table_name, column_name, data_type
      from information_schema.columns
      where table_schema = 'public'
        and table_name in ('profiles', 'tasks', 'task_events')
      order by table_name, ordinal_position;
    `);
    console.log('\nVerified tables and columns:');
    for (const row of res.rows) {
      console.log(`  ${row.table_name}.${row.column_name} (${row.data_type})`);
    }
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error('Migration failed:', err.message);
  process.exit(1);
});
