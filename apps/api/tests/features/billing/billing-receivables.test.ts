import assert from "node:assert/strict"
import { test } from "node:test"
import { Prisma } from "../../../src/generated/prisma/client.js"
import {
  invoiceSummary,
  summarizeReceivables,
} from "../../../src/features/billing/billing-summary.js"
import { manilaCalendarDay } from "../../../src/shared/calendar-date.js"

test("Receivables date filtering scopes details without changing open balances or aging", () => {
  const now = new Date("2026-12-03T16:00:00Z")
  const today = manilaCalendarDay(now)
  const invoice = (number: string, due: string, total: string) => ({
    number,
    dueDate: new Date(due),
    total: new Prisma.Decimal(total),
    status: "ISSUED" as const,
    currency: "PHP",
  })
  const manual = (amount: string) => ({ amount: new Prisma.Decimal(amount) })
  const commencement = {
    ...manual("20.02"),
    refundedAmount: new Prisma.Decimal(0),
    currency: "PHP",
    status: "VERIFIED" as const,
    reference: null,
    verifiedById: "admin",
    isTest: false,
  }
  const issued = [
    {
      ...invoice("future", "2027-01-01", "50.01"),
      payments: [],
      workflowPayment: null,
    },
    {
      ...invoice("older", "2026-06-30", "60.02"),
      payments: [],
      workflowPayment: null,
    },
    {
      ...invoice("today", "2026-12-04", "20.03"),
      payments: [],
      workflowPayment: null,
    },
    {
      ...invoice("partial", "2026-12-03", "100.00"),
      payments: [manual("25.01")],
      workflowPayment: commencement,
    },
    {
      ...invoice("paid", "2026-12-04", "40.04"),
      payments: [manual("40.04")],
      workflowPayment: null,
    },
    {
      ...invoice("overpaid-history", "2026-12-04", "20.00"),
      payments: [manual("21.00")],
      workflowPayment: null,
    },
    {
      ...invoice("test-payment", "2026-10-24", "9.00"),
      payments: [],
      workflowPayment: { ...commencement, reference: "py-test", isTest: true },
    },
  ]
  const invoices = [
    ...issued,
    {
      ...invoice("cancelled", "2026-12-04", "900.00"),
      status: "CANCELLED" as const,
      payments: [],
      workflowPayment: null,
    },
  ]
  const summaries = invoices.map((row) => ({
    invoice: row,
    summary: invoiceSummary(row, now),
  }))
  const overview = summarizeReceivables(
    summaries.filter(({ invoice }) => invoice.status === "ISSUED"),
    today,
  )
  const all = summarizeReceivables(summaries, today)
  assert.equal(all.outstanding.toFixed(2), "194.03")
  assert.equal(all.outstanding.toFixed(2), overview.outstanding.toFixed(2))
  assert.equal(all.overdue.toFixed(2), "123.99")
  assert.deepEqual(
    all.aging.map((bucket) => bucket.toFixed(2)),
    ["125.01", "9.00", "0.00", "60.02"],
  )
  assert.deepEqual(
    all.balances.map(({ invoice: row, summary, daysPastDue }) => [
      row.number,
      summary.outstanding,
      daysPastDue,
    ]),
    [
      ["future", "50.01", 0],
      ["older", "60.02", 157],
      ["today", "20.03", 0],
      ["partial", "54.97", 1],
      ["test-payment", "9.00", 41],
    ],
  )
  assert.equal(all.dueDateOutstanding, null)

  const ranged = summarizeReceivables(
    summaries,
    today,
    new Date("2026-12-03"),
    today,
  )
  assert.equal(ranged.dueDateOutstanding, "75.00")
  assert.deepEqual(
    ranged.balances.map(({ invoice: row }) => row.number),
    ["today", "partial"],
  )
  assert.equal(ranged.openCount, all.openCount)
  assert.equal(ranged.outstanding.toFixed(2), all.outstanding.toFixed(2))
  assert.deepEqual(ranged.aging, all.aging)
  const empty = summarizeReceivables(
    summaries,
    today,
    new Date("2026-12-20"),
    new Date("2026-12-31"),
  )
  assert.equal(empty.dueDateOutstanding, "0.00")
  assert.equal(empty.balances.length, 0)
  assert.equal(empty.outstanding.toFixed(2), "194.03")
})

test("Receivables aging advances at midnight in Manila", () => {
  const invoice = {
    dueDate: new Date("2026-11-04"),
    total: new Prisma.Decimal("10.00"),
    status: "ISSUED" as const,
    currency: "PHP",
    payments: [],
    workflowPayment: null,
  }
  const snapshot = (utcTime: string) => {
    const now = new Date(utcTime)
    return summarizeReceivables(
      [{ invoice, summary: invoiceSummary(invoice, now) }],
      manilaCalendarDay(now),
    )
  }
  const before = snapshot("2026-12-04T15:59:59Z")
  const after = snapshot("2026-12-04T16:00:00Z")
  assert.equal(before.balances[0].daysPastDue, 30)
  assert.equal(after.balances[0].daysPastDue, 31)
  assert.deepEqual(
    before.aging.map((amount) => amount.toFixed(2)),
    ["10.00", "0.00", "0.00", "0.00"],
  )
  assert.deepEqual(
    after.aging.map((amount) => amount.toFixed(2)),
    ["0.00", "10.00", "0.00", "0.00"],
  )
})
