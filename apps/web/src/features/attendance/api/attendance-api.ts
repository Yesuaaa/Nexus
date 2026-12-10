import { apiRequest } from "@/features/auth/api/auth-api"

export type AttendanceBreak = {
  id: string
  startedAt: string
  endedAt: string | null
  isPaid: boolean
}
export type AttendanceSession = {
  suspendedAt?: string | null
  id: string
  startedAt: string
  endedAt: string | null
  breaks: AttendanceBreak[]
  /** Corrections still waiting for a decision. */
  adjustments?: { id: string }[]
}
export type AttendanceWorkday = {
  canReconcile?: boolean
  employee?: AttendanceEmployee & { department?: { name: string } | null }
  pendingCorrections: number
  id: string | null
  employeeId: string
  workDate: string
  timeZone: string
  isWorkingDay: boolean
  requiredMinutes: number
  baseRequiredMinutes?: number
  approvedLeaveMinutes?: number
  workedMilliseconds: number
  workedHours: number
  remainingMinutes: number
  excessMinutes: number
  excessRequiresReview: boolean
  progressPercent: number | null
  status:
    | "NOT_STARTED"
    | "IN_PROGRESS"
    | "HOURS_MET"
    | "INCOMPLETE"
    | "COMPLETE"
    | "NOT_REQUIRED"
  isComplete: boolean
  activeSessionId: string | null
  activeBreakId: string | null
  sessions: AttendanceSession[]
  policy: {
    id: string
    name: string
    unpaidBreaksEnabled: boolean
    overnightRequiresReview: boolean
  }
  overnightRequiresReview: boolean
  schedule?: {
    startsAt: string
    endsAt: string
    unpaidBreakMinutes: number
    lateArrivalMinutes: number
    earlyDepartureMinutes: number
  } | null
}
export type AttendanceState = {
  clockInBlockedReason?: string | null
  continuation?: { id: string; workDate: string } | null
  leaveConflict?: boolean
  asOf: string
  employeeId: string
  needsPolicy: boolean
  workday: AttendanceWorkday | null
}
export type Paging = { total: number; page: number; pageSize: number }
export type AttendanceHistory = Paging & {
  asOf: string
  employeeId: string
  workdays: AttendanceWorkday[]
}
export type AttendanceEmployee = {
  id: string
  fullName: string
  employeeId: string
  departmentId: string | null
}
export type AttendanceAdjustment = {
  capabilities: { approve: boolean; verify: boolean; reject: boolean }
  type: "CORRECTION" | "OVERTIME"
  overtimeMinutes: number
  verifiedById: string | null
  verificationNote: string | null
  id: string
  employeeId: string
  sessionId: string | null
  reason: string
  status: "PENDING" | "VERIFIED" | "APPROVED" | "REJECTED"
  proposedStartedAt: string
  proposedEndedAt: string
  createdAt: string
  reviewNote: string | null
  requestedById: string
  employee: AttendanceEmployee
  reviewedBy: { id: string; fullName: string | null } | null
}
export type PolicyDay = {
  weekday: number
  isWorkingDay: boolean
  requiredMinutes: number
  scheduledStartMinute: number | null
  scheduledEndMinute: number | null
  scheduledUnpaidBreakMinutes: number | null
}
export type AttendanceScheduleMode = "FLEXIBLE" | "FIXED"
export type AttendancePolicy = {
  id: string
  archivedAt?: string | null
  name: string
  timeZone: string
  scheduleMode: AttendanceScheduleMode
  unpaidBreaksEnabled: boolean
  overnightRequiresReview: boolean
  days: PolicyDay[]
  _count?: { assignments: number }
}
export type AttendanceOverview = {
  dashboard?: {
    departments: { id: string | null; name: string; count: number }[]
    trend: { date: string; checkIns: number; checkOuts: number }[]
    activity: {
      id: string
      employeeName: string
      department: string
      timeZone: string
      checkIn: string
      checkOut: string | null
      status: "Checked out" | "Suspended" | "On break" | "Checked in"
    }[]
  }
  checkIns: {
    employees: number
    total: number
    closed: number
    working: number
    onBreak: number
    suspended: number
    recentActivity: {
      id: string
      action: "CLOCK_IN" | "CLOCK_OUT" | "BREAK_START" | "BREAK_END"
      at: string
      employeeName: string
    }[]
  }
  asOf: string
  scope: "PERSONAL" | "DEPARTMENT" | "ORGANIZATION"
  recordedDays: number
  employees: number
  approvedLeaveDays?: number
  approvedLeaveHours?: number
  workedHours: number
  requiredHours: number
  completeDays: number
  activeSessions: number
  excessDays: number
  pendingCorrections: number
  overnightReviews: number
  statusBreakdown: Record<AttendanceWorkday["status"], number>
}
export type AttendanceMutation =
  | { action: "clock-in"; workdayId?: string }
  | { action: "clock-out" | "break-start"; sessionId: string }
  | { action: "break-end"; sessionId: string; breakId: string }
const root = "/api/attendance"
export const reconcileAttendance = (
  employeeId: string,
  sessionId: string,
  endedAt: string,
  note: string,
) =>
  apiRequest(
    `${root}/employees/${encodeURIComponent(employeeId)}/sessions/${encodeURIComponent(sessionId)}/reconcile`,
    { method: "POST", body: JSON.stringify({ endedAt, note }) },
  )
export const currentAttendance = (signal?: AbortSignal) =>
  apiRequest<AttendanceState>(`${root}/me/current`, { signal })
export function mutateAttendance(input: AttendanceMutation) {
  const { action, ...body } = input
  const path =
    action === "break-start"
      ? "breaks/start"
      : action === "break-end"
        ? "breaks/end"
        : action
  return apiRequest<AttendanceState>(`${root}/me/${path}`, {
    method: "POST",
    body: JSON.stringify(body),
  })
}
export function attendanceHistory(
  from: string,
  to: string,
  page: number,
  signal?: AbortSignal,
  employeeId?: string,
) {
  const path = employeeId
    ? `employees/${encodeURIComponent(employeeId)}/history`
    : "me/history"
  return apiRequest<AttendanceHistory>(
    `${root}/${path}?${new URLSearchParams({ from, to, page: String(page) })}`,
    { signal },
  )
}
export const attendanceEmployees = (
  search: string,
  page: number,
  signal?: AbortSignal,
  departmentId = "",
) =>
  apiRequest<Paging & { employees: AttendanceEmployee[] }>(
    `${root}/employees?${new URLSearchParams({ search, page: String(page), departmentId })}`,
    { signal },
  )

export async function attendancePolicyEmployees(signal?: AbortSignal) {
  const first = await attendanceEmployees("", 1, signal)
  const employees = [...first.employees]
  const pages = Math.ceil(first.total / first.pageSize)
  for (let page = 2; page <= pages; page += 1) {
    const result = await attendanceEmployees("", page, signal)
    employees.push(...result.employees)
  }
  return employees
}

export type AttendanceAuditEvent = {
  id: string
  entityType: string
  action: string
  reason: string
  createdAt: string
  actorId: string | null
  actor: { fullName: string | null } | null
  employee: { fullName: string } | null
  before: unknown
  after: unknown
}
export const attendanceDepartments = (signal?: AbortSignal) =>
  apiRequest<{ departments: { id: string; name: string }[] }>(
    `${root}/departments`,
    { signal },
  )
export function attendanceMonitoring(
  from: string,
  to: string,
  page: number,
  employeeId: string,
  departmentId: string,
  signal?: AbortSignal,
  /** The largest page the API allows, for exports. */
  size?: 200,
) {
  return apiRequest<Paging & { asOf: string; workdays: AttendanceWorkday[] }>(
    `${root}/records?${new URLSearchParams({ from, to, page: String(page), employeeId, departmentId, ...(size && { size: String(size) }) })}`,
    { signal },
  )
}
export function attendanceAudit(
  from: string,
  to: string,
  page: number,
  employeeId: string,
  departmentId: string,
  signal?: AbortSignal,
  recordsOnly = false,
  search = "",
) {
  const query = new URLSearchParams({
    from,
    to,
    page: String(page),
    employeeId,
    departmentId,
    ...(recordsOnly ? { recordsOnly: "true" } : {}),
    ...(search.trim() ? { search: search.trim() } : {}),
  })
  return apiRequest<
    Paging & {
      events: AttendanceAuditEvent[]
      actionCounts: { action: string; count: number }[]
    }
  >(`${root}/audit?${query}`, { signal })
}
export const attendanceOverview = (
  from: string,
  to: string,
  departmentId = "",
  signal?: AbortSignal,
  dashboard?: { employeeId?: string },
) =>
  apiRequest<AttendanceOverview>(
    `${root}/overview?${new URLSearchParams({ from, to, departmentId, ...(dashboard && { dashboard: "true" }), ...(dashboard?.employeeId !== undefined && { employeeId: dashboard.employeeId }) })}`,
    { signal },
  )
export function attendancePolicyPage(
  page: number,
  signal?: AbortSignal,
  status?: "active" | "archived",
  search = "",
  size = 200,
) {
  const query = new URLSearchParams({
    page: String(page),
    size: String(size),
    ...(status ? { status } : {}),
    ...(search ? { search } : {}),
  })
  return apiRequest<
    Paging & {
      policies: AttendancePolicy[]
      summary: {
        totalPolicies: number
        activePolicies: number
        archivedPolicies: number
        assignmentPeriods: number
      }
    }
  >(`${root}/policies?${query}`, { signal })
}

export async function attendancePolicies(
  signal?: AbortSignal,
  status?: "active",
) {
  const first = await attendancePolicyPage(1, signal, status)
  const policies = [...first.policies]
  const pages = Math.ceil(first.total / first.pageSize)
  for (let page = 2; page <= pages; page++) {
    policies.push(
      ...(await attendancePolicyPage(page, signal, status)).policies,
    )
  }
  return { ...first, policies }
}
export const createAttendancePolicy = (input: AttendancePolicyInput) =>
  apiRequest(`${root}/policies`, {
    method: "POST",
    body: JSON.stringify(input),
  })
type PolicyDayInput = Pick<PolicyDay, "weekday" | "isWorkingDay">
export type AttendancePolicyInput = Pick<
  AttendancePolicy,
  "name" | "timeZone" | "unpaidBreaksEnabled" | "overnightRequiresReview"
> &
  (
    | {
        scheduleMode: "FLEXIBLE"
        days: (PolicyDayInput & { requiredMinutes: number })[]
      }
    | {
        scheduleMode: "FIXED"
        days: (PolicyDayInput &
          Partial<
            Pick<
              PolicyDay,
              | "scheduledStartMinute"
              | "scheduledEndMinute"
              | "scheduledUnpaidBreakMinutes"
            >
          >)[]
      }
  )
export const updateAttendancePolicy = (
  id: string,
  input: AttendancePolicyInput,
) =>
  apiRequest(`${root}/policies/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  })
export const archiveAttendancePolicy = (id: string, archive: boolean) =>
  apiRequest(
    `${root}/policies/${encodeURIComponent(id)}/${archive ? "archive" : "restore"}`,
    { method: "POST" },
  )
export const deleteAttendancePolicy = (id: string) =>
  apiRequest(`${root}/policies/${encodeURIComponent(id)}`, { method: "DELETE" })
export type AttendancePolicyAssignment = {
  id: string
  employee: AttendanceEmployee & { department: { name: string } | null }
  effectiveFrom: string
  effectiveUntil: string | null
  status: "CURRENT" | "SCHEDULED" | "ENDED" | "CANCELLED"
}
export const attendancePolicyAssignments = (
  id: string,
  page: number,
  signal?: AbortSignal,
) =>
  apiRequest<Paging & { assignments: AttendancePolicyAssignment[] }>(
    `${root}/policies/${encodeURIComponent(id)}/assignments?${new URLSearchParams({ page: String(page) })}`,
    { signal },
  )
export const assignAttendancePolicy = (input: {
  employeeId: string
  policyId: string
  effectiveFrom: string
  replacesAssignmentId?: string
}) =>
  apiRequest(`${root}/assignments`, {
    method: "POST",
    body: JSON.stringify(input),
  })
export const unassignAttendancePolicy = (
  id: string,
  expectedStatus: "CURRENT" | "SCHEDULED",
) =>
  apiRequest(`${root}/assignments/${encodeURIComponent(id)}/unassign`, {
    method: "POST",
    body: JSON.stringify({ expectedStatus }),
  })
export const attendanceAdjustmentDetail = (id: string, signal?: AbortSignal) =>
  apiRequest<{ adjustment: AttendanceAdjustment }>(
    `${root}/adjustments/${encodeURIComponent(id)}`,
    { signal },
  )

export const attendanceAdjustments = (
  scope: "mine" | "team",
  page: number,
  search = "",
  signal?: AbortSignal,
  type = "",
  status = "",
) =>
  apiRequest<
    Paging & {
      adjustments: AttendanceAdjustment[]
      capabilities: { requestCorrection: boolean }
    }
  >(
    `${root}/adjustments?${new URLSearchParams({
      scope,
      page: String(page),
      search,
      type,
      status,
    })}`,
    { signal },
  )
export const requestAttendanceAdjustment = (input: {
  type?: "CORRECTION" | "OVERTIME"
  requestKey: string
  sessionId?: string
  startedAt: string
  endedAt: string
  reason: string
}) =>
  apiRequest(`${root}/adjustments`, {
    method: "POST",
    body: JSON.stringify(input),
  })
export const reviewAttendanceAdjustment = (
  id: string,
  decision: "APPROVED" | "REJECTED",
  note: string,
) =>
  apiRequest(`${root}/adjustments/${encodeURIComponent(id)}/review`, {
    method: "POST",
    body: JSON.stringify({ decision, note }),
  })

export type AttendanceRequestSummary = {
  groups: {
    type: AttendanceAdjustment["type"]
    awaitingHrPending?: number
    status: AttendanceAdjustment["status"]
    count: number
    overtimeMinutes: number
  }[]
}
export const attendanceRequestSummary = (
  scope: "mine" | "team",
  signal?: AbortSignal,
) =>
  apiRequest<AttendanceRequestSummary>(
    root + "/adjustments/overview?" + new URLSearchParams({ scope }),
    { signal },
  )

export const personalAttendanceOverview = (
  from: string,
  to: string,
  signal?: AbortSignal,
) =>
  apiRequest<AttendanceOverview>(
    root + "/me/overview?" + new URLSearchParams({ from, to }),
    { signal },
  )
