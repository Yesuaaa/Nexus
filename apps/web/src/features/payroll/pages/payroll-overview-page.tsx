"use client"

import { Banknote, CircleAlert, ClipboardCheck, Wallet } from "lucide-react"
import Link from "next/link"
import { useState, type ReactNode } from "react"
import { PageHeader } from "@/components/layout/page-header"
import { contentClass } from "@/components/layout/styles"
import { Button } from "@/components/ui/button"
import { FilterSelect } from "@/components/ui/filter-select"
import { KpiCards } from "@/components/ui/kpi-cards"
import { MonthlyComparison } from "@/components/ui/overview-charts"
import { KpiDonutChart } from "@/components/ui/kpi-donut-chart"
import { Pill } from "@/components/ui/pill"
import { Skeleton } from "@/components/ui/skeleton"
import { SidePanelError } from "@/components/ui/side-panel"
import { DataTableEmptyState } from "@/components/ui/responsive-data-table"
import { apiRequest } from "@/features/auth/api/auth-api"
import { usePortalAccount } from "@/features/auth/providers/account-context"
import { canAccessRoute } from "@/features/workspaces/model/route-policy"
import { useAsyncResource } from "@/lib/use-async-resource"
import { humanizeEnum } from "@/lib/format"
import { formatPayrollMoney } from "../model/money"
import { formatPayrollDate } from "../model/period-format"

type Overview = {
  currentRun?: {
    id: string
    reference: string
    period: string
    periodEnd: string
    status: string
    calculation: {
      status: string
      gross: string
      deductions: string
      net: string
      employees: number
    } | null
  } | null
  scope: { periods: number; from: string | null; to: string | null }
  approvedNet: string
  approvedRuns: number
  realConfirmedPaid: string
  pendingApprovals: number
  currentExceptions: number
  trend: {
    id: string
    period: string
    gross: string
    deductions: string
    net: string
  }[]
  payoutCounts: Record<string, number>
  exceptionCounts: { category: string; count: number }[]
  attention: {
    id: string
    runId: string
    period: string
    category: string
    status: string
    item: string
  }[]
}

const colors = [
  "var(--portal-chart-series, #274b9d)",
  "var(--portal-chart-secondary, #537bc6)",
  "var(--portal-chart-warning, #ae671e)",
  "var(--portal-chart-danger, #9e4658)",
  "var(--portal-chart-neutral, #708196)",
]
const payoutLabels: Record<string, string> = {
  SUCCEEDED: "Simulated confirmed",
  PENDING: "Pending",
  FAILED: "Failed",
  BLOCKED: "Blocked",
  NO_PAYMENT: "No payment required",
}
const composition = [
  { key: "gross", label: "Gross Pay", color: colors[0] },
  { key: "deductions", label: "Total Deductions", color: colors[2] },
  { key: "net", label: "Net Pay", color: colors[1] },
] as const

export function AnalyticsPanel({
  title,
  loading,
  children,
}: {
  title: string
  loading: boolean
  children: ReactNode
}) {
  return (
    <section
      aria-label={title}
      className="@container min-w-0 rounded-xl border border-border portal-content-card bg-card p-4"
    >
      <h2 className="m-0 mb-4 text-sm font-semibold">{title}</h2>
      {loading ? <Skeleton className="h-44 w-full" /> : children}
    </section>
  )
}

export function ExpenditureTrend({ periods }: { periods: Overview["trend"] }) {
  const single = periods.length === 1 ? periods[0] : undefined
  if (single) {
    return (
      <div className="grid gap-2">
        <p className="m-0 text-xs text-muted-foreground">{single.period}</p>
        <p className="m-0 text-2xl font-semibold tabular-nums">
          {formatPayrollMoney(single.net)}
        </p>
        <p className="m-0 text-xs text-muted-foreground">
          More approved periods are needed to display a payroll trend.
        </p>
      </div>
    )
  }
  return (
    <MonthlyComparison
      rows={periods.map(({ period, net }) => ({
        label: period,
        first: Number(net),
        second: 0,
      }))}
      series={["Net pay"]}
      variant="finance"
      formatValue={(value) => formatPayrollMoney(value.toFixed(2))}
      formatAxis={(value) =>
        `₱${new Intl.NumberFormat("en-PH", { notation: "compact", maximumFractionDigits: 1 }).format(value)}`
      }
    />
  )
}

export function PayrollComposition({
  periods,
}: {
  periods: Overview["trend"]
}) {
  const max = Math.max(
    0,
    ...periods.flatMap((period) =>
      composition.map(({ key }) => Number(period[key])),
    ),
  )
  const multiple = periods.length > 1
  return (
    <>
      {multiple && (
        <ul className="m-0 mb-3 flex list-none flex-wrap gap-3 p-0 text-xs">
          {composition.map(({ key, label, color }) => (
            <li key={key}>
              <span
                aria-hidden
                className="mr-1 inline-block size-2 rounded-sm"
                style={{ backgroundColor: color }}
              />
              {label}
            </li>
          ))}
        </ul>
      )}
      <div className="grid gap-4">
        {periods.map((period) => (
          <div key={period.id} className="grid gap-2">
            <span className="text-xs font-medium">{period.period}</span>
            {composition.map(({ key, label, color }) => (
              <div
                key={key}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1"
              >
                <span className="text-xs">{label}</span>
                <span className="text-xs font-medium tabular-nums">
                  {formatPayrollMoney(period[key])}
                </span>
                <div className="col-span-2 h-2 rounded-full bg-muted">
                  <div
                    role="img"
                    aria-label={label + " " + formatPayrollMoney(period[key])}
                    title={label + " · " + formatPayrollMoney(period[key])}
                    className="h-full rounded-full"
                    style={{
                      width: (Number(period[key]) / (max || 1)) * 100 + "%",
                      backgroundColor: color,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
    </>
  )
}

export function PayrollOverviewPage() {
  const account = usePortalAccount()
  const [range, setRange] = useState("6")
  const overview = useAsyncResource(
    (signal) =>
      apiRequest<Overview>(`/api/payroll/overview?periods=${range}`, {
        signal,
      }),
    [range],
  )
  const canReadReports = canAccessRoute(account, "/module/payroll/reports")
  const summary = useAsyncResource(
    (signal) =>
      apiRequest<{ metrics: { label: string; value: string }[] }>(
        `/api/payroll/reports?category=summary&periods=${range}&page=1`,
        { signal },
      ),
    [range],
    {
      enabled: canReadReports,
      fallbackError: "Couldn't load payroll report totals.",
    },
  )
  const data = overview.loading || overview.error ? undefined : overview.data
  const run = data?.currentRun
  const metrics =
    summary.loading || summary.error ? undefined : summary.data?.metrics
  const metric = (label: string) =>
    metrics?.find((item) => item.label === label)?.value
  const payoutColors: Record<string, string> = {
    SUCCEEDED: colors[0]!,
    PENDING: colors[2]!,
    FAILED: colors[3]!,
    BLOCKED: colors[4]!,
    NO_PAYMENT: colors[1]!,
  }
  const payouts = Object.entries(data?.payoutCounts ?? {}).map(
    ([status, value]) => ({
      label: payoutLabels[status] ?? humanizeEnum(status),
      value,
      color: payoutColors[status] ?? colors[4]!,
    }),
  )
  const totalPayouts = payouts.reduce((total, item) => total + item.value, 0)
  const runApproved = run?.status === "APPROVED"
  const stages = [
    { label: "Draft", state: run ? "Recorded" : "Unavailable" },
    {
      label: "Approved",
      state: runApproved
        ? "Approved"
        : run?.status === "PENDING_APPROVAL"
          ? "Awaiting review"
          : run?.status === "REJECTED"
            ? "Rejected"
            : "Not approved",
    },
    { label: "Disbursed", state: "See disbursements" },
    { label: "Reconciled", state: "See reconciliation" },
  ]
  const money = (value: string | undefined) =>
    value === undefined ? "Unavailable" : formatPayrollMoney(value)
  return (
    <main
      className={contentClass + " min-w-0 p-[clamp(16px,2.1vw,32px)]"}
      aria-label="Payroll Overview"
    >
      <PageHeader
        title="Payroll Overview"
        description="Monitor your current payroll cycle, processing activity, and payroll performance."
        className="items-end border-b-0 pb-0 max-[560px]:pb-0"
        actions={
          <FilterSelect
            fitOptions
            label="Reporting range"
            value={range}
            onChange={setRange}
            options={["3", "6", "12"].map((value) => ({
              value,
              label: `Latest ${value} payroll periods`,
            }))}
          />
        }
      />
      <div className="mt-4 grid min-w-0 gap-4">
        {overview.error && (
          <SidePanelError message={overview.error} onRetry={overview.retry} />
        )}
        {summary.error && (
          <SidePanelError message={summary.error} onRetry={summary.retry} />
        )}
        {data?.scope.from && (
          <p className="m-0 text-xs text-muted-foreground">
            Reporting scope: {formatPayrollDate(data.scope.from)} –{" "}
            {formatPayrollDate(data.scope.to)} · {data.scope.periods} periods
            with runs
          </p>
        )}
        <div className="grid min-w-0 items-stretch gap-4 lg:grid-cols-[3fr_2fr]">
          <AnalyticsPanel title="Latest payroll run" loading={overview.loading}>
            {run ? (
              <div className="grid gap-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="m-0 text-base font-semibold">
                      {run.reference} · {run.period}
                    </p>
                    <p className="m-0 mt-1 text-xs text-muted-foreground">
                      Period ends {formatPayrollDate(run.periodEnd)} · Latest
                      period with a run
                    </p>
                  </div>
                  <Pill
                    tone={
                      runApproved
                        ? "success"
                        : run.status === "REJECTED"
                          ? "danger"
                          : "warning"
                    }
                  >
                    {humanizeEnum(run.status)}
                  </Pill>
                </div>
                <ol
                  aria-label="Payroll lifecycle"
                  className="m-0 grid list-none grid-cols-2 gap-3 p-0 sm:grid-cols-4"
                >
                  {stages.map((stage) => (
                    <li
                      key={stage.label}
                      className="min-w-0 border-t-2 border-border pt-2"
                    >
                      <span className="block text-xs font-semibold">
                        {stage.label}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {stage.state}
                      </span>
                    </li>
                  ))}
                </ol>
                {run.calculation ? (
                  <div>
                    <p className="m-0 mb-2 text-xs text-muted-foreground">
                      {runApproved
                        ? "Approved calculation"
                        : `Preliminary calculation · ${humanizeEnum(run.calculation.status)}`}
                    </p>
                    <dl className="m-0 grid grid-cols-2 gap-3 sm:grid-cols-4">
                      {[
                        ["Gross", money(run.calculation.gross)],
                        ["Deductions", money(run.calculation.deductions)],
                        ["Net", money(run.calculation.net)],
                        ["Employees", String(run.calculation.employees)],
                      ].map(([label, value]) => (
                        <div key={label}>
                          <dt className="text-xs text-muted-foreground">
                            {label}
                          </dt>
                          <dd className="m-0 text-sm font-semibold tabular-nums">
                            {value}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                ) : (
                  <p className="m-0 text-xs text-muted-foreground">
                    No calculation is available for this run.
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  {run.status === "PENDING_APPROVAL" &&
                    canAccessRoute(account, "/module/payroll/approvals") && (
                      <Button asChild variant="outline" size="sm">
                        <Link href="/module/payroll/approvals">
                          Review approvals
                        </Link>
                      </Button>
                    )}
                  {runApproved &&
                    canAccessRoute(
                      account,
                      "/module/payroll/disbursements/batches",
                    ) && (
                      <Button asChild variant="outline" size="sm">
                        <Link href="/module/payroll/disbursements/batches">
                          Open disbursements
                        </Link>
                      </Button>
                    )}
                  {canAccessRoute(account, "/module/payroll/runs") && (
                    <Button asChild variant="outline" size="sm">
                      <Link href="/module/payroll/runs">Open payroll runs</Link>
                    </Button>
                  )}
                </div>
              </div>
            ) : (
              <DataTableEmptyState>
                {overview.error
                  ? "Payroll run data is unavailable."
                  : "No payroll run is available."}
              </DataTableEmptyState>
            )}
          </AnalyticsPanel>
          <AnalyticsPanel title="Needs attention" loading={overview.loading}>
            <p className="m-0 mb-3 text-xs text-muted-foreground">
              Items detected in the selected reporting periods; older issues may
              not be shown.
            </p>
            {data?.attention.length ? (
              <ul className="m-0 grid list-none divide-y divide-border p-0">
                {data.attention.map((row) => {
                  const approval = row.category === "APPROVAL"
                  const path = approval
                    ? "/module/payroll/approvals"
                    : `/module/payroll/reconciliation/exceptions?run=${encodeURIComponent(row.runId)}`
                  return (
                    <li
                      key={row.id}
                      className="flex flex-wrap items-center gap-2 py-3"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="m-0 text-xs font-semibold">
                          {approval ? row.item : humanizeEnum(row.item)}
                        </p>
                        <p className="m-0 text-xs text-muted-foreground">
                          {row.period} · {humanizeEnum(row.category)}
                        </p>
                      </div>
                      <Pill tone="warning">{humanizeEnum(row.status)}</Pill>
                      {canAccessRoute(account, path.split("?")[0]!) && (
                        <Button asChild variant="outline" size="sm">
                          <Link href={path}>View</Link>
                        </Button>
                      )}
                    </li>
                  )
                })}
              </ul>
            ) : (
              <DataTableEmptyState>
                {overview.error
                  ? "Attention data is unavailable."
                  : "No items require attention in this range."}
              </DataTableEmptyState>
            )}
            {data && data.attention.length >= 10 && (
              <p className="m-0 mt-2 text-xs text-muted-foreground">
                Showing up to 10 items.
              </p>
            )}
          </AnalyticsPanel>
        </div>
        <KpiCards
          label="Payroll totals"
          variant="grouped"
          valueWeight="medium"
          pending={overview.loading || (canReadReports && summary.loading)}
          unavailable={Boolean(overview.error)}
          showCharts={false}
          className="sm:grid-cols-2 xl:grid-cols-4"
          metrics={[
            {
              label: "Approved net payroll",
              value: 0,
              formattedValue: data ? money(data.approvedNet) : "Unavailable",
              description: "Approved runs in reporting scope",
              icon: Banknote,
              iconClassName: "",
            },
            {
              label: "Deductions",
              value: 0,
              formattedValue: money(metric("Deductions")),
              description: "Approved runs in reporting scope",
              icon: Wallet,
              iconClassName: "",
            },
            {
              label: "Employees covered",
              value: 0,
              formattedValue: metric("Employees represented") ?? "Unavailable",
              description: "Unique employees in reporting scope",
              icon: ClipboardCheck,
              iconClassName: "",
            },
            {
              label: "Current discrepancies",
              value: data?.currentExceptions ?? 0,
              formattedValue: data
                ? String(data.currentExceptions)
                : "Unavailable",
              description: "Detected in reporting scope",
              icon: CircleAlert,
              iconClassName: "",
            },
          ]}
        />
        <section
          aria-label="Payroll analytics"
          className="grid min-w-0 items-stretch gap-4 lg:grid-cols-[3fr_2fr]"
        >
          <AnalyticsPanel title="Payroll by period" loading={overview.loading}>
            {data?.trend.length ? (
              <MonthlyComparison
                rows={data.trend.map((period) => ({
                  label: period.period,
                  first: Number(period.gross),
                  second: Number(period.deductions),
                  third: Number(period.net),
                }))}
                series={["Gross", "Deductions", "Net"]}
                variant="finance"
                formatValue={(value) => formatPayrollMoney(value.toFixed(2))}
                formatAxis={(value) =>
                  `₱${new Intl.NumberFormat("en-PH", { notation: "compact", maximumFractionDigits: 1 }).format(value)}`
                }
              />
            ) : (
              <DataTableEmptyState>
                {overview.error
                  ? "Payroll chart data is unavailable."
                  : "No approved payroll data in this range."}
              </DataTableEmptyState>
            )}
          </AnalyticsPanel>
          <AnalyticsPanel
            title="Disbursement status"
            loading={overview.loading}
          >
            <p className="m-0 mb-3 text-xs text-muted-foreground">
              Payout records by simulator outcome in the selected reporting
              scope. Records without a simulator outcome are shown as blocked;
              live provider settlement is not represented here.
            </p>
            {totalPayouts ? (
              <div className="grid items-center gap-5 @min-[350px]:grid-cols-[160px_minmax(0,1fr)]">
                <div className="relative justify-self-center">
                  <KpiDonutChart
                    size="dashboard"
                    segments={payouts}
                    label={`${totalPayouts} unique payout records`}
                  />
                  <span className="pointer-events-none absolute inset-0 grid place-content-center text-center text-xl font-semibold">
                    {totalPayouts}
                    <span className="text-xs font-normal text-muted-foreground">
                      payouts
                    </span>
                  </span>
                </div>
                <ul className="m-0 grid list-none gap-2.5 p-0 text-xs">
                  {payouts.map(({ label, value, color }) => (
                    <li key={label} className="flex items-center gap-2">
                      <span
                        aria-hidden
                        className="size-2 rounded-sm"
                        style={{ backgroundColor: color }}
                      />
                      <span className="flex-1">{label}</span>
                      <strong className="tabular-nums">{value}</strong>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <DataTableEmptyState>
                {overview.error
                  ? "Payout data is unavailable."
                  : "No payout records in this range."}
              </DataTableEmptyState>
            )}
          </AnalyticsPanel>
        </section>
      </div>
    </main>
  )
}
