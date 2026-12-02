"use client"

import { useState } from "react"
import { Banknote, CircleDollarSign, Clock3, Receipt } from "lucide-react"
import {
  apiRequest,
  downloadAuthenticatedFile,
} from "@/features/auth/api/auth-api"
import { errorMessage } from "@/lib/error-message"
import { useAsyncResource } from "@/lib/use-async-resource"
import { DateInput } from "@/components/ui/date-input"
import { FilterSelect } from "@/components/ui/filter-select"
import { SearchField } from "@/components/ui/search-field"
import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { EmptyState } from "@/components/ui/empty-state"
import { KpiCards } from "@/components/ui/kpi-cards"
import { OverviewPanel, InlineBar } from "@/components/ui/overview-panel"
import { MonthlyComparison } from "@/components/ui/overview-charts"
import { Skeleton } from "@/components/ui/skeleton"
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
const amountColumns = new Set([
  "Billed",
  "Collected",
  "Outstanding",
  "Amount",
  "Invoice Total",
])
export function BillingReport({ title }: { title: string }) {
  const [period, setPeriod] = useState("6-months")
  const [customFrom, setCustomFrom] = useState("")
  const [customTo, setCustomTo] = useState("")
  const [search, setSearch] = useState("")
  const [filters, setFilters] = useState<Record<string, string>>({})
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState("")
  const [page, setPage] = useState(1)
  const range =
    period === "custom"
      ? { from: customFrom, to: customTo }
      : periodRange(period)
  const endpoint = "/api/billing/reports/" + kinds[title]
  const query = new URLSearchParams({ ...range, ...filters, search })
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
  return (
    <section className="mt-5 grid gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <FilterSelect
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
                className="block text-xs text-[#65718a]"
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
                className="block text-xs text-[#65718a]"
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
        <p className="m-0 text-xs text-[#65718a]">
          {title === "Receivables"
            ? "Filter by invoice due date; balances are current."
            : title === "Revenue"
              ? "Invoices by issue date; collections by payment date. Invoice balances are current."
              : "Filter by transaction date."}
        </p>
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
                <EmptyState
                  title="No breakdown available"
                  description="Records in this period will appear here."
                />
              )}
            </OverviewPanel>
          </div>
          <OverviewPanel
            title="Detailed Report"
            description="Search and filters apply to the detailed records and CSV. The summary and charts reflect the full reporting period."
            variant="compact"
          >
            <div className="mb-3 flex flex-wrap items-center gap-3">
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
              <Button
                variant="outline"
                size="sm"
                disabled={exporting || result.loading || !!result.error}
                onClick={exportCsv}
              >
                {exporting ? "Exporting…" : "Download CSV"}
              </Button>
            </div>
            {exportError && <Alert>{exportError}</Alert>}
            {result.loading ? (
              <div role="status">Loading report records…</div>
            ) : result.error ? (
              <div>
                <Alert>{result.error}</Alert>
                <Button variant="outline" size="sm" onClick={result.retry}>
                  Try again
                </Button>
              </div>
            ) : data.rows.length ? (
              <>
                <Table density="compact" aria-label={`${title} report`}>
                  <TableHeader>
                    <TableRow>
                      {data.columns.map((column) => (
                        <TableHead key={column}>{column}</TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.rows.map((row) => (
                      <TableRow key={row.id}>
                        {row.cells.map((cell, index) => (
                          <TableCell key={data.columns[index]}>
                            {data.columns[index] === "Status" ||
                            data.columns[index] === "Allocation" ? (
                              <Pill
                                tone={cell === "OVERDUE" ? "warning" : "brand"}
                              >
                                {cell.replaceAll("_", " ")}
                              </Pill>
                            ) : amountColumns.has(data.columns[index]) ? (
                              formatMoney(cell)
                            ) : (
                              cell
                            )}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                <TablePaginationFooter
                  {...pageRange(data.page, data.pageSize, data.total)}
                  total={data.total}
                  page={data.page}
                  totalPages={Math.ceil(data.total / data.pageSize)}
                  label="Report pages"
                  onPageChange={setPage}
                />
              </>
            ) : (
              <EmptyState
                title="No report records"
                description={
                  search || Object.values(filters).some(Boolean)
                    ? "Try changing the search or filters."
                    : "Try selecting a broader reporting range."
                }
              />
            )}
          </OverviewPanel>
        </>
      )}
    </section>
  )
}
