"use client"

import { useState, type CSSProperties } from "react"
import { useSearchParams } from "next/navigation"
import { Banknote, CircleDollarSign, Clock3, Eye, Receipt } from "lucide-react"
import {
  apiRequest,
  downloadAuthenticatedFile,
} from "@/features/auth/api/auth-api"
import { errorMessage } from "@/lib/error-message"
import { useAsyncResource } from "@/lib/use-async-resource"
import { DateInput } from "@/components/ui/date-input"
import {
  ClearFiltersButton,
  FilterSelect,
  filterBarClass,
} from "@/components/ui/filter-select"
import { HoverTooltip } from "@/components/ui/hover-tooltip"
import { InfoTip } from "@/components/ui/info-tip"
import { TableSortButton } from "@/components/ui/table-sort-button"
import {
  DataTableSkeletonRows,
  TableSkeletonBody,
} from "@/components/ui/data-table-skeleton"
import { SearchField } from "@/components/ui/search-field"
import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { EmptyState } from "@/components/ui/empty-state"
import { KpiCards } from "@/components/ui/kpi-cards"
import { OverviewPanel, InlineBar } from "@/components/ui/overview-panel"
import { MonthlyComparison } from "@/components/ui/overview-charts"
import { Skeleton } from "@/components/ui/skeleton"
import { expenseCategoryTone, invoiceStatus } from "../model/format"
import {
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

type Dashboard = {
  revision?: string
  total: number
  dueDateOutstanding?: string | null
  page: number
  pageSize: number
  facets: Record<string, { value: string; label: string }[]>
  metrics: {
    label: string
    value: string
    description: string
    money: boolean
  }[]
  chartTitle: string
  breakdownTitle: string
  series: [string, string]
  aging: { label: string; value: string }[]
  columns: string[]
  rows: { id: string; cells: string[]; status?: string }[]
  breakdown: { label: string; value: string; clientId?: string }[]
  chart: { label: string; first: string; second: string }[]
}
const reportingBasis: Record<string, string> = {
  Revenue:
    "Invoices are grouped by issue date. Collections are grouped by payment date. Outstanding balances reflect current invoice balances.",
  Collections:
    "Invoice payments are grouped by payment date. Commencement payments are grouped by verification date in Manila time.",
  Receivables:
    "Totals and aging include all open balances. Invoice due dates filter the detailed report and CSV.",
  "Expense Summary": "Expenses are grouped by expense date.",
}
const kinds: Record<string, string> = {
  Revenue: "revenue",
  Collections: "collections",
  Receivables: "receivables",
  "Expense Summary": "expense-summary",
}
const formatMoney = (value: string) =>
  `₱${Number(value).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const stamp = (date: Date) => date.toISOString().slice(0, 10)
function periodRange(period: string) {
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
const options = (values: string[]) =>
  values.map((value) => ({ value, label: value.replaceAll("_", " ") }))
const detailFilters: Record<
  string,
  { key: string; label: string; choices?: ReturnType<typeof options> }[]
> = {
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
      choices: options(["Invoice payment", "Commencement"]),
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
  "Expense Summary": [
    { key: "category", label: "Category" },
    { key: "projectId", label: "Project" },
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

const amountColumns = new Set([
  "Billed",
  "Collected",
  "Outstanding",
  "Amount",
  "Invoice Total",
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
])

function reportCell(column: string, value: string) {
  if (column === "Allocation")
    return (
      <Pill tone={value === "Allocated" ? "success" : "warning"}>{value}</Pill>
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
        ) : (
          <>
            <Alert>
              {resource.error || "This record is no longer available."}
            </Alert>
            {resource.error && (
              <Button variant="outline" size="sm" onClick={resource.retry}>
                Retry
              </Button>
            )}
          </>
        )}
      </SidePanelBody>
    </SidePanel>
  )
}

export function BillingReport({ title }: { title: string }) {
  const isRevenue = title === "Revenue"
  const isReceivables = title === "Receivables"
  const navigation = useSearchParams()
  const [localPeriod, setPeriod] = useState(isReceivables ? "all" : "6-months")
  const [localFrom, setCustomFrom] = useState("")
  const [localTo, setCustomTo] = useState("")
  const [localSearch, setSearch] = useState("")
  const [localFilters, setFilters] = useState<Record<string, string>>({})
  const [localPage, setPage] = useState(1)
  const period = isRevenue
    ? navigation.get("period") || "6-months"
    : localPeriod
  const customFrom = isRevenue ? (navigation.get("from") ?? "") : localFrom
  const customTo = isRevenue ? (navigation.get("to") ?? "") : localTo
  const search = isRevenue ? (navigation.get("search") ?? "") : localSearch
  const filters = isRevenue
    ? {
        clientId: navigation.get("clientId") ?? "",
        status: navigation.get("status") ?? "",
      }
    : localFilters
  const requestedPage = Number(navigation.get("page") ?? 1)
  const page = isRevenue
    ? Number.isSafeInteger(requestedPage) && requestedPage >= 1
      ? requestedPage
      : 1
    : localPage
  const revision = isRevenue ? (navigation.get("revision") ?? "") : ""
  const requestedSort = navigation.get("sortBy") as RevenueSortKey | null
  const sortKey =
    requestedSort && Object.values(revenueSortKeys).includes(requestedSort)
      ? requestedSort
      : "issueDate"
  const direction = navigation.get("sortOrder") === "asc" ? "asc" : "desc"
  function navigateRevenue(
    changes: Record<string, string>,
    replace = false,
    keepRevision = false,
  ) {
    const url = new URL(window.location.href)
    if (!keepRevision) {
      url.searchParams.delete("page")
      url.searchParams.delete("revision")
    }
    for (const [key, value] of Object.entries(changes)) {
      if (value) url.searchParams.set(key, value)
      else url.searchParams.delete(key)
    }
    if (replace) window.history.replaceState(null, "", url)
    else window.history.pushState(null, "", url)
  }
  const detailFiltered = Boolean(
    search.trim() || Object.values(filters).some(Boolean),
  )
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState("")
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const isCollection = title === "Collections"
  const hasRowActions =
    isCollection || title === "Revenue" || title === "Receivables"
  const rowActionLabel = isCollection ? "View payment" : "View invoice"
  const range =
    period === "all"
      ? { from: "", to: "" }
      : period === "custom"
        ? { from: customFrom, to: customTo }
        : periodRange(period)
  const endpoint = "/api/billing/reports/" + kinds[title]
  const query = new URLSearchParams({
    ...filters,
    search,
    ...(isRevenue ? { sortBy: sortKey, sortOrder: direction } : {}),
  })
  if (range.from) query.set("from", range.from)
  if (range.to) query.set("to", range.to)
  const result = useAsyncResource(
    (signal) =>
      apiRequest<Dashboard>(
        `${endpoint}/dashboard?${query}&page=${page}${revision ? "&revision=" + encodeURIComponent(revision) : ""}`,
        {
          signal,
        },
      ),
    [endpoint, query.toString(), page, revision],
    { fallbackError: "Couldn't load the report." },
  )
  const data = result.data
  function goToPage(next: number) {
    if (!isRevenue) {
      setPage(next)
      return
    }
    if (!data?.revision) return
    if (!revision) navigateRevenue({ revision: data.revision }, true, true)
    navigateRevenue(
      { page: String(next), revision: data.revision },
      false,
      true,
    )
  }
  function refreshReport() {
    setExportError("")
    if (isRevenue && (revision || page !== 1)) navigateRevenue({}, true)
    else result.retry()
  }
  async function exportCsv() {
    setExportError("")
    setExporting(true)
    try {
      const exportQuery = new URLSearchParams(query)
      if (isRevenue && data?.revision)
        exportQuery.set("revision", data.revision)
      await downloadAuthenticatedFile(
        `${endpoint}/export?${exportQuery}`,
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
  const revenueGrid =
    "grid grid-cols-[repeat(var(--report-columns),minmax(0,1fr))] items-center gap-2 max-[560px]:gap-1"
  const ColumnHeader = isRevenue ? ResponsiveDataTableColumnHeader : TableHead
  const ReportRow = isRevenue ? ResponsiveDataTableRow : TableRow
  const ReportCell = isRevenue ? ResponsiveDataTableCell : TableCell
  const columns = [
    ...(data?.columns ?? []),
    ...(hasRowActions ? ["Actions"] : []),
  ]
  const columnHeaders = columns.map((column) => {
    const columnSortKey =
      isRevenue && Object.hasOwn(revenueSortKeys, column)
        ? revenueSortKeys[column as RevenueColumn]
        : undefined
    const columnDirection = columnSortKey === sortKey ? direction : null
    return (
      <ColumnHeader
        key={column}
        aria-sort={
          columnDirection === "asc"
            ? "ascending"
            : columnDirection === "desc"
              ? "descending"
              : undefined
        }
        className={
          amountColumns.has(column)
            ? "text-right"
            : column === "Actions" || centeredColumns.has(column)
              ? "text-center"
              : undefined
        }
      >
        {columnSortKey ? (
          <TableSortButton
            label={column}
            className="max-w-full text-inherit [overflow-wrap:anywhere]"
            ariaLabel={
              columnSortKey === "invoiceNumber"
                ? "Sort by Invoice Number"
                : undefined
            }
            direction={columnDirection}
            onClick={() => {
              navigateRevenue({
                sortBy: columnSortKey,
                sortOrder: columnDirection === "asc" ? "desc" : "asc",
              })
            }}
          />
        ) : (
          column
        )}
      </ColumnHeader>
    )
  })
  const reportRows = data?.rows.map((row) => (
    <ReportRow
      key={row.id}
      {...(isRevenue ? { variant: "directory" as const } : {})}
      className={isRevenue ? revenueGrid + " max-[560px]:px-2" : undefined}
    >
      {row.cells.map((cell, index) => (
        <ReportCell
          key={data.columns[index]}
          className={
            amountColumns.has(data.columns[index])
              ? "text-right tabular-nums"
              : centeredColumns.has(data.columns[index])
                ? "text-center"
                : undefined
          }
        >
          {reportCell(data.columns[index], cell)}
        </ReportCell>
      ))}
      {hasRowActions && (
        <ReportCell className="text-center">
          <Button
            type="button"
            variant="rowAction"
            size={null}
            aria-label={
              row.cells[0] && row.cells[0] !== "—"
                ? rowActionLabel + " " + row.cells[0]
                : rowActionLabel
            }
            onClick={() => setSelectedId(row.id)}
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
      {selectedId && (
        <ReportDetails
          key={selectedId}
          id={selectedId}
          isPayment={isCollection}
          onClose={() => setSelectedId(null)}
        />
      )}
      <div className="flex flex-wrap items-center gap-3">
        <FilterSelect
          adaptiveWidth
          label={isReceivables ? "Invoice due dates" : "Reporting period"}
          value={period}
          onChange={(value) => {
            if (isRevenue) navigateRevenue({ period: value })
            else {
              setPeriod(value)
              setPage(1)
            }
          }}
          options={[
            ...(isReceivables
              ? [{ value: "all", label: "All due dates" }]
              : []),
            { value: "month", label: "This Month" },
            { value: "last-month", label: "Last Month" },
            { value: "3-months", label: "Last 3 Months" },
            { value: "6-months", label: "Last 6 Months" },
            { value: "year", label: "This Year" },
            { value: "custom", label: "Custom Range" },
          ]}
        />
        {period === "custom" && (
          <>
            <div>
              <label
                className="block text-xs text-[#65718a]"
                htmlFor="report-from"
              >
                From
              </label>
              <DateInput
                id="report-from"
                value={customFrom}
                onChange={(event) => {
                  if (isRevenue)
                    navigateRevenue({ from: event.target.value }, true)
                  else {
                    setCustomFrom(event.target.value)
                    setPage(1)
                  }
                }}
              />
            </div>
            <div>
              <label
                className="block text-xs text-[#65718a]"
                htmlFor="report-to"
              >
                To
              </label>
              <DateInput
                id="report-to"
                value={customTo}
                onChange={(event) => {
                  if (isRevenue)
                    navigateRevenue({ to: event.target.value }, true)
                  else {
                    setCustomTo(event.target.value)
                    setPage(1)
                  }
                }}
              />
            </div>
          </>
        )}
        <InfoTip label="Reporting basis">{reportingBasis[title]}</InfoTip>
      </div>
      {result.loading && !data ? (
        <div role="status" aria-label="Loading report" className="grid gap-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-28" />
            ))}
          </div>
          <Skeleton className="h-60" />
          <Skeleton className="h-48" />
        </div>
      ) : !data ? (
        <div>
          <Alert>{result.error || "Couldn't load the report."}</Alert>
          <Button variant="outline" size="sm" onClick={refreshReport}>
            {isRevenue ? "Refresh report" : "Try again"}
          </Button>
        </div>
      ) : (
        <>
          <KpiCards
            valueWeight="medium"
            label={`${title} summary`}
            metrics={data.metrics.map((metric, index) => ({
              label: metric.label,
              value: 0,
              formattedValue: metric.money
                ? formatMoney(metric.value)
                : metric.value,
              description: metric.description,
              icon: icons[index % icons.length],
              iconClassName: "text-[#274b9d]",
            }))}
            pending={false}
            unavailable={false}
            showCharts={false}
            variant="compact"
            className="grid-cols-2 lg:grid-cols-4 max-[380px]:grid-cols-1"
          />
          <div className="grid min-w-0 gap-4 lg:grid-cols-3">
            <OverviewPanel
              title={data.chartTitle}
              variant="compact"
              description={
                data.aging.length
                  ? "Days past due across all open invoices"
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
                <EmptyState title="No outstanding receivables" />
              ) : chartHasData ? (
                <MonthlyComparison
                  series={data.series}
                  rows={data.chart.map((row) => ({
                    label: row.label,
                    first: Number(row.first),
                    second: Number(row.second),
                  }))}
                />
              ) : (
                <EmptyState
                  title="No activity in this period"
                  description="Try selecting a broader reporting range."
                />
              )}
            </OverviewPanel>
            <OverviewPanel title={data.breakdownTitle} variant="compact">
              {data.breakdown.some((row) => Number(row.value)) ? (
                <div className="grid gap-4">
                  {data.breakdown.slice(0, 8).map((row) => (
                    <div key={row.clientId ?? row.label}>
                      <div className="mb-1 flex justify-between gap-3 text-xs">
                        <span className="min-w-0 break-words">{row.label}</span>
                        <strong className="shrink-0 tabular-nums">
                          {formatMoney(row.value)}
                        </strong>
                      </div>
                      <InlineBar
                        label={`${row.label}: ${formatMoney(row.value)}`}
                        value={Number(row.value)}
                        max={Math.max(
                          ...data.breakdown.map((entry) => Number(entry.value)),
                        )}
                      />
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState
                  title="No breakdown available"
                  description={
                    isReceivables
                      ? "Open invoices will appear here."
                      : "Records in this period will appear here."
                  }
                />
              )}
            </OverviewPanel>
          </div>
          <section aria-label="Detailed report" className="min-w-0">
            <div className={`${filterBarClass} pb-4`}>
              <SearchField
                label="Search report records"
                placeholder="Search records"
                value={search}
                onChange={(event) => {
                  if (isRevenue)
                    navigateRevenue({ search: event.target.value }, true)
                  else {
                    setSearch(event.target.value)
                    setPage(1)
                  }
                }}
              />
              {detailFilters[title].map(({ key, label, choices }) => (
                <FilterSelect
                  adaptiveWidth
                  key={key}
                  label={label}
                  value={filters[key] ?? ""}
                  onChange={(value) => {
                    if (isRevenue) navigateRevenue({ [key]: value })
                    else {
                      setFilters((current) => ({ ...current, [key]: value }))
                      setPage(1)
                    }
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
              {detailFiltered && (
                <ClearFiltersButton
                  onClear={() => {
                    if (isRevenue)
                      navigateRevenue({ search: "", clientId: "", status: "" })
                    else {
                      setSearch("")
                      setFilters({})
                      setPage(1)
                    }
                  }}
                />
              )}
              <Button
                variant="brand"
                size="sm"
                disabled={exporting || result.loading || !!result.error}
                className="ml-auto max-[560px]:justify-self-end"
                onClick={exportCsv}
              >
                {exporting ? "Exporting…" : "Download CSV"}
              </Button>
            </div>
            {!result.loading &&
              !result.error &&
              data.dueDateOutstanding != null && (
                <p className="mb-3 text-sm text-muted-foreground">
                  Outstanding in selected due-date range{" "}
                  <strong className="tabular-nums">
                    {formatMoney(data.dueDateOutstanding)}
                  </strong>
                </p>
              )}
            {exportError && (
              <div>
                <Alert>{exportError}</Alert>
                {isRevenue && (
                  <Button variant="outline" size="sm" onClick={refreshReport}>
                    Refresh report
                  </Button>
                )}
              </div>
            )}
            {result.error ? (
              <div>
                <Alert>{result.error}</Alert>
                <Button variant="outline" size="sm" onClick={refreshReport}>
                  {isRevenue ? "Refresh report" : "Try again"}
                </Button>
              </div>
            ) : result.loading || data.rows.length ? (
              <>
                {isRevenue ? (
                  <ResponsiveDataTable
                    label={title + " report"}
                    aria-busy={result.loading}
                    className="text-xs"
                    style={
                      {
                        "--report-columns": columns.length,
                      } as CSSProperties
                    }
                  >
                    <ResponsiveDataTableHeader
                      rowClassName={revenueGrid + " max-[560px]:px-2"}
                    >
                      {columnHeaders}
                    </ResponsiveDataTableHeader>
                    <ResponsiveDataTableBody>
                      {result.loading ? (
                        <DataTableSkeletonRows
                          label="report records"
                          rowClassName={
                            revenueGrid + " min-h-14 px-4 py-3 max-[560px]:px-2"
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
                    aria-busy={result.loading}
                  >
                    <TableHeader tinted>
                      <TableRow>{columnHeaders}</TableRow>
                    </TableHeader>
                    {result.loading ? (
                      <TableSkeletonBody
                        label="report records"
                        columns={Math.max(1, columns.length)}
                      />
                    ) : (
                      <TableBody>{reportRows}</TableBody>
                    )}
                  </Table>
                )}
                <TablePaginationFooter
                  {...pageRange(data.page, data.pageSize, data.total)}
                  total={data.total}
                  page={data.page}
                  totalPages={Math.ceil(data.total / data.pageSize)}
                  label="Report pages"
                  onPageChange={goToPage}
                  disabled={result.loading}
                />
              </>
            ) : (
              <EmptyState
                title="No report records"
                description={
                  detailFiltered
                    ? "Try changing the search or filters."
                    : isReceivables
                      ? range.from || range.to
                        ? "Try selecting a broader due-date range."
                        : "Open invoices will appear here."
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
