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
  const conflicts: { candidate: PremiumClaimCandidate; claimIds: string[] }[] =
    []
  for (const candidate of candidates) {
    const start = new Date(candidate.start),
      end = new Date(candidate.end)
    if (
      !candidate.employeeId ||
      !candidate.sessionId ||
      !Number.isFinite(start.getTime()) ||
      !Number.isFinite(end.getTime()) ||
      start >= end ||
      !["WORK_COMPENSATION", "NIGHT_DIFFERENTIAL"].includes(candidate.category)
    )
      throw new Error("Invalid premium claim interval")
    const rows = await tx.payrollPremiumClaim.findMany({
      where: {
        employeeId: candidate.employeeId,
        category: candidate.category,
        startedAt: { lt: end },
        endedAt: { gt: start },
      },
      select: { id: true },
      orderBy: { id: "asc" },
    })
    if (rows.length)
      conflicts.push({ candidate, claimIds: rows.map((row) => row.id) })
  }
  return conflicts
}
