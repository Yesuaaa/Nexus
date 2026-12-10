"use client"

import Link from "next/link"
import { useState } from "react"
import {
  CheckCircle2,
  Clock3,
  Hourglass,
  UserRound,
  UsersRound,
  XCircle,
} from "lucide-react"
import { ManagementViewToggle } from "@/components/layout/management-view-toggle"
import { Button } from "@/components/ui/button"
import {
  FiguresRow,
  InlineBar,
  OverviewPanel,
  RowsSkeleton,
} from "@/components/ui/overview-panel"
import { Pill } from "@/components/ui/pill"
import { ApiError } from "@/features/auth/api/auth-api"
import { usePortalAccount } from "@/features/auth/providers/account-context"
import {
  canAccessPersonalAttendance,
  canManageAttendance,
  canUseAdminPage,
} from "@/features/auth/model/permissions"
import { errorMessage } from "@/lib/error-message"
import { humanizeEnum } from "@/lib/format"
import { useAsyncResource } from "@/lib/use-async-resource"
import { attendanceRequestSummary } from "../api/attendance-api"
import { leaveOverview, type LeaveStatus } from "@/features/leave/api/leave-api"
import { AttendanceShell } from "../components/attendance-shell"
import { ResourceStatus } from "../components/attendance-shared"

function useRequestSummary<T>(
  load: (signal: AbortSignal) => Promise<T>,
  fallbackError: string,
  enabled = true,
) {
  const resource = useAsyncResource(
    async (signal) => {
      try {
        return { data: await load(signal) }
      } catch (error) {
        if (
          error instanceof ApiError &&
          (error.status === 401 || error.status === 403)
        )
          return { denial: errorMessage(error, fallbackError) }
        throw error
      }
    },
    [],
    { fallbackError, enabled },
  )
  const current = resource.loading || resource.error ? undefined : resource.data
  return { ...resource, data: current?.data, denial: current?.denial }
}

export function AttendanceRequestsOverviewPage() {
  const account = usePortalAccount()
  const manager =
    canManageAttendance(account) &&
    canUseAdminPage(account, "workforce-requests", "read")
  const selfService = canAccessPersonalAttendance(account)
  const [mine, setMine] = useState(!manager)
  const scope = manager && (!selfService || !mine) ? "team" : "mine"

  return (
    <AttendanceShell tab="requests-overview">
      {manager && selfService && (
        <div className="mb-4 flex flex-wrap justify-end">
          <ManagementViewToggle
            active={mine}
            onChange={setMine}
            ariaLabel="Request summary view"
            views={[
              {
                value: false,
                label:
                  account.role !== "STAFF"
                    ? "Organization requests"
                    : "Department requests",
                icon: UsersRound,
              },
              { value: true, label: "My requests", icon: UserRound },
            ]}
          />
        </div>
      )}
      {/* Revisiting a scope requires a fresh authorization check. */}
      <RequestSummaries
        key={JSON.stringify([
          account.id,
          account.role,
          account.headOf?.id,
          scope,
        ])}
        scope={scope}
        showLeave={
          scope === "mine" || canUseAdminPage(account, "leave", "read")
        }
      />
    </AttendanceShell>
  )
}

function RequestSummaries({
  scope,
  showLeave,
}: {
  scope: "mine" | "team"
  showLeave: boolean
}) {
  const result = useRequestSummary(
    (signal) => attendanceRequestSummary(scope, signal),
    "Couldn't load request summaries.",
  )
  const leaveResult = useRequestSummary(
    (signal) => leaveOverview(scope, signal),
    "Couldn't load leave request summaries.",
    showLeave,
  )
  const denial = result.denial || leaveResult.denial
  const error = denial || result.error || leaveResult.error
  const loading = !error && (result.loading || leaveResult.loading)
  const data = denial ? undefined : result.data
  const leaveData = denial ? undefined : leaveResult.data
  const complete = Boolean(data && (leaveData || !showLeave))
  const groups = data?.groups ?? []
  const leaveGroups = leaveData?.groups ?? []
  const leaveCounts: Record<LeaveStatus, number> = {
    SUBMITTED: 0,
    VERIFIED: 0,
    APPROVED: 0,
    REJECTED: 0,
    CANCELLED: 0,
    REVERSED: 0,
  }
  for (const { status, count } of leaveGroups) leaveCounts[status] += count
  const leaveRows = Object.entries(leaveCounts).filter(([, count]) => count > 0)
  const leaveCount = leaveRows.reduce((sum, [, count]) => sum + count, 0)
  const requestCounts = {
    PENDING: leaveCounts.SUBMITTED,
    VERIFIED: leaveCounts.VERIFIED,
    APPROVED: leaveCounts.APPROVED,
    REJECTED: leaveCounts.REJECTED,
    CANCELLED: leaveCounts.CANCELLED,
    REVERSED: leaveCounts.REVERSED,
  }
  for (const { status, count } of groups) requestCounts[status] += count
  const statusRows = Object.entries(requestCounts)
  const total = statusRows.reduce((sum, [, count]) => sum + count, 0)
  const overtimeCount = groups
    .filter((group) => group.type === "OVERTIME")
    .reduce((sum, group) => sum + group.count, 0)
  const correctionCount = groups
    .filter((group) => group.type === "CORRECTION")
    .reduce((sum, group) => sum + group.count, 0)
  const awaiting = groups.filter(
    (group) => group.status === "PENDING" || group.status === "VERIFIED",
  )
  const leaveAwaiting = (["SUBMITTED", "VERIFIED"] as const)
    .map((status) => ({ type: "LEAVE", status, count: leaveCounts[status] }))
    .filter(({ count }) => count > 0)
  const attention = [...awaiting, ...leaveAwaiting]
  const awaitingCount = attention.reduce((sum, group) => sum + group.count, 0)

  const typeFigures = [
    { label: "Total requests", value: complete ? String(total) : "—" },
    { label: "Overtime", value: data ? String(overtimeCount) : "—" },
    { label: "Corrections", value: data ? String(correctionCount) : "—" },
  ] as const

  const categories = [
    {
      type: "CORRECTION",
      label: "Corrections",
      description:
        "Missing or incorrect attendance; approval updates the underlying record.",
      href: "/attendance/requests/corrections",
      count: correctionCount,
      available: Boolean(data),
    },
    {
      type: "OVERTIME",
      label: "Overtime",
      description:
        "Submitted at clock-out, verified by the department, then finalized by HR.",
      href: "/attendance/requests/overtime",
      count: overtimeCount,
      available: Boolean(data),
    },
    {
      type: "LEAVE",
      label: "Leave",
      description:
        "Whole-day leave verified by the department and finalized by HR.",
      href: "/attendance/requests/leave",
      count: leaveCount,
      available: Boolean(leaveData),
    },
  ] as const

  return (
    <>
      <ResourceStatus
        loading={false}
        error={error}
        retry={() => {
          if (denial || result.error) result.retry()
          if (denial || leaveResult.error) leaveResult.retry()
        }}
      />
      <div className="grid min-w-0 gap-3">
        <FiguresRow
          label="Request figures"
          variant="tiles"
          iconPosition="label"
          loading={loading}
          items={[
            {
              label: "Pending",
              description: "Waiting for initial review",
              icon: Clock3,
              value: complete ? String(requestCounts.PENDING) : "—",
            },
            {
              label: "Awaiting HR",
              description: "Verified requests awaiting a decision",
              icon: Hourglass,
              value: complete ? String(requestCounts.VERIFIED) : "—",
            },
            {
              label: "Approved",
              description: "Requests approved",
              icon: CheckCircle2,
              value: complete ? String(requestCounts.APPROVED) : "—",
            },
            {
              label: "Rejected",
              description: "Requests declined",
              icon: XCircle,
              value: complete ? String(requestCounts.REJECTED) : "—",
            },
          ]}
        />
        <div className="grid min-w-0 gap-3 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <OverviewPanel
            title="Request status"
            description="Share of requests in each state"
            variant="compact"
          >
            {loading ? (
              <RowsSkeleton rows={6} />
            ) : !complete ? (
              <p className="m-0 text-xs text-muted-foreground">
                Request summaries unavailable.
              </p>
            ) : total === 0 ? (
              <p className="m-0 text-xs text-muted-foreground">
                No requests in this scope.
              </p>
            ) : (
              <dl className="m-0 grid gap-3 text-xs">
                {statusRows.map(([status, count]) => {
                  const label =
                    status === "VERIFIED"
                      ? "Verified, awaiting HR"
                      : humanizeEnum(status)
                  return (
                    <div
                      key={status}
                      className="grid grid-cols-[minmax(0,1fr)_auto_minmax(2rem,1fr)_3rem] items-center gap-2"
                    >
                      <dt className="min-w-0 break-words">{label}</dt>
                      <dd className="m-0 tabular-nums">{count}</dd>
                      <InlineBar
                        value={count}
                        max={total}
                        label={label + ": " + count + " requests"}
                        tone={
                          status === "PENDING"
                            ? "warning"
                            : status === "REJECTED"
                              ? "danger"
                              : "brand"
                        }
                      />
                      <dd className="m-0 text-right tabular-nums text-muted-foreground">
                        {Math.round((count / total) * 100)}%
                      </dd>
                    </div>
                  )
                })}
              </dl>
            )}
          </OverviewPanel>
          <OverviewPanel title="By request type" variant="compact">
            <FiguresRow
              label="Request type figures"
              tileSurface="background"
              variant="tiles"
              columns={2}
              loading={loading}
              items={
                showLeave
                  ? [
                      ...typeFigures,
                      {
                        label: "Leave",
                        value: leaveData ? String(leaveCount) : "—",
                      },
                    ]
                  : [...typeFigures]
              }
            />
          </OverviewPanel>
        </div>
        <OverviewPanel
          title="Needs attention"
          description="Requests awaiting department review or a final decision in the selected scope."
          variant="compact"

          action={
            complete ? (
              <span className="text-xs text-muted-foreground">
                {awaitingCount} awaiting
              </span>
            ) : undefined
          }
        >
          {loading ? (
            <RowsSkeleton rows={3} />
          ) : !complete ? (
            <p className="m-0 text-xs text-muted-foreground">
              Request summaries unavailable.
            </p>
          ) : (
            <ul className="m-0 grid list-none divide-y divide-border p-0">
              {categories
                .filter((category) => showLeave || category.type !== "LEAVE")
                .map((category) => {
                  const pending = attention
                    .filter((group) => group.type === category.type)
                    .reduce((sum, group) => sum + group.count, 0)
                  return (
                    <li
                      key={category.type}
                      className="grid min-w-0 items-center gap-2 py-3 sm:grid-cols-[minmax(6rem,0.8fr)_minmax(0,2fr)_auto_auto]"
                    >
                      <span className="text-xs font-medium">
                        {category.label}
                      </span>
                      <span className="text-xs leading-5 text-muted-foreground">
                        {category.description}
                      </span>
                      <Pill tone={pending ? "warning" : "neutral"}>
                        {pending ? pending + " awaiting" : "None"}
                      </Pill>
                      <Button asChild variant="brandOutline" size="sm">
                        <Link
                          href={category.href}
                          aria-label={"Review " + category.label}
                        >
                          Review
                        </Link>
                      </Button>
                    </li>
                  )
                })}
            </ul>
          )}
        </OverviewPanel>
      </div>
    </>
  )
}
