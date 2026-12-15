import { attendanceWorkedMilliseconds } from "../attendance/attendance.validation.js"
import { attendanceWorkDate } from "../attendance/attendance.validation.js"
import { nominalMonthlyPeriod, semiMonthlyCutoff } from "./payroll-periods.js"
import {
  parseDeductionRule,
  planDeductionCollections,
  type DeductionRule,
} from "./payroll-deduction-rules.js"

type PayType = "MONTHLY" | "DAILY" | "HOURLY"
type Frequency = "MONTHLY" | "SEMI_MONTHLY"
type EmployeeStatus = "ACTIVE" | "INACTIVE" | "ON_LEAVE"
type EmploymentType = "FULL_TIME" | "PART_TIME" | "CONTRACT" | "INTERN"
type ComponentType = "ALLOWANCE" | "RECURRING_DEDUCTION"
type AdjustmentStatus = "PENDING" | "VERIFIED" | "APPROVED" | "REJECTED"
type Instant = Date | string

export type PayrollCompensationComponentInput = {
  id: string
  type: ComponentType
  name: string
  amount: string
  calculationType: "FIXED"
  allowanceBasis?: "MONTHLY" | "PER_CUTOFF" | null
  allowanceAllocation?:
    "BOTH_CUTOFFS" | "FIRST_CUTOFF_ONLY" | "SECOND_CUTOFF_ONLY" | null
  allowanceProration?: "PRORATABLE" | "NON_PRORATABLE" | null
  allowanceLineageId?: string | null
  deductionRule?: unknown
  deductionLineageId?: string | null
}

export type PayrollCompensationVersionInput = {
  id: string
  payType: PayType
  baseRate: string
  currency: string
  effectiveFrom: string
  effectiveTo: string | null
  components: PayrollCompensationComponentInput[]
}

export type PayrollAttendanceSessionInput = {
  id: string
  startedAt: Instant
  endedAt: Instant | null
  breaks: {
    id: string
    startedAt: Instant
    endedAt: Instant | null
    isPaid: boolean
  }[]
  pendingCorrections: string[]
}

export type PayrollEmployeeCalculationInput = {
  period: {
    startDate: string
    endDate: string
    frequency: Frequency
    firstCutoffDay?: number | null
    transitionCoverage?: { [day: string]: number }
    transitionAdjustment?: boolean
    transitionReviewStart?: string
    nextScheduleId?: string
    allowancePeriodId?: string
    allowanceWindows?: { id: string; startDate: string; endDate: string }[]
    allowanceTransitionStart?: string
    allowanceCoveredDates?: Record<string, number>
    currency: string
  }
  employee: {
    id: string
    employeeNumber: string
    fullName: string
    employmentType: EmploymentType
    status: EmployeeStatus
    startDate: string | null
    employmentPeriods?: {
      id: string
      startDate: string
      lastEmployedDate: string | null
      verified: boolean
    }[]
  }
  compensationVersions: PayrollCompensationVersionInput[]
  allowanceVersions?: PayrollCompensationVersionInput[]
  finalEmploymentId?: string
  benefitOnlyFinalPay?: boolean
  attendance: {
    policyMissing: boolean
    expectedWorkdays: {
      workDate: string
      assignmentId: string
      policyId: string
      policyName: string
      isWorkingDay: boolean
      requiredMinutes: number
    }[]
    workdays: {
      id: string
      workDate: string
      assignmentId: string
      policyId: string
      policyName: string
      timeZone: string
      isWorkingDay: boolean
      requiredMinutes: number
      unpaidBreaksEnabled: boolean
      overnightRequiresReview: boolean
      sessions: PayrollAttendanceSessionInput[]
    }[]
    overtimeAdjustments: {
      id: string
      status: AdjustmentStatus
      overtimeMinutes: number
    }[]
  }
}

export type PayrollCalculationIssue = {
  code: string
  message: string
  reference?: string
}

export type PayrollCalculationComponent = {
  componentType: "BASE_EARNING" | "ALLOWANCE" | "DEDUCTION" | "PREMIUM_EARNING"
  status: "CALCULATED" | "UNRESOLVED"
  sourceId: string | null
  name: string
  amount: string | null
  metadata: Record<string, string | number | boolean | null>
}

export type PayrollEmployeeCalculationResult = {
  employee: PayrollEmployeeCalculationInput["employee"]
  status: "CALCULATED" | "REVIEW_REQUIRED" | "BLOCKED"
  currency: string
  grossAmount: string | null
  deductionsAmount: string | null
  netAmount: string | null
  components: PayrollCalculationComponent[]
  warnings: PayrollCalculationIssue[]
  blocks: PayrollCalculationIssue[]
  compensationSnapshot: PayrollCompensationVersionInput[]
  attendanceSnapshot: PayrollEmployeeCalculationInput["attendance"]
}

const MAX_CENTS = 99_999_999_999_999n
const moneyPattern = /^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/

function cents(value: string): bigint | null {
  if (!moneyPattern.test(value)) return null
  const [whole, fraction = ""] = value.split(".")
  const result = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"))
  return result <= MAX_CENTS ? result : null
}

function money(value: bigint): string {
  const absolute = value < 0n ? -value : value
  const sign = value < 0n ? "-" : ""
  return `${sign}${(absolute / 100n).toString()}.${(absolute % 100n)
    .toString()
    .padStart(2, "0")}`
}

function roundedQuotient(numerator: bigint, denominator: bigint): bigint {
  const quotient = numerator / denominator
  const remainder = numerator % denominator
  return remainder * 2n >= denominator ? quotient + 1n : quotient
}

function validDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00.000Z`)
  return (
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
  )
}

function dateIsCovered(
  version: PayrollCompensationVersionInput,
  date: string,
): boolean {
  return (
    version.effectiveFrom <= date &&
    (version.effectiveTo === null || version.effectiveTo >= date)
  )
}

function periodIsFullCalendarMonth(startDate: string, endDate: string) {
  if (!validDateKey(startDate) || !validDateKey(endDate)) return false
  const start = new Date(`${startDate}T00:00:00.000Z`)
  const end = new Date(`${endDate}T00:00:00.000Z`)
  const lastDay = new Date(
    Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0),
  )
  return (
    start.getUTCDate() === 1 &&
    start.getUTCFullYear() === end.getUTCFullYear() &&
    start.getUTCMonth() === end.getUTCMonth() &&
    end.getTime() === lastDay.getTime()
  )
}

function issue(code: string, message: string, reference?: string) {
  return reference === undefined
    ? { code, message }
    : { code, message, reference }
}

function addIssue(
  target: PayrollCalculationIssue[],
  value: PayrollCalculationIssue,
) {
  if (
    !target.some(
      (existing) =>
        existing.code === value.code && existing.reference === value.reference,
    )
  )
    target.push(value)
}

function instant(value: Instant): Date {
  return value instanceof Date ? value : new Date(value)
}

function normalizedCompensation(
  versions: PayrollCompensationVersionInput[],
): PayrollCompensationVersionInput[] {
  return [...versions]
    .map((version) => ({
      ...version,
      baseRate:
        cents(version.baseRate) === null
          ? version.baseRate
          : money(cents(version.baseRate)!),
      components: [...version.components]
        .map((component) => ({
          ...component,
          amount:
            cents(component.amount) === null
              ? component.amount
              : money(cents(component.amount)!),
        }))
        .sort((a, b) => a.id.localeCompare(b.id)),
    }))
    .sort(
      (a, b) =>
        a.effectiveFrom.localeCompare(b.effectiveFrom) ||
        a.id.localeCompare(b.id),
    )
}

function normalizeAttendance(
  attendance: PayrollEmployeeCalculationInput["attendance"],
): PayrollEmployeeCalculationInput["attendance"] {
  return {
    policyMissing: attendance.policyMissing,
    expectedWorkdays: [...attendance.expectedWorkdays].sort((a, b) =>
      a.workDate.localeCompare(b.workDate),
    ),
    workdays: [...attendance.workdays]
      .map((day) => ({
        ...day,
        sessions: [...day.sessions]
          .map((session) => ({
            ...session,
            startedAt: instant(session.startedAt).toISOString(),
            endedAt: session.endedAt
              ? instant(session.endedAt).toISOString()
              : null,
            breaks: [...session.breaks]
              .map((pause) => ({
                ...pause,
                startedAt: instant(pause.startedAt).toISOString(),
                endedAt: pause.endedAt
                  ? instant(pause.endedAt).toISOString()
                  : null,
              }))
              .sort(
                (a, b) =>
                  a.startedAt.localeCompare(b.startedAt) ||
                  a.id.localeCompare(b.id),
              ),
          }))
          .sort(
            (a, b) =>
              instant(a.startedAt).getTime() - instant(b.startedAt).getTime() ||
              a.id.localeCompare(b.id),
          ),
      }))
      .sort(
        (a, b) =>
          a.workDate.localeCompare(b.workDate) || a.id.localeCompare(b.id),
      ),
    overtimeAdjustments: [...attendance.overtimeAdjustments].sort((a, b) =>
      a.id.localeCompare(b.id),
    ),
  }
}

function dayWorkMilliseconds(
  day: PayrollEmployeeCalculationInput["attendance"]["workdays"][number],
  blocks: PayrollCalculationIssue[],
  warnings: PayrollCalculationIssue[],
  attendanceAffectsPay: boolean,
): number | null {
  const closedSessions = day.sessions.filter((session) => {
    const closed =
      session.endedAt !== null && session.breaks.every((pause) => pause.endedAt)
    if (!closed)
      addIssue(
        warnings,
        issue(
          "ATTENDANCE_INCOMPLETE",
          "An attendance session or break is still open; its time needs review.",
          day.workDate,
        ),
      )
    return closed
  })

  for (const session of closedSessions) {
    if (session.pendingCorrections.length)
      addIssue(
        warnings,
        issue(
          "ATTENDANCE_CORRECTION_REVIEW",
          "A pending or verified attendance correction needs review.",
          session.id,
        ),
      )
  }

  if (day.sessions.length === 0) return 0
  if (closedSessions.length === 0) return null
  try {
    return attendanceWorkedMilliseconds(
      closedSessions.map((session) => ({
        startedAt: instant(session.startedAt),
        endedAt: instant(session.endedAt!),
        breaks: session.breaks.map((pause) => ({
          startedAt: instant(pause.startedAt),
          endedAt: instant(pause.endedAt!),
          isPaid: pause.isPaid,
        })),
      })),
    )
  } catch {
    addIssue(
      attendanceAffectsPay ? blocks : warnings,
      issue(
        "ATTENDANCE_DATA_INVALID",
        attendanceAffectsPay
          ? "Overlapping or invalid attendance intervals prevent a safe daily or hourly calculation."
          : "Overlapping or invalid attendance intervals need review; fixed monthly pay is not based on these hours.",
        day.workDate,
      ),
    )
    return null
  }
}

export function attendanceReviewHours(snapshot: unknown) {
  const attendance = snapshot as
    PayrollEmployeeCalculationInput["attendance"] | null
  if (
    !Array.isArray(attendance?.expectedWorkdays) ||
    !Array.isArray(attendance.workdays)
  )
    return []
  const days = new Map(attendance.workdays.map((day) => [day.workDate, day]))
  return attendance.expectedWorkdays.map(({ workDate, requiredMinutes }) => {
    const day = days.get(workDate)
    return {
      workDate,
      expectedMinutes: requiredMinutes,
      recordedMilliseconds: !day
        ? 0
        : day.sessions?.every(
              (session) =>
                Array.isArray(session.breaks) &&
                Array.isArray(session.pendingCorrections),
            )
          ? dayWorkMilliseconds(day, [], [], false)
          : null,
    }
  })
}

function hasAllowanceRule(component: PayrollCompensationComponentInput) {
  return (
    component.type === "ALLOWANCE" &&
    Boolean(
      component.allowanceBasis ||
      component.allowanceAllocation ||
      component.allowanceProration ||
      component.allowanceLineageId,
    )
  )
}

export function allowanceTransitionIssue(
  input: PayrollEmployeeCalculationInput,
) {
  const { period, employee } = input
  const transitionStart = period.allowanceTransitionStart
  if (!transitionStart || period.transitionAdjustment) return
  const nominal = nominalMonthlyPeriod(period.startDate)
  const history = employee.employmentPeriods ?? []
  for (const version of input.allowanceVersions ?? input.compensationVersions) {
    if (
      version.effectiveFrom >= transitionStart ||
      (version.effectiveTo && version.effectiveTo < nominal.startDate)
    )
      continue
    for (const component of version.components) {
      if (
        component.type !== "ALLOWANCE" ||
        (cents(component.amount) ?? 0n) <= 0n
      )
        continue
      for (
        let instant = Date.parse(nominal.startDate);
        instant < Date.parse(transitionStart);
        instant += 86_400_000
      ) {
        const day = new Date(instant).toISOString().slice(0, 10)
        if (!dateIsCovered(version, day)) continue
        const employment = history.filter(
          ({ startDate, lastEmployedDate }) =>
            startDate <= day && (!lastEmployedDate || lastEmployedDate >= day),
        )
        if (
          !history.length ||
          employment.length > 1 ||
          employment.some(({ verified }) => !verified)
        )
          return issue(
            "ALLOWANCE_EMPLOYMENT_UNVERIFIED",
            "Verify employment dates before reconciling the prior monthly allowance.",
          )
        if (
          employment.length &&
          period.allowanceCoveredDates?.[
            `${component.allowanceLineageId ?? component.id}:${day}`
          ] !== 1
        )
          return issue(
            "ALLOWANCE_TRANSITION_REVIEW_REQUIRED",
            "Prior monthly allowance dates need approved coverage before the new schedule can be approved.",
          )
      }
    }
  }
}

export function allocateClassifiedAllowances(
  input: PayrollEmployeeCalculationInput,
) {
  const { period, employee } = input
  const monthly = period.frequency === "MONTHLY"
  const month = nominalMonthlyPeriod(period.startDate)
  const cutoff = monthly
    ? { ...month, first: false }
    : semiMonthlyCutoff(period.startDate, period.firstCutoffDay!)
  const dayMs = 86_400_000
  const dateList = (start: string, end: string) =>
    Array.from(
      {
        length: Math.max(0, (Date.parse(end) - Date.parse(start)) / dayMs + 1),
      },
      (_, index) =>
        new Date(Date.parse(start) + index * dayMs).toISOString().slice(0, 10),
    )
  const days = dateList(cutoff.startDate, cutoff.endDate)
  const versions = input.allowanceVersions ?? input.compensationVersions
  const groups = new Map<
    string,
    {
      version: PayrollCompensationVersionInput
      component: PayrollCompensationComponentInput
    }[]
  >()
  const issues: PayrollCalculationIssue[] = []
  const lines: PayrollCalculationComponent[] = []
  let total = 0n
  for (const version of versions)
    for (const component of version.components) {
      if (
        !hasAllowanceRule(component) ||
        version.effectiveFrom > cutoff.endDate ||
        (version.effectiveTo && version.effectiveTo < cutoff.startDate)
      )
        continue
      const id = component.allowanceLineageId
      if (
        !id ||
        !component.allowanceBasis ||
        !component.allowanceAllocation ||
        !component.allowanceProration ||
        cents(component.amount) === null ||
        version.currency !== period.currency ||
        !validDateKey(version.effectiveFrom) ||
        (version.effectiveTo && !validDateKey(version.effectiveTo))
      ) {
        issues.push(
          issue(
            "ALLOWANCE_RULE_INVALID",
            "The allowance has an incomplete or invalid payout rule.",
            component.id,
          ),
        )
        continue
      }
      const entries = groups.get(id) ?? []
      entries.push({ version, component })
      groups.set(id, entries)
    }
  const history = employee.employmentPeriods ?? []
  const transitionIssue = allowanceTransitionIssue(input)
  if (transitionIssue) issues.push(transitionIssue)
  if (!groups.size) return { total, lines, issues }
  if (
    !history.length ||
    history.some(
      (range) =>
        !range.verified ||
        !validDateKey(range.startDate) ||
        (range.lastEmployedDate !== null &&
          (!validDateKey(range.lastEmployedDate) ||
            range.lastEmployedDate < range.startDate)),
    )
  ) {
    issues.push(
      issue(
        "ALLOWANCE_EMPLOYMENT_UNVERIFIED",
        "Verified employment dates are required for classified allowances.",
      ),
    )
    return { total, lines, issues }
  }
  const employment = (day: string) =>
    history.filter(
      (range) =>
        range.startDate <= day &&
        (!range.lastEmployedDate || range.lastEmployedDate >= day),
    )
  if (days.some((day) => employment(day).length > 1)) {
    issues.push(
      issue(
        "ALLOWANCE_EMPLOYMENT_OVERLAP",
        "Employment dates overlap in the allowance cutoff.",
      ),
    )
    return { total, lines, issues }
  }
  for (const [lineage, entries] of groups) {
    const applicable = entries.filter(
      ({ component }) =>
        monthly ||
        component.allowanceAllocation === "BOTH_CUTOFFS" ||
        component.allowanceAllocation ===
          (cutoff.first ? "FIRST_CUTOFF_ONLY" : "SECOND_CUTOFF_ONLY"),
    )
    if (!applicable.length) continue
    if (
      monthly &&
      applicable.some(
        ({ component }) =>
          component.allowanceBasis !== "MONTHLY" ||
          component.allowanceAllocation !== "BOTH_CUTOFFS",
      )
    ) {
      issues.push(
        issue(
          "ALLOWANCE_MONTHLY_INCOMPATIBLE",
          "Monthly schedules require a monthly allowance assigned to both cutoffs.",
          lineage,
        ),
      )
      continue
    }
    const active = applicable
      .flatMap((entry) =>
        days
          .filter(
            (day) =>
              employment(day).length === 1 && dateIsCovered(entry.version, day),
          )
          .map((day) => ({ ...entry, day })),
      )
      .sort((a, b) => a.day.localeCompare(b.day))
    if (new Set(active.map(({ day }) => day)).size !== active.length) {
      issues.push(
        issue(
          "ALLOWANCE_VERSION_OVERLAP",
          "Allowance versions overlap in this cutoff.",
          lineage,
        ),
      )
      continue
    }
    if (!active.length) continue
    const first = active[0]!
    const nonProratable =
      first.component.allowanceProration === "NON_PRORATABLE"
    if (
      active.some(
        ({ component }) =>
          component.allowanceProration !== first.component.allowanceProration,
      )
    ) {
      issues.push(
        issue(
          "ALLOWANCE_PRORATION_CHANGED",
          "The proration rule changes within this cutoff. Review the installment.",
          lineage,
        ),
      )
      continue
    }
    const owned = active.filter(
      ({ day }) => day >= period.startDate && day <= period.endDate,
    )
    if (nonProratable) {
      const owners = period.allowanceWindows?.filter(
        (window) =>
          window.startDate <= first.day && window.endDate >= first.day,
      )
      if (owners && owners.length !== 1) {
        issues.push(
          issue(
            "ALLOWANCE_ENTITLEMENT_OWNER_INVALID",
            "Exactly one payroll run must cover this allowance entitlement date.",
            lineage,
          ),
        )
        continue
      }
      if (
        owners
          ? owners[0]!.id !== period.allowancePeriodId
          : !owned.some(({ day }) => day === first.day)
      )
        continue
    }
    const paidDays = nonProratable ? [first] : owned
    if (!paidDays.length) continue
    const installNumerator = (component: PayrollCompensationComponentInput) =>
      cents(component.amount)! *
      (!monthly &&
      component.allowanceBasis === "MONTHLY" &&
      component.allowanceAllocation === "BOTH_CUTOFFS"
        ? 1n
        : 2n)
    const numerator = paidDays.reduce(
      (sum, entry) => sum + installNumerator(entry.component),
      0n,
    )
    const denominator = nonProratable ? 2n : BigInt(days.length) * 2n
    const unchangedFull =
      !monthly &&
      period.startDate === cutoff.startDate &&
      period.endDate === cutoff.endDate &&
      (nonProratable ||
        (paidDays.length === days.length &&
          paidDays.every(
            ({ component }) =>
              cents(component.amount) === cents(first.component.amount) &&
              component.allowanceBasis === first.component.allowanceBasis &&
              component.allowanceAllocation ===
                first.component.allowanceAllocation,
          )))
    const floor =
      unchangedFull &&
      cutoff.first &&
      first.component.allowanceBasis === "MONTHLY" &&
      first.component.allowanceAllocation === "BOTH_CUTOFFS"
    const amount = floor
      ? numerator / denominator
      : roundedQuotient(numerator, denominator)
    total += amount
    lines.push({
      componentType: "ALLOWANCE",
      status: "CALCULATED",
      sourceId: paidDays[0]!.component.id,
      name: paidDays[0]!.component.name,
      amount: money(amount),
      metadata: {
        allowanceLineageId: lineage,
        configuredAmount: paidDays[0]!.component.amount,
        compensationVersionId: paidDays[0]!.version.id,
        allowanceBasis: paidDays[0]!.component.allowanceBasis ?? null,
        allowanceAllocation: paidDays[0]!.component.allowanceAllocation ?? null,
        allowanceProration: first.component.allowanceProration ?? null,
        nominalStartDate: cutoff.startDate,
        nominalEndDate: cutoff.endDate,
        actualStartDate: period.startDate,
        actualEndDate: period.endDate,
        nominalMonth: month.startDate,
        eligibleDays: paidDays.length,
        normalDays: days.length,
        numerator: numerator.toString(),
        denominator: denominator.toString(),
        rounding: floor ? "DOWN" : "HALF_UP",
        entitlementDate: nonProratable ? first.day : null,
        entitlementSlots: nonProratable
          ? monthly
            ? "1,2"
            : cutoff.first
              ? "1"
              : "2"
          : null,
        allowanceSegments: JSON.stringify(
          paidDays.map(({ day, version, component }) => ({
            day,
            versionId: version.id,
            componentId: component.id,
            effectiveFrom: version.effectiveFrom,
            effectiveTo: version.effectiveTo,
            configuredAmount: component.amount,
            basis: component.allowanceBasis,
            allocation: component.allowanceAllocation,
            proration: component.allowanceProration,
          })),
        ),
      },
    })
  }
  return { total, lines, issues }
}

function planRecurringDeductions(input: PayrollEmployeeCalculationInput) {
  const { period, employee } = input
  const month = nominalMonthlyPeriod(period.startDate)
  const cutoff =
    period.frequency === "MONTHLY"
      ? { ...month, first: true }
      : semiMonthlyCutoff(period.startDate, period.firstCutoffDay!)
  const dayMs = 86_400_000
  const days = Array.from(
    {
      length:
        (Date.parse(cutoff.endDate) - Date.parse(cutoff.startDate)) / dayMs + 1,
    },
    (_, index) =>
      new Date(Date.parse(cutoff.startDate) + index * dayMs)
        .toISOString()
        .slice(0, 10),
  )
  const history = employee.employmentPeriods ?? []
  const groups = new Map<
    string,
    {
      component: PayrollCompensationComponentInput
      version: PayrollCompensationVersionInput
      rule: DeductionRule
      amount: bigint
    }[]
  >()
  const issues: PayrollCalculationIssue[] = []
  const plans: {
    component: PayrollCompensationComponentInput
    lineage: string
    scheduled: bigint
    allowPartial: boolean
    allowCarryForward: boolean
    metadata: PayrollCalculationComponent["metadata"]
  }[] = []
  for (const version of input.allowanceVersions ?? input.compensationVersions) {
    if (
      version.effectiveFrom > cutoff.endDate ||
      (version.effectiveTo && version.effectiveTo < cutoff.startDate)
    )
      continue
    for (const component of version.components) {
      if (
        component.type !== "RECURRING_DEDUCTION" ||
        component.deductionRule == null
      )
        continue
      const rule = parseDeductionRule(component.deductionRule)
      const lineage = component.deductionLineageId
      const amount = cents(component.amount)
      if (
        !rule ||
        !lineage ||
        amount === null ||
        version.currency !== period.currency
      ) {
        issues.push(
          issue(
            "DEDUCTION_RULE_INVALID",
            "Review the recurring deduction configuration.",
            component.id,
          ),
        )
        continue
      }
      if (
        period.frequency === "MONTHLY" &&
        (rule.basis !== "MONTHLY" || rule.allocation !== "BOTH_CUTOFFS")
      ) {
        issues.push(
          issue(
            "DEDUCTION_SCHEDULE_INCOMPATIBLE",
            "The deduction is incompatible with the saved Monthly schedule.",
            component.id,
          ),
        )
        continue
      }
      if (
        rule.allocation !== "BOTH_CUTOFFS" &&
        rule.allocation !==
          (cutoff.first ? "FIRST_CUTOFF_ONLY" : "SECOND_CUTOFF_ONLY")
      )
        continue
      const entries = groups.get(lineage) ?? []
      entries.push({ component, version, rule, amount })
      groups.set(lineage, entries)
    }
  }
  if (!groups.size) return { plans, issues }
  const employmentOn = (day: string) =>
    history.filter(
      ({ startDate, lastEmployedDate }) =>
        startDate <= day &&
        (lastEmployedDate === null || day <= lastEmployedDate),
    )
  if (
    !history.length ||
    history.some(({ verified }) => !verified) ||
    days.some((day) => employmentOn(day).length > 1)
  ) {
    issues.push(
      issue(
        "DEDUCTION_EMPLOYMENT_UNVERIFIED",
        "Verified, nonoverlapping employment is required for recurring deductions.",
      ),
    )
    return { plans, issues }
  }
  for (const [lineage, entries] of groups) {
    const active = days.flatMap((day) =>
      employmentOn(day).length === 1
        ? entries
            .filter(({ version }) => dateIsCovered(version, day))
            .map((entry) => ({ ...entry, day }))
        : [],
    )
    const first = active[0]
    if (!first) continue
    if (
      new Set(active.map(({ day }) => day)).size !== active.length ||
      active.some(({ rule }) => rule.proration !== first.rule.proration)
    ) {
      issues.push(
        issue(
          "DEDUCTION_RULE_CONFLICT",
          "Review overlapping or incompatible deduction versions.",
          lineage,
        ),
      )
      continue
    }
    const inRun = ({ day }: { day: string }) =>
      day >= period.startDate && day <= period.endDate
    const nonProratable = first.rule.proration === "NON_PRORATABLE"
    const due = nonProratable ? [first].filter(inRun) : active.filter(inRun)
    if (!due.length) continue
    if (
      due.some(
        ({ rule }) =>
          rule.recipient !== first.rule.recipient ||
          rule.legalBasis !== first.rule.legalBasis ||
          rule.authorizationReference !== first.rule.authorizationReference,
      )
    ) {
      issues.push(
        issue(
          "DEDUCTION_AUTHORIZATION_CHANGED",
          "Review changes to the deduction recipient or authorization within this cutoff.",
          lineage,
        ),
      )
      continue
    }
    if (
      due.some(
        ({ rule, day }) =>
          rule.authorizationStatus !== "AUTHORIZED" ||
          rule.authorizedFrom > day ||
          (rule.authorizedThrough !== null && rule.authorizedThrough < day),
      )
    ) {
      issues.push(
        issue(
          "DEDUCTION_AUTHORIZATION_REQUIRED",
          "The deduction needs a current authorization.",
          lineage,
        ),
      )
      continue
    }
    const split = (rule: DeductionRule) =>
      period.frequency === "SEMI_MONTHLY" &&
      rule.basis === "MONTHLY" &&
      rule.allocation === "BOTH_CUTOFFS"
    const unchangedFull =
      period.startDate === cutoff.startDate &&
      period.endDate === cutoff.endDate &&
      (nonProratable ||
        (due.length === days.length &&
          due.every(
            ({ rule, amount }) => split(rule) && amount === first.amount,
          )))
    const numerator = due.reduce(
      (sum, { rule, amount }) => sum + amount * (split(rule) ? 1n : 2n),
      0n,
    )
    const denominator = (nonProratable ? 1n : BigInt(days.length)) * 2n
    const scheduled =
      unchangedFull && split(first.rule) && cutoff.first
        ? numerator / denominator
        : roundedQuotient(numerator, denominator)
    plans.push({
      component: first.component,
      lineage,
      scheduled,
      allowPartial: due.every(({ rule }) => rule.allowPartial),
      allowCarryForward: due.every(({ rule }) => rule.allowCarryForward),
      metadata: {
        nominalMonth: month.startDate,
        installmentSlots:
          period.frequency === "MONTHLY" ? "1,2" : cutoff.first ? "1" : "2",
        coverageFrom: due[0]!.day,
        coverageThrough: due.at(-1)!.day,
        authorizationStatus: first.rule.authorizationStatus,
        recipient: first.rule.recipient,
        allocation: first.rule.allocation,
        proration: first.rule.proration,
        eligibleDays: due.length,
        nominalDays: days.length,
        numerator: numerator.toString(),
        denominator: denominator.toString(),
      },
    })
  }
  return { plans, issues }
}

/** Allocate identified recurring deductions against the supplied available pay. */
export function allocateRecurringDeductions(
  input: PayrollEmployeeCalculationInput,
  available: bigint,
) {
  const { plans, issues } = planRecurringDeductions(input)
  const collections = planDeductionCollections(available, plans)
  if (
    collections.filter(({ scheduled }) => scheduled > 0n).length > 1 &&
    collections.some(({ outstanding }) => outstanding > 0n)
  )
    addIssue(
      issues,
      issue(
        "DEDUCTION_PRIORITY_REQUIRED",
        "Available pay cannot cover competing deductions. Review the allocation before approval.",
      ),
    )
  let total = 0n
  const lines: PayrollCalculationComponent[] = []
  collections.forEach(
    ({ scheduled, collected, outstanding, carryForwardEligible }, index) => {
      const { component, lineage, metadata } = plans[index]!
      if (scheduled === 0n) return
      total += collected
      lines.push({
        componentType: "DEDUCTION",
        status: "CALCULATED",
        sourceId: component.id,
        name: component.name,
        amount: money(collected),
        metadata: {
          deductionLineageId: lineage,
          scheduled: money(scheduled),
          proposedCollection: money(collected),
          outstanding: money(outstanding),
          carryForwardEligible,
          ...metadata,
        },
      })
    },
  )
  return { total, lines, issues }
}

export function calculatePayrollEmployee(
  input: PayrollEmployeeCalculationInput,
): PayrollEmployeeCalculationResult {
  const compensationSnapshot = normalizedCompensation(
    input.compensationVersions,
  )
  const finalSpan = input.finalEmploymentId
    ? input.employee.employmentPeriods?.find(
        (period) =>
          period.id === input.finalEmploymentId &&
          period.verified &&
          period.lastEmployedDate,
      )
    : undefined
  const eligibleAttendance = ({ workDate }: { workDate: string }) =>
    !finalSpan ||
    (workDate >= finalSpan.startDate && workDate <= finalSpan.lastEmployedDate!)
  const attendanceSnapshot = normalizeAttendance(
    finalSpan
      ? {
          ...input.attendance,
          expectedWorkdays:
            input.attendance.expectedWorkdays.filter(eligibleAttendance),
          workdays: input.attendance.workdays.filter(eligibleAttendance),
        }
      : input.attendance,
  )
  const attendanceAffectsPay = compensationSnapshot.some(
    (version) => version.payType !== "MONTHLY",
  )
  const components: PayrollCalculationComponent[] = []
  const warnings: PayrollCalculationIssue[] = []
  const blocks: PayrollCalculationIssue[] = []
  const employee = { ...input.employee }
  if (input.finalEmploymentId && input.benefitOnlyFinalPay && finalSpan)
    return {
      employee,
      status: "CALCULATED",
      currency: input.period.currency,
      grossAmount: "0.00",
      deductionsAmount: "0.00",
      netAmount: "0.00",
      components,
      warnings,
      blocks,
      compensationSnapshot,
      attendanceSnapshot,
    }
  const { startDate, endDate, frequency, currency } = input.period
  const adjustment = input.period.transitionAdjustment === true
  const verifiedEligibility =
    Boolean(input.finalEmploymentId) ||
    adjustment ||
    (frequency === "SEMI_MONTHLY" &&
      compensationSnapshot.some((version) => version.payType === "MONTHLY"))
  const employmentPeriods = employee.employmentPeriods ?? []
  const finalEmployment = finalSpan
  const employedOn = (day: string) =>
    employmentPeriods.filter(
      (period) =>
        period.startDate <= day &&
        (!period.lastEmployedDate || day <= period.lastEmployedDate),
    )
  const validPeriod =
    validDateKey(startDate) && validDateKey(endDate) && startDate <= endDate

  if (!validPeriod)
    addIssue(
      blocks,
      issue("PAYROLL_PERIOD_INVALID", "The payroll period dates are invalid."),
    )
  if (currency !== "PHP")
    addIssue(
      blocks,
      issue("PAYROLL_CURRENCY_UNSUPPORTED", "Only PHP payroll is supported."),
    )
  if (!validDateKey(startDate) || !validDateKey(endDate))
    return {
      employee,
      status: "BLOCKED",
      currency,
      grossAmount: null,
      deductionsAmount: null,
      netAmount: null,
      components,
      warnings,
      blocks,
      compensationSnapshot,
      attendanceSnapshot,
    }
  if (!verifiedEligibility && !validDateKey(employee.startDate ?? ""))
    addIssue(
      blocks,
      issue(
        "EMPLOYEE_START_DATE_UNKNOWN",
        "This employee has no start date. Add it in Employee Management, then recalculate.",
      ),
    )
  if (
    !verifiedEligibility &&
    employee.startDate &&
    employee.startDate > endDate
  )
    addIssue(
      blocks,
      issue(
        "EMPLOYEE_NOT_YET_STARTED",
        "The employee starts after this payroll period.",
      ),
    )
  if (!verifiedEligibility && employee.status === "INACTIVE")
    addIssue(
      blocks,
      issue(
        "EMPLOYEE_INACTIVE",
        attendanceSnapshot.workdays.length
          ? "This employee is inactive but has attendance in this period. Set them back to Active in Employee Management and recalculate to check their pay. Keep them Active until the run is approved."
          : "This employee is inactive but has approved leave in this period, and paying leave is not set up. If they left before it, reverse it in Leave Requests and recalculate.",
      ),
    )
  if (!adjustment && employee.status === "ON_LEAVE")
    addIssue(
      blocks,
      issue(
        "LEAVE_POLICY_UNAVAILABLE",
        "Leave pay treatment is not configured.",
      ),
    )

  const hasCompensation = compensationSnapshot.length > 0
  if (!adjustment && !hasCompensation)
    addIssue(
      blocks,
      issue(
        "COMPENSATION_MISSING",
        "No compensation version is recorded for this employee.",
      ),
    )
  for (const version of compensationSnapshot) {
    if (
      !validDateKey(version.effectiveFrom) ||
      (version.effectiveTo && !validDateKey(version.effectiveTo))
    )
      addIssue(
        blocks,
        issue(
          "COMPENSATION_DATE_INVALID",
          "A compensation version has invalid effective dates.",
          version.id,
        ),
      )
    if (version.currency.trim() !== currency)
      addIssue(
        blocks,
        issue(
          "COMPENSATION_CURRENCY_MISMATCH",
          "Compensation currency does not match the payroll period.",
          version.id,
        ),
      )
    if (cents(version.baseRate) === null)
      addIssue(
        blocks,
        issue(
          "COMPENSATION_RATE_INVALID",
          "A compensation rate is outside the supported exact decimal range.",
          version.id,
        ),
      )
    for (const component of version.components)
      if (cents(component.amount) === null)
        addIssue(
          blocks,
          issue(
            "COMPENSATION_COMPONENT_INVALID",
            "A compensation component amount is outside the supported exact decimal range.",
            component.id,
          ),
        )
  }

  const actualDays = new Map<
    string,
    PayrollEmployeeCalculationInput["attendance"]["workdays"][number]
  >()
  for (const day of attendanceSnapshot.workdays) {
    if (actualDays.has(day.workDate))
      addIssue(
        attendanceAffectsPay ? blocks : warnings,
        issue(
          "ATTENDANCE_WORKDAY_DUPLICATE",
          "More than one attendance workday exists for a payroll date.",
          day.workDate,
        ),
      )
    else actualDays.set(day.workDate, day)
  }
  const expectedByDate = new Map<
    string,
    PayrollEmployeeCalculationInput["attendance"]["expectedWorkdays"][number]
  >()
  for (const expected of attendanceSnapshot.expectedWorkdays) {
    if (expectedByDate.has(expected.workDate))
      addIssue(
        attendanceAffectsPay ? blocks : warnings,
        issue(
          "ATTENDANCE_ASSIGNMENT_OVERLAP",
          "More than one attendance policy covers a payroll workday.",
          expected.workDate,
        ),
      )
    else expectedByDate.set(expected.workDate, expected)
  }

  const workedByDate = new Map<string, number | null>()
  for (const [workDate, day] of actualDays) {
    const milliseconds = dayWorkMilliseconds(
      day,
      blocks,
      warnings,
      attendanceAffectsPay,
    )
    workedByDate.set(workDate, milliseconds)
    const expected = expectedByDate.get(workDate)
    if (
      expected &&
      (expected.requiredMinutes !== day.requiredMinutes ||
        expected.isWorkingDay !== day.isWorkingDay)
    )
      addIssue(
        warnings,
        issue(
          "ATTENDANCE_POLICY_SNAPSHOT_DIFFERS",
          "The recorded workday policy differs from its effective schedule; review the attendance snapshot.",
          workDate,
        ),
      )
    if (
      day.isWorkingDay &&
      day.requiredMinutes > 0 &&
      day.overnightRequiresReview
    ) {
      for (const session of day.sessions) {
        if (!session.endedAt) continue
        let firstDate: string
        let lastDate: string
        try {
          firstDate = attendanceWorkDate(
            instant(session.startedAt),
            day.timeZone,
          )
          lastDate = attendanceWorkDate(instant(session.endedAt), day.timeZone)
        } catch {
          addIssue(
            blocks,
            issue(
              "ATTENDANCE_TIMEZONE_INVALID",
              "The attendance timezone cannot safely classify this workday.",
              workDate,
            ),
          )
          break
        }
        if (firstDate !== lastDate) {
          addIssue(
            warnings,
            issue(
              "OVERNIGHT_ATTENDANCE_REVIEW",
              "The attendance policy requires review of overnight work.",
              workDate,
            ),
          )
          break
        }
      }
    }
  }

  if (attendanceSnapshot.expectedWorkdays.length) {
    for (const expected of attendanceSnapshot.expectedWorkdays) {
      if (!expected.isWorkingDay || expected.requiredMinutes <= 0) continue
      const day = actualDays.get(expected.workDate)
      if (!day || day.sessions.length === 0)
        addIssue(
          warnings,
          issue(
            "ATTENDANCE_RECORD_MISSING",
            "Scheduled attendance is missing; no absence deduction is assumed.",
            expected.workDate,
          ),
        )
      const milliseconds = workedByDate.get(expected.workDate)
      if (
        milliseconds !== undefined &&
        milliseconds !== null &&
        milliseconds < expected.requiredMinutes * 60000
      )
        addIssue(
          warnings,
          issue(
            "ATTENDANCE_INCOMPLETE",
            "Recorded time is below the scheduled workday requirement.",
            expected.workDate,
          ),
        )
    }
  } else if (
    input.attendance.policyMissing &&
    compensationSnapshot.some((v) => v.payType !== "MONTHLY")
  ) {
    addIssue(
      blocks,
      issue(
        "ATTENDANCE_POLICY_MISSING",
        "Daily and hourly pay require an assigned attendance policy.",
      ),
    )
  }

  for (const adjustment of attendanceSnapshot.overtimeAdjustments) {
    if (adjustment.status === "APPROVED")
      addIssue(
        warnings,
        issue(
          "OVERTIME_NOT_PRICED",
          "Approved overtime is recorded but has no configured payroll rate or multiplier.",
          adjustment.id,
        ),
      )
    else if (
      adjustment.status === "PENDING" ||
      adjustment.status === "VERIFIED"
    )
      addIssue(
        warnings,
        issue(
          "OVERTIME_REVIEW_PENDING",
          "Overtime is not in a final attendance status and cannot be priced.",
          adjustment.id,
        ),
      )
  }

  let baseCents = 0n
  if (
    !adjustment &&
    !finalEmployment &&
    frequency === "MONTHLY" &&
    compensationSnapshot.some((version) => version.payType === "MONTHLY") &&
    employmentPeriods.some(
      (period) =>
        period.verified &&
        period.lastEmployedDate &&
        period.lastEmployedDate >= startDate &&
        period.lastEmployedDate < endDate,
    )
  ) {
    addIssue(
      blocks,
      issue(
        "FINAL_PAY_EVIDENCE_REQUIRED",
        "Record final-pay evidence for the verified mid-month separation.",
      ),
    )
  }
  if (
    frequency === "MONTHLY" &&
    !adjustment &&
    !finalEmployment &&
    employee.startDate &&
    employee.startDate > startDate &&
    compensationSnapshot.some((v) => v.payType === "MONTHLY")
  )
    addIssue(
      blocks,
      issue(
        "EMPLOYEE_START_PRORATION_UNSUPPORTED",
        "Monthly pay cannot be prorated for a mid-period start.",
      ),
    )

  const versionsIntersecting = compensationSnapshot.filter(
    (version) =>
      version.effectiveFrom <= endDate &&
      (version.effectiveTo === null || version.effectiveTo >= startDate),
  )
  const coveringVersions = compensationSnapshot.filter(
    (version) =>
      version.effectiveFrom <= startDate &&
      (version.effectiveTo === null || version.effectiveTo >= endDate),
  )
  if (!adjustment && hasCompensation && versionsIntersecting.length === 0)
    addIssue(
      blocks,
      issue(
        "COMPENSATION_GAP",
        "No compensation version overlaps this payroll period.",
      ),
    )

  const intersectingPayTypes = new Set(
    versionsIntersecting.map(({ payType }) => payType),
  )
  if (!adjustment && intersectingPayTypes.size > 1)
    addIssue(
      blocks,
      issue(
        "COMPENSATION_PAY_TYPE_REVISION_UNSUPPORTED",
        "Pay type changes inside this payroll period and require manual review.",
      ),
    )

  if (adjustment || intersectingPayTypes.has("MONTHLY")) {
    const monthlyVersions = versionsIntersecting.filter(
      (version) => version.payType === "MONTHLY",
    )
    if (!adjustment && monthlyVersions.length === 0) {
      addIssue(
        blocks,
        issue(
          "COMPENSATION_MISSING",
          "No monthly compensation covers this payroll period.",
        ),
      )
    } else if (finalEmployment && !adjustment) {
      const separation = finalEmployment.lastEmployedDate!
      const month = nominalMonthlyPeriod(separation)
      if (
        frequency !== "MONTHLY" ||
        startDate !== month.startDate ||
        endDate !== month.endDate
      ) {
        addIssue(
          blocks,
          issue(
            "FINAL_SALARY_CUTOFF_REVIEW",
            "Reconcile the final monthly salary with any earlier cutoff before approval.",
          ),
        )
      } else {
        const dayMs = 86_400_000
        const days = BigInt(
          (Date.parse(month.endDate) - Date.parse(month.startDate)) / dayMs + 1,
        )
        let numerator = 0n
        for (
          let time = Date.parse(startDate);
          time <= Date.parse(separation);
          time += dayMs
        ) {
          const date = new Date(time).toISOString().slice(0, 10)
          if (date < finalEmployment.startDate) continue
          const versions = monthlyVersions.filter((version) =>
            dateIsCovered(version, date),
          )
          const rate =
            versions.length === 1 ? cents(versions[0]!.baseRate) : null
          if (rate === null) {
            addIssue(
              blocks,
              issue(
                "FINAL_SALARY_RATE_REVIEW",
                "Each final employment day requires one verified monthly rate.",
                date,
              ),
            )
          } else numerator += rate
        }
        baseCents += roundedQuotient(numerator, days)
        components.push({
          componentType: "BASE_EARNING",
          status: "CALCULATED",
          sourceId: finalEmployment.id,
          name: "Final monthly salary",
          amount: money(baseCents),
          metadata: {
            payType: "MONTHLY",
            finalEmploymentId: finalEmployment.id,
            eligibleEndDate: separation,
            normalDays: Number(days),
            formula: "MONTHLY_SALARY_X_ELIGIBLE_DAYS_OVER_MONTH_DAYS",
          },
        })
      }
    } else if (adjustment || frequency === "SEMI_MONTHLY") {
      const cutoffDay = input.period.firstCutoffDay
      if (
        !validPeriod ||
        (!adjustment &&
          (cutoffDay == null ||
            !Number.isInteger(cutoffDay) ||
            cutoffDay < 1 ||
            cutoffDay > 27))
      ) {
        addIssue(
          blocks,
          issue(
            "SEMI_MONTHLY_CUTOFF_INVALID",
            "A valid first cutoff day is required.",
          ),
        )
      } else {
        const cutoff = adjustment
          ? { ...nominalMonthlyPeriod(startDate), first: false }
          : semiMonthlyCutoff(startDate, cutoffDay!)
        if (endDate > cutoff.endDate) {
          addIssue(
            blocks,
            issue(
              "SEMI_MONTHLY_CUTOFF_INVALID",
              "The payroll period spans more than one cutoff.",
            ),
          )
        } else if (!blocks.length) {
          if (
            !employmentPeriods.length ||
            employmentPeriods.some(
              (employment) =>
                !employment.verified ||
                !validDateKey(employment.startDate) ||
                (employment.lastEmployedDate !== null &&
                  (!validDateKey(employment.lastEmployedDate) ||
                    employment.lastEmployedDate < employment.startDate)),
            )
          )
            addIssue(
              blocks,
              issue(
                "EMPLOYMENT_HISTORY_UNVERIFIED",
                "Verified employment periods are required for semi-monthly salary.",
              ),
            )
          const dayMs = 86_400_000
          const normalDays = BigInt(
            (Date.parse(cutoff.endDate) - Date.parse(cutoff.startDate)) /
              dayMs +
              1,
          )
          let numerator = 0n
          const segments: {
            versionId: string
            startDate: string
            endDate: string
            days: number
          }[] = []
          for (
            let time = Date.parse(startDate);
            time <= Date.parse(endDate);
            time += dayMs
          ) {
            const day = new Date(time).toISOString().slice(0, 10)
            const employment = employedOn(day)
            if (employment.length > 1) {
              addIssue(
                blocks,
                issue(
                  "EMPLOYMENT_HISTORY_OVERLAP",
                  "Employment periods overlap.",
                  day,
                ),
              )
              continue
            }
            if (!employment.length) continue
            if (adjustment) {
              const covered = input.period.transitionCoverage?.[day] ?? 0
              if (covered > 1)
                addIssue(
                  blocks,
                  issue(
                    "TRANSITION_OBLIGATION_OVERLAP",
                    "Approved payroll coverage is ambiguous or overlaps on this date.",
                    day,
                  ),
                )
              if (covered) continue
            }
            const applicable = (
              adjustment ? versionsIntersecting : monthlyVersions
            ).filter((version) => dateIsCovered(version, day))
            const version = applicable[0]
            if (applicable.length !== 1 || !version) {
              addIssue(
                blocks,
                issue(
                  applicable.length
                    ? "COMPENSATION_OVERLAP"
                    : "COMPENSATION_GAP",
                  applicable.length
                    ? "More than one monthly rate applies on this date."
                    : "No monthly rate applies on this date.",
                  day,
                ),
              )
              continue
            }
            if (version.payType !== "MONTHLY") {
              addIssue(
                blocks,
                issue(
                  "TRANSITION_MONTHLY_RATE_REQUIRED",
                  "An eligible adjustment date needs a monthly compensation rate.",
                  day,
                ),
              )
              continue
            }
            numerator += cents(version.baseRate)!
            const previous = segments.at(-1)
            if (
              previous?.versionId === version.id &&
              Date.parse(previous.endDate) === time - dayMs
            ) {
              previous.endDate = day
              previous.days++
            } else {
              segments.push({
                versionId: version.id,
                startDate: day,
                endDate: day,
                days: 1,
              })
            }
          }
          if (!blocks.length && !segments.length && !adjustment)
            addIssue(
              blocks,
              issue(
                "NO_ELIGIBLE_EMPLOYMENT_DAYS",
                "No eligible employment days fall in this cutoff.",
              ),
            )
          if (!blocks.length && segments.length) {
            const fullUnchanged =
              segments.length === 1 && BigInt(segments[0]!.days) === normalDays
            baseCents =
              fullUnchanged && cutoff.first
                ? numerator / (2n * normalDays)
                : roundedQuotient(
                    numerator,
                    (adjustment ? 1n : 2n) * normalDays,
                  )
            components.push({
              componentType: "BASE_EARNING",
              status: "CALCULATED",
              sourceId: segments.length === 1 ? segments[0]!.versionId : null,
              name: adjustment
                ? "Monthly transition base pay"
                : "Monthly base pay",
              amount: money(baseCents),
              metadata: {
                payType: "MONTHLY",
                nominalStartDate: cutoff.startDate,
                nominalEndDate: cutoff.endDate,
                cutoff: adjustment ? null : cutoff.first ? 1 : 2,
                normalDays: Number(normalDays),
                formula: adjustment
                  ? "MONTHLY_SALARY_X_ELIGIBLE_DAYS_OVER_MONTH_DAYS"
                  : "HALF_MONTHLY_SALARY_X_ELIGIBLE_DAYS_OVER_CUTOFF_DAYS",
                eligibleStartDate: segments[0]!.startDate,
                eligibleEndDate: segments.at(-1)!.endDate,
                rounding: fullUnchanged && cutoff.first ? "DOWN" : "HALF_UP",
                salarySegments: JSON.stringify(segments),
              },
            })
            for (
              let time = Date.parse(
                input.period.transitionReviewStart ?? cutoff.startDate,
              );
              !adjustment && time <= Date.parse(cutoff.endDate);
              time += dayMs
            ) {
              const day = new Date(time).toISOString().slice(0, 10)
              if (day > endDate && input.period.nextScheduleId) continue
              if (
                (day >= startDate && day <= endDate) ||
                !employedOn(day).length
              )
                continue
              if (input.period.transitionCoverage?.[day] === 1) continue
              addIssue(
                warnings,
                issue(
                  "PAYROLL_TRANSITION_RECONCILIATION_REQUIRED",
                  "This date must be covered by exactly one approved payroll obligation before approval.",
                  day,
                ),
              )
            }
          }
        }
      }
    } else if (!periodIsFullCalendarMonth(startDate, endDate)) {
      addIssue(
        blocks,
        issue(
          "MONTHLY_PARTIAL_PERIOD_UNSUPPORTED",
          "Monthly salary cannot be prorated for a partial calendar month.",
        ),
      )
    } else {
      const version = monthlyVersions[0]!
      const amount = cents(version.baseRate)
      const start = Date.parse(startDate)
      const end = Date.parse(endDate)
      let nextDay = start
      const unchangedMonthlyCoverage =
        monthlyVersions.length === versionsIntersecting.length &&
        monthlyVersions.every((entry) => {
          const from = Math.max(start, Date.parse(entry.effectiveFrom))
          const through = Math.min(
            end,
            Date.parse(entry.effectiveTo ?? endDate),
          )
          if (
            from !== nextDay ||
            through < from ||
            entry.baseRate !== version.baseRate ||
            entry.currency !== version.currency
          )
            return false
          nextDay = through + 86_400_000
          return true
        }) &&
        nextDay === end + 86_400_000
      if (!unchangedMonthlyCoverage) {
        addIssue(
          blocks,
          issue(
            "MONTHLY_RATE_REVISION_UNSUPPORTED",
            "Monthly base pay requires one rate and currency with continuous, non-overlapping coverage for the whole period.",
          ),
        )
      } else if (amount !== null) {
        baseCents += amount
        components.push({
          componentType: "BASE_EARNING",
          status: "CALCULATED",
          sourceId: version.id,
          name: "Monthly base pay",
          amount: money(amount),
          metadata: {
            payType: "MONTHLY",
            compensationVersionId: version.id,
            ...(monthlyVersions.length > 1 && {
              compensationVersionIds: JSON.stringify(
                monthlyVersions.map(({ id }) => id),
              ),
            }),
          },
        })
      }
    }
  }

  const unitVersions = versionsIntersecting.filter(
    (version) =>
      !adjustment &&
      (version.payType === "DAILY" || version.payType === "HOURLY") &&
      !intersectingPayTypes.has("MONTHLY"),
  )
  if (unitVersions.length) {
    if (
      input.attendance.policyMissing ||
      attendanceSnapshot.expectedWorkdays.length === 0
    ) {
      addIssue(
        blocks,
        issue(
          "ATTENDANCE_POLICY_MISSING",
          "Daily and hourly pay require an assigned attendance policy with scheduled workdays.",
        ),
      )
    } else {
      const groups = new Map<
        string,
        {
          version: PayrollCompensationVersionInput
          cents: bigint
          units: number
          milliseconds: bigint
        }
      >()
      let verifiableDays = 0
      for (const expected of attendanceSnapshot.expectedWorkdays) {
        if (!expected.isWorkingDay || expected.requiredMinutes <= 0) continue
        if (employee.startDate && expected.workDate < employee.startDate)
          continue
        if (
          finalEmployment &&
          (expected.workDate < finalEmployment.startDate ||
            expected.workDate > finalEmployment.lastEmployedDate!)
        )
          continue
        const day = actualDays.get(expected.workDate)
        if (!day || day.sessions.length === 0) continue
        const workedMilliseconds = workedByDate.get(expected.workDate)
        if (workedMilliseconds === null || workedMilliseconds === undefined)
          continue
        const requiredMilliseconds = day.requiredMinutes * 60_000
        if (workedMilliseconds > requiredMilliseconds)
          addIssue(
            warnings,
            issue(
              "OVERTIME_NOT_PRICED",
              "Time beyond the scheduled workday is not priced without an overtime rate.",
              expected.workDate,
            ),
          )
        const amountableMilliseconds = Math.min(
          workedMilliseconds,
          requiredMilliseconds,
        )
        const complete = workedMilliseconds >= requiredMilliseconds
        if (amountableMilliseconds > 0) verifiableDays += 1
        if (!complete)
          addIssue(
            warnings,
            issue(
              "ATTENDANCE_INCOMPLETE",
              "Recorded time is below the scheduled workday requirement.",
              expected.workDate,
            ),
          )

        const versionMatches = compensationSnapshot.filter((version) =>
          dateIsCovered(version, expected.workDate),
        )
        if (versionMatches.length !== 1) {
          addIssue(
            blocks,
            issue(
              versionMatches.length === 0
                ? "COMPENSATION_GAP"
                : "COMPENSATION_OVERLAP",
              versionMatches.length === 0
                ? "No compensation version covers a scheduled attendance date."
                : "More than one compensation version covers a scheduled attendance date.",
              expected.workDate,
            ),
          )
          continue
        }
        const version = versionMatches[0]!
        if (version.payType !== "DAILY" && version.payType !== "HOURLY") {
          addIssue(
            blocks,
            issue(
              "COMPENSATION_PAY_TYPE_MISMATCH",
              "The effective compensation version does not define a daily or hourly rate.",
              version.id,
            ),
          )
          continue
        }
        const rate = cents(version.baseRate)
        if (rate === null) continue
        const group = groups.get(version.id) ?? {
          version,
          cents: 0n,
          units: 0,
          milliseconds: 0n,
        }
        if (version.payType === "DAILY") {
          if (complete) {
            group.cents += rate
            group.units += 1
          }
        } else {
          group.milliseconds += BigInt(amountableMilliseconds)
          group.units += amountableMilliseconds > 0 ? 1 : 0
        }
        groups.set(version.id, group)
      }

      for (const group of groups.values()) {
        let amount = group.cents
        const metadata: PayrollCalculationComponent["metadata"] = {
          payType: group.version.payType,
          compensationVersionId: group.version.id,
          workdayCount: group.units,
        }
        if (group.version.payType === "HOURLY") {
          const rate = cents(group.version.baseRate)!
          amount = roundedQuotient(rate * group.milliseconds, 3_600_000n)
          metadata.workedMilliseconds = Number(group.milliseconds)
        }
        if (amount > MAX_CENTS) {
          addIssue(
            blocks,
            issue(
              "CALCULATED_AMOUNT_OUT_OF_RANGE",
              "The calculated amount exceeds the supported money range.",
              group.version.id,
            ),
          )
          continue
        }
        baseCents += amount
        components.push({
          componentType: "BASE_EARNING",
          status: "CALCULATED",
          sourceId: group.version.id,
          name:
            group.version.payType === "DAILY"
              ? "Daily base pay"
              : "Hourly base pay",
          amount: money(amount),
          metadata,
        })
      }
      if (verifiableDays === 0)
        addIssue(
          blocks,
          issue(
            "NO_VERIFIABLE_WORKDAYS",
            "No scheduled workday has recorded attendance that can support a daily or hourly amount.",
          ),
        )
    }
  }

  let allowanceCents = 0n
  let deductionCents = 0n
  if (
    !adjustment &&
    validPeriod &&
    (frequency === "MONTHLY" ||
      (Number.isInteger(input.period.firstCutoffDay) &&
        input.period.firstCutoffDay! >= 1 &&
        input.period.firstCutoffDay! <= 27))
  ) {
    const allocated = allocateClassifiedAllowances(input)
    allowanceCents += allocated.total
    components.push(...allocated.lines)
    for (const problem of allocated.issues) addIssue(blocks, problem)
  }
  const componentEligible =
    frequency === "MONTHLY" &&
    periodIsFullCalendarMonth(startDate, endDate) &&
    coveringVersions.length === 1
  const componentVersions = adjustment
    ? []
    : componentEligible
      ? coveringVersions
      : versionsIntersecting
  for (const version of componentVersions) {
    for (const component of version.components) {
      if (hasAllowanceRule(component)) continue
      if (
        component.type === "RECURRING_DEDUCTION" &&
        component.deductionRule != null
      )
        continue
      const amount = cents(component.amount)
      if (
        !componentEligible ||
        !coveringVersions.some(({ id }) => id === version.id)
      ) {
        components.push({
          componentType:
            component.type === "ALLOWANCE" ? "ALLOWANCE" : "DEDUCTION",
          status: "UNRESOLVED",
          sourceId: component.id,
          name: component.name,
          amount: null,
          metadata: {
            compensationVersionId: version.id,
            calculationType: component.calculationType,
          },
        })
        addIssue(
          warnings,
          issue(
            "FIXED_COMPONENT_ALLOCATION_UNSUPPORTED",
            frequency === "MONTHLY" &&
              periodIsFullCalendarMonth(startDate, endDate)
              ? "This recurring component lacks rules for allocation across compensation revisions. Review its configuration."
              : "A fixed recurring component cannot be allocated to this partial or semi-monthly period.",
            component.id,
          ),
        )
        continue
      }
      if (amount === null) continue
      const isAllowance = component.type === "ALLOWANCE"
      if (isAllowance) allowanceCents += amount
      else deductionCents += amount
      components.push({
        componentType: isAllowance ? "ALLOWANCE" : "DEDUCTION",
        status: "CALCULATED",
        sourceId: component.id,
        name: component.name,
        amount: money(amount),
        metadata: {
          compensationVersionId: version.id,
          calculationType: component.calculationType,
        },
      })
    }
  }
  const grossCents = baseCents + allowanceCents
  if (
    !adjustment &&
    validPeriod &&
    (frequency === "MONTHLY" ||
      (Number.isInteger(input.period.firstCutoffDay) &&
        input.period.firstCutoffDay! >= 1 &&
        input.period.firstCutoffDay! <= 27))
  ) {
    const allocation = allocateRecurringDeductions(
      input,
      grossCents - deductionCents,
    )
    for (const problem of allocation.issues) addIssue(blocks, problem)
    deductionCents += allocation.total
    components.push(...allocation.lines)
  }
  const netCents = grossCents - deductionCents
  if (grossCents > MAX_CENTS || deductionCents > MAX_CENTS)
    addIssue(
      blocks,
      issue(
        "CALCULATED_AMOUNT_OUT_OF_RANGE",
        "The calculated amount exceeds the supported money range.",
      ),
    )
  if (netCents < 0n)
    addIssue(
      blocks,
      issue(
        "DEDUCTIONS_EXCEED_GROSS",
        "Recorded recurring deductions exceed known earnings; manual review is required.",
      ),
    )

  const status = blocks.length
    ? "BLOCKED"
    : warnings.length
      ? "REVIEW_REQUIRED"
      : "CALCULATED"

  return result(status)

  function result(
    status: PayrollEmployeeCalculationResult["status"],
  ): PayrollEmployeeCalculationResult {
    const ready = status !== "BLOCKED"
    return {
      employee,
      status,
      currency,
      grossAmount: ready ? money(grossCents) : null,
      deductionsAmount: ready ? money(deductionCents) : null,
      netAmount: ready ? money(netCents) : null,
      components,
      warnings,
      blocks,
      compensationSnapshot,
      attendanceSnapshot,
    }
  }
}
