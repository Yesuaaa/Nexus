"use client"

import Link from "next/link"
import { useState } from "react"
import { Clock3, LogIn, LogOut, Users } from "lucide-react"
import { Button } from "@/components/ui/button"
import { FilterSelect } from "@/components/ui/filter-select"
import { MonthlyComparison } from "@/components/ui/overview-charts"
import {
  FiguresRow,
  InlineBar,
  OverviewPanel,
  RowsSkeleton,
} from "@/components/ui/overview-panel"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { useAsyncResource } from "@/lib/use-async-resource"
import {
  attendanceDepartments,
  attendanceOverview,
} from "../api/attendance-api"
import { AttendanceShell } from "../components/attendance-shell"
import { RangeFields, ResourceStatus } from "../components/attendance-shared"
import { defaultRange } from "../model/attendance"

const dayInMilliseconds = 86_400_000
const manilaDay = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Manila",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
})
const chartDay = new Intl.DateTimeFormat("en-PH", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
})
const rangePresets = [
  { days: 1, label: "Today" },
  { days: 7, label: "7 days" },
  { days: 30, label: "30 days" },
]
const sessionStates = [
  { key: "working", label: "Clocked in", dot: "bg-emerald-500", tone: "brand" },
  {
    key: "onBreak",
    label: "On unpaid break",
    dot: "bg-amber-500",
    tone: "warning",
  },
  { key: "suspended", label: "Suspended", dot: "bg-rose-500", tone: "danger" },
  {
    key: "closed",
    label: "Clocked out",
    dot: "bg-[var(--portal-brand,#284f9e)]",
    tone: "brand",
  },
] as const

export function TimeLogsOverviewPage() {
  const [range, setRange] = useState(defaultRange)
  const [preset, setPreset] = useState<number | null>(null)
  const [departmentId, setDepartmentId] = useState("")
  const departments = useAsyncResource(attendanceDepartments, [], {
    fallbackError: "Couldn't load departments.",
  })
  const hasRange = Boolean(range.from && range.to)
  const result = useAsyncResource(
    (signal) =>
      attendanceOverview(range.from, range.to, departmentId, signal, {}),
    [range.from, range.to, departmentId],
    { enabled: hasRange, fallbackError: "Couldn't load record summaries." },
  )
  const data =
    result.loading || result.error || !hasRange ? undefined : result.data
  const sessions = data?.checkIns
  const totalSessions = sessions?.total ?? 0
  const openSessions = (sessions?.working ?? 0) + (sessions?.onBreak ?? 0)
  const unavailable = Boolean(result.error) || !hasRange
  const count = (value?: number) => (unavailable ? "—" : String(value ?? 0))
  const trend = data?.dashboard?.trend
  const firstDay = Date.parse(range.from + "T00:00:00Z")
  const dayCount =
    (Date.parse(range.to + "T00:00:00Z") - firstDay) / dayInMilliseconds + 1
  const checkInsByDay = new Map(
    trend?.map(({ date, checkIns }) => [date, checkIns]),
  )
  const chart =
    trend && dayCount > 0 && dayCount <= 366
      ? Array.from({ length: dayCount }, (_, index) => {
          const date = new Date(firstDay + index * dayInMilliseconds)
          return {
            label: chartDay.format(date),
            first: checkInsByDay.get(date.toISOString().slice(0, 10)) ?? 0,
            second: 0,
          }
        })
      : []

  function applyPreset(days: number) {
    const to = manilaDay.format(new Date())
    const through = Date.parse(to + "T00:00:00Z")
    const from = new Date(through - (days - 1) * dayInMilliseconds)
      .toISOString()
      .slice(0, 10)
    setRange({ from, to })
    setPreset(days)
  }

  return (
    <AttendanceShell
      tab="logs-overview"
      actions={
        <Button asChild variant="brand" size="header">
          <Link href="/attendance/time-logs/records">View records</Link>
        </Button>
      }
    >
      <div className="@container grid min-w-0 gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <RangeFields
            {...range}
            compact
            onChange={(from, to) => {
              setPreset(null)
              setRange({ from, to })
            }}
          />
          <div
            role="group"
            aria-label="Quick date ranges"
            className="flex flex-wrap gap-2"
          >
            {rangePresets.map(({ days, label }) => (
              <Button
                key={days}
                type="button"
                size="header"
                variant={preset === days ? "brand" : "brandOutline"}
                aria-pressed={preset === days}
                onClick={() => applyPreset(days)}
              >
                {label}
              </Button>
            ))}
          </div>
          <FilterSelect
            surface="card"
            label="Time logs department"
            value={departmentId}
            onChange={setDepartmentId}
            disabled={departments.loading}
            options={[
              { value: "", label: "All permitted departments" },
              ...(departments.data?.departments ?? []).map((department) => ({
                value: department.id,
                label: department.name,
              })),
            ]}
          />
        </div>
        <ResourceStatus
          loading={false}
          error={departments.error}
          retry={departments.retry}
        />
        <ResourceStatus
          loading={false}
          error={result.error}
          retry={result.retry}
        />

        <FiguresRow
          label="Time log figures"
          variant="tiles"
          iconPosition="label"
          loading={result.loading}
          items={[
            {
              label: "Employees recorded",
              description: "Unique employees in the selected range",
              value: count(sessions?.employees),
              icon: Users,
            },
            {
              label: "Check-ins",
              description: "Sessions started in the selected range",
              value: count(totalSessions),
              icon: LogIn,
            },
            {
              label: "Check-outs",
              description: "Sessions completed in the selected range",
              value: count(sessions?.closed),
              icon: LogOut,
            },
            {
              label: "Still clocked in",
              description: "Open sessions in the selected range",
              icon: Clock3,
              value: count(openSessions),
              note: openSessions ? "Needs review" : undefined,
              tone: openSessions ? "warning" : undefined,
            },
          ]}
        />

        <div className="grid min-w-0 gap-3 @min-[640px]:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <OverviewPanel
            title="Recorded session status"
            description="Share of sessions in each state"
            variant="compact"
          >
            {result.loading ? (
              <RowsSkeleton rows={sessionStates.length} />
            ) : result.error ? (
              <p className="m-0 text-xs text-muted-foreground">
                Record summaries unavailable.
              </p>
            ) : !hasRange ? (
              <p className="m-0 text-xs text-muted-foreground">
                Select both dates to see session status.
              </p>
            ) : !totalSessions ? (
              <p className="m-0 text-xs text-muted-foreground">
                No check-ins in this period.
              </p>
            ) : (
              <Table aria-label="Recorded session status" density="compact">
                <TableHeader className="sr-only">
                  <TableRow>
                    <TableHead>Status</TableHead>
                    <TableHead>Sessions</TableHead>
                    <TableHead>Share</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sessionStates.map(({ key, label, dot, tone }) => {
                    const value = sessions?.[key] ?? 0
                    return (
                      <TableRow key={key}>
                        <TableCell className="w-[42%] [&:first-child]:pl-0">
                          <span className="flex items-center gap-2">
                            <span
                              aria-hidden="true"
                              className={`size-1.5 shrink-0 rounded-full ${dot}`}
                            />
                            {label}
                          </span>
                        </TableCell>
                        <TableCell className="w-[12%] text-right tabular-nums">
                          {value}
                        </TableCell>
                        <TableCell className="[&:last-child]:pr-0">
                          <span className="flex items-center gap-2">
                            <InlineBar
                              value={value}
                              max={totalSessions}
                              label={`${label}: ${value} sessions`}
                              tone={tone}
                              className="h-1.5 min-w-0 flex-1"
                            />
                            <span className="w-9 shrink-0 text-right tabular-nums text-muted-foreground">
                              {Math.round((value / totalSessions) * 100)}%
                            </span>
                          </span>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            )}
          </OverviewPanel>

          <OverviewPanel title="Coverage" variant="compact">
            <FiguresRow
              variant="tiles"
              columns={2}
              tileSurface="background"
              label="Coverage figures"
              loading={result.loading}
              items={[
                { label: "Attendance days", value: count(data?.recordedDays) },
                {
                  label: "Approved leave days",
                  value: count(data?.approvedLeaveDays),
                },
                {
                  label: "Sessions per employee",
                  value: sessions?.employees
                    ? (sessions.total / sessions.employees).toFixed(1)
                    : "—",
                },
                {
                  label: "Employees covered",
                  value: count(sessions?.employees),
                },
              ]}
            />
          </OverviewPanel>
        </div>

        <OverviewPanel
          title="Check-ins over time"
          description="Sessions recorded per day in the selected range"
          variant="compact"
        >
          {result.loading ? (
            <RowsSkeleton rows={3} />
          ) : chart.some((row) => row.first > 0) ? (
            <MonthlyComparison series={["Check-ins"]} rows={chart} />
          ) : (
            <p className="m-0 text-xs text-muted-foreground">
              {unavailable || (data && !trend)
                ? "Daily check-in data is unavailable."
                : "No daily check-ins to chart."}
            </p>
          )}
        </OverviewPanel>
      </div>
    </AttendanceShell>
  )
}
