import { Prisma } from "../../generated/prisma/client.js"
import { fail } from "../../shared/http-error.js"
import { attendanceWorkDate } from "../attendance/attendance.validation.js"
import {
  calculatePremiumEntitlement,
  type PremiumCalculationInput,
} from "./payroll-premium-calculator.js"
import { deriveHourlyBaseCoverage } from "./payroll-base-coverage.js"
import { loadEmployeePremiumInput } from "./payroll-premium-evidence.js"
import {
  findPremiumClaimConflicts,
  premiumClaimCandidates,
} from "./payroll-premium-claims.js"

/** Prevent approval from silently omitting a known positive premium preview. */
export async function assertNoUnpaidPremiumPreviews(
  tx: Prisma.TransactionClient,
  calculationId: string,
) {
  const records = await tx.payrollPremiumEvidence.findMany({
    where: { item: { calculationId } },
    select: { evidence: true },
  })
  for (const { evidence } of records) {
    if (!evidence || typeof evidence !== "object" || Array.isArray(evidence))
      fail(
        409,
        "Premium evidence is incomplete. Recalculate and review payroll.",
      )
    if (
      !["CALCULATED", "NOT_APPLICABLE", "REVIEW_REQUIRED"].includes(
        String(evidence.status),
      )
    )
      fail(
        409,
        "Premium evidence is incomplete. Recalculate and review payroll.",
      )
    if (evidence.status !== "CALCULATED") continue
    const totals = evidence.totals
    if (!totals || typeof totals !== "object" || Array.isArray(totals))
      fail(
        409,
        "Premium evidence is incomplete. Recalculate and review payroll.",
      )
    const amount = totals.totalAdditional
    if (
      typeof amount !== "string" ||
      !/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(amount)
    )
      fail(
        409,
        "Premium evidence is incomplete. Recalculate and review payroll.",
      )
    if (new Prisma.Decimal(amount).gt(0))
      fail(
        409,
        "A calculated work premium is not included in payroll totals. Review the premium before submitting or approving this run.",
      )
  }
}

/** Existing base components contain aggregated amounts, not interval allocations. */
export function assessBasePayCoverage() {
  return {
    status: "REVIEW_REQUIRED" as const,
    coverage: "UNRESOLVED" as const,
    code: "BASE_INTERVAL_ALLOCATION_UNAVAILABLE",
    reason:
      "Existing base earnings do not identify the basic amount covered for each attendance interval.",
  }
}

/** Create a detached, reproducible preview. It does not reserve any claims. */
export function preparePremiumSnapshot(input: {
  runId: string
  calculationId: string
  revision: number
  itemId: string
  periodStart: string
  periodEnd: string
  employeeId: string
  baseCalculation: unknown
  premiumInput: PremiumCalculationInput
}) {
  const premiumInput = structuredClone(input.premiumInput)
  if (
    premiumInput.employeeId !== input.employeeId ||
    !input.runId ||
    !input.calculationId ||
    !input.itemId ||
    !Number.isInteger(input.revision) ||
    input.revision < 1
  )
    throw new Error("Invalid payroll evidence identity")
  const start = new Date(premiumInput.periodStart),
    end = new Date(premiumInput.periodEnd)
  const midnight = (instant: Date) => {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: premiumInput.timeZone,
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    }).formatToParts(instant)
    return (
      instant.getUTCMilliseconds() === 0 &&
      ["hour", "minute", "second"].every(
        (type) => parts.find((part) => part.type === type)?.value === "00",
      )
    )
  }
  if (
    !Number.isFinite(start.getTime()) ||
    !Number.isFinite(end.getTime()) ||
    start >= end ||
    !midnight(start) ||
    !midnight(end) ||
    attendanceWorkDate(start, premiumInput.timeZone) !== input.periodStart ||
    attendanceWorkDate(new Date(end.getTime() - 1), premiumInput.timeZone) !==
      input.periodEnd
  )
    throw new Error("Premium interval does not match the payroll period")
  // The current payroll components do not establish interval-specific base coverage.
  // Reject supplied coverage rather than mistaking an assertion for payroll evidence.
  premiumInput.baseCoverageEvidence = []
  if (input.baseCalculation && typeof input.baseCalculation === "object") {
    const base = input.baseCalculation as Parameters<
      typeof deriveHourlyBaseCoverage
    >[2]
    if (Array.isArray(base.components))
      premiumInput.baseCoverageEvidence = deriveHourlyBaseCoverage(
        input.employeeId,
        input.calculationId,
        base,
        premiumInput,
      )
  }
  const calculation = calculatePremiumEntitlement(premiumInput)
  const baseCoverage = {
    ...assessBasePayCoverage(),
    provenIntervals: premiumInput.baseCoverageEvidence,
  }
  const snapshot = {
    schemaVersion: 1,
    runId: input.runId,
    calculationId: input.calculationId,
    revision: input.revision,
    itemId: input.itemId,
    periodStart: input.periodStart,
    periodEnd: input.periodEnd,
    employeeId: input.employeeId,
    status: "REVIEW_REQUIRED" as const,
    baseCoverage,
    baseCalculation: structuredClone(input.baseCalculation),
    premiumInput,
    segments: calculation.segments,
    totals: null,
    warnings: [...calculation.warnings, { code: baseCoverage.code }],
  }
  return snapshot
}

/** Caller supplies the transaction that writes the corresponding payroll item. */
export async function appendPremiumSnapshot(
  tx: Prisma.TransactionClient,
  input: Parameters<typeof preparePremiumSnapshot>[0],
) {
  const item = await tx.payrollRunItem.findUnique({
    where: { id: input.itemId },
    include: {
      components: true,
      calculation: { include: { run: { include: { period: true } } } },
    },
  })
  if (
    !item ||
    item.employeeId !== input.employeeId ||
    item.calculation.id !== input.calculationId ||
    item.calculation.revision !== input.revision ||
    item.calculation.runId !== input.runId ||
    item.calculation.run.period.startDate.toISOString().slice(0, 10) !==
      input.periodStart ||
    item.calculation.run.period.endDate.toISOString().slice(0, 10) !==
      input.periodEnd
  )
    throw new Error("Premium evidence does not match the payroll revision")
  const snapshot = preparePremiumSnapshot({
    ...input,
    baseCalculation: {
      status: item.status,
      grossAmount: item.grossAmount?.toString() ?? null,
      compensationSnapshot: item.compensationSnapshot,
      attendanceSnapshot: item.attendanceSnapshot,
      warnings: item.warnings,
      blocks: item.blocks,
      components: item.components.map((component) => ({
        id: component.id,
        componentType: component.componentType,
        status: component.status,
        sourceId: component.sourceId,
        amount: component.amount?.toString() ?? null,
        metadata: component.metadata,
      })),
    },
  })
  const candidates = premiumClaimCandidates(input.employeeId, snapshot.segments)
  const conflicts = await findPremiumClaimConflicts(tx, candidates)
  return tx.payrollPremiumEvidence.create({
    data: {
      itemId: item.id,
      evidence: {
        ...snapshot,
        claimReview: {
          status: candidates.length
            ? conflicts.length
              ? "CONFLICT"
              : "AVAILABLE_PREVIEW"
            : "NOT_EVALUATED",
          candidates,
          conflicts,
        },
      } as unknown as Prisma.InputJsonValue,
    },
  })
}

type PremiumPreviewItem = {
  id: string
  employeeId: string
  status: string
  grossAmount: { toString(): string } | null
  compensationSnapshot: unknown
  attendanceSnapshot: unknown
  warnings: unknown
  blocks: unknown
  components: {
    id: string
    componentType: string
    status: string
    sourceId: string | null
    amount: { toString(): string } | null
    metadata: unknown
  }[]
}

/** Calculate evidence independently of persistence, so payroll can reuse it before deductions. */
export async function buildRunPremiumPreviews(
  tx: Prisma.TransactionClient,
  calculationId: string,
  runId: string,
  revision: number,
  startDate: string,
  endDate: string,
  items: PremiumPreviewItem[],
) {
  if (!items.length) return []
  const employeeIds = items.map((item) => item.employeeId)
  const from = new Date(`${startDate}T00:00:00.000Z`)
  from.setUTCDate(from.getUTCDate() - 7)
  const until = new Date(`${endDate}T00:00:00.000Z`)
  until.setUTCDate(until.getUTCDate() + 2)
  const policies = await tx.payrollPremiumPolicy.findMany({
    where: { effectiveFrom: { lte: until } },
    include: { rules: true },
    orderBy: [{ effectiveFrom: "asc" }, { id: "asc" }],
  })
  const eligibility = await tx.payrollPremiumEligibilityAssignment.findMany({
    where: { employeeId: { in: employeeIds }, effectiveFrom: { lte: until } },
    include: { profile: true },
    orderBy: [{ effectiveFrom: "asc" }, { id: "asc" }],
  })
  const schedules = await tx.attendancePolicyAssignment.findMany({
    where: {
      employeeId: { in: employeeIds },
      effectiveFrom: { lte: until },
      OR: [{ effectiveUntil: null }, { effectiveUntil: { gt: from } }],
    },
    include: { policy: { include: { days: true } } },
    orderBy: [{ effectiveFrom: "asc" }, { id: "asc" }],
  })
  const relevantHolidayIds = await tx.payrollHolidayRevision.findMany({
    where: { holidayDate: { gte: from, lte: until } },
    select: { holidayId: true },
    distinct: ["holidayId"],
  })
  const holidays = await tx.payrollHolidayRevision.findMany({
    where: {
      holidayId: { in: relevantHolidayIds.map((row) => row.holidayId) },
    },
    orderBy: [{ holidayId: "asc" }, { revision: "asc" }],
  })
  const coverage = await tx.payrollHolidayCoverage.findMany({
    where: {
      year: { gte: from.getUTCFullYear(), lte: until.getUTCFullYear() },
    },
    orderBy: [{ year: "asc" }, { locationCode: "asc" }],
  })
  const overtime = await tx.attendanceAdjustment.findMany({
    where: {
      employeeId: { in: employeeIds },
      type: "OVERTIME",
      proposedStartedAt: { lt: until },
      proposedEndedAt: { gt: from },
    },
    select: {
      id: true,
      employeeId: true,
      sessionId: true,
      type: true,
      status: true,
      overtimeMinutes: true,
      proposedStartedAt: true,
      proposedEndedAt: true,
      requestedById: true,
      verifiedById: true,
      verifiedAt: true,
      reviewedById: true,
      reviewedAt: true,
    },
    orderBy: [{ proposedStartedAt: "asc" }, { id: "asc" }],
  })
  const previews: Prisma.PayrollPremiumEvidenceCreateManyInput[] = []
  for (const item of items) {
    const baseCalculation = {
      status: item.status,
      grossAmount: item.grossAmount?.toString() ?? null,
      compensationSnapshot: item.compensationSnapshot,
      attendanceSnapshot: item.attendanceSnapshot,
      warnings: item.warnings,
      blocks: item.blocks,
      components: item.components.map((component) => ({
        id: component.id,
        componentType: component.componentType,
        status: component.status,
        sourceId: component.sourceId,
        amount: component.amount?.toString() ?? null,
        metadata: component.metadata,
      })),
    }
    const attendance = item.attendanceSnapshot as unknown as {
      workdays?: {
        sessions?: {
          id: string
          startedAt: string
          endedAt: string | null
          breaks: {
            id: string
            startedAt: string
            endedAt: string | null
            isPaid: boolean
          }[]
        }[]
      }[]
    }
    const sessions = Array.isArray(attendance?.workdays)
      ? attendance.workdays.flatMap((day) =>
          Array.isArray(day.sessions)
            ? day.sessions
                .filter(
                  (session) =>
                    !!session.endedAt &&
                    session.breaks?.every((pause) => !!pause.endedAt),
                )
                .map((session) => ({
                  id: session.id,
                  start: session.startedAt,
                  end: session.endedAt!,
                  breaks: session.breaks.map((pause) => ({
                    id: pause.id,
                    start: pause.startedAt,
                    end: pause.endedAt!,
                    isPaid: pause.isPaid,
                  })),
                }))
            : [],
        )
      : []
    const provenIntervals = deriveHourlyBaseCoverage(
      item.employeeId,
      calculationId,
      baseCalculation,
      {
        sessions,
        compensationVersions: Array.isArray(item.compensationSnapshot)
          ? (item.compensationSnapshot as unknown as PremiumCalculationInput["compensationVersions"])
          : [],
      },
    )
    let premiumResult: ReturnType<typeof calculatePremiumEntitlement> | null =
      null
    let premiumInput: PremiumCalculationInput | null = null
    let reviewReason = sessions.length
      ? "BASE_INTERVAL_ALLOCATION_UNAVAILABLE"
      : "ATTENDANCE_EVIDENCE_UNAVAILABLE"
    const zones = Array.isArray(attendance?.workdays)
      ? [
          ...new Set(
            attendance.workdays.flatMap((day) => {
              const zone = (day as { timeZone?: unknown }).timeZone
              return typeof zone === "string" &&
                Array.isArray(day.sessions) &&
                day.sessions.length
                ? [zone]
                : []
            }),
          ),
        ]
      : []
    if (provenIntervals.length && zones.length !== 1)
      reviewReason = "SCHEDULE_CLASSIFICATION_UNAVAILABLE"
    if (sessions.length && zones.length === 1) {
      const [bounds] = await tx.$queryRaw<
        { start: Date; end: Date }[]
      >`SELECT ${startDate}::date::timestamp AT TIME ZONE ${zones[0]} AS start, (${endDate}::date + 1)::timestamp AT TIME ZONE ${zones[0]} AS "end"`
      const loaded = await loadEmployeePremiumInput(
        {
          employeeId: item.employeeId,
          periodStart: bounds.start,
          periodEnd: bounds.end,
          baseCoverageEvidence: [],
        },
        tx,
      )
      if (loaded.status === "LOADED") {
        premiumInput = loaded.evidence
        premiumInput.baseCoverageEvidence = deriveHourlyBaseCoverage(
          item.employeeId,
          calculationId,
          baseCalculation,
          premiumInput,
        )
        premiumResult = calculatePremiumEntitlement(premiumInput)
        reviewReason =
          premiumResult.warnings[0]?.code ?? "PREMIUM_RESULT_UNRESOLVED"
      } else reviewReason = loaded.warnings[0]?.code ?? reviewReason
    }
    const candidates =
      premiumResult?.status === "CALCULATED"
        ? premiumClaimCandidates(item.employeeId, premiumResult.segments)
        : []
    const conflicts = await findPremiumClaimConflicts(tx, candidates)
    const calculated =
      premiumResult?.status === "CALCULATED" &&
      premiumResult.segments.length > 0 &&
      !conflicts.length
    const notApplicable =
      premiumResult?.status === "CALCULATED" &&
      premiumResult.segments.length === 0 &&
      !!premiumInput?.days.length &&
      premiumInput.days.every(
        (day) =>
          day.eligibility === "INELIGIBLE" &&
          day.legallyConfirmed &&
          !!day.eligibilityLegalReference?.trim(),
      )
    const coverageResolved =
      premiumResult?.status === "CALCULATED" &&
      premiumResult.segments.length > 0
    const snapshotCoverage = coverageResolved
      ? {
          status: "CALCULATED",
          coverage: "FULL",
          code: "BASE_COVERAGE_VERIFIED",
          reason:
            "All priced intervals reconcile to the saved hourly base calculation.",
          provenIntervals: premiumInput?.baseCoverageEvidence ?? [],
        }
      : { ...assessBasePayCoverage(), provenIntervals }
    previews.push({
      itemId: item.id,
      evidence: {
        schemaVersion: 1,
        runId,
        calculationId,
        revision,
        itemId: item.id,
        employeeId: item.employeeId,
        periodStart: startDate,
        periodEnd: endDate,
        status: calculated
          ? "CALCULATED"
          : notApplicable
            ? "NOT_APPLICABLE"
            : "REVIEW_REQUIRED",
        claimReview: candidates.length
          ? {
              status: conflicts.length ? "CONFLICT" : "AVAILABLE_PREVIEW",
              candidates,
              conflicts,
            }
          : { status: "NOT_EVALUATED", candidates: [], conflicts: [] },
        premiumInput,
        segments: premiumResult?.segments ?? [],
        totals: calculated ? (premiumResult?.totals ?? null) : null,
        baseCoverage: snapshotCoverage,
        warnings:
          calculated || notApplicable
            ? []
            : [
                ...(premiumResult?.warnings ?? []),
                {
                  code: conflicts.length
                    ? "PREMIUM_CLAIM_CONFLICT"
                    : reviewReason,
                },
              ],
        premiumSourceEvidence: JSON.parse(
          JSON.stringify({
            policies,
            eligibility: eligibility.filter(
              (row) => row.employeeId === item.employeeId,
            ),
            schedules: schedules.filter(
              (row) => row.employeeId === item.employeeId,
            ),
            holidays,
            coverage,
            overtime: overtime.filter(
              (row) => row.employeeId === item.employeeId,
            ),
          }),
        ),
        baseCalculation,
      } as Prisma.InputJsonValue,
    })
  }
  return previews
}

/** Associate already-evaluated evidence with the saved revision in the same transaction. */
export async function persistRunPremiumPreviews(
  tx: Prisma.TransactionClient,
  previews: Prisma.PayrollPremiumEvidenceCreateManyInput[],
) {
  if (previews.length)
    await tx.payrollPremiumEvidence.createMany({ data: previews })
}
