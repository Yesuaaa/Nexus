import { attendanceWorkedMilliseconds } from "../attendance/attendance.validation.js"
import type { PayrollEmployeeCalculationInput } from "./payroll-calculator.js"
import type {
  PremiumBaseCoverageEvidence,
  PremiumSessionEvidence,
  PremiumOvertimeEvidence,
} from "./payroll-premium-calculator.js"

type BaseComponent = {
  id: string
  componentType: string
  status: string
  sourceId: string | null
  amount: string | null
  metadata: unknown
}
type Source = {
  status: string
  attendanceSnapshot: unknown
  compensationSnapshot: unknown
  components: BaseComponent[]
  warnings?: unknown
  blocks?: unknown
}

/** Derive coverage only when the saved base component accounts for the worked time. */
function deriveBaseCoverage(
  basis: "HOURLY" | "DAILY",
  employeeId: string,
  calculationId: string,
  source: Source,
  premium: {
    sessions: Pick<PremiumSessionEvidence, "id" | "start" | "end" | "breaks">[]
    compensationVersions: PayrollEmployeeCalculationInput["compensationVersions"]
    overtime?: PremiumOvertimeEvidence[]
  },
): PremiumBaseCoverageEvidence[] {
  const overtimeOnlyReview =
    source.status === "REVIEW_REQUIRED" &&
    Array.isArray(source.blocks) &&
    source.blocks.length === 0 &&
    Array.isArray(source.warnings) &&
    source.warnings.length > 0 &&
    source.warnings.every(
      (warning: unknown) =>
        !!warning &&
        typeof warning === "object" &&
        "code" in warning &&
        warning.code === "OVERTIME_NOT_PRICED",
    )
  if (
    (source.status !== "CALCULATED" && !overtimeOnlyReview) ||
    !source.attendanceSnapshot ||
    typeof source.attendanceSnapshot !== "object" ||
    !Array.isArray(source.compensationSnapshot)
  )
    return []
  const attendance =
    source.attendanceSnapshot as PayrollEmployeeCalculationInput["attendance"]
  if (
    !Array.isArray(attendance.workdays) ||
    !Array.isArray(attendance.expectedWorkdays) ||
    attendance.policyMissing
  )
    return []
  if (attendance.workdays.some((day) => !Array.isArray(day.sessions))) return []
  const versions =
    source.compensationSnapshot as PayrollEmployeeCalculationInput["compensationVersions"]
  const output: PremiumBaseCoverageEvidence[] = []
  for (const component of source.components) {
    if (
      component.componentType !== "BASE_EARNING" ||
      component.status !== "CALCULATED" ||
      !component.sourceId ||
      !component.metadata ||
      typeof component.metadata !== "object"
    )
      continue
    const metadata = component.metadata as Record<string, unknown>
    if (
      metadata.payType !== basis ||
      metadata.compensationVersionId !== component.sourceId ||
      (basis === "HOURLY" &&
        (!Number.isSafeInteger(metadata.workedMilliseconds) ||
          Number(metadata.workedMilliseconds) <= 0)) ||
      !Number.isSafeInteger(metadata.workdayCount)
    )
      continue
    const version = versions.find(
      (row) => row.id === component.sourceId && row.payType === basis,
    )
    if (!version) continue
    if (
      version.currency !== "PHP" ||
      !/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(version.baseRate) ||
      !component.amount ||
      !/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(component.amount)
    )
      continue
    const cents = (text: string) => {
      const [whole, fraction = ""] = text.split(".")
      return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"))
    }
    const premiumVersions = premium.compensationVersions.filter(
      (row) => row.id === version.id,
    )
    if (
      premiumVersions.length !== 1 ||
      premiumVersions[0].payType !== basis ||
      premiumVersions[0].currency !== "PHP" ||
      !/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(premiumVersions[0].baseRate) ||
      cents(premiumVersions[0].baseRate) !== cents(version.baseRate) ||
      premiumVersions[0].effectiveFrom !== version.effectiveFrom ||
      premiumVersions[0].effectiveTo !== version.effectiveTo
    )
      continue
    const numerator =
      basis === "HOURLY"
        ? cents(version.baseRate) * BigInt(Number(metadata.workedMilliseconds))
        : cents(version.baseRate) * BigInt(Number(metadata.workdayCount))
    const expected =
      basis === "HOURLY" ? (numerator + 1_800_000n) / 3_600_000n : numerator
    if (cents(component.amount) !== expected) continue
    const candidates = attendance.workdays.filter(
      (day) =>
        day.workDate >= version.effectiveFrom &&
        (!version.effectiveTo || day.workDate <= version.effectiveTo),
    )
    let total = 0,
      paidDays = 0,
      valid = true
    const covered: {
      id: string
      start: string
      end: string
      covered: boolean
    }[] = []
    for (const day of candidates) {
      const matchingVersions = versions.filter(
        (row) =>
          row.effectiveFrom <= day.workDate &&
          (!row.effectiveTo || row.effectiveTo >= day.workDate),
      )
      if (
        matchingVersions.length !== 1 ||
        matchingVersions[0].id !== version.id
      ) {
        valid = false
        break
      }
      const expected = attendance.expectedWorkdays.filter(
        (row) => row.workDate === day.workDate,
      )
      if (
        expected.length !== 1 ||
        !expected[0].isWorkingDay ||
        !day.isWorkingDay ||
        day.requiredMinutes !== expected[0].requiredMinutes ||
        day.requiredMinutes <= 0
      ) {
        if (day.sessions.length) valid = false
        continue
      }
      if (
        !Array.isArray(day.sessions) ||
        day.sessions.some(
          (session) =>
            !session.endedAt ||
            !Array.isArray(session.breaks) ||
            !Array.isArray(session.pendingCorrections) ||
            session.pendingCorrections.length ||
            session.breaks.some((pause) => !pause.endedAt),
        )
      ) {
        valid = false
        break
      }
      try {
        const worked = attendanceWorkedMilliseconds(
          day.sessions.map((session) => ({
            startedAt: new Date(session.startedAt),
            endedAt: new Date(session.endedAt!),
            breaks: session.breaks.map((pause) => ({
              startedAt: new Date(pause.startedAt),
              endedAt: new Date(pause.endedAt!),
              isPaid: pause.isPaid,
            })),
          })),
        )
        const scheduled = day.requiredMinutes * 60000
        if (basis === "DAILY" && worked > 0 && worked < scheduled) {
          valid = false
          break
        }
        let overtimeStart: number | null = null
        let dailySlices: typeof covered | null = null
        if (worked > scheduled) {
          if (basis === "DAILY") {
            if (!overtimeOnlyReview) {
              valid = false
              break
            }
            let remaining = scheduled
            dailySlices = []
            for (const session of [...day.sessions].sort(
              (a, b) =>
                new Date(a.startedAt).getTime() -
                new Date(b.startedAt).getTime(),
            )) {
              const start = new Date(session.startedAt).getTime()
              const end = new Date(session.endedAt!).getTime()
              const pauses = session.breaks
                .filter((pause) => !pause.isPaid)
                .map((pause) => ({
                  start: new Date(pause.startedAt).getTime(),
                  end: new Date(pause.endedAt!).getTime(),
                }))
                .sort((a, b) => a.start - b.start)
              let cursor = start
              for (const pause of [...pauses, { start: end, end }]) {
                const length = pause.start - cursor
                const included = Math.min(remaining, length)
                if (included > 0)
                  dailySlices.push({
                    id: session.id,
                    start: new Date(cursor).toISOString(),
                    end: new Date(cursor + included).toISOString(),
                    covered: true,
                  })
                if (length > included)
                  dailySlices.push({
                    id: session.id,
                    start: new Date(cursor + included).toISOString(),
                    end: new Date(pause.start).toISOString(),
                    covered: false,
                  })
                remaining -= included
                cursor = pause.end
              }
            }
            const uncovered = dailySlices.filter((slice) => !slice.covered)
            const approved = (premium.overtime ?? []).filter(
              (entry) =>
                entry.employeeId === employeeId &&
                day.sessions.some(
                  (session) => session.id === entry.sessionId,
                ) &&
                entry.status === "APPROVED",
            )
            if (
              remaining !== 0 ||
              approved.length !== uncovered.length ||
              uncovered.some((slice) => {
                const matches = approved.filter(
                  (entry) =>
                    entry.sessionId === slice.id &&
                    new Date(entry.start).toISOString() === slice.start &&
                    new Date(entry.end).toISOString() === slice.end &&
                    entry.reviewedById &&
                    entry.reviewedAt &&
                    Number.isFinite(Date.parse(entry.reviewedAt)) &&
                    entry.overtimeMinutes * 60000 ===
                      Date.parse(slice.end) - Date.parse(slice.start) &&
                    attendance.overtimeAdjustments?.some(
                      (record) =>
                        record.id === entry.id &&
                        record.status === "APPROVED" &&
                        record.overtimeMinutes === entry.overtimeMinutes,
                    ),
                )
                return matches.length !== 1
              })
            ) {
              valid = false
              break
            }
          } else {
            const session = day.sessions[0]
            const approved =
              premium.overtime?.filter(
                (entry) =>
                  entry.employeeId === employeeId &&
                  entry.sessionId === session?.id &&
                  entry.status === "APPROVED" &&
                  entry.reviewedById &&
                  entry.reviewedAt,
              ) ?? []
            const recorded = attendance.overtimeAdjustments ?? []
            const start = session ? new Date(session.startedAt).getTime() : NaN
            const end = session?.endedAt
              ? new Date(session.endedAt).getTime()
              : NaN
            if (
              !overtimeOnlyReview ||
              day.sessions.length !== 1 ||
              session.breaks.length !== 0 ||
              approved.length !== 1 ||
              !Number.isFinite(Date.parse(approved[0].reviewedAt!)) ||
              new Date(approved[0].start).getTime() !== start + scheduled ||
              new Date(approved[0].end).getTime() !== end ||
              approved[0].overtimeMinutes * 60000 !== worked - scheduled ||
              !recorded.some(
                (entry) =>
                  entry.id === approved[0].id &&
                  entry.status === "APPROVED" &&
                  entry.overtimeMinutes === approved[0].overtimeMinutes,
              )
            ) {
              valid = false
              break
            }
            overtimeStart = start + scheduled
          }
        }
        total += Math.min(worked, scheduled)
        if (worked > 0) paidDays++
        for (const session of day.sessions) {
          const match = premium.sessions.find((row) => row.id === session.id)
          if (!match) continue
          const signature = (
            breaks: {
              id: string
              start: string
              end: string
              isPaid: boolean
            }[],
          ) =>
            JSON.stringify(
              breaks
                .map((pause) => ({
                  ...pause,
                  start: new Date(pause.start).toISOString(),
                  end: new Date(pause.end).toISOString(),
                }))
                .sort((a, b) => a.id.localeCompare(b.id)),
            )
          const savedBreaks = session.breaks.map((pause) => ({
            id: pause.id,
            start: String(pause.startedAt),
            end: String(pause.endedAt),
            isPaid: pause.isPaid,
          }))
          if (
            new Date(match.start).getTime() !==
              new Date(session.startedAt).getTime() ||
            new Date(match.end).getTime() !==
              new Date(session.endedAt!).getTime() ||
            signature(match.breaks) !== signature(savedBreaks)
          ) {
            valid = false
            break
          }
          const start = new Date(session.startedAt).toISOString()
          const end = new Date(session.endedAt!).toISOString()
          if (dailySlices) {
            covered.push(
              ...dailySlices.filter((slice) => slice.id === session.id),
            )
            continue
          }
          covered.push({
            id: session.id,
            start,
            end:
              overtimeStart === null
                ? end
                : new Date(overtimeStart).toISOString(),
            covered: true,
          })
          if (overtimeStart !== null)
            covered.push({
              id: session.id,
              start: new Date(overtimeStart).toISOString(),
              end,
              covered: false,
            })
        }
      } catch {
        valid = false
        break
      }
    }
    if (
      !valid ||
      (basis === "HOURLY" && total !== metadata.workedMilliseconds) ||
      paidDays !== metadata.workdayCount
    )
      continue
    for (const session of covered)
      output.push({
        employeeId,
        sessionId: session.id,
        compensationId: version.id,
        start: session.start,
        end: session.end,
        covered: session.covered,
        sourceReference: `${calculationId}:${component.id}`,
        reason: session.covered
          ? `${basis === "HOURLY" ? "Hourly" : "Daily"} base component includes this verified scheduled worked time.`
          : "Approved overtime lies beyond the scheduled time included in the base component.",
      })
  }
  return output
}

export function deriveHourlyBaseCoverage(
  ...args: Parameters<typeof deriveBaseCoverage> extends [
    unknown,
    ...infer Rest,
  ]
    ? Rest
    : never
) {
  return deriveBaseCoverage("HOURLY", ...args)
}

export function deriveDailyBaseCoverage(
  ...args: Parameters<typeof deriveBaseCoverage> extends [
    unknown,
    ...infer Rest,
  ]
    ? Rest
    : never
) {
  return deriveBaseCoverage("DAILY", ...args)
}
