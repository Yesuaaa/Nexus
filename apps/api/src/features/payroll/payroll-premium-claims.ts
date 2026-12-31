import type { Prisma } from "../../generated/prisma/client.js"
import { Prisma as PrismaRuntime } from "../../generated/prisma/client.js"

export type PremiumClaimCandidate = {
  employeeId: string
  sessionId: string
  overtimeId: string | null
  category: "WORK_COMPENSATION" | "NIGHT_DIFFERENTIAL"
  start: string
  end: string
}

export type ReconciledPremiumClaim = PremiumClaimCandidate & {
  evidenceId: string
}

export async function loadReconciledPremiumClaims(
  tx: Prisma.TransactionClient,
  calculationId: string,
): Promise<ReconciledPremiumClaim[]> {
  const items = await tx.payrollRunItem.findMany({
    where: { calculationId },
    select: {
      id: true,
      employeeId: true,
      calculation: { select: { revision: true } },
      premiumEvidence: { select: { id: true, evidence: true } },
      components: { where: { componentType: "PREMIUM_EARNING" } },
    },
  })
  return items.flatMap((item) => {
    if (!item.components.length) return []
    if (!item.premiumEvidence)
      throw new Error("Premium claim evidence is missing")
    return reconcilePayablePremiumClaims({
      employeeId: item.employeeId,
      itemId: item.id,
      calculationId,
      revision: item.calculation.revision,
      evidence: item.premiumEvidence.evidence,
      components: item.components,
    }).map((candidate) => ({
      ...candidate,
      evidenceId: item.premiumEvidence!.id,
    }))
  })
}

export async function reserveReconciledPremiumClaims(
  tx: Prisma.TransactionClient,
  candidates: ReconciledPremiumClaim[],
) {
  if (!candidates.length) return
  await tx.payrollPremiumClaim.createMany({
    data: candidates.map(({ start, end, ...candidate }) => ({
      ...candidate,
      startedAt: new Date(start),
      endedAt: new Date(end),
    })),
  })
}

type PayableComponent = {
  componentType: string
  status: string
  sourceId: string | null
  amount: { toString(): string } | string | null
  metadata: unknown
}

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}

/** Reconcile immutable classified earnings to persisted components and claim intervals. */
export function reconcilePayablePremiumClaims(input: {
  employeeId: string
  itemId: string
  calculationId: string
  revision: number
  evidence: unknown
  components: PayableComponent[]
}): PremiumClaimCandidate[] {
  const invalid = (): never => {
    throw new Error("Premium components do not reconcile to claim evidence")
  }
  const evidence = record(input.evidence)
  const claimReview = record(evidence.claimReview)
  const totals = record(evidence.totals)
  if (
    evidence.employeeId !== input.employeeId ||
    evidence.itemId !== input.itemId ||
    evidence.calculationId !== input.calculationId ||
    evidence.revision !== input.revision ||
    evidence.status !== "CALCULATED" ||
    claimReview.status !== "AVAILABLE_PREVIEW" ||
    typeof evidence.financialBasisFingerprint !== "string" ||
    !Array.isArray(evidence.segments) ||
    !Array.isArray(evidence.classifiedEarnings) ||
    !Array.isArray(claimReview.candidates) ||
    totals.unpricedApprovedRemainderMilliseconds !== 0
  )
    return invalid()
  const amount = (value: unknown) => {
    const text =
      typeof value === "string"
        ? value
        : value && typeof value === "object"
          ? String(value)
          : ""
    if (!/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(text)) return invalid()
    return new PrismaRuntime.Decimal(text)
  }
  const components = input.components.filter(
    ({ componentType }) => componentType === "PREMIUM_EARNING",
  )
  const seen = new Set<string>()
  const segmentTotals = new Map<string, PrismaRuntime.Decimal>()
  let total = new PrismaRuntime.Decimal(0)
  const rows = evidence.classifiedEarnings.map(record)
  for (const row of rows) {
    const value = amount(row.amount)
    if (value.isZero()) continue
    const treatment = record(row.treatments)
    const review = record(row.financialTreatmentEvidence)
    if (
      row.status !== "REVIEWED" ||
      !Array.isArray(row.unresolvedReasons) ||
      row.unresolvedReasons.length ||
      treatment.gross !== "INCLUDED" ||
      [
        "gross",
        "sss",
        "philhealth",
        "pagibig",
        "withholding",
        "regularOrSupplementary",
        "minimumWageEarner",
        "thirteenthMonth",
      ].some(
        (dimension) =>
          typeof treatment[dimension] !== "string" ||
          treatment[dimension] === "UNRESOLVED",
      ) ||
      !row.segmentId ||
      !row.identity ||
      !review.reviewedBy ||
      !review.createdBy ||
      review.reviewedBy === review.createdBy ||
      !review.reviewedAt ||
      review.policyId !== row.policyId ||
      review.earningIdentity !== row.identity ||
      review.workClassification !== row.workClassification ||
      ![
        "OVERTIME",
        "ADDITIONAL_BASIC_COMPENSATION",
        "NIGHT_DIFFERENTIAL",
        "REGULAR_HOLIDAY_PREMIUM",
        "SPECIAL_NON_WORKING_HOLIDAY_PREMIUM",
        "SPECIAL_WORKING_DAY_TREATMENT",
        "REST_DAY_PREMIUM",
        "ORDINARY_WORK",
      ].includes(String(row.identity))
    )
      return invalid()
    const key = `${row.segmentId}\0${row.identity}`
    if (seen.has(key)) return invalid()
    seen.add(key)
    const matches = components.filter((component) => {
      const metadata = record(component.metadata)
      return (
        metadata.segmentId === row.segmentId &&
        metadata.premiumIdentity === row.identity
      )
    })
    if (matches.length !== 1) return invalid()
    const component = matches[0]!,
      metadata = record(component.metadata)
    if (
      component.status !== "CALCULATED" ||
      !amount(component.amount).eq(value) ||
      component.sourceId !== row.overtimeId ||
      metadata.sessionId !== row.sessionId ||
      metadata.compensationId !== row.compensationId ||
      metadata.policyId !== row.policyId ||
      metadata.premiumEvidenceFingerprint !==
        evidence.financialBasisFingerprint ||
      typeof metadata.premiumBasisReviewId !== "string"
    )
      return invalid()
    const segment = evidence.segments
      .map(record)
      .filter((entry) => entry.segmentId === row.segmentId)
    if (
      segment.length !== 1 ||
      segment[0]!.sessionId !== row.sessionId ||
      segment[0]!.overtimeId !== row.overtimeId ||
      segment[0]!.start !== row.start ||
      segment[0]!.end !== row.end ||
      segment[0]!.policyId !== row.policyId ||
      segment[0]!.compensationId !== row.compensationId ||
      segment[0]!.classification !== row.workClassification ||
      segment[0]!.timeKind !== row.timeKind ||
      (row.identity === "OVERTIME" && segment[0]!.timeKind !== "OVERTIME") ||
      (row.identity === "NIGHT_DIFFERENTIAL" && segment[0]!.night !== true)
    )
      return invalid()
    const category =
      row.identity === "NIGHT_DIFFERENTIAL"
        ? "NIGHT_DIFFERENTIAL"
        : "WORK_COMPENSATION"
    const group = `${row.segmentId}\0${category}`
    segmentTotals.set(
      group,
      (segmentTotals.get(group) ?? new PrismaRuntime.Decimal(0)).plus(value),
    )
    total = total.plus(value)
  }
  if (
    !components.length ||
    components.length !== seen.size ||
    !total.eq(amount(totals.totalAdditional))
  )
    return invalid()
  const segments = evidence.segments.map(record)
  const expected: PremiumClaimCandidate[] = []
  for (const segment of segments) {
    if (
      typeof segment.segmentId !== "string" ||
      typeof segment.sessionId !== "string" ||
      typeof segment.start !== "string" ||
      typeof segment.end !== "string" ||
      !(segment.overtimeId === null || typeof segment.overtimeId === "string")
    )
      return invalid()
    if (
      !Number.isFinite(Date.parse(segment.start)) ||
      !Number.isFinite(Date.parse(segment.end)) ||
      Date.parse(segment.start) >= Date.parse(segment.end)
    )
      return invalid()
    const work = amount(segment.additionalPremium).plus(
      amount(segment.overtimeEarnings),
    )
    const night = amount(segment.nightDifferential)
    for (const [category, value] of [
      ["WORK_COMPENSATION", work],
      ["NIGHT_DIFFERENTIAL", night],
    ] as const) {
      const classified =
        segmentTotals.get(`${segment.segmentId}\0${category}`) ??
        new PrismaRuntime.Decimal(0)
      if (!classified.eq(value)) return invalid()
      if (value.gt(0))
        expected.push({
          employeeId: input.employeeId,
          sessionId: segment.sessionId,
          overtimeId: segment.overtimeId as string | null,
          category,
          start: segment.start,
          end: segment.end,
        })
    }
  }
  const key = (candidate: PremiumClaimCandidate) =>
    JSON.stringify([
      candidate.employeeId,
      candidate.sessionId,
      candidate.overtimeId,
      candidate.category,
      candidate.start,
      candidate.end,
    ])
  const generated = premiumClaimCandidates(
    input.employeeId,
    segments as Parameters<typeof premiumClaimCandidates>[1],
  )
  const candidateKeys = claimReview.candidates
    .map((entry) => key(record(entry) as PremiumClaimCandidate))
    .sort()
  const expectedKeys = expected.map(key).sort()
  if (
    new Set(expectedKeys).size !== expectedKeys.length ||
    JSON.stringify(candidateKeys) !== JSON.stringify(expectedKeys) ||
    JSON.stringify(generated.map(key).sort()) !== JSON.stringify(expectedKeys)
  )
    return invalid()
  return expected
}

/** Propose separate ownership for additional work compensation and night differential. */
export function premiumClaimCandidates(
  employeeId: string,
  segments: {
    sessionId: string
    overtimeId: string | null
    start: string
    end: string
    additionalPremium: string
    overtimeEarnings: string
    nightDifferential: string
  }[],
): PremiumClaimCandidate[] {
  return segments.flatMap((segment) => {
    const candidate = {
      employeeId,
      sessionId: segment.sessionId,
      overtimeId: segment.overtimeId,
      start: segment.start,
      end: segment.end,
    }
    return [
      ...(new PrismaRuntime.Decimal(segment.additionalPremium)
        .plus(segment.overtimeEarnings)
        .gt(0)
        ? [{ ...candidate, category: "WORK_COMPENSATION" as const }]
        : []),
      ...(new PrismaRuntime.Decimal(segment.nightDifferential).gt(0)
        ? [{ ...candidate, category: "NIGHT_DIFFERENTIAL" as const }]
        : []),
    ]
  })
}

/** Read-only preview; the exclusion constraint remains the final concurrency guard. */
export async function findPremiumClaimConflicts(
  tx: Prisma.TransactionClient,
  candidates: PremiumClaimCandidate[],
) {
  const intervals = candidates.map((candidate) => {
    const start = new Date(candidate.start)
    const end = new Date(candidate.end)
    if (
      !candidate.employeeId ||
      !candidate.sessionId ||
      !Number.isFinite(start.getTime()) ||
      !Number.isFinite(end.getTime()) ||
      start >= end ||
      !["WORK_COMPENSATION", "NIGHT_DIFFERENTIAL"].includes(candidate.category)
    )
      throw new Error("Invalid premium claim interval")
    return { candidate, start, end }
  })
  const conflicts: { candidate: PremiumClaimCandidate; claimIds: string[] }[] =
    []
  // Bound the query parameters, but avoid one database round trip per priced
  // segment while the payroll approval holds the attendance source barrier.
  for (let offset = 0; offset < intervals.length; offset += 100) {
    const batch = intervals.slice(offset, offset + 100)
    const rows = await tx.payrollPremiumClaim.findMany({
      where: {
        OR: batch.map(({ candidate, start, end }) => ({
          employeeId: candidate.employeeId,
          category: candidate.category,
          startedAt: { lt: end },
          endedAt: { gt: start },
        })),
      },
      select: {
        id: true,
        employeeId: true,
        category: true,
        startedAt: true,
        endedAt: true,
      },
      orderBy: { id: "asc" },
    })
    for (const { candidate, start, end } of batch) {
      const claimIds = rows
        .filter(
          (row) =>
            row.employeeId === candidate.employeeId &&
            row.category === candidate.category &&
            row.startedAt < end &&
            row.endedAt > start,
        )
        .map(({ id }) => id)
      if (claimIds.length) conflicts.push({ candidate, claimIds })
    }
  }
  return conflicts
}
