import type { PrismaClient } from "../../src/generated/prisma/client.js"
import { showcaseId } from "../demo-seed/showcase-plan.js"

const dayMs = 86_400_000
const hourMs = 3_600_000
const policyId = showcaseId("integrated-attendance", 0)

export function showcasePayrollMonths(effectiveFrom: Date) {
  const anchor = new Date(
    Date.UTC(
      effectiveFrom.getUTCFullYear() + 1,
      effectiveFrom.getUTCMonth(),
      1,
    ),
  )
  return Array.from(
    { length: 6 },
    (_, index) =>
      new Date(
        Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() - 6 + index, 1),
      ),
  )
}

export async function seedShowcaseAttendance(prisma: PrismaClient) {
  const employeeIds = Array.from({ length: 20 }, (_, index) =>
    showcaseId("employee", index),
  )
  return prisma.$transaction(
    async (tx) => {
      const baseline = await tx.employeeCompensation.findUniqueOrThrow({
        where: { id: showcaseId("compensation", 0) },
      })
      if (baseline.payType !== "HOURLY")
        throw new Error(
          "Use a fresh showcase database with the integrated hourly compensation fixture",
        )
      const last = showcasePayrollMonths(baseline.effectiveFrom).at(-1)!
      const months = Array.from(
        { length: 12 },
        (_, index) =>
          new Date(
            Date.UTC(last.getUTCFullYear(), last.getUTCMonth() - 11 + index, 1),
          ),
      )
      const from = months[0]!
      const until = new Date(
        Date.UTC(last.getUTCFullYear(), last.getUTCMonth() + 1, 1),
      )
      const employees = await tx.employee.findMany({
        select: { id: true, status: true, startDate: true },
      })
      if (
        employees.length !== employeeIds.length ||
        employees.some(
          (employee) =>
            !employeeIds.includes(employee.id) ||
            employee.status !== "ACTIVE" ||
            !employee.startDate ||
            employee.startDate > from,
        )
      )
        throw new Error(
          "Attendance requires exactly the active showcase employees with matching hire dates",
        )

      const conflictingAssignments = await tx.attendancePolicyAssignment.count({
        where: {
          employeeId: { in: employeeIds },
          cancelledAt: null,
          effectiveFrom: { lt: until },
          OR: [{ effectiveUntil: null }, { effectiveUntil: { gt: from } }],
          policyId: { not: policyId },
        },
      })
      if (conflictingAssignments)
        throw new Error(
          "Existing attendance assignments overlap the showcase periods",
        )

      const days = Array.from({ length: 7 }, (_, weekday) => {
        const isWorkingDay = weekday >= 1 && weekday <= 5
        return {
          weekday,
          isWorkingDay,
          requiredMinutes: isWorkingDay ? 480 : 0,
        }
      })
      const policy = await tx.attendancePolicy.upsert({
        where: { id: policyId },
        create: {
          id: policyId,
          name: "Showcase · Manila weekdays",
          timeZone: "Asia/Manila",
          days: { create: days },
        },
        update: {},
        include: { days: true },
      })
      if (
        policy.timeZone !== "Asia/Manila" ||
        policy.archivedAt ||
        policy.scheduleMode !== "FLEXIBLE" ||
        policy.days.length !== days.length ||
        days.some(
          (expected) =>
            !policy.days.some(
              (actual) =>
                actual.weekday === expected.weekday &&
                actual.requiredMinutes === expected.requiredMinutes &&
                actual.isWorkingDay === expected.isWorkingDay,
            ),
        )
      )
        throw new Error(
          "The existing showcase attendance policy differs from the fixture",
        )

      const assignments = employeeIds.map((employeeId, index) => ({
        id: showcaseId("integrated-assignment", index),
        employeeId,
        policyId,
        effectiveFrom: from,
      }))
      await tx.attendancePolicyAssignment.createMany({
        data: assignments,
        skipDuplicates: true,
      })
      const saved = await tx.attendancePolicyAssignment.findMany({
        where: { policyId },
      })
      if (
        saved.length !== assignments.length ||
        assignments.some(
          (expected) =>
            !saved.some(
              (actual) =>
                actual.id === expected.id &&
                actual.employeeId === expected.employeeId &&
                actual.effectiveFrom.getTime() === from.getTime() &&
                !actual.effectiveUntil &&
                !actual.cancelledAt,
            ),
        )
      )
        throw new Error(
          "The existing showcase attendance assignments differ from the fixture",
        )

      const premiumPolicyId = showcaseId("integrated-premium", 0)
      const profileId = showcaseId("integrated-eligibility", 0)
      const locationCode = "SHOWCASE-MANILA"
      const source =
        "Synthetic showcase policy and calendar, for demo calculations only"
      const preparer = showcaseId("user", 1)
      const reviewer = showcaseId("user", 0)
      const premium = await tx.payrollPremiumPolicy.upsert({
        where: { id: premiumPolicyId },
        update: {},
        create: {
          id: premiumPolicyId,
          name: "Showcase ordinary work",
          effectiveFrom: from,
          reason: source,
          enabled: true,
          coverageConfirmed: true,
          eligibilityGroups: ["HOURLY"],
          eligibilityNotes: source,
          policyReference: source,
          createdBy: preparer,
          hourlyOvertimeThresholdMinutes: 480,
          rules: {
            create: [
              { classification: "ORDINARY", firstHours: 1, overtime: 1.25 },
            ],
          },
        },
      })
      if (
        premium.policyReference !== source ||
        premium.effectiveFrom.getTime() !== from.getTime()
      )
        throw new Error(
          "The existing showcase premium policy differs from the fixture",
        )
      if (premium.status === "DRAFT")
        await tx.payrollPremiumPolicy.update({
          where: { id: premiumPolicyId },
          data: {
            status: "REVIEWED",
            reviewedBy: reviewer,
            reviewedAt: new Date(),
          },
        })
      if (premium.status === "DRAFT" || premium.status === "REVIEWED")
        await tx.payrollPremiumPolicy.update({
          where: { id: premiumPolicyId },
          data: {
            status: "ACTIVE",
            activatedBy: reviewer,
            activatedAt: new Date(),
          },
        })
      const profile = await tx.payrollPremiumEligibilityProfile.upsert({
        where: { id: profileId },
        update: {},
        create: {
          id: profileId,
          name: "Showcase hourly employees",
          eligibility: "ELIGIBLE",
          legallyConfirmed: true,
          legalReference: source,
          policyId: premiumPolicyId,
          createdBy: preparer,
        },
      })
      if (
        profile.policyId !== premiumPolicyId ||
        profile.legalReference !== source
      )
        throw new Error(
          "The existing showcase eligibility profile differs from the fixture",
        )
      await tx.payrollPremiumEligibilityAssignment.createMany({
        data: employeeIds.map((employeeId, index) => ({
          id: showcaseId("integrated-eligibility-assignment", index),
          employeeId,
          profileId,
          locationCode,
          effectiveFrom: from,
          reason: source,
          createdBy: preparer,
        })),
        skipDuplicates: true,
      })
      for (const year of new Set(
        months.map((month) => month.getUTCFullYear()),
      )) {
        const coverage = await tx.payrollHolidayCoverage.upsert({
          where: { year_locationCode: { year, locationCode } },
          update: {},
          create: { year, locationCode, source, createdBy: preparer },
        })
        if (coverage.source !== source)
          throw new Error(
            "The existing showcase calendar differs from the fixture",
          )
      }

      let sessionsCreated = 0
      await tx.$executeRaw`SELECT set_config('app.attendance_reason', 'Synthetic integrated showcase attendance', true)`
      for (const month of months) {
        const sessions = []
        for (
          let time = month.getTime();
          new Date(time).getUTCMonth() === month.getUTCMonth();
          time += dayMs
        ) {
          const date = new Date(time)
          const rule = days[date.getUTCDay()]!
          if (!rule.isWorkingDay) continue
          // Manila 09:00–17:00 (UTC+08:00 year-round).
          for (const [index, employeeId] of employeeIds.entries()) {
            sessions.push({
              id: showcaseId(
                "integrated-session-" + date.toISOString().slice(0, 10),
                index,
              ),
              employeeId,
              startedAt: new Date(time + hourMs),
              endedAt: new Date(time + 9 * hourMs),
            })
          }
        }
        const existing = await tx.attendanceWorkSession.findMany({
          where: { id: { in: sessions.map(({ id }) => id) } },
        })
        const expected = new Map(
          sessions.map((session) => [session.id, session]),
        )
        for (const session of existing) {
          const planned = expected.get(session.id)!
          if (
            session.employeeId !== planned.employeeId ||
            session.startedAt.getTime() !== planned.startedAt.getTime() ||
            session.endedAt?.getTime() !== planned.endedAt.getTime() ||
            session.suspendedAt
          ) {
            throw new Error(
              "Existing showcase time logs differ from the fixture",
            )
          }
          expected.delete(session.id)
        }
        if (expected.size) {
          const added = await tx.attendanceWorkSession.createMany({
            data: [...expected.values()],
          })
          sessionsCreated += added.count
        }
      }
      return {
        employees: employeeIds.length,
        sessionsCreated,
        months: months.length,
        from,
        through: new Date(until.getTime() - dayMs),
      }
    },
    { isolationLevel: "Serializable", timeout: 120_000 },
  )
}
