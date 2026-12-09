import { execFile } from "node:child_process"
import { resolve } from "node:path"
import { promisify, stripVTControlCharacters } from "node:util"
import pg from "pg"
import { checkSchemaReadiness } from "../dist/features/health/schema-readiness.js"
import { databasePoolConfig, getPrisma } from "../dist/lib/db.js"
import {
  authEmailReleaseApplicationName,
  hostedDatabaseTarget,
  isLocalMigrationTarget,
} from "./migration-targets.mjs"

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

async function databaseIdentity(connectionString, applicationName) {
  const client = new pg.Client({
    ...databasePoolConfig(connectionString),
    application_name: applicationName,
    connectionTimeoutMillis: 5_000,
    query_timeout: 3_000,
  })
  try {
    await client.connect()
    const {
      rows: [identity],
    } = await client.query(`
      SELECT datname AS name, oid::text AS oid,
             extract(epoch FROM pg_postmaster_start_time())::text AS instance,
             current_user AS role,
             (SELECT r.oid::text FROM pg_catalog.pg_roles r WHERE r.rolname = current_user) AS "roleOid",
             current_setting('application_name') AS "applicationName"
      FROM pg_catalog.pg_database
      WHERE datname = current_database()
        AND current_schema() = 'public'
        AND NOT pg_is_in_recovery()
        AND current_setting('transaction_read_only') = 'off'
    `)
    return identity
  } finally {
    await client.end()
  }
}

async function deploy() {
  const runtimeUrl = process.env.DATABASE_URL
  const directUrl = process.env.DIRECT_URL || runtimeUrl
  const hosted = Object.hasOwn(process.env, "NEXUS_MIGRATION_ENVIRONMENT")
  const env = { ...process.env, DIRECT_URL: directUrl, NO_COLOR: "1" }
  delete env.PRISMA_SCHEMA_DISABLE_ADVISORY_LOCK
  delete env.NEXUS_RELEASE_RUNTIME_ROLE_OID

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
    const applicationName = hosted
      ? authEmailReleaseApplicationName(runtime.roleOid)
      : undefined
    const directTarget = await databaseIdentity(directUrl, applicationName)
    if (
      !directTarget ||
      runtime.name !== directTarget.name ||
      runtime.oid !== directTarget.oid ||
      runtime.instance !== directTarget.instance
    ) {
      throw new Error("Database targets differ")
    }
    if (hosted) {
      if (
        directTarget.role !== migrationRole ||
        ![applicationName, `Supavisor - ${applicationName}`].includes(
          directTarget.applicationName,
        )
      ) {
        console.error(
          "Migration preflight failed. Verify that the migration connection preserves its application name and uses the dedicated migration role.",
        )
        return 1
      }
      env.NEXUS_RELEASE_RUNTIME_ROLE_OID = runtime.roleOid
    }
  } catch {
    console.error(
      "Migration preflight failed. Verify the release environment and that both URLs reach the approved writable database and public schema. Hosted releases require separate runtime and migration roles.",
    )
    return 1
  }

  try {
    const args = [
      resolve("node_modules/prisma/build/index.js"),
      "migrate",
      "deploy",
    ]
    if (hosted) args.push("--config", "prisma.release.config.ts")
    await run(process.execPath, args, { env })
  } catch (error) {
    const stderr = stripVTControlCharacters(error?.stderr ?? "")
    const code = /^Error:\s*(P\d{4})\b/m.exec(stderr)?.[1]
    console.error(
      `Prisma migration deployment failed${code ? ` (${code})` : ""}. Inspect the migration ledger in a restricted operator session.`,
    )
    return 1
  }

  if (!(await checkSchemaReadiness())) {
    console.error(
      "Migration postflight failed. The runtime connection could not verify the release schema and migration ledger.",
    )
    return 1
  }
  console.log("Prisma migrations deployed and runtime schema verified.")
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
