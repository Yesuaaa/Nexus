import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { test } from "node:test"
import { Prisma } from "../../../src/generated/prisma/client.js"
import type { billingPayrollReport } from "../../../src/features/billing/billing-payroll-report.js"
import { summarizePayrollSettlements } from "../../../src/features/billing/billing-payroll-settlements.js"
import { startPgliteApp } from "../../support/pglite-app.js"
import {
  account,
  json,
  request,
  seedRun,
} from "../../support/pg036-payroll-documents.js"

test("verified payments use settlement month and only reduce linked obligations as of the selected day", () => {
  const row = (
    reference: string,
    obligationId: string,
    settledDay: string,
    amount: string,
  ) => ({
    reference,
    obligationId,
    settledDay,
    amount: new Prisma.Decimal(amount),
  })
  const partial = row("first", "november", "2026-12-01", "60.11")
  const evidence = [
    partial,
    partial,
    row("second", "november", "2026-12-20", "39.99"),
    row("unrelated", "other", "2026-12-05", "2.23"),
  ]
  const obligation = [{ id: "november", amount: new Prisma.Decimal("100.10") }]
  const before = summarizePayrollSettlements(
    evidence,
    "2026-11-01",
    "2026-11-30",
    "2026-11-30",
  )
  assert.equal(before.confirmed.toFixed(2), "0.00")
  assert.equal(before.balance(obligation).outstanding.toFixed(2), "100.10")
  const partialBalance = summarizePayrollSettlements(
    evidence,
    "2026-11-01",
    "2026-11-30",
    "2026-12-01",
  )
  assert.equal(partialBalance.confirmed.toFixed(2), "0.00")
  assert.equal(
    partialBalance.balance(obligation).outstanding.toFixed(2),
    "39.99",
  )
  const december = summarizePayrollSettlements(
    evidence,
    "2026-12-01",
    "2026-12-31",
    "2026-12-20",
  )
  assert.equal(december.balance(obligation).outstanding.toFixed(2), "0.00")
  assert.equal(december.confirmed.toFixed(2), "102.33")
  assert.equal(december.byMonth.get("2026-12")?.toFixed(2), "102.33")
})

test(
  "Finance payroll summary, report and export use approved snapshots and enforce separate page access",
  { timeout: 90_000 },
  async (t) => {
    const { prisma, base } = await startPgliteApp(t)
    const creator = await account(prisma, "finance-payroll-creator")
    const approver = await account(prisma, "finance-payroll-approver")
    const finance = await account(prisma, "finance-payroll-reports")
    const overviewOnly = await account(prisma, "finance-payroll-overview")
    const reportsOnly = await account(prisma, "finance-payroll-reports-only")
    const superadmin = await account(
      prisma,
      "finance-payroll-superadmin",
      "SUPERADMIN",
    )
    const staff = await account(prisma, "finance-payroll-staff", "STAFF")
    const client = await account(prisma, "finance-payroll-client", "USER")
    for (const [actor, pages] of [
      [finance, ["billing-overview:read", "billing-reports:read"]],
      [overviewOnly, ["billing-overview:read"]],
      [reportsOnly, ["billing-reports:read"]],
    ] as const) {
      await prisma.user.update({
        where: { id: actor.user.id },
        data: { adminPageAccess: [...pages] },
      })
    }
    const approved = await seedRun(
      prisma,
      creator.user.id,
      approver.user.id,
      "current approved",
      [{ snapshot: "PRIVATE-EMPLOYEE-NAME", amount: "100.10" }],
      "draft",
      true,
    )
    await prisma.payrollRunCalculation.update({
      where: { id: approved.calculation.id },
      data: { netTotal: "100.10" },
    })
    for (const id of [approved.prior!.id, approved.calculation.id]) {
      await prisma.payrollApprovalEvent.create({
        data: {
          calculationId: id,
          actorId: approver.user.id,
          action: "PAYROLL_APPROVED",
        },
      })
    }
    await prisma.payrollRun.update({
      where: { id: approved.run.id },
      data: { status: "APPROVED" },
    })
    await seedRun(
      prisma,
      creator.user.id,
      approver.user.id,
      "ignored draft",
      undefined,
      "draft",
    )
    await seedRun(
      prisma,
      creator.user.id,
      approver.user.id,
      "ignored stale",
      undefined,
      "stale",
    )
    const rejected = await seedRun(
      prisma,
      creator.user.id,
      approver.user.id,
      "ignored rejected",
      undefined,
      "draft",
    )
    await prisma.payrollRun.update({
      where: { id: rejected.run.id },
      data: { status: "REJECTED" },
    })
    const batch = await prisma.payrollDisbursementBatch.create({
      data: {
        calculationId: approved.calculation.id,
        createdBy: creator.user.id,
      },
    })
    await prisma.payrollDisbursementItem.create({
      data: {
        batchId: batch.id,
        payrollItemId: approved.items[0]!.id,
        amount: "100.10",
        attempt: {
          create: {
            idempotencyKey: randomUUID(),
            outcome: "SUCCEEDED",
            createdBy: creator.user.id,
            createdAt: approved.period.endDate,
          },
        },
        xenditPayout: {
          create: {
            status: "SUCCEEDED",
            requestHash: "synthetic-sandbox-attempt",
            createdAt: approved.period.endDate,
          },
        },
      },
    })
    const query = "?from=2071-01-01&to=2071-12-31&asOf=2071-12-31"
    const dashboard = "/billing/reports/payroll/dashboard"
    const exportPath = "/billing/reports/payroll/export"
    const overview = "/billing/overview/payroll-summary"
    type Dashboard = Awaited<ReturnType<typeof billingPayrollReport>>
    const report = await json<Dashboard>(
      await request(base, finance, dashboard + query),
    )
    assert.deepEqual(
      report.metrics.map((metric) => metric.value),
      ["100.10", "0.00", "100.10", "0"],
    )
    assert.equal(report.total, 1)
    assert.equal(report.rows[0].cells[0], approved.run.reference)
    assert.equal(report.rows[0].payroll.simulatedAmount, "100.10")
    assert.equal(report.rows[0].payroll.simulated.succeeded, 1)
    assert.doesNotMatch(
      JSON.stringify(report),
      /PRIVATE-EMPLOYEE-NAME|salary|bankDetails/,
    )
    const summary = await json<Pick<Dashboard, "metrics">>(
      await request(base, finance, overview + query),
    )
    assert.deepEqual(summary.metrics, report.metrics)
    const csv = await request(base, finance, exportPath + query)
    assert.equal(csv.status, 200)
    const csvContents = await csv.text()
    assert.ok(csvContents.includes(approved.run.reference))
    assert.match(csvContents, /"100\.10","0\.00","100\.10"/)
    const filtered = await request(
      base,
      finance,
      dashboard + query + "&search=ignored&sortBy=cutoff&sortOrder=asc",
    )
    assert.equal((await json<Pick<Dashboard, "total">>(filtered)).total, 0)
    assert.equal(
      (
        await request(
          base,
          finance,
          dashboard + "?from=2071-01-01&to=2071-01-31",
        )
      ).status,
      200,
    )
    assert.equal(
      (await request(base, finance, dashboard + query + "&sortBy=bad")).status,
      400,
    )
    assert.equal(
      (await request(base, superadmin, overview + query)).status,
      200,
    )
    assert.equal(
      (await request(base, reportsOnly, dashboard + query)).status,
      200,
    )
    assert.equal(
      (await request(base, reportsOnly, overview + query)).status,
      403,
    )
    for (const actor of [overviewOnly, staff, client]) {
      for (const path of [dashboard, exportPath, overview])
        assert.equal((await request(base, actor, path + query)).status, 403)
    }
    assert.equal(
      (
        await request(
          base,
          finance,
          `/payroll/runs/${approved.run.id}/reconciliation`,
        )
      ).status,
      403,
    )
    assert.equal(
      (await request(base, finance, dashboard + query, "POST")).status,
      403,
    )
  },
)
