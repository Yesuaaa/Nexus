import type { Prisma } from "../../generated/prisma/client.js"
import { approvedSnapshotWhere } from "./payroll-approved-snapshot.js"
import { verifiedObligationBalance } from "./payroll-phase-one-evidence.js"
import { nominalMonthlyPeriod, semiMonthlyCutoff } from "./payroll-periods.js"

const dateKey = (day: Date) => day.toISOString().slice(0, 10)
const asDate = (day: string) => new Date(`${day}T00:00:00.000Z`)
const dayMs = 86_400_000

export function salaryDays(
  metadata: Prisma.JsonValue,
  start: string,
  end: string,
) {
  if (
    !metadata ||
    typeof metadata !== "object" ||
    Array.isArray(metadata) ||
    metadata.payType !== "MONTHLY"
  )
    return []
  const ranges: { startDate: string; endDate: string }[] = []
  if (typeof metadata.salarySegments === "string") {
    let segments: unknown
    try {
      segments = JSON.parse(metadata.salarySegments)
    } catch {
      return []
    }
    if (!Array.isArray(segments)) return []
    for (const segment of segments) {
      if (
        typeof segment?.startDate !== "string" ||
        typeof segment?.endDate !== "string" ||
        segment.startDate < start ||
        segment.endDate > end ||
        segment.startDate > segment.endDate
      )
        return []
      ranges.push(segment)
    }
  } else if (typeof metadata.compensationVersionId === "string") {
    // Legacy monthly lines only existed for full calendar months.
    const monthEnd = new Date(
      Date.UTC(
        asDate(start).getUTCFullYear(),
        asDate(start).getUTCMonth() + 1,
        0,
      ),
    )
    if (start.endsWith("-01") && end === dateKey(monthEnd))
      ranges.push({ startDate: start, endDate: end })
  }
  const days = new Set<string>()
  for (const range of ranges)
    for (
      let time = Date.parse(range.startDate);
      time <= Date.parse(range.endDate);
      time += dayMs
    )
      days.add(dateKey(new Date(time)))
  return [...days]
}

export async function readTransitionEvidence(
  tx: Prisma.TransactionClient,
  period: {
    startDate: Date
    endDate: Date
    configurationId: string
    adjustment?: boolean
    configuration: {
      frequency: string
      firstCutoffDay: number | null
      effectiveFrom: Date
    }
  },
  employeeIds: string[],
) {
  const coverage = new Map<string, Record<string, number>>()
  const obligations: {
    itemId: string
    employeeId: string
    configurationId: string
    coveredDays: string[]
    net: string
    paid: string
    outstanding: string
    state: ReturnType<typeof verifiedObligationBalance>["state"]
    settlementIds: string[]
  }[] = []
  const cutoffDay = period.configuration.firstCutoffDay
  if (
    !period.adjustment &&
    (period.configuration.frequency !== "SEMI_MONTHLY" ||
      cutoffDay == null ||
      cutoffDay < 1 ||
      cutoffDay > 27)
  )
    return {
      coverage,
      obligations,
      reviewStart: undefined,
      nextScheduleId: undefined,
    }

  const start = dateKey(period.startDate)
  const end = dateKey(period.endDate)
  const nominal = period.adjustment
    ? nominalMonthlyPeriod(start)
    : semiMonthlyCutoff(start, cutoffDay!)
  const reviewStart =
    dateKey(period.configuration.effectiveFrom) === start
      ? `${start.slice(0, 7)}-01`
      : nominal.startDate
  if (!period.adjustment && reviewStart === start && nominal.endDate === end)
    return { coverage, obligations, reviewStart, nextScheduleId: undefined }
  const successor =
    !period.adjustment && end < nominal.endDate
      ? await tx.payrollConfiguration.findUnique({
          where: { effectiveFrom: new Date(period.endDate.getTime() + dayMs) },
          select: { id: true },
        })
      : null

  const items = await tx.payrollRunItem.findMany({
    where: {
      employeeId: { in: employeeIds },
      status: "CALCULATED",
      currency: "PHP",
      calculation: {
        is: {
          ...approvedSnapshotWhere,
          run: {
            status: "APPROVED",
            period: {
              ...(period.adjustment
                ? {}
                : { configurationId: { not: period.configurationId } }),
              startDate: {
                lte: asDate(period.adjustment ? end : nominal.endDate),
              },
              endDate: { gte: asDate(period.adjustment ? start : reviewStart) },
            },
          },
        },
      },
    },
    select: {
      id: true,
      employeeId: true,
      netAmount: true,
      calculation: {
        select: {
          run: {
            select: {
              period: {
                select: {
                  startDate: true,
                  endDate: true,
                  configurationId: true,
                },
              },
            },
          },
        },
      },
      components: {
        where: { componentType: "BASE_EARNING", status: "CALCULATED" },
        select: { metadata: true },
      },
      verifiedSettlements: {
        select: { id: true, amount: true, reversesId: true },
        orderBy: { id: "asc" },
      },
    },
    orderBy: { id: "asc" },
  })

  for (const item of items) {
    if (!item.netAmount) continue
    const source = item.calculation.run.period
    const coveredDays = [
      ...new Set(
        item.components.flatMap(({ metadata }) =>
          salaryDays(
            metadata,
            dateKey(source.startDate),
            dateKey(source.endDate),
          ),
        ),
      ),
    ].filter((day) => day >= reviewStart && day <= nominal.endDate)
    if (period.adjustment && !coveredDays.length) {
      const dates = coverage.get(item.employeeId) ?? {}
      for (
        let time = Math.max(Date.parse(start), source.startDate.getTime());
        time <= Math.min(Date.parse(end), source.endDate.getTime());
        time += dayMs
      ) {
        const day = dateKey(new Date(time))
        dates[day] = Math.max(2, dates[day] ?? 0)
      }
      coverage.set(item.employeeId, dates)
    }
    if (!coveredDays.length) continue
    const dates = coverage.get(item.employeeId) ?? {}
    for (const day of coveredDays) dates[day] = (dates[day] ?? 0) + 1
    coverage.set(item.employeeId, dates)
    const balance = verifiedObligationBalance(
      item.netAmount,
      item.verifiedSettlements,
    )
    obligations.push({
      itemId: item.id,
      employeeId: item.employeeId,
      configurationId: source.configurationId,
      coveredDays,
      net: item.netAmount.toFixed(2),
      paid: balance.paid.toFixed(2),
      outstanding: balance.outstanding.toFixed(2),
      state: balance.state,
      settlementIds: item.verifiedSettlements.map(({ id }) => id),
    })
  }
  return { coverage, obligations, reviewStart, nextScheduleId: successor?.id }
}
