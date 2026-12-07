# Converyn

A pnpm workspace with an independent web frontend, API, and mobile app:

| App           | Stack                                                      | Default address       |
| ------------- | ---------------------------------------------------------- | --------------------- |
| `apps/web`    | Next.js App Router, TypeScript, Tailwind CSS v4, shadcn/ui | http://localhost:5173 |
| `apps/api`    | Express, TypeScript, Prisma, PostgreSQL                    | http://localhost:3001 |
| `apps/mobile` | Kotlin Multiplatform (KMP), Compose Multiplatform (CMP)    | Android & iOS         |

The browser calls the API over HTTP. Prisma and database credentials exist only in `apps/api`.

Start with the [documentation index](docs/README.md) for deployment, database setup, testing, roles, and feature guides.

## Requirements

- Node.js 22.12+ or 24+
- pnpm
- Docker Compose for the local PostgreSQL service

## Run locally

1. Install dependencies with `pnpm install`.
2. If the files are missing, copy `docker.env.example` to root `.env` and `apps/api/.env.example` to `apps/api/.env`. Generate a local `JWT_SECRET` using the command in the API template and put it in both files.
3. Start PostgreSQL and apply the checked-in migrations.

```sh
docker compose up -d --wait db
pnpm --filter @nexus/api exec prisma migrate deploy
```

4. For the optional starter accounts, set `DEV_SEED_PASSWORD` in `apps/api/.env` and run `pnpm --filter @nexus/api db:seed:dev`. It creates the Superadmin, Admin, Staff, and Client accounts with `@nexus.test` addresses on the local `nexus_dev` database.
5. Run `pnpm dev` and open http://localhost:5173. Next.js forwards `/api` requests to Express on port 3001. Check `/api/health` for process health and `/api/ready` for database and schema readiness.

For local image uploads, set the API's Supabase Storage variables to a development bucket. The [database guide](docs/prismaGuide.md) covers environment files, migrations, seeds, and health checks.

## Backend authentication

The web app stores access and refresh tokens in `sessionStorage`. Express checks the current account, session, and permissions on each authenticated request. See the [session contract](docs/session.md) and [role matrix](docs/rbac.md).

See [file structure](docs/filestructure.md) for where code belongs and the [testing guide](docs/backend-regression-review.md) for fixtures and commands.

## Docker

The default Docker Compose setup runs Next.js, the API, and a local PostgreSQL 16 service. The API waits for PostgreSQL to accept connections and applies pending migrations before starting. The database persists in a named volume and is published to `127.0.0.1:5433` for host-run Prisma commands. The same local setup applies on every Git branch.

```sh
docker compose up --build -d
```

Use the root `.env` and `apps/api/.env` setup above. The API container uses `db:5432` on the Compose network. Seed the local accounts from the host with `pnpm --filter @nexus/api db:seed:dev`. Open http://localhost:5173. The API is also available at http://localhost:3001.

```sh
docker compose ps
docker compose down
```

Change `WEB_PORT`, `API_PORT`, or `POSTGRES_PORT` in `.env` to use other host ports. If you change `POSTGRES_PORT`, update both database URLs in `apps/api/.env`. If you change the browser origin, update `WEB_ORIGIN`. The API container also reads optional `apps/api/.env` and `apps/api/.env.local` files, with `.env.local` taking precedence; values explicitly set in `compose.yaml` override both. Changes to these files require recreating the API container. The API container runs migrations on startup, so verify its database target before recreating it. Source edits reload automatically. Rebuild after dependency changes with `docker compose up --build -d`. Create new migrations from the host with `pnpm db:migrate --name <name>`.

### Production release with Docker Compose

Use `compose.prod.yaml` with an authorized PostgreSQL database local to the deployment environment. Supply `JWT_SECRET`, `PROD_WEB_ORIGIN`, and the writable `DATABASE_URL` from the host's secret store. Set `DIRECT_URL` for a separate migration role. You may omit it when the runtime connection itself has migration privileges. Both connections must reach the same database and the `public` schema. Use the [hosted release workflow](#release-on-render-vercel-and-supabase) for Supabase.

The runtime role needs its application grants and `SELECT` on `public._prisma_migrations`. If this is the first release with separate roles, arrange those grants before startup. If the migration job creates the ledger and its postflight reports missing access, verify the completed migration state, grant `SELECT` on the ledger to the runtime role, and rerun the job while ingress is paused.

1. Confirm the intended PostgreSQL project, database and backup before releasing. Connect with each URL in a restricted operator shell and check `current_database()`, `current_schema()` and `current_user`. The migration job compares both connections against the same writable PostgreSQL instance and database. Run only one release job per target database at a time.
2. Build all three images from the same release revision while the current stack is still serving. Stop any development stack sharing the ports. Put external ingress in maintenance mode and stop and drain the existing production web and API, including replicas outside this Compose project. Keep traffic paused across schema changes.

   ```sh
   docker compose -f compose.prod.yaml build
   docker compose -f compose.prod.yaml stop web api
   ```

3. Remove the previous stopped migration job and start the release. Compose runs one `migrate` service with `prisma migrate deploy` and Prisma's PostgreSQL advisory lock. The API starts after the job exits successfully, and web starts after API health passes. `--wait` makes the command fail if startup fails or the deadline expires. If the job is still running at the deadline, check its state before retrying and keep ingress paused.

   ```sh
   docker compose -f compose.prod.yaml rm -f migrate
   docker compose -f compose.prod.yaml up -d --no-build --wait --wait-timeout 120
   docker compose -f compose.prod.yaml ps -a
   ```

4. Check that `migrate` exited `0` and every API replica is healthy. Check `/api/ready` through the web origin and run the release smoke checks before resuming ingress. The web listener defaults to port `8080`. The production API returns `503` on application routes when its schema or migration ledger is incompatible, including after a restart. The API drains requests for up to 12 seconds on SIGTERM or SIGINT, with a 20-second container stop allowance.

### Local migration failure and recovery

Keep ingress paused and web/API stopped if the migration job exits nonzero. Use `docker compose -f compose.prod.yaml logs migrate` to identify the failed stage and any reported Prisma error code. In a restricted operator session, use the same release checkout and verified `DIRECT_URL` with `pnpm --filter @nexus/api exec prisma migrate status`. If the ledger exists, inspect the unresolved entries for the affected database:

```sql
SELECT migration_name, started_at, applied_steps_count
FROM public._prisma_migrations
WHERE finished_at IS NULL AND rolled_back_at IS NULL
ORDER BY started_at;
```

Confirm the job is no longer running and inspect the failed migration's actual database effects, including any partial DDL or data changes. Review row and schema evidence, the migration source and any ledger diagnostics in the restricted session. After the verified effects have been safely undone, an authorized operator can record the attempt with `prisma migrate resolve --rolled-back <migration_name>`. Use `prisma migrate resolve --applied <migration_name>` only after independently verifying that all intended effects are already present. Keep migration files and history intact. Run pending migrations and API/web verification using the release steps above. An already completed job can be rerun safely against the same compatible release.

To stop a failed rollout, keep ingress paused and stop the new web/API. Reopen traffic on a previous release only after confirming its schema and migration history match the database it will use. If committed DDL or data changes make that database incompatible, use a reviewed forward fix or recover a matching database from a verified backup under the recovery plan. Rehearse restore and verify data and readiness before routing traffic to the recovered stack.

## Separate deployment

Build each app independently:

```sh
pnpm --filter @nexus/web build
pnpm --filter @nexus/api build
```

Deploy `apps/web` to a Next.js-compatible Node.js host or Vercel with the repository root as the workspace root. Build the web app and run `pnpm start:web`. The build prepares `.next/standalone` with the server, public assets, and generated static assets. You can deploy that directory independently and run `apps/web/server.js` with Node, setting `PORT` and `HOSTNAME` as needed. Docker uses the same standalone artifact. This is a server deployment; `apps/web/dist` is no longer produced.

Set the server-only `API_PROXY_TARGET` before building to the Express API origin, such as `https://api.example.com`. Rewrites are resolved at build time, so rebuild when this target changes. Docker builds default to `http://api:3001` through a build argument of the same name. Leave `NEXT_PUBLIC_API_URL` empty to use same-origin `/api` calls, or set it at build time to a public API origin for direct browser requests. Direct requests require `WEB_ORIGIN` on the API to match the frontend's origin. Existing local `VITE_API_URL` settings must be renamed to `NEXT_PUBLIC_API_URL`.

Deploy `apps/api` to a Node.js host with its production dependencies, built `dist`, the matching `prisma/migrations` directory, and `DATABASE_URL`. Set `NODE_ENV=production` and `WEB_ORIGIN` to the web app's public origin. After the migration job succeeds, start the API with `pnpm --filter @nexus/api start` and wait for `/api/ready` before enabling traffic. Keep database credentials on the API host and in the release job's secrets.

### Release on Render, Vercel, and Supabase

Follow the [deployment and data reset guide](docs/deployment.md) for Vercel and Render configuration, the GitHub database release workflow, and the optional Supabase reset that keeps five accounts.

## Commands

| Command                             | Purpose                                             |
| ----------------------------------- | --------------------------------------------------- |
| `pnpm dev`                          | Run both apps                                       |
| `pnpm build`                        | Build both apps                                     |
| `pnpm typecheck`                    | Typecheck both apps                                 |
| `pnpm test`                         | Run every suite: API, web unit, then Playwright     |
| `pnpm test:unit`                    | Run the API and web unit suites (no browser)        |
| `pnpm test:api` / `pnpm test:web`   | Run one suite (runners live in `scripts/tests/`)    |
| `pnpm --filter @nexus/web test`     | Test frontend auth behavior                         |
| `pnpm --filter @nexus/web test:e2e` | Test migration routes, auth, and roles in a browser |
| `pnpm --filter @nexus/api test`     | Test API routes, passwords, and roles               |
| `pnpm --filter @nexus/api db:seed`  | Seed the first Superadmin                           |
| `pnpm start:api`                    | Start the built API                                 |
| `pnpm start:web`                    | Start the built Next.js web app                     |
| `pnpm preview:web`                  | Alias for starting the built web app                |
| `pnpm db:generate`                  | Generate Prisma Client                              |
| `pnpm db:migrate --name <name>`     | Create and apply a migration                        |
| `pnpm db:studio`                    | Open Prisma Studio                                  |

Add shadcn/ui components from `apps/web` with `pnpm dlx shadcn@latest add <component>`. The web app already includes a Button and `components.json`.
