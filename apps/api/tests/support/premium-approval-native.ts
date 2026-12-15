import assert from "node:assert/strict"
import { randomBytes } from "node:crypto"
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

export async function startPremiumApprovalNativeApp(t: TestContext) {
  const url = process.env.PREMIUM_APPROVAL_NATIVE_URL
  assert.match(
    url ?? "",
    /^postgresql:\/\/postgres@127\.0\.0\.1:55442\/approval_utf8(?:_\d+)?$/,
  )
  const db = new pg.Client({
    connectionString: url,
    options: "-c timezone=UTC",
  })
  await db.connect()
  const location = await db.query<{ directory: string }>(
    "SELECT current_setting('data_directory') AS directory",
  )
  assert.match(
    location.rows[0]!.directory.replaceAll("\\", "/"),
    /\/\.test-build\/phase426approval-disposable$/,
  )
  assert.equal(
    (await db.query("SELECT to_regclass('public.\"Employee\"') AS existing"))
      .rows[0].existing,
    null,
  )
  for (const name of await migrationNames())
    await db.query(await readMigration(name))
  const oldUrl = process.env.DATABASE_URL
  const oldSecret = process.env.JWT_SECRET
  process.env.DATABASE_URL = url
  process.env.JWT_SECRET = randomBytes(32).toString("base64url")
  const prisma = getPrisma()!
  const { server, origin } = await listen(createApp())
  t.after(async () => {
    await closeServer(server)
    await disconnectPrisma()
    await db.end()
    if (oldUrl === undefined) delete process.env.DATABASE_URL
    else process.env.DATABASE_URL = oldUrl
    if (oldSecret === undefined) delete process.env.JWT_SECRET
    else process.env.JWT_SECRET = oldSecret
  })
  return { prisma, base: `${origin}/api`, db }
}
