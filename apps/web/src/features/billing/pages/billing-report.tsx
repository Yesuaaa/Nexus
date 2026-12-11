"use client"

import { useEffect, useState, type CSSProperties } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { usePortalAccount } from "@/features/auth/providers/account-context"
import { canAccessRoute } from "@/features/workspaces/model/route-policy"
import { projectWorkspaceHref } from "@/features/project-workspace/api/project-workspace-api"
import { formatPayrollMoney } from "@/features/payroll/model/money"
import { Banknote, CircleDollarSign, Clock3, Eye, Receipt } from "lucide-react"
import {
  apiRequest,
  downloadAuthenticatedFile,
} from "@/features/auth/api/auth-api"
import { errorMessage } from "@/lib/error-message"
import { cn } from "@/lib/utils"
import { useAsyncResource } from "@/lib/use-async-resource"
import { DateInput } from "@/components/ui/date-input"
import { Input } from "@/components/ui/input"
import {
  ClearFiltersButton,
  FilterSelect,
  filterBarClass,
} from "@/components/ui/filter-select"
import { HoverTooltip } from "@/components/ui/hover-tooltip"
import { InfoTip } from "@/components/ui/info-tip"
import { TableSortButton } from "@/components/ui/table-sort-button"
import { useTableSort } from "@/components/ui/use-local-table"
import {
  DataTableSkeletonRows,
  TableSkeletonBody,
} from "@/components/ui/data-table-skeleton"
import { SearchField } from "@/components/ui/search-field"
import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { KpiCards } from "@/components/ui/kpi-cards"
import { OverviewPanel, InlineBar } from "@/components/ui/overview-panel"
import { MonthlyComparison } from "@/components/ui/overview-charts"
import { Skeleton } from "@/components/ui/skeleton"
import { EmptyState } from "@/components/ui/empty-state"
import {
  expenseCategoryTone,
  invoiceStatus,
  money as formatMoney,
} from "../model/format"
import { useTableSearchQuery } from "@/components/ui/use-table-search-query"
import {
  DataTableEmptyState,
  ResponsiveDataTable,
  ResponsiveDataTableHeader,
  ResponsiveDataTableColumnHeader,
  ResponsiveDataTableBody,
  ResponsiveDataTableRow,
  ResponsiveDataTableCell,
} from "@/components/ui/responsive-data-table"
import { InvoicePanel, type BillingInvoice } from "../components/invoice-panel"
import { PaymentDetails, type Collection } from "../components/payment-details"
import {
  SidePanel,
  SidePanelBody,
  SidePanelHeader,
  SidePanelSection,
  SidePanelError,
  SidePanelFooter,
  SidePanelButton,
  DetailList,
  DetailItem,
  useSidePanel,
} from "@/components/ui/side-panel"
import { Pill } from "@/components/ui/pill"
import {
  TablePaginationFooter,
  pageRange,
} from "@/components/ui/table-pagination-footer"
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui/table"

export type ReportMetric = {
  label: string
  value: string
  description: string
  money: boolean
}
type PayrollRecord = {
  classification?: string
  expectedPaymentDate?: string | null
  schedulingStatus?: string

  revision: number
  revisionId: string
  cutoffLabel: string
  cutoffFrom: string
  batchId: string | null
  paymentReferences: string[]
  discrepancies: number
  simulated: { succeeded: number; pending: number; failed: number }
  simulatedAmount: string
}
type Dashboard = {
  total: number
  page: number
  pageSize: number
  facets: Record<string, { value: string; label: string }[]>
  metrics: ReportMetric[]
  approvedRunCount?: number
  hasSimulatorActivity?: boolean
  hasConfirmedPayouts?: boolean
  reporting?: {
    aggregation?: "daily" | "monthly"
    from: string
    to: string
    asOf?: string
    effectiveFrom?: string
    effectiveTo?: string
  }
  coverage?: {
    invalidRevenue: string
    invalidInvoiceCount: number
    totalRevenue: string
    totalExpenses: string
  }
  chartTitle: string
  breakdownTitle: string
  series: [string, string?]
  aging: { label: string; value: string }[]
  columns: string[]
  rows: {
    id: string
    /** The payment a refund row belongs to; the refund has its own ID. */
    paymentId?: string
    cells: string[]
    status?: string
    payroll?: PayrollRecord
    included?: boolean
    cutoff?: string
    verifiedSettlements?: string
    contractualDueDate?: string
    reference?: string
  }[]
  breakdown: { label: string; value: string }[]
  chart: { label: string; first: string; second?: string }[]
}
const reportingBasis: Record<string, string> = {
  "Project Financial Performance":
    "Revenue totals, charts, and attribution coverage use issued PHP invoices by issue date. Other currencies are listed separately. Expenses use recorded expense dates. Project tags do not establish direct cost classification. Missing expenses do not establish zero costs. Labor and overhead allocations are unavailable. Attribution coverage measures recorded activity only. This report does not measure full project profitability.",
  "Cash Planning":
    "Projected Net Movement is expected inflows minus expected outflows. This partial forecast does not report cash balances or profit. Collections use expected dates when set and contractual invoice due dates otherwise. Overdue and unscheduled balances stay outside dated projections. Payroll uses expected payment dates and vendor bills use outstanding balances by due date. The projection is partial and excludes simulator activity.",
  Revenue:
    "Invoices are grouped by issue date. Collections are grouped by payment date. Outstanding balances reflect current invoice balances.",
  Collections:
    "Invoice payments are grouped by payment date. Commencement payments are grouped by verification date in Manila time.",
  Receivables:
    "The reporting period filters by invoice due date. Outstanding balances and aging reflect the current invoice balances.",
  "Expense Overview": "Expenses are grouped by expense date.",
  "Payroll Report":
    "Approved payroll uses the cutoff end date. Confirmed payouts use settlement date. Outstanding uses payments linked to selected runs through the as-of date, in Manila time. Approval and reconciliation statuses are current, and simulator activity is separate.",
}
const kinds: Record<string, string> = {
  Revenue: "revenue",
  Collections: "collections",
  Receivables: "receivables",
  "Expense Overview": "expense-summary",
  "Payroll Report": "payroll",
  "Cash Planning": "cash-planning",
  "Project Financial Performance": "project-financial-performance",
}
const stamp = (date: Date) => date.toISOString().slice(0, 10)
export function calendarMonthRange(month: string) {
  const first = new Date(month + "-01T00:00:00Z")
  return {
    from: stamp(first),
    to: stamp(new Date(first.setUTCMonth(first.getUTCMonth() + 1, 0))),
  }
}
export function periodRange(period: string) {
  const today = new Date(
    new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" }) +
      "T00:00:00Z",
  )
  const year = today.getUTCFullYear(),
    month = today.getUTCMonth()
  const first = (offset: number) => new Date(Date.UTC(year, month + offset, 1))
  if (period === "last-month")
    return {
      from: stamp(first(-1)),
      to: stamp(new Date(first(0).getTime() - 86400000)),
    }
  if (period === "year")
    return { from: stamp(new Date(Date.UTC(year, 0, 1))), to: stamp(today) }
  return {
    from: stamp(
      first(period === "3-months" ? -2 : period === "6-months" ? -5 : 0),
    ),
    to: stamp(today),
  }
}
const projectPeriods = [
  { value: "month", label: "This Month" },
  { value: "last-month", label: "Last Month" },
  { value: "year", label: "This Year" },
  { value: "all", label: "All Time" },
  { value: "custom", label: "Custom Range" },
]
const projectSortOptions = [
  { key: "project", direction: "asc", label: "Project, A to Z" },
  { key: "client", direction: "asc", label: "Client, A to Z" },
  {
    key: "revenue",
    direction: "desc",
    label: "Project revenue, highest first",
  },
  { key: "revenue", direction: "asc", label: "Project revenue, lowest first" },
  {
    key: "expenses",
    direction: "desc",
    label: "Tagged expenses, highest first",
  },
  { key: "expenses", direction: "asc", label: "Tagged expenses, lowest first" },
] as const
type ProjectSortKey = (typeof projectSortOptions)[number]["key"]

const planningPeriods = [
  { value: "next-7", label: "Next 7 Days" },
  { value: "next-30", label: "Next 30 Days" },
  { value: "next-60", label: "Next 60 Days" },
  { value: "next-90", label: "Next 90 Days" },
  { value: "month", label: "This Month" },
  { value: "next-month", label: "Next Month" },
  { value: "custom", label: "Custom Range" },
]
function planningRange(period: string, today: string) {
  const date = new Date(today + "T00:00:00Z")
  if (period === "month") return calendarMonthRange(today.slice(0, 7))
  if (period === "next-month") {
    date.setUTCMonth(date.getUTCMonth() + 1, 1)
    return calendarMonthRange(stamp(date).slice(0, 7))
  }
  const days = Number(period.slice(5))
  date.setUTCDate(date.getUTCDate() + days - 1)
  return { from: today, to: stamp(date) }
}

const options = (values: string[]) =>
  values.map((value) => ({ value, label: value.replaceAll("_", " ") }))
const detailFilters: Record<
  string,
  { key: string; label: string; choices?: ReturnType<typeof options> }[]
> = {
  "Project Financial Performance": [{ key: "clientId", label: "Client" }],
  "Cash Planning": [
    {
      key: "type",
      label: "Activity type",
      choices: options([
        "Client invoice",
        "Approved payroll",
        "Payroll remittance",
        "Vendor bill",
      ]),
    },
    {
      key: "direction",
      label: "Direction",
      choices: options(["Inflow", "Outflow"]),
    },
    {
      key: "status",
      label: "Status",
      choices: options(["Upcoming", "Due today", "Overdue", "Unscheduled"]),
    },
  ],
  Revenue: [
    { key: "clientId", label: "Client" },
    {
      key: "status",
      label: "Status",
      choices: options(["ISSUED", "PARTIALLY_PAID", "PAID", "OVERDUE"]),
    },
  ],
  Collections: [
    {
      key: "source",
      label: "Source",
      choices: options([
        "Invoice payment",
        "Invoice refund",
        "Commencement",
        "Commencement refund",
      ]),
    },
    {
      key: "allocation",
      label: "Allocation",
      choices: options(["Allocated", "Unallocated"]),
    },
  ],
  Receivables: [
    { key: "clientId", label: "Client" },
    {
      key: "status",
      label: "Due status",
      choices: options(["CURRENT", "OVERDUE"]),
    },
  ],
  "Expense Overview": [
    { key: "category", label: "Category" },
    { key: "projectId", label: "Project" },
  ],
  "Payroll Report": [
    {
      key: "status",
      label: "Payout status",
      choices: options(["Outstanding", "Settled", "Needs attention"]),
    },
  ],
}
const icons = [Receipt, Banknote, CircleDollarSign, Clock3]
const revenueSortKeys = {
  "Invoice #": "invoiceNumber",
  Client: "client",
  "Issue Date": "issueDate",
  Billed: "billed",
  Collected: "collected",
  Outstanding: "outstanding",
  Status: "status",
} as const
type RevenueColumn = keyof typeof revenueSortKeys
type RevenueSortKey = (typeof revenueSortKeys)[RevenueColumn]
const revenueSortOptions = Object.entries(revenueSortKeys).flatMap(
  ([label, key]) =>
    (["asc", "desc"] as const).map((direction) => ({
      key,
      direction,
      label: `${label}, ${direction === "asc" ? "ascending" : "descending"}`,
    })),
)
const payrollSortKeys = {
  "Cutoff Date": "cutoff",
  Employees: "employees",
  "Approved Net Pay": "approved",
  "Confirmed Through As-of": "confirmed",
  Outstanding: "outstanding",
} as const
type PayrollColumn = keyof typeof payrollSortKeys
type PayrollSortKey = (typeof payrollSortKeys)[PayrollColumn]
const payrollSortOptions = [
  { key: "cutoff", direction: "desc", label: "Cutoff date, newest first" },
  { key: "cutoff", direction: "asc", label: "Cutoff date, oldest first" },
  ...(
    [
      ["employees", "Employees"],
      ["approved", "Approved net pay"],
      ["confirmed", "Confirmed payouts"],
      ["outstanding", "Outstanding payroll"],
    ] as const
  ).flatMap(([key, label]) => [
    { key, direction: "desc", label: label + ", highest first" } as const,
    { key, direction: "asc", label: label + ", lowest first" } as const,
  ]),
] as const

const expenseSortOptions = [
  {
    key: "expenseDate",
    direction: "desc",
    label: "Expense date, newest first",
  },
  { key: "expenseDate", direction: "asc", label: "Expense date, oldest first" },
  { key: "amount", direction: "desc", label: "Amount, highest first" },
  { key: "amount", direction: "asc", label: "Amount, lowest first" },
  { key: "category", direction: "asc", label: "Category, A to Z" },
  { key: "category", direction: "desc", label: "Category, Z to A" },
] as const
const planningSortOptions = [
  {
    key: "expectedDate",
    direction: "asc",
    label: "Expected date, earliest first",
  },
  {
    key: "expectedDate",
    direction: "desc",
    label: "Expected date, latest first",
  },
  {
    key: "amount",
    direction: "desc",
    label: "Outstanding amount, highest first",
  },
  {
    key: "amount",
    direction: "asc",
    label: "Outstanding amount, lowest first",
  },
  { key: "reference", direction: "asc", label: "Reference, A to Z" },
] as const
type PlanningSortKey = (typeof planningSortOptions)[number]["key"]

type ExpenseSortKey = (typeof expenseSortOptions)[number]["key"]
const amountColumns = new Set([
  "Project Revenue",
  "Tagged Expense Amount",
  "Outstanding Amount",
  "Billed",
  "Collected",
  "Outstanding",
  "Amount",
  "Invoice Total",
  "Approved Net Pay",
  "Confirmed Through As-of",
])
const centeredColumns = new Set([
  "Issue Date",
  "Due Date",
  "Expense Date",
  "Date",
  "Days Past Due",
  "Allocation",
  "Status",
  "Category",
  "Payout Status",
  "Expected Payment Date",
  "Scheduling Status",
])

function reportCell(column: string, value: string) {
  if (column === "Allocation")
    return (
      <Pill tone={value === "Allocated" ? "success" : "warning"}>{value}</Pill>
    )
  if (column === "Expected Payment Date") return value || "—"
  if (column === "Scheduling Status")
    return (
      <Pill
        tone={
          value === "Overdue"
            ? "danger"
            : value === "Settled"
              ? "success"
              : "neutral"
        }
      >
        {value}
      </Pill>
    )
  if (column === "Payout Status")
    return (
      <Pill
        tone={
          value === "Settled"
            ? "success"
            : value === "Needs attention"
              ? "danger"
              : "warning"
        }
      >
        {value}
      </Pill>
    )
  if (column === "Status") {
    if (value === "Received" || value === "Verified")
      return <Pill tone="success">{value}</Pill>
    const status = invoiceStatus(value)
    return <Pill tone={status.tone}>{status.label}</Pill>
  }
  if (column === "Category")
    return <Pill tone={expenseCategoryTone(value)}>{value}</Pill>
  return amountColumns.has(column) ? formatMoney(value) : value
}

function ReportDetails({
  id,
  isPayment,
  onClose,
}: {
  id: string
  isPayment: boolean
  onClose: () => void
}) {
  const panel = useSidePanel(onClose)
  const params = new URLSearchParams({ id })
  if (isPayment) {
    params.set("id", id.replace(/^(manual|workflow)-/, ""))
    params.set(
      "source",
      id.startsWith("workflow-") ? "COMMENCEMENT" : "INVOICE",
    )
  }
  const endpoint = isPayment ? "payments" : "invoices"
  const resource = useAsyncResource(
    (signal) =>
      apiRequest<{ rows: Array<BillingInvoice | Collection> }>(
        "/api/billing/" + endpoint + "?" + params,
        { signal },
      ),
    [id, isPayment],
  )
  const record = resource.data?.rows[0]
  if (!resource.loading && !resource.error && record) {
    if ("source" in record)
      return <PaymentDetails payment={record} onClose={onClose} />
    return (
      <InvoicePanel
        invoice={record}
        canManage={false}
        onClose={onClose}
        onChanged={onClose}
        onEdit={onClose}
        onReplace={onClose}
      />
    )
  }
  return (
    <SidePanel open={panel.open} onOpenChange={panel.onOpenChange}>
      <SidePanelHeader
        title={isPayment ? "Payment details" : "Invoice details"}
        description="Report record details"
      />
      <SidePanelBody density="compact">
        {resource.loading ? (
          <p role="status">Loading details…</p>
        ) : resource.error ? (
          <SidePanelError message={resource.error} onRetry={resource.retry} />
        ) : (
          <Alert>This record is no longer available.</Alert>
        )}
      </SidePanelBody>
    </SidePanel>
  )
}

type ProjectFinancialSource = {
  id: string
  reference: string
  date: string
  amount: string
  currency?: string
}
type ProjectFinancialDetail = {
  name: string
  client: string
  reference: string
  workspaceIdentity: string
  cells: string[]
  invoices: ProjectFinancialSource[]
  expenses: ProjectFinancialSource[]
  foreignRevenue?: { currency: string; amount: string }[]
}

function ProjectFinancialDetails({
  endpoint,
  id,
  range,
  onClose,
  onInvoice,
}: {
  endpoint: string
  id: string
  range: { from: string; to: string }
  onClose: () => void
  onInvoice: (id: string) => void
}) {
  const account = usePortalAccount()
  const panel = useSidePanel(onClose)
  const params = new URLSearchParams(range)
  const result = useAsyncResource(
    (signal) =>
      apiRequest<ProjectFinancialDetail>(
        `${endpoint}/projects/${encodeURIComponent(id)}?${params}`,
        { signal },
      ),
    [endpoint, id, range.from, range.to],
  )
  const detail = result.data
  const invoiceAccess = canAccessRoute(
    account,
    "/billing-finance/management/invoices",
  )
  const expensePath = "/billing-finance/reports/expenses/records"
  const workspacePath = detail
    ? projectWorkspaceHref(detail.workspaceIdentity)
    : ""
  const sections = detail
    ? [
        { label: "Issued invoices", items: detail.invoices, invoice: true },
        {
          label: "Tagged expense records",
          items: detail.expenses,
          invoice: false,
        },
      ]
    : []
  return (
    <SidePanel open={panel.open} onOpenChange={panel.onOpenChange}>
      <SidePanelHeader
        title={detail?.name ?? "Project financial records"}
        eyebrow="Project financial records"
        wrapTitle
        wrapDescription
        description={
          detail ? detail.client + " · " + detail.reference : undefined
        }
      />
      <SidePanelBody>
        {result.loading ? (
          <Skeleton
            className="h-28"
            role="status"
            aria-label="Loading project financial records"
          />
        ) : result.error ? (
          <div className="grid justify-items-start gap-2">
            <Alert>{result.error}</Alert>
            <Button variant="outline" size="sm" onClick={result.retry}>
              Try again
            </Button>
          </div>
        ) : (
          detail && (
            <div className="grid gap-5">
              <p className="m-0 text-sm text-muted-foreground">
                {range.from && range.to
                  ? `${range.from} to ${range.to}`
                  : "All time"}{" "}
                · {reportingBasis["Project Financial Performance"]}
              </p>
              <DetailList layout="summary">
                <DetailItem label="Project revenue (PHP)" emphasis>
                  {formatPayrollMoney(detail.cells[3])}
                </DetailItem>
                {detail.foreignRevenue?.map(({ currency, amount }) => (
                  <DetailItem
                    key={currency}
                    label={`Project revenue (${currency})`}
                  >
                    {formatMoney(amount, currency)}
                  </DetailItem>
                ))}
                <DetailItem label="Project-tagged expenses">
                  {detail.expenses.length
                    ? formatPayrollMoney(detail.cells[5])
                    : "No recorded expenses"}
                </DetailItem>
              </DetailList>
              {sections.map(({ label, items, invoice }) => (
                <section key={label} aria-label={label}>
                  <h3 className="mb-2 text-sm font-semibold">
                    {label} ({items.length})
                  </h3>
                  {items.length ? (
                    <ul className="m-0 list-none divide-y divide-border p-0">
                      {items.map((item) => (
                        <li
                          key={item.id}
                          className="flex items-center justify-between gap-3 py-2 text-sm"
                        >
                          <div className="min-w-0 break-words">
                            {invoice && invoiceAccess ? (
                              <Button
                                variant="link"
                                size="sm"
                                onClick={() => onInvoice(item.id)}
                              >
                                {item.reference}
                              </Button>
                            ) : (
                              <span>{item.reference}</span>
                            )}
                            <p className="m-0 text-xs text-muted-foreground">
                              {item.date}
                            </p>
                          </div>
                          <span className="shrink-0 tabular-nums">
                            {formatMoney(item.amount, item.currency)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <EmptyState
                      size="sm"
                      title={
                        invoice ? "No issued invoices" : "No recorded expenses"
                      }
                    />
                  )}
                </section>
              ))}
              <div className="flex flex-wrap gap-2">
                {canAccessRoute(account, expensePath) && (
                  <Button asChild variant="outline" size="sm">
                    <Link
                      href={`${expensePath}?${new URLSearchParams({ ...range, projectId: id, projectName: detail.name })}`}
                    >
                      View Expense Records
                    </Link>
                  </Button>
                )}
                {canAccessRoute(account, workspacePath) && (
                  <Button asChild variant="outline" size="sm">
                    <Link href={workspacePath}>Open project workspace</Link>
                  </Button>
                )}
              </div>
            </div>
          )
        )}
      </SidePanelBody>
    </SidePanel>
  )
}

export function BillingReport({
  title,
  reportView,
}: {
  title: string
  reportView?: "overview" | "records"
}) {
  const isRevenue = title === "Revenue"
  const showSummary = reportView !== "records"
  const showFullRecords = reportView !== "overview"
  const params = useSearchParams()
  const account = usePortalAccount()
  const isPayroll = title === "Payroll Report"
  const isReceivables = title === "Receivables"
  const allDueDates = isReceivables && reportView === "overview"
  const isPlanning = title === "Cash Planning"
  const isProjectFinancial = title === "Project Financial Performance"
  const isExpenses = title === "Expense Overview"
  const acceptsReportQuery = Boolean(reportView) || isPayroll || isExpenses
  const preset = acceptsReportQuery ? params.get("period") : null
  const [period, setPeriod] = useState(() => {
    if (allDueDates) return "all"
    if (isProjectFinancial) return "month"
    if (isPlanning) return "next-30"
    if (
      (isPayroll && preset === "calendar-month") ||
      (isReceivables && preset === "all")
    )
      return preset
    if (
      preset &&
      [
        "month",
        "last-month",
        "3-months",
        "6-months",
        "year",
        "custom",
      ].includes(preset)
    )
      return preset
    if (acceptsReportQuery && (params.has("from") || params.has("to")))
      return "custom"
    return isReceivables ? "all" : "6-months"
  })
  const [customFrom, setCustomFrom] = useState(
    acceptsReportQuery ? (params.get("from") ?? "") : "",
  )
  const [customTo, setCustomTo] = useState(
    acceptsReportQuery ? (params.get("to") ?? "") : "",
  )
  const [asOf, setAsOf] = useState(isPayroll ? (params.get("asOf") ?? "") : "")
  const [month, setMonth] = useState(() => {
    const requested = params.get("month")
    return isPayroll && requested && /^\d{4}-(0[1-9]|1[0-2])$/.test(requested)
      ? requested
      : periodRange("month").to.slice(0, 7)
  })
  const today = periodRange("month").to
  const [search, setSearch] = useState(
    isExpenses || reportView === "records" ? (params.get("search") ?? "") : "",
  )
  const [filters, setFilters] = useState<Record<string, string>>(
    isExpenses
      ? {
          category: params.get("category") ?? "",
          projectId: params.get("projectId") ?? "",
        }
      : reportView === "records"
        ? Object.fromEntries(
            detailFilters[title].map(({ key }) => [key, params.get(key) ?? ""]),
          )
        : {},
  )
  const detailFiltered = Boolean(
    search.trim() || Object.values(filters).some(Boolean),
  )
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState("")
  const [page, setPage] = useState(() => {
    const requested = Number(params.get("page"))
    return reportView === "records" &&
      Number.isSafeInteger(requested) &&
      requested >= 1 &&
      requested <= 100000
      ? requested
      : 1
  })
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [sourceInvoiceId, setSourceInvoiceId] = useState<string | null>(null)
  const isCollection = title === "Collections"
  // Invoice and payment details come from pages with their own access.
  const recordPath = isCollection
    ? "/billing-finance/management/payments"
    : isRevenue || isReceivables
      ? "/billing-finance/management/invoices"
      : null
  const hasRowActions =
    isProjectFinancial ||
    isPlanning ||
    isPayroll ||
    (recordPath !== null && canAccessRoute(account, recordPath))
  const rowActionLabel = isProjectFinancial
    ? "Inspect project"
    : isPlanning
      ? "Inspect activity"
      : isPayroll
        ? "Inspect payroll run"
        : isCollection
          ? "View payment"
          : "View invoice"
  const range =
    period === "custom"
      ? { from: customFrom, to: customTo }
      : (isProjectFinancial || isReceivables) && period === "all"
        ? { from: "", to: "" }
        : isPlanning
          ? planningRange(period, today)
          : period === "calendar-month" && /^\d{4}-\d{2}$/.test(month)
            ? calendarMonthRange(month)
            : isPayroll && period === "month"
              ? calendarMonthRange(today.slice(0, 7))
              : periodRange(period)
  const expenseSort = isExpenses
    ? expenseSortOptions.find(
        ({ key, direction }) =>
          params.get("sortBy") === key && params.get("sortOrder") === direction,
      )
    : undefined
  const revenueSort =
    isRevenue && reportView === "records"
      ? Object.values(revenueSortKeys).find(
          (key) => key === params.get("sortBy"),
        )
      : undefined
  const payrollSort =
    isPayroll && reportView === "records"
      ? payrollSortOptions.find(
          ({ key, direction }) =>
            key === params.get("sortBy") &&
            direction === params.get("sortOrder"),
        )
      : undefined
  const sort = useTableSort<
    | RevenueSortKey
    | PayrollSortKey
    | ExpenseSortKey
    | PlanningSortKey
    | ProjectSortKey
  >(
    isProjectFinancial
      ? "project"
      : isPlanning
        ? "expectedDate"
        : isPayroll
          ? (payrollSort?.key ?? "cutoff")
          : isExpenses
            ? (expenseSort?.key ?? "expenseDate")
            : (revenueSort ?? "issueDate"),
    isPlanning || isProjectFinancial
      ? "asc"
      : (expenseSort?.direction ??
          payrollSort?.direction ??
          (revenueSort && params.get("sortOrder") === "asc" ? "asc" : "desc")),
  )
  const toolbarSortOptions = isProjectFinancial
    ? projectSortOptions
    : isPlanning
      ? planningSortOptions
      : isPayroll
        ? payrollSortOptions
        : isExpenses
          ? expenseSortOptions
          : isRevenue && reportView === "records"
            ? revenueSortOptions
            : null
  const endpoint = "/api/billing/reports/" + kinds[title]
  const { query: searchQuery, pending: searchPending } =
    useTableSearchQuery(search)
  const query = new URLSearchParams({
    ...range,
    ...filters,
    search: searchQuery,
    ...(isPayroll ? { asOf } : {}),
    ...(isProjectFinancial ||
    isPlanning ||
    isPayroll ||
    isExpenses ||
    title === "Revenue"
      ? { sortBy: sort.sortKey, sortOrder: sort.direction }
      : {}),
  })
  const reportPeriod = new URLSearchParams({
    period,
    ...(period === "custom" ? range : {}),
    ...(period === "calendar-month" ? { month } : {}),
    ...(isPayroll && asOf ? { asOf } : {}),
  })
  const recordQuery =
    reportView === "records"
      ? new URLSearchParams([
          ...reportPeriod,
          ...Object.entries({
            ...filters,
            search,
            ...(isRevenue || isPayroll
              ? { sortBy: sort.sortKey, sortOrder: sort.direction }
              : {}),
            ...(page > 1 ? { page: String(page) } : {}),
          }).filter(([, value]) => value),
        ]).toString()
      : null
  const viewQuery =
    recordQuery ??
    (reportView === "overview" &&
    !allDueDates &&
    (params.size || period !== "6-months" || asOf)
      ? new URLSearchParams([
          ...Array.from(params).filter(([key]) => !reportPeriod.has(key)),
          ...reportPeriod,
        ]).toString()
      : null)
  useEffect(() => {
    if (!viewQuery || window.location.search === "?" + viewQuery) return
    window.history.replaceState(
      null,
      "",
      window.location.pathname + "?" + viewQuery,
    )
  }, [viewQuery])
  const invalidPlanningRange =
    (isPlanning || (isProjectFinancial && period === "custom")) &&
    (!range.from || !range.to || range.from > range.to)
  const periodKey = [range.from, range.to, isPayroll ? asOf : ""].join()
  const result = useAsyncResource(
    async (signal) => ({
      periodKey,
      dashboard: await apiRequest<Dashboard>(
        `${endpoint}/dashboard?${query}&page=${page}`,
        { signal },
      ),
    }),
    [endpoint, query.toString(), page],
    {
      fallbackError: "Couldn't load the report.",
      enabled: !invalidPlanningRange,
    },
  )
  const loading = result.loading || searchPending
  // Another period's totals must not stay on screen under the new label.
  const data =
    ((isPlanning || isProjectFinancial) && result.error) ||
    result.data?.periodKey !== periodKey
      ? undefined
      : result.data.dashboard
  const selectedPlanning = isPlanning
    ? data?.rows.find(({ id }) => id === selectedId)
    : undefined
  const selectedPayroll = isPayroll
    ? data?.rows.find(({ id }) => id === selectedId)
    : undefined
  async function exportCsv() {
    setExportError("")
    setExporting(true)
    try {
      await downloadAuthenticatedFile(
        `${endpoint}/export?${query}`,
        `converyn-${kinds[title]}.csv`,
      )
    } catch (error) {
      setExportError(errorMessage(error, "Couldn't export the report."))
    } finally {
      setExporting(false)
    }
  }
  const chartHasData = data?.chart.some(
    (row) => Number(row.first) || Number(row.second),
  )
  const distribution = data?.aging.length ? data.aging : (data?.breakdown ?? [])
  const maxBreakdown = Math.max(
    0,
    ...distribution.map((row) => Number(row.value)),
  )
  const responsive =
    isRevenue ||
    isCollection ||
    title === "Receivables" ||
    isPayroll ||
    isPlanning ||
    isProjectFinancial
  const stackRows = responsive
  const revenueGrid = cn(
    "grid items-center gap-2 max-[560px]:gap-1",
    isPlanning
      ? "grid-cols-[minmax(0,0.9fr)_minmax(0,1.15fr)_minmax(0,1.65fr)_minmax(0,1fr)_minmax(0,1.25fr)_minmax(0,0.65fr)_minmax(0,1.1fr)_minmax(0,1.35fr)_4.5rem]"
      : isPayroll
        ? "grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,0.65fr)_minmax(0,1.2fr)_minmax(0,1.6fr)_minmax(0,1.1fr)_minmax(0,1.1fr)_minmax(0,1.4fr)_minmax(0,1.2fr)_3.5rem]"
        : "grid-cols-[repeat(var(--report-columns),minmax(0,1fr))]",
  )
  const detailGrid = cn(
    revenueGrid,
    stackRows &&
      "@max-[1000px]:grid-cols-2 @max-[1000px]:gap-x-3 @max-[1000px]:gap-y-2",
  )
  const headerGrid = cn(
    revenueGrid,
    stackRows && "@max-[1000px]:hidden",
    isPayroll && "min-h-14 py-3 leading-5",
  )
  const ColumnHeader = responsive ? ResponsiveDataTableColumnHeader : TableHead
  const ReportRow = responsive ? ResponsiveDataTableRow : TableRow
  const ReportCell = responsive ? ResponsiveDataTableCell : TableCell
  const displayColumns = (data?.columns ?? []).map((label, index) => ({
    label,
    index,
  }))
  if (isPlanning) {
    const amount = displayColumns.findIndex(
      ({ label }) => label === "Outstanding Amount",
    )
    const direction = displayColumns.findIndex(
      ({ label }) => label === "Direction",
    )
    if (direction >= 0 && amount > direction)
      displayColumns.splice(direction, 0, ...displayColumns.splice(amount, 1))
  }
  const cardStatusColumn =
    stackRows && hasRowActions
      ? displayColumns.find(({ label }) =>
          ["Status", "Payout Status", "Planning Status"].includes(label),
        )?.index
      : undefined
  const columns = [
    ...displayColumns.map(({ label }) => label),
    ...(hasRowActions ? ["Actions"] : []),
  ]
  const columnHeaders = columns.map((column) => {
    const sortKey =
      isRevenue && Object.hasOwn(revenueSortKeys, column)
        ? revenueSortKeys[column as RevenueColumn]
        : isPayroll && Object.hasOwn(payrollSortKeys, column)
          ? payrollSortKeys[column as PayrollColumn]
          : undefined
    const direction = sortKey ? sort.directionFor(sortKey) : null
    return (
      <ColumnHeader
        key={column}
        aria-sort={
          direction === "asc"
            ? "ascending"
            : direction === "desc"
              ? "descending"
              : undefined
        }
        className={
          isPlanning || isProjectFinancial
            ? "text-center"
            : amountColumns.has(column)
              ? "text-right"
              : column === "Actions" || centeredColumns.has(column)
                ? "text-center"
                : undefined
        }
      >
        {isRevenue && sortKey && showFullRecords ? (
          <TableSortButton
            label={column}
            className="max-w-full text-inherit [overflow-wrap:anywhere]"
            ariaLabel={
              sortKey === "invoiceNumber" ? "Sort by Invoice Number" : undefined
            }
            direction={direction}
            onClick={() => {
              sort.toggle(sortKey)
              setPage(1)
            }}
          />
        ) : isPayroll ? (
          column.replace("As-of", "As\u2011of")
        ) : (
          column
        )}
      </ColumnHeader>
    )
  })
  const reportRows = data?.rows
    .slice(0, showFullRecords ? undefined : 5)
    .map((row) => (
      <ReportRow
        key={row.id}
        {...(responsive ? { variant: "directory" as const } : {})}
        className={cn(
          responsive && detailGrid + " max-[560px]:px-2",
          stackRows && hasRowActions && "@max-[1000px]:relative",
          isPayroll &&
            "transition-colors hover:bg-[var(--portal-hover,#f8fafd)]",
        )}
      >
        {displayColumns.map(({ index }, position) => {
          const cell = row.cells[index]
          return (
            <ReportCell
              key={data.columns[index]}
              className={cn(
                (isPlanning || isProjectFinancial) &&
                  "@min-[1000px]:text-center",
                amountColumns.has(data.columns[index])
                  ? cn(
                      "tabular-nums [overflow-wrap:anywhere]",
                      !isPlanning && !isProjectFinancial && "text-right",
                    )
                  : centeredColumns.has(data.columns[index])
                    ? "text-center"
                    : stackRows
                      ? "[overflow-wrap:anywhere]"
                      : undefined,
                stackRows && "@max-[1000px]:text-left",
                stackRows &&
                  hasRowActions &&
                  position === 0 &&
                  (cardStatusColumn === undefined
                    ? "@max-[1000px]:col-span-2 @max-[1000px]:pr-12"
                    : "@max-[1000px]:col-start-1 @max-[1000px]:row-start-1"),
                cardStatusColumn !== undefined &&
                  position === 1 &&
                  index !== cardStatusColumn &&
                  "@max-[1000px]:col-start-1 @max-[1000px]:row-start-2",
                index === cardStatusColumn &&
                  "@max-[1000px]:col-start-2 @max-[1000px]:row-start-1 @max-[1000px]:justify-self-end",
              )}
            >
              {stackRows && (
                <span
                  aria-hidden="true"
                  className={cn(
                    "mb-0.5 hidden text-muted-foreground",
                    index !== cardStatusColumn && "@max-[1000px]:block",
                  )}
                >
                  {data.columns[index]}
                </span>
              )}
              {isPlanning ? (
                data.columns[index] === "Outstanding Amount" ? (
                  formatPayrollMoney(cell)
                ) : data.columns[index] === "Planning Status" ? (
                  <Pill
                    tone={
                      cell === "Overdue"
                        ? "danger"
                        : cell === "Due today"
                          ? "warning"
                          : "neutral"
                    }
                  >
                    {cell}
                  </Pill>
                ) : (
                  cell || "—"
                )
              ) : isProjectFinancial &&
                data.columns[index] === "Tagged Expense Amount" &&
                row.cells[4] === "0" ? (
                "—"
              ) : (isPayroll || isProjectFinancial) &&
                amountColumns.has(data.columns[index]) ? (
                formatPayrollMoney(cell)
              ) : (
                reportCell(data.columns[index], cell)
              )}
            </ReportCell>
          )
        })}
        {hasRowActions && (
          <ReportCell
            className={cn(
              "text-center",
              stackRows &&
                (cardStatusColumn === undefined
                  ? "@max-[1000px]:absolute @max-[1000px]:top-3 @max-[1000px]:right-3 @max-[1000px]:text-left"
                  : "@max-[1000px]:col-start-2 @max-[1000px]:row-start-2 @max-[1000px]:self-start @max-[1000px]:justify-self-end"),
            )}
          >
            <Button
              type="button"
              variant="rowAction"
              size={null}
              aria-label={
                isProjectFinancial
                  ? `${rowActionLabel} ${row.cells[0]} · ${row.cells[1]}`
                  : isPlanning
                    ? rowActionLabel + " " + row.cells[1]
                    : row.cells[0] && row.cells[0] !== "—"
                      ? rowActionLabel + " " + row.cells[0]
                      : rowActionLabel
              }
              onClick={() => setSelectedId(row.paymentId ?? row.id)}
            >
              <Eye size={14} aria-hidden="true" />
              <HoverTooltip>{rowActionLabel}</HoverTooltip>
            </Button>
          </ReportCell>
        )}
      </ReportRow>
    ))
  return (
    <section className="mt-5 grid gap-4">
      {selectedId && !isPayroll && !isPlanning && !isProjectFinancial && (
        <ReportDetails
          key={selectedId}
          id={selectedId}
          isPayment={isCollection}
          onClose={() => setSelectedId(null)}
        />
      )}
      {isProjectFinancial && selectedId && (
        <ProjectFinancialDetails
          key={selectedId}
          endpoint={endpoint}
          id={selectedId}
          range={range}
          onClose={() => setSelectedId(null)}
          onInvoice={(id) => {
            setSelectedId(null)
            setSourceInvoiceId(id)
          }}
        />
      )}
      {sourceInvoiceId && (
        <ReportDetails
          id={sourceInvoiceId}
          isPayment={false}
          onClose={() => setSourceInvoiceId(null)}
        />
      )}
      {selectedPlanning && (
        <SidePanel
          open
          onOpenChange={(open) => {
            if (!open) setSelectedId(null)
          }}
        >
          <SidePanelHeader
            title={selectedPlanning.cells[1]}
            eyebrow="Cash Planning activity"
            description={selectedPlanning.cells[2]}
            meta={
              <Pill
                tone={
                  selectedPlanning.status === "Overdue"
                    ? "danger"
                    : selectedPlanning.status === "Due today"
                      ? "warning"
                      : "neutral"
                }
              >
                {selectedPlanning.status ?? selectedPlanning.cells[6]}
              </Pill>
            }
            wrapTitle
            wrapDescription
          />
          <SidePanelBody>
            <DetailList layout="summary">
              <DetailItem label="Outstanding amount" emphasis>
                {formatPayrollMoney(selectedPlanning.cells[5])}
              </DetailItem>
              <DetailItem label="Expected date">
                {selectedPlanning.cells[0] || "Unscheduled"}
              </DetailItem>
            </DetailList>
            <SidePanelSection title="Planning details">
              <DetailList layout="stacked">
                {selectedPlanning.cells.slice(3).map((cell, offset) => {
                  const index = offset + 3
                  if (index === 5 || index === 6) return null
                  return (
                    <DetailItem
                      key={data?.columns[index]}
                      label={data?.columns[index] ?? "Details"}
                    >
                      {cell || "Unscheduled"}
                    </DetailItem>
                  )
                })}
                {selectedPlanning.contractualDueDate && (
                  <DetailItem label="Contractual due date">
                    {selectedPlanning.contractualDueDate}
                  </DetailItem>
                )}
                {selectedPlanning.verifiedSettlements !== undefined && (
                  <DetailItem label="Verified settlements to date">
                    {formatPayrollMoney(selectedPlanning.verifiedSettlements)}
                  </DetailItem>
                )}
              </DetailList>
            </SidePanelSection>
            <p className="text-sm text-muted-foreground">
              {selectedPlanning.included
                ? "Included in the dated projection."
                : "Shown separately from the dated projection."}
            </p>
          </SidePanelBody>
          <SidePanelFooter className="flex-wrap justify-between">
            <SidePanelButton
              variant="secondary"
              onClick={() => setSelectedId(null)}
            >
              Close
            </SidePanelButton>
            <div className="flex flex-wrap gap-2">
              {selectedPlanning.cutoff ? (
                <>
                  <Button asChild variant="outline" size="sm">
                    <Link
                      href={`/billing-finance/reports/payroll/records?${new URLSearchParams(
                        {
                          from: selectedPlanning.cutoff,
                          to: selectedPlanning.cutoff,
                          search: selectedPlanning.cells[1],
                        },
                      )}`}
                    >
                      View Payroll Report
                    </Link>
                  </Button>
                  {canAccessRoute(
                    account,
                    "/module/payroll/reconciliation",
                  ) && (
                    <Button asChild variant="outline" size="sm">
                      <Link
                        href={`/module/payroll/reconciliation?run=${encodeURIComponent(selectedPlanning.id)}`}
                      >
                        Open in Payroll
                      </Link>
                    </Button>
                  )}
                </>
              ) : selectedPlanning.cells[3] === "Vendor bill" ? (
                canAccessRoute(
                  account,
                  "/billing-finance/management/vendor-bills",
                ) && (
                  <Button asChild variant="outline" size="sm">
                    <Link
                      href={`/billing-finance/management/vendor-bills?search=${encodeURIComponent(selectedPlanning.cells[1])}`}
                    >
                      Open Vendor Bills
                    </Link>
                  </Button>
                )
              ) : canAccessRoute(
                  account,
                  "/billing-finance/management/invoices",
                ) ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setSelectedId(null)
                    setSourceInvoiceId(selectedPlanning.id)
                  }}
                >
                  View invoice details
                </Button>
              ) : null}
            </div>
          </SidePanelFooter>
        </SidePanel>
      )}
      {selectedPayroll?.payroll && (
        <SidePanel
          open
          onOpenChange={(open) => {
            if (!open) setSelectedId(null)
          }}
        >
          <SidePanelHeader
            title={selectedPayroll.payroll.classification ?? "Payroll run"}
            eyebrow={selectedPayroll.cells[0]}
            description={selectedPayroll.payroll.cutoffLabel}
            meta={
              selectedPayroll.payroll.schedulingStatus && (
                <Pill tone="neutral">
                  {selectedPayroll.payroll.schedulingStatus}
                </Pill>
              )
            }
            wrapDescription
          />
          <SidePanelBody>
            <DetailList layout="summary">
              <DetailItem label="Outstanding" emphasis>
                {formatPayrollMoney(selectedPayroll.cells[5])}
              </DetailItem>
              <DetailItem label="Expected payment date">
                {selectedPayroll.payroll.expectedPaymentDate || "Unscheduled"}
              </DetailItem>
              <DetailItem label="Approved net pay">
                {formatPayrollMoney(selectedPayroll.cells[3])}
              </DetailItem>
              <DetailItem label="Confirmed through as-of">
                {formatPayrollMoney(selectedPayroll.cells[4])}
              </DetailItem>
            </DetailList>
            <SidePanelSection title="Reconciliation details">
              <DetailList layout="stacked">
                {[
                  [
                    "Cutoff",
                    selectedPayroll.payroll.cutoffFrom +
                      " to " +
                      selectedPayroll.cells[1],
                  ],
                  [
                    "Approved revision",
                    String(selectedPayroll.payroll.revision) +
                      " · " +
                      selectedPayroll.payroll.revisionId,
                  ],
                  [
                    "Payout batch",
                    selectedPayroll.payroll.batchId ?? "No batch",
                  ],
                  [
                    "Verified settlement references",
                    selectedPayroll.payroll.paymentReferences.join(", ") ||
                      "No confirmed live payouts",
                  ],
                  [
                    "Obligations with current discrepancies",
                    String(selectedPayroll.payroll.discrepancies),
                  ],
                  [
                    "Simulated successful amount",
                    formatPayrollMoney(selectedPayroll.payroll.simulatedAmount),
                  ],
                  [
                    "Simulated activity",
                    Object.entries(selectedPayroll.payroll.simulated)
                      .map(([label, value]) => value + " " + label)
                      .join(" · "),
                  ],
                ].map(([label, value]) => (
                  <DetailItem key={label} label={label}>
                    {value}
                  </DetailItem>
                ))}
              </DetailList>
            </SidePanelSection>
          </SidePanelBody>
          <SidePanelFooter className="flex-wrap justify-between">
            <SidePanelButton
              variant="secondary"
              onClick={() => setSelectedId(null)}
            >
              Close
            </SidePanelButton>
            {canAccessRoute(account, "/module/payroll/reconciliation") && (
              <Button asChild variant="outline" size="sm">
                <Link
                  href={`/module/payroll/reconciliation?run=${encodeURIComponent(selectedPayroll.id)}`}
                >
                  Open in Payroll
                </Link>
              </Button>
            )}
          </SidePanelFooter>
        </SidePanel>
      )}
      <div className="flex flex-wrap items-center gap-3">
        {allDueDates ? (
          <span className="text-sm text-muted-foreground">All Due Dates</span>
        ) : (
          <FilterSelect
            fitOptions
            label="Reporting period"
            value={period}
            onChange={(value) => {
              if ((isPlanning || isProjectFinancial) && value === "custom") {
                setCustomFrom(range.from || periodRange("month").from)
                setCustomTo(range.to || today)
              }
              setPeriod(value)
              setPage(1)
            }}
            options={
              isProjectFinancial
                ? projectPeriods
                : isPlanning
                  ? planningPeriods
                  : [
                      ...(isReceivables
                        ? [{ value: "all", label: "All Due Dates" }]
                        : []),
                      { value: "month", label: "This Month" },
                      { value: "last-month", label: "Last Month" },
                      ...(isPayroll
                        ? [{ value: "calendar-month", label: "Choose Month" }]
                        : []),
                      { value: "3-months", label: "Last 3 Months" },
                      { value: "6-months", label: "Last 6 Months" },
                      { value: "year", label: "This Year" },
                      { value: "custom", label: "Custom Range" },
                    ]
            }
          />
        )}
        {period === "custom" && (
          <>
            <div>
              <label
                className="block text-xs text-[color:var(--portal-muted-foreground,#65718a)]"
                htmlFor="report-from"
              >
                From
              </label>
              <DateInput
                id="report-from"
                value={customFrom}
                onChange={(event) => {
                  setCustomFrom(event.target.value)
                  setPage(1)
                }}
              />
            </div>
            <div>
              <label
                className="block text-xs text-[color:var(--portal-muted-foreground,#65718a)]"
                htmlFor="report-to"
              >
                To
              </label>
              <DateInput
                id="report-to"
                value={customTo}
                onChange={(event) => {
                  setCustomTo(event.target.value)
                  setPage(1)
                }}
              />
            </div>
          </>
        )}
        {period === "calendar-month" && (
          <div>
            <label
              htmlFor="payroll-report-month"
              className="block text-xs text-muted-foreground"
            >
              Month
            </label>
            <Input
              id="payroll-report-month"
              type="month"
              value={month}
              onChange={(event) => {
                setMonth(event.target.value)
                setPage(1)
              }}
            />
          </div>
        )}
        <InfoTip
          label="Reporting basis"
          controls={
            isPayroll ? (
              <div className="grid gap-2">
                <label htmlFor="payroll-report-as-of">Outstanding as of</label>
                <DateInput
                  id="payroll-report-as-of"
                  max={today}
                  value={asOf || today}
                  onChange={(event) => {
                    setAsOf(event.target.value)
                    setPage(1)
                  }}
                />
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!asOf || asOf === today}
                  onClick={() => {
                    setAsOf("")
                    setPage(1)
                  }}
                >
                  Reset to today
                </Button>
              </div>
            ) : undefined
          }
        >
          {reportingBasis[title]}
        </InfoTip>
      </div>
      {invalidPlanningRange ? (
        <Alert>Choose a start and end date in chronological order.</Alert>
      ) : result.loading && !data ? (
        <div role="status" aria-label="Loading report" className="grid gap-4">
          {showSummary && (
            <>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {[0, 1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-28" />
                ))}
              </div>
              <Skeleton className="h-60" />
            </>
          )}
          <Skeleton className="h-48" />
        </div>
      ) : !data ? (
        <div>
          <Alert>
            {isPayroll && (
              <p className="font-semibold">
                Payroll reconciliation data unavailable
              </p>
            )}
            {result.error || "Couldn't load the report."}
          </Alert>
          <Button variant="outline" size="sm" onClick={result.retry}>
            Try again
          </Button>
        </div>
      ) : (
        <>
          {isPlanning && data.reporting && (
            <p className="m-0 text-sm text-muted-foreground">
              {data.reporting.effectiveFrom &&
              data.reporting.effectiveTo &&
              data.reporting.effectiveFrom <= data.reporting.effectiveTo
                ? `Planning window ${data.reporting.effectiveFrom} to ${data.reporting.effectiveTo}.`
                : "This range contains no future planning dates."}{" "}
              As of {data.reporting.asOf} (Manila). Dates are inclusive. Table
              filters apply to records and CSV.
            </p>
          )}
          {showSummary && (
            <>
              <KpiCards
                valueWeight="medium"
                label={`${title} summary`}
                metrics={data.metrics.map((metric, index) => ({
                  label: metric.label,
                  value: 0,
                  formattedValue: metric.money
                    ? (isPayroll ? formatPayrollMoney : formatMoney)(
                        metric.value,
                      )
                    : metric.value,
                  description:
                    isPayroll &&
                    metric.label === "Outstanding Payroll" &&
                    asOf &&
                    asOf < today
                      ? metric.description + " · Historical date"
                      : metric.description,
                  icon: icons[index % icons.length],
                  iconClassName:
                    "text-[color:var(--portal-selected-text,#274b9d)]",
                }))}
                pending={false}
                unavailable={false}
                showCharts={false}
                variant="compact"
                className={
                  isPlanning
                    ? "grid-cols-1 sm:grid-cols-3"
                    : "grid-cols-2 lg:grid-cols-4 max-[380px]:grid-cols-1"
                }
              />
              <div className="grid min-w-0 gap-4 lg:grid-cols-3">
                <OverviewPanel
                  title={data.chartTitle}
                  variant="compact"
                  description={
                    isProjectFinancial
                      ? "Projects on this table page. Missing expense records do not establish zero project costs."
                      : isPlanning
                        ? data.reporting?.aggregation === "monthly"
                          ? "Expected inflows and outflows by month."
                          : "Expected inflows and outflows by day."
                        : data.aging.length
                          ? "Days past due; current balances included in 0–30 days"
                          : "Monthly totals for the selected period"
                  }
                  className="lg:col-span-2"
                >
                  {data.aging.length &&
                  data.aging.some((row) => Number(row.value)) ? (
                    <div className="grid gap-4">
                      {data.aging.map((row) => (
                        <div key={row.label}>
                          <div className="mb-1 flex justify-between gap-3 text-xs">
                            <span>{row.label}</span>
                            <strong>{formatMoney(row.value)}</strong>
                          </div>
                          <InlineBar
                            label={`${row.label}: ${formatMoney(row.value)}`}
                            value={Number(row.value)}
                            max={maxBreakdown}
                          />
                        </div>
                      ))}
                    </div>
                  ) : data.aging.length ? (
                    <EmptyState
                      title="No receivables in this period"
                      description="Try selecting a broader reporting range."
                    />
                  ) : chartHasData ? (
                    <MonthlyComparison
                      series={data.series}
                      formatValue={
                        isPlanning
                          ? (value) => formatPayrollMoney(value.toFixed(2))
                          : undefined
                      }
                      rows={data.chart.map((row) => ({
                        label: row.label,
                        first: Number(row.first),
                        second: Number(row.second ?? 0),
                      }))}
                    />
                  ) : (
                    <EmptyState
                      title={
                        isPlanning
                          ? "No scheduled movement in this window"
                          : "No activity in this period"
                      }
                      description="Try selecting a broader reporting range."
                    />
                  )}
                </OverviewPanel>
                <OverviewPanel
                  title={data.breakdownTitle}
                  variant="compact"
                  description={
                    isProjectFinancial
                      ? "Period-wide amounts. Attribution does not measure cost completeness."
                      : isPlanning
                        ? "Overdue and unscheduled obligations are shown outside the dated projection."
                        : isPayroll &&
                            data.hasSimulatorActivity &&
                            !data.hasConfirmedPayouts
                          ? "Simulator activity only. No verified payouts were recorded in this period."
                          : undefined
                  }
                >
                  {isProjectFinancial && data.coverage && (
                    <div className="mb-4 grid gap-2 text-xs text-muted-foreground">
                      <p className="m-0">
                        Eligible issued revenue{" "}
                        {formatPayrollMoney(data.coverage.totalRevenue)} ·{" "}
                        {data.metrics[2]?.value} attributed
                      </p>
                      <p className="m-0">
                        Eligible recorded expenses{" "}
                        {formatPayrollMoney(data.coverage.totalExpenses)} ·{" "}
                        {data.metrics[3]?.value} tagged
                      </p>
                      {data.coverage.invalidInvoiceCount > 0 && (
                        <p className="m-0">
                          {data.coverage.invalidInvoiceCount} conflicting
                          invoices (
                          {formatPayrollMoney(data.coverage.invalidRevenue)})
                          included under unattributed revenue.
                        </p>
                      )}
                    </div>
                  )}
                  {isProjectFinancial ||
                  isPlanning ||
                  data.breakdown.some((row) => Number(row.value)) ? (
                    <div className="grid gap-4">
                      {data.breakdown.slice(0, 8).map((row) => (
                        <div key={row.label}>
                          <div className="mb-1 flex justify-between gap-3 text-xs">
                            <span className="min-w-0 break-words">
                              {row.label}
                            </span>
                            <strong className="shrink-0 tabular-nums">
                              {isPayroll ? row.value : formatMoney(row.value)}
                            </strong>
                          </div>
                          <InlineBar
                            label={`${row.label}: ${isPayroll ? row.value : formatMoney(row.value)}`}
                            value={Number(row.value)}
                            max={Math.max(
                              ...data.breakdown.map((entry) =>
                                Number(entry.value),
                              ),
                            )}
                          />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <EmptyState
                      title={
                        isPayroll
                          ? data.approvedRunCount === 0
                            ? "No approved payroll records"
                            : "No reconciliation discrepancies detected"
                          : "No breakdown available"
                      }
                      description={
                        isPayroll
                          ? undefined
                          : "Records in this period will appear here."
                      }
                    />
                  )}
                </OverviewPanel>
              </div>
            </>
          )}
          <section
            aria-label={
              isPlanning
                ? "Upcoming Financial Activity"
                : showFullRecords
                  ? "Detailed report"
                  : "Records preview"
            }
            className={isRevenue ? "@container min-w-0" : "min-w-0"}
          >
            {isProjectFinancial && (
              <p className="mt-0 mb-3 text-xs text-muted-foreground">
                Search and client filters apply to the comparison, records and
                CSV. KPI and attribution totals cover the selected period.
              </p>
            )}
            {isPlanning && (
              <h2 className="mb-3 text-sm font-semibold">
                Upcoming Financial Activity
              </h2>
            )}
            {!showFullRecords && (
              <h2 className="mb-3 text-sm font-semibold">Records preview</h2>
            )}
            {showFullRecords && (
              <div className={`${filterBarClass} pb-4`}>
                <SearchField
                  label="Search report records"
                  placeholder="Search records"
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value)
                    setPage(1)
                  }}
                />
                {detailFilters[title].map(({ key, label, choices }) => (
                  <FilterSelect
                    fitOptions
                    key={key}
                    label={label}
                    value={filters[key] ?? ""}
                    onChange={(value) => {
                      setFilters((current) => ({ ...current, [key]: value }))
                      setPage(1)
                    }}
                    options={[
                      {
                        value: "",
                        label:
                          "All " +
                          (key === "status"
                            ? "statuses"
                            : label.toLowerCase() + "s"),
                      },
                      ...(choices ?? data.facets?.[key] ?? []),
                    ]}
                  />
                ))}
                {toolbarSortOptions && (
                  <FilterSelect
                    fitOptions
                    className={isRevenue ? "@min-[1000px]:hidden" : undefined}
                    label={
                      isProjectFinancial
                        ? "Sort project records"
                        : isPlanning
                          ? "Sort financial activity"
                          : isPayroll
                            ? "Sort payroll records"
                            : isRevenue
                              ? "Sort revenue records"
                              : "Sort expenses"
                    }
                    value={`${sort.sortKey}:${sort.direction}`}
                    onChange={(value) => {
                      const option = toolbarSortOptions.find(
                        ({ key, direction }) => `${key}:${direction}` === value,
                      )
                      if (option) {
                        sort.setSort({
                          key: option.key,
                          direction: option.direction,
                        })
                        setPage(1)
                      }
                    }}
                    options={toolbarSortOptions.map(
                      ({ key, direction, label }) => ({
                        value: `${key}:${direction}`,
                        label,
                      }),
                    )}
                  />
                )}
                {detailFiltered && (
                  <ClearFiltersButton
                    onClear={() => {
                      setSearch("")
                      setFilters({})
                      setPage(1)
                    }}
                  />
                )}
                <Button
                  variant="brand"
                  size="sm"
                  disabled={exporting || loading || !!result.error}
                  className="ml-auto max-[560px]:justify-self-end"
                  onClick={exportCsv}
                >
                  {exporting ? "Exporting…" : "Download CSV"}
                </Button>
              </div>
            )}
            {exportError && <Alert>{exportError}</Alert>}
            {result.error ? (
              <div>
                <Alert>{result.error}</Alert>
                <Button variant="outline" size="sm" onClick={result.retry}>
                  Try again
                </Button>
              </div>
            ) : loading || data.rows.length ? (
              <>
                {responsive ? (
                  <ResponsiveDataTable
                    label={title + " report"}
                    aria-busy={loading}
                    className="text-xs"
                    style={
                      {
                        "--report-columns": columns.length,
                      } as CSSProperties
                    }
                  >
                    <ResponsiveDataTableHeader
                      compactSortClassName={
                        stackRows && isRevenue && showFullRecords
                          ? "@min-[1000px]:hidden"
                          : undefined
                      }
                      rowClassName={headerGrid + " max-[560px]:px-2"}
                    >
                      {columnHeaders}
                    </ResponsiveDataTableHeader>
                    <ResponsiveDataTableBody>
                      {loading ? (
                        <DataTableSkeletonRows
                          label="report records"
                          rowClassName={
                            detailGrid + " min-h-14 px-4 py-3 max-[560px]:px-2"
                          }
                          cellClassNames={columns.map(() => "")}
                        />
                      ) : (
                        reportRows
                      )}
                    </ResponsiveDataTableBody>
                  </ResponsiveDataTable>
                ) : (
                  <Table
                    density="directory"
                    aria-label={title + " report"}
                    aria-busy={loading}
                  >
                    <TableHeader tinted>
                      <TableRow>{columnHeaders}</TableRow>
                    </TableHeader>
                    {loading ? (
                      <TableSkeletonBody
                        label="report records"
                        columns={Math.max(1, columns.length)}
                      />
                    ) : (
                      <TableBody>{reportRows}</TableBody>
                    )}
                  </Table>
                )}
                {showFullRecords && (
                  <TablePaginationFooter
                    {...pageRange(data.page, data.pageSize, data.total)}
                    total={data.total}
                    page={data.page}
                    totalPages={Math.ceil(data.total / data.pageSize)}
                    label="Report pages"
                    onPageChange={setPage}
                    disabled={loading}
                  />
                )}
              </>
            ) : (
              <DataTableEmptyState
                title="No report records"
                description={
                  detailFiltered
                    ? "Try changing the search or filters."
                    : "Try selecting a broader reporting range."
                }
              />
            )}
          </section>
        </>
      )}
    </section>
  )
}
