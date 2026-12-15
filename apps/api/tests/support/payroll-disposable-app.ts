import assert from "node:assert/strict"
import { randomBytes } from "node:crypto"
import type { TestContext } from "node:test"
import pg from "pg"
import { createApp } from "../../src/app.js"
import { disconnectPrisma, getPrisma } from "../../src/lib/db.js"
import { closeServer, listen, startPgliteApp } from "./pglite-app.js"

export async function startPayrollDisposableApp(t: TestContext) {
  if (
    process.env.PAYROLL_BENEFITS_NATIVE !== "1" &&
    process.env.PAYROLL_FINAL_PAY_NATIVE !== "1"
  )
    return startPgliteApp(t)
  const password = process.env.PAYROLL_POSTGRES_TEST_PASSWORD
  assert.match(password ?? "", /^[a-f0-9]{32}$/)
  const ownedUrl = `postgresql://payroll_91b:${password}@127.0.0.1:55433/nexus_payroll_91b?sslmode=disable`
  assert.equal(
    process.env.DATABASE_URL === ownedUrl &&
      process.env.DIRECT_URL === ownedUrl,
    true,
  )
  assert.equal(process.env.NODE_ENV, "test")
  const db = new pg.Client({ connectionString: ownedUrl })
  await db.connect()
  t.after(() => db.end())
  const { rows } = await db.query(
    "SELECT current_setting('data_directory') AS directory, version()",
  )
  assert.match(
    rows[0].directory,
    /[/\\]phase3-native-windows[/\\]cluster-[a-f0-9]{32}$/,
  )
  assert.match(rows[0].version, /^PostgreSQL /)
  const prisma = getPrisma()!
  assert.equal(await prisma.payrollConfiguration.count(), 0)
  process.env.JWT_SECRET = randomBytes(32).toString("base64url")
  const { server, origin } = await listen(createApp())
  t.after(async () => {
    await closeServer(server)
    await disconnectPrisma()
  })
  return { prisma, base: origin + "/api" }
}
