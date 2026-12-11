import { recordedExpenseWhere } from "./recorded-expense.js"
import { Prisma } from "../../generated/prisma/client.js"
import { getPrisma } from "../../lib/db.js"
import { PAGE_SIZE, pageWindow } from "../../shared/query/pagination.js"
import { billingReportDateRange } from "./billing-dashboard.js"
import {
  billingProjectLabel,
  billingProjectLabelSelect,
} from "./billing-project-label.js"

export const projectFinancialBasis =
  "Revenue totals, charts, and attribution coverage use issued PHP invoices by issue date. Other-currency invoices are listed separately at face value. Project-tagged expense amounts use recorded expense dates. Tags and attribution coverage do not establish direct-cost classification or cost completeness. Missing expenses do not establish zero costs. Labor, overhead and profit are outside this report."

export const projectFinancialSortKeys = [
  "project",
  "client",
  "revenue",
  "expenses",
]
const zero = new Prisma.Decimal(0)
const money = (amount: Prisma.Decimal) => amount.toFixed(2)
const day = (date: Date) => date.toISOString().slice(0, 10)
const percent = (part: Prisma.Decimal, total: Prisma.Decimal) =>
  total.gt(0) ? part.times(100).div(total).toFixed(2) : null
const projectSelect = {
  ...billingProjectLabelSelect,
  clientId: true,
  requestId: true,
  workspaceGroupId: true,
} satisfies Prisma.ProjectSelect
type Project = Prisma.ProjectGetPayload<{ select: typeof projectSelect }>
type Source = {
  id: string
  reference: string
  date: string
  amount: string
  currency: string
}
const currencyTotals = (totals: Map<string, Prisma.Decimal>) =>
  [...totals]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([currency, amount]) => ({ currency, amount: money(amount) }))
type Group = {
  project: Project
  revenue: Prisma.Decimal
  foreignRevenue: Map<string, Prisma.Decimal>
  expenses: Prisma.Decimal
  invoiceCount: number
  expenseCount: number
  invoices: Source[]
  expenseRecords: Source[]
}
type Query = {
  from: string
  to: string
  clientId: string
  search: string
  sortBy: string
  sortOrder: string
  page?: number
  projectId?: string
}

export async function billingProjectFinancial({
  from,
  to,
  clientId,
  search,
  sortBy,
  sortOrder,
  page,
  projectId,
}: Query) {
  const range = billingReportDateRange(from, to)
  const [invoices, expenses] = await getPrisma()!.$transaction(
    [
      getPrisma()!.invoice.findMany({
        where: {
          status: "ISSUED",
          issueDate: range,
          ...(projectId ? { projectId } : {}),
        },
        select: {
          id: true,
          invoiceNumber: true,
          clientId: true,
          requestId: true,
          projectId: true,
          project: { select: projectSelect },
          issuedSnapshot: true,
          issueDate: true,
          total: true,
          currency: true,
        },
        orderBy: [{ issueDate: "asc" }, { id: "asc" }],
      }),
      getPrisma()!.expense.findMany({
        where: {
          ...recordedExpenseWhere,
          expenseDate: range,
          ...(projectId ? { projectId } : {}),
        },
        select: {
          id: true,
          reference: true,
          description: true,
          amount: true,
          currency: true,
          expenseDate: true,
          project: { select: projectSelect },
        },
        orderBy: [{ expenseDate: "asc" }, { id: "asc" }],
      }),
    ],
    { isolationLevel: "RepeatableRead" },
  )
  const groups = new Map<string, Group>()
  const groupFor = (project: Project) => {
    let group = groups.get(project.id)
    if (!group) {
      group = {
        project,
        revenue: zero,
        foreignRevenue: new Map(),
        expenses: zero,
        invoiceCount: 0,
        expenseCount: 0,
        invoices: [],
        expenseRecords: [],
      }
      groups.set(project.id, group)
    }
    return group
  }
  let totalRevenue = zero
  let totalExpenses = zero
  let attributedRevenue = zero
  let taggedExpenses = zero
  let invalidRevenue = zero
  let invoiceCount = 0
  let eligibleInvoiceCount = 0
  let expenseCount = 0
  let invalidInvoiceCount = 0
  for (const invoice of invoices) {
    const pesoInvoice = invoice.currency === "PHP"
    if (pesoInvoice) {
      totalRevenue = totalRevenue.plus(invoice.total)
      eligibleInvoiceCount++
    }
    if (!invoice.projectId) continue
    const snapshot = invoice.issuedSnapshot
    if (
      !invoice.project ||
      invoice.project.clientId !== invoice.clientId ||
      invoice.project.requestId !== invoice.requestId ||
      (snapshot &&
        typeof snapshot === "object" &&
        !Array.isArray(snapshot) &&
        Object.hasOwn(snapshot, "projectId") &&
        snapshot.projectId !== invoice.projectId)
    ) {
      if (pesoInvoice) {
        invalidRevenue = invalidRevenue.plus(invoice.total)
        invalidInvoiceCount++
      }
      continue
    }
    const group = groupFor(invoice.project)
    if (pesoInvoice) {
      attributedRevenue = attributedRevenue.plus(invoice.total)
      invoiceCount++
      group.revenue = group.revenue.plus(invoice.total)
    } else {
      group.foreignRevenue.set(
        invoice.currency,
        (group.foreignRevenue.get(invoice.currency) ?? zero).plus(
          invoice.total,
        ),
      )
    }
    group.invoiceCount++
    if (projectId)
      group.invoices.push({
        id: invoice.id,
        reference: invoice.invoiceNumber,
        date: day(invoice.issueDate),
        amount: money(invoice.total),
        currency: invoice.currency,
      })
  }
  for (const expense of expenses) {
    totalExpenses = totalExpenses.plus(expense.amount)
    if (!expense.project) continue
    const group = groupFor(expense.project)
    taggedExpenses = taggedExpenses.plus(expense.amount)
    expenseCount++
    group.expenses = group.expenses.plus(expense.amount)
    group.expenseCount++
    if (projectId)
      group.expenseRecords.push({
        id: expense.id,
        reference: expense.reference || expense.description,
        date: day(expense.expenseDate),
        amount: money(expense.amount),
        currency: expense.currency,
      })
  }
  const clientName = (project: Project) => project.client.fullName || "Client"
  const byLabel = (a: string, b: string) =>
    a.localeCompare(b, "en-PH", { sensitivity: "base" })
  const term = search.trim().toLowerCase()
  const matching = [...groups.values()].filter(
    ({ project }) =>
      (!clientId || project.clientId === clientId) &&
      (!term ||
        [
          project.name,
          clientName(project),
          project.request?.referenceNumber ?? "",
          project.id,
        ].some((value) => value.toLowerCase().includes(term))),
  )
  matching.sort((a, b) => {
    const comparison =
      sortBy === "revenue"
        ? a.revenue.comparedTo(b.revenue)
        : sortBy === "expenses"
          ? a.expenses.comparedTo(b.expenses)
          : sortBy === "client"
            ? byLabel(clientName(a.project), clientName(b.project))
            : byLabel(a.project.name, b.project.name)
    return (
      (sortOrder === "desc" ? -comparison : comparison) ||
      a.project.id.localeCompare(b.project.id)
    )
  })
  const safePage = Math.min(
    page ?? 1,
    Math.max(1, Math.ceil(matching.length / PAGE_SIZE)),
  )
  const { skip, take } = pageWindow(safePage)
  const visible =
    page === undefined ? matching : matching.slice(skip, skip + take)
  const hasForeignRevenue = matching.some(
    ({ foreignRevenue }) => foreignRevenue.size > 0,
  )
  const rows = visible.map((group) => ({
    id: group.project.id,
    reference: group.project.request?.referenceNumber || group.project.id,
    cells: [
      group.project.name,
      clientName(group.project),
      String(group.invoiceCount),
      money(group.revenue),
      String(group.expenseCount),
      money(group.expenses),
      ...(hasForeignRevenue
        ? [
            currencyTotals(group.foreignRevenue)
              .map(({ currency, amount }) => `${currency} ${amount}`)
              .join(", "),
          ]
        : []),
    ],
  }))
  const selected = projectId ? groups.get(projectId) : undefined
  const revenueCoverage = percent(attributedRevenue, totalRevenue)
  const expenseCoverage = percent(taggedExpenses, totalExpenses)
  const clients = new Map(
    [...groups.values()].map(({ project }) => [
      project.clientId,
      clientName(project),
    ]),
  )
  return {
    reporting: { from, to },
    columns: [
      "Project",
      "Client",
      "Issued Invoices",
      "Project Revenue",
      "Recorded Expenses",
      "Tagged Expense Amount",
      ...(hasForeignRevenue ? ["Revenue in Other Currencies"] : []),
    ],
    rows,
    total: matching.length,
    page: safePage,
    pageSize: PAGE_SIZE,
    facets: {
      clientId: [...clients]
        .sort((a, b) => byLabel(a[1], b[1]))
        .map(([value, label]) => ({ value, label })),
    },
    metrics: [
      {
        label: "Project Revenue",
        value: money(attributedRevenue),
        money: true,
        description: `${invoiceCount} of ${eligibleInvoiceCount} issued PHP invoices attributed`,
      },
      {
        label: "Project-Tagged Expenses",
        value: money(taggedExpenses),
        money: true,
        description: `${expenseCount} of ${expenses.length} expense records tagged`,
      },
      {
        label: "Revenue Attribution",
        value: revenueCoverage === null ? "—" : revenueCoverage + "%",
        money: false,
        description: "Share of issued revenue by amount",
      },
      {
        label: "Expense Attribution",
        value: expenseCoverage === null ? "—" : expenseCoverage + "%",
        money: false,
        description: "Share of recorded expenses by amount",
      },
    ],
    coverage: {
      totalRevenue: money(totalRevenue),
      attributedRevenue: money(attributedRevenue),
      revenueCoverage,
      totalExpenses: money(totalExpenses),
      taggedExpenses: money(taggedExpenses),
      expenseCoverage,
      invoiceCount,
      eligibleInvoiceCount,
      expenseCount,
      eligibleExpenseCount: expenses.length,
      invalidRevenue: money(invalidRevenue),
      invalidInvoiceCount,
    },
    chartTitle: "Revenue and tagged expenses by project",
    breakdownTitle: "Financial attribution coverage",
    series: ["Project revenue", "Project-tagged expenses"] as [string, string],
    chart: visible.map(({ project, revenue, expenses }) => ({
      label: billingProjectLabel(project),
      first: money(revenue),
      second: money(expenses),
    })),
    aging: [],
    breakdown: [
      { label: "Attributed revenue", value: money(attributedRevenue) },
      {
        label: "Unattributed revenue",
        value: money(totalRevenue.minus(attributedRevenue)),
      },
      { label: "Project-tagged expenses", value: money(taggedExpenses) },
      {
        label: "Unallocated expenses",
        value: money(totalExpenses.minus(taggedExpenses)),
      },
    ],
    detail: selected
      ? {
          ...rows[0],
          name: selected.project.name,
          client: clientName(selected.project),
          workspaceIdentity: selected.project.workspaceGroupId
            ? "group:" + selected.project.workspaceGroupId
            : "ungrouped-project:" + selected.project.id,
          invoices: selected.invoices,
          expenses: selected.expenseRecords,
          foreignRevenue: currencyTotals(selected.foreignRevenue),
        }
      : undefined,
  }
}
