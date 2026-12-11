import { recordedExpenseWhere } from "./recorded-expense.js"
import { cashInvoicePayment } from "./commencement-credits.js"
import { Prisma } from "../../generated/prisma/client.js"
import { readTransaction } from "../../lib/database-read.js"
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
} from "./billing-summary.js"
import { invoiceBookingTermsSelect } from "./invoice-currency.js"
import {
  allocateInvoiceReceivables,
  readBookingPayableBalances,
} from "./booking-collections.js"
import {
  billingProjectLabel,
  billingProjectLabelSelect,
} from "./billing-project-label.js"
import { paymentDate } from "./billing-writes.js"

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
const expenseSortIndexes = { expenseDate: 4, amount: 3, category: 2 } as const
type ExpenseSortKey = keyof typeof expenseSortIndexes
export type ExpenseSort = { key: ExpenseSortKey; direction: "asc" | "desc" }
export function isExpenseSortKey(value: string): value is ExpenseSortKey {
  return Object.hasOwn(expenseSortIndexes, value)
}

export function isRevenueSortKey(value: string): value is RevenueSortKey {
  return Object.hasOwn(revenueSortIndexes, value)
}

const revenueStatusOrder: Record<string, number> = {
  ISSUED: 0,
  PARTIALLY_PAID: 1,
  OVERDUE: 2,
  PAID: 3,
}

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
      return a.localeCompare(b, "en-PH", {
        numeric: key === "invoiceNumber",
        sensitivity: "base",
      })
  }
}

export function billingReportDateRange(from: string, to: string) {
  const start = from ? paymentDate(from, "start date") : undefined
  const end = to ? paymentDate(to, "end date") : undefined
  if (start && end && start > end) fail(400, "Invalid date range")
  const next = end ? new Date(end.getTime() + 86400000) : undefined
  return start || end ? { gte: start, lt: next } : undefined
}

/** Read-only report data; date-only fields and verification timestamps follow the existing report rules. */
export async function billingDashboard(
  kind: string,
  from: string,
  to: string,
  filters: Record<string, string>,
  page?: number,
  sort?: RevenueSort | ExpenseSort,
) {
  if (
    !["revenue", "collections", "receivables", "expense-summary"].includes(kind)
  )
    fail(404, "Report not found")
  const range = billingReportDateRange(from, to)
  const start = range?.gte
  const next = range?.lt
  const timestamps = range
    ? {
        gte: start && new Date(start.getTime() - 28800000),
        lt: next && new Date(next.getTime() - 28800000),
      }
    : undefined
  const { invoices, manual, workflow, expenses, refunds, bookingBalances } =
    await readTransaction(async (db) => {
      const [invoices, manual, workflow, expenses, refunds] = await Promise.all(
        [
          db.invoice.findMany({
            where: {
              status: "ISSUED",
              currency: "PHP",
              ...(kind === "receivables"
                ? { dueDate: next ? { lt: next } : undefined }
                : { issueDate: range }),
            },
            include: {
              client: { select: { fullName: true, email: true } },
              request: {
                select: { title: true, ...invoiceBookingTermsSelect },
              },
              payments: { select: { amount: true } },
              workflowPayment: { select: invoiceWorkflowPaymentSelect },
            },
            orderBy: [{ issueDate: "desc" }, { id: "desc" }],
          }),
          db.invoicePayment.findMany({
            where: {
              ...cashInvoicePayment,
              invoice: {
                status: { in: ["ISSUED", "CANCELLED"] },
                currency: "PHP",
              },
              paidAt: range,
            },
            include: {
              invoice: {
                select: {
                  invoiceNumber: true,
                  client: { select: { fullName: true, email: true } },
                },
              },
            },
            orderBy: [{ paidAt: "desc" }, { id: "desc" }],
          }),
          db.workflowPayment.findMany({
            where: {
              status: "VERIFIED",
              currency: "PHP",
              amount: { gt: 0 },
              verifiedAt: timestamps,
              OR: [
                { invoice: null },
                { invoice: { status: "ISSUED" } },
                { invoice: { status: "CANCELLED" }, refundedAmount: { gt: 0 } },
              ],
            },
            include: {
              invoice: { select: { invoiceNumber: true } },
              workflow: {
                select: {
                  request: {
                    select: {
                      client: { select: { fullName: true, email: true } },
                    },
                  },
                },
              },
            },
            orderBy: [
              { verifiedAt: { sort: "desc", nulls: "last" } },
              { id: "desc" },
            ],
          }),
          db.expense.findMany({
            where: { ...recordedExpenseWhere, expenseDate: range },
            include: {
              createdBy: { select: { fullName: true, email: true } },
              project: { select: billingProjectLabelSelect },
            },
            orderBy: [{ expenseDate: "desc" }, { id: "desc" }],
          }),
          db.workflowPaymentRefund.findMany({
            where: {
              refundedAt: timestamps,
              payment: {
                currency: "PHP",
                isTest: false,
                OR: [
                  { status: { not: "VERIFIED" } },
                  { verifiedById: { not: null } },
                  { reference: null },
                  { reference: { not: { startsWith: "XENDIT-SANDBOX-" } } },
                ],
              },
            },
            include: {
              payment: {
                select: {
                  invoice: { select: { invoiceNumber: true } },
                  workflow: {
                    select: {
                      request: {
                        select: {
                          client: { select: { fullName: true, email: true } },
                        },
                      },
                    },
                  },
                },
              },
            },
          }),
        ],
      )
      const bookingBalances =
        kind === "receivables"
          ? await readBookingPayableBalances(
              db,
              invoices.map(({ requestId }) => requestId),
            )
          : new Map<string, Prisma.Decimal>()
      return { invoices, manual, workflow, expenses, refunds, bookingBalances }
    })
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
    { label: string; value: Prisma.Decimal; context?: string }
  >()
  const addGroup = (
    label: string,
    value: Prisma.Decimal,
    key = label,
    context?: string,
  ) =>
    groups.set(key, {
      label,
      context,
      value: (groups.get(key)?.value ?? zero()).plus(value),
    })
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
    /** Payment to open when the row itself is not one (a refund). */
    paymentId?: string
    cells: string[]
    status?: string
    clientId?: string
    projectId?: string | null
    projectLabel?: string
  }[]
  let columns: string[]
  let series: [string, string] = ["Billed", "Collected"]
  let chartTitle = "Billed vs Collected",
    breakdownTitle = "Revenue by Client"
  let aging: { label: string; value: string }[] = []
  if (kind === "revenue") {
    metric("Total Billed", billed, "Issued in period")
    metric("Total Collected", collected, "Received in period")
    metric("Issued Invoices", invoices.length, "Invoices in period", false)
    if (invoices.length)
      metric("Average Invoice", billed.div(invoices.length), "Issued invoices")
    for (const row of invoices) {
      addMonth(row.issueDate, row.total, "first")
      addGroup(name(row.client), row.total, row.clientId, row.client.email)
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
      ...manual.map((row) => {
        // Xendit invoice refunds are stored as negative payments.
        const refund = row.amount.isNegative()
        const status = refund ? "Refunded" : "Received"
        return {
          id: `manual-${row.id}`,
          date: row.paidAt,
          status,
          cells: [
            row.reference || "—",
            name(row.invoice.client),
            refund ? "Invoice refund" : "Invoice payment",
            row.invoice.invoiceNumber,
            row.amount.toFixed(2),
            "Allocated",
            row.paidAt.toISOString().slice(0, 10),
            status,
          ],
        }
      }),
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
        paymentId: `workflow-${row.paymentId}`,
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
    const balances = allocateInvoiceReceivables(
      invoices,
      bookingBalances,
      now,
    ).filter(
      ({ invoice, receivable }) =>
        receivable.gt(0) && (!start || invoice.dueDate >= start),
    )
    const outstanding = sum(balances.map(({ receivable }) => receivable))
    const overdue = sum(
      balances
        .filter((row) => row.summary.displayStatus === "OVERDUE")
        .map(({ receivable }) => receivable),
    )
    metric("Total Receivables", outstanding, "Outstanding balances")
    metric("Current", outstanding.minus(overdue), "Not past due")
    metric("Overdue", overdue, "Past due")
    metric("Open Invoices", balances.length, "With outstanding balance", false)
    addGroup("Current", outstanding.minus(overdue))
    addGroup("Overdue", overdue)
    const buckets = [zero(), zero(), zero(), zero()]
    for (const { invoice, receivable } of balances) {
      const days = Math.max(
        0,
        Math.floor((today.getTime() - invoice.dueDate.getTime()) / 86400000),
      )
      const index = days <= 30 ? 0 : days <= 60 ? 1 : days <= 90 ? 2 : 3
      buckets[index] = buckets[index].plus(receivable)
    }
    aging = ["0–30 days", "31–60 days", "61–90 days", "90+ days"].map(
      (label, index) => ({ label, value: buckets[index].toFixed(2) }),
    )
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
    rows = balances.map(({ invoice, summary, receivable }) => ({
      id: invoice.id,
      clientId: invoice.clientId,
      status: summary.displayStatus,
      cells: [
        invoice.invoiceNumber,
        name(invoice.client),
        invoice.dueDate.toISOString().slice(0, 10),
        String(
          Math.max(
            0,
            Math.floor(
              (today.getTime() - invoice.dueDate.getTime()) / 86400000,
            ),
          ),
        ),
        summary.total,
        summary.collected,
        receivable.toFixed(2),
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
      projectLabel: row.project ? billingProjectLabel(row.project) : undefined,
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
  const groupLabelCounts = new Map<string, number>()
  for (const { label } of groups.values())
    groupLabelCounts.set(label, (groupLabelCounts.get(label) ?? 0) + 1)
  const groupLabel = ({
    label,
    context,
  }: {
    label: string
    context?: string
  }) =>
    context && (groupLabelCounts.get(label) ?? 0) > 1
      ? `${label} · ${context}`
      : label
  const facet = (values: [string, string][]) =>
    [...new Map(values)]
      .sort(
        ([idA, a], [idB, b]) => a.localeCompare(b) || idA.localeCompare(idB),
      )
      .map(([value, label]) => ({ value, label }))
  const facets = {
    clientId: facet(
      rows.flatMap((row) => {
        if (!row.clientId) return []
        const group = kind === "revenue" ? groups.get(row.clientId) : undefined
        return [[row.clientId, group ? groupLabel(group) : row.cells[1]]]
      }),
    ),
    category:
      kind === "expense-summary"
        ? facet(rows.map((row) => [row.cells[2], row.cells[2]]))
        : [],
    projectId: facet(
      rows.flatMap((row) =>
        row.projectId && row.projectLabel
          ? [[row.projectId, row.projectLabel]]
          : [],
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
  if (kind === "revenue" && sort && isRevenueSortKey(sort.key)) {
    const key = sort.key
    const index = revenueSortIndexes[sort.key]
    const direction = sort.direction === "asc" ? 1 : -1
    matching.sort(
      (a, b) => direction * compareRevenue(a.cells[index], b.cells[index], key),
    )
  }
  if (kind === "expense-summary" && sort && isExpenseSortKey(sort.key)) {
    const key = sort.key
    const index = expenseSortIndexes[key]
    const direction = sort.direction === "asc" ? 1 : -1
    matching.sort(
      (a, b) =>
        direction *
        (key === "amount"
          ? new Prisma.Decimal(a.cells[index]).comparedTo(b.cells[index])
          : a.cells[index].localeCompare(b.cells[index], "en-PH")),
    )
  }
  const safePage = Math.min(
    page ?? 1,
    Math.max(1, Math.ceil(matching.length / PAGE_SIZE)),
  )
  const { skip, take } = pageWindow(safePage)
  return {
    facets,
    total: matching.length,
    page: safePage,
    pageSize: PAGE_SIZE,
    metrics,
    chartTitle,
    breakdownTitle,
    series,
    aging,
    columns,
    rows: (page === undefined
      ? matching
      : matching.slice(skip, skip + take)
    ).map(({ id, paymentId, cells, status }) => ({
      id,
      paymentId,
      cells,
      status,
    })),
    breakdown: [...groups.values()]
      .sort((a, b) => b.value.comparedTo(a.value))
      .map((group) => ({
        label: groupLabel(group),
        value: group.value.toFixed(2),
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
