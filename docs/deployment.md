# Deploy Converyn

Vercel hosts the Next.js web app, Render hosts the Express API, and Supabase provides PostgreSQL and Storage. GitHub Actions applies hosted database migrations using the SQL files committed to `apps/api/prisma/migrations`.

## 1. Prepare the release

1. Run `pnpm format`, `pnpm lint`, `pnpm typecheck`, and `pnpm build`.
2. Commit any new migration files with the application code. Use the same commit for staging, production, Render, and Vercel.
3. Keep `apps/api/.env` on local PostgreSQL. A local migration applies to your machine. The release job applies the same SQL to the hosted database using GitHub environment secrets. See the [database guide](prismaGuide.md).

## 2. Configure the hosts

### Render API

Create a Node Web Service from the GitHub repository. Leave **Root Directory** blank so the build uses the pnpm workspace.

| Setting            | Value                                                                                             |
| ------------------ | ------------------------------------------------------------------------------------------------- |
| Node version       | `NODE_VERSION=24`                                                                                 |
| Build command      | `corepack pnpm install --frozen-lockfile --prod=false && corepack pnpm --filter @nexus/api build` |
| Start command      | `node apps/api/dist/index.js`                                                                     |
| Health check path  | `/api/ready`                                                                                      |
| Pre-deploy command | Leave blank                                                                                       |
| Auto-deploy        | Off                                                                                               |

Set `DATABASE_URL` to the Supabase runtime connection and `JWT_SECRET` to a random base64url key of at least 32 bytes. Set `WEB_ORIGIN` to the exact Vercel origin. Configure `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, and `SUPABASE_SERVICE_IMAGES_BUCKET` for Storage and Realtime. The default image bucket is `service-images`.

### Vercel web app

Import the same repository. Select **Next.js**, set **Root Directory** to `apps/web`, enable **Include source files outside of the Root Directory**, and select **Node.js 24.x**.

Set the build command to `pnpm exec next build` and keep the default install command. Add `ENABLE_EXPERIMENTAL_COREPACK=1` and `API_PROXY_TARGET=https://YOUR-API-HOST`. Use the API origin without an `/api` suffix and leave `NEXT_PUBLIC_API_URL` unset. Turn off production domain auto-assignment so you can promote the matching build after the API passes readiness.

## 3. Apply hosted migrations and deploy

The [Database release workflow](../.github/workflows/release.yml) becomes available once it reaches the default branch.

1. In **GitHub → Settings → Secrets and variables → Actions → Variables**, add `STAGING_SUPABASE_PROJECT_REF` and `PRODUCTION_SUPABASE_PROJECT_REF` for two distinct Supabase projects.
2. In **Settings → Environments**, create `staging` and `production` and restrict them to `main`. Add the [database secrets and pooler setting](prismaGuide.md#hosted-release-connections) to each environment. Enable a required reviewer on production if your GitHub plan supports it. Protect `main` so release code and migrations are reviewed.
3. In **Actions → Database release → Run workflow**, select `main` and `staging`. Once it succeeds, deploy and smoke-test that commit in staging. Copy the staging run ID from the workflow run URL.
4. Before a schema-changing production release, verify the recovery point and pause traffic. The old API may return `503` as soon as the migration ledger changes because it expects the exact ledger for its own build.
5. Run **Database release** again from the same commit on `main`. Select `production` and enter the staging run ID. Approve the run if prompted. If `main` has advanced, repeat staging for the new commit.
6. When the production run succeeds, deploy that commit to Render. Check that `https://YOUR-API-HOST/api/ready` returns HTTP `200` with `{"status":"ok"}`. If you plan to reset the data, keep traffic paused and complete the reset below. Then promote the matching Vercel build, check `https://YOUR-SITE/api/ready`, and sign in through the web app before opening traffic.

If `/api/db-check` succeeds but `/api/ready` fails, inspect the API logs and migration ledger before continuing. Keep traffic paused on a failed rollout and verify compatibility before restoring an earlier application build.

## 4. Optional data reset that keeps five accounts

Use this only when you intend to erase operational records such as services, bookings, messages, invoices, payroll, and active sessions. The reset keeps one Superadmin, one Admin, one Department Head, one regular Staff account, and one Client. Converyn stores the Department Head as `STAFF` with a department assignment.

1. Confirm that the project ref in the Supabase dashboard matches the hosted API connection and that `/api/ready` returns `200`. Verify you have a restorable backup. Pause the API and other writers. Database backups cover database records, while uploaded Storage objects require their own backup. [Supabase backups](https://supabase.com/docs/guides/platform/backups)
2. Confirm the five accounts are active and that you have their exact email addresses and passwords. Select a Department Head with an active employee profile.
3. In **Supabase → SQL Editor**, run the read-only query below. Review the generated statement and remove any table belonging to another application or extension. Keep `RESTRICT` so unexpected foreign-key dependencies stop the reset.

```sql
SELECT format(
  'TRUNCATE TABLE %s CONTINUE IDENTITY RESTRICT;',
  string_agg(format('%I.%I', schemaname, tablename), ', ' ORDER BY tablename)
) AS reset_sql
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename NOT IN (
    '_prisma_migrations', 'User', 'Employee', 'Department', 'Team',
    'AdminAccessRole', '_AdminAccessAssignments',
    'BillingConfiguration', 'BillingPaymentMethod'
  )
HAVING count(*) > 0;
```

4. Replace the marked line with the reviewed `TRUNCATE` statement. Fill in the emails in the order shown. Run the entire block first with `ROLLBACK` to rehearse it. If it succeeds, rerun the whole block with `COMMIT` as its last line to make the deletions permanent.

```sql
BEGIN;

-- Replace the next line with the reviewed TRUNCATE statement.
DO $$ BEGIN RAISE EXCEPTION 'Paste the reviewed TRUNCATE statement here'; END $$;

DO $$
DECLARE
  keep_emails text[] := ARRAY[
    'superadmin@example.com',
    'admin@example.com',
    'head@example.com',
    'staff@example.com',
    'client@example.com'
  ];
BEGIN
  IF (
    SELECT array_agg(role::text ORDER BY array_position(keep_emails, email))
    FROM public."User"
    WHERE email = ANY(keep_emails)
      AND "isActive"
      AND "accountDeletedAt" IS NULL
  ) IS DISTINCT FROM ARRAY['SUPERADMIN', 'ADMIN', 'STAFF', 'STAFF', 'USER'] THEN
    RAISE EXCEPTION 'Expected five active accounts with the listed roles';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public."User" u
    JOIN public."Department" d ON d."headId" = u.id
    JOIN public."Employee" e ON e."userId" = u.id AND e.status = 'ACTIVE'
    WHERE u.email = keep_emails[3]
  ) OR EXISTS (
    SELECT 1
    FROM public."User" u
    JOIN public."Department" d ON d."headId" = u.id
    WHERE u.email = keep_emails[4]
  ) THEN
    RAISE EXCEPTION 'Check the Department Head and regular Staff selections';
  END IF;

  DELETE FROM public."Employee" e
  WHERE NOT EXISTS (
    SELECT 1 FROM public."User" u
    WHERE u.id = e."userId" AND u.email = ANY(keep_emails)
  );

  DELETE FROM public."User"
  WHERE email <> ALL(keep_emails);
END $$;

ROLLBACK;
```

5. After committing, verify the five accounts with this query. The Department Head should be the only account with a department in the `heads_department` column.

```sql
SELECT u.email, u.role, d.name AS heads_department
FROM public."User" u
LEFT JOIN public."Department" d ON d."headId" = u.id
ORDER BY u.email;
```

6. Restart the API and confirm `/api/ready` returns `200`. Return to the web release step above. After promotion, sign in using the five existing passwords. Confirm that the Head Staff account opens **Request Inbox** and that regular Staff lacks access to that inbox. Restore or create the intended service catalog before testing a client booking. Handle Storage cleanup separately and keep the retained accounts' profile images.
