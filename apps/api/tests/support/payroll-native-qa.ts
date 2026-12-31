import assert from "node:assert/strict"
import type { TestContext } from "node:test"
import pg from "pg"
import { createApp } from "../../src/app.js"
import { disconnectPrisma, getPrisma } from "../../src/lib/db.js"
import {
  closeServer,
  listen,
  migrationNames,
  readMigration,
} from "./pglite-app.js"

/** Explicitly opted in, empty, isolated native PostgreSQL cluster only. */
export async function startNativePayrollQa(t: TestContext) {
  const url = process.env.PAYROLL_BANK_NATIVE_URL ?? ""
  assert.match(
    url,
    /^postgresql:\/\/payroll_qa:[a-f0-9]{32}@127\.0\.0\.1:55443\/postgres$/,
  )
  assert.equal(process.env.DATABASE_URL, url)
  assert.equal(process.env.DIRECT_URL, url)
  assert.equal(process.env.NODE_ENV, "test")
  assert.equal(process.env.PAYROLL_XENDIT_TEST_ENABLED, "false")
  assert.equal(process.env.PAYROLL_XENDIT_PAUSE_NEW_DISPATCH, "true")
  assert.equal(process.env.PAYROLL_LOCAL_SIMULATOR, "false")
  const holder = new pg.Client({ connectionString: url })
  await holder.connect()
  t.after(() => holder.end())
  const { rows } = await holder.query<{
    directory: string
    existing: string | null
    name: string
    role: string
  }>(
    `SELECT current_setting('data_directory') AS directory, to_regclass('public."Employee"') AS existing, current_database() AS name, current_user AS role`,
  )
  const identity = rows[0]!
  assert.match(
    identity.directory.replaceAll("\\", "/"),
    /\/\.test-build\/payroll-stabilization-[a-f0-9]{32}$/,
  )
  assert.equal(identity.existing, null)
  assert.equal(identity.name, "postgres")
  assert.equal(identity.role, "payroll_qa")
  const migrations = await migrationNames()
  for (const name of migrations) await holder.query(await readMigration(name))
  t.diagnostic(`Applied ${migrations.length} native PostgreSQL migrations`)
  const prisma = getPrisma()!
  t.after(disconnectPrisma)
  const { server, origin } = await listen(createApp())
  t.after(() => closeServer(server))
  return { prisma, base: `${origin}/api` }
}
