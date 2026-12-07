# Prisma and PostgreSQL

## Local setup

Copy `apps/api/.env.example` to `apps/api/.env` if the file is missing. The example connects to the Compose development database at `127.0.0.1:5433/nexus_dev`. Run commands from the repo root.

| Setting        | Used by                                     |
| -------------- | ------------------------------------------- |
| `DATABASE_URL` | Express API and seed scripts                |
| `DIRECT_URL`   | Prisma CLI, including migrations and Studio |

Keep both local URLs on the same database. Shell variables override dotenv values. The API also checks `apps/api/.env.local` first, so a database override there can make the API and Prisma use different connections.

```sh
docker compose up -d --wait db
pnpm --filter @nexus/api exec prisma migrate deploy
pnpm db:generate
```

## Common commands

| Task                                                     | Command                                               |
| -------------------------------------------------------- | ----------------------------------------------------- |
| Apply migration files already in Git to local PostgreSQL | `pnpm --filter @nexus/api exec prisma migrate deploy` |
| Create and apply a new local migration                   | `pnpm db:migrate --name describe_the_change`          |
| Check the migration history                              | `pnpm --filter @nexus/api exec prisma migrate status` |
| Regenerate the client after editing the schema           | `pnpm db:generate`                                    |
| Browse local records                                     | `pnpm db:studio`                                      |

The schema is in `apps/api/prisma/schema.prisma`. Review the SQL in `apps/api/prisma/migrations` and commit new migration files with their application change. Preserve files that have already been applied. Import the Prisma client through `apps/api/src/lib/db.ts` and types from the generated client under `apps/api/src/generated/prisma`.

## Seeding accounts and departments

- For the four local starter accounts, set `DEV_SEED_PASSWORD` in `apps/api/.env` and run `pnpm --filter @nexus/api db:seed:dev`. The seed checks for the local `nexus_dev` database and preserves existing credentials.
- To bootstrap an empty database, use `BOOTSTRAP_EMAIL` and `BOOTSTRAP_PASSWORD` with the repository's `db:seed` command. It creates the first Superadmin when needed and seeds default departments and services. Optional `ADMIN_BOOTSTRAP_EMAIL` and `ADMIN_BOOTSTRAP_PASSWORD` create a separate Admin. Use an authorized database, verify the target first, and remove bootstrap secrets after use.
- For local development, `pnpm --filter @nexus/api db:seed:services` seeds the default departments and catalog. The five-account Supabase reset preserves existing passwords and permissions. See [Deployment and data reset](deployment.md#4-optional-data-reset-that-keeps-five-accounts).

## Hosted release connections

Use the [Database release workflow](deployment.md#3-apply-hosted-migrations-and-deploy) for Supabase. Set these as separate GitHub environment secrets for staging and production. The hosted API uses its own runtime connection.

| Secret         | Connection                                                                                                         |
| -------------- | ------------------------------------------------------------------------------------------------------------------ |
| `DATABASE_URL` | API runtime role. Use a direct or shared session connection on port 5432, or shared transaction mode on port 6543. |
| `DIRECT_URL`   | Dedicated migration role. Use a direct or shared session connection on port 5432.                                  |

Copy the host and username format from **Connect** in Supabase. URL-encode credentials. For the shared pooler, set `SUPABASE_POOLER_HOST` to its exact hostname in the matching GitHub environment. The workflow accepts optional `schema=public` and `sslmode=require` or `sslmode=verify-full`. The runtime transaction connection can also use `pgbouncer=true`. The release config validates TLS with the bundled Supabase CA.

Grant the runtime role its application access and `SELECT` on `public._prisma_migrations`. For a fresh database, arrange default privileges for objects created by the migration role. The release job verifies both connections reach the same writable database and checks the applied schema through the runtime role.

## Health checks

| Endpoint        | Checks                                                         |
| --------------- | -------------------------------------------------------------- |
| `/api/health`   | Express process is responding                                  |
| `/api/db-check` | Runtime PostgreSQL connection works                            |
| `/api/ready`    | Schema and applied migration history match the running release |

If Prisma reports drift or asks to reset, check the target and compare its migration history before proceeding. For hosted TLS failures, verify the connection endpoint and the trusted CA. Keep TLS verification enabled.
