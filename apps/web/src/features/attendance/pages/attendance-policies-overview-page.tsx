"use client"

import { DataTableEmptyState } from "@/components/ui/responsive-data-table"
import Link from "next/link"
import { Archive, CalendarDays, CheckCircle2, FileText } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  cellClass,
  FiguresRow,
  headCellClass,
  InlineBar,
  OverviewPanel,
  RowsSkeleton,
  paddedTableClass as tableClass,
} from "@/components/ui/overview-panel"
import { useAsyncResource } from "@/lib/use-async-resource"
import { attendancePolicies } from "../api/attendance-api"
import { AttendanceShell } from "../components/attendance-shell"
import { ResourceStatus } from "../components/attendance-shared"

export function AttendancePoliciesOverviewPage() {
  const result = useAsyncResource(attendancePolicies, [], {
    fallbackError: "Couldn't load policy summaries.",
  })
  const data = result.loading || result.error ? undefined : result.data
  const policies = data?.policies ?? []
  const totalPolicies = data?.summary.totalPolicies ?? 0
  const activePolicies = data?.summary.activePolicies ?? 0
  const archivedPolicies = data?.summary.archivedPolicies ?? 0
  const assignmentPeriods = data?.summary.assignmentPeriods ?? 0
  const withHistory = policies
    .filter((policy) => (policy._count?.assignments ?? 0) > 0)
    .sort(
      (a, b) =>
        (b._count?.assignments ?? 0) - (a._count?.assignments ?? 0) ||
        a.name.localeCompare(b.name),
    )
  const withoutHistory = policies
    .filter(
      (policy) => !policy.archivedAt && (policy._count?.assignments ?? 0) === 0,
    )
    .sort((a, b) => a.name.localeCompare(b.name))
  const maxAssignments = Math.max(
    1,
    ...withHistory.map((policy) => policy._count?.assignments ?? 0),
  )
  const unavailable = Boolean(result.error)
  const timeZones = [...new Set(policies.map((policy) => policy.timeZone))]

  return (
    <AttendanceShell
      tab="policies-overview"
      actions={
        <Button asChild variant="brandOutline" size="header">
          <Link href="/attendance/policies/management">Manage policies</Link>
        </Button>
      }
    >
      <ResourceStatus
        loading={false}
        error={result.error}
        retry={result.retry}
      />

      <FiguresRow
        label="Policy figures"
        variant="tiles"
        iconPosition="label"
        loading={result.loading}
        items={[
          {
            label: "Policies",
            description: "Total policies in the inventory",
            icon: FileText,
            value: unavailable ? "—" : String(totalPolicies),
          },
          {
            label: "Active",
            description: "Policies available for assignment",
            icon: CheckCircle2,
            value: unavailable ? "—" : String(activePolicies),
          },
          {
            label: "Archived",
            description: "Policies no longer active",
            icon: Archive,
            value: unavailable ? "—" : String(archivedPolicies),
          },
          {
            label: "Assignment periods",
            description: "Current, scheduled and ended assignments",
            icon: CalendarDays,
            value: unavailable ? "—" : String(assignmentPeriods),
          },
        ]}
      />

      <div className="mt-3 grid min-w-0 items-start gap-3 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <OverviewPanel
          title="Policy status"
          description="Share of policies in each state"
          variant="compact"
        >
          {result.loading ? (
            <RowsSkeleton rows={2} />
          ) : result.error ? (
            <p className="m-0 text-xs leading-5 text-[color:var(--portal-muted-foreground,#65718a)]">
              Policy summaries unavailable.
            </p>
          ) : totalPolicies === 0 ? (
            <DataTableEmptyState>No policies yet.</DataTableEmptyState>
          ) : (
            <table className={tableClass}>
              <thead>
                <tr>
                  <th className={headCellClass}>Status</th>
                  <th className="border-b border-[color:var(--portal-border,#e3e7ed)] pb-2 text-right text-[11px] font-medium text-[color:var(--portal-muted-foreground,#738096)]">
                    Policies
                  </th>
                  <th className="w-[45%] border-b border-[color:var(--portal-border,#e3e7ed)] pb-2 pl-5 text-left text-[11px] font-medium text-[color:var(--portal-muted-foreground,#738096)]">
                    Share
                  </th>
                </tr>
              </thead>
              <tbody>
                {[
                  { label: "Active", value: activePolicies },
                  { label: "Archived", value: archivedPolicies },
                ].map((status) => (
                  <tr key={status.label}>
                    <td
                      className={`${cellClass} font-medium text-[color:var(--portal-foreground,#182235)]`}
                    >
                      {status.label}
                    </td>
                    <td className={`${cellClass} text-right tabular-nums`}>
                      {status.value}
                    </td>
                    <td className={`${cellClass} pl-5`}>
                      <span className="flex items-center gap-3">
                        <InlineBar
                          value={status.value}
                          max={totalPolicies}
                          label={`${status.label}: ${status.value} policies`}
                          className="min-w-12 flex-1"
                        />
                        <span className="w-8 text-right text-[color:var(--portal-muted-foreground,#8a94a6)] tabular-nums">
                          {Math.round((status.value / totalPolicies) * 100)}%
                        </span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </OverviewPanel>
        <OverviewPanel title="Assignment coverage" variant="compact">
          <FiguresRow
            label="Assignment coverage figures"
            variant="tiles"
            tileSurface="background"
            columns={2}
            loading={result.loading}
            items={[
              {
                label: "Assignment periods",
                value: unavailable ? "—" : String(assignmentPeriods),
              },
              {
                label: "Policies with history",
                value: unavailable ? "—" : String(withHistory.length),
              },
              {
                label: "Active without history",
                value: unavailable ? "—" : String(withoutHistory.length),
              },
              {
                label: "Time zone",
                value:
                  unavailable || timeZones.length === 0
                    ? "—"
                    : timeZones.length === 1
                      ? timeZones[0]
                      : "Multiple",
              },
            ]}
          />
        </OverviewPanel>
      </div>

      <div className="mt-3 grid min-w-0 items-start gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <OverviewPanel
          title="Assignment history by policy"
          description="Policies ranked by current, scheduled, and ended assignment periods."
          variant="compact"

          action={
            <span className="text-xs text-muted-foreground">
              {withHistory.length} policies
            </span>
          }
        >
          <Button asChild variant="brandOutline" size="panel" className="mt-3">
            <Link href="/attendance/policies/management">
              Open policy management
            </Link>
          </Button>
          {result.loading ? (
            <div className="mt-4">
              <RowsSkeleton rows={5} />
            </div>
          ) : result.error ? (
            <p className="mt-4 mb-0 text-xs leading-5 text-[color:var(--portal-muted-foreground,#65718a)]">
              Assignment history unavailable.
            </p>
          ) : withHistory.length === 0 ? (
            <p className="mt-4 mb-0 text-xs text-[color:var(--portal-muted-foreground,#8a94a6)]">
              No assignment history among the latest policies.
            </p>
          ) : (
            <table className={`${tableClass} mt-4`}>
              <thead>
                <tr>
                  <th className={headCellClass}>Policy</th>
                  <th className="border-b border-[color:var(--portal-border,#e3e7ed)] pb-2 text-right text-[11px] font-medium text-[color:var(--portal-muted-foreground,#738096)]">
                    Periods
                  </th>
                  <th className="w-[45%] border-b border-[color:var(--portal-border,#e3e7ed)] pb-2 pl-5 text-left text-[11px] font-medium text-[color:var(--portal-muted-foreground,#738096)]">
                    Relative
                  </th>
                </tr>
              </thead>
              <tbody>
                {withHistory.slice(0, 8).map((policy) => {
                  const count = policy._count?.assignments ?? 0
                  return (
                    <tr key={policy.id}>
                      <td
                        className={`${cellClass} pr-3 font-medium text-[color:var(--portal-foreground,#182235)]`}
                      >
                        {policy.name}
                      </td>
                      <td className={`${cellClass} text-right tabular-nums`}>
                        {count}
                      </td>
                      <td className={`${cellClass} pl-5`}>
                        <InlineBar
                          value={count}
                          max={maxAssignments}
                          label={`${policy.name}: ${count} assignment periods`}
                        />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </OverviewPanel>

        <OverviewPanel
          title="Recent policy inventory"
          description="The latest eight policies and their assignment history."
          variant="compact"

          action={
            <span className="text-xs text-muted-foreground">
              {Math.min(policies.length, 8)} shown
            </span>
          }
        >
          {result.loading ? (
            <div className="mt-4">
              <RowsSkeleton rows={5} />
            </div>
          ) : result.error ? (
            <p className="mt-4 mb-0 text-xs leading-5 text-[color:var(--portal-muted-foreground,#65718a)]">
              Policy inventory unavailable.
            </p>
          ) : policies.length === 0 ? (
            <p className="mt-4 mb-0 text-xs text-[color:var(--portal-muted-foreground,#8a94a6)]">
              No policies. Open Management to create a policy.
            </p>
          ) : (
            <table className={`${tableClass} mt-4`}>
              <thead>
                <tr>
                  <th className={headCellClass}>Policy</th>
                  <th className="border-b border-[color:var(--portal-border,#e3e7ed)] pb-2 text-left text-[11px] font-medium text-[color:var(--portal-muted-foreground,#738096)] max-[560px]:hidden">
                    Time zone
                  </th>
                  <th className="border-b border-[color:var(--portal-border,#e3e7ed)] pb-2 text-right text-[11px] font-medium text-[color:var(--portal-muted-foreground,#738096)]">
                    History
                  </th>
                </tr>
              </thead>
              <tbody>
                {policies.slice(0, 8).map((policy) => (
                  <tr key={policy.id}>
                    <td className={`${cellClass} pr-3`}>
                      <span className="font-medium text-[color:var(--portal-foreground,#182235)]">
                        {policy.name}
                      </span>
                      <span className="ml-2 text-[11px] text-[color:var(--portal-muted-foreground,#8a94a6)]">
                        {policy.archivedAt ? "Archived" : "Active"}
                      </span>
                    </td>
                    <td
                      className={`${cellClass} text-[color:var(--portal-secondary-text,#3b4658)] max-[560px]:hidden`}
                    >
                      {policy.timeZone}
                    </td>
                    <td className={`${cellClass} text-right tabular-nums`}>
                      {policy._count?.assignments ?? 0}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </OverviewPanel>
      </div>

      <OverviewPanel
        title="Active policies without assignment history"
        description="Active policies with no recorded assignment periods."
        variant="compact"
        className="mt-3"
        action={
          data ? (
            <span className="text-xs text-muted-foreground">
              {withoutHistory.length} policies
            </span>
          ) : undefined
        }
      >
        {result.loading ? (
          <RowsSkeleton rows={3} />
        ) : result.error ? (
          <p className="m-0 text-xs leading-5 text-[color:var(--portal-muted-foreground,#65718a)]">
            Policy summaries unavailable.
          </p>
        ) : withoutHistory.length === 0 ? (
          <p className="m-0 text-xs text-[color:var(--portal-success,#25745b)]">
            No active policies without assignment history in this preview.
          </p>
        ) : (
          <dl className="m-0 grid gap-2 text-xs">
            {withoutHistory.map((policy) => (
              <div
                key={policy.id}
                className="flex gap-4 max-[560px]:flex-col max-[560px]:gap-0.5"
              >
                <dt className="w-48 shrink-0 text-[color:var(--portal-warning,#805316)]">
                  {policy.name}
                </dt>
                <dd className="m-0 text-[color:var(--portal-foreground,#182235)]">
                  No assignment history
                </dd>
              </div>
            ))}
          </dl>
        )}
      </OverviewPanel>
    </AttendanceShell>
  )
}
