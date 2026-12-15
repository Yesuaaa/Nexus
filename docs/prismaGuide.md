# Prisma Guide

## Client Management related records

The `20261027100000_client_related_records` migration adds `ServiceRequest` and `Project` tables, status enums, and client lookup indexes. Both `clientId` foreign keys reference `User.id`; requests also reference `Service.id` through `serviceId`. Deleting a referenced client or service is restricted to preserve history. Existing client accounts remain `User` records with role `USER`. No existing account rows are transformed and no sample data is inserted. See [Client Management](features/client-management.md) for fields, statuses and read endpoints.

Apply with `pnpm --filter @nexus/api exec prisma migrate deploy`, then regenerate with `pnpm db:generate` and restart the API. The client drawer will show saved records associated with the selected client's User ID; an account with no related rows has a genuine empty tab. Requests/projects created through Prisma receive generated CUIDs and maintained timestamps; raw SQL inserts must provide `id` and `updatedAt` as well as required foreign keys.

This guide covers the Prisma 7 setup in Nexus. Run all commands from the repository root. The API uses PostgreSQL through Prisma Client and the `@prisma/adapter-pg` driver adapter.

## Project files

| File or directory                                                   | Purpose                                                                   |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| [`apps/api/prisma/schema.prisma`](../apps/api/prisma/schema.prisma) | Models, relations, enums, and client generator                            |
| [`apps/api/prisma/migrations`](../apps/api/prisma/migrations)       | Versioned SQL migrations; commit these with schema changes                |
| [`apps/api/prisma.config.ts`](../apps/api/prisma.config.ts)         | CLI connection URL, schema path, migrations path, and seed command        |
| [`apps/api/prisma/seed/seed.ts`](../apps/api/prisma/seed/seed.ts)   | Bootstrap accounts, development accounts, departments, and services       |
| [`apps/api/prisma/demo-seed`](../apps/api/prisma/demo-seed)         | Demo data scripts, showcase fixtures, and the local cover backfill        |
| [`apps/api/src/lib/db.ts`](../apps/api/src/lib/db.ts)               | Shared Prisma Client and PostgreSQL connection pool                       |
| `apps/api/src/generated/prisma`                                     | Generated client; ignored by Git and regenerated locally or during builds |
| `apps/api/.env`                                                     | Local API credentials; ignored by Git                                     |

The schema contains `User`, `Session`, `Department`, `Team`, and the starter `ExampleItem` model. Roles are `SUPERADMIN`, `ADMIN`, `STAFF`, and `USER`.

## First-time setup

Install dependencies, then copy the environment template only if `apps/api/.env` does not already exist:

```powershell
pnpm install
Copy-Item apps/api/.env.example apps/api/.env
```

On macOS or Linux, use `cp apps/api/.env.example apps/api/.env` for the copy step.

The values in [`apps/api/.env.example`](../apps/api/.env.example) match the local database started by `docker compose up -d --wait db`.

| Variable       | Used by                            | Connection                                                                |
| -------------- | ---------------------------------- | ------------------------------------------------------------------------- |
| `DATABASE_URL` | API runtime and seed script        | `127.0.0.1:5433/nexus_dev` on the host, or `db:5432/nexus_dev` in Compose |
| `DIRECT_URL`   | Prisma CLI, migrations, and Studio | Same local connection as `DATABASE_URL`                                   |

Both URLs should point to the same project and database. `prisma.config.ts` loads `apps/api/.env` when invoked through the filtered commands below. Shell environment variables take precedence over values loaded by dotenv. The API's `getPrisma()` uses `DATABASE_URL`, falling back to `DIRECT_URL` if it is unset.

Keep local database credentials in the API environment. Configure hosted credentials in GitHub as described under [Releasing to Supabase](#releasing-to-supabase).

Apply the repository's existing migrations and generate the client:

```sh
pnpm --filter @nexus/api exec prisma migrate deploy
pnpm db:generate
pnpm --filter @nexus/api exec prisma migrate status
```

This initializes a new database from migration history or applies pending migrations to an existing one. Confirm the target database before running the deploy command.

## Common commands

| Task                                              | Command                                                                                |
| ------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Check the installed version                       | `pnpm --filter @nexus/api exec prisma --version`                                       |
| Validate the schema                               | `pnpm --filter @nexus/api exec prisma validate`                                        |
| Format the schema                                 | `pnpm --filter @nexus/api exec prisma format`                                          |
| Generate Prisma Client                            | `pnpm db:generate`                                                                     |
| Create and apply a development migration          | `pnpm --filter @nexus/api exec prisma migrate dev --name migration_name`               |
| Create a migration for SQL review before applying | `pnpm --filter @nexus/api exec prisma migrate dev --name migration_name --create-only` |
| Apply existing migrations                         | `pnpm --filter @nexus/api exec prisma migrate deploy`                                  |
| Compare migration history with the database       | `pnpm --filter @nexus/api exec prisma migrate status`                                  |
| Run the seed script                               | `pnpm --filter @nexus/api db:seed`                                                     |
| Open Prisma Studio                                | `pnpm db:studio`                                                                       |
| Typecheck the API and regenerate the client       | `pnpm --filter @nexus/api typecheck`                                                   |

Generating the client updates TypeScript code; it does not update database tables. Prisma 7 requires explicit client generation and seeding after migrations. Nexus's API `dev`, `build`, `typecheck`, and `test` scripts already generate the client. See the [Prisma 7 CLI reference](https://www.prisma.io/docs/orm/v7/reference/prisma-cli-reference).

The seed script creates the standard company departments and the five catalog services (Brand Identity Design, Customer Onboarding, Landing Page Optimization, Marketing Analytics & Reporting, and Technical SEO Audit) with their packages, key benefits, cover image paths, and department assignments. It matches the catalog published by migration `20261207100000_replace_legacy_service_catalog` and never recreates the 15 retired listings. The seed creates the catalog only on a database that has never had one: no services, and no Service Management change still in the 30-day operation log. Once any service exists, rerunning the seed never creates, recreates, or changes a service, so services an admin deleted or renamed are not added back, and every existing service keeps its description, availability, departments, packages, prices, and key benefits.

To seed only the prerequisite departments and services without processing account bootstrap variables, run:

```sh
pnpm --filter @nexus/api db:seed:services
```

`db:seed:services:additional` seeds the same catalog but only the departments it uses.

```sh
pnpm --filter @nexus/api db:seed:services:additional
```

Migration `20261207100000_replace_legacy_service_catalog` publishes the five newer services with their packages, cover images, and department assignments and deactivates listings whose names and descriptions match the original seed. Migration `20261207110000_delete_unused_legacy_services` deletes those retired listings when they have no booking or inquiry history. Apply both to hosted production through the Database release workflow.

## Changing the schema

Use a development database when authoring migrations.

1. Edit `apps/api/prisma/schema.prisma`.
2. Format and validate it:

   ```sh
   pnpm --filter @nexus/api exec prisma format
   pnpm --filter @nexus/api exec prisma validate
   ```

3. Create the migration without applying the new SQL yet:

   ```sh
   pnpm --filter @nexus/api exec prisma migrate dev --name describe_your_change --create-only
   ```

4. Review the new `migration.sql` in `apps/api/prisma/migrations`. Check defaults and how the SQL handles existing rows, especially when adding required fields or changing relations.
5. Apply the pending migration to your development database, regenerate the client, and check the API:

   ```sh
   pnpm --filter @nexus/api exec prisma migrate dev
   pnpm db:generate
   pnpm --filter @nexus/api typecheck
   pnpm --filter @nexus/api test
   ```

6. Commit the schema and new migration together. Generated client files stay out of Git. Restart an already-running API after regenerating the client.

`migrate dev`, including `--create-only`, checks migration history and can request a reset when it detects drift. Do not accept a reset on a database containing data you need. Avoid changing SQL migrations that have already been applied; make a new migration for the correction.

Development migrations use a temporary shadow database. If the database user cannot create one, configure a separate disposable database using `datasource.shadowDatabaseUrl` in `prisma.config.ts`. This project does not configure one by default. Never use your application database as the shadow database. See [Prisma's shadow database guide](https://www.prisma.io/docs/orm/v7/prisma-migrate/understanding-prisma-migrate/shadow-database) and [Prisma 7 configuration reference](https://www.prisma.io/docs/orm/v7/reference/prisma-config-reference).

## Applying changes after pulling code or deploying

When the migration already exists in the repository, apply it without creating another migration:

```sh
pnpm --filter @nexus/api exec prisma migrate status
pnpm --filter @nexus/api exec prisma migrate deploy
pnpm db:generate
pnpm --filter @nexus/api exec prisma migrate status
```

The first status check can exit with a nonzero status when migrations are pending. `migrate deploy` applies pending SQL migrations and uses the existing migration files. Run these commands against your local database, then restart the API with the updated client.

The account deactivation feature adds `User.isActive` in `20261026090000_account_status`. Apply that migration before starting the updated API. Existing and new users default to active. Application deactivation also revokes sessions and enforces permissions; use Account Management for that action. See [the access control documentation](rbac.md).

Service Management adds the `Service` table in `20261026120000_add_services`. The `20261026170000_allow_multiple_service_departments` migration converts its original single-department foreign key into a many-to-many relationship and preserves every existing assignment. Each service requires at least one valid department; the API prevents deleting a department while any service still uses it. Service deactivation keeps the row and all department relationships intact.

Development Compose sets both database URLs to its local `db` service and applies pending migrations at API startup. Host Prisma commands use `apps/api/.env`. Production Compose gets its URLs from the deployment environment and uses a separate migration job.

## Releasing to Supabase

The [Database release workflow](../.github/workflows/release.yml) applies checked-in migrations to one production Supabase project. Configure these GitHub settings once.

| GitHub setting                                                 | Name                              | Value                                                                                              |
| -------------------------------------------------------------- | --------------------------------- | -------------------------------------------------------------------------------------------------- |
| Settings → Secrets and variables → Actions → Variables         | `PRODUCTION_SUPABASE_PROJECT_REF` | The project ID from the Supabase dashboard URL                                                     |
| Settings → Environments → `production` → Environment secrets   | `DATABASE_URL`                    | The runtime connection string for the production project                                           |
| Settings → Environments → `production` → Environment secrets   | `DIRECT_URL`                      | The migration connection string for the same project using a separate database role on port `5432` |
| Settings → Environments → `production` → Environment variables | `SUPABASE_POOLER_HOST`            | The pooler hostname if either URL uses the Supabase pooler                                         |

Use a direct or session-pooler connection for `DIRECT_URL`. The runtime role needs application privileges and `SELECT` on `public._prisma_migrations`. Set default privileges for the migration role's new objects before the first release. If using the transaction pooler for `DATABASE_URL`, use port `6543` with `pgbouncer=true`.

Use the same database role in the workflow's `DATABASE_URL` and the deployed API's `DATABASE_URL`. The hosted release checks that role against the installed Auth Email, Project Chats consultation, and Workforce Logs window policies before applying migrations. Afterward, it checks the policies and table permissions again through the runtime connection. If you need to replace the database role, coordinate a new migration to transfer its permissions before switching the deployed API to the new role.

Once CI passes on `main`, verify the backup. For releases that require a schema change before the API can serve traffic, pause ingress, run **Actions → Database release → Run workflow** on `main`, deploy the API from that commit after the workflow succeeds, then check `/api/ready` before resuming ingress and promoting the web build.

The Payroll, Project Chats consultation, Workforce Logs window, and invoice settlement migrations support a staged rollout when the earlier required migrations are already applied. Deploy the compatible API build from `main` to every replica first. Verify `/api/ready` on each replica and drain the preceding build before dispatching the protected database workflow from the same commit. Attendance writes continue during the migration. Payroll, payroll summaries, and Cash Planning return `503` until the Payroll migrations and their access controls are applied. Workforce Logs returns `503` until its shared window migration is recorded. Consultation scheduling and the newer invoice settlement features become available after their respective schema checks pass. Promote the web build after the workflow verifies the complete ledger and schema. Keep the compatible API build available for recovery.

The Payroll rollout revokes default table grants for Supabase client roles under the migration identity before new tables are created. The final Payroll migration removes existing client grants on payroll and compensation tables and applies row-level policies for the verified API runtime role. Keep that role's application grants in place. The migration fails if a client role still inherits access or if the API identity lacks read access to a protected table.

## Seeding accounts and departments

For production, use the [Database seed workflow](../.github/workflows/seed.yml) after the database schema is ready. In GitHub, open **Actions → Database seed → Run workflow**, select `main`, and choose a seed.

| Selection                        | Data seeded                                           |
| -------------------------------- | ----------------------------------------------------- |
| `service-catalog`                | Standard departments and the initial service catalog  |
| `bootstrap-accounts`             | First Superadmin and, if configured, a separate Admin |
| `bootstrap-accounts-and-catalog` | Bootstrap accounts, departments, and catalog          |

The workflow uses the `production` environment and the same `DATABASE_URL`, `PRODUCTION_SUPABASE_PROJECT_REF`, and `SUPABASE_POOLER_HOST` settings as the release. Configure required reviewers on `production` if dispatches should require a reviewer. For the account options, add `BOOTSTRAP_EMAIL` and `BOOTSTRAP_PASSWORD` as `production` environment secrets, and add both `ADMIN_BOOTSTRAP_EMAIL` and `ADMIN_BOOTSTRAP_PASSWORD` if a separate Admin is wanted. Remove the bootstrap secrets after setup.

Production seeds use the API runtime database role and share the database release concurrency group. The workflow runs only the selected seed against the existing schema. Its choices cover initial production data.

### Seeding locally

For the first Superadmin, add these variables to `apps/api/.env`, replacing the example values:

```dotenv
BOOTSTRAP_EMAIL="superadmin@example.com"
BOOTSTRAP_PASSWORD="replace-with-a-unique-password-of-at-least-12-characters"
```

Optionally add a separate Admin:

```dotenv
ADMIN_BOOTSTRAP_EMAIL="admin@example.com"
ADMIN_BOOTSTRAP_PASSWORD="replace-with-another-unique-password-of-at-least-12-characters"
```

Then run:

```sh
pnpm --filter @nexus/api db:seed
```

The seed uses the runtime connection from `getPrisma()` and runs these steps in order:

1. Create a Superadmin if none exists. An existing Superadmin causes this step to be skipped, even if inactive. Otherwise, valid bootstrap credentials and an unused email are required.
2. Create the optional Admin if both Admin variables are supplied. An existing Admin with that email is skipped; another role using the email causes an error.
3. Create the Executive, Administration, Advertising, Marketing, Customer Success, SEO, and Information Technology departments that do not exist yet. A department that already uses one of those names or codes (`EXEC`, `ADMIN`, `ADV`, `MKT`, `CS`, `SEO`, `IT`), including one an admin renamed, is left unchanged.
4. Create the five catalog services if the database has never had a service catalog. Existing services are not changed.

The seed does not reset existing account passwords or reactivate accounts. If an earlier step fails, later steps do not run. Remove bootstrap passwords from the environment after setup.

## Browsing data

```sh
pnpm db:studio
```

Studio uses the CLI connection configured through `DIRECT_URL`. Edits in Studio write directly to the database and bypass API permissions and workflows. For account access changes, use Account Management so the API handles session revocation.

The `db:studio` launcher loads `apps/api/.env` and starts the installed Prisma CLI with a trusted CA. It uses the certificate specified by `sslrootcert`, then `NODE_EXTRA_CA_CERTS`, or the repository's `certs/supabase-root-2021.crt` for Supabase connections. Studio 0.33 uses a different PostgreSQL driver from the API and migrations; the launcher passes the CA through `NODE_EXTRA_CA_CERTS` instead of forwarding `sslrootcert` to PostgreSQL. TLS verification remains enabled. Restart Studio after changing connection or certificate settings.

## Troubleshooting

| Symptom                                                               | What to check                                                                                                                                                                                                                                                                                   |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DIRECT_URL` missing or CLI datasource error                          | Set `DIRECT_URL` in `apps/api/.env` and use `pnpm --filter @nexus/api exec prisma ...` from the repository root.                                                                                                                                                                                |
| Missing generated client or TypeScript does not recognize a new field | Run `pnpm db:generate`, then restart the API or editor TypeScript service.                                                                                                                                                                                                                      |
| Database column or table does not exist                               | Check `migrate status` and apply the pending migrations. Generating the client alone does not change the database.                                                                                                                                                                              |
| Connection fails or times out                                         | Confirm the selected project, hostname, credentials, and network access. For IPv4-only networks, use the session pooler URL for `DIRECT_URL` as described in the environment template.                                                                                                          |
| TLS certificate error                                                 | Check the database CA certificate and URL-encoded absolute `sslrootcert` path. Runtime SSL settings also live in `apps/api/src/lib/db.ts`; CLI and API connection behavior can differ.                                                                                                          |
| Studio: `Could not load schema metadata`                              | Run `pnpm db:studio` to use the CA-aware launcher. A `self-signed certificate in certificate chain` error means the CA is missing; it does not establish a permissions problem. If it persists, inspect the underlying connection error and confirm `DIRECT_URL` targets the intended database. |
| Shadow database permission error                                      | Use a development database with the required permissions, or configure a separate disposable shadow database. Existing migration deployment does not require one.                                                                                                                               |
| Drift or reset prompt                                                 | Stop and compare the actual database with migration history. Preserve needed data before choosing a recovery approach.                                                                                                                                                                          |
| Seed skips an existing account                                        | The seed deliberately preserves accounts and passwords; use the application to manage existing accounts.                                                                                                                                                                                        |

To check runtime connectivity, start the API and open `http://localhost:3001/api/db-check`. Its `SELECT 1` probe checks connectivity, not whether all migrations have been applied. `/api/health` only checks that the API is running.

## Public Services and guest inquiry storage

The public Services feature adds ServiceInquiry and ServiceInquiryStatus. The entity stores a service association, bounded visitor contact information and requirements, a unique submission key and duplicate fingerprint, PENDING/CONTACTED/CLOSED/SPAM status, latest reviewer/note/time, optimistic version, and creation/update times. Service deletion is restricted when inquiry history exists. Reviewer deletion sets its association to null.

Inquiries are independent of ServiceRequest, RequestConversation, Project, and payment/invoice workflows. Schema, indexes, migration instructions, public field projections, and API contracts are documented in [public Services and inquiries](features/public-services-inquiries.md).
