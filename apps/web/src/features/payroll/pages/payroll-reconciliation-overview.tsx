"use client"

import Link from "next/link"
import { Eye } from "lucide-react"
import type { ReactNode } from "react"
import { PageHeader } from "@/components/layout/page-header"
import { contentClass } from "@/components/layout/styles"
import { Button } from "@/components/ui/button"
import { Pill } from "@/components/ui/pill"
import { SidePanelError } from "@/components/ui/side-panel"
import { apiRequest } from "@/features/auth/api/auth-api"
import { listPayrollRuns } from "../api/payroll-runs-api"
import { formatPayrollMoney } from "../model/money"
import { humanizeEnum } from "@/lib/format"
import { useAsyncResource } from "@/lib/use-async-resource"

const base = "/module/payroll/reconciliation"
const states = [
  { label: "Open", color: "var(--portal-danger, #e56369)", tone: "danger" },
  {
    label: "In review",
    color: "var(--portal-warning, #e6aa35)",
    tone: "warning",
  },
  {
    label: "Resolved",
    color: "var(--portal-success, #21ae88)",
    tone: "success",
  },
  { label: "Dismissed", color: "#8794aa", tone: "neutral" },
] as const

type Discrepancy = {
  subjectId: string
  payrollItemId: string
  employeeName?: string
  category: string
  lifecycle: string | null
  difference: string | null
  recurring?: boolean
  firstDetectedAt: string | null
}
type Result = {
  period: string
  status: string
  outstanding: string
  amounts: { approved: string; realPaid: string }
  preview?: { totalEmployees: number; attentionEmployees: number }
  employees: { total: number }
  exceptions: { rows: Discrepancy[]; total: number; pageSize: number }
}

function stateIndex(row: Discrepancy) {
  return row.lifecycle === "UNDER_REVIEW"
    ? 1
    : row.lifecycle === "RESOLVED"
      ? 2
      : row.lifecycle === "DISMISSED"
        ? 3
        : 0
}

function Panel({
  title,
  children,
  actions,
}: {
  title: string
  children: ReactNode
  actions?: ReactNode
}) {
  return (
    <section className="min-w-0 rounded-xl border border-border bg-card p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="m-0 text-sm font-semibold">{title}</h2>
        {actions}
      </div>
      {children}
    </section>
  )
}

export function PayrollReconciliationOverview() {
  const overview = useAsyncResource(
    async (signal) => {
      const runs = await listPayrollRuns({
        page: 1,
        status: "APPROVED",
        signal,
      })
      const results = await Promise.all(
        runs.rows
          .filter((run) => run.latestCalculation)
          .slice(0, 6)
          .map(async (run) => {
            const url = `/api/payroll/runs/${encodeURIComponent(run.id)}/reconciliation`
            const result = await apiRequest<Result>(url, { signal })
            const rows = [...result.exceptions.rows]
            for (
              let page = 2;
              page <=
              Math.ceil(result.exceptions.total / result.exceptions.pageSize);
              page++
            ) {
              const next = await apiRequest<Result>(
                `${url}?exceptionPage=${page}`,
                { signal },
              )
              rows.push(...next.exceptions.rows)
            }
            return { run, result, rows }
          }),
      )
      return { runs: results, loadedAt: Date.now() }
    },
    [],
    { fallbackError: "Couldn't load reconciliation overview." },
  )
  const runs = overview.data?.runs ?? []
  const loadedAt = overview.data?.loadedAt
  const current = runs[0]
  const rows = runs
    .flatMap(({ run, result, rows }) =>
      rows.map((row) => ({
        ...row,
        period: result.period,
        runId: run.id,
      })),
    )
    .sort((a, b) =>
      (b.firstDetectedAt ?? "").localeCompare(a.firstDetectedAt ?? ""),
    )
  const counts = states.map(
    (_, index) => rows.filter((row) => stateIndex(row) === index).length,
  )
  const active = rows.filter((row) => stateIndex(row) < 2)
  const periods = [...new Set(runs.map(({ result }) => result.period))]
    .reverse()
    .map((period) => ({
      period,
      rows: rows.filter((row) => row.period === period),
    }))
  const max = Math.max(1, ...periods.map((period) => period.rows.length))
  let cursor = 0
  const segments = states.map((state, index) => {
    const start = cursor
    cursor += rows.length ? ((counts[index] ?? 0) / rows.length) * 100 : 0
    return `${state.color} ${start}% ${cursor}%`
  })
  const exceptionHref = (id: string) =>
    `${base}/exceptions?run=${encodeURIComponent(id)}`
  return (
    <main className={`${contentClass} p-[clamp(16px,2.1vw,32px)]`}>
      <PageHeader
        title="Reconciliation Overview"
        description="Track approved payroll, settlement evidence, and exceptions across recent runs."
      />
      <div className="mt-4 grid gap-3">
        {overview.loading ? (
          <p role="status" className="text-sm text-muted-foreground">
            Loading reconciliation…
          </p>
        ) : overview.error ? (
          <SidePanelError message={overview.error} onRetry={overview.retry} />
        ) : !current ? (
          <Panel title="Current reconciliation run">
            <p className="text-sm text-muted-foreground">
              No approved payroll runs yet.
            </p>
          </Panel>
        ) : (
          <>
            <div className="grid gap-3 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
              <Panel
                title="Current reconciliation run"
                actions={
                  <Pill
                    tone={
                      current.result.status === "MATCHED"
                        ? "success"
                        : "warning"
                    }
                  >
                    {humanizeEnum(current.result.status)}
                  </Pill>
                }
              >
                <p className="m-0 text-lg font-semibold">
                  {current.result.period}
                  {current.run.reference && ` · ${current.run.reference}`}
                </p>
                <p className="mb-4 mt-1 text-xs text-muted-foreground">
                  Revision {current.run.latestCalculation?.revision} ·{" "}
                  {current.result.preview?.totalEmployees ??
                    current.result.employees.total}{" "}
                  employees
                </p>
                <dl className="grid grid-cols-2 gap-3 border-t border-border pt-3 md:grid-cols-4">
                  <div>
                    <dt className="text-xs text-muted-foreground">
                      Expected net
                    </dt>
                    <dd className="m-0 font-medium">
                      {formatPayrollMoney(current.result.amounts.approved)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">
                      Verified settlements
                    </dt>
                    <dd className="m-0 font-medium">
                      {formatPayrollMoney(current.result.amounts.realPaid)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">
                      Outstanding
                    </dt>
                    <dd className="m-0 font-medium">
                      {formatPayrollMoney(current.result.outstanding)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">
                      Employees affected
                    </dt>
                    <dd className="m-0 font-medium">
                      {current.result.preview?.attentionEmployees ?? "—"}
                    </dd>
                  </div>
                </dl>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button asChild variant="brand" size="sm">
                    <Link href={exceptionHref(current.run.id)}>
                      Review discrepancies
                    </Link>
                  </Button>
                  <Button asChild variant="outline" size="sm">
                    <Link
                      href={`${base}/employees?run=${encodeURIComponent(current.run.id)}`}
                    >
                      View employees
                    </Link>
                  </Button>
                </div>
              </Panel>
              <Panel
                title="Needs attention"
                actions={
                  <span className="text-xs text-muted-foreground">
                    {active.length} items
                  </span>
                }
              >
                {active.length ? (
                  <ul className="m-0 list-none divide-y divide-border p-0">
                    {active.slice(0, 3).map((row) => (
                      <li
                        key={`${row.runId}:${row.category}:${row.subjectId}`}
                        className="flex items-center gap-2 py-2.5"
                      >
                        <Pill tone={states[stateIndex(row)]!.tone}>
                          {states[stateIndex(row)]!.label}
                        </Pill>
                        <div className="min-w-0 flex-1 text-xs">
                          <p className="m-0 font-semibold">
                            {humanizeEnum(row.category)}
                          </p>
                          <p className="m-0 text-muted-foreground">
                            {row.period}
                          </p>
                        </div>
                        <Button asChild variant="brand" size="sm">
                          <Link href={exceptionHref(row.runId)}>Review</Link>
                        </Button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    No open exceptions in the displayed runs.
                  </p>
                )}
              </Panel>
            </div>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {[
                ["Current discrepancies", counts[0]],
                ["Open reviews", counts[1]],
                ["Resolved", counts[2]],
                ["Recurring", rows.filter((row) => row.recurring).length],
              ].map(([label, count]) => (
                <Panel key={label} title={String(label)}>
                  <p className="m-0 text-2xl font-medium tabular-nums">
                    {count}
                  </p>
                </Panel>
              ))}
            </div>
            <div className="grid gap-3 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
              <Panel title="Discrepancies by period">
                <div className="flex min-h-36 items-end gap-2 border-b border-border pb-2">
                  {periods.map(({ period, rows }) => (
                    <div
                      key={period}
                      className="grid min-w-0 flex-1 justify-items-center gap-2 text-center text-[11px] text-muted-foreground"
                    >
                      <div
                        className="flex w-8 flex-col-reverse overflow-hidden rounded-t"
                        role="img"
                        aria-label={`${period}: ${rows.length} discrepancies`}
                      >
                        {states.map((state, index) => (
                          <span
                            key={state.label}
                            style={{
                              backgroundColor: state.color,
                              height:
                                (100 *
                                  rows.filter(
                                    (row) => stateIndex(row) === index,
                                  ).length) /
                                max,
                            }}
                          />
                        ))}
                      </div>
                      <span>{period}</span>
                    </div>
                  ))}
                </div>
              </Panel>
              <Panel title="Resolution status">
                <p className="mb-3 mt-0 text-xs text-muted-foreground">
                  Counts exceptions by review status. Newly detected exceptions
                  count as Open until review starts.
                </p>
                <div className="flex flex-wrap items-center gap-4">
                  <div
                    className="grid size-24 shrink-0 place-items-center rounded-full"
                    style={{
                      background: rows.length
                        ? `conic-gradient(${segments.join(", ")})`
                        : "var(--portal-border, #8794aa)",
                    }}
                  >
                    <span className="grid size-[74px] place-items-center rounded-full bg-card text-lg font-semibold">
                      {rows.length}
                    </span>
                  </div>
                  <ul className="m-0 grid min-w-32 flex-1 list-none gap-2 p-0 text-xs">
                    {states.map((state, index) => (
                      <li key={state.label} className="flex items-center gap-2">
                        <span
                          className="size-2 rounded-full"
                          style={{ backgroundColor: state.color }}
                        />
                        <span className="flex-1">{state.label}</span>
                        <strong>{counts[index]}</strong>
                      </li>
                    ))}
                  </ul>
                </div>
              </Panel>
            </div>
            <Panel
              title="Recent discrepancies"
              actions={
                <Button asChild variant="brand" size="sm">
                  <Link href={exceptionHref(current.run.id)}>
                    View exceptions
                  </Link>
                </Button>
              }
            >
              {rows.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="text-muted-foreground">
                      <tr>
                        {[
                          "Employee",
                          "Period",
                          "Type",
                          "Variance",
                          "Status",
                          "Age",
                          "Action",
                        ].map((label) => (
                          <th
                            key={label}
                            scope="col"
                            className="px-2 py-2 font-medium"
                          >
                            {label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.slice(0, 6).map((row) => {
                        const state = states[stateIndex(row)]!
                        const age =
                          row.firstDetectedAt && loadedAt !== undefined
                            ? Math.max(
                                0,
                                Math.floor(
                                  (loadedAt - Date.parse(row.firstDetectedAt)) /
                                    86_400_000,
                                ),
                              )
                            : null
                        return (
                          <tr
                            key={`${row.runId}:${row.category}:${row.subjectId}`}
                            className="border-t border-border"
                          >
                            <td className="px-2 py-2">
                              {row.employeeName ?? "—"}
                            </td>
                            <td className="px-2 py-2">{row.period}</td>
                            <td className="px-2 py-2">
                              {humanizeEnum(row.category)}
                            </td>
                            <td className="px-2 py-2 tabular-nums">
                              {row.difference === null
                                ? "—"
                                : formatPayrollMoney(row.difference)}
                            </td>
                            <td className="px-2 py-2">
                              <Pill tone={state.tone}>{state.label}</Pill>
                            </td>
                            <td className="px-2 py-2">
                              {age === null ? "—" : `${age}d`}
                            </td>
                            <td className="px-2 py-2">
                              <Button asChild variant="rowAction" size={null}>
                                <Link
                                  href={exceptionHref(row.runId)}
                                  aria-label={`View ${humanizeEnum(row.category)} for ${row.employeeName ?? row.period}`}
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
                <p className="text-sm text-muted-foreground">
                  No discrepancies in the displayed runs.
                </p>
              )}
            </Panel>
          </>
        )}
      </div>
    </main>
  )
}
