"use client"

import { useState } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Pill } from "@/components/ui/pill"
import { Alert } from "@/components/ui/alert"
import { downloadAuthenticatedFile } from "@/features/auth/api/auth-api"
import { usePortalAccount } from "@/features/auth/providers/account-context"
import { canAccessRoute } from "@/features/workspaces/model/route-policy"
import { errorMessage } from "@/lib/error-message"
import { formatPayrollMoney as money } from "../model/money"
import { formatPayrollDate } from "../model/period-format"
import { AnalyticsPanel } from "./payroll-overview-page"

type Period = {
  id: string
  period: string
  gross: string
  deductions: string
  net: string
}
type Report = {
  metrics: { label: string; value: string }[]
  scope: { periods: number; from: string | null; to: string | null }
  trend?: Period[]
}

const compensationPath = "/module/payroll/compensation"
const rate = (part: string | undefined, gross: string | undefined) =>
  part && Number(gross) > 0
    ? `${((100 * Number(part)) / Number(gross)).toFixed(1)}% of gross`
    : undefined

export function PayrollCompensationOverviewContent({
  report,
  periods,
}: {
  report: Report
  periods: string
}) {
  const account = usePortalAccount()
  const [exporting, setExporting] = useState(false)
  const [error, setError] = useState("")
  const metrics = new Map(
    report.metrics.map(({ label, value }) => [label, value || undefined]),
  )
  const gross = metrics.get("Approved gross")
  const deductions = metrics.get("Deductions")
  const net = metrics.get("Approved net")
  const employees = metrics.get("Employees represented")
  const base = metrics.get("Recorded base compensation")
  const allowances = metrics.get("Recorded allowances")
  const trend = report.trend ?? []
  const periodCount = new Set(trend.map(({ period }) => period)).size
  const latest = trend.at(-1)
  const previous = trend.at(-2)
  const maxGross = Math.max(1, ...trend.map(({ gross }) => Number(gross)))
  const verifiedSplit =
    base &&
    allowances &&
    Number(gross) > 0 &&
    Math.round(Number(base) * 100) + Math.round(Number(allowances) * 100) ===
      Math.round(Number(gross) * 100)
  const cards = [
    {
      label: "Approved net",
      value: money(net),
      note: rate(net, gross),
      color: "text-[color:var(--portal-success)]",
    },
    {
      label: "Deductions",
      value: money(deductions),
      note: rate(deductions, gross),
      color: "text-[color:var(--portal-warning)]",
    },
    {
      label: "Employees represented",
      value: employees ?? "—",
      note: "Across approved runs",
    },
    {
      label: "Allowances",
      value: money(allowances),
      note: rate(allowances, gross),
      color: "text-[color:var(--portal-selected-text)]",
    },
  ]
  async function exportReport() {
    setExporting(true)
    setError("")
    try {
      await downloadAuthenticatedFile(
        `/api/payroll/reports/export?category=compensation&periods=${periods}&format=csv`,
        `converyn-payroll-compensation-latest-${periods}.csv`,
      )
    } catch (cause) {
      setError(errorMessage(cause, "Couldn't export the compensation report."))
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="mt-4 grid gap-3">
      <div className="grid gap-3 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <AnalyticsPanel title="Approved gross pay" loading={false}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="m-0 text-2xl font-medium tabular-nums">
              {money(gross)}
            </p>
            {latest && <Pill tone="success">Approved</Pill>}
          </div>
          <p className="mb-0 mt-2 text-xs text-muted-foreground">
            {report.scope.from &&
              report.scope.to &&
              `${formatPayrollDate(report.scope.from)} – ${formatPayrollDate(report.scope.to)} · `}
            {employees ?? "—"} employees · {periodCount} approved periods
          </p>
          {verifiedSplit && (
            <div className="mt-4 grid gap-2">
              <div
                className="flex h-2 overflow-hidden rounded-full"
                aria-hidden="true"
              >
                <span
                  className="bg-blue-500"
                  style={{ flexGrow: Number(base) }}
                />
                <span
                  className="bg-teal-500"
                  style={{ flexGrow: Number(allowances) }}
                />
              </div>
              <p className="m-0 text-xs text-muted-foreground">
                Base compensation {money(base)} · Allowances {money(allowances)}
              </p>
            </div>
          )}
          <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-border pt-3 text-xs">
            {[
              ["Gross", gross],
              ["Deductions", deductions],
              ["Net", net],
            ].map(([label, amount]) => (
              <div key={label}>
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="m-0 mt-1 font-semibold tabular-nums">
                  {money(amount)}
                </dd>
              </div>
            ))}
          </dl>
          <div className="mt-4 flex flex-wrap gap-2">
            {canAccessRoute(account, compensationPath) && (
              <Button asChild variant="brand" size="sm">
                <Link href={compensationPath}>View employee compensation</Link>
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              disabled={exporting || !latest}
              onClick={() => void exportReport()}
            >
              {exporting ? "Exporting…" : "Export report"}
            </Button>
          </div>
          {error && <Alert className="mt-3">{error}</Alert>}
        </AnalyticsPanel>
        <AnalyticsPanel title="What changed" loading={false}>
          {latest && previous ? (
            <dl className="m-0 grid gap-2 text-xs">
              <div>
                <dt className="font-semibold">Gross pay · {latest.period}</dt>
                <dd className="m-0 text-muted-foreground">
                  {money(latest.gross)} vs {money(previous.gross)} in{" "}
                  {previous.period}
                </dd>
              </div>
              <div className="border-t border-border pt-2">
                <dt className="font-semibold">Deductions · {latest.period}</dt>
                <dd className="m-0 text-muted-foreground">
                  {money(latest.deductions)} vs {money(previous.deductions)} in{" "}
                  {previous.period}
                </dd>
              </div>
              <div className="border-t border-border pt-2">
                <dt className="font-semibold">Approved periods</dt>
                <dd className="m-0 text-muted-foreground">
                  {[...new Set(trend.map(({ period }) => period))].join(", ")}
                </dd>
              </div>
            </dl>
          ) : (
            <p className="text-xs text-muted-foreground">
              {latest
                ? "A second approved period is needed for comparison."
                : "No approved periods in this scope."}
            </p>
          )}
        </AnalyticsPanel>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map((card) => (
          <AnalyticsPanel key={card.label} title={card.label} loading={false}>
            <p
              className={`m-0 text-xl font-medium tabular-nums ${card.color ?? ""}`}
            >
              {card.value}
            </p>
            {card.note && (
              <p className="mb-0 mt-1 text-xs text-muted-foreground">
                {card.note}
              </p>
            )}
          </AnalyticsPanel>
        ))}
      </div>
      <AnalyticsPanel title="Payroll composition by period" loading={false}>
        {trend.length ? (
          <div className="grid gap-3">
            <p className="m-0 text-xs text-muted-foreground">
              Net pay in teal · Deductions in gold · Bar length represents gross
              pay
            </p>
            {trend.map((period) => (
              <div key={period.id} className="grid gap-1 text-xs">
                <div className="flex justify-between gap-2">
                  <strong>{period.period}</strong>
                  <span className="text-muted-foreground">
                    Gross {money(period.gross)}
                  </span>
                </div>
                <div
                  className="flex h-3 overflow-hidden rounded-sm"
                  style={{
                    width: `${(Number(period.gross) / maxGross) * 100}%`,
                  }}
                  aria-hidden="true"
                >
                  <span
                    className="bg-teal-500"
                    style={{ flexGrow: Math.max(0, Number(period.net)) }}
                  />
                  <span
                    className="bg-amber-400"
                    style={{ flexGrow: Math.max(0, Number(period.deductions)) }}
                  />
                </div>
                <span className="text-muted-foreground">
                  Net {money(period.net)} · Deductions{" "}
                  {money(period.deductions)}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            No approved payroll data to chart.
          </p>
        )}
      </AnalyticsPanel>
      <AnalyticsPanel title="Period breakdown" loading={false}>
        {trend.length ? (
          <div className="overflow-x-auto">
            <table className="w-full whitespace-nowrap text-xs tabular-nums">
              <thead>
                <tr>
                  {[
                    "Period",
                    "Gross",
                    "Deductions",
                    "Net",
                    "Deduction rate",
                    "Net vs previous",
                  ].map((label, index) => (
                    <th
                      key={label}
                      scope="col"
                      className={`p-2 font-medium text-muted-foreground ${index ? "text-right" : "text-left"}`}
                    >
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {trend.map((period, index) => {
                  const earlier = trend[index - 1]
                  const delta = earlier
                    ? (Math.round(Number(period.net) * 100) -
                        Math.round(Number(earlier.net) * 100)) /
                      100
                    : null
                  return (
                    <tr key={period.id} className="border-t border-border">
                      <th scope="row" className="p-2 text-left font-medium">
                        {period.period}
                      </th>
                      {[
                        money(period.gross),
                        money(period.deductions),
                        money(period.net),
                        Number(period.gross) > 0
                          ? `${((100 * Number(period.deductions)) / Number(period.gross)).toFixed(2)}%`
                          : "—",
                        delta === null
                          ? "First period"
                          : `${delta > 0 ? "+" : ""}${money(delta.toFixed(2))}`,
                      ].map((value, column) => (
                        <td key={column} className="p-2 text-right">
                          {value}
                        </td>
                      ))}
                    </tr>
                  )
                })}
              </tbody>
              <tfoot>
                <tr className="border-t border-border font-semibold">
                  <th scope="row" className="p-2 text-left">
                    Total
                  </th>
                  {[
                    money(gross),
                    money(deductions),
                    money(net),
                    Number(gross) > 0 && deductions
                      ? `${((100 * Number(deductions)) / Number(gross)).toFixed(2)}%`
                      : "—",
                    "—",
                  ].map((value, column) => (
                    <td key={column} className="p-2 text-right">
                      {value}
                    </td>
                  ))}
                </tr>
              </tfoot>
            </table>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            No approved payroll data in this scope.
          </p>
        )}
      </AnalyticsPanel>
    </div>
  )
}
