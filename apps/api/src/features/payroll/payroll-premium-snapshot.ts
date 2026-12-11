import { Prisma } from "../../generated/prisma/client.js"
import {
  hasTwoStageOvertimeApproval,
  payrollApprovedOvertimeWhere,
} from "./payroll-overtime-approval.js"
import { createHash } from "node:crypto"
import { fail } from "../../shared/http-error.js"
import {
  attendanceWorkDate,
  attendanceWorkedMilliseconds,
} from "../attendance/attendance.validation.js"
import {
  calculatePremiumEntitlement,
  premiumClassificationReconciles,
  type PremiumCalculationInput,
} from "./payroll-premium-calculator.js"
import {
  deriveDailyBaseCoverage,
  deriveHourlyBaseCoverage,
} from "./payroll-base-coverage.js"
import { loadEmployeePremiumInput } from "./payroll-premium-evidence.js"
import { financialRules } from "./payroll-premium-policy.js"
import {
  findPremiumClaimConflicts,
  premiumClaimCandidates,
  reconcilePayablePremiumClaims,
} from "./payroll-premium-claims.js"

type PremiumTreatmentDimension =
  | "gross"
  | "sss"
  | "philhealth"
  | "pagibig"
  | "withholding"
  | "regularOrSupplementary"
  | "minimumWageEarner"
  | "thirteenthMonth"
type PremiumTreatment =
  | "INCLUDED"
  | "EXCLUDED"
  | "REGULAR"
  | "SUPPLEMENTARY"
  | "EXEMPT"
  | "UNRESOLVED"
type PremiumTreatmentReview = {
  evidenceDigest: string
  calculationId: string
  itemId: string
  employeeId: string
  segmentId: string
  identity: string
  amount: string
  recordedBy: string
  reviewedBy: string
  reviewedAt: string
  references: Partial<Record<PremiumTreatmentDimension, string>>
  treatments: Record<PremiumTreatmentDimension, PremiumTreatment>
}

/** Resolve only supplied, independently reviewed evidence; this never authorizes payment or claims. */
export function resolvePremiumTreatmentPreview(input: {
  calculationId: string
  itemId: string
  employeeId: string
  evidence: unknown
  earnings: { segmentId: string; identity: string; amount: string }[]
  reviews: PremiumTreatmentReview[]
}) {
  const evidenceDigest = premiumTreatmentEvidenceDigest(input)
  const evidence =
    input.evidence &&
    typeof input.evidence === "object" &&
    !Array.isArray(input.evidence)
      ? (input.evidence as Record<string, unknown>)
      : null
  const saved = evidence?.classifiedEarnings
  if (
    !input.calculationId ||
    !input.itemId ||
    !input.employeeId ||
    evidence?.calculationId !== input.calculationId ||
    evidence?.itemId !== input.itemId ||
    evidence?.employeeId !== input.employeeId ||
    !Array.isArray(saved) ||
    saved.length !== input.earnings.length ||
    saved.some(
      (row, index) =>
        !row ||
        typeof row !== "object" ||
        row.segmentId !== input.earnings[index].segmentId ||
        row.identity !== input.earnings[index].identity ||
        row.amount !== input.earnings[index].amount,
    ) ||
    new Set(input.earnings.map((row) => `${row.segmentId}\0${row.identity}`))
      .size !== input.earnings.length
  )
    throw new Error("Premium treatment evidence does not match the calculation")
  const dimensions: PremiumTreatmentDimension[] = [
    "gross",
    "sss",
    "philhealth",
    "pagibig",
    "withholding",
    "regularOrSupplementary",
    "minimumWageEarner",
    "thirteenthMonth",
  ]
  const binary = new Set<PremiumTreatment>(["INCLUDED", "EXCLUDED"])
  const totals = Object.fromEntries(
    dimensions.map((dimension) => [dimension, new Prisma.Decimal(0)]),
  ) as Record<PremiumTreatmentDimension, Prisma.Decimal>
  const unresolved = new Set<PremiumTreatmentDimension>()
  const entries = input.earnings.map((earning) => {
    if (!/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(earning.amount))
      throw new Error("Invalid premium amount")
    const matching = input.reviews.filter(
      (review) =>
        review.evidenceDigest === evidenceDigest &&
        review.calculationId === input.calculationId &&
        review.itemId === input.itemId &&
        review.employeeId === input.employeeId &&
        review.segmentId === earning.segmentId &&
        review.identity === earning.identity &&
        review.amount === earning.amount &&
        review.recordedBy &&
        review.reviewedBy &&
        review.recordedBy !== review.reviewedBy &&
        Number.isFinite(Date.parse(review.reviewedAt)),
    )
    const review = matching.length === 1 ? matching[0] : undefined
    const treatments = Object.fromEntries(
      dimensions.map((dimension) => {
        const value = review?.treatments?.[dimension]
        const allowed =
          dimension === "regularOrSupplementary"
            ? value === "REGULAR" ||
              value === "SUPPLEMENTARY" ||
              value === "EXEMPT"
            : binary.has(value as PremiumTreatment)
        if (
          !allowed ||
          typeof review?.references?.[dimension] !== "string" ||
          !review.references[dimension]?.trim()
        ) {
          unresolved.add(dimension)
          return [dimension, "UNRESOLVED"]
        }
        if (
          value === "INCLUDED" ||
          value === "REGULAR" ||
          value === "SUPPLEMENTARY"
        )
          totals[dimension] = totals[dimension].plus(earning.amount)
        return [dimension, value]
      }),
    ) as Record<PremiumTreatmentDimension, PremiumTreatment>
    return {
      ...earning,
      treatments,
      review: review
        ? {
            recordedBy: review.recordedBy,
            reviewedBy: review.reviewedBy,
            reviewedAt: review.reviewedAt,
            references: review.references,
          }
        : null,
    }
  })
  return {
    calculationId: input.calculationId,
    itemId: input.itemId,
    employeeId: input.employeeId,
    evidenceDigest,
    entries,
    totals: Object.fromEntries(
      dimensions.map((dimension) => [
        dimension,
        unresolved.has(dimension) ? null : totals[dimension].toFixed(2),
      ]),
    ),
    unresolved: [...unresolved],
    requiresAuthenticatedReview: true as const,
    operationalApproval: "BLOCKED" as const,
  }
}

export function premiumTreatmentEvidenceDigest(input: {
  calculationId: string
  itemId: string
  employeeId: string
  evidence: unknown
}) {
  const stable = (value: unknown): unknown =>
    Array.isArray(value)
      ? value.map(stable)
      : value && typeof value === "object"
        ? Object.fromEntries(
            Object.entries(value)
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([key, item]) => [key, stable(item)]),
          )
        : value
  return createHash("sha256")
    .update(
      JSON.stringify(
        stable({
          calculationId: input.calculationId,
          itemId: input.itemId,
          employeeId: input.employeeId,
          evidence: input.evidence,
        }),
      ),
    )
    .digest("hex")
}

/** Prevent approval from silently omitting unresolved or unpaid premiums. */
export async function assertNoUnpaidPremiumPreviews(
  tx: Prisma.TransactionClient,
  calculationId: string,
  options: { baseOnly?: boolean } = {},
) {
  const records = await tx.payrollRunItem.findMany({
    where: { calculationId },
    select: {
      id: true,
      employeeId: true,
      calculationId: true,
      calculation: { select: { revision: true } },
      status: true,
      grossAmount: true,
      deductionsAmount: true,
      netAmount: true,
      attendanceSnapshot: true,
      premiumEvidence: { select: { evidence: true } },
      components: {
        select: {
          componentType: true,
          status: true,
          sourceId: true,
          amount: true,
          metadata: true,
        },
      },
    },
  })
  if (!records.length && !options.baseOnly)
    fail(409, "Premium evidence is incomplete. Recalculate and review payroll.")
  for (const record of records) {
    const premiums = record.components.filter(
      ({ componentType }) => componentType === "PREMIUM_EARNING",
    )
    if (premiums.some(({ amount }) => amount?.gt(0))) {
      try {
        reconcilePayablePremiumClaims({
          employeeId: record.employeeId,
          itemId: record.id,
          calculationId: record.calculationId,
          revision: record.calculation.revision,
          evidence: record.premiumEvidence?.evidence,
          components: premiums,
        })
      } catch {
        fail(409, "Premium components do not reconcile to claim evidence.")
      }
      if (
        record.status !== "CALCULATED" ||
        record.grossAmount === null ||
        record.deductionsAmount === null ||
        record.netAmount === null ||
        record.components.some(
          ({ status, amount }) => status !== "CALCULATED" || amount === null,
        )
      )
        fail(409, "Premium financial calculation is incomplete.")
      const gross = record.components
        .filter(({ componentType }) => componentType !== "DEDUCTION")
        .reduce(
          (sum, component) => sum.plus(component.amount!),
          new Prisma.Decimal(0),
        )
      const deductions = record.components
        .filter(({ componentType }) => componentType === "DEDUCTION")
        .reduce(
          (sum, component) => sum.plus(component.amount!),
          new Prisma.Decimal(0),
        )
      if (
        !gross.eq(record.grossAmount) ||
        !deductions.eq(record.deductionsAmount) ||
        !gross.minus(deductions).eq(record.netAmount)
      )
        fail(409, "Premium financial totals do not reconcile.")
    }
    for (const component of premiums) {
      if (
        component.status !== "CALCULATED" ||
        !component.amount ||
        component.amount.lt(0)
      )
        fail(
          409,
          "Premium earning components require review before submitting or approving this run.",
        )
    }
    if (!record.premiumEvidence && options.baseOnly) continue
    const evidence = record.premiumEvidence?.evidence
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
    if (evidence.status === "REVIEW_REQUIRED") {
      const attendance = record.attendanceSnapshot
      // Unapproved requests alone cannot establish a payroll entitlement.
      const noPremiumWork =
        premiums.length === 0 &&
        attendance &&
        typeof attendance === "object" &&
        !Array.isArray(attendance) &&
        Array.isArray(attendance.workdays) &&
        Array.isArray(attendance.overtimeAdjustments) &&
        attendance.workdays.every(
          (day) =>
            day &&
            typeof day === "object" &&
            !Array.isArray(day) &&
            Array.isArray(day.sessions) &&
            (day.sessions.length === 0 ||
              evidence.ordinaryAttendanceWithoutPremiumPolicy === true),
        ) &&
        attendance.overtimeAdjustments.every(
          (adjustment) =>
            adjustment &&
            typeof adjustment === "object" &&
            !Array.isArray(adjustment) &&
            ["PENDING", "VERIFIED", "REJECTED"].includes(
              String(adjustment.status),
            ),
        )
      if (!options.baseOnly && !noPremiumWork)
        fail(
          409,
          "Premium evidence requires review. Recalculate and resolve the outstanding work premium before submitting or approving this run.",
        )
      continue
    }
    if (evidence.status === "NOT_APPLICABLE") {
      const input = evidence.premiumInput
      const days =
        input && typeof input === "object" && !Array.isArray(input)
          ? input.days
          : null
      if (
        !Array.isArray(days) ||
        !days.length ||
        !days.every(
          (day) =>
            day &&
            typeof day === "object" &&
            !Array.isArray(day) &&
            day.eligibility === "INELIGIBLE" &&
            day.legallyConfirmed === true &&
            typeof day.eligibilityLegalReference === "string" &&
            day.eligibilityLegalReference.trim(),
        )
      )
        fail(
          409,
          "Premium evidence is incomplete. Recalculate and review payroll.",
        )
      continue
    }
    const claimReview = evidence.claimReview
    if (
      claimReview &&
      typeof claimReview === "object" &&
      !Array.isArray(claimReview) &&
      claimReview.status === "CONFLICT"
    )
      fail(
        409,
        "Premium evidence requires review. A premium claim conflicts with an existing claim.",
      )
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
    if (
      new Prisma.Decimal(amount).gt(0) &&
      !premiums.some(({ amount: value }) => value?.gt(0))
    )
      fail(
        409,
        "A calculated work premium is not included in payroll totals. Review the premium before submitting or approving this run.",
      )
    if (totals.unpricedApprovedRemainderMilliseconds !== 0)
      fail(
        409,
        "Premium evidence requires review. Approved overtime remains unpriced.",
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
      premiumInput.baseCoverageEvidence = [
        ...deriveHourlyBaseCoverage(
          input.employeeId,
          input.calculationId,
          base,
          premiumInput,
        ),
        ...deriveDailyBaseCoverage(
          input.employeeId,
          input.calculationId,
          base,
          premiumInput,
        ),
      ]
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
    classifiedEarnings: calculation.classifiedEarnings,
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

export type IntermediatePremiumBaseItem = {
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
  items: IntermediatePremiumBaseItem[],
  evaluate = calculatePremiumEntitlement,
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
      ...payrollApprovedOvertimeWhere,
      employeeId: { in: employeeIds },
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
        workDate: string
        isWorkingDay: boolean
        requiredMinutes: number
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
    const deriveCoverage = (
      ...args: Parameters<typeof deriveHourlyBaseCoverage>
    ) => [
      ...deriveHourlyBaseCoverage(...args),
      ...deriveDailyBaseCoverage(...args),
    ]
    const provenIntervals = deriveCoverage(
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
        premiumInput.baseCoverageEvidence = deriveCoverage(
          item.employeeId,
          calculationId,
          baseCalculation,
          premiumInput,
        )
        premiumResult = evaluate(premiumInput)
        reviewReason =
          premiumResult.warnings[0]?.code ?? "PREMIUM_RESULT_UNRESOLVED"
      } else reviewReason = loaded.warnings[0]?.code ?? reviewReason
    }
    // Only positively identified daytime work on regular days can proceed
    // without a premium policy. Freshness validation rebuilds these facts.
    const latestHolidays = new Map(holidays.map((row) => [row.holidayId, row]))
    const ordinaryAttendanceWithoutPremiumPolicy =
      !!premiumInput &&
      !policies.some(
        (policy) =>
          policy.status === "ACTIVE" &&
          policy.enabled &&
          policy.effectiveFrom.toISOString().slice(0, 10) <= endDate,
      ) &&
      !overtime.some(
        (row) =>
          row.employeeId === item.employeeId &&
          hasTwoStageOvertimeApproval(row),
      ) &&
      premiumInput.days.length > 0 &&
      premiumInput.days.every(
        (day) =>
          day.isWorkingDay === true &&
          !day.holidays.length &&
          ![...latestHolidays.values()].some(
            (holiday) =>
              holiday.active &&
              holiday.holidayDate.toISOString().slice(0, 10) === day.date,
          ),
      ) &&
      !!attendance.workdays?.every((day) => {
        if (!day.sessions) return false
        if (!day.sessions.length) return true
        if (!day.isWorkingDay || !(day.requiredMinutes > 0)) return false
        const formatter = new Intl.DateTimeFormat("en-GB", {
          timeZone: premiumInput.timeZone,
          hour: "2-digit",
          minute: "2-digit",
        })
        try {
          const intervals = day.sessions.map((session) => ({
            startedAt: new Date(session.startedAt),
            endedAt: new Date(session.endedAt ?? ""),
            breaks: session.breaks.map((pause) => ({
              startedAt: new Date(pause.startedAt),
              endedAt: new Date(pause.endedAt ?? ""),
              isPaid: pause.isPaid,
            })),
          }))
          return (
            attendanceWorkedMilliseconds(intervals) <=
              Math.min(day.requiredMinutes, 480) * 60_000 &&
            intervals.every(
              ({ startedAt, endedAt }) =>
                attendanceWorkDate(startedAt, premiumInput.timeZone) ===
                  day.workDate &&
                attendanceWorkDate(endedAt, premiumInput.timeZone) ===
                  day.workDate &&
                formatter.format(startedAt) >= "06:00" &&
                formatter.format(new Date(endedAt.getTime() - 1)) < "22:00",
            )
          )
        } catch {
          return false
        }
      })
    const candidates =
      premiumResult?.status === "CALCULATED"
        ? premiumClaimCandidates(item.employeeId, premiumResult.segments)
        : []
    const conflicts = await findPremiumClaimConflicts(tx, candidates)
    const classificationsReconcile =
      premiumResult?.status === "CALCULATED" &&
      premiumClassificationReconciles(premiumResult)
    const calculated =
      premiumResult?.status === "CALCULATED" &&
      premiumResult.segments.length > 0 &&
      classificationsReconcile &&
      !conflicts.length
    const notApplicable =
      premiumResult?.status === "CALCULATED" &&
      premiumResult.segments.length === 0 &&
      classificationsReconcile &&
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
    const classifiedEarnings = (premiumResult?.classifiedEarnings ?? []).map(
      (earning) => {
        const policy = policies.find((row) => row.id === earning.policyId)
        const compensation = premiumInput?.compensationVersions.find(
          (row) => row.id === earning.compensationId,
        )
        if (
          !policy ||
          policy.status !== "ACTIVE" ||
          !policy.reviewedBy ||
          !policy.reviewedAt ||
          policy.reviewedBy === policy.createdBy ||
          !compensation
        )
          return earning
        let rules: unknown
        try {
          rules = financialRules(policy.financialTreatmentRules)
        } catch {
          return earning
        }
        if (!Array.isArray(rules)) return earning
        const matching = rules.filter(
          (rule) =>
            rule &&
            typeof rule === "object" &&
            !Array.isArray(rule) &&
            rule.identity === earning.identity &&
            rule.workClassification === earning.workClassification &&
            rule.payBasis === compensation.payType,
        )
        if (matching.length !== 1) return earning
        const rule = matching[0] as {
          treatments: Record<string, string>
          references: Record<string, string>
        }
        const unresolved = Object.entries(rule.treatments)
          .filter(([, value]) => value === "UNRESOLVED")
          .map(([dimension]) => `FINANCIAL_TREATMENT_UNRESOLVED:${dimension}`)
        const reasons = [
          ...earning.unresolvedReasons.filter(
            (reason) => reason !== "FINANCIAL_TREATMENT_UNVERIFIED",
          ),
          ...unresolved,
        ]
        return {
          ...earning,
          treatments: rule.treatments,
          unresolvedReasons: reasons,
          status: reasons.length ? "REVIEW_REQUIRED" : "REVIEWED",
          financialTreatmentEvidence: {
            policyId: policy.id,
            effectiveFrom: policy.effectiveFrom.toISOString().slice(0, 10),
            createdBy: policy.createdBy,
            reviewedBy: policy.reviewedBy,
            reviewedAt: policy.reviewedAt.toISOString(),
            references: rule.references,
            payBasis: compensation.payType,
            earningIdentity: earning.identity,
            workClassification: earning.workClassification,
          },
        }
      },
    )
    const snapshotCoverage = coverageResolved
      ? {
          status: "CALCULATED",
          coverage: "FULL",
          code: "BASE_COVERAGE_VERIFIED",
          reason:
            "All priced intervals reconcile to the saved base calculation.",
          provenIntervals: premiumInput?.baseCoverageEvidence ?? [],
        }
      : { ...assessBasePayCoverage(), provenIntervals }
    const sourceEvidence = JSON.parse(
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
          (row) =>
            row.employeeId === item.employeeId &&
            hasTwoStageOvertimeApproval(row),
        ),
      }),
    )
    const sourceComponents = baseCalculation.components.map(
      ({ id, ...component }) => ({
        id,
        component: {
          ...component,
          amount:
            component.amount === null
              ? null
              : new Prisma.Decimal(component.amount).toFixed(2),
        },
      }),
    )
    let missingReference = false
    const componentReference = (reference: string) => {
      const source = sourceComponents.find(
        ({ id }) => reference === `${calculationId}:${id}`,
      )
      if (!source) {
        missingReference = true
        return null
      }
      return createHash("sha256")
        .update(canonicalEvidence(source.component))
        .digest("hex")
    }
    const stableCoverage =
      premiumInput?.baseCoverageEvidence.map(({ sourceReference, ...row }) => ({
        ...row,
        sourceComponent: componentReference(sourceReference),
      })) ?? []
    const stableSegments = (premiumResult?.segments ?? []).map(
      ({ baseCoverageReference, ...row }) => ({
        ...row,
        sourceComponent: componentReference(baseCoverageReference),
      }),
    )
    const stableEarnings = classifiedEarnings.map(
      ({ baseCoverageReference, ...row }) => ({
        ...row,
        sourceComponent: componentReference(baseCoverageReference),
      }),
    )
    // This fingerprint identifies source evidence; it does not verify freshness or authorize payment.
    const financialBasisFingerprint =
      calculated && !missingReference
        ? createHash("sha256")
            .update(
              canonicalEvidence({
                version: 1,
                runId,
                employeeId: item.employeeId,
                periodStart: startDate,
                periodEnd: endDate,
                base: {
                  ...baseCalculation,
                  grossAmount:
                    baseCalculation.grossAmount === null
                      ? null
                      : new Prisma.Decimal(baseCalculation.grossAmount).toFixed(
                          2,
                        ),
                  components: sourceComponents.map(
                    ({ component }) => component,
                  ),
                },
                premiumInput: premiumInput
                  ? { ...premiumInput, baseCoverageEvidence: stableCoverage }
                  : null,
                segments: stableSegments,
                classifiedEarnings: stableEarnings,
                sourceEvidence,
              }),
            )
            .digest("hex")
        : null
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
        classifiedEarnings,
        financialBasisFingerprint,
        totals: calculated ? (premiumResult?.totals ?? null) : null,
        baseCoverage: snapshotCoverage,
        warnings:
          calculated || notApplicable
            ? []
            : [
                ...(premiumResult?.warnings ?? []),
                {
                  code:
                    premiumResult?.status === "CALCULATED" &&
                    !classificationsReconcile
                      ? "PREMIUM_CLASSIFICATION_RECONCILIATION_REQUIRED"
                      : conflicts.length
                        ? "PREMIUM_CLAIM_CONFLICT"
                        : reviewReason,
                },
              ],
        ordinaryAttendanceWithoutPremiumPolicy,
        premiumSourceEvidence: sourceEvidence,
        baseCalculation,
      } as Prisma.InputJsonValue,
    })
  }
  return previews
}

function canonicalEvidence(value: unknown): string {
  if (value === undefined) return "undefined"
  const normalize = (entry: unknown): unknown => {
    if (Array.isArray(entry))
      return entry
        .map(normalize)
        .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))
    if (entry && typeof entry === "object")
      return Object.fromEntries(
        Object.entries(entry)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([key, item]) => [key, normalize(item)]),
      )
    return entry
  }
  return JSON.stringify(normalize(JSON.parse(JSON.stringify(value))))
}

/** Compare saved premium inputs with live sources in the approval transaction. */
export async function assertPremiumSnapshotsFresh(
  tx: Prisma.TransactionClient,
  input: {
    runId: string
    calculationId: string
    revision: number
    startDate: string
    endDate: string
  },
) {
  const stale = (): never =>
    fail(
      409,
      "Premium evidence changed since calculation. Recalculate and review payroll before submitting or approving this run.",
    )
  const items = await tx.payrollRunItem.findMany({
    where: { calculationId: input.calculationId },
    include: { components: true, premiumEvidence: true },
  })
  const from = new Date(`${input.startDate}T00:00:00.000Z`)
  from.setUTCDate(from.getUTCDate() - 7)
  const until = new Date(`${input.endDate}T00:00:00.000Z`)
  until.setUTCDate(until.getUTCDate() + 2)
  const sessions = await tx.attendanceWorkSession.findMany({
    where: {
      employeeId: { in: items.map((item) => item.employeeId) },
      OR: [
        {
          workday: {
            workDate: {
              gte: new Date(`${input.startDate}T00:00:00.000Z`),
              lte: new Date(`${input.endDate}T00:00:00.000Z`),
            },
          },
        },
        {
          startedAt: { lt: until },
          OR: [
            { startedAt: { gte: from } },
            { endedAt: null },
            { endedAt: { gt: from } },
          ],
        },
      ],
    },
    include: {
      workday: true,
      breaks: true,
      adjustments: {
        where: { type: "CORRECTION", status: { in: ["PENDING", "VERIFIED"] } },
        select: { id: true },
      },
    },
  })
  for (const item of items) {
    const saved = item.attendanceSnapshot
    if (
      !saved ||
      typeof saved !== "object" ||
      Array.isArray(saved) ||
      !Array.isArray(saved.workdays)
    )
      stale()
    const previous = (
      saved as {
        workdays: {
          id: string
          timeZone: string
          sessions: {
            id: string
            startedAt: string
            endedAt: string | null
            breaks: unknown[]
            pendingCorrections: string[]
          }[]
        }[]
      }
    ).workdays.flatMap((day) => {
      if (!Array.isArray(day.sessions)) return stale()
      return day.sessions.map((session) => ({
        id: session.id,
        workdayId: day.id,
        timeZone: day.timeZone,
        startedAt: session.startedAt,
        endedAt: session.endedAt,
        breaks: session.breaks,
        pendingCorrections: session.pendingCorrections,
      }))
    })
    const current = sessions
      .filter((session) => {
        if (session.employeeId !== item.employeeId) return false
        const workDate = session.workday.workDate.toISOString().slice(0, 10)
        const first = attendanceWorkDate(
          session.startedAt,
          session.workday.timeZone,
        )
        const last = session.endedAt
          ? attendanceWorkDate(
              new Date(session.endedAt.getTime() - 1),
              session.workday.timeZone,
            )
          : input.endDate
        return (
          (workDate >= input.startDate && workDate <= input.endDate) ||
          (first <= input.endDate && last >= input.startDate)
        )
      })
      .map((session) => ({
        id: session.id,
        workdayId: session.workdayId,
        timeZone: session.workday.timeZone,
        startedAt: session.startedAt.toISOString(),
        endedAt: session.endedAt?.toISOString() ?? null,
        breaks: session.breaks.map((pause) => ({
          id: pause.id,
          startedAt: pause.startedAt.toISOString(),
          endedAt: pause.endedAt?.toISOString() ?? null,
          isPaid: pause.isPaid,
        })),
        pendingCorrections: session.adjustments.map(({ id }) => id),
      }))
    if (canonicalEvidence(previous) !== canonicalEvidence(current)) stale()
  }
  const current = await buildRunPremiumPreviews(
    tx,
    input.calculationId,
    input.runId,
    input.revision,
    input.startDate,
    input.endDate,
    items,
  )
  for (const item of items) {
    const saved = item.premiumEvidence?.evidence
    const rebuilt = current.find(
      (preview) => preview.itemId === item.id,
    )?.evidence
    if (
      !saved ||
      typeof saved !== "object" ||
      Array.isArray(saved) ||
      !rebuilt ||
      typeof rebuilt !== "object" ||
      Array.isArray(rebuilt)
    )
      return stale()
    const rebuiltEvidence = rebuilt as Record<string, unknown>
    if (
      !saved.premiumSourceEvidence ||
      canonicalEvidence(saved.premiumSourceEvidence) !==
        canonicalEvidence(rebuiltEvidence.premiumSourceEvidence)
    )
      stale()
    const withoutBaseCoverage = (value: unknown) => {
      if (!value || typeof value !== "object" || Array.isArray(value))
        return value
      const rest = { ...(value as Record<string, unknown>) }
      delete rest.baseCoverageEvidence
      return rest
    }
    if (
      canonicalEvidence(withoutBaseCoverage(saved.premiumInput)) !==
      canonicalEvidence(withoutBaseCoverage(rebuiltEvidence.premiumInput))
    )
      stale()
    if (
      saved.ordinaryAttendanceWithoutPremiumPolicy === true &&
      rebuiltEvidence.ordinaryAttendanceWithoutPremiumPolicy !== true
    )
      stale()
    const review = rebuiltEvidence.claimReview
    if (
      review &&
      typeof review === "object" &&
      !Array.isArray(review) &&
      (review as { status?: unknown }).status === "CONFLICT"
    )
      stale()
  }
}

/** Associate already-evaluated evidence with the saved revision in the same transaction. */
export async function persistRunPremiumPreviews(
  tx: Prisma.TransactionClient,
  previews: Prisma.PayrollPremiumEvidenceCreateManyInput[],
) {
  if (previews.length)
    await tx.payrollPremiumEvidence.createMany({ data: previews })
}
