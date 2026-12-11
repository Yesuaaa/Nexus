import type { Prisma } from "../../generated/prisma/client.js"
import { manilaCalendarDay } from "../../shared/calendar-date.js"
import { lockRows } from "../../shared/db/locks.js"
import { activeStaff } from "../../shared/query/accounts.js"
import { leaveDayOverlapsInterval } from "../leave/leave.repository.js"
import { fail } from "./workflow.validation.js"

export function bookingTeams(
  tx: Prisma.TransactionClient,
  departmentId: string,
  ids?: string[],
) {
  return tx.team.findMany({
    where: { departmentId, ...(ids && { id: { in: ids } }) },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    select: {
      id: true,
      name: true,
      employees: { select: { id: true }, orderBy: { id: "asc" } },
    },
  })
}

async function staffOnFullDayLeave(
  tx: Prisma.TransactionClient,
  employeeIds: string[],
  now: Date,
) {
  const day = manilaCalendarDay(now)
  const days = await tx.leaveRequestDay.findMany({
    where: {
      employeeId: { in: employeeIds },
      workDate: {
        gte: new Date(day.getTime() - 86_400_000),
        lte: new Date(day.getTime() + 86_400_000),
      },
      leaveMinutes: { gt: 0 },
      request: { status: "APPROVED" },
    },
    select: {
      employeeId: true,
      workDate: true,
      timeZone: true,
      leaveMinutes: true,
      baseRequiredMinutes: true,
    },
  })
  return new Set(
    days
      .filter(
        (day) =>
          day.leaveMinutes >= day.baseRequiredMinutes &&
          leaveDayOverlapsInterval(day, now, now),
      )
      .map(({ employeeId }) => employeeId),
  )
}

export async function bookingStaffAvailability(
  tx: Prisma.TransactionClient,
  employeeIds: string[],
  now = new Date(),
) {
  const monday = manilaCalendarDay(now)
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7))
  const sunday = new Date(monday)
  sunday.setUTCDate(sunday.getUTCDate() + 6)
  const [leave, capacity, allocations] = await Promise.all([
    staffOnFullDayLeave(tx, employeeIds, now),
    tx.workloadCapacity.findMany({
      where: {
        week: monday.toISOString().slice(0, 10),
        employeeId: { in: employeeIds },
      },
      select: { employeeId: true, scheduledHours: true, timeOffHours: true },
    }),
    tx.projectStaff.findMany({
      where: {
        employeeId: { in: employeeIds },
        project: {
          status: {
            in: ["PLANNED", "IN_PROGRESS", "CLIENT_REVIEW", "ON_HOLD"],
          },
        },
        AND: [
          {
            OR: [
              { allocationStart: null },
              { allocationStart: { lte: sunday } },
            ],
          },
          { OR: [{ allocationEnd: null }, { allocationEnd: { gte: monday } }] },
        ],
      },
      select: { employeeId: true, weeklyHours: true },
    }),
  ])
  return new Map(
    employeeIds.map((id) => {
      const settings = capacity.find((row) => row.employeeId === id)
      const assigned = allocations.filter((row) => row.employeeId === id)
      return [
        id,
        {
          onFullDayLeave: leave.has(id),
          capacityHours: settings
            ? settings.scheduledHours - settings.timeOffHours
            : null,
          assignedHours: assigned.reduce(
            (hours, row) => hours + (row.weeklyHours ?? 0),
            0,
          ),
          hasUnestimatedAssignments: assigned.some(
            (row) => row.weeklyHours === null,
          ),
        },
      ]
    }),
  )
}

export async function requireBookingStaff(
  tx: Prisma.TransactionClient,
  departmentId: string | null,
  employeeIds: string[],
  now = new Date(),
) {
  if (!departmentId || employeeIds.length < 1)
    fail("Approve eligible department staffing before activation", 409)
  await lockRows(tx, "Employee", employeeIds, "share")
  const eligible = await tx.employee.findMany({
    where: {
      id: { in: employeeIds },
      departmentId,
      status: "ACTIVE",
      user: activeStaff,
    },
    select: { id: true, fullName: true },
  })
  if (eligible.length !== employeeIds.length)
    fail("Select active staff from the responsible department", 409)
  const leave = await staffOnFullDayLeave(tx, employeeIds, now)
  if (leave.size)
    fail(
      `Staff on approved full-day leave: ${eligible
        .filter(({ id }) => leave.has(id))
        .map(({ fullName }) => fullName)
        .join(", ")}`,
      409,
    )
  return eligible
}
