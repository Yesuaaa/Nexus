import assert from "node:assert/strict"
import { randomBytes } from "node:crypto"
import { spawnSync } from "node:child_process"
import { readFile } from "node:fs/promises"
import { setTimeout as delay } from "node:timers/promises"
import { test } from "node:test"
import pg from "pg"

test(
  "PostgreSQL serializes concurrent overlapping premium claims",
  { skip: process.env.PREMIUM_CLAIM_DOCKER_TEST !== "1", timeout: 90_000 },
  async () => {
    const name = `nexus-premium-test-${randomBytes(8).toString("hex")}`
    const password = randomBytes(20).toString("hex")
    const run = spawnSync(
      "docker",
      [
        "run",
        "--detach",
        "--rm",
        "--name",
        name,
        "--env",
        `POSTGRES_PASSWORD=${password}`,
        "--publish",
        "127.0.0.1::5432",
        "postgres:16",
      ],
      { encoding: "utf8", windowsHide: true },
    )
    assert.equal(
      run.status,
      0,
      "Could not start disposable PostgreSQL container",
    )
    const containerId = run.stdout.trim()
    assert.match(containerId, /^[0-9a-f]{64}$/)
    let a: pg.Client | undefined, b: pg.Client | undefined
    try {
      const port = spawnSync("docker", ["port", containerId, "5432/tcp"], {
        encoding: "utf8",
        windowsHide: true,
      })
      assert.equal(port.status, 0)
      const match = port.stdout.trim().match(/^127\.0\.0\.1:(\d+)$/)
      assert.ok(match)
      const url = `postgresql://postgres:${password}@127.0.0.1:${match[1]}/postgres`
      for (let i = 0; i < 100; i++) {
        const probe = new pg.Client({
          connectionString: url,
          connectionTimeoutMillis: 500,
        })
        try {
          await probe.connect()
          await probe.end()
          break
        } catch {
          await probe.end().catch(() => {})
          if (i === 99) throw new Error("Disposable PostgreSQL did not start")
          await delay(200)
        }
      }
      a = new pg.Client({ connectionString: url })
      b = new pg.Client({ connectionString: url })
      await a.connect()
      await b.connect()
      await a.query(`
      CREATE TABLE "Employee" (id text PRIMARY KEY);
      CREATE TABLE "PayrollPeriod" (id text PRIMARY KEY, "startDate" date, "endDate" date);
      CREATE TABLE "PayrollRun" (id text PRIMARY KEY, status text, "periodId" text, "calculationCount" integer);
      CREATE TABLE "PayrollRunCalculation" (id text PRIMARY KEY, "runId" text, status text, revision integer);
      CREATE TABLE "PayrollRunItem" (id text PRIMARY KEY, "calculationId" text, "employeeId" text, status text);
      CREATE TABLE "PayrollApprovalEvent" ("calculationId" text, action text);
      CREATE TABLE "AttendanceWorkday" (id text PRIMARY KEY, "employeeId" text, "timeZone" text);
      CREATE TABLE "AttendanceWorkSession" (id text PRIMARY KEY, "employeeId" text, "workdayId" text, "startedAt" timestamptz, "endedAt" timestamptz);
      CREATE TABLE "AttendanceAdjustment" (id text PRIMARY KEY, "sessionId" text, "employeeId" text, type text, status text, "proposedStartedAt" timestamptz, "proposedEndedAt" timestamptz);
      CREATE TABLE "AttendanceBreak" ("sessionId" text, "isPaid" boolean, "startedAt" timestamptz, "endedAt" timestamptz);
    `)
      const migration = await readFile(
        new URL(
          "../../../prisma/migrations/20261210180000_payroll_premium_evidence/migration.sql",
          import.meta.url,
        ),
        "utf8",
      )
      await a.query(migration)
      await a.query(`
      INSERT INTO "Employee" VALUES ('employee');
      INSERT INTO "PayrollPeriod" VALUES ('period', '2099-01-01', '2099-01-01');
      INSERT INTO "PayrollRun" VALUES ('run-a', 'CALCULATED', 'period', 1), ('run-b', 'CALCULATED', 'period', 1);
      INSERT INTO "PayrollRunCalculation" VALUES ('calc-a', 'run-a', 'COMPLETE', 1), ('calc-b', 'run-b', 'COMPLETE', 1);
      INSERT INTO "PayrollRunItem" VALUES ('item-a', 'calc-a', 'employee', 'CALCULATED'), ('item-b', 'calc-b', 'employee', 'CALCULATED');
      INSERT INTO "AttendanceWorkday" VALUES ('day', 'employee', 'Asia/Manila');
      INSERT INTO "AttendanceWorkSession" VALUES ('session', 'employee', 'day', '2099-01-01 01:00Z', '2099-01-01 05:00Z');
      INSERT INTO "PayrollPremiumEvidence" (id, "itemId", evidence) VALUES
      ('evidence-a', 'item-a', '{"status":"CALCULATED","employeeId":"employee","itemId":"item-a","calculationId":"calc-a","runId":"run-a","segments":[{"sessionId":"session","overtimeId":null,"timeKind":"FIRST_HOURS","night":true,"additionalPremium":"100.00","nightDifferential":"10.00","start":"2099-01-01T01:00:00Z","end":"2099-01-01T05:00:00Z"}]}'),
      ('evidence-b', 'item-b', '{"status":"CALCULATED","employeeId":"employee","itemId":"item-b","calculationId":"calc-b","runId":"run-b","segments":[{"sessionId":"session","overtimeId":null,"timeKind":"FIRST_HOURS","night":true,"additionalPremium":"100.00","nightDifferential":"10.00","start":"2099-01-01T01:00:00Z","end":"2099-01-01T05:00:00Z"}]}');
      UPDATE "PayrollRun" SET status = 'APPROVED';
      INSERT INTO "PayrollApprovalEvent" VALUES ('calc-a','PAYROLL_APPROVED'), ('calc-b','PAYROLL_APPROVED');
    `)
      const insert = `INSERT INTO "PayrollPremiumClaim" (id,"evidenceId","employeeId","sessionId",category,"startedAt","endedAt") VALUES ($1,$2,'employee','session',$3,$4,$5)`
      await a.query("BEGIN")
      await b.query("BEGIN")
      await a.query(insert, [
        "claim-a",
        "evidence-a",
        "WORK_COMPENSATION",
        "2099-01-01T01:00Z",
        "2099-01-01T03:00Z",
      ])
      const competing = b
        .query(insert, [
          "claim-b",
          "evidence-b",
          "WORK_COMPENSATION",
          "2099-01-01T02:00Z",
          "2099-01-01T04:00Z",
        ])
        .then(
          () => "accepted",
          (error: { code?: string }) => error.code,
        )
      await delay(100)
      await a.query("COMMIT")
      assert.equal(await competing, "23P01")
      await b.query("ROLLBACK")
      await b.query(insert, [
        "adjacent",
        "evidence-b",
        "WORK_COMPENSATION",
        "2099-01-01T03:00Z",
        "2099-01-01T04:00Z",
      ])
      await b.query(insert, [
        "night",
        "evidence-b",
        "NIGHT_DIFFERENTIAL",
        "2099-01-01T01:00Z",
        "2099-01-01T03:00Z",
      ])
    } finally {
      await a?.end().catch(() => {})
      await b?.end().catch(() => {})
      spawnSync("docker", ["rm", "--force", containerId], {
        stdio: "ignore",
        windowsHide: true,
      })
    }
  },
)
