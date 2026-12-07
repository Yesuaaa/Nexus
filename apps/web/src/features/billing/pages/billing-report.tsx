"use client"

import { useState, type CSSProperties } from "react"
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
import { expenseCategoryTone, invoiceStatus } from "../model/format"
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
  total: number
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
  breakdown: { label: string; value: string }[]
  chart: { label: string; first: string; second: string }[]
}
const reportingBasis: Record<string, string> = {
  Revenue:
    "Invoices are grouped by issue date. Collections are grouped by payment date. Outstanding balances reflect current invoice balances.",
  Collections:
    "Invoice payments are grouped by payment date. Commencement payments are grouped by verification date in Manila time.",
  Receivables:
    "The reporting period filters by invoice due date. Outstanding balances and aging reflect the current invoice balances.",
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
  const [period, setPeriod] = useState("6-months")
  const [customFrom, setCustomFrom] = useState("")
  const [customTo, setCustomTo] = useState("")
  const [search, setSearch] = useState("")
  const [filters, setFilters] = useState<Record<string, string>>({})
  const detailFiltered = Boolean(
    search.trim() || Object.values(filters).some(Boolean),
  )
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState("")
  const [page, setPage] = useState(1)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const isCollection = title === "Collections"
  const hasRowActions =
    isCollection || title === "Revenue" || title === "Receivables"
  const rowActionLabel = isCollection ? "View payment" : "View invoice"
  const range =
    period === "custom"
      ? { from: customFrom, to: customTo }
      : periodRange(period)
  const sort = useTableSort<RevenueSortKey>("issueDate", "desc")
  const endpoint = "/api/billing/reports/" + kinds[title]
  const query = new URLSearchParams({
    ...range,
    ...filters,
    search,
    ...(title === "Revenue"
      ? { sortBy: sort.sortKey, sortOrder: sort.direction }
      : {}),
  })
  const result = useAsyncResource(
    (signal) =>
      apiRequest<Dashboard>(`${endpoint}/dashboard?${query}&page=${page}`, {
        signal,
      }),
    [endpoint, query.toString(), page],
    { fallbackError: "Couldn't load the report." },
  )
  const data = result.data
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
  const isRevenue = title === "Revenue"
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
    const sortKey =
      isRevenue && Object.hasOwn(revenueSortKeys, column)
        ? revenueSortKeys[column as RevenueColumn]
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
          amountColumns.has(column)
            ? "text-right"
            : column === "Actions" || centeredColumns.has(column)
              ? "text-center"
              : undefined
        }
      >
        {sortKey ? (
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
          label="Reporting period"
          value={period}
          onChange={(value) => {
            setPeriod(value)
            setPage(1)
          }}
          options={[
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
          <Button variant="outline" size="sm" onClick={result.retry}>
            Try again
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
              iconClassName: "text-[color:var(--portal-selected-text,#274b9d)]",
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
                <DataTableEmptyState
                  title="No receivables in this period"
                  description="Try selecting a broader reporting range."
                />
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
                <DataTableEmptyState
                  title="No activity in this period"
                  description="Try selecting a broader reporting range."
                />
              )}
            </OverviewPanel>
            <OverviewPanel title={data.breakdownTitle} variant="compact">
              {data.breakdown.some((row) => Number(row.value)) ? (
                <div className="grid gap-4">
                  {data.breakdown.slice(0, 8).map((row) => (
                    <div key={row.label}>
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
                <DataTableEmptyState
                  title="No breakdown available"
                  description="Records in this period will appear here."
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
                  setSearch(event.target.value)
                  setPage(1)
                }}
              />
              {detailFilters[title].map(({ key, label, choices }) => (
                <FilterSelect
                  adaptiveWidth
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
                disabled={exporting || result.loading || !!result.error}
                className="ml-auto max-[560px]:justify-self-end"
                onClick={exportCsv}
              >
                {exporting ? "Exporting…" : "Download CSV"}
              </Button>
            </div>
            {exportError && <Alert>{exportError}</Alert>}
            {result.error ? (
              <div>
                <Alert>{result.error}</Alert>
                <Button variant="outline" size="sm" onClick={result.retry}>
                  Try again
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
                  onPageChange={setPage}
                  disabled={result.loading}
                />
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
