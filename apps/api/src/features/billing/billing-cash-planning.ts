import { Prisma } from "../../generated/prisma/client.js"
import { getPrisma } from "../../lib/db.js"
import { manilaCalendarDay } from "../../shared/calendar-date.js"
import { fail } from "../../shared/http-error.js"
import { PAGE_SIZE, pageWindow } from "../../shared/query/pagination.js"
import {
  invoiceSummary,
  invoiceWorkflowPaymentSelect,
} from "./billing-summary.js"
import { billingPayrollReport } from "./billing-payroll-report.js"
import { paymentDate } from "./billing-writes.js"

const zero = new Prisma.Decimal(0)
const day = (date: Date) => date.toISOString().slice(0, 10)
const dayMs = 86400000
export const planningTypes = ["Client invoice", "Approved payroll"]
export const planningDirections = ["Inflow", "Outflow"]
export const planningStatuses = [
  "Upcoming",
  "Due today",
  "Overdue",
  "Unscheduled",
]
export const planningSortKeys = ["expectedDate", "amount", "reference"]
export const planningBasis =
  "Invoice due dates are collection assumptions. Payroll has no documented payment date. Recorded expenses do not identify unpaid commitments. Overdue and unscheduled balances are outside the dated projection. Simulator activity is excluded."

type Activity = {
  id: string
  date: string
  reference: string
  description: string
  type: string
  direction: string
  amount: Prisma.Decimal
  verifiedSettlements: string
  status: string
  included: boolean
  cutoff?: string
}

export async function billingCashPlanning({
  from,
  to,
  search,
  type,
  direction,
  status,
  sortBy,
  sortOrder,
  page,
}: {
  from: string
  to: string
  search: string
  type: string
  direction: string
  status: string
  sortBy: string
  sortOrder: string
  page?: number
}) {
  const now = new Date()
  const today = manilaCalendarDay(now)
  const observedOn = day(today)
  const start = from ? paymentDate(from, "start date") : today
  const end = to
    ? paymentDate(to, "end date")
    : new Date(today.getTime() + 29 * dayMs)
  if (start > end) fail(400, "Invalid planning date range")
  const effectiveFrom = day(start < today ? today : start)
  const effectiveTo = day(end)
  const [invoices, payroll] = await Promise.all([
    getPrisma()!.invoice.findMany({
      where: {
        status: "ISSUED",
        currency: "PHP",
        dueDate: { lte: end < today ? today : end },
      },
      select: {
        id: true,
        invoiceNumber: true,
        dueDate: true,
        status: true,
        currency: true,
        total: true,
        payments: { select: { amount: true } },
        workflowPayment: { select: invoiceWorkflowPaymentSelect },
        client: { select: { fullName: true } },
      },
    }),
    billingPayrollReport({
      from: "0001-01-01",
      to: "9999-12-31",
      asOf: observedOn,
    }),
  ])
  const records: Activity[] = []
  let expected = zero
  let overdue = zero
  let unscheduled = zero
  const buckets = new Map<string, Prisma.Decimal>()
  const monthly =
    (end.getTime() - Math.max(today.getTime(), start.getTime())) / dayMs > 30
  for (const invoice of invoices) {
    const summary = invoiceSummary(invoice, now)
    const amount = new Prisma.Decimal(summary.outstanding)
    if (!amount.gt(0)) continue
    const date = day(invoice.dueDate)
    const pastDue = summary.displayStatus === "OVERDUE"
    const included = date >= effectiveFrom && date <= effectiveTo
    if (!pastDue && !included) continue
    if (pastDue) overdue = overdue.plus(amount)
    else {
      expected = expected.plus(amount)
      const key = monthly ? date.slice(0, 7) : date
      buckets.set(key, (buckets.get(key) ?? zero).plus(amount))
    }
    records.push({
      id: invoice.id,
      date,
      reference: invoice.invoiceNumber,
      description: invoice.client.fullName || "Client invoice",
      type: "Client invoice",
      direction: "Inflow",
      amount,
      verifiedSettlements: summary.collected,
      status: pastDue
        ? "Overdue"
        : date === observedOn
          ? "Due today"
          : "Upcoming",
      included,
    })
  }
  for (const row of payroll.rows) {
    const amount = new Prisma.Decimal(row.cells[5])
    if (!amount.gt(0)) continue
    unscheduled = unscheduled.plus(amount)
    records.push({
      id: row.id,
      date: "",
      reference: row.cells[0],
      description: row.payroll.cutoffLabel,
      type: "Approved payroll",
      direction: "Outflow",
      amount,
      status: "Unscheduled",
      verifiedSettlements: row.cells[4],
      included: false,
      cutoff: row.cells[1],
    })
  }

  const term = search.trim().toLowerCase()
  const matching = records.filter(
    (row) =>
      (!type || row.type === type) &&
      (!direction || row.direction === direction) &&
      (!status || row.status === status) &&
      (!term ||
        [row.reference, row.description].some((value) =>
          value.toLowerCase().includes(term),
        )),
  )
  const group = (row: Activity) => (row.included ? 0 : row.date ? 1 : 2)
  matching.sort((a, b) => {
    const comparison =
      sortBy === "amount"
        ? a.amount.comparedTo(b.amount)
        : sortBy === "reference"
          ? a.reference.localeCompare(b.reference)
          : a.date.localeCompare(b.date)
    return (
      group(a) - group(b) ||
      (sortOrder === "desc" ? -comparison : comparison) ||
      a.reference.localeCompare(b.reference) ||
      a.id.localeCompare(b.id)
    )
  })
  const safePage = Math.min(
    page ?? 1,
    Math.max(1, Math.ceil(matching.length / PAGE_SIZE)),
  )
  const { skip, take } = pageWindow(safePage)
  const columns = [
    "Expected Date",
    "Reference",
    "Description",
    "Type",
    "Direction",
    "Outstanding Amount",
    "Planning Status",
  ]
  return {
    reporting: {
      from: day(start),
      to: day(end),
      asOf: observedOn,
      effectiveFrom,
      effectiveTo,
    },
    columns,
    total: matching.length,
    page: safePage,
    pageSize: PAGE_SIZE,
    facets: {},
    rows: (page === undefined
      ? matching
      : matching.slice(skip, skip + take)
    ).map((row) => ({
      id: row.id,
      status: row.status,
      included: row.included,
      cutoff: row.cutoff,
      verifiedSettlements: row.verifiedSettlements,
      cells: [
        row.date,
        row.reference,
        row.description,
        row.type,
        row.direction,
        row.amount.toFixed(2),
        row.status,
      ],
    })),
    metrics: [
      {
        label: "Expected Collections",
        value: expected.toFixed(2),
        money: true,
        description: "Outstanding invoices by due date",
      },
      {
        label: "Scheduled Payroll Outflows",
        value: "—",
        money: false,
        description: "Payment dates unavailable",
      },
      {
        label: "Other Planned Outflows",
        value: "—",
        money: false,
        description: "Unpaid expense commitments unavailable",
      },
      {
        label: "Projected Net Cash Movement",
        value: expected.toFixed(2),
        money: true,
        description: "Partial projection based on documented dates",
      },
    ],
    chartTitle: "Cash Flow Projection",
    breakdownTitle: "Financial obligations breakdown",
    series: ["Expected collections"] as [string],
    chart: [...buckets.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([label, amount]) => ({
        label,
        first: amount.toFixed(2),
      })),
    aging: [],
    breakdown: [
      { label: "Upcoming client collections", value: expected.toFixed(2) },
      { label: "Overdue client collections", value: overdue.toFixed(2) },
      {
        label: "Unscheduled payroll obligations",
        value: unscheduled.toFixed(2),
      },
    ],
  }
}
