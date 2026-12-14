"use client"

import { DataTableEmptyState } from "@/components/ui/responsive-data-table"
import { useState } from "react"
import Link from "next/link"
import { Banknote, CircleDollarSign, Receipt, TrendingUp } from "lucide-react"
import { PageHeader } from "@/components/layout/page-header"
import {
  apiRequest,
  downloadAuthenticatedFile,
} from "@/features/auth/api/auth-api"
import { errorMessage } from "@/lib/error-message"
import { useAsyncResource } from "@/lib/use-async-resource"
import { KpiCards } from "@/components/ui/kpi-cards"
import { InlineBar, OverviewPanel } from "@/components/ui/overview-panel"
import { MonthlyComparison } from "@/components/ui/overview-charts"
import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { EmptyState } from "@/components/ui/empty-state"
import { SearchField } from "@/components/ui/search-field"
import {
  ClearFiltersButton,
  FilterSelect,
  filterBarClass,
} from "@/components/ui/filter-select"
import { Pill, type PillTone } from "@/components/ui/pill"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { day, invoiceStatus, money } from "../model/format"
import { usePortalAccount } from "@/features/auth/providers/account-context"
import { canUseAdminPage } from "@/features/auth/model/permissions"
import { canAccessRoute } from "@/features/workspaces/model/route-policy"
import { formatPayrollMoney } from "@/features/payroll/model/money"
import {
  calendarMonthRange,
  periodRange,
  type ReportMetric,
} from "./billing-report"

type Activity = {
  id: string
  reference: string
  description: string
  type: string
  amount: string
  status: string
  date: string
}
type Overview = {
  totals: {
    invoiced: string
    collected: string
    outstanding: string
    overdue: string
    current: string
    unallocated: string
    expenses: string
    netCollections: string
    monthlyExpenses: string
  }
  aging: string[]
  performance: {
    month: string
    billed?: string
    collections: string
    expenses: string
    netCollections?: string
  }[]
  activity: Activity[]
  topClients?: { id: string; clientName: string; balance: string }[]
  outstandingInvoices: {
    id: string
    invoiceNumber: string
    clientName: string
    total: string
    outstanding: string
    dueDate: string
    daysLate?: number
    status: string
  }[]
}

const overviewPath = "/api/billing/overview"
const activityPreviewLimit = 8
const agingBands = [
  { label: "0–30 days", tone: "brand" },
  { label: "31–60 days", tone: "secondary" },
  { label: "61–90 days", tone: "warning" },
  { label: "90+ days", tone: "danger" },
] as const
const activityTones: Partial<Record<string, PillTone>> = {
  Received: "success",
  Verified: "success",
  Recorded: "neutral",
  Issued: "info",
  Refunded: "warning",
}
const metrics = [
  {
    label: "Total Billed",
    total: "invoiced",
    series: "billed",
    description: "Issued invoices",
    icon: Receipt,
  },
  {
    label: "Total Collected",
    total: "collected",
    series: "collections",
    description: "Recognized collections",
    icon: Banknote,
  },
  {
    label: "Total Expenses",
    total: "expenses",
    series: "expenses",
    description: "Recorded expenses",
    icon: CircleDollarSign,
  },
  {
    label: "Net Collections",
    total: "netCollections",
    series: "netCollections",
    description: "Collections less expenses",
    icon: TrendingUp,
  },
] as const
const monthLabel = new Intl.DateTimeFormat("en-PH", {
  month: "short",
  timeZone: "UTC",
})
const percent = new Intl.NumberFormat("en-PH", {
  style: "percent",
  signDisplay: "exceptZero",
  maximumFractionDigits: 0,
})

function Navigation({
  href,
  children,
  primary = false,
}: {
  href: string
  children: React.ReactNode
  primary?: boolean
}) {
  if (!canAccessRoute(usePortalAccount(), href.split("?")[0])) return null
  return (
    <Button asChild variant={primary ? "brand" : "outline"} size="sm">
      <Link href={href}>{children}</Link>
    </Button>
  )
}

export function BillingOverview({ description }: { description: string }) {
  const account = usePortalAccount()
  const canReadPayrollSummary = canUseAdminPage(
    account,
    "billing-reports",
    "read",
  )
  const [search, setSearch] = useState("")
  const [type, setType] = useState("")
  const [allActivity, setAllActivity] = useState(false)
  const [period, setPeriod] = useState<"3" | "6">("6")
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState("")
  const payrollAsOf = periodRange("month").to
  const payrollRange = new URLSearchParams({
    ...calendarMonthRange(payrollAsOf.slice(0, 7)),
    asOf: payrollAsOf,
  })
  const payroll = useAsyncResource(
    (signal) =>
      apiRequest<{
        metrics: ReportMetric[]
        total: number
        hasConfirmedPayouts: boolean
      }>(`/api/billing/overview/payroll-summary?${payrollRange}`, { signal }),
    [payrollRange.toString()],
    {
      enabled: canReadPayrollSummary,
      fallbackError: "Couldn't load the payroll summary.",
    },
  )
  const resource = useAsyncResource(
    (signal) => apiRequest<Overview>(overviewPath, { signal }),
    [],
    { fallbackError: "Couldn't load the finance overview." },
  )

  async function exportOverview() {
    setExportError("")
    setExporting(true)
    try {
      await downloadAuthenticatedFile(
        `${overviewPath}/export?months=${period}`,
        "converyn-billing-overview.csv",
      )
    } catch (error) {
      setExportError(
        errorMessage(error, "Couldn't export the finance overview."),
      )
    } finally {
      setExporting(false)
    }
  }

  return (
    <>
      <PageHeader
        title="Overview"
        description={description}
        mobileActions="stack"
        className="items-end border-b-0 pb-0 max-[560px]:pb-0"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <FilterSelect
              label="Financial performance period"
              value={period}
              onChange={setPeriod}
              options={[
                { value: "3", label: "Last 3 months" },
                { value: "6", label: "Last 6 months" },
              ]}
            />
            <Button
              variant="brand"
              size="header"
              disabled={
                exporting ||
                resource.loading ||
                !!resource.error ||
                !resource.data
              }
              onClick={() => void exportOverview()}
            >
              {exporting ? "Exporting…" : "Export"}
            </Button>
          </div>
        }
      />
      {exportError && <Alert className="mt-4">{exportError}</Alert>}
      {resource.loading ? (
        <div
          role="status"
          aria-label="Loading finance overview"
          className="mt-4 grid gap-4 lg:grid-cols-3"
        >
          <Skeleton className="h-64" />
          <Skeleton className="h-64" />
          <Skeleton className="h-64" />
          <Skeleton className="h-48" />
          <Skeleton className="h-48 lg:col-span-2" />
        </div>
      ) : resource.error || !resource.data ? (
        <div className="mt-4 grid justify-items-start gap-2">
          <Alert>
            {resource.error || "Couldn't load the finance overview."}
          </Alert>
          <Button variant="outline" size="sm" onClick={resource.retry}>
            Try again
          </Button>
        </div>
      ) : (
        renderOverview(resource.data)
      )}
    </>
  )

  function renderOverview(data: Overview) {
    const rows = data.activity.filter(
      (row) =>
        (!type || row.type === type) &&
        `${row.reference} ${row.description} ${row.type} ${row.status}`
          .toLowerCase()
          .includes(search.trim().toLowerCase()),
    )
    const preview = rows.slice(
      0,
      allActivity ? rows.length : activityPreviewLimit,
    )
    const previousMonth = data.performance.at(-2)
    const performance = data.performance.slice(-Number(period))
    const agingMax = Math.max(0, ...data.aging.map(Number))
    const topClients = data.topClients ?? []
    const maxClientBalance = Math.max(
      0,
      ...topClients.map((client) => Number(client.balance)),
    )
    const overdueShown = data.outstandingInvoices.filter(
      (invoice) => invoice.status === "OVERDUE",
    ).length

    return (
      <div className="@container mt-4 grid min-w-0 gap-4">
        <div className="grid min-w-0 gap-4 @min-[680px]:grid-cols-2 @min-[1050px]:grid-cols-[minmax(0,0.85fr)_minmax(0,1fr)_minmax(0,1.08fr)]">
          <OverviewPanel title="Outstanding Receivables" className="bg-card">
            <p className="m-0 text-[clamp(1.65rem,3vw,2.25rem)] leading-tight font-medium tracking-tight tabular-nums [overflow-wrap:anywhere]">
              {money(data.totals.outstanding)}
            </p>
            <p className="mt-1 mb-0 text-sm text-muted-foreground">
              Unpaid issued invoices
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Navigation href="/billing-finance/management/invoices" primary>
                View invoices
              </Navigation>
              <Navigation href="/billing-finance/management/payments">
                View payments
              </Navigation>
            </div>
            <dl className="mt-4 mb-0 divide-y divide-border border-t border-border text-sm">
              {[
                ["Current", data.totals.current],
                ["Overdue", data.totals.overdue],
                ["Unallocated collections", data.totals.unallocated],
              ].map(([label, value]) => (
                <div
                  key={label}
                  className="flex justify-between gap-3 py-2 last:pb-0"
                >
                  <dt className="min-w-0 text-muted-foreground">{label}</dt>
                  <dd
                    className={`m-0 min-w-0 text-right font-medium tabular-nums [overflow-wrap:anywhere] ${label === "Overdue" && Number(value) > 0 ? "text-[color:var(--portal-danger,#b4234d)]" : ""}`}
                  >
                    {money(value)}
                  </dd>
                </div>
              ))}
            </dl>
          </OverviewPanel>

          <KpiCards
            label="Billing performance"
            variant="grouped"
            valueWeight="medium"
            pending={false}
            unavailable={false}
            metrics={metrics.map(({ total, series, ...metric }) => {
              const values = performance.map((month) => Number(month[series]))
              const current = values.at(-1) ?? 0
              const previous = values.at(-2) ?? 0
              const change =
                previous > 0 ? (current - previous) / previous : null
              const changeLabel =
                change !== null && Number.isFinite(change)
                  ? percent.format(change)
                  : null
              return {
                ...metric,
                value: 0,
                formattedValue: money(data.totals[total]),
                iconClassName: "",
                ...(values.length > 1 &&
                  values.every(Number.isFinite) &&
                  values.some(Boolean) && {
                    chartValues: values,
                    chartLabel: `${metric.label} monthly trend`,
                    chartColor: "var(--portal-chart-series, #4266e8)",
                  }),
                trend:
                  change !== null &&
                  changeLabel !== null &&
                  changeLabel !== percent.format(-1) ? (
                    <Pill
                      tone={
                        change > 0
                          ? "success"
                          : change < 0
                            ? "danger"
                            : "neutral"
                      }
                    >
                      {changeLabel} vs last month
                    </Pill>
                  ) : undefined,
              }
            })}
          />

          <OverviewPanel
            title="Financial Performance"
            description={`Collections vs expenses, last ${period === "3" ? "three" : "six"} months`}
            className="bg-card @min-[680px]:col-span-2 @min-[1050px]:col-span-1"
          >
            {performance.some(
              (row) => Number(row.collections) || Number(row.expenses),
            ) ? (
              <MonthlyComparison
                series={["Collections", "Expenses"]}
                rows={performance.map((row) => ({
                  label: monthLabel.format(
                    new Date(`${row.month}-01T00:00:00Z`),
                  ),
                  first: Number(row.collections),
                  second: Number(row.expenses),
                }))}
                variant="finance"
              />
            ) : (
              <DataTableEmptyState
                title="No financial activity yet"
                description="Collections and expenses will appear here."
              />
            )}
          </OverviewPanel>
        </div>

        <div className="grid min-w-0 items-start gap-4 @min-[900px]:grid-cols-[minmax(0,1fr)_minmax(0,1.9fr)]">
          <div className="grid min-w-0 gap-4">
            <OverviewPanel
              title="Monthly Expenses"
              description="Recorded this month"
              className="bg-card"
            >
              <p className="m-0 text-3xl font-medium tabular-nums [overflow-wrap:anywhere]">
                {money(data.totals.monthlyExpenses)}
              </p>
              {previousMonth && (
                <div className="mt-3 flex items-center justify-between gap-3 border-t border-border pt-3 text-sm">
                  <span className="text-muted-foreground">Previous month</span>
                  <span className="min-w-0 text-right font-medium tabular-nums [overflow-wrap:anywhere]">
                    {money(previousMonth.expenses)}
                  </span>
                </div>
              )}
            </OverviewPanel>

            {canReadPayrollSummary && (
              <OverviewPanel
                title="Monthly Payroll"
                description="Current calendar month"
                className="bg-card"
                action={
                  <Navigation
                    href={`/billing-finance/reports/payroll?period=month&${payrollRange}`}
                    primary
                  >
                    View payroll report
                  </Navigation>
                }
              >
                {payroll.loading ? (
                  <Skeleton
                    className="h-28"
                    role="status"
                    aria-label="Loading payroll summary"
                  />
                ) : payroll.error ? (
                  <div className="grid justify-items-start gap-2">
                    <Alert>{payroll.error}</Alert>
                    <Button variant="outline" size="sm" onClick={payroll.retry}>
                      Try again
                    </Button>
                  </div>
                ) : payroll.data?.total === 0 &&
                  !payroll.data.hasConfirmedPayouts ? (
                  <EmptyState
                    size="sm"
                    title="No payroll activity this month"
                  />
                ) : (
                  <dl className="m-0 grid gap-3 text-sm">
                    {payroll.data?.metrics.map(
                      ({ label, value, description, money: monetary }) => (
                        <div
                          key={label}
                          className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2"
                        >
                          <dt>{label}</dt>
                          <dd className="m-0 text-right font-medium tabular-nums">
                            {monetary ? formatPayrollMoney(value) : value}
                          </dd>
                          <dd className="col-span-2 m-0 text-xs text-muted-foreground">
                            {description}
                          </dd>
                        </div>
                      ),
                    )}
                  </dl>
                )}
              </OverviewPanel>
            )}

            <OverviewPanel
              title="Receivable Aging"
              description="Current balances included in 0–30 days"
              className="bg-card"
              action={
                <Navigation href="/billing-finance/reports/receivables" primary>
                  View receivables
                </Navigation>
              }
            >
              <dl className="m-0 grid gap-3 text-sm">
                {agingBands.map(({ label, tone }, index) => (
                  <div
                    key={label}
                    className="grid grid-cols-[4rem_minmax(0,1fr)_auto] items-center gap-3 max-[380px]:gap-2"
                  >
                    <dt className="text-muted-foreground">{label}</dt>
                    <InlineBar
                      value={Number(data.aging[index])}
                      max={agingMax}
                      label={`${label}: ${money(data.aging[index])}`}
                      tone={tone}
                      className="h-2"
                    />
                    <dd className="m-0 text-right font-semibold tabular-nums">
                      {money(data.aging[index])}
                    </dd>
                  </div>
                ))}
              </dl>
            </OverviewPanel>

            <OverviewPanel
              title="Top Clients by Balance"
              description="Unpaid invoices"
              className="bg-card"
            >
              {topClients.length ? (
                <dl className="m-0 grid gap-3 text-sm">
                  {topClients.map((client) => (
                    <div
                      key={client.id}
                      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1"
                    >
                      <dt className="min-w-0 [overflow-wrap:anywhere]">
                        {client.clientName}
                      </dt>
                      <dd className="m-0 row-span-2 text-right font-semibold tabular-nums">
                        {money(client.balance)}
                      </dd>
                      <InlineBar
                        value={Number(client.balance)}
                        max={maxClientBalance}
                        label={`${client.clientName}: ${money(client.balance)}`}
                        className="h-2"
                      />
                    </div>
                  ))}
                </dl>
              ) : (
                <DataTableEmptyState title="No client balances to show" />
              )}
            </OverviewPanel>
          </div>

          <div className="grid min-w-0 gap-4">
            <OverviewPanel
              title="Outstanding Invoices"
              description={
                data.outstandingInvoices.length
                  ? overdueShown === data.outstandingInvoices.length
                    ? "All shown invoices are past due"
                    : `${overdueShown} of ${data.outstandingInvoices.length} shown invoices are past due`
                  : undefined
              }
              className="bg-card"
              action={
                <Navigation href="/billing-finance/management/invoices" primary>
                  View all
                </Navigation>
              }
            >
              {data.outstandingInvoices.length ? (
                <Table
                  density="directory"
                  aria-label="Outstanding invoices"
                  className="min-w-[36rem]"
                >
                  <TableHeader tinted>
                    <TableRow>
                      <TableHead className="w-[18%]">Invoice #</TableHead>
                      <TableHead className="w-[16%]">Client</TableHead>
                      <TableHead className="w-[22%]">Due date</TableHead>
                      <TableHead className="w-[15%] text-right">
                        Total
                      </TableHead>
                      <TableHead className="w-[17%] text-right">
                        Outstanding
                      </TableHead>
                      <TableHead className="w-[12%]">Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.outstandingInvoices.map((row) => {
                      const status = invoiceStatus(row.status)
                      return (
                        <TableRow key={row.id}>
                          <TableCell>{row.invoiceNumber}</TableCell>
                          <TableCell>{row.clientName}</TableCell>
                          <TableCell>
                            {day(row.dueDate)}
                            {row.daysLate ? (
                              <span className="ml-1 text-muted-foreground">
                                {row.daysLate}{" "}
                                {row.daysLate === 1 ? "day" : "days"} late
                              </span>
                            ) : null}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {money(row.total)}
                          </TableCell>
                          <TableCell className="text-right font-semibold tabular-nums">
                            {money(row.outstanding)}
                          </TableCell>
                          <TableCell>
                            <Pill tone={status.tone} className="max-w-none">
                              {status.label}
                            </Pill>
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              ) : (
                <DataTableEmptyState
                  title="No outstanding invoices"
                  description="Unpaid invoices will appear here."
                />
              )}
            </OverviewPanel>

            <OverviewPanel
              title="Recent Financial Activity"
              description={
                rows.length
                  ? `Latest ${preview.length} of ${rows.length} records`
                  : undefined
              }
              className="bg-card"
              action={
                rows.length > activityPreviewLimit && (
                  <Button
                    variant="brand"
                    size="sm"
                    onClick={() => setAllActivity(!allActivity)}
                  >
                    {allActivity ? "Show fewer" : `View all ${rows.length}`}
                  </Button>
                )
              }
            >
              <div className={`mb-3 ${filterBarClass}`}>
                <SearchField
                  label="Search activity"
                  placeholder="Search activity"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
                <FilterSelect
                  fitOptions
                  label="Filter activity"
                  value={type}
                  onChange={setType}
                  options={[
                    { value: "", label: "All activity" },
                    ...[
                      "Invoice",
                      "Payment",
                      "Commencement",
                      "Expense",
                      "Refund",
                    ].map((value) => ({ value, label: value })),
                  ]}
                />
                {(search.trim() || type) && (
                  <ClearFiltersButton
                    onClear={() => {
                      setSearch("")
                      setType("")
                    }}
                  />
                )}
              </div>
              {preview.length ? (
                <Table
                  density="directory"
                  aria-label="Recent financial activity"
                  className="min-w-[36rem]"
                >
                  <TableHeader tinted>
                    <TableRow>
                      <TableHead className="w-[17%]">Reference</TableHead>
                      <TableHead className="w-[24%]">
                        Client / Description
                      </TableHead>
                      <TableHead className="w-[12%]">Type</TableHead>
                      <TableHead className="w-[16%] text-right">
                        Amount
                      </TableHead>
                      <TableHead className="w-[14%]">Status</TableHead>
                      <TableHead className="w-[17%]">Date</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {preview.map((row) => (
                      <TableRow key={`${row.type}-${row.id}`}>
                        <TableCell>{row.reference}</TableCell>
                        <TableCell>{row.description}</TableCell>
                        <TableCell>{row.type}</TableCell>
                        <TableCell className="text-right tabular-nums">
                          {money(row.amount)}
                        </TableCell>
                        <TableCell>
                          <Pill
                            tone={activityTones[row.status] ?? "neutral"}
                            className="max-w-none"
                          >
                            {row.status}
                          </Pill>
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {day(
                            row.date,
                            row.type === "Commencement" || row.type === "Refund"
                              ? "Asia/Manila"
                              : "UTC",
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              ) : (
                <DataTableEmptyState
                  title="No activity found"
                  description={
                    search.trim() || type
                      ? "Try a different search or filter."
                      : "Financial activity will appear here."
                  }
                />
              )}
            </OverviewPanel>
          </div>
        </div>
      </div>
    )
  }
}
