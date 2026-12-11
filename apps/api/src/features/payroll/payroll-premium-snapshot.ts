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

/** Prevent approval from silently omitting unresolved or unpaid premiums. */
export async function assertNoUnpaidPremiumPreviews(
  tx: Prisma.TransactionClient,
  calculationId: string,
  options: { baseOnly?: boolean } = {},
) {
  const records = await tx.payrollRunItem.findMany({
    where: { calculationId },
    select: {
      attendanceSnapshot: true,
      premiumEvidence: { select: { evidence: true } },
    },
  })
  if (!records.length && !options.baseOnly)
    fail(409, "Premium evidence is incomplete. Recalculate and review payroll.")
  for (const record of records) {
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
      const noRecordedWork =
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
            day.sessions.length === 0,
        ) &&
        attendance.overtimeAdjustments.every(
          (adjustment) =>
            adjustment &&
            typeof adjustment === "object" &&
            !Array.isArray(adjustment) &&
            adjustment.status === "REJECTED",
        )
      if (!options.baseOnly && !noRecordedWork)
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
    if (new Prisma.Decimal(amount).gt(0))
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
        premiumResult = evaluate(premiumInput)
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
      const { baseCoverageEvidence: _coverage, ...rest } = value as Record<
        string,
        unknown
      >
      return rest
    }
    if (
      canonicalEvidence(withoutBaseCoverage(saved.premiumInput)) !==
      canonicalEvidence(withoutBaseCoverage(rebuiltEvidence.premiumInput))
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
