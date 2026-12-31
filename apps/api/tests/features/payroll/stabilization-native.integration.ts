import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { test } from "node:test"
import pg from "pg"
import { createApp } from "../../../src/app.js"
import { getPrisma, disconnectPrisma } from "../../../src/lib/db.js"
import { encryptPayrollDestination } from "../../../src/features/payroll/payroll-destination-encryption.js"
import { actor, call } from "../../support/pg035-disbursements.js"
import {
  closeServer,
  listen,
  migrationNames,
  readMigration,
} from "../../support/pglite-app.js"

// Separate native cluster, never the local development or hosted database.
test(
  "native multi-employee payroll, attendance and test-only bank CSV preparation",
  { timeout: 180_000 },
  async (t) => {
    const employeeCount = Number(process.env.PAYROLL_QA_EMPLOYEE_COUNT ?? 20)
    assert.ok(
      [20, 50].includes(employeeCount),
      "Use a bounded 20- or 50-employee fixture",
    )
    const expectedTotal = (
      25000 * employeeCount +
      (employeeCount * (employeeCount - 1)) / 2
    ).toFixed(2)
    const url = process.env.PAYROLL_STABILIZATION_NATIVE_URL ?? ""
    assert.match(
      url,
      /^postgresql:\/\/payroll_qa:[a-f0-9]{32}@127\.0\.0\.1:55442\/postgres$/,
    )
    assert.equal(process.env.DATABASE_URL, url)
    assert.equal(process.env.NODE_ENV, "test")
    assert.equal(process.env.PAYROLL_XENDIT_TEST_ENABLED, "false")
    const holder = new pg.Client({ connectionString: url })
    await holder.connect()
    t.after(() => holder.end())
    const identity = await holder.query<{
      directory: string
      existing: string | null
    }>(
      `SELECT current_setting('data_directory') AS directory, to_regclass('public."Employee"') AS existing`,
    )
    assert.match(
      identity.rows[0]!.directory.replaceAll("\\", "/"),
      /\/\.test-build\/payroll-stabilization-[a-f0-9]{32}$/,
    )
    assert.equal(identity.rows[0]!.existing, null)
    const migrations = await migrationNames()
    for (const name of migrations) {
      try {
        await holder.query(await readMigration(name))
      } catch (error) {
        throw new Error(`Migration ${name} failed`, { cause: error })
      }
    }
    t.diagnostic(`Applied ${migrations.length} checked-in migrations`)
    const prisma = getPrisma()!
    t.after(disconnectPrisma)
    let clock = new Date("2027-02-03T09:00:00+08:00")
    const { server, origin } = await listen(
      createApp({
        attendanceClock: () => clock,
      }),
    )
    t.after(() => closeServer(server))
    const base = origin + "/api"
    const originalFetch = globalThis.fetch
    t.mock.method(
      globalThis,
      "fetch",
      (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
        assert.equal(new URL(String(input)).hostname, "127.0.0.1")
        return originalFetch(input, init)
      },
    )
    const maker = await actor(prisma, "native-maker")
    const reviewer = await actor(prisma, "native-reviewer")
    const configuration = await prisma.payrollConfiguration.create({
      data: {
        frequency: "MONTHLY",
        effectiveFrom: new Date("2027-01-01"),
        createdById: maker.user.id,
        changeReason: "Synthetic QA",
      },
    })
    const period = await prisma.payrollPeriod.create({
      data: {
        configurationId: configuration.id,
        createdById: maker.user.id,
        startDate: new Date("2027-01-01"),
        endDate: new Date("2027-01-31"),
        cutoffLabel: "January 2027",
      },
    })
    const policy = await prisma.attendancePolicy.create({
      data: {
        name: "Synthetic QA",
        timeZone: "Asia/Manila",
        days: {
          create: Array.from({ length: 7 }, (_, weekday) => ({
            weekday,
            isWorkingDay: true,
            requiredMinutes: 480,
          })),
        },
      },
    })
    const staff = []
    for (let index = 0; index < employeeCount; index++) {
      const account = await actor(prisma, `native-staff-${index}`, "STAFF")
      const employee = await prisma.employee.create({
        data: {
          userId: account.user.id,
          employeeId: `QA-${index}`,
          fullName: `Synthetic Employee ${index}`,
          employmentType: "FULL_TIME",
          status: "ACTIVE",
          startDate: new Date("2026-01-01"),
        },
      })
      await prisma.employeeCompensation.create({
        data: {
          employeeId: employee.id,
          payType: "MONTHLY",
          baseRate: String(25000 + index),
          currency: "PHP",
          effectiveFrom: new Date("2026-01-01"),
          createdById: maker.user.id,
          changeReason: "Synthetic QA",
        },
      })
      await prisma.attendancePolicyAssignment.create({
        data: {
          employeeId: employee.id,
          policyId: policy.id,
          effectiveFrom: new Date("2027-02-03"),
        },
      })
      staff.push({ account, employee })
    }
    async function post(
      headers: Record<string, string>,
      path: string,
      body?: unknown,
      expected = 200,
    ) {
      const response = await fetch(base + path, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify(body ?? {}),
      })
      const result = (await response.json()) as Record<string, unknown>
      assert.equal(response.status, expected, JSON.stringify(result))
      return result
    }
    const run = await post(
      maker.headers,
      "/payroll/runs",
      { periodId: period.id },
      201,
    )
    const path = `/payroll/runs/${run.id}`
    const calculated = await post(maker.headers, path + "/calculate")
    const revision = calculated.latestCalculation as {
      id: string
      status: string
      netTotal: string
      calculatedItemCount: number
    }
    assert.deepEqual(
      [revision.status, revision.netTotal, revision.calculatedItemCount],
      ["COMPLETE", expectedTotal, employeeCount],
    )
    await post(maker.headers, path + "/submit", { calculationId: revision.id })
    // A row-only writer may not make payroll retain the attendance barrier.
    await holder.query("BEGIN")
    try {
      await holder.query(
        'SELECT id FROM "PayrollRun" WHERE id = $1 FOR UPDATE',
        [run.id],
      )
      await post(
        reviewer.headers,
        path + "/approve",
        { calculationId: revision.id },
        409,
      )
      await holder.query(
        'LOCK TABLE "AttendancePolicy" IN ROW EXCLUSIVE MODE NOWAIT',
      )
    } finally {
      await holder.query("ROLLBACK")
    }
    await holder.query("BEGIN")
    await holder.query('LOCK TABLE "AttendancePolicy" IN ROW EXCLUSIVE MODE')
    try {
      await post(
        reviewer.headers,
        path + "/approve",
        { calculationId: revision.id },
        409,
      )
      const started = Date.now()
      await Promise.all(
        staff.map(({ account }) =>
          post(account.headers, "/attendance/me/clock-in", {}, 201),
        ),
      )
      t.diagnostic(
        `${employeeCount} concurrent employee clock-ins completed in ${Date.now() - started} ms while payroll deferred`,
      )
    } finally {
      await holder.query("COMMIT")
    }
    assert.equal(await prisma.attendanceWorkSession.count(), employeeCount)
    // A busy financial/run advisory lock may not strand the attendance barrier.
    for (const [namespace, key] of [
      [848225, String(run.id)],
      [848234, "1"],
    ] as const) {
      await holder.query("BEGIN")
      try {
        if (namespace === 848225)
          await holder.query("SELECT pg_advisory_xact_lock($1, hashtext($2))", [
            namespace,
            key,
          ])
        else
          await holder.query("SELECT pg_advisory_xact_lock($1, $2)", [
            namespace,
            Number(key),
          ])
        await post(
          reviewer.headers,
          path + "/approve",
          { calculationId: revision.id },
          409,
        )
      } finally {
        await holder.query("COMMIT")
      }
    }
    const sessions = await prisma.attendanceWorkSession.findMany()
    clock = new Date("2027-02-03T10:00:00+08:00")
    const started = Date.now()
    let finished = false
    const approval = post(reviewer.headers, path + "/approve", {
      calculationId: revision.id,
    }).finally(() => {
      finished = true
    })
    // Observe the actual native barrier before starting the work-session end requests.
    let observed = false
    while (!finished && Date.now() - started < 5000) {
      const lock = await holder.query<{ locked: boolean }>(
        `SELECT EXISTS(SELECT 1 FROM pg_locks WHERE relation = '"AttendancePolicy"'::regclass AND mode = 'ShareRowExclusiveLock' AND granted) AS locked`,
      )
      if (lock.rows[0]?.locked) {
        observed = true
        break
      }
      await new Promise((resolve) => setTimeout(resolve, 5))
    }
    const clockOuts = Promise.allSettled(
      staff.map(({ account, employee }) =>
        post(account.headers, "/attendance/me/clock-out", {
          sessionId: sessions.find(
            (session) => session.employeeId === employee.id,
          )!.id,
        }),
      ),
    )
    await approval
    t.diagnostic(
      `${employeeCount}-employee approval completed in ${Date.now() - started} ms; active source barrier observed: ${observed}`,
    )
    const clockOutResults = await clockOuts
    const failures = clockOutResults.filter(
      (result) => result.status === "rejected",
    )
    assert.deepEqual(failures, [], `${failures.length} clock-outs failed`)
    assert.ok(observed, "Clock-outs must overlap an actually admitted approval")
    assert.equal(
      await prisma.attendanceWorkSession.count({
        where: { endedAt: { not: null } },
      }),
      employeeCount,
    )
    t.diagnostic(
      `${employeeCount} clock-outs completed by ${Date.now() - started} ms`,
    )
    const batch = await call(base, maker.headers, "", { runId: run.id })
    assert.equal(batch.status, 200, JSON.stringify(batch.json))
    assert.equal(
      (await call(base, maker.headers, `/${batch.json.id}/validate`, {}))
        .status,
      200,
    )
    const payouts = await prisma.payrollDisbursementItem.findMany({
      where: { batchId: String(batch.json.id) },
      include: { payrollItem: true },
    })
    assert.equal(payouts.length, employeeCount)
    const items = []
    for (const payout of payouts) {
      const id = randomUUID()
      const { version, ...cipher } = encryptPayrollDestination(
        "TEST-BPI-0001",
        payout.payrollItem.employeeId,
        id,
      )
      await prisma.payrollEmployeeDestination.create({
        data: {
          id,
          employeeId: payout.payrollItem.employeeId,
          environment: "XENDIT_TEST",
          channel: "PH_BPI",
          status: "APPROVED",
          holderName: "Synthetic employee",
          masked: "**** 0001",
          keyVersion: version,
          submittedBy: maker.user.id,
          reviewedBy: reviewer.user.id,
          ...cipher,
        },
      })
      items.push({
        payoutItemId: payout.id,
        destinationId: id,
        amount: payout.amount.toFixed(2),
        expectedAvailable: payout.amount.toFixed(2),
      })
    }
    const request = { requestId: randomUUID(), items }
    const prepare = () =>
      call(base, maker.headers, `/${batch.json.id}/bank-batches`, request)
    const results = await Promise.all([prepare(), prepare()])
    assert.deepEqual(results.map(({ status }) => status).sort(), [200, 201])
    assert.equal(
      await prisma.payrollBankPaymentInstruction.count(),
      employeeCount,
    )
    assert.equal(
      (
        await prisma.payrollBankPaymentInstruction.aggregate({
          _sum: { amount: true },
        })
      )._sum.amount?.toFixed(2),
      expectedTotal,
    )
    const bank = results[0]!.json
    const format = await call(base, maker.headers, "/bank-formats", {
      institution: "Synthetic bank",
      name: "QA format",
      description: "",
      currency: "PHP",
      configuration: {
        delimiter: ",",
        lineEnding: "CRLF",
        bom: false,
        header: true,
        dateFormat: "YYYY-MM-DD",
        amountFormat: "DECIMAL_2",
        columns: [
          "accountNumber",
          "accountHolder",
          "amount",
          "instructionReference",
        ].map((field) => ({ field, header: field, required: true })),
      },
    })
    assert.equal(format.status, 201, JSON.stringify(format.json))
    const profilePath = `/bank-formats/${format.json.profileId}/versions/${format.json.id}/activate`
    assert.equal((await call(base, maker.headers, profilePath, {})).status, 200)
    const csv = await call(
      base,
      maker.headers,
      `/${batch.json.id}/bank-batches/${bank.id}/exports`,
      { versionId: format.json.id, requestId: randomUUID() },
    )
    assert.equal(csv.status, 201, JSON.stringify(csv.json))
    assert.match(String(csv.json.fileName), /^TEST-ONLY_/)
    assert.equal(await prisma.payrollVerifiedSettlement.count(), 0)
    assert.equal(await prisma.payrollXenditPayout.count(), 0)
  },
)
