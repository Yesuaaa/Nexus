"use client"

import Link from "next/link"
import { Eye } from "lucide-react"
import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Pill } from "@/components/ui/pill"
import { SidePanelError } from "@/components/ui/side-panel"
import { apiRequest } from "@/features/auth/api/auth-api"
import { useAsyncResource } from "@/lib/use-async-resource"
import { formatPayrollMoney } from "../model/money"
import { formatPayrollDate } from "../model/period-format"
import { AnalyticsPanel } from "./payroll-overview-page"

const batches = "/module/payroll/disbursements/batches"
const statuses = [
  {
    id: "SUCCEEDED",
    label: "Simulated confirmed",
    tone: "success",
    color: "#26b99f",
  },
  { id: "BLOCKED", label: "Blocked", tone: "neutral", color: "#75859c" },
  { id: "FAILED", label: "Failed", tone: "danger", color: "#f47178" },
  { id: "PENDING", label: "Pending", tone: "warning", color: "#efb735" },
  {
    id: "NO_PAYMENT",
    label: "No payment required",
    tone: "neutral",
    color: "#a2afc3",
  },
] as const
type Report = {
  rows: { id: string; targetId: string; status: string; cells: string[] }[]
  total: number
  pageSize: number
  scope: { periods: number; from: string | null; to: string | null }
}

export function PayrollDisbursementsOverviewContent() {
  const report = useAsyncResource(
    async (signal) => {
      const path = "/api/payroll/reports?category=disbursements&periods=6&page="
      const first = await apiRequest<Report>(path + "1", { signal })
      const rows = [...first.rows]
      for (
        let page = 2;
        page <= Math.ceil(first.total / first.pageSize);
        page++
      )
        rows.push(...(await apiRequest<Report>(path + page, { signal })).rows)
      return { ...first, rows }
    },
    [],
    { fallbackError: "Couldn't load disbursement records." },
  )
  if (report.error)
    return <SidePanelError message={report.error} onRetry={report.retry} />
  if (!report.data)
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Loading disbursements…
      </p>
    )

  const { rows, scope } = report.data
  const count = (id: string, list = rows) =>
    list.filter((row) => row.status === id).length
  const attention = rows.filter((row) =>
    ["BLOCKED", "FAILED", "PENDING"].includes(row.status),
  )
  const periods = [...new Set(rows.map((row) => row.cells[0]))].reverse()
  const periodRows = periods.map((period) => ({
    period,
    records: rows.filter((row) => row.cells[0] === period),
  }))
  const max = Math.max(1, ...periodRows.map(({ records }) => records.length))
  let position = 0
  const segments = statuses.map(({ id, color }) => {
    const start = position
    position += rows.length ? (count(id) / rows.length) * 100 : 0
    return `${color} ${start}% ${position}%`
  })
  const batchHref = (id: string) => `${batches}?batch=${encodeURIComponent(id)}`
  return (
    <div className="mt-4 grid gap-3">
      <div className="grid gap-3 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <AnalyticsPanel title="Payout health" loading={false}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="m-0 text-lg font-semibold">
              {rows.length} payout records
            </p>
            <Pill tone="warning">{attention.length} need attention</Pill>
          </div>
          {scope.from && scope.to && (
            <p className="mb-0 mt-1.5 text-xs text-muted-foreground">
              {formatPayrollDate(scope.from)} – {formatPayrollDate(scope.to)} ·{" "}
              {scope.periods} periods
            </p>
          )}
          {count("SUCCEEDED") > 0 && (
            <Alert
              variant="info"
              className="mt-4 rounded-lg border border-border bg-muted/40 px-3 py-2.5"
            >
              Confirmed results in this report are local simulations.
            </Alert>
          )}
          <div
            className="mb-3 mt-4 flex h-2 overflow-hidden rounded-full bg-muted"
            aria-hidden="true"
          >
            {statuses.map((status) => (
              <span
                key={status.id}
                style={{
                  backgroundColor: status.color,
                  flexGrow: count(status.id),
                }}
              />
            ))}
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
            {statuses.map((status) => (
              <span
                key={status.id}
                className="inline-flex items-center gap-1.5"
              >
                <span
                  className="size-2 rounded-full"
                  style={{ backgroundColor: status.color }}
                />
                {status.label} {count(status.id)}
              </span>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap gap-2 border-t border-border pt-3">
            <Button asChild variant="brand" size="sm">
              <a href="#payouts-needing-action">
                Review payouts needing action
              </a>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href={batches}>View batches</Link>
            </Button>
          </div>
        </AnalyticsPanel>
        <AnalyticsPanel title="Needs attention" loading={false}>
          {attention.length ? (
            <ul className="m-0 list-none divide-y divide-border p-0">
              {statuses
                .filter((status) => count(status.id, attention))
                .map((status) => (
                  <li
                    key={status.id}
                    className="flex items-center justify-between gap-2 py-2.5 text-xs"
                  >
                    <Pill tone={status.tone}>{status.label}</Pill>
                    <span className="flex-1">
                      {count(status.id, attention)} payouts
                    </span>
                    <Button asChild variant="brand" size="sm">
                      <a href="#payouts-needing-action">Review</a>
                    </Button>
                  </li>
                ))}
            </ul>
          ) : (
            <p className="text-xs text-muted-foreground">
              No payouts need attention in this reporting scope.
            </p>
          )}
        </AnalyticsPanel>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {(
          [
            ["Payout records", rows.length],
            ["Simulated confirmed", count("SUCCEEDED")],
            ["Failed", count("FAILED")],
            ["Blocked", count("BLOCKED")],
          ] as const
        ).map(([label, value]) => (
          <AnalyticsPanel key={label} title={label} loading={false}>
            <p className="m-0 text-2xl font-medium tabular-nums">{value}</p>
          </AnalyticsPanel>
        ))}
      </div>
      <div className="grid gap-3 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <AnalyticsPanel title="Payouts by period" loading={false}>
          {periodRows.length ? (
            <div className="flex min-h-36 items-end gap-2 border-b border-border pb-2">
              {periodRows.map(({ period, records }) => (
                <div
                  key={period}
                  className="grid min-w-0 flex-1 justify-items-center gap-2 text-center text-[11px] text-muted-foreground"
                >
                  <div
                    className="flex w-8 flex-col-reverse overflow-hidden rounded-t"
                    role="img"
                    aria-label={`${period}: ${statuses.map(({ id, label }) => `${label} ${count(id, records)}`).join(", ")}`}
                  >
                    {statuses.map(({ id, color }) => (
                      <span
                        key={id}
                        style={{
                          backgroundColor: color,
                          height: (100 * count(id, records)) / max,
                        }}
                      />
                    ))}
                  </div>
                  {period}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              No payout records to chart.
            </p>
          )}
        </AnalyticsPanel>
        <AnalyticsPanel title="Status breakdown" loading={false}>
          <div className="flex flex-wrap items-center gap-4">
            <div
              aria-hidden="true"
              className="grid size-24 shrink-0 place-items-center rounded-full"
              style={{
                background: rows.length
                  ? `conic-gradient(${segments.join(", ")})`
                  : "#8794aa",
              }}
            >
              <span className="grid size-[74px] place-items-center rounded-full bg-card text-lg font-semibold">
                {rows.length}
              </span>
            </div>
            <ul className="m-0 grid flex-1 list-none gap-2 p-0 text-xs">
              {statuses.map(({ id, color, label }) => (
                <li key={id} className="flex items-center gap-2">
                  <span
                    className="size-2 rounded-full"
                    style={{ backgroundColor: color }}
                  />
                  <span className="flex-1">{label}</span>
                  <strong>{count(id)}</strong>
                </li>
              ))}
            </ul>
          </div>
        </AnalyticsPanel>
      </div>
      <div id="payouts-needing-action" className="scroll-mt-4">
        <AnalyticsPanel title="Payouts needing action" loading={false}>
          <div className="mb-3 flex justify-end">
            <Button asChild variant="brand" size="sm">
              <Link href={batches}>View all batches</Link>
            </Button>
          </div>
          {attention.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr>
                    {[
                      "Employee ID",
                      "Period",
                      "Amount",
                      "Status",
                      "Recorded",
                      "Action",
                    ].map((label) => (
                      <th
                        key={label}
                        scope="col"
                        className="px-2 py-2 font-medium text-muted-foreground"
                      >
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {attention.slice(0, 10).map((row) => {
                    const [period, employee, amount, , , recorded] = row.cells
                    const status = statuses.find(({ id }) => id === row.status)!
                    return (
                      <tr key={row.id} className="border-t border-border">
                        <td className="p-2">{employee}</td>
                        <td className="p-2">{period}</td>
                        <td className="p-2 tabular-nums">
                          {formatPayrollMoney(amount ?? null)}
                        </td>
                        <td className="p-2">
                          <Pill tone={status.tone}>{status.label}</Pill>
                        </td>
                        <td className="p-2">
                          {recorded ? formatPayrollDate(recorded) : "—"}
                        </td>
                        <td className="p-2">
                          <Button asChild variant="rowAction" size={null}>
                            <Link
                              href={batchHref(row.targetId)}
                              aria-label={`View payout batch for ${employee}`}
                            >
                              <Eye size={15} aria-hidden="true" />
                            </Link>
                          </Button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              No payout records need action.
            </p>
          )}
        </AnalyticsPanel>
      </div>
    </div>
  )
}
