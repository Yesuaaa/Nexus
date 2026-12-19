"use client"

import { HoverTooltip } from "@/components/ui/hover-tooltip"
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu"

import { useRef, useState } from "react"
import Link from "next/link"
import { ChevronDown, Download, Eye, X } from "lucide-react"
import { PageHeader } from "@/components/layout/page-header"
import { contentClass } from "@/components/layout/styles"
import { Button } from "@/components/ui/button"
import { EmptyState } from "@/components/ui/empty-state"
import {
  ClearFiltersButton,
  FilterSelect,
  filterBarClass,
} from "@/components/ui/filter-select"
import { DateInput } from "@/components/ui/date-input"
import { DataTableSkeletonRows } from "@/components/ui/data-table-skeleton"
import { MonthlyComparison } from "@/components/ui/overview-charts"
import { Pill } from "@/components/ui/pill"
import {
  ResponsiveDataTable,
  ResponsiveDataTableBody,
  ResponsiveDataTableCell,
  ResponsiveDataTableColumnHeader,
  ResponsiveDataTableHeader,
  ResponsiveDataTableRow,
} from "@/components/ui/responsive-data-table"
import { SearchField } from "@/components/ui/search-field"
import {
  SidePanelError,
  DetailList,
  DetailItem,
  SidePanel,
  SidePanelHeader,
  SidePanelBody,
  SidePanelFooter,
} from "@/components/ui/side-panel"
import {
  pageRange,
  TablePaginationFooter,
} from "@/components/ui/table-pagination-footer"
import { FiguresRow } from "@/components/ui/overview-panel"
import { useTableSearchQuery } from "@/components/ui/use-table-search-query"
import {
  apiRequest,
  downloadAuthenticatedFile,
} from "@/features/auth/api/auth-api"
import {
  canManagePayroll,
  canUseAdminPage,
} from "@/features/auth/model/permissions"
import { usePortalAccount } from "@/features/auth/providers/account-context"
import { canAccessRoute } from "@/features/workspaces/model/route-policy"
import { formatPayrollMoney } from "@/features/payroll/model/money"
import { formatPayrollDate } from "@/features/payroll/model/period-format"
import { formatDateTime, humanizeEnum } from "@/lib/format"
import { errorMessage } from "@/lib/error-message"
import { sileo } from "@/lib/toast"
import { useAsyncResource } from "@/lib/use-async-resource"

const categories = {
  summary: "Payroll Summary",
  compensation: "Compensation & Deductions",
  disbursements: "Disbursements",
  reconciliation: "Reconciliation",
}
type Category = keyof typeof categories
type Row = { id: string; targetId: string; cells: string[] }
type Report = {
  chartSeries?: string[]
  chart?: { period: string; amounts: string[] }[]
  trend?: {
    id: string
    period: string
    gross: string
    deductions: string
    net: string
  }[]
  columns: string[]
  rows: Row[]
  page: number
  pageSize: number
  total: number
  metrics: { label: string; value: string; money?: boolean }[]
  scope: { periods: number; from: string | null; to: string | null }
}

const reportHighlights = {
  compensation: [
    "Approved gross",
    "Deductions",
    "Approved net",
    "Deduction rate",
  ],
  disbursements: [
    "Simulated confirmed amount",
    "Pending amount",
    "Failed amount",
    "Blocked amount",
  ],
  reconciliation: [
    "Current discrepancies",
    "Open reviews",
    "Resolved",
    "Recurring discrepancies",
  ],
} as const

const reportIdentity = {
  compensation: { focus: "Approved net", tone: "success" },
  disbursements: { focus: "Simulated confirmed amount", tone: "success" },
  reconciliation: { focus: "Current discrepancies", tone: "warning" },
} as const

function CategoryFigures({
  category,
  data,
}: {
  category: keyof typeof reportHighlights
  data: Report
}) {
  const labels = reportHighlights[category]
  const identity = reportIdentity[category]
  const figure = (label: string) => {
    if (label === "Deduction rate") {
      const gross = Number(
        data.metrics.find((item) => item.label === "Approved gross")?.value,
      )
      const deductions = Number(
        data.metrics.find((item) => item.label === "Deductions")?.value,
      )
      return {
        label,
        value: gross > 0 ? `${((100 * deductions) / gross).toFixed(2)}%` : "—",
      }
    }
    const payoutIndex = reportHighlights.disbursements.findIndex(
      (name) => name === label,
    )
    if (payoutIndex >= 0 && data.chart) {
      const total = data.chart.reduce(
        (sum, period) =>
          sum + Math.round(Number(period.amounts[payoutIndex]) * 100),
        0,
      )
      return {
        label,
        value: formatPayrollMoney((total / 100).toFixed(2)),
        tone: (["success", "warning", "danger", undefined] as const)[
          payoutIndex
        ],
      }
    }
    const metric = data.metrics.find((item) => item.label === label)
    const tone =
      label === identity.focus
        ? identity.tone
        : Number(metric?.value) > 0
          ? label === "Failed"
            ? ("danger" as const)
            : [
                  "Blocked",
                  "Current discrepancies",
                  "Open reviews",
                  "Recurring discrepancies",
                ].includes(label)
              ? ("warning" as const)
              : undefined
          : undefined
    return {
      label,
      value: metric?.money
        ? formatPayrollMoney(metric.value)
        : (metric?.value ?? "—"),
      tone,
    }
  }
  const secondary = data.metrics.filter(
    ({ label }) => !labels.some((name) => name === label),
  )
  return (
    <>
      <p className="m-0 max-w-3xl text-sm leading-relaxed">
        {!data.total ? (
          "No records match this reporting scope."
        ) : category === "compensation" ? (
          <>
            <strong>{figure("Approved net").value}</strong> in approved net pay
            after <strong>{figure("Deductions").value}</strong> in deductions.
          </>
        ) : category === "disbursements" ? (
          <>
            <strong>{figure("Payout records").value}</strong> payout records,
            including <strong>{figure("Simulated confirmed").value}</strong>{" "}
            simulated confirmations.
          </>
        ) : (
          <>
            <strong>{figure("Current discrepancies").value}</strong> current
            discrepancies and <strong>{figure("Open reviews").value}</strong>{" "}
            open reviews.
          </>
        )}
      </p>
      <FiguresRow
        valueWeight="medium"
        label={`${categories[category]} figures`}
        loading={false}
        items={[
          figure(labels[0]),
          figure(labels[1]),
          figure(labels[2]),
          figure(labels[3]),
        ]}
      />
      {secondary.length > 0 && (
        <dl className="m-0 flex flex-wrap gap-x-5 gap-y-2 text-xs">
          {secondary.map(({ label }) => (
            <div key={label} className="flex gap-2">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="m-0 font-medium tabular-nums">
                {figure(label).value}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </>
  )
}

const reportCharts = {
  summary: {
    title: "Payroll expenditure trend",
    description: "Approved net pay by payroll period.",
    series: ["Net pay"],
    colors: ["bg-blue-500"],
  },
  compensation: {
    title: "Deductions by period",
    description: "Total deductions from approved payroll.",
    series: ["Deductions"],
    colors: ["bg-violet-500"],
  },
  disbursements: {
    title: "Amount by period",
    description: "Payout amounts by local simulator status.",
    series: ["Simulated confirmed", "Pending", "Failed", "Blocked"],
    colors: ["bg-teal-500", "bg-amber-400", "bg-rose-500", "bg-slate-500"],
  },
  reconciliation: {
    title: "Variance by period",
    description: "Unresolved payroll amounts from reconciliation.",
    series: ["Unresolved"],
    colors: ["bg-amber-500"],
  },
}

function ReportTrend({
  category,
  data,
  filtered,
}: {
  category: Category
  data: Report
  filtered: boolean
}) {
  const { title, description, series, colors } = reportCharts[category]
  const componentChart =
    category === "compensation" && Boolean(data.chartSeries?.length)
  const amounts = new Map(
    data.trend?.map((row) => [
      row.period,
      category === "summary" ? row.net : row.deductions,
    ]),
  )
  const periods =
    data.chart ?? [...amounts.keys()].map((period) => ({ period, amounts: [] }))
  const rows = periods.map(({ period, amounts: chartAmounts }) => ({
    label: period,
    first: Number(
      (componentChart
        ? chartAmounts[0]
        : (amounts.get(period) ?? chartAmounts[0])) ?? 0,
    ),
    second: Number(chartAmounts[1] ?? 0),
    third: Number(chartAmounts[2] ?? 0),
    fourth: Number(chartAmounts[3] ?? 0),
  }))
  return (
    <section className="min-w-0 border-y border-border py-4" aria-label={title}>
      <h2 className="m-0 text-sm font-semibold">{title}</h2>
      <p className="mb-3 mt-1 text-xs text-muted-foreground">
        {componentChart
          ? "Recorded deductions stacked by component."
          : description}
      </p>
      {category === "reconciliation" && filtered ? (
        <p className="text-xs text-muted-foreground">
          Reset the search and status filters to see full-period variance.
        </p>
      ) : rows.length ? (
        <MonthlyComparison
          rows={rows}
          series={componentChart ? data.chartSeries! : series}
          colors={
            componentChart
              ? ["bg-violet-500", "bg-teal-500", "bg-amber-400", "bg-rose-500"]
              : colors
          }
          stacked={category === "disbursements" || componentChart}
          variant="finance"
          formatValue={(value) => formatPayrollMoney(value.toFixed(2))}
          formatAxis={(value) =>
            new Intl.NumberFormat("en-PH", {
              style: "currency",
              currency: "PHP",
              notation: "compact",
              maximumFractionDigits: 1,
            }).format(value)
          }
        />
      ) : (
        <p className="text-xs text-muted-foreground">
          No payroll periods to chart.
        </p>
      )}
    </section>
  )
}

function PayrollSummaryFigures({ data }: { data: Report }) {
  const metrics = new Map(
    data.metrics.map(({ label, value }) => [label, value]),
  )
  const gross = metrics.get("Approved gross")
  const deductions = metrics.get("Deductions")
  const net = metrics.get("Approved net")
  const runCount = metrics.get("Approved runs") ?? "0"
  const employees = metrics.get("Employees represented")
  const latest = data.trend?.at(-1)
  const previous = data.trend?.at(-2)
  const change =
    latest && previous && Number(previous.gross) > 0
      ? (100 * (Number(latest.gross) - Number(previous.gross))) /
        Number(previous.gross)
      : null
  return (
    <>
      <p className="m-0 max-w-3xl text-sm">
        {Number(runCount) > 0 ? (
          <>
            {runCount} approved {runCount === "1" ? "run totals" : "runs total"}{" "}
            <strong>{formatPayrollMoney(gross)}</strong> gross and{" "}
            <strong>{formatPayrollMoney(net)}</strong> net in this reporting
            scope.
          </>
        ) : (
          "No approved payroll runs match this reporting scope."
        )}
      </p>
      <FiguresRow
        valueWeight="medium"
        label="Payroll summary figures"
        loading={false}
        items={[
          {
            label: "Approved gross",
            value: formatPayrollMoney(gross),
            tone: "info",
            note: `${runCount} approved ${runCount === "1" ? "run" : "runs"}`,
          },
          {
            label: "Deductions",
            value: formatPayrollMoney(deductions),
            tone: Number(deductions) > 0 ? "warning" : undefined,
            note:
              Number(gross) > 0
                ? `${((100 * Number(deductions)) / Number(gross)).toFixed(2)}% of gross`
                : undefined,
          },
          {
            label: "Approved net",
            value: formatPayrollMoney(net),
            tone: "success",
            note: employees ? `${employees} employees represented` : undefined,
          },
          {
            label: "Latest vs. previous gross",
            tone: change ? "info" : undefined,
            value:
              change === null
                ? "—"
                : `${change > 0 ? "+" : ""}${change.toFixed(1)}%`,
            note:
              latest && previous
                ? `${latest.period} compared with ${previous.period}`
                : undefined,
          },
        ]}
      />
    </>
  )
}
const money = new Set([
  "Withheld",
  "Amount",
  "Expected",
  "Observed",
  "Variance",
  "Gross pay",
  "Deductions",
  "Net pay",
  "Base compensation",
  "Allowances",
  "Expected net pay",
  "Employee deductions",
  "Employer expense",
  "Approved payable",
  "Verified remitted",
  "Outstanding",
])
const badges = new Set([
  "Batch status",
  "Status",
  "Payout status",
  "Detection",
  "Review status",
  "Recurrence",
])
const dates = new Set(["Last observed", "Last attempt"])
const statuses = {
  summary: [],
  compensation: [],
  disbursements: ["SUCCEEDED", "PENDING", "FAILED", "BLOCKED", "NO_PAYMENT"],
  reconciliation: [
    "CURRENT",
    "HISTORICAL",
    "OPEN",
    "UNDER_REVIEW",
    "RESOLVED",
    "DISMISSED",
    "RECURRING",
  ],
}

function display(column: string, value: string) {
  if (money.has(column)) return formatPayrollMoney(value)
  if (dates.has(column) && value) return formatDateTime(value, "Asia/Manila")
  return value || "—"
}

export default function PayrollReportsPage() {
  const account = usePortalAccount()
  const canExport =
    canManagePayroll(account) &&
    canUseAdminPage(account, "payroll-reports", "create")
  const [category, setCategory] = useState<Category>("summary")
  const [periods, setPeriods] = useState("6")
  const [through, setThrough] = useState("")
  const [search, setSearch] = useState("")
  const [status, setStatus] = useState("")
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<Row | null>(null)
  const [exporting, setExporting] = useState(false)
  const { query, pending } = useTableSearchQuery(search)
  const filters = new URLSearchParams({
    category,
    periods,
    through,
    search: query,
    status,
  })
  const reportView = category === "summary" ? "" : "&view=dashboard"
  const resource = useAsyncResource(
    (signal) =>
      apiRequest<Report>(
        "/api/payroll/reports?" + filters + reportView + "&page=" + page,
        {
          signal,
        },
      ),
    [category, periods, through, query, status, page],
  )
  const loading = resource.loading || pending
  const data = loading || resource.error ? undefined : resource.data
  const columnCount =
    data?.columns.length ??
    (category === "reconciliation"
      ? 7
      : category === "compensation"
        ? 4
        : category === "disbursements"
          ? 5
          : 6)
  const grid =
    columnCount === 7
      ? "grid min-w-[940px] grid-cols-[1fr_1.25fr_1fr_.75fr_.85fr_1fr_.7fr_64px] items-center gap-2 px-4"
      : columnCount === 4
        ? "grid min-w-[540px] grid-cols-[1.4fr_repeat(3,minmax(0,1fr))_64px] items-center gap-2 px-4"
        : columnCount === 5
          ? "grid min-w-[700px] grid-cols-[1.4fr_repeat(4,minmax(0,1fr))_64px] items-center gap-2 px-4"
          : "grid min-w-[780px] grid-cols-[1.2fr_repeat(5,minmax(0,1fr))_64px] items-center gap-2 px-4"
  const sourcePath =
    category === "reconciliation"
      ? "/module/payroll/reconciliation"
      : category === "disbursements"
        ? "/module/payroll/disbursements/batches"
        : "/module/payroll/runs"
  const exportLock = useRef(false)
  async function exportReport(format: "csv" | "xlsx") {
    if (exportLock.current) return
    exportLock.current = true
    setExporting(true)
    try {
      await downloadAuthenticatedFile(
        "/api/payroll/reports/export?" +
          filters +
          reportView +
          "&format=" +
          format,
        "converyn-payroll-" +
          category +
          "-latest-" +
          periods +
          (through ? "-through-" + through : "") +
          "." +
          format,
      )
    } catch (cause) {
      sileo.error({
        title: "Could not export payroll report",
        description: errorMessage(cause, ""),
      })
    } finally {
      exportLock.current = false
      setExporting(false)
    }
  }
  return (
    <main
      aria-label="Payroll Reports"
      className={contentClass + " min-w-0 p-[clamp(16px,2.1vw,32px)]"}
    >
      <PageHeader
        title={categories[category]}
        description={
          {
            summary:
              "Analyze approved payroll expenditure by period, from gross pay to take-home pay.",
            compensation:
              "Review recorded deductions across approved payroll periods.",
            disbursements:
              "Review payout batches and their outcomes across payroll periods.",
            reconciliation: "Review payroll discrepancies and recent matches.",
          }[category]
        }
        actions={
          <>
            <FilterSelect
              fitOptions
              label="Report category"
              value={category}
              options={Object.entries(categories).map(([value, label]) => ({
                value,
                label,
              }))}
              onChange={(value) => {
                if (!Object.hasOwn(categories, value)) return
                setCategory(value as Category)
                setStatus("")
                setPage(1)
                setSelected(null)
              }}
            />
            {canExport && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="brand"
                    disabled={exporting || !data?.total || loading}
                    aria-busy={exporting}
                  >
                    <Download size={15} aria-hidden />
                    {exporting ? "Exporting…" : "Export Report"}
                    <ChevronDown size={15} aria-hidden />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" variant="compact">
                  <DropdownMenuItem
                    variant="compact"
                    onSelect={() => void exportReport("csv")}
                  >
                    Export CSV
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    variant="compact"
                    onSelect={() => void exportReport("xlsx")}
                  >
                    Export Excel (.xlsx)
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </>
        }
      />
      <div className="mt-4 grid min-w-0 gap-4">
        <div className={filterBarClass}>
          <SearchField
            label="Search report"
            placeholder="Search report…"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value)
              setPage(1)
            }}
          />
          <FilterSelect
            fitOptions
            label="Reporting range"
            value={periods}
            options={["3", "6", "12"].map((value) => ({
              value,
              label: "Latest " + value + " payroll periods",
            }))}
            onChange={(value) => {
              setPeriods(value)
              setPage(1)
            }}
          />
          <div className="flex min-w-0 items-center gap-1">
            <DateInput
              aria-label="Periods ending by"
              value={through}
              triggerLabel={
                through ? formatPayrollDate(through) : "Periods ending by"
              }
              onDateSelect={(value) => {
                setThrough(value)
                setPage(1)
              }}
            />
            {through && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label="Clear cutoff date"
                onClick={() => {
                  setThrough("")
                  setPage(1)
                }}
              >
                <X size={14} aria-hidden />
              </Button>
            )}
          </div>
          {statuses[category].length > 0 && (
            <FilterSelect
              fitOptions
              label="Report status"
              value={status}
              options={[
                { value: "", label: "All statuses" },
                ...statuses[category].map((value) => ({
                  value,
                  label:
                    value === "SUCCEEDED"
                      ? "Simulated confirmed"
                      : humanizeEnum(value),
                })),
              ]}
              onChange={(value) => {
                setStatus(value)
                setPage(1)
              }}
            />
          )}
          <ClearFiltersButton
            onClear={() => {
              setPeriods("6")
              setThrough("")
              setSearch("")
              setStatus("")
              setPage(1)
            }}
          >
            Reset filters
          </ClearFiltersButton>
        </div>
        {resource.error && (
          <SidePanelError message={resource.error} onRetry={resource.retry} />
        )}
        {data && (
          <p className="m-0 text-xs text-muted-foreground">
            {data.scope.from
              ? formatPayrollDate(data.scope.from) +
                " – " +
                formatPayrollDate(data.scope.to) +
                " · " +
                data.scope.periods +
                (data.scope.periods === 1
                  ? " period with a run"
                  : " periods with runs")
              : "No payroll periods match this scope."}
          </p>
        )}
        {data &&
          (category === "summary" ? (
            <PayrollSummaryFigures data={data} />
          ) : (
            <CategoryFigures category={category} data={data} />
          ))}
        {data && (
          <ReportTrend
            category={category}
            data={data}
            filtered={Boolean(query || status)}
          />
        )}
        {(data || loading) && (
          <h2 className="m-0 text-sm font-semibold">
            {
              {
                summary: "Payroll by period",
                compensation: "Deductions by component",
                disbursements: "Payout batches",
                reconciliation: "Exceptions and recent matches",
              }[category]
            }
          </h2>
        )}
        {(data || loading) && (
          <ResponsiveDataTable
            label={categories[category]}
            aria-busy={loading}
            className="overflow-x-auto"
          >
            <ResponsiveDataTableHeader rowClassName={grid}>
              {(
                data?.columns ??
                Array.from({ length: columnCount }, (_, index) =>
                  index === 0 ? "Payroll period" : "",
                )
              ).map((column, index) => (
                <ResponsiveDataTableColumnHeader
                  key={index}
                  className={money.has(column) ? "text-right" : undefined}
                >
                  {column}
                </ResponsiveDataTableColumnHeader>
              ))}
              <ResponsiveDataTableColumnHeader className="text-center">
                Details
              </ResponsiveDataTableColumnHeader>
            </ResponsiveDataTableHeader>
            <ResponsiveDataTableBody>
              {loading ? (
                <DataTableSkeletonRows
                  label="payroll report"
                  rows={3}
                  rowClassName={grid + " min-h-12"}
                  cellClassNames={Array.from(
                    { length: columnCount + 1 },
                    () => "",
                  )}
                />
              ) : (
                data?.rows.map((row) => (
                  <ResponsiveDataTableRow
                    key={row.id}
                    variant="directory"
                    className={grid + " min-h-12 text-xs"}
                  >
                    {data.columns.map((column, index) => (
                      <ResponsiveDataTableCell
                        key={column}
                        className={
                          money.has(column)
                            ? "text-right tabular-nums whitespace-nowrap"
                            : "break-words"
                        }
                      >
                        {badges.has(column) && row.cells[index] ? (
                          <Pill
                            tone={
                              row.cells[index] === "Matched" ||
                              row.cells[index] === "Resolved"
                                ? "success"
                                : row.cells[index] === "Open" ||
                                    row.cells[index] === "Blocked"
                                  ? "warning"
                                  : "neutral"
                            }
                          >
                            {row.cells[index]}
                          </Pill>
                        ) : (
                          display(column, row.cells[index] ?? "")
                        )}
                      </ResponsiveDataTableCell>
                    ))}
                    <ResponsiveDataTableCell className="text-center">
                      <Button
                        type="button"
                        size={null}
                        variant="rowAction"
                        aria-label={
                          "View report details for " +
                          row.cells.slice(0, 2).join(" · ")
                        }
                        onClick={() => setSelected(row)}
                      >
                        <Eye size={15} aria-hidden />
                        <HoverTooltip>View report details</HoverTooltip>
                      </Button>
                    </ResponsiveDataTableCell>
                  </ResponsiveDataTableRow>
                ))
              )}
            </ResponsiveDataTableBody>
          </ResponsiveDataTable>
        )}
        {data?.total === 0 && (
          <EmptyState title="No matching payroll records" size="sm" />
        )}
        {data && data.total > data.pageSize && (
          <TablePaginationFooter
            {...pageRange(data.page, data.pageSize, data.total)}
            total={data.total}
            page={data.page}
            totalPages={Math.ceil(data.total / data.pageSize)}
            label="Payroll report pages"
            onPageChange={setPage}
          />
        )}
        {selected && data && (
          <SidePanel
            open
            onOpenChange={(open) => {
              if (!open) setSelected(null)
            }}
          >
            <SidePanelHeader
              title="Report Details"
              description={categories[category] + " · " + selected.cells[0]}
            />
            <SidePanelBody>
              <DetailList>
                {data.columns.map((column, index) => (
                  <DetailItem key={column} label={column}>
                    {display(column, selected.cells[index] ?? "")}
                  </DetailItem>
                ))}
                <DetailItem label="Record reference">
                  {selected.targetId || "Multiple payroll runs"}
                </DetailItem>
              </DetailList>
            </SidePanelBody>
            <SidePanelFooter>
              {canAccessRoute(account, sourcePath) && (
                <Button asChild variant="outline">
                  <Link
                    href={
                      category === "reconciliation"
                        ? sourcePath +
                          "?run=" +
                          encodeURIComponent(selected.targetId)
                        : category === "disbursements"
                          ? sourcePath +
                            "?batch=" +
                            encodeURIComponent(selected.targetId)
                          : sourcePath
                    }
                  >
                    Open{" "}
                    {category === "reconciliation"
                      ? "Reconciliation"
                      : category === "disbursements"
                        ? "Disbursements"
                        : "Payroll Runs"}
                  </Link>
                </Button>
              )}
            </SidePanelFooter>
          </SidePanel>
        )}
      </div>
    </main>
  )
}
