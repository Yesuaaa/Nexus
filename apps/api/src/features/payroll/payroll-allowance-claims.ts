import type { Prisma } from "../../generated/prisma/client.js"
import { fail } from "../../shared/http-error.js"
import { isUuidV4 } from "../../shared/validation.js"
import { nominalMonthlyPeriod } from "./payroll-periods.js"

export const allowanceOwningPeriods = {
  isTransitionAdjustment: false,
  isBenefitRelease: false,
  run: { isNot: null },
} satisfies Prisma.PayrollPeriodWhereInput

const key = (date: Date) => date.toISOString().slice(0, 10)
const date = (day: string) => new Date(`${day}T00:00:00.000Z`)
const dayKey = (value: unknown): value is string =>
  typeof value === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(date(value).getTime()) &&
  key(date(value)) === value

export function allowanceClaimSlots(metadata: Prisma.JsonValue) {
  if (
    !metadata ||
    typeof metadata !== "object" ||
    Array.isArray(metadata) ||
    metadata.allowanceProration !== "NON_PRORATABLE"
  )
    return []
  const {
    allowanceLineageId: lineageId,
    nominalMonth,
    entitlementDate,
    entitlementSlots,
  } = metadata
  if (
    !isUuidV4(lineageId) ||
    !dayKey(nominalMonth) ||
    !nominalMonth.endsWith("-01") ||
    !dayKey(entitlementDate) ||
    !entitlementDate.startsWith(nominalMonth.slice(0, 7)) ||
    (entitlementSlots !== "1" &&
      entitlementSlots !== "2" &&
      entitlementSlots !== "1,2")
  )
    fail(
      409,
      "The calculated allowance entitlement is invalid. Recalculate the run.",
    )
  return entitlementSlots.split(",").map((slot) => ({
    lineageId,
    nominalMonth: date(nominalMonth),
    entitlementDate: date(entitlementDate),
    slot: Number(slot),
  }))
}

export async function revalidateAllowanceApproval(
  tx: Prisma.TransactionClient,
  run: {
    period: { id: string; startDate: Date; endDate: Date }
    transitionTargetRunId?: string | null
  },
  revision: { id: string; calculatedAt: Date },
  approve: boolean,
) {
  if (run.transitionTargetRunId) return
  const lines = await tx.payrollRunItemComponent.findMany({
    where: {
      componentType: "ALLOWANCE",
      status: "CALCULATED",
      item: { calculationId: revision.id },
    },
    select: { metadata: true, item: { select: { employeeId: true } } },
  })
  const hasClassified = lines.some(
    ({ metadata }) =>
      metadata &&
      typeof metadata === "object" &&
      !Array.isArray(metadata) &&
      metadata.allowanceLineageId,
  )
  const nominal = nominalMonthlyPeriod(key(run.period.startDate))
  const scope = { payrollRunItems: { some: { calculationId: revision.id } } }
  const changedEmployment = await tx.payrollEmploymentPeriod.findFirst({
    where: {
      employee: {
        ...scope,
        compensations: {
          some: {
            effectiveFrom: { lte: date(nominal.endDate) },
            OR: [
              { effectiveTo: null },
              { effectiveTo: { gte: date(nominal.startDate) } },
            ],
            components: {
              some: { type: "ALLOWANCE", allowanceBasis: { not: null } },
            },
          },
        },
      },
      updatedAt: { gt: revision.calculatedAt },
      startDate: { lte: date(nominal.endDate) },
    },
    select: { id: true },
  })
  const changedAllowance = await tx.employeeCompensation.findFirst({
    where: {
      employee: scope,
      updatedAt: { gt: revision.calculatedAt },
      effectiveFrom: { lte: date(nominal.endDate) },
      components: {
        some: { type: "ALLOWANCE", allowanceBasis: { not: null } },
      },
    },
    select: { id: true },
  })
  if (changedEmployment || changedAllowance)
    fail(
      409,
      "Allowance or employment evidence changed. Recalculate the payroll revision.",
    )
  if (!hasClassified) return
  const claims = lines.flatMap(({ metadata, item }) =>
    allowanceClaimSlots(metadata).map((claim) => ({
      ...claim,
      employeeId: item.employeeId,
      calculationId: revision.id,
    })),
  )
  for (const claim of claims) {
    const owners = await tx.payrollPeriod.findMany({
      where: {
        ...allowanceOwningPeriods,
        startDate: { lte: claim.entitlementDate },
        endDate: { gte: claim.entitlementDate },
      },
      select: { id: true },
      take: 2,
    })
    if (owners.length !== 1 || owners[0]!.id !== run.period.id)
      fail(
        409,
        "An allowance entitlement does not have a unique owning payroll run.",
      )
    if (
      await tx.payrollAllowanceClaim.findUnique({
        where: {
          employeeId_lineageId_nominalMonth_slot: {
            employeeId: claim.employeeId,
            lineageId: claim.lineageId,
            nominalMonth: claim.nominalMonth,
            slot: claim.slot,
          },
        },
        select: { calculationId: true },
      })
    )
      fail(
        409,
        "An approved payroll revision already claims this allowance installment.",
      )
  }
  if (approve && claims.length) {
    const inserted = await tx.payrollAllowanceClaim.createMany({
      data: claims,
      skipDuplicates: true,
    })
    if (inserted.count !== claims.length)
      fail(
        409,
        "An approved payroll revision already claims this allowance installment.",
      )
  }
}

export async function readAllowanceTransitionCoverage(
  tx: Prisma.TransactionClient,
  configuration: { id: string; frequency: string; effectiveFrom: Date },
  month: { startDate: string; endDate: string },
) {
  const covered = new Map<string, Record<string, number>>()
  const transitionStart = key(configuration.effectiveFrom)
  if (
    configuration.frequency !== "SEMI_MONTHLY" ||
    transitionStart <= month.startDate ||
    transitionStart > month.endDate
  )
    return { covered, transitionStart: undefined }
  const previous = await tx.payrollConfiguration.findFirst({
    where: {
      effectiveFrom: { lt: configuration.effectiveFrom },
      effectiveTo: new Date(configuration.effectiveFrom.getTime() - 86_400_000),
    },
    select: { id: true, frequency: true },
  })
  if (previous?.frequency !== "MONTHLY")
    return { covered, transitionStart: undefined }
  const rows = await tx.payrollRunItemComponent.findMany({
    where: {
      componentType: "ALLOWANCE",
      status: "CALCULATED",
      item: {
        calculation: {
          approvalEvents: { some: { action: "PAYROLL_APPROVED" } },
          status: "COMPLETE",
          run: {
            status: "APPROVED",
            period: {
              configurationId: previous.id,
              startDate: { lt: configuration.effectiveFrom },
              endDate: { gte: date(month.startDate) },
            },
          },
        },
      },
    },
    select: {
      sourceId: true,
      metadata: true,
      item: {
        select: {
          employeeId: true,
          calculation: {
            select: {
              run: {
                select: {
                  period: { select: { startDate: true, endDate: true } },
                },
              },
            },
          },
        },
      },
    },
  })
  for (const row of rows) {
    const metadata = row.metadata
    const identity =
      metadata &&
      typeof metadata === "object" &&
      !Array.isArray(metadata) &&
      typeof metadata.allowanceLineageId === "string"
        ? metadata.allowanceLineageId
        : row.sourceId
    if (!identity) continue
    const period = row.item.calculation.run.period
    const days = new Set<string>()
    if (
      metadata &&
      typeof metadata === "object" &&
      !Array.isArray(metadata) &&
      typeof metadata.allowanceSegments === "string" &&
      metadata.allowanceProration !== "NON_PRORATABLE"
    ) {
      try {
        const segments: unknown = JSON.parse(metadata.allowanceSegments)
        if (Array.isArray(segments))
          for (const segment of segments)
            if (dayKey(segment?.day)) days.add(segment.day)
      } catch {
        continue
      }
    } else {
      for (
        let time = Math.max(
          period.startDate.getTime(),
          date(month.startDate).getTime(),
        );
        time <= period.endDate.getTime() &&
        time < configuration.effectiveFrom.getTime();
        time += 86_400_000
      )
        days.add(key(new Date(time)))
    }
    const existing = covered.get(row.item.employeeId) ?? {}
    for (const day of days) {
      if (day < month.startDate || day >= transitionStart) continue
      const identityDay = `${identity}:${day}`
      existing[identityDay] = (existing[identityDay] ?? 0) + 1
    }
    covered.set(row.item.employeeId, existing)
  }
  return { covered, transitionStart }
}
