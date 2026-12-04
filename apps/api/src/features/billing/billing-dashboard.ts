import { createHash } from "node:crypto"
import { Prisma } from "../../generated/prisma/client.js"
import { getPrisma } from "../../lib/db.js"
import { manilaCalendarDay } from "../../shared/calendar-date.js"
import { PAGE_SIZE, pageWindow } from "../../shared/query/pagination.js"
import { fail } from "../../shared/http-error.js"
import {
  isSandboxWorkflowPayment,
  remainingCapturedAmount,
} from "../request-workflow/workflow-payment.js"
import {
  invoiceSummary,
  invoiceWorkflowPaymentSelect,
  summarizeReceivables,
} from "./billing-summary.js"
import { paymentDate } from "./billing-writes.js"
import { readRevenueAndCollections } from "./billing-dashboard-queries.js"

const revenueSortIndexes = {
  invoiceNumber: 0,
  client: 1,
  issueDate: 3,
  billed: 4,
  collected: 5,
  outstanding: 6,
  status: 7,
} as const

type RevenueSortKey = keyof typeof revenueSortIndexes
export type RevenueSort = { key: RevenueSortKey; direction: "asc" | "desc" }

export function isRevenueSortKey(value: string): value is RevenueSortKey {
  return Object.hasOwn(revenueSortIndexes, value)
}

const revenueStatusOrder: Record<string, number> = {
  ISSUED: 0,
  PARTIALLY_PAID: 1,
  OVERDUE: 2,
  PAID: 3,
}
const invoiceNumberSort = new Intl.Collator("en-PH", {
  numeric: true,
  sensitivity: "base",
})
const revenueTextSort = new Intl.Collator("en-PH", { sensitivity: "base" })

function compareRevenue(a: string, b: string, key: RevenueSortKey) {
  switch (key) {
    case "billed":
    case "collected":
    case "outstanding":
      return new Prisma.Decimal(a).comparedTo(b)
    case "status":
      return (revenueStatusOrder[a] ?? 4) - (revenueStatusOrder[b] ?? 4)
    default:
      // ISO dates sort chronologically. Names and invoice numbers use natural text order.
      return (
        key === "invoiceNumber" ? invoiceNumberSort : revenueTextSort
      ).compare(a, b)
  }
}

/** Read-only report data; date-only fields and verification timestamps follow the existing report rules. */
export async function billingDashboard(
  kind: string,
  from: string,
  to: string,
  filters: Record<string, string>,
  page?: number,
  sort?: RevenueSort,
  expectedRevision?: string,
) {
  if (
    !["revenue", "collections", "receivables", "expense-summary"].includes(kind)
  )
    fail(404, "Report not found")
  const start = from ? paymentDate(from, "start date") : undefined
  const end = to ? paymentDate(to, "end date") : undefined
  if (start && end && start > end) fail(400, "Invalid date range")
  const next = end ? new Date(end.getTime() + 86400000) : undefined
  const range = start || end ? { gte: start, lt: next } : undefined
  const timestamps =
    start || end
      ? {
          gte: start && new Date(start.getTime() - 28800000),
          lt: next && new Date(next.getTime() - 28800000),
        }
      : undefined
  const db = getPrisma()!
  const { invoices, manual, workflow, refunds } =
    kind === "revenue" || kind === "collections"
      ? await readRevenueAndCollections(kind === "revenue", range, timestamps)
      : {
          invoices:
            kind === "receivables"
              ? (
                  await db.$transaction(
                    [
                      db.invoice.findMany({
                        where: { status: "ISSUED" },
                        include: {
                          client: { select: { fullName: true, email: true } },
                          request: { select: { title: true } },
                          payments: { select: { amount: true } },
                          workflowPayment: {
                            select: invoiceWorkflowPaymentSelect,
                          },
                        },
                        orderBy: [{ issueDate: "desc" }, { id: "desc" }],
                      }),
                    ],
                    { isolationLevel: "RepeatableRead" },
                  )
                )[0]
              : [],
          manual: [],
          workflow: [],
          refunds: [],
        }
  const expenses =
    kind === "expense-summary"
      ? (
          await db.$transaction(
            [
              db.expense.findMany({
                where: { expenseDate: range },
                include: {
                  createdBy: { select: { fullName: true, email: true } },
                  project: { select: { name: true } },
                },
                orderBy: [{ expenseDate: "desc" }, { id: "desc" }],
              }),
            ],
            { isolationLevel: "RepeatableRead" },
          )
        )[0]
      : []
  const validWorkflow = workflow.filter((row) => !isSandboxWorkflowPayment(row))
  const zero = () => new Prisma.Decimal(0)
  const sum = (values: Prisma.Decimal[]) =>
    values.reduce((a, b) => a.plus(b), zero())
  const name = (user: { fullName: string | null; email: string }) =>
    user.fullName || user.email
  const monthly = new Map<
    string,
    { first: Prisma.Decimal; second: Prisma.Decimal }
  >()
  const groups = new Map<
    string,
    { label: string; value: Prisma.Decimal; clientId?: string }
  >()
  const addGroup = (
    label: string,
    value: Prisma.Decimal,
    clientId?: string,
  ) => {
    const key = clientId ?? label
    const current = groups.get(key)
    groups.set(key, {
      label: current?.label ?? label,
      value: (current?.value ?? zero()).plus(value),
      clientId,
    })
  }
  const addMonth = (
    date: Date | null,
    value: Prisma.Decimal,
    series: "first" | "second",
    timestamp = false,
  ) => {
    if (!date) return
    const key = new Date(date.getTime() + (timestamp ? 28800000 : 0))
      .toISOString()
      .slice(0, 7)
    const item = monthly.get(key) ?? { first: zero(), second: zero() }
    item[series] = item[series].plus(value)
    monthly.set(key, item)
  }
  const manualTotal = sum(manual.map((row) => row.amount))
  const refunded = sum(refunds.map((row) => row.amount))
  const workflowTotal = sum(validWorkflow.map((row) => row.amount)).minus(
    refunded,
  )
  const collected = manualTotal.plus(workflowTotal)
  const billed = sum(invoices.map((row) => row.total))
  const totalExpenses = sum(expenses.map((row) => row.amount))
  const now = new Date()
  const today = manilaCalendarDay(now)
  const metrics: {
    label: string
    value: string
    description: string
    money: boolean
  }[] = []
  const metric = (
    label: string,
    value: Prisma.Decimal | number,
    description: string,
    money = true,
  ) =>
    metrics.push({
      label,
      value: money ? new Prisma.Decimal(value).toFixed(2) : String(value),
      description,
      money,
    })
  let rows: {
    id: string
    cells: string[]
    status?: string
    clientId?: string
    projectId?: string | null
  }[]
  let columns: string[]
  let series: [string, string] = ["Billed", "Collected"]
  let chartTitle = "Billed vs Collected",
    breakdownTitle = "Revenue by Client"
  let aging: { label: string; value: string }[] = []
  let dueDateOutstanding: string | null = null
  if (kind === "revenue") {
    metric("Total Billed", billed, "Issued in period")
    metric("Total Collected", collected, "Received in period")
    metric("Issued Invoices", invoices.length, "Invoices in period", false)
    if (invoices.length)
      metric("Average Invoice", billed.div(invoices.length), "Issued invoices")
    for (const row of invoices) {
      addMonth(row.issueDate, row.total, "first")
      addGroup(name(row.client), row.total, row.clientId)
    }
    for (const row of manual) addMonth(row.paidAt, row.amount, "second")
    for (const row of validWorkflow)
      addMonth(row.verifiedAt, row.amount, "second", true)
    for (const row of refunds)
      addMonth(row.refundedAt, row.amount.negated(), "second", true)
    columns = [
      "Invoice #",
      "Client",
      "Service request",
      "Issue Date",
      "Billed",
      "Collected",
      "Outstanding",
      "Status",
    ]
    rows = invoices.map((row) => {
      const summary = invoiceSummary(row, now)
      return {
        id: row.id,
        clientId: row.clientId,
        status: summary.displayStatus,
        cells: [
          row.invoiceNumber,
          name(row.client),
          row.request.title,
          row.issueDate.toISOString().slice(0, 10),
          summary.total,
          summary.collected,
          summary.outstanding,
          summary.displayStatus,
        ],
      }
    })
  } else if (kind === "collections") {
    metric("Total Collected", collected, "Recognized collections")
    metric("Invoice Payments", manualTotal, "Manual payments")
    metric("Commencement Payments", workflowTotal, "Verified payments")
    metric(
      "Unallocated Collections",
      sum(
        validWorkflow
          .filter((row) => !row.invoice)
          .map(remainingCapturedAmount),
      ),
      "Not applied to an invoice",
    )
    series = ["Invoice payments", "Commencement"]
    chartTitle = "Collections Over Time"
    breakdownTitle = "Collection Source"
    addGroup("Invoice payments", manualTotal)
    addGroup("Commencement payments", workflowTotal)
    for (const row of manual) addMonth(row.paidAt, row.amount, "first")
    for (const row of validWorkflow)
      addMonth(row.verifiedAt, row.amount, "second", true)
    for (const row of refunds)
      addMonth(row.refundedAt, row.amount.negated(), "second", true)
    columns = [
      "Reference",
      "Client",
      "Source",
      "Invoice",
      "Amount",
      "Allocation",
      "Date",
      "Status",
    ]
    rows = [
      ...manual.map((row) => ({
        id: `manual-${row.id}`,
        date: row.paidAt,
        status: "Received",
        cells: [
          row.reference || "—",
          name(row.invoice.client),
          "Invoice payment",
          row.invoice.invoiceNumber,
          row.amount.toFixed(2),
          "Allocated",
          row.paidAt.toISOString().slice(0, 10),
          "Received",
        ],
      })),
      ...validWorkflow.map((row) => ({
        id: `workflow-${row.id}`,
        date: row.verifiedAt,
        status: "Verified",
        cells: [
          row.reference || "—",
          name(row.workflow.request.client),
          "Commencement",
          row.invoice?.invoiceNumber || "—",
          row.amount.toFixed(2),
          row.invoice ? "Allocated" : "Unallocated",
          row.verifiedAt
            ? new Date(row.verifiedAt.getTime() + 28800000)
                .toISOString()
                .slice(0, 10)
            : "—",
          "Verified",
        ],
      })),
      ...refunds.map((row) => ({
        id: row.id,
        date: row.refundedAt,
        status: "Refunded",
        cells: [
          row.id,
          name(row.payment.workflow.request.client),
          "Commencement refund",
          row.payment.invoice?.invoiceNumber || "—",
          row.amount.negated().toFixed(2),
          row.payment.invoice ? "Allocated" : "Unallocated",
          new Date(row.refundedAt.getTime() + 28800000)
            .toISOString()
            .slice(0, 10),
          "Refunded",
        ],
      })),
    ].sort(
      (a, b) =>
        (b.date?.getTime() ?? 0) - (a.date?.getTime() ?? 0) ||
        a.id.localeCompare(b.id),
    )
  } else if (kind === "receivables") {
    chartTitle = "Receivable Aging"
    breakdownTitle = "Due Status"
    const receivables = summarizeReceivables(
      invoices.map((invoice) => ({
        invoice,
        summary: invoiceSummary(invoice, now),
      })),
      today,
      start,
      end,
    )
    const { outstanding, overdue, openCount, balances } = receivables
    dueDateOutstanding = receivables.dueDateOutstanding
    metric(
      "Total Outstanding Receivables",
      outstanding,
      "All open balances across due dates",
    )
    metric("Current", outstanding.minus(overdue), "Due today or later")
    metric("Overdue", overdue, "Past due across all dates")
    metric("Open Invoices", openCount, "All invoices with a balance", false)
    addGroup("Current", outstanding.minus(overdue))
    addGroup("Overdue", overdue)
    aging = [
      "Current and 1–30 days overdue",
      "31–60 days",
      "61–90 days",
      "91+ days",
    ].map((label, index) => ({
      label,
      value: receivables.aging[index].toFixed(2),
    }))
    columns = [
      "Invoice #",
      "Client",
      "Due Date",
      "Days Past Due",
      "Invoice Total",
      "Collected",
      "Outstanding",
      "Status",
    ]
    rows = balances.map(({ invoice, summary, daysPastDue }) => ({
      id: invoice.id,
      clientId: invoice.clientId,
      status: summary.displayStatus,
      cells: [
        invoice.invoiceNumber,
        name(invoice.client),
        invoice.dueDate.toISOString().slice(0, 10),
        String(daysPastDue),
        summary.total,
        summary.collected,
        summary.outstanding,
        summary.displayStatus,
      ],
    }))
  } else {
    chartTitle = "Expenses Over Time"
    breakdownTitle = "Expenses by Category"
    series = ["Expenses", ""]
    metric("Total Expenses", totalExpenses, "Recorded in period")
    metric("Expense Count", expenses.length, "Recorded expenses", false)
    if (expenses.length)
      metric(
        "Average Expense",
        totalExpenses.div(expenses.length),
        "Per recorded expense",
      )
    for (const row of expenses) {
      addMonth(row.expenseDate, row.amount, "first")
      addGroup(row.category, row.amount)
    }
    columns = [
      "Reference",
      "Description",
      "Category",
      "Amount",
      "Expense Date",
      "Vendor",
      "Project",
      "Recorded By",
    ]
    rows = expenses.map((row) => ({
      id: row.id,
      projectId: row.projectId,
      cells: [
        row.reference || "—",
        row.description,
        row.category,
        row.amount.toFixed(2),
        row.expenseDate.toISOString().slice(0, 10),
        row.vendor || "—",
        row.project?.name || "—",
        name(row.createdBy),
      ],
    }))
  }
  const facet = (values: [string, string][]) =>
    [...new Map(values)]
      .sort(
        ([idA, a], [idB, b]) => a.localeCompare(b) || idA.localeCompare(idB),
      )
      .map(([value, label]) => ({ value, label }))
  const facets = {
    clientId: facet(
      rows.flatMap((row) =>
        row.clientId ? [[row.clientId, row.cells[1]]] : [],
      ),
    ),
    category:
      kind === "expense-summary"
        ? facet(rows.map((row) => [row.cells[2], row.cells[2]]))
        : [],
    projectId: facet(
      rows.flatMap((row) =>
        row.projectId ? [[row.projectId, row.cells[6]]] : [],
      ),
    ),
  }
  const search = (filters.search ?? "").toLowerCase()
  const matching = rows.filter(
    (row) =>
      (!search ||
        row.cells.some((cell) => cell.toLowerCase().includes(search))) &&
      (!filters.clientId || row.clientId === filters.clientId) &&
      (!filters.status ||
        (filters.status === "CURRENT"
          ? row.status !== "OVERDUE"
          : row.status === filters.status)) &&
      (!filters.source || row.cells[2] === filters.source) &&
      (!filters.allocation || row.cells[5] === filters.allocation) &&
      (!filters.category || row.cells[2] === filters.category) &&
      (!filters.projectId || row.projectId === filters.projectId),
  )
  let revision: string | undefined
  if (kind === "revenue") {
    if (sort) {
      const index = revenueSortIndexes[sort.key]
      const direction = sort.direction === "asc" ? 1 : -1
      matching.sort(
        (a, b) =>
          direction *
            compareRevenue(a.cells[index], b.cells[index], sort.key) ||
          b.cells[3].localeCompare(a.cells[3]) ||
          (a.id < b.id ? 1 : a.id > b.id ? -1 : 0),
      )
    }
    // Revalidate the same ordered detail rows without holding a database snapshot open.
    revision = createHash("sha256")
      .update(
        JSON.stringify([
          from,
          to,
          Object.entries(filters).sort(),
          sort,
          matching,
        ]),
      )
      .digest("hex")
    if (expectedRevision && expectedRevision !== revision)
      fail(
        409,
        "Revenue results changed. Refresh the report to start at page 1.",
      )
  }
  const safePage = Math.min(
    page ?? 1,
    Math.max(1, Math.ceil(matching.length / PAGE_SIZE)),
  )
  const { skip, take } = pageWindow(safePage)
  return {
    ...(revision ? { revision } : {}),
    facets,
    total: matching.length,
    page: safePage,
    pageSize: PAGE_SIZE,
    metrics,
    ...(kind === "receivables" ? { dueDateOutstanding } : {}),
    chartTitle,
    breakdownTitle,
    series,
    aging,
    columns,
    rows: (page === undefined
      ? matching
      : matching.slice(skip, skip + take)
    ).map(({ id, cells, status }) => ({ id, cells, status })),
    breakdown: [...groups.values()]
      .sort((a, b) => b.value.comparedTo(a.value))
      .map(({ label, value, clientId }) => ({
        label,
        value: value.toFixed(2),
        ...(clientId ? { clientId } : {}),
      })),
    chart: [...monthly]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([label, value]) => ({
        label,
        first: value.first.toFixed(2),
        second: value.second.toFixed(2),
      })),
  }
}
