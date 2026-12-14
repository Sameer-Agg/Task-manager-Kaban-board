# TeamBoard Deployment Guide (Vercel + Supabase)

## 1. Prerequisites
- A **Supabase** project (Postgres + RLS).
- A **Vercel** account connected to your Git repository.
- Never commit `.env` to Git (`.gitignore` excludes `.env*` while keeping `.env.example`).

---

## 2. Production Database Migrations
Run the SQL migrations in `supabase/migrations/` in order (`001` → `004`) against your production Supabase Postgres database:

### Option A: Using the migration script
Set `BACKEND_URL` in your local `.env` to your production Supabase Postgres connection string, then run:
```bash
node scripts/migrate.mjs
```

### Option B: Using Supabase SQL Editor
Open **Supabase Dashboard → SQL Editor** and run each file in order:
1. `supabase/migrations/001_phase1_schema_and_auth.sql`
2. `supabase/migrations/002_remove_auth_dependency.sql`
3. `supabase/migrations/003_phase6_reports_rpc.sql`
4. `supabase/migrations/004_phase7_rls_and_validation.sql`

---

## 3. Vercel Environment Variables
In **Vercel Dashboard → Project → Settings → Environment Variables**, add:

| Variable | Scope | Value |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Production, Preview | `https://<project-ref>.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Production, Preview | Your Supabase publishable/anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Production, Preview | Your Supabase secret/service role key (server-only) |
| `NEXT_PUBLIC_APP_URL` | Production | `https://your-domain.com` |

---

## 4. Deploy to Vercel
1. Push your code to GitHub / GitLab / Bitbucket (verify `.env` is **not** staged).
2. Import the repository in **Vercel → Add New Project**.
3. Framework Preset: **Next.js** (auto-detected).
4. Click **Deploy**.

---

## 5. Create Initial Admin & Employees
1. Open your deployed site (`/employees`).
2. Click **Add Employee** and create your first **Admin** profile (and any **Manager** / **Employee** profiles).
3. Use the **Active User** switcher in the sidebar to test Admin vs. Employee views.

---

## 6. Custom Domain Setup
1. In **Vercel → Project → Settings → Domains**, add your custom domain (e.g., `board.yourcompany.com`).
2. Add the DNS `A` / `CNAME` record shown by Vercel at your DNS provider.
3. Update `NEXT_PUBLIC_APP_URL` to `https://board.yourcompany.com` and redeploy.

---

## 7. Go-Live Checklist
- [ ] All 4 SQL migrations applied (`profiles`, `tasks`, `task_events`, RPCs, and RLS enabled).
- [ ] `node scripts/verify-security.mjs` passes (anon key cannot read `tasks`/`profiles` or write `task_events`).
- [ ] `npm test`, `npm run lint`, and `npm run build` all pass.
- [ ] All Vercel environment variables set; no secrets committed to Git.
- [ ] Mobile layout verified at 375px width.
