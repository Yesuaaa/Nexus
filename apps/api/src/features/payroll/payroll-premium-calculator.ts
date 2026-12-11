import { Prisma } from "../../generated/prisma/client.js"
import { attendanceWorkDate } from "../attendance/attendance.validation.js"
import {
  classifyWork,
  type WorkClassificationInput,
} from "./payroll-work-classification.js"
import type { PayrollCompensationVersionInput } from "./payroll-calculator.js"

// Use the same half-up centavo convention as the existing payroll calculator.
const Decimal = Prisma.Decimal.clone({
  precision: 40,
  rounding: Prisma.Decimal.ROUND_HALF_UP,
})
type DateKey = string
type Span = { start: string; end: string }
type Break = Span & { id: string; isPaid: boolean }
export type PremiumPolicyEvidence = {
  id: string
  status: string
  enabled: boolean
  effectiveFrom: DateKey
  eligibilityGroups: string[]
  coverageConfirmed: boolean
  monthlyAnnualDays: string | null
  monthlyNormalHours: string | null
  dailyNormalHours: string | null
  nightEnabled: boolean
  nightPercent: string | null
  nightStart: string | null
  nightEnd: string | null
  rules: {
    classification: string
    firstHours: string | null
    overtime: string | null
  }[]
}
export type PremiumDayEvidence = WorkClassificationInput & {
  date: DateKey
  assignmentId: string | null
  policyId: string | null
  eligibilityProfileId?: string | null
  eligibilityLegalReference?: string | null
  locationCode?: string | null
}
export type PremiumSessionEvidence = Span & {
  id: string
  employeeId: string
  shiftId: string
  scheduleAssignmentId: string
  breaks: Break[]
  // A shift's threshold is explicit; zero scheduled minutes is not a threshold.
  normalMinutes: number | null
  normalThresholdReference: string | null
}
export type PremiumOvertimeEvidence = Span & {
  id: string
  employeeId: string
  sessionId: string | null
  status: string
  overtimeMinutes: number
  reviewedById?: string | null
  reviewedAt?: string | null
}
export type PremiumBaseCoverageEvidence = Span & {
  employeeId: string
  sessionId: string
  compensationId: string
  // True asserts the basic hourly amount for this interval is already covered.
  // A partial or uncertain amount requires review rather than this contract.
  covered: boolean
  sourceReference: string
  reason: string
}
export type PremiumCalculationInput = {
  employeeId: string
  timeZone: string
  periodStart: string
  periodEnd: string
  compensationVersions: PayrollCompensationVersionInput[]
  policies: PremiumPolicyEvidence[]
  days: PremiumDayEvidence[]
  sessions: PremiumSessionEvidence[]
  overtime: PremiumOvertimeEvidence[]
  baseCoverageEvidence: PremiumBaseCoverageEvidence[]
}
type Piece = {
  start: string
  end: string
  workDate: string
  minutes: number
  durationMilliseconds: number
  segmentId: string
  sourceStart: string
  sourceEnd: string
  thresholdMinutes: number
  thresholdReference: string
  classification: string
  eligibility: "ELIGIBLE"
  restDay: boolean
  timeKind: "FIRST_HOURS" | "OVERTIME"
  night: boolean
  sessionId: string
  shiftId: string
  scheduleAssignmentId: string
  overtimeId: string | null
  overtimeSourceStart: string | null
  overtimeSourceEnd: string | null
  eligibilityAssignmentId: string
  holidayReferences: string
  baseCoverageReference: string
  baseCoverageReason: string
  coverageIncluded: boolean
  compensationId: string
  policyId: string
  hourlyRate: string
  multiplier: string
  nightPercent: string
  totalEntitlement: string
  baseCovered: string
  additionalPremium: string
  overtimeEarnings: string
  nightDifferential: string
}

/** Ensure classified preview amounts reconcile before they can be used downstream. */
export function premiumClassificationReconciles(result: {
  segments: {
    segmentId: string
    additionalPremium: string
    overtimeEarnings: string
    nightDifferential: string
  }[]
  classifiedEarnings: { segmentId: string; amount: string }[]
  totals: { totalAdditional: string } | null
}) {
  const validMoney = (amount: string) =>
    typeof amount === "string" && /^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(amount)
  if (!result.totals || !validMoney(result.totals.totalAdditional)) return false
  const ids = new Set(result.segments.map((segment) => segment.segmentId))
  if (
    ids.size !== result.segments.length ||
    result.classifiedEarnings.some(
      (row) => !ids.has(row.segmentId) || !validMoney(row.amount),
    )
  )
    return false
  let total = new Decimal(0)
  for (const segment of result.segments) {
    if (
      ![
        segment.additionalPremium,
        segment.overtimeEarnings,
        segment.nightDifferential,
      ].every(validMoney)
    )
      return false
    const expected = new Decimal(segment.additionalPremium)
      .plus(segment.overtimeEarnings)
      .plus(segment.nightDifferential)
    const actual = result.classifiedEarnings
      .filter((row) => row.segmentId === segment.segmentId)
      .reduce((sum, row) => sum.plus(row.amount), new Decimal(0))
    if (!actual.eq(expected)) return false
    total = total.plus(expected)
  }
  return total.eq(result.totals.totalAdditional)
}

function instant(value: string) {
  const n = Date.parse(value)
  return Number.isFinite(n) ? n : NaN
}
function validDate(value: string) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  )
}
function value(value: string | null, positive = true) {
  if (value === null || !/^\d+(?:\.\d+)?$/.test(value)) return null
  const n = new Decimal(value)
  return n.isFinite() && (positive ? n.gt(0) : n.gte(0)) ? n : null
}
function money(n: InstanceType<typeof Decimal>) {
  return n.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2)
}
function rate(
  version: PayrollCompensationVersionInput,
  policy: PremiumPolicyEvidence,
) {
  const base = value(version.baseRate)
  if (!base || version.currency !== "PHP") return null
  if (version.payType === "HOURLY") return base
  if (version.payType === "DAILY") {
    const hours = value(policy.dailyNormalHours)
    return hours ? base.div(hours) : null
  }
  if (version.payType === "MONTHLY") {
    const days = value(policy.monthlyAnnualDays),
      hours = value(policy.monthlyNormalHours)
    return days && hours ? base.mul(12).div(days).div(hours) : null
  }
  return null
}
function clockMinute(instantMs: number, timeZone: string) {
  let formatter = clockFormatters.get(timeZone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
    clockFormatters.set(timeZone, formatter)
  }
  const parts = formatter.formatToParts(new Date(instantMs))
  const hour = parts.find((p) => p.type === "hour")?.value,
    minute = parts.find((p) => p.type === "minute")?.value
  return Number(hour) * 60 + Number(minute)
}
const clockFormatters = new Map<string, Intl.DateTimeFormat>()
function nightAt(ms: number, zone: string, policy: PremiumPolicyEvidence) {
  if (!policy.nightEnabled) return false
  if (
    !policy.nightStart ||
    !policy.nightEnd ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(policy.nightStart) ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(policy.nightEnd) ||
    policy.nightStart === policy.nightEnd ||
    !value(policy.nightPercent, false)
  )
    return null
  const time = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3))
  const start = time(policy.nightStart),
    end = time(policy.nightEnd),
    now = clockMinute(ms, zone)
  return start < end ? now >= start && now < end : now >= start || now < end
}

/** Pure Phase 4 evidence contract. The caller must load and authenticate all source records. */
export function calculatePremiumEntitlement(input: PremiumCalculationInput) {
  const warnings: { code: string; reference?: string }[] = []
  const warn = (code: string, reference?: string) => {
    if (!warnings.some((w) => w.code === code && w.reference === reference))
      warnings.push({ code, ...(reference ? { reference } : {}) })
  }
  const periodStart = instant(input.periodStart),
    periodEnd = instant(input.periodEnd)
  const invalid = () => ({
    employeeId: input.employeeId,
    status: "REVIEW_REQUIRED" as const,
    currency: "PHP",
    segments: [] as Piece[],
    classifiedEarnings: [],
    unpricedRemainders: [],
    totals: null,
    warnings,
  })
  if (
    !input.employeeId ||
    !Number.isFinite(periodStart) ||
    !Number.isFinite(periodEnd) ||
    periodStart >= periodEnd
  ) {
    warn("INVALID_PERIOD")
    return invalid()
  }
  try {
    attendanceWorkDate(new Date(periodStart), input.timeZone)
  } catch {
    warn("SCHEDULE_CLASSIFICATION_UNAVAILABLE")
    return invalid()
  }
  const sessions = [...input.sessions].sort(
    (a, b) => instant(a.start) - instant(b.start),
  )
  if (!sessions.length) {
    warn("ATTENDANCE_EVIDENCE_UNAVAILABLE")
    return invalid()
  }
  const overtime = [...input.overtime].sort(
    (a, b) => instant(a.start) - instant(b.start),
  )
  for (const [index, session] of sessions.entries()) {
    const start = instant(session.start),
      end = instant(session.end)
    if (
      !session.id ||
      !session.shiftId ||
      !session.scheduleAssignmentId ||
      session.employeeId !== input.employeeId ||
      !Number.isFinite(start) ||
      !Number.isFinite(end) ||
      start >= end ||
      end - start > 7 * 86400000 ||
      (index > 0 && instant(sessions[index - 1].end) > start)
    )
      warn("INVALID_OR_OVERLAPPING_ATTENDANCE", session.id)
    if (
      !Number.isInteger(session.normalMinutes) ||
      !session.normalMinutes ||
      session.normalMinutes <= 0 ||
      !session.normalThresholdReference?.trim()
    )
      warn("NORMAL_HOURS_UNCONFIRMED", session.id)
    const pauses = [...session.breaks].sort(
      (a, b) => instant(a.start) - instant(b.start),
    )
    for (const [i, pause] of pauses.entries())
      if (
        !pause.id ||
        !Number.isFinite(instant(pause.start)) ||
        !Number.isFinite(instant(pause.end)) ||
        instant(pause.start) < start ||
        instant(pause.end) > end ||
        instant(pause.start) >= instant(pause.end) ||
        (i > 0 && instant(pauses[i - 1].end) > instant(pause.start))
      )
        warn("INVALID_BREAK", session.id)
  }
  for (const session of sessions)
    if (
      sessions.some(
        (other) =>
          other.shiftId === session.shiftId &&
          other.normalMinutes !== session.normalMinutes,
      )
    )
      warn("NORMAL_HOURS_CONFLICT", session.shiftId)
  const approved = overtime.filter((row) => row.status === "APPROVED")
  for (const [index, request] of approved.entries()) {
    const start = instant(request.start),
      end = instant(request.end),
      session = sessions.find((row) => row.id === request.sessionId)
    const unpaid =
      session?.breaks
        .filter((pause) => !pause.isPaid)
        .reduce(
          (sum, pause) =>
            sum +
            Math.max(
              0,
              Math.min(end, instant(pause.end)) -
                Math.max(start, instant(pause.start)),
            ),
          0,
        ) ?? 0
    if (
      !request.id ||
      request.employeeId !== input.employeeId ||
      !session ||
      !Number.isFinite(start) ||
      !Number.isFinite(end) ||
      start >= end ||
      start < instant(session.start) ||
      end > instant(session.end) ||
      !Number.isInteger(request.overtimeMinutes) ||
      request.overtimeMinutes <= 0 ||
      request.overtimeMinutes !== Math.floor((end - start - unpaid) / 60000)
    )
      warn("INVALID_OVERTIME_EVIDENCE", request.id)
    if (index > 0 && instant(approved[index - 1].end) > start)
      warn("OVERLAPPING_OVERTIME", request.id)
  }
  if (warnings.length) return invalid()
  // Attendance approves whole minutes. Retain the first approved worked
  // milliseconds and expose the truncated remainder as unpaid evidence.
  const approvedRanges = approved.flatMap((request) => {
    const session = sessions.find((row) => row.id === request.sessionId)!
    const start = instant(request.start),
      end = instant(request.end)
    const boundaries = [
      start,
      end,
      ...session.breaks
        .filter((pause) => !pause.isPaid)
        .flatMap((pause) =>
          [
            Math.max(start, instant(pause.start)),
            Math.min(end, instant(pause.end)),
          ].filter((n) => n > start && n < end),
        ),
    ].sort((a, b) => a - b)
    let remaining = request.overtimeMinutes * 60000
    const ranges: {
      start: number
      end: number
      requestId: string
      sessionId: string
    }[] = []
    for (let i = 0; i < boundaries.length - 1 && remaining > 0; i++) {
      const from = boundaries[i],
        to = boundaries[i + 1]
      if (
        session.breaks.some(
          (pause) =>
            !pause.isPaid &&
            instant(pause.start) <= from &&
            from < instant(pause.end),
        )
      )
        continue
      const duration = Math.min(remaining, to - from)
      if (duration > 0)
        ranges.push({
          start: from,
          end: from + duration,
          requestId: request.id,
          sessionId: session.id,
        })
      remaining -= duration
    }
    return ranges
  })
  for (const request of approved) {
    const ranges = approvedRanges.filter((row) => row.requestId === request.id)
    const lastApproved = ranges.at(-1)?.end
    const session = sessions.find((row) => row.id === request.sessionId)!
    let lastWorked = instant(request.end)
    for (const pause of [...session.breaks]
      .filter((row) => !row.isPaid)
      .sort((a, b) => instant(b.start) - instant(a.start))) {
      if (instant(pause.start) < lastWorked && instant(pause.end) >= lastWorked)
        lastWorked = instant(pause.start)
    }
    if (lastApproved === undefined || lastApproved >= lastWorked) continue
    const paidDate = attendanceWorkDate(
      new Date(lastApproved - 1),
      input.timeZone,
    )
    const tailDate = attendanceWorkDate(
      new Date(lastWorked - 1),
      input.timeZone,
    )
    const policy = input.policies
      .filter((row) => row.status === "ACTIVE" && row.effectiveFrom <= paidDate)
      .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))[0]
    if (
      paidDate !== tailDate ||
      !policy ||
      nightAt(lastApproved - 1, input.timeZone, policy) !==
        nightAt(lastWorked - 1, input.timeZone, policy)
    )
      warn("OVERTIME_REMAINDER_RATE_BOUNDARY", request.id)
  }
  if (warnings.length) return invalid()
  const raw: Omit<
    Piece,
    | "totalEntitlement"
    | "baseCovered"
    | "additionalPremium"
    | "overtimeEarnings"
    | "nightDifferential"
  >[] = []
  const workedByShift = new Map<string, number>()
  let unpricedApprovedRemainderMilliseconds = 0
  const unpricedRemainders: {
    sessionId: string
    overtimeId: string
    start: string
    end: string
    durationMilliseconds: number
  }[] = []
  const dateFormatters = new Map<string, Intl.DateTimeFormat>()
  for (const session of sessions) {
    let workedMilliseconds = workedByShift.get(session.shiftId) ?? 0
    for (let ms = instant(session.start); ms < instant(session.end);) {
      const threshold = session.normalMinutes! * 60000
      const nextMinute = Math.floor(ms / 60000) * 60000 + 60000
      const boundaries = [
        instant(session.end),
        nextMinute,
        periodStart,
        periodEnd,
        ...session.breaks.flatMap((pause) => [
          instant(pause.start),
          instant(pause.end),
        ]),
        ...approved
          .filter((row) => row.sessionId === session.id)
          .flatMap((row) => [instant(row.start), instant(row.end)]),
        ...approvedRanges
          .filter((row) => row.sessionId === session.id)
          .flatMap((row) => [row.start, row.end]),
        ...input.baseCoverageEvidence
          .filter((row) => row.sessionId === session.id)
          .flatMap((row) => [instant(row.start), instant(row.end)]),
      ].filter((point) => point > ms)
      let next = Math.min(...boundaries)
      const inBreak = session.breaks.some(
        (pause) =>
          !pause.isPaid &&
          instant(pause.start) <= ms &&
          ms < instant(pause.end),
      )
      if (!inBreak && workedMilliseconds < threshold)
        next = Math.min(next, ms + threshold - workedMilliseconds)
      if (inBreak) {
        ms = next
        continue
      }
      const isOvertime = workedMilliseconds >= threshold
      workedMilliseconds += next - ms
      if (ms < periodStart || ms >= periodEnd) {
        ms = next
        continue
      }
      const workDate = attendanceWorkDate(
        new Date(ms),
        input.timeZone,
        dateFormatters,
      )
      const facts = input.days.filter((day) => day.date === workDate)
      if (facts.length !== 1) {
        warn("CLASSIFICATION_UNAVAILABLE", workDate)
        ms = next
        continue
      }
      const day = facts[0],
        classification = classifyWork(day)
      if (classification.classification === "INELIGIBLE") {
        ms = next
        continue
      }
      if (
        ![
          "ORDINARY",
          "REST_DAY",
          "SPECIAL_DAY",
          "SPECIAL_DAY_REST",
          "REGULAR_HOLIDAY",
          "REGULAR_HOLIDAY_REST",
          "DOUBLE_REGULAR",
          "DOUBLE_REGULAR_REST",
          "SPECIAL_WORKING_DAY",
        ].includes(classification.classification) ||
        !day.assignmentId ||
        !day.policyId
      ) {
        warn(classification.classification, workDate)
        ms = next
        continue
      }
      const available = input.policies
        .filter((p) => p.status === "ACTIVE" && p.effectiveFrom <= workDate)
        .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))
      if (
        !available.length ||
        (available[1] &&
          available[0].effectiveFrom === available[1].effectiveFrom) ||
        available[0].id !== day.policyId ||
        !available[0].enabled ||
        !available[0].coverageConfirmed
      ) {
        warn("PREMIUM_POLICY_UNAVAILABLE", workDate)
        ms = next
        continue
      }
      const policy = available[0]
      const versions = input.compensationVersions.filter(
        (v) =>
          validDate(v.effectiveFrom) &&
          v.effectiveFrom <= workDate &&
          (!v.effectiveTo ||
            (validDate(v.effectiveTo) && v.effectiveTo >= workDate)),
      )
      if (
        versions.length !== 1 ||
        !policy.eligibilityGroups.includes(versions[0]?.payType)
      ) {
        warn("COMPENSATION_UNAVAILABLE", workDate)
        ms = next
        continue
      }
      const compensation = versions[0],
        hourly = rate(compensation, policy)
      if (!hourly) {
        warn("RATE_DERIVATION_UNAVAILABLE", workDate)
        ms = next
        continue
      }
      const coverage = input.baseCoverageEvidence.filter(
        (row) =>
          row.employeeId === input.employeeId &&
          row.sessionId === session.id &&
          row.compensationId === compensation.id &&
          instant(row.start) <= ms &&
          instant(row.end) >= next &&
          typeof row.covered === "boolean" &&
          !!row.sourceReference?.trim() &&
          !!row.reason?.trim(),
      )
      if (coverage.length !== 1) {
        warn("BASE_PAY_COVERAGE_UNCONFIRMED", session.id)
        ms = next
        continue
      }
      const rateClass =
        classification.classification === "SPECIAL_WORKING_DAY"
          ? classification.restDay
            ? "REST_DAY"
            : "ORDINARY"
          : classification.classification
      const rules = policy.rules.filter(
        (row) => row.classification === rateClass,
      )
      const multiplier =
        rules.length === 1
          ? value(isOvertime ? rules[0].overtime : rules[0].firstHours)
          : null
      if (!multiplier || multiplier.lt(1)) {
        warn("PREMIUM_RATE_UNAVAILABLE", workDate)
        ms = next
        continue
      }
      const night = nightAt(ms, input.timeZone, policy)
      if (night === null) {
        warn("NIGHT_POLICY_UNAVAILABLE", workDate)
        ms = next
        continue
      }
      const matched = approvedRanges.filter(
        (row) =>
          row.sessionId === session.id && row.start <= ms && ms < row.end,
      )
      if (isOvertime && matched.length !== 1) {
        const source = approved.find(
          (row) =>
            row.sessionId === session.id &&
            instant(row.start) <= ms &&
            ms < instant(row.end),
        )
        if (source) {
          unpricedApprovedRemainderMilliseconds += next - ms
          const previous = unpricedRemainders.at(-1)
          if (
            previous &&
            previous.overtimeId === source.id &&
            previous.end === new Date(ms).toISOString()
          ) {
            previous.end = new Date(next).toISOString()
            previous.durationMilliseconds += next - ms
          } else
            unpricedRemainders.push({
              sessionId: session.id,
              overtimeId: source.id,
              start: new Date(ms).toISOString(),
              end: new Date(next).toISOString(),
              durationMilliseconds: next - ms,
            })
          ms = next
          continue
        }
        warn("OVERTIME_APPROVAL_REQUIRED", session.id)
        ms = next
        continue
      }
      if (!isOvertime && matched.length) {
        warn("OVERTIME_THRESHOLD_CONFLICT", matched[0].requestId)
        ms = next
        continue
      }
      const prev = raw.at(-1),
        key = {
          workDate,
          classification: classification.classification,
          eligibility: "ELIGIBLE" as const,
          restDay: !!classification.restDay,
          timeKind: isOvertime
            ? ("OVERTIME" as const)
            : ("FIRST_HOURS" as const),
          night,
          sessionId: session.id,
          shiftId: session.shiftId,
          scheduleAssignmentId: session.scheduleAssignmentId,
          overtimeId: matched[0]?.requestId ?? null,
          overtimeSourceStart:
            approved.find((row) => row.id === matched[0]?.requestId)?.start ??
            null,
          overtimeSourceEnd:
            approved.find((row) => row.id === matched[0]?.requestId)?.end ??
            null,
          eligibilityAssignmentId: day.assignmentId,
          holidayReferences: day.holidays
            .map((holiday) => holiday.id)
            .sort()
            .join(","),
          baseCoverageReference: coverage[0]?.sourceReference ?? "",
          baseCoverageReason: coverage[0]?.reason ?? "",
          coverageIncluded: coverage[0]?.covered ?? false,
          compensationId: compensation.id,
          policyId: policy.id,
          hourlyRate: hourly.toString(),
          multiplier: multiplier.toString(),
          nightPercent: policy.nightEnabled ? policy.nightPercent! : "0",
        }
      if (
        prev &&
        prev.end === new Date(ms).toISOString() &&
        Object.entries(key).every(([k, v]) => prev[k as keyof typeof key] === v)
      ) {
        prev.end = new Date(next).toISOString()
        prev.durationMilliseconds += next - ms
        prev.minutes = prev.durationMilliseconds / 60000
      } else
        raw.push({
          start: new Date(ms).toISOString(),
          end: new Date(next).toISOString(),
          minutes: (next - ms) / 60000,
          durationMilliseconds: next - ms,
          segmentId: `${session.id}:${new Date(ms).toISOString()}`,
          sourceStart: session.start,
          sourceEnd: session.end,
          thresholdMinutes: session.normalMinutes!,
          thresholdReference: session.normalThresholdReference!,
          ...key,
        })
      ms = next
    }
    workedByShift.set(session.shiftId, workedMilliseconds)
  }
  if (warnings.length) return invalid()
  let first = new Decimal(0),
    base = new Decimal(0),
    overtimeTotal = new Decimal(0),
    nightTotal = new Decimal(0)
  const segments: Piece[] = raw.map((piece) => {
    const policy = input.policies.find((row) => row.id === piece.policyId)!
    const basic = new Decimal(piece.hourlyRate)
        .mul(piece.durationMilliseconds)
        .div(3600000),
      entitlement = basic.mul(piece.multiplier)
    const covered = piece.coverageIncluded ? basic : new Decimal(0)
    const additional =
      piece.timeKind === "FIRST_HOURS"
        ? entitlement.minus(covered)
        : new Decimal(0)
    const overtimeEarning =
      piece.timeKind === "OVERTIME"
        ? entitlement.minus(covered)
        : new Decimal(0)
    const differential = piece.night
      ? entitlement.mul(policy.nightPercent!).div(100)
      : new Decimal(0)
    const allocate = (
      previous: InstanceType<typeof Decimal>,
      addition: InstanceType<typeof Decimal>,
    ) =>
      money(new Decimal(money(previous.add(addition))).minus(money(previous)))
    const segmentAdditional = allocate(first, additional)
    const segmentBase = allocate(base, covered)
    const segmentOvertime = allocate(overtimeTotal, overtimeEarning)
    const segmentNight = allocate(nightTotal, differential)
    first = first.add(additional)
    base = base.add(covered)
    overtimeTotal = overtimeTotal.add(overtimeEarning)
    nightTotal = nightTotal.add(differential)
    return {
      ...piece,
      totalEntitlement: money(entitlement),
      baseCovered: segmentBase,
      additionalPremium: segmentAdditional,
      overtimeEarnings: segmentOvertime,
      nightDifferential: segmentNight,
    }
  })
  const roundedFirst = new Decimal(money(first)),
    roundedOvertime = new Decimal(money(overtimeTotal)),
    roundedNight = new Decimal(money(nightTotal))
  let uncoveredBasicTotal = new Decimal(0)
  const classifiedEarnings = segments.flatMap((segment) => {
    const exactBasic = new Decimal(segment.hourlyRate)
      .mul(segment.durationMilliseconds)
      .div(3600000)
    const uncovered = segment.coverageIncluded ? new Decimal(0) : exactBasic
    const basicAllocation = new Decimal(
      money(uncoveredBasicTotal.add(uncovered)),
    ).minus(money(uncoveredBasicTotal))
    uncoveredBasicTotal = uncoveredBasicTotal.add(uncovered)
    const workAmount = new Decimal(
      segment.timeKind === "OVERTIME"
        ? segment.overtimeEarnings
        : segment.additionalPremium,
    )
    const splitValid = basicAllocation.lte(workAmount)
    const treatments = {
      gross: "UNRESOLVED",
      sss: "UNRESOLVED",
      philhealth: "UNRESOLVED",
      pagibig: "UNRESOLVED",
      withholding: "UNRESOLVED",
      regularOrSupplementary: "UNRESOLVED",
      minimumWageEarner: "UNRESOLVED",
      thirteenthMonth: "UNRESOLVED",
    } as const
    const source = {
      segmentId: segment.segmentId,
      sessionId: segment.sessionId,
      overtimeId: segment.overtimeId,
      compensationId: segment.compensationId,
      policyId: segment.policyId,
      scheduleAssignmentId: segment.scheduleAssignmentId,
      eligibilityAssignmentId: segment.eligibilityAssignmentId,
      holidayReferences: segment.holidayReferences,
      baseCoverageReference: segment.baseCoverageReference,
      workClassification: segment.classification,
      restDay: segment.restDay,
      timeKind: segment.timeKind,
      night: segment.night,
      start: segment.start,
      end: segment.end,
    }
    const identity =
      segment.timeKind === "OVERTIME"
        ? "OVERTIME"
        : segment.classification.startsWith("REGULAR_HOLIDAY") ||
            segment.classification.startsWith("DOUBLE_REGULAR")
          ? "REGULAR_HOLIDAY_PREMIUM"
          : segment.classification.startsWith("SPECIAL_DAY")
            ? "SPECIAL_NON_WORKING_HOLIDAY_PREMIUM"
            : segment.classification === "SPECIAL_WORKING_DAY"
              ? "SPECIAL_WORKING_DAY_TREATMENT"
              : segment.restDay
                ? "REST_DAY_PREMIUM"
                : "ORDINARY_WORK"
    return [
      ...(splitValid && basicAllocation.gt(0)
        ? [
            {
              identity: "ADDITIONAL_BASIC_COMPENSATION",
              ...source,
              entitlement: basicAllocation.toFixed(2),
              coveredBasic: "0.00",
              uncoveredBasic: basicAllocation.toFixed(2),
              incrementalPremium: "0.00",
              amount: basicAllocation.toFixed(2),
              status: "REVIEW_REQUIRED" as const,
              treatments,
              unresolvedReasons: ["FINANCIAL_TREATMENT_UNVERIFIED"],
            },
          ]
        : []),
      {
        identity,
        ...source,
        entitlement: segment.totalEntitlement,
        coveredBasic: segment.baseCovered,
        uncoveredBasic: splitValid ? "0.00" : null,
        incrementalPremium: splitValid
          ? workAmount.minus(basicAllocation).toFixed(2)
          : null,
        amount: splitValid
          ? workAmount.minus(basicAllocation).toFixed(2)
          : workAmount.toFixed(2),
        status: "REVIEW_REQUIRED" as const,
        treatments,
        unresolvedReasons: splitValid
          ? ["FINANCIAL_TREATMENT_UNVERIFIED"]
          : [
              "BASIC_PORTION_ROUNDING_UNRESOLVED",
              "FINANCIAL_TREATMENT_UNVERIFIED",
            ],
      },
      ...(new Decimal(segment.nightDifferential).gt(0)
        ? [
            {
              identity: "NIGHT_DIFFERENTIAL",
              ...source,
              entitlement: segment.nightDifferential,
              coveredBasic: "0.00",
              uncoveredBasic: "0.00",
              incrementalPremium: segment.nightDifferential,
              amount: segment.nightDifferential,
              status: "REVIEW_REQUIRED" as const,
              treatments,
              unresolvedReasons: ["FINANCIAL_TREATMENT_UNVERIFIED"],
            },
          ]
        : []),
    ]
  })
  return {
    employeeId: input.employeeId,
    status: "CALCULATED" as const,
    currency: "PHP",
    segments,
    classifiedEarnings,
    unpricedRemainders,
    totals: {
      firstHoursAdditional: money(roundedFirst),
      baseAlreadyCovered: money(base),
      overtimeEarnings: money(roundedOvertime),
      nightDifferential: money(roundedNight),
      totalAdditional: money(
        roundedFirst.add(roundedOvertime).add(roundedNight),
      ),
      firstHoursMinutes: segments
        .filter((segment) => segment.timeKind === "FIRST_HOURS")
        .reduce((sum, segment) => sum + segment.minutes, 0),
      firstHoursMilliseconds: segments
        .filter((segment) => segment.timeKind === "FIRST_HOURS")
        .reduce((sum, segment) => sum + segment.durationMilliseconds, 0),
      overtimeMinutes: segments
        .filter((segment) => segment.timeKind === "OVERTIME")
        .reduce((sum, segment) => sum + segment.minutes, 0),
      overtimeMilliseconds: segments
        .filter((segment) => segment.timeKind === "OVERTIME")
        .reduce((sum, segment) => sum + segment.durationMilliseconds, 0),
      unpricedApprovedRemainderMilliseconds,
      rounding:
        "Round component totals half-up to PHP centavos; allocate rounding differences across segments",
    },
    warnings,
  }
}
