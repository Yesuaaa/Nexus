import { execFile } from "node:child_process"
import { resolve } from "node:path"
import { promisify, stripVTControlCharacters } from "node:util"
import pg from "pg"
import { checkSchemaReadiness } from "../dist/features/health/schema-readiness.js"
import { databasePoolConfig, getPrisma } from "../dist/lib/db.js"
import {
  applyAuthEmailMigration,
  authEmailMigration,
} from "./auth-email-release.mjs"
import {
  hostedDatabaseTarget,
  isLocalMigrationTarget,
} from "./migration-targets.mjs"
import {
  RuntimePermissionsError,
  verifyHostedRuntimePermissions,
} from "./runtime-permissions.mjs"

const run = promisify(execFile)

function validateUrl(value) {
  const url = new URL(value)
  if (
    !["postgresql:", "postgres:"].includes(url.protocol) ||
    !url.pathname.slice(1) ||
    url.searchParams.getAll("schema").some((schema) => schema !== "public")
  ) {
    throw new Error("Expected a PostgreSQL URL for the public schema")
  }
  return url
}

function releaseConnection(connectionString) {
  return new pg.Client({
    ...databasePoolConfig(connectionString),
    connectionTimeoutMillis: 5_000,
  })
}

async function databaseIdentity(connectionString) {
  const client = releaseConnection(connectionString)
  try {
    await client.connect()
    const {
      rows: [identity],
    } = await client.query({
      text: `
      SELECT datname AS name, oid::text AS oid,
             extract(epoch FROM pg_postmaster_start_time())::text AS instance,
             current_user AS role,
             (SELECT r.oid::text FROM pg_catalog.pg_roles r WHERE r.rolname = current_user) AS "roleOid"
      FROM pg_catalog.pg_database
      WHERE datname = current_database()
        AND current_schema() = 'public'
        AND NOT pg_is_in_recovery()
        AND current_setting('transaction_read_only') = 'off'
    `,
      query_timeout: 3_000,
    })
    return identity
  } finally {
    await client.end()
  }
}

function runPrisma(env, command, hosted) {
  const args = [
    resolve("node_modules/prisma/build/index.js"),
    "migrate",
    ...command,
  ]
  if (hosted) args.push("--config", "prisma.release.config.ts")
  return run(process.execPath, args, { env })
}

async function deployAuthEmailMigration(directUrl, env, runtimeOid) {
  const client = releaseConnection(directUrl)
  try {
    await client.connect()
    const recorded = await verifyHostedRuntimePermissions(client, runtimeOid)
    if (recorded) return
  } finally {
    await client.end()
  }

  // Prisma applies the checked-in predecessors first, including on a new DB.
  // Keep the source files and the migration checksums intact.
  await runPrisma(
    { ...env, NEXUS_RELEASE_AUTH_EMAIL_PREFIX: "1" },
    ["deploy"],
    true,
  )

  const migration = releaseConnection(directUrl)
  try {
    await migration.connect()
    await applyAuthEmailMigration(migration, runtimeOid)
  } finally {
    await migration.end()
  }
  // The release config uses the full source directory to record its checksum.
  await runPrisma(env, ["resolve", "--applied", authEmailMigration], true)
}

async function deploy() {
  const runtimeUrl = process.env.DATABASE_URL
  const directUrl = process.env.DIRECT_URL || runtimeUrl
  const hosted = Object.hasOwn(process.env, "NEXUS_MIGRATION_ENVIRONMENT")
  const env = { ...process.env, DIRECT_URL: directUrl, NO_COLOR: "1" }
  delete env.PRISMA_SCHEMA_DISABLE_ADVISORY_LOCK
  delete env.NEXUS_RELEASE_AUTH_EMAIL_PREFIX

  let runtimeOid
  try {
    validateUrl(runtimeUrl)
    const direct = validateUrl(directUrl)
    let runtimeRole
    let migrationRole
    if (hosted) {
      runtimeRole = hostedDatabaseTarget(runtimeUrl, "runtime").role
      migrationRole = hostedDatabaseTarget(
        process.env.DIRECT_URL,
        "migration",
      ).role
      if (runtimeRole === migrationRole) {
        throw new Error("Hosted migrations require a dedicated database role")
      }
    } else if (
      !isLocalMigrationTarget(runtimeUrl) ||
      !isLocalMigrationTarget(directUrl)
    ) {
      throw new Error("Local releases require local database targets")
    }
    if (direct.searchParams.getAll("pgbouncer").includes("true")) {
      throw new Error("Expected a direct or session-pooled migration URL")
    }
    const runtime = await databaseIdentity(runtimeUrl)
    if (!runtime || (hosted && runtime.role !== runtimeRole)) {
      throw new Error("Unexpected database runtime role")
    }
    const directTarget = await databaseIdentity(directUrl)
    if (
      !directTarget ||
      runtime.name !== directTarget.name ||
      runtime.oid !== directTarget.oid ||
      runtime.instance !== directTarget.instance
    ) {
      throw new Error("Database targets differ")
    }
    if (hosted) {
      if (directTarget.role !== migrationRole) {
        console.error(
          "Migration preflight failed. DIRECT_URL did not connect as the configured dedicated migration role.",
        )
        return 1
      }
      runtimeOid = runtime.roleOid
    }
  } catch {
    console.error(
      "Migration preflight failed. Verify the release environment and that both URLs reach the approved writable database and public schema. Hosted releases require separate runtime and migration roles.",
    )
    return 1
  }

  try {
    if (hosted) await deployAuthEmailMigration(directUrl, env, runtimeOid)
    await runPrisma(env, ["deploy"], hosted)
  } catch (error) {
    if (error instanceof RuntimePermissionsError) {
      console.error(`Migration preflight failed. ${error.message}`)
      return 1
    }
    const stderr = stripVTControlCharacters(error?.stderr ?? "")
    const code = /^Error:\s*(P\d{4})\b/m.exec(stderr)?.[1]
    const sqlstate = /^[0-9A-Z]{5}$/.test(error?.code ?? "")
      ? error.code
      : undefined
    console.error(
      `Migration deployment failed${code || sqlstate ? ` (${code || sqlstate})` : ""}. Inspect the migration ledger in a restricted operator session.`,
    )
    return 1
  }

  if (hosted) {
    const client = releaseConnection(runtimeUrl)
    try {
      await client.connect()
      const {
        rows: [identity],
      } = await client.query("SELECT current_user::regrole::oid::text AS oid")
      if (identity?.oid !== runtimeOid) {
        throw new RuntimePermissionsError(
          "The API database role changed during the release. Verify DATABASE_URL before continuing.",
        )
      }
      await verifyHostedRuntimePermissions(client, runtimeOid, {
        fullyMigrated: true,
      })
    } catch (error) {
      const message =
        error instanceof RuntimePermissionsError
          ? error.message
          : "The runtime connection could not verify hosted database permissions."
      console.error(`Migration postflight failed. ${message}`)
      return 1
    } finally {
      await client.end()
    }
  }

  if (!(await checkSchemaReadiness(true))) {
    console.error(
      "Migration postflight failed. The runtime connection could not verify the release schema and migration ledger.",
    )
    return 1
  }
  console.log("Prisma migrations deployed and runtime verification passed.")
  return 0
}

try {
  process.exitCode = await deploy()
} finally {
  await getPrisma()
    ?.$disconnect()
    .catch(() => {
      console.error("Could not close the migration verification connection.")
      process.exitCode = 1
    })
}
