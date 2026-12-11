"use client"
import Link from "next/link"
import { useState } from "react"
import { Users, LogIn, Coffee, LogOut } from "lucide-react"
import { Button } from "@/components/ui/button"
import { FilterSelect } from "@/components/ui/filter-select"
import { SearchField } from "@/components/ui/search-field"
import { KpiCards } from "@/components/ui/kpi-cards"
import {
  OverviewPanel,
  InlineBar,
  RowsSkeleton,
} from "@/components/ui/overview-panel"
import { MonthlyComparison } from "@/components/ui/overview-charts"
import { Pill } from "@/components/ui/pill"
import {
  ResponsiveDataTable,
  ResponsiveDataTableHeader,
  ResponsiveDataTableBody,
  ResponsiveDataTableRow,
  ResponsiveDataTableCell,
  ResponsiveDataTableColumnHeader,
} from "@/components/ui/responsive-data-table"
import { formatDateTime } from "@/lib/format"
import { useAsyncResource } from "@/lib/use-async-resource"
import {
  attendanceDepartments,
  attendanceOverview,
  attendancePolicyEmployees,
} from "../api/attendance-api"
import { AttendanceShell } from "../components/attendance-shell"
import { RangeFields, ResourceStatus } from "../components/attendance-shared"
import { defaultRange } from "../model/attendance"

const tones = {
  "Checked in": "success",
  "Checked out": "neutral",
  "On break": "warning",
  Suspended: "danger",
} as const
const columns = ["Employee", "Department", "Check-in", "Check-out", "Status"]
const grid =
  "grid min-w-0 grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1.1fr)_minmax(0,1.1fr)_auto] items-center gap-3 @max-[1000px]:grid-cols-2"

export function OrganizationAttendanceOverview() {
  const [range, setRange] = useState(defaultRange)
  const [departmentId, setDepartment] = useState("")
  const [employeeId, setEmployee] = useState("")
  const [search, setSearch] = useState("")
  const [status, setStatus] = useState("")
  const departments = useAsyncResource(attendanceDepartments, [])
  const employees = useAsyncResource(attendancePolicyEmployees, [])
  const result = useAsyncResource(
    (signal) =>
      attendanceOverview(range.from, range.to, departmentId, signal, {
        employeeId,
      }),
    [range.from, range.to, departmentId, employeeId],
    {
      enabled: Boolean(range.from && range.to),
      fallbackError: "Couldn't load attendance reporting.",
    },
  )
  const data = result.loading || result.error ? undefined : result.data
  const sessions = data?.checkIns
  const dashboard = data?.dashboard
  const activity =
    dashboard?.activity.filter(
      (row) =>
        row.employeeName.toLowerCase().includes(search.trim().toLowerCase()) &&
        (!status || row.status === status),
    ) ?? []
  const metrics = [
    {
      label: "Present",
      value: sessions?.employees ?? 0,
      description: "Employees who checked in",
      icon: Users,
    },
    {
      label: "Check-ins",
      value: sessions?.total ?? 0,
      description: "Sessions started",
      icon: LogIn,
    },
    {
      label: "On Break",
      value: sessions?.onBreak ?? 0,
      description: "Sessions on unpaid break",
      icon: Coffee,
    },
    {
      label: "Checked Out",
      value: sessions?.closed ?? 0,
      description: "Sessions completed",
      icon: LogOut,
    },
  ].map((metric) => ({ ...metric, iconClassName: "text-[#274b9d]" }))
  const chart =
    dashboard?.trend.map((point) => ({
      label: point.date.slice(5),
      first: point.checkIns,
      second: point.checkOuts,
    })) ?? []

  return (
    <AttendanceShell
      tab="overview"
      actions={
        <>
          <Button
            variant="brandOutline"
            size="header"
            onClick={result.retry}
            disabled={result.loading}
          >
            Refresh
          </Button>
          <Button asChild variant="brandOutline" size="header">
            <Link href="/attendance/check-ins">Open Check-Ins</Link>
          </Button>
        </>
      }
    >
      <div className="grid min-w-0 gap-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <RangeFields
            {...range}
            onChange={(from, to) => setRange({ from, to })}
          />
          <FilterSelect
            surface="card"
            label="Attendance department"
            value={departmentId}
            onChange={(value) => {
              setDepartment(value)
              setEmployee("")
            }}
            disabled={departments.loading}
            options={[
              { value: "", label: "All permitted departments" },
              ...(departments.data?.departments ?? []).map(({ id, name }) => ({
                value: id,
                label: name,
              })),
            ]}
          />
          <FilterSelect
            surface="card"
            label="Attendance employee"
            value={employeeId}
            onChange={setEmployee}
            disabled={employees.loading}
            options={[
              { value: "", label: "All employees" },
              ...(employees.data ?? [])
                .filter(
                  (employee) =>
                    !departmentId || employee.departmentId === departmentId,
                )
                .map((employee) => ({
                  value: employee.id,
                  label: employee.fullName,
                })),
            ]}
          />
        </div>
        {[departments, employees, result].map(
          (resource, index) =>
            resource.error && (
              <ResourceStatus
                key={index}
                loading={false}
                error={resource.error}
                retry={resource.retry}
              />
            ),
        )}
        {data && (
          <p className="m-0 text-xs text-muted-foreground">
            Reporting scope:{" "}
            {data.scope === "DEPARTMENT" ? "Department" : "Organization"} ·
            Selected date range
          </p>
        )}
        <KpiCards
          label="Attendance figures"
          variant="compact"
          showCharts={false}
          metrics={metrics}
          pending={result.loading}
          unavailable={!data}
          className="grid-cols-1 sm:grid-cols-2 xl:grid-cols-4"
        />
        <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <OverviewPanel
            title="Attendance Trend"
            description="Daily check-ins and check-outs by attendance policy timezone"
            variant="compact"
          >
            {result.loading ? (
              <RowsSkeleton rows={4} />
            ) : chart.length ? (
              <MonthlyComparison
                rows={chart}
                series={["Check-ins", "Check-outs"]}
              />
            ) : (
              <p className="text-xs text-muted-foreground">
                {result.error
                  ? "Attendance trend unavailable."
                  : "No attendance activity in this period."}
              </p>
            )}
          </OverviewPanel>
          <OverviewPanel
            title="Department Attendance"
            description="Employees with a recorded check-in"
            variant="compact"
          >
            {result.loading ? (
              <RowsSkeleton rows={3} />
            ) : dashboard?.departments.length ? (
              <ul className="m-0 grid list-none gap-3 p-0">
                {dashboard.departments.map((row) => (
                  <li key={row.id ?? "unassigned"} className="grid gap-1">
                    <div className="flex justify-between gap-2 text-xs">
                      <span>{row.name}</span>
                      <strong>{row.count}</strong>
                    </div>
                    <InlineBar
                      label={row.name + ": " + row.count + " employees"}
                      value={row.count}
                      max={sessions?.employees ?? 1}
                    />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-muted-foreground">
                {result.error
                  ? "Department attendance unavailable."
                  : "No department attendance in this period."}
              </p>
            )}
          </OverviewPanel>
        </div>
        <OverviewPanel
          title="Recent Attendance Activity"
          description="The 20 latest sessions. Search and status apply to these only."
          variant="compact"
          action={
            <Button asChild variant="outline" size="sm">
              <Link href="/attendance/time-logs/records">View all records</Link>
            </Button>
          }
        >
          <div className="mb-3 flex flex-wrap gap-2.5">
            <SearchField
              label="Search recent employees"
              placeholder="Search employee…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            <FilterSelect
              surface="card"
              label="Recent attendance status"
              value={status}
              onChange={setStatus}
              options={[
                { value: "", label: "All statuses" },
                ...Object.keys(tones).map((value) => ({ value, label: value })),
              ]}
            />
          </div>
          <ResponsiveDataTable
            label="Recent attendance activity"
            aria-busy={result.loading}
          >
            <ResponsiveDataTableHeader
              className="@max-[1000px]:hidden"
              rowClassName={grid}
            >
              {columns.map((column) => (
                <ResponsiveDataTableColumnHeader key={column}>
                  {column}
                </ResponsiveDataTableColumnHeader>
              ))}
            </ResponsiveDataTableHeader>
            <ResponsiveDataTableBody>
              {result.loading ? (
                <ResponsiveDataTableRow>
                  <ResponsiveDataTableCell aria-colspan={5}>
                    <RowsSkeleton rows={4} />
                  </ResponsiveDataTableCell>
                </ResponsiveDataTableRow>
              ) : activity.length ? (
                activity.map((row) => (
                  <ResponsiveDataTableRow
                    key={row.id}
                    variant="compact"
                    className={grid + " text-xs"}
                  >
                    <ResponsiveDataTableCell className="min-w-0 break-words font-medium">
                      <span className="mb-1 hidden text-[10px] font-normal text-muted-foreground @max-[1000px]:block">
                        Employee
                      </span>
                      {row.employeeName}
                    </ResponsiveDataTableCell>
                    <ResponsiveDataTableCell className="min-w-0 break-words">
                      <span className="mb-1 hidden text-[10px] text-muted-foreground @max-[1000px]:block">
                        Department
                      </span>
                      {row.department}
                    </ResponsiveDataTableCell>
                    <ResponsiveDataTableCell className="min-w-0 [overflow-wrap:anywhere]">
                      <span className="mb-1 hidden text-[10px] text-muted-foreground @max-[1000px]:block">
                        Check-in
                      </span>
                      {formatDateTime(row.checkIn, row.timeZone)}
                    </ResponsiveDataTableCell>
                    <ResponsiveDataTableCell className="min-w-0 [overflow-wrap:anywhere]">
                      <span className="mb-1 hidden text-[10px] text-muted-foreground @max-[1000px]:block">
                        Check-out
                      </span>
                      {row.checkOut
                        ? formatDateTime(row.checkOut, row.timeZone)
                        : "—"}
                    </ResponsiveDataTableCell>
                    <ResponsiveDataTableCell className="@max-[1000px]:col-span-2">
                      <Pill tone={tones[row.status]}>{row.status}</Pill>
                    </ResponsiveDataTableCell>
                  </ResponsiveDataTableRow>
                ))
              ) : (
                <ResponsiveDataTableRow variant="compact">
                  <ResponsiveDataTableCell aria-colspan={5}>
                    {result.error
                      ? "Recent activity unavailable."
                      : "No matching attendance sessions."}
                  </ResponsiveDataTableCell>
                </ResponsiveDataTableRow>
              )}
            </ResponsiveDataTableBody>
          </ResponsiveDataTable>
        </OverviewPanel>
      </div>
    </AttendanceShell>
  )
}
