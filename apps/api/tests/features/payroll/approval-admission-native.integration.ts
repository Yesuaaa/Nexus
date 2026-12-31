import assert from "node:assert/strict"
import { test } from "node:test"
import pg from "pg"
import { PrismaPg } from "@prisma/adapter-pg"
import { PrismaClient } from "../../../src/generated/prisma/client.js"
import {
  lockPayrollPremiumSources,
  tryLockPayrollApprovalSources,
} from "../../../src/shared/db/locks.js"
import { HttpError } from "../../../src/shared/http-error.js"

// Requires a fresh, independently initialized QA cluster, never the application database.
test(
  "native approval admission gives attendance writers priority without weakening freshness",
  { timeout: 30_000 },
  async () => {
    const url = process.env.PAYROLL_STABILIZATION_NATIVE_URL ?? ""
    assert.match(
      url,
      /^postgresql:\/\/payroll_qa:[a-f0-9]{32}@127\.0\.0\.1:55441\/postgres$/,
    )
    const pool = new pg.Pool({ connectionString: url, max: 24 })
    const prisma = new PrismaClient({ adapter: new PrismaPg(pool) })
    const writer = await pool.connect()
    const options = { isolationLevel: "Serializable" as const, timeout: 10_000 }
    const approval = () =>
      prisma.$transaction(async (tx) => {
        await tryLockPayrollApprovalSources(tx)
        return tx.$queryRaw<
          { count: bigint }[]
        >`SELECT count(*) FROM "AttendancePolicy"`
      }, options)
    const expectBusy = (error: unknown) =>
      error instanceof HttpError &&
      error.status === 409 &&
      /Retry payroll approval/.test(error.message)
    try {
      const identity = await writer.query<{
        directory: string
        existing: string | null
      }>(
        `SELECT current_setting('data_directory') AS directory, to_regclass('public."AttendancePolicy"') AS existing`,
      )
      assert.match(
        identity.rows[0]!.directory.replaceAll("\\", "/"),
        /\/\.test-build\/payroll-stabilization-[a-f0-9]{32}$/,
      )
      assert.equal(identity.rows[0]!.existing, null)
      await writer.query(
        'CREATE TABLE "AttendancePolicy" (id text PRIMARY KEY)',
      )
      await writer.query("BEGIN")
      await writer.query('LOCK TABLE "AttendancePolicy" IN ROW EXCLUSIVE MODE')
      await writer.query('INSERT INTO "AttendancePolicy" VALUES ($1)', [
        "first",
      ])
      await assert.rejects(approval(), expectBusy)
      // Twenty independent source transactions can still progress while the
      // first writer is open; a failed payroll attempt left no queued barrier.
      await Promise.all(
        Array.from({ length: 20 }, (_, index) =>
          prisma.$transaction(
            async (tx) => {
              await lockPayrollPremiumSources(tx, "source")
              await tx.$executeRaw`INSERT INTO "AttendancePolicy" VALUES (${String(index)})`
            },
            { timeout: 10_000 },
          ),
        ),
      )
      await writer.query("COMMIT")
      assert.equal((await approval())[0]!.count, 21n)

      let entered!: () => void
      let release!: () => void
      const ready = new Promise<void>((resolve) => {
        entered = resolve
      })
      const hold = new Promise<void>((resolve) => {
        release = resolve
      })
      const activeApproval = prisma.$transaction(async (tx) => {
        await tryLockPayrollApprovalSources(tx)
        entered()
        await hold
        return tx.$queryRaw<
          { count: bigint }[]
        >`SELECT count(*) FROM "AttendancePolicy"`
      }, options)
      await ready
      try {
        await assert.rejects(approval(), expectBusy)
      } finally {
        release()
        await activeApproval
      }
      assert.equal((await approval())[0]!.count, 21n)
    } finally {
      await writer.query("ROLLBACK")
      writer.release()
      await prisma.$disconnect()
      await pool.end()
    }
  },
)
