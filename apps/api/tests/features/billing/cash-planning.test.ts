import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { test } from "node:test"
import { manilaCalendarDay } from "../../../src/shared/calendar-date.js"
import type { billingCashPlanning } from "../../../src/features/billing/billing-cash-planning.js"
import { startPgliteApp } from "../../support/pglite-app.js"
import {
  account,
  json,
  request,
  seedRun,
} from "../../support/pg036-payroll-documents.js"

test(
  "Cash Planning separates dated receivables from overdue and unscheduled balances",
  { timeout: 90_000 },
  async (t) => {
    const { prisma, base } = await startPgliteApp(t)
    const finance = await account(prisma, "planning-finance")
    const approver = await account(prisma, "planning-approver")
    const denied = await account(prisma, "planning-denied")
    const client = await account(prisma, "planning-client", "USER")
    const staff = await account(prisma, "planning-staff", "STAFF")
    const superadmin = await account(prisma, "planning-super", "SUPERADMIN")
    await prisma.user.update({
      where: { id: finance.user.id },
      data: { adminPageAccess: ["billing-reports:read"] },
    })
    await prisma.user.update({
      where: { id: denied.user.id },
      data: { adminPageAccess: ["billing-overview:read"] },
    })
    const service = await prisma.service.create({
      data: { name: "Planning service", description: "Synthetic" },
    })
    const serviceRequest = await prisma.serviceRequest.create({
      data: {
        clientId: client.user.id,
        serviceId: service.id,
        title: "Planning fixture",
      },
    })
    const today = manilaCalendarDay()
    const dateAt = (offset: number) =>
      new Date(today.getTime() + offset * 86400000)
    const stamp = (offset: number) => dateAt(offset).toISOString().slice(0, 10)
    const invoice = async (
      reference: string,
      offset: number,
      status: "ISSUED" | "DRAFT" | "CANCELLED",
      total: string,
      paid?: string,
    ) => {
      const record = await prisma.invoice.create({
        data: {
          invoiceNumber: reference,
          clientId: client.user.id,
          requestId: serviceRequest.id,
          description: "Planning fixture",
          total,
          issueDate: dateAt(-20),
          dueDate: dateAt(offset),
          createdById: finance.user.id,
          status,
        },
      })
      if (paid)
        await prisma.invoicePayment.create({
          data: {
            invoiceId: record.id,
            amount: paid,
            paidAt: dateAt(-1),
            createdById: finance.user.id,
            idempotencyKey: randomUUID(),
          },
        })
      return record
    }
    await invoice("PLAN-PARTIAL", 4, "ISSUED", "100.10", "19.02")
    await invoice("PLAN-TODAY", 0, "ISSUED", "0.23")
    await invoice("PLAN-OVERDUE", -10, "ISSUED", "7.25")
    await invoice("PLAN-PAID", 4, "ISSUED", "49.10", "49.10")
    await invoice("PLAN-DRAFT", 4, "DRAFT", "20.00")
    await invoice("PLAN-CANCEL", 4, "CANCELLED", "20.00")
    await invoice("PLAN-OUTSIDE", 31, "ISSUED", "20.00")
    await prisma.expense.create({
      data: {
        description: "Synthetic future expense",
        category: "Hosting",
        amount: "40.00",
        expenseDate: dateAt(4),
        createdById: finance.user.id,
      },
    })
    const approved = await seedRun(
      prisma,
      finance.user.id,
      approver.user.id,
      "planning approved",
      [{ snapshot: "PRIVATE-PAYROLL", amount: "100.10" }],
      "draft",
      true,
    )
    await prisma.payrollRunCalculation.update({
      where: { id: approved.calculation.id },
      data: { netTotal: "100.10" },
    })
    for (const revision of [approved.prior!, approved.calculation]) {
      await prisma.payrollApprovalEvent.create({
        data: {
          calculationId: revision.id,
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
      finance.user.id,
      approver.user.id,
      "planning draft",
      undefined,
      "draft",
    )
    const batch = await prisma.payrollDisbursementBatch.create({
      data: {
        calculationId: approved.calculation.id,
        createdBy: finance.user.id,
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
            createdBy: finance.user.id,
          },
        },
      },
    })
    const path = "/billing/reports/cash-planning"
    const query = `?from=${stamp(-2)}&to=${stamp(29)}`
    type Dashboard = Awaited<ReturnType<typeof billingCashPlanning>>
    const report = await json<Dashboard>(
      await request(base, finance, path + "/dashboard" + query),
    )
    assert.equal(report.reporting.effectiveFrom, stamp(0))
    assert.equal(
      report.rows.find(({ cells }) => cells[1] === "PLAN-PARTIAL")
        ?.verifiedSettlements,
      "19.02",
    )
    assert.equal(report.reporting.asOf, stamp(0))
    assert.deepEqual(
      report.metrics.map(({ value }) => value),
      ["81.31", "0.00", "81.31"],
    )
    assert.deepEqual(
      report.breakdown.map(({ value }) => value),
      ["0.00", "0.00", "0.00", "81.31", "7.25", "0.00", "0.00", "100.10"],
    )
    assert.deepEqual(
      report.chart.map(({ first }) => first),
      ["0.23", "81.08"],
    )
    assert.deepEqual(
      report.rows.map(({ cells, included }) => [cells[1], cells[6], included]),
      [
        ["PLAN-TODAY", "Due today", true],
        ["PLAN-PARTIAL", "Upcoming", true],
        ["PLAN-OVERDUE", "Overdue", false],
        [approved.run.reference, "Unscheduled", false],
      ],
    )
    const filtered = await json<Dashboard>(
      await request(
        base,
        finance,
        path + "/dashboard" + query + "&direction=Outflow&search=planning",
      ),
    )
    assert.equal(filtered.total, 1)
    assert.equal(filtered.rows[0]!.cells[0], "")
    assert.deepEqual(filtered.metrics, report.metrics)
    const csv = await request(
      base,
      finance,
      path + "/export" + query + "&direction=Outflow&page=2",
    )
    assert.equal(csv.status, 200)
    const contents = await csv.text()
    assert.match(contents, /"Included in projection"/)
    assert.match(
      contents,
      /"100.10","Unscheduled","No expected payment date","No"/,
    )
    assert.doesNotMatch(
      contents + JSON.stringify(report),
      /PRIVATE-PAYROLL|Synthetic future expense|PLAN-PAID/,
    )
    const history = await json<Dashboard>(
      await request(
        base,
        finance,
        path + "/dashboard" + `?from=${stamp(-12)}&to=${stamp(-11)}`,
      ),
    )
    assert.equal(history.metrics[0]!.value, "0.00")
    assert.deepEqual(
      history.rows.map(({ cells }) => cells[6]),
      ["Overdue", "Unscheduled"],
    )
    assert.equal(
      (await request(base, superadmin, path + "/dashboard" + query)).status,
      200,
    )
    for (const actor of [denied, staff, client]) {
      for (const action of ["/dashboard", "/export"])
        assert.equal(
          (await request(base, actor, path + action + query)).status,
          403,
        )
    }
    assert.equal(
      (await request(base, finance, path + "/dashboard?status=INVALID")).status,
      400,
    )
    assert.equal(
      (await request(base, finance, path + "/dashboard", "POST")).status,
      403,
    )
    for (let index = 1; index <= 11; index++) {
      await invoice("PLAN-LATER-" + index, 40, "ISSUED", index.toFixed(2))
    }
    const long = `?from=${stamp(0)}&to=${stamp(50)}&search=PLAN-LATER&sortBy=amount&sortOrder=desc`
    const [first, second] = await Promise.all(
      [1, 2].map(async (page) =>
        json<Dashboard>(
          await request(
            base,
            finance,
            path + "/dashboard" + long + "&page=" + page,
          ),
        ),
      ),
    )
    assert.equal(first.total, 11)
    assert.equal(first.rows.length, 10)
    assert.equal(first.rows[0]?.cells[5], "11.00")
    assert.equal(second.rows[0]?.cells[5], "1.00")
    assert.ok(first.chart.every(({ label }) => /^\d{4}-\d{2}$/.test(label)))
  },
)
