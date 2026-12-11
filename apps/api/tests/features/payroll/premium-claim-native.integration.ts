import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { test } from "node:test"
import pg from "pg"
import { PrismaPg } from "@prisma/adapter-pg"
import { PrismaClient } from "../../../src/generated/prisma/client.js"
import { reserveReconciledPremiumClaims } from "../../../src/features/payroll/payroll-premium-claims.js"

test("native PostgreSQL claim trigger and transaction rollback", async () => {
  const url = process.env.PREMIUM_CLAIM_NATIVE_URL
  assert.equal(url, "postgresql://postgres@127.0.0.1:55439/claim2")
  const pool = new pg.Pool({
    connectionString: url,
    options: "-c timezone=UTC",
  })
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) })
  try {
    const location = await pool.query<{ directory: string }>(
      "SELECT current_setting('data_directory') AS directory",
    )
    assert.match(
      location.rows[0]!.directory.replaceAll("\\", "/"),
      /\/\.test-build\/phase426b-disposable$/,
    )
    await pool.query(`
      CREATE TABLE "Employee" (id text PRIMARY KEY);
      CREATE TABLE "PayrollPeriod" (id text PRIMARY KEY, "startDate" date, "endDate" date);
      CREATE TABLE "PayrollRun" (id text PRIMARY KEY, "periodId" text REFERENCES "PayrollPeriod", status text, "calculationCount" int);
      CREATE TABLE "PayrollRunCalculation" (id text PRIMARY KEY, "runId" text REFERENCES "PayrollRun", status text, revision int);
      CREATE TABLE "PayrollRunItem" (id text PRIMARY KEY, "employeeId" text REFERENCES "Employee", "calculationId" text REFERENCES "PayrollRunCalculation", status text);
      CREATE TABLE "PayrollApprovalEvent" (id text PRIMARY KEY, "calculationId" text REFERENCES "PayrollRunCalculation", action text);
      CREATE TABLE "AttendanceWorkday" (id text PRIMARY KEY, "employeeId" text REFERENCES "Employee", "timeZone" text);
      CREATE TABLE "AttendanceWorkSession" (id text PRIMARY KEY, "employeeId" text REFERENCES "Employee", "workdayId" text REFERENCES "AttendanceWorkday", "startedAt" timestamptz, "endedAt" timestamptz);
      CREATE TABLE "AttendanceAdjustment" (id text PRIMARY KEY, "sessionId" text, "employeeId" text, type text, status text, "proposedStartedAt" timestamptz, "proposedEndedAt" timestamptz);
      CREATE TABLE "AttendanceBreak" (id text PRIMARY KEY, "sessionId" text, "isPaid" boolean, "startedAt" timestamptz, "endedAt" timestamptz);
      INSERT INTO "Employee" VALUES ('employee');
      INSERT INTO "PayrollPeriod" VALUES ('period', '2026-01-01', '2026-01-31');
      INSERT INTO "PayrollRun" VALUES ('run', 'period', 'CALCULATED', 1);
      INSERT INTO "PayrollRunCalculation" VALUES ('calculation', 'run', 'COMPLETE', 1);
      INSERT INTO "PayrollRunItem" VALUES ('item', 'employee', 'calculation', 'CALCULATED');
      INSERT INTO "AttendanceWorkday" VALUES ('day', 'employee', 'Asia/Manila');
      INSERT INTO "AttendanceWorkSession" VALUES ('session', 'employee', 'day', '2026-01-01T01:00:00Z', '2026-01-01T03:00:00Z');
      INSERT INTO "AttendanceAdjustment" VALUES ('overtime', 'session', 'employee', 'OVERTIME', 'APPROVED', '2026-01-01T02:00:00Z', '2026-01-01T03:00:00Z');
    `)
    for (const migration of [
      "20261210180000_payroll_premium_evidence",
      "20261211160000_payroll_premium_claim_validation",
    ]) {
      await pool.query(
        await readFile(
          new URL(
            `../../../prisma/migrations/${migration}/migration.sql`,
            import.meta.url,
          ),
          "utf8",
        ),
      )
    }
    const evidence = {
      status: "CALCULATED",
      employeeId: "employee",
      itemId: "item",
      calculationId: "calculation",
      runId: "run",
      segments: [
        {
          sessionId: "session",
          overtimeId: "overtime",
          timeKind: "OVERTIME",
          start: "2026-01-01T02:00:00Z",
          end: "2026-01-01T03:00:00Z",
          overtimeEarnings: "1250.00",
        },
      ],
    }
    await pool.query(
      'INSERT INTO "PayrollPremiumEvidence" (id, "itemId", evidence) VALUES ($1, $2, $3)',
      ["evidence", "item", JSON.stringify(evidence)],
    )
    const candidate = {
      evidenceId: "evidence",
      employeeId: "employee",
      sessionId: "session",
      overtimeId: "overtime",
      category: "WORK_COMPENSATION" as const,
      start: "2026-01-01T02:00:00Z",
      end: "2026-01-01T03:00:00Z",
    }
    await assert.rejects(
      prisma.$transaction(async (tx) => {
        await tx.$executeRaw`UPDATE "PayrollRun" SET status = 'APPROVED' WHERE id = 'run'`
        await tx.$executeRaw`INSERT INTO "PayrollApprovalEvent" VALUES ('event', 'calculation', 'PAYROLL_APPROVED')`
        await reserveReconciledPremiumClaims(tx, [
          { ...candidate, end: "2026-01-01T04:00:00Z" },
        ])
      }),
    )
    const rolledBack = await pool.query(
      'SELECT status, (SELECT count(*) FROM "PayrollApprovalEvent") AS events, (SELECT count(*) FROM "PayrollPremiumClaim") AS claims FROM "PayrollRun" WHERE id = $1',
      ["run"],
    )
    assert.deepEqual(rolledBack.rows[0], {
      status: "CALCULATED",
      events: "0",
      claims: "0",
    })
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`UPDATE "PayrollRun" SET status = 'APPROVED' WHERE id = 'run'`
      await tx.$executeRaw`INSERT INTO "PayrollApprovalEvent" VALUES ('event', 'calculation', 'PAYROLL_APPROVED')`
      await reserveReconciledPremiumClaims(tx, [candidate])
    })
    assert.equal(
      (
        await pool.query(
          'SELECT count(*)::int AS count FROM "PayrollPremiumClaim"',
        )
      ).rows[0].count,
      1,
    )
  } finally {
    await prisma.$disconnect()
    await pool.end()
  }
})
