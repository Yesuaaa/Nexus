"use client"
import { useState } from "react"
import { Download } from "lucide-react"
import { Alert } from "@/components/ui/alert"
import { PageHeaderButton } from "@/components/layout/page-header"
import { ManagementViewToggle } from "@/components/layout/management-view-toggle"
import { FilterSelect } from "@/components/ui/filter-select"
import { TableSearchStatus } from "@/components/ui/table-search-status"
import { usePaginatedList } from "@/components/ui/use-paginated-list"
import { errorMessage } from "@/lib/error-message"
import { useAsyncResource } from "@/lib/use-async-resource"
import { usePortalAccount } from "@/features/auth/providers/account-context"
import { canAccessPersonalAttendance } from "@/features/auth/model/permissions"
import { AdjustmentDialog } from "../components/adjustment-dialog"
import { AttendanceShell } from "../components/attendance-shell"
import {
  RangeFields,
  ResourceStatus,
  AttendancePagination,
} from "../components/attendance-shared"
import { AttendanceHistoryTable } from "../components/attendance-history"
import { AttendanceReconciliationDialog } from "../components/attendance-reconciliation-dialog"
import {
  attendanceMonitoring,
  currentAttendance,
  attendanceDepartments,
  attendanceEmployees,
  type AttendanceEmployee,
  type AttendanceSession,
  type AttendanceWorkday,
} from "../api/attendance-api"
import { EmployeeTable } from "@/features/employees/components/employee-table"
import { SearchField } from "@/components/ui/search-field"
import { defaultRange } from "../model/attendance"
import { attendanceCsv, readAllWorkdays } from "../model/attendance-export"

const recordViews = [
  { value: "logs", label: "All logs" },
  { value: "employees", label: "Employees" },
] as const
type RecordView = (typeof recordViews)[number]["value"]

function matchesAttendanceEmployee(item: AttendanceEmployee, query: string) {
  const needle = query.trim().toLocaleLowerCase()
  return [item.fullName, item.employeeId].some((value) =>
    value.toLocaleLowerCase().includes(needle),
  )
}

export function AttendanceRecordsPage({
  linkedFilter,
}: { linkedFilter?: { employee: string; date: string } } = {}) {
  const account = usePortalAccount()
  const personalAttendance = useAsyncResource(currentAttendance, [], {
    enabled: canAccessPersonalAttendance(account),
    fallbackError: "Could not check personal attendance access.",
  })
  const [correction, setCorrection] = useState<AttendanceSession | null>(null)
  const [view, setView] = useState<RecordView>(
    linkedFilter ? "logs" : "employees",
  )
  const [selected, setSelected] = useState<{
    id: string
    fullName: string
  } | null>(linkedFilter ? { id: linkedFilter.employee, fullName: "" } : null)
  const employeeId = selected?.id ?? ""
  const [search, setSearch] = useState("")
  const [range, setRange] = useState(() =>
    linkedFilter
      ? { from: linkedFilter.date, to: linkedFilter.date }
      : defaultRange(),
  )
  const [page, setPage] = useState(1)
  const [departmentId, setDepartmentId] = useState("")
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState("")
  const [reconciliation, setReconciliation] = useState<{
    session: AttendanceSession
    day: AttendanceWorkday
  } | null>(null)
  const departments = useAsyncResource(attendanceDepartments, [], {
    fallbackError: "Couldn't load departments.",
  })
  const selectedDepartment = departments.data?.departments.find(
    (department) => department.id === departmentId,
  )
  const employees = usePaginatedList({
    params: { search, departmentId },
    load: ({ page, signal }) =>
      attendanceEmployees(search, page, signal, departmentId),
    rows: (result) => result.employees,
    matches: matchesAttendanceEmployee,
    initial: null,
    fallbackError: "Couldn't load employees.",
  })
  const { setPage: setEmployeePage } = employees
  const history = useAsyncResource(
    (signal) =>
      attendanceMonitoring(
        range.from,
        range.to,
        page,
        employeeId,
        departmentId,
        signal,
      ),
    [employeeId, departmentId, range.from, range.to, page],
    {
      enabled: view === "logs" && Boolean(range.from && range.to),
      fallbackError: "Couldn't load attendance records.",
    },
  )
  // Keys prevent briefly showing another employee's cached rows after selection.
  const matching =
    view === "logs" && !history.loading && !history.error
      ? history.data
      : undefined

  function switchView(next: RecordView) {
    if (next === view && !selected) return
    setSelected(null)
    setPage(1)
    setView(next)
  }

  async function exportLogs() {
    if (!matching || exporting) return
    setExporting(true)
    setExportError("")
    try {
      const days = await readAllWorkdays((exportPage) =>
        attendanceMonitoring(
          range.from,
          range.to,
          exportPage,
          employeeId,
          departmentId,
          undefined,
          200,
        ),
      )
      const url = URL.createObjectURL(
        new Blob([attendanceCsv(days)], { type: "text/csv;charset=utf-8" }),
      )
      const link = document.createElement("a")
      link.href = url
      link.download = `attendance-${range.from}-${range.to}.csv`
      link.click()
      URL.revokeObjectURL(url)
    } catch (failure) {
      setExportError(errorMessage(failure, "Couldn't export attendance."))
    } finally {
      setExporting(false)
    }
  }

  const departmentFilter = (
    <FilterSelect
      surface="card"
      label="Attendance department"
      value={departmentId}
      disabled={departments.loading}
      triggerClassName="w-[210px]"
      options={[
        { value: "", label: "All permitted departments" },
        ...(departments.data?.departments ?? []).map((department) => ({
          value: department.id,
          label: department.name,
        })),
      ]}
      onChange={(value) => {
        setDepartmentId(value)
        setEmployeePage(1)
        setPage(1)
      }}
    />
  )
  return (
    <AttendanceShell
      tab="records"
      title={
        view === "logs" && selected
          ? selected.fullName
            ? `Time Logs for ${selected.fullName}`
            : "Employee Time Logs"
          : undefined
      }
      actions={
        <PageHeaderButton
          type="button"
          disabled={
            exporting || !range.from || !range.to || !matching?.workdays.length
          }
          onClick={() => void exportLogs()}
        >
          <Download size={15} aria-hidden="true" />
          {exporting ? "Exporting…" : "Export"}
        </PageHeaderButton>
      }
    >
      <ResourceStatus
        loading={false}
        error={departments.error}
        retry={departments.retry}
      />
      {exportError && <Alert className="mb-4">{exportError}</Alert>}
      <div className="mb-4 flex flex-wrap items-center gap-[10px]">
        {view === "employees" ? (
          <>
            <SearchField
              label="Search attendance employees"
              placeholder="Search employee name or ID"
              containerClassName="max-[560px]:w-auto max-[560px]:flex-1"
              value={search}
              maxLength={100}
              onChange={(event) => {
                setSearch(event.target.value)
                setEmployeePage(1)
              }}
            />
            <div className="max-[560px]:order-last max-[560px]:w-full">
              {departmentFilter}
            </div>
          </>
        ) : (
          <>
            {selected
              ? departmentId && (
                  <div className="flex min-h-[34px] min-w-0 items-center gap-2 rounded-md border border-[color:var(--portal-border,#e1e4ea)] px-3 text-xs">
                    <span className="text-[color:var(--portal-muted-foreground,#65718a)]">
                      Department
                    </span>
                    <span className="min-w-0 font-medium break-words">
                      {selectedDepartment?.name ?? "Department unavailable"}
                    </span>
                  </div>
                )
              : departmentFilter}
            <RangeFields
              {...range}
              onChange={(from, to) => {
                setRange({ from, to })
                setPage(1)
              }}
            />
          </>
        )}
        <ManagementViewToggle<RecordView>
          active={selected ? null : view}
          views={recordViews}
          ariaLabel="Time log records view"
          surface="card"
          className="ml-auto"
          onChange={switchView}
        />
      </div>
      {view === "employees" ? (
        <>
          <EmployeeTable
            mode="attendance"
            employees={employees.rows.map((employee) => ({
              ...employee,
              departmentName: employee.departmentId
                ? (departments.data?.departments.find(
                    (department) => department.id === employee.departmentId,
                  )?.name ?? "Department unavailable")
                : "Unassigned",
            }))}
            initialLoading={
              employees.searchSkeleton ||
              (employees.loading &&
                !employees.hasCurrentData &&
                !employees.previewing)
            }
            loading={employees.loading}
            previewing={employees.previewing}
            error={employees.error}
            onRetry={employees.retry}
            emptyMessage="No employees match your search."
            onView={(employee) => {
              setSelected(employee)
              setPage(1)
              setView("logs")
            }}
          />
          <TableSearchStatus
            active={
              employees.loading &&
              employees.previewing &&
              Boolean(employees.preview?.length)
            }
            label="attendance employees"
          />
          {employees.data &&
            employees.hasCurrentData &&
            !employees.previewing &&
            !employees.error && (
              <AttendancePagination
                data={employees.data}
                disabled={employees.loading}
                onChange={setEmployeePage}
              />
            )}
        </>
      ) : (
        <>
          <AttendanceHistoryTable
            days={matching?.workdays ?? []}
            asOf={matching ? Date.parse(matching.asOf) : 0}
            loading={history.loading}
            error={history.error}
            onRetry={history.retry}
            onCorrect={setCorrection}
            canCorrect={(day) =>
              personalAttendance.data?.employeeId === day.employeeId
            }
            onReconcile={(session, day) => setReconciliation({ session, day })}
          />
          {matching && (
            <AttendancePagination
              data={matching}
              disabled={history.loading}
              onChange={setPage}
            />
          )}
        </>
      )}
      {reconciliation && (
        <AttendanceReconciliationDialog
          {...reconciliation}
          onClose={() => setReconciliation(null)}
          onSaved={history.retry}
        />
      )}
      {correction && (
        <AdjustmentDialog
          session={correction}
          onClose={() => setCorrection(null)}
          onSaved={history.retry}
        />
      )}
    </AttendanceShell>
  )
}
