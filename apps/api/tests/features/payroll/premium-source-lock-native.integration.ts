import assert from "node:assert/strict"
import { test } from "node:test"
import pg from "pg"
import { PrismaPg } from "@prisma/adapter-pg"
import { Prisma, PrismaClient } from "../../../src/generated/prisma/client.js"
import { lockPayrollPremiumSources } from "../../../src/shared/db/locks.js"

test(
  "native PostgreSQL source locks preserve freshness in both transaction orders",
  { timeout: 30_000 },
  async () => {
    const url = process.env.PREMIUM_SOURCE_LOCK_NATIVE_URL
    assert.equal(url, "postgresql://postgres@127.0.0.1:55440/postgres")
    const pool = new pg.Pool({
      connectionString: url,
      options: "-c timezone=UTC",
      max: 4,
    })
    const prisma = new PrismaClient({ adapter: new PrismaPg(pool) })
    const writer = await pool.connect()
    try {
      const location = await pool.query<{ directory: string }>(
        "SELECT current_setting('data_directory') AS directory",
      )
      assert.match(
        location.rows[0]!.directory.replaceAll("\\", "/"),
        /\/\.test-build\/phase426c1-disposable$/,
      )
      await pool.query(
        'CREATE TABLE "AttendancePolicy" (id text PRIMARY KEY); CREATE TABLE "PayrollPremiumPolicy" (id text PRIMARY KEY, version integer NOT NULL); INSERT INTO "PayrollPremiumPolicy" VALUES (\'policy\', 1)',
      )

      await writer.query("BEGIN")
      await writer.query('LOCK TABLE "AttendancePolicy" IN ROW EXCLUSIVE MODE')
      await writer.query(
        'UPDATE "PayrollPremiumPolicy" SET version = 2 WHERE id = $1',
        ["policy"],
      )
      let approvalFinished = false
      const approval = prisma
        .$transaction(
          async (tx) => {
            await lockPayrollPremiumSources(tx, "approval")
            const rows = await tx.$queryRaw<
              { version: number }[]
            >`SELECT version FROM "PayrollPremiumPolicy" WHERE id = 'policy'`
            return rows[0]!.version
          },
          { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
        )
        .then((value) => {
          approvalFinished = true
          return value
        })
      await new Promise((resolve) => setTimeout(resolve, 150))
      assert.equal(approvalFinished, false)
      await writer.query("COMMIT")
      assert.equal(await approval, 2)

      let release!: () => void
      let acquired!: () => void
      const hold = new Promise<void>((resolve) => {
        release = resolve
      })
      const ready = new Promise<void>((resolve) => {
        acquired = resolve
      })
      const heldApproval = prisma.$transaction(
        async (tx) => {
          await lockPayrollPremiumSources(tx, "approval")
          const rows = await tx.$queryRaw<
            { version: number }[]
          >`SELECT version FROM "PayrollPremiumPolicy" WHERE id = 'policy'`
          acquired()
          await hold
          return rows[0]!.version
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      )
      await ready
      let sourceFinished = false
      const source = prisma
        .$transaction(async (tx) => {
          await lockPayrollPremiumSources(tx, "source")
          await tx.$executeRaw`UPDATE "PayrollPremiumPolicy" SET version = 3 WHERE id = 'policy'`
        })
        .then(() => {
          sourceFinished = true
        })
      await new Promise((resolve) => setTimeout(resolve, 150))
      assert.equal(sourceFinished, false)
      release()
      assert.equal(await heldApproval, 2)
      await source
      assert.equal(
        (await pool.query('SELECT version FROM "PayrollPremiumPolicy"')).rows[0]
          .version,
        3,
      )
    } finally {
      writer.release()
      await prisma.$disconnect()
      await pool.end()
    }
  },
)
