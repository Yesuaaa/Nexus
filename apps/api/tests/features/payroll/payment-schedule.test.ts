import assert from "node:assert/strict"
import { randomBytes, randomUUID } from "node:crypto"
import { test } from "node:test"
import pg from "pg"
import { createApp } from "../../../src/app.js"
import { getPrisma, disconnectPrisma } from "../../../src/lib/db.js"
import { manilaCalendarDay } from "../../../src/shared/calendar-date.js"
import {
  summarizePayrollSettlements,
  payrollSchedulingStatus,
} from "../../../src/features/billing/billing-payroll-settlements.js"
import { Prisma } from "../../../src/generated/prisma/client.js"
import type { billingCashPlanning } from "../../../src/features/billing/billing-cash-planning.js"
import type { billingPayrollReport } from "../../../src/features/billing/billing-payroll-report.js"
import {
  account,
  domainState,
  json,
  request,
  seedRun,
  seedSlip,
} from "../../support/pg036-payroll-documents.js"
import {
  closeServer,
  listen,
  migrationNames,
  readMigration,
  startPgliteApp,
} from "../../support/pglite-app.js"

const migration = "20261207010000_payroll_payment_schedule"
const target = process.env.PAYROLL_SCHEDULE_TEST_URL

test(
  "payroll schedules preserve approved snapshots and update both finance reports",
  { timeout: 120_000 },
  async (t) => {
    let prisma
    let base
    let native: pg.Client | undefined
    if (target) {
      const url = new URL(target)
      assert.equal(url.hostname, "127.0.0.1")
      assert.match(url.pathname, /^\/payroll_schedule_qa_[a-f0-9]+$/)
      assert.equal(url.username, "postgres")
      assert.equal(process.env.PAYROLL_LOCAL_SIMULATOR, "false")
      assert.equal(process.env.PAYROLL_XENDIT_TEST_ENABLED, "false")
      const db = new pg.Client({ connectionString: target })
      await db.connect()
      native = db
      t.after(() => db.end())
      const identity = (
        await db.query(
          "SELECT current_database() AS db, current_setting('server_version') AS version",
        )
      ).rows[0]
      assert.equal(identity.db, url.pathname.slice(1))
      assert.match(identity.version, /^16\./)
      assert.equal(
        (await db.query("SELECT to_regclass('\"PayrollRun\"') AS payroll"))
          .rows[0].payroll,
        null,
      )
      for (const name of await migrationNames())
        if (name !== migration) await db.query(await readMigration(name))
      process.env.DATABASE_URL = target
      process.env.JWT_SECRET = randomBytes(32).toString("base64url")
      prisma = getPrisma()!
      const { origin, server } = await listen(createApp())
      t.after(async () => {
        await closeServer(server)
        await disconnectPrisma()
      })
      base = origin + "/api"
    } else {
      ;({ prisma, base } = await startPgliteApp(t))
    }

    const writer = await account(prisma, "schedule-writer")
    const approver = await account(prisma, "schedule-approver")
    const finance = await account(prisma, "schedule-finance")
    const superadmin = await account(
      prisma,
      "schedule-superadmin",
      "SUPERADMIN",
    )
    const staff = await account(prisma, "schedule-staff", "STAFF")
    const client = await account(prisma, "schedule-client", "USER")
    await prisma.user.update({
      where: { id: writer.user.id },
      data: { adminPageAccess: ["payroll-runs:read", "payroll-runs:edit"] },
    })
    await prisma.user.update({
      where: { id: finance.user.id },
      data: {
        adminPageAccess: ["billing-reports:read", "billing-overview:read"],
      },
    })
    const fixture = await seedRun(
      prisma,
      writer.user.id,
      approver.user.id,
      "payment scheduling",
      [{ snapshot: "Payroll fixture employee", amount: "100.10" }],
      "draft",
      true,
    )
    await prisma.payrollRunCalculation.update({
      where: { id: fixture.calculation.id },
      data: { grossTotal: "100.10", netTotal: "100.10" },
    })
    for (const calculationId of [fixture.prior!.id, fixture.calculation.id]) {
      await prisma.payrollApprovalEvent.create({
        data: {
          calculationId,
          actorId: approver.user.id,
          action: "PAYROLL_APPROVED",
        },
      })
    }
    await prisma.payrollRun.update({
      where: { id: fixture.run.id },
      data: { status: "APPROVED" },
    })
    await seedSlip(
      prisma,
      fixture.items[0]!.id,
      approver.user.id,
      "payment-schedule-slip",
      true,
    )
    const batch = await prisma.payrollDisbursementBatch.create({
      data: {
        calculationId: fixture.calculation.id,
        createdBy: writer.user.id,
      },
    })
    await prisma.payrollDisbursementItem.create({
      data: {
        batchId: batch.id,
        payrollItemId: fixture.items[0]!.id,
        amount: "100.10",
        attempt: {
          create: {
            idempotencyKey: randomUUID(),
            outcome: "SUCCEEDED",
            createdBy: writer.user.id,
          },
        },
      },
    })
    await prisma.workforceManagementChange.create({
      data: {
        actorAccountId: approver.user.id,
        actorRoleAtTime: "ADMIN",
        operationId: randomUUID(),
        subjectType: "PAYROLL_RUN",
        subjectId: fixture.run.id,
        action: "PAYROLL_APPROVED",
        origin: "PAYROLL_MANAGEMENT",
        changedFields: ["calculationId"],
        changes: { calculationId: fixture.calculation.id },
      },
    })
    const baseline = await domainState(prisma)
    const financeTotals = async () =>
      (
        await json<{ totals: unknown }>(
          await request(base, finance, "/billing/overview"),
        )
      ).totals
    const financialBaseline = await financeTotals()
    const expensesBefore = await prisma.expense.count()
    assert.ok(baseline.slips[0]?.publishedAt)
    assert.ok(baseline.upstream.approvals.length)
    if (native) {
      await native.query(await readMigration(migration))
      assert.deepEqual(await domainState(prisma), baseline)
      t.diagnostic(
        "Populated PostgreSQL migration preserved runs, revisions, published payslips, disbursements and audit rows",
      )
    }
    assert.equal(await prisma.payrollPaymentSchedule.count(), 0)
    const today = manilaCalendarDay()
    const day = (offset: number) =>
      new Date(today.getTime() + offset * 86400000).toISOString().slice(0, 10)
    const path = "/payroll/runs/" + fixture.run.id + "/payment-schedule"
    const patch = (input: Record<string, unknown>, actor = writer) =>
      request(base, actor, path, "PATCH", {
        calculationId: fixture.calculation.id,
        ...input,
      })
    const payroll = async () =>
      json<Awaited<ReturnType<typeof billingPayrollReport>>>(
        await request(
          base,
          finance,
          "/billing/reports/payroll/dashboard?from=2071-01-01&to=2071-12-31",
        ),
      )
    const cash = async (end = 4) =>
      json<Awaited<ReturnType<typeof billingCashPlanning>>>(
        await request(
          base,
          finance,
          "/billing/reports/cash-planning/dashboard?from=" +
            day(0) +
            "&to=" +
            day(end) +
            "&direction=Outflow",
        ),
      )
    assert.equal(
      (await payroll()).rows[0]?.payroll.schedulingStatus,
      "Unscheduled",
    )
    assert.equal((await cash()).rows[0]?.status, "Unscheduled")
    for (const actor of [finance, superadmin, staff, client])
      assert.equal(
        (await patch({ version: 0, expectedPaymentDate: day(2) }, actor))
          .status,
        403,
      )
    for (const badDate of [day(-1), "2026-02-30", "", undefined])
      assert.equal(
        (await patch({ version: 0, expectedPaymentDate: badDate })).status,
        400,
      )
    assert.equal(
      (
        await patch({
          version: 0,
          expectedPaymentDate: day(2),
          calculationId: fixture.prior!.id,
        })
      ).status,
      409,
    )
    assert.deepEqual(
      await json(await patch({ version: 0, expectedPaymentDate: day(2) })),
      { version: 1, expectedPaymentDate: day(2) },
    )
    const detail = await json<{
      paymentScheduleOutstanding: string
      latestCalculation: { paymentSchedule: unknown }
    }>(await request(base, writer, "/payroll/runs/" + fixture.run.id))
    assert.equal(detail.paymentScheduleOutstanding, "100.10")
    assert.deepEqual(detail.latestCalculation.paymentSchedule, {
      version: 1,
      expectedPaymentDate: day(2),
    })
    const scheduled = await payroll()
    assert.deepEqual(scheduled.rows[0]?.cells.slice(4), [
      "0.00",
      "100.10",
      scheduled.rows[0]?.status,
      day(2),
      "Scheduled",
    ])
    assert.equal((await cash(1)).total, 0)
    const projected = await cash(2)
    assert.equal(projected.metrics[1]?.value, "100.10")
    assert.equal(projected.metrics[3]?.value, "-100.10")
    assert.equal(
      projected.chart.find(({ label }) => label === day(2))?.second,
      "100.10",
    )
    assert.equal(
      (await patch({ version: 1, expectedPaymentDate: null })).status,
      400,
    )
    const updates = await Promise.all(
      [3, 4].map((offset) =>
        patch({
          version: 1,
          expectedPaymentDate: day(offset),
          reason: "Updated payroll timing",
        }),
      ),
    )
    assert.deepEqual(updates.map(({ status }) => status).sort(), [200, 409])
    const latest = await prisma.payrollPaymentSchedule.findUniqueOrThrow({
      where: { calculationId: fixture.calculation.id },
    })
    assert.equal(latest.version, 2)
    assert.equal((await cash()).total, 1)
    assert.equal(
      (await cash()).rows[0]?.cells[0],
      latest.expectedPaymentDate?.toISOString().slice(0, 10),
    )
    assert.deepEqual(
      await json(
        await patch({
          version: 2,
          expectedPaymentDate: null,
          reason: "Date withdrawn",
        }),
      ),
      { version: 3, expectedPaymentDate: null },
    )
    assert.equal((await cash()).rows[0]?.status, "Unscheduled")
    assert.equal((await cash()).metrics[1]?.value, "0.00")
    await prisma.payrollPaymentSchedule.update({
      where: { calculationId: fixture.calculation.id },
      data: { expectedPaymentDate: new Date(day(-1)) },
    })
    const overdue = await cash()
    assert.equal(overdue.rows[0]?.status, "Overdue")
    assert.equal(overdue.rows[0]?.included, false)
    assert.equal(overdue.metrics[1]?.value, "0.00")
    assert.equal((await payroll()).rows[0]?.payroll.schedulingStatus, "Overdue")
    assert.deepEqual(await financeTotals(), financialBaseline)
    assert.equal(await prisma.expense.count(), expensesBefore)
    const after = await domainState(prisma)
    assert.deepEqual(
      after.audit.filter(
        (event) => event.action !== "PAYROLL_PAYMENT_SCHEDULE_CHANGED",
      ),
      baseline.audit,
    )
    assert.deepEqual(after.upstream, baseline.upstream)
    assert.deepEqual(after.slips, baseline.slips)
    const audit = after.audit.filter(
      (event) => event.action === "PAYROLL_PAYMENT_SCHEDULE_CHANGED",
    )
    assert.equal(audit.length, 3)
    assert.ok(
      audit.every(
        (event) =>
          event.actorAccountId === writer.user.id &&
          event.subjectId === fixture.run.id,
      ),
    )
    assert.ok(
      audit.some((event) =>
        JSON.stringify(event.changes).includes("Date withdrawn"),
      ),
    )

    const obligation = {
      id: fixture.items[0]!.id,
      amount: new Prisma.Decimal("100.10"),
    }
    const settlements = [
      {
        reference: "QA-verified-1",
        obligationId: obligation.id,
        settledDay: day(0),
        amount: new Prisma.Decimal("25.10"),
      },
    ]
    const partial = summarizePayrollSettlements(
      settlements,
      day(0),
      day(4),
      day(0),
    ).balance([obligation])
    assert.equal(partial.outstanding.toFixed(2), "75.00")
    assert.equal(
      payrollSchedulingStatus(day(2), partial.outstanding, day(0)),
      "Scheduled",
    )
    const fullyPaid = summarizePayrollSettlements(
      [
        ...settlements,
        {
          ...settlements[0]!,
          reference: "QA-verified-2",
          amount: new Prisma.Decimal("75.00"),
        },
      ],
      day(0),
      day(4),
      day(0),
    ).balance([obligation])
    assert.equal(fullyPaid.outstanding.toFixed(2), "0.00")
    assert.equal(
      payrollSchedulingStatus(day(2), fullyPaid.outstanding, day(0)),
      "Settled",
    )
  },
)
