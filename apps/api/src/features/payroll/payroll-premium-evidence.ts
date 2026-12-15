import { getPrisma } from "../../lib/db.js"
import type { Prisma } from "../../generated/prisma/client.js"
import { resolveEmployeeInterval } from "./payroll-classification-management.js"
import {
  hasTwoStageOvertimeApproval,
  payrollApprovedOvertimeWhere,
} from "./payroll-overtime-approval.js"
import {
  calculatePremiumEntitlement,
  type PremiumCalculationInput,
  type PremiumDayEvidence,
  type PremiumBaseCoverageEvidence,
} from "./payroll-premium-calculator.js"

/** The caller supplies documented base-pay coverage; no coverage is inferred from pay type. */
export async function loadEmployeePremiumInput(
  input: {
    employeeId: string
    periodStart: Date
    periodEnd: Date
    baseCoverageEvidence: PremiumBaseCoverageEvidence[]
  },
  db: Prisma.TransactionClient = getPrisma()!,
) {
  const review = (code: string) => ({
    employeeId: input.employeeId,
    status: "REVIEW_REQUIRED" as const,
    currency: "PHP",
    segments: [],
    totals: null,
    warnings: [{ code }],
  })
  if (
    !Number.isFinite(input.periodStart.getTime()) ||
    !Number.isFinite(input.periodEnd.getTime()) ||
    input.periodStart >= input.periodEnd
  )
    return review("INVALID_PERIOD")
  const lookback = new Date(input.periodStart.getTime() - 7 * 86400000)
  const candidates = await db.attendanceWorkSession.findMany({
    where: {
      employeeId: input.employeeId,
      startedAt: { gte: lookback, lt: input.periodEnd },
    },
    include: { workday: true, breaks: true },
    orderBy: { startedAt: "asc" },
  })
  const workdayIds = new Set(
    candidates
      .filter((row) => !row.endedAt || row.endedAt > input.periodStart)
      .map((row) => row.workdayId),
  )
  const sessions = candidates.filter((row) => workdayIds.has(row.workdayId))
  if (!sessions.length) return review("ATTENDANCE_EVIDENCE_UNAVAILABLE")
  if (
    sessions.some(
      (row) => !row.endedAt || row.breaks.some((pause) => !pause.endedAt),
    )
  )
    return review("OPEN_ATTENDANCE_EVIDENCE")
  const [compensations, policies, overtime, assignments] = await Promise.all([
    db.employeeCompensation.findMany({
      where: { employeeId: input.employeeId },
      orderBy: { effectiveFrom: "asc" },
    }),
    db.payrollPremiumPolicy.findMany({ include: { rules: true } }),
    db.attendanceAdjustment.findMany({
      where: {
        ...payrollApprovedOvertimeWhere,
        employeeId: input.employeeId,
        proposedStartedAt: { lt: input.periodEnd },
        proposedEndedAt: { gt: lookback },
      },
    }),
    db.payrollPremiumEligibilityAssignment.findMany({
      where: { employeeId: input.employeeId },
      include: { profile: true },
      orderBy: { effectiveFrom: "desc" },
    }),
  ])
  const days = new Map<string, PremiumDayEvidence>()
  const zones = new Set(sessions.map((row) => row.workday.timeZone))
  if (zones.size !== 1) return review("SCHEDULE_CLASSIFICATION_UNAVAILABLE")
  for (const session of sessions) {
    const resolved = await resolveEmployeeInterval(
      input.employeeId,
      session.startedAt,
      session.endedAt!,
      db,
    )
    if (resolved.review) return review(resolved.review)
    for (const segment of resolved.segments) {
      const assignment = assignments.find(
        (row) =>
          row.effectiveFrom.toISOString().slice(0, 10) <= segment.workDate,
      )
      const facts: PremiumDayEvidence = {
        date: segment.workDate,
        assignmentId: assignment?.id ?? null,
        policyId: assignment?.profile.policyId ?? null,
        eligibilityProfileId: assignment?.profile.id ?? null,
        eligibilityLegalReference: assignment?.profile.legalReference ?? null,
        locationCode: assignment?.locationCode ?? null,
        eligibility: segment.eligibility,
        legallyConfirmed: assignment?.profile.legallyConfirmed ?? false,
        isWorkingDay: segment.restDay === null ? null : !segment.restDay,
        holidayCoverageConfirmed: !!segment.holidayCoverageId,
        holidayCoverageId: segment.holidayCoverageId,
        holidayCoverageSource: segment.holidayCoverageSource,
        holidays: segment.holidays,
      }
      const previous = days.get(segment.workDate)
      if (previous && JSON.stringify(previous) !== JSON.stringify(facts))
        return review("CLASSIFICATION_CONFLICT")
      days.set(segment.workDate, facts)
    }
  }
  const evidence: PremiumCalculationInput = {
    employeeId: input.employeeId,
    timeZone: [...zones][0],
    periodStart: input.periodStart.toISOString(),
    periodEnd: input.periodEnd.toISOString(),
    compensationVersions: compensations.map((row) => ({
      id: row.id,
      payType: row.payType,
      baseRate: row.baseRate.toString(),
      currency: row.currency,
      effectiveFrom: row.effectiveFrom.toISOString().slice(0, 10),
      effectiveTo: row.effectiveTo?.toISOString().slice(0, 10) ?? null,
      components: [],
    })),
    policies: policies.map((row) => ({
      id: row.id,
      status: row.status,
      enabled: row.enabled,
      effectiveFrom: row.effectiveFrom.toISOString().slice(0, 10),
      eligibilityGroups: row.eligibilityGroups,
      coverageConfirmed: row.coverageConfirmed,
      monthlyAnnualDays: row.monthlyAnnualDays?.toString() ?? null,
      monthlyNormalHours: row.monthlyNormalHours?.toString() ?? null,
      dailyNormalHours: row.dailyNormalHours?.toString() ?? null,
      nightEnabled: row.nightEnabled,
      nightPercent: row.nightPercent?.toString() ?? null,
      nightStart: row.nightStart,
      nightEnd: row.nightEnd,
      rules: row.rules.map((rule) => ({
        classification: rule.classification,
        firstHours: rule.firstHours?.toString() ?? null,
        overtime: rule.overtime?.toString() ?? null,
      })),
    })),
    days: [...days.values()],
    sessions: sessions.map((row) => {
      const shiftDate = row.workday.workDate.toISOString().slice(0, 10)
      const assignment = assignments.find(
        (item) => item.effectiveFrom.toISOString().slice(0, 10) <= shiftDate,
      )
      const active = policies
        .filter(
          (item) =>
            item.status === "ACTIVE" &&
            item.effectiveFrom.toISOString().slice(0, 10) <= shiftDate,
        )
        .sort((a, b) => b.effectiveFrom.getTime() - a.effectiveFrom.getTime())
      const matching = compensations.filter(
        (item) =>
          item.effectiveFrom.toISOString().slice(0, 10) <= shiftDate &&
          (!item.effectiveTo ||
            item.effectiveTo.toISOString().slice(0, 10) >= shiftDate),
      )
      const policy =
        active.length &&
        active[0].id === assignment?.profile.policyId &&
        active[0].enabled &&
        (!active[1] ||
          active[0].effectiveFrom.getTime() !==
            active[1].effectiveFrom.getTime())
          ? active[0]
          : null
      const basis = matching.length === 1 ? matching[0].payType : null
      const threshold =
        basis === "MONTHLY"
          ? policy?.monthlyOvertimeThresholdMinutes
          : basis === "DAILY"
            ? policy?.dailyOvertimeThresholdMinutes
            : basis === "HOURLY"
              ? policy?.hourlyOvertimeThresholdMinutes
              : null
      return {
        id: row.id,
        employeeId: row.employeeId,
        shiftId: row.workdayId,
        scheduleAssignmentId: row.workday.assignmentId,
        start: row.startedAt.toISOString(),
        end: row.endedAt!.toISOString(),
        breaks: row.breaks.map((pause) => ({
          id: pause.id,
          start: pause.startedAt.toISOString(),
          end: pause.endedAt!.toISOString(),
          isPaid: pause.isPaid,
        })),
        normalMinutes: threshold ?? null,
        normalThresholdReference:
          threshold && policy ? `${policy.id}:${basis}` : null,
      }
    }),
    overtime: overtime.filter(hasTwoStageOvertimeApproval).map((row) => ({
      id: row.id,
      employeeId: row.employeeId,
      sessionId: row.sessionId,
      status: row.status,
      start: row.proposedStartedAt.toISOString(),
      end: row.proposedEndedAt.toISOString(),
      overtimeMinutes: row.overtimeMinutes,
      reviewedById: row.reviewedById,
      reviewedAt: row.reviewedAt?.toISOString() ?? null,
    })),
    baseCoverageEvidence: input.baseCoverageEvidence,
  }
  return { status: "LOADED" as const, evidence }
}

export async function calculateEmployeePremiumEvidence(
  input: Parameters<typeof loadEmployeePremiumInput>[0],
) {
  const loaded = await loadEmployeePremiumInput(input)
  return loaded.status === "LOADED"
    ? calculatePremiumEntitlement(loaded.evidence)
    : loaded
}
