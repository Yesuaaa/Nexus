"use client"

import { DataTableEmptyState } from "@/components/ui/responsive-data-table"
import { PageHeader } from "@/components/layout/page-header"
import { PageHeaderLink } from "@/components/layout/page-header-link"
import { contentClass } from "@/components/layout/styles"
import { Alert } from "@/components/ui/alert"
import { CompositionBar } from "@/components/ui/overview-charts"
import { Pill } from "@/components/ui/pill"
import { Skeleton } from "@/components/ui/skeleton"
import {
  cellClass,
  FiguresRow,
  headCellClass,
  InlineBar,
  OverviewPanel,
  RowsSkeleton,
  Section,
  paddedTableClass as tableClass,
} from "@/components/ui/overview-panel"
import { useDatePreferences } from "@/features/settings/providers/preferences-provider"
import { cn } from "@/lib/utils"
import { useDepartments } from "../hooks/use-departments"

export function DepartmentOverviewPage() {
  const { formatDate } = useDatePreferences()
  const list = useDepartments()
  const { departments, error, retry } = list
  const loading = list.loading && !list.data
  const count = departments.length
  const employees = departments.reduce((sum, d) => sum + d.memberCount, 0)
  const teams = departments.reduce((sum, d) => sum + (d.teamCount ?? 0), 0)
  const byName = [...departments].sort((a, b) => a.name.localeCompare(b.name))
  const withoutHead = byName.filter((d) => !d.head)
  const withoutEmployees = byName.filter((d) => d.memberCount === 0)
  const withoutServices = byName.filter((d) => (d.serviceCount ?? 0) === 0)
  const bySize = [...departments].sort(
    (a, b) => b.memberCount - a.memberCount || a.name.localeCompare(b.name),
  )
  const gaps = [
    ["Without a head", withoutHead],
    ["No employees", withoutEmployees],
    ["No services", withoutServices],
  ] as const

  return (
    <main
      className={cn(contentClass, "p-[clamp(16px,2.1vw,32px)]")}
      aria-label="Department overview"
    >
      <PageHeader
        title="Department Overview"
        description="Staffing, leadership, and coverage for every department."
        actions={
          <PageHeaderLink href="/departments">
            Manage departments
          </PageHeaderLink>
        }
      />
      {error && !count && (
        <Alert className="mt-[18px]">
          {error}{" "}
          <button
            type="button"
            className="cursor-pointer font-semibold underline"
            onClick={retry}
          >
            Try again
          </button>
        </Alert>
      )}
      <div className="my-4 grid gap-3 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <OverviewPanel title="Leadership health" variant="compact">
          {loading ? (
            <Skeleton className="h-24 w-full" />
          ) : error && !count ? (
            <p className="m-0 text-xs text-muted-foreground">
              Department counts are unavailable.
            </p>
          ) : (
            <div className="grid gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="m-0 text-lg font-semibold">{count} departments</p>
                <Pill tone={withoutHead.length ? "warning" : "neutral"}>
                  {withoutHead.length} without a head
                </Pill>
              </div>
              <p className="m-0 text-xs text-muted-foreground">
                {count - withoutEmployees.length} staffed · {employees}{" "}
                employees · {teams} teams
              </p>
              <CompositionBar
                label="Department leadership coverage"
                segments={[
                  {
                    id: "assigned",
                    label: "With a head",
                    value: count - withoutHead.length,
                    color: "var(--portal-chart-success, #29906b)",
                  },
                  {
                    id: "unassigned",
                    label: "Without a head",
                    value: withoutHead.length,
                    color: "var(--portal-chart-warning, #d69a24)",
                  },
                ]}
              />
            </div>
          )}
        </OverviewPanel>
        <OverviewPanel title="Needs attention" variant="compact">
          {loading ? (
            <RowsSkeleton rows={3} />
          ) : error && !count ? (
            <p className="m-0 text-xs text-muted-foreground">
              Department counts are unavailable.
            </p>
          ) : (
            <ul className="m-0 list-none divide-y divide-border p-0">
              {gaps.map(([label, entries]) => (
                <li
                  key={label}
                  className="flex items-center justify-between gap-3 py-2 text-xs"
                >
                  <Pill tone={entries.length ? "warning" : "neutral"}>
                    {label}
                  </Pill>
                  <span className="font-medium tabular-nums">
                    {entries.length}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </OverviewPanel>
      </div>
      <FiguresRow
        label="Department figures"
        variant="tiles"
        loading={loading}
        items={[
          { label: "Departments", value: String(count) },
          { label: "Employees", value: String(employees) },
          { label: "Teams", value: String(teams) },
          {
            label: "With a head",
            value: `${count - withoutHead.length}/${count}`,
            note: withoutHead.length
              ? `${withoutHead.length} without a head`
              : undefined,
            tone: withoutHead.length ? "warning" : undefined,
          },
        ]}
      />

      <Section title="Departments" aside="By headcount" className="mt-7">
        {loading ? (
          <RowsSkeleton rows={5} />
        ) : count ? (
          <table className={tableClass}>
            <thead>
              <tr>
                <th className={headCellClass}>Department</th>
                <th className={cn(headCellClass, "max-[640px]:hidden")}>
                  Head
                </th>
                <th className={cn(headCellClass, "w-[28%] pl-4")}>Employees</th>
                <th
                  className={cn(headCellClass, "text-right max-[640px]:hidden")}
                >
                  Teams
                </th>
                <th
                  className={cn(headCellClass, "text-right max-[640px]:hidden")}
                >
                  Services
                </th>
                <th
                  className={cn(
                    headCellClass,
                    "pl-6 text-right max-[1024px]:hidden",
                  )}
                >
                  Created
                </th>
              </tr>
            </thead>
            <tbody>
              {bySize.map((department) => {
                const pct =
                  employees > 0
                    ? Math.round((department.memberCount / employees) * 100)
                    : 0
                return (
                  <tr key={department.id}>
                    <td className={cn(cellClass, "pr-3")}>
                      <span className="font-medium text-[color:var(--portal-foreground,#182235)]">
                        {department.name}
                      </span>
                      {department.code && (
                        <span className="ml-2 text-[11px] text-[color:var(--portal-muted-foreground,#8a94a6)]">
                          {department.code}
                        </span>
                      )}
                    </td>
                    <td className={cn(cellClass, "pr-3 max-[640px]:hidden")}>
                      {department.head ? (
                        <span className="text-[color:var(--portal-secondary-text,#3b4658)]">
                          {department.head.fullName || department.head.email}
                        </span>
                      ) : (
                        <span className="text-[color:var(--portal-warning,#a45b12)]">
                          No head
                        </span>
                      )}
                    </td>
                    <td className={cn(cellClass, "pl-4")}>
                      <span className="flex items-center gap-3">
                        <span className="w-6 text-right font-medium text-[color:var(--portal-foreground,#182235)] tabular-nums">
                          {department.memberCount}
                        </span>
                        <InlineBar
                          value={department.memberCount}
                          max={employees}
                          label={`${department.name}: ${pct}% of employees`}
                          className="min-w-12 flex-1"
                        />
                        <span className="w-8 text-right text-[color:var(--portal-muted-foreground,#8a94a6)] tabular-nums">
                          {pct}%
                        </span>
                      </span>
                    </td>
                    <td
                      className={cn(
                        cellClass,
                        "text-right text-[color:var(--portal-secondary-text,#3b4658)] tabular-nums max-[640px]:hidden",
                      )}
                    >
                      {department.teamCount ?? 0}
                    </td>
                    <td
                      className={cn(
                        cellClass,
                        "text-right tabular-nums max-[640px]:hidden",
                        (department.serviceCount ?? 0) === 0
                          ? "text-[color:var(--portal-warning,#a45b12)]"
                          : "text-[color:var(--portal-secondary-text,#3b4658)]",
                      )}
                    >
                      {department.serviceCount ?? 0}
                    </td>
                    <td
                      className={cn(
                        cellClass,
                        "pl-6 text-right whitespace-nowrap text-[color:var(--portal-muted-foreground,#8a94a6)] max-[1024px]:hidden",
                      )}
                    >
                      {formatDate(department.createdAt)}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        ) : (
          <DataTableEmptyState>No departments yet.</DataTableEmptyState>
        )}
      </Section>

      {!loading && count > 0 && (
        <OverviewPanel
          title="Department gaps"
          variant="compact"
          className="mt-4"
        >
          {gaps.some(([, items]) => items.length) ? (
            <dl className="m-0 grid divide-y divide-border text-xs">
              {gaps
                .filter(([, items]) => items.length)
                .map(([label, items]) => (
                  <div
                    key={label}
                    className="grid gap-2 py-3 first:pt-0 last:pb-0 sm:grid-cols-[minmax(9rem,auto)_1fr] sm:gap-4"
                  >
                    <dt className="flex items-start gap-2 font-medium">
                      {label} <Pill tone="warning">{items.length}</Pill>
                    </dt>
                    <dd className="m-0">
                      <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
                        {items.map((department) => (
                          <li key={department.id}>
                            <Pill tone="neutral">{department.name}</Pill>
                          </li>
                        ))}
                      </ul>
                    </dd>
                  </div>
                ))}
            </dl>
          ) : (
            <p className="m-0 text-xs text-[color:var(--portal-secondary-text,#3b4658)]">
              None. Every department has a head, employees, and services.
            </p>
          )}
        </OverviewPanel>
      )}
    </main>
  )
}
