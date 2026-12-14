import type {
  AttendanceSession,
  AttendanceWorkday,
} from "../api/attendance-api"
import { isSuspendedSession, minutesAsHours } from "./attendance.ts"

const columns = [
  "Workday",
  "Employee",
  "Department",
  "Timezone",
  "Clock in times",
  "Clock out times",
  "Worked hours",
  "Required hours",
  "Review excess",
  "Approved leave hours",
  "Suspension times",
  "Session statuses",
]

function sessionStatus(session: AttendanceSession) {
  if (session.endedAt) return "Closed"
  if (isSuspendedSession(session)) return "Suspended"
  return session.breaks.some((pause) => !pause.endedAt && !pause.isPaid)
    ? "On unpaid break"
    : "Open"
}

// Same formula protection as the API's report files.
function cell(value: string) {
  const safe = /^[\s\uFEFF]*[=+@-]/.test(value) ? "'" + value : value
  return `"${safe.replaceAll('"', '""')}"`
}

/** "2026-12-10 08:00", in the time zone of the workday. */
function localTimes(
  day: AttendanceWorkday,
  pick: (session: AttendanceSession) => string | null | undefined,
) {
  const format = new Intl.DateTimeFormat("sv-SE", {
    timeZone: day.timeZone,
    dateStyle: "short",
    timeStyle: "short",
  })
  return day.sessions
    .map((session) => {
      const value = pick(session)
      return value ? format.format(new Date(value)) : ""
    })
    .join("; ")
}

/** Starts with a byte order mark so Excel reads accented names correctly. */
export function attendanceCsv(days: readonly AttendanceWorkday[]) {
  const rows = days.map((day) => [
    day.workDate,
    day.employee?.fullName ?? "",
    day.employee?.department?.name ?? "",
    day.timeZone,
    localTimes(day, (session) => session.startedAt),
    localTimes(day, (session) => session.endedAt),
    minutesAsHours(day.workedMilliseconds / 60000),
    minutesAsHours(day.requiredMinutes),
    String(day.excessRequiresReview),
    minutesAsHours(day.approvedLeaveMinutes ?? 0),
    localTimes(day, (session) => session.suspendedAt),
    day.sessions.map(sessionStatus).join("; "),
  ])
  return (
    "\uFEFF" +
    [columns, ...rows].map((row) => row.map(cell).join(",")).join("\r\n")
  )
}

type ExportPage = {
  total: number
  pageSize: number
  workdays: AttendanceWorkday[]
}

/** Reads every page, keeping one row per employee workday if rows shift between reads. */
export async function readAllWorkdays(
  load: (page: number) => Promise<ExportPage>,
) {
  const days = new Map<string, AttendanceWorkday>()
  for (let page = 1, pages = 1; page <= pages; page += 1) {
    const result = await load(page)
    pages = Math.ceil(result.total / result.pageSize)
    for (const day of result.workdays)
      days.set(`${day.employeeId}:${day.workDate}`, day)
  }
  return [...days.values()]
}
