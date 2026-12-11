import assert from "node:assert/strict"
import { test } from "node:test"
import { Prisma } from "../../../src/generated/prisma/client.js"
import { monthlyStatutoryShares } from "../../../src/features/payroll/payroll-statutory-contributions.js"
import { periodicWithholding } from "../../../src/features/payroll/payroll-withholding-tax.js"
import { thirteenthMonthEntitlement } from "../../../src/features/payroll/payroll-benefits.js"
import {
  premiumTreatmentEvidenceDigest,
  resolvePremiumTreatmentPreview,
} from "../../../src/features/payroll/payroll-premium-snapshot.js"
import {
  calculatePremiumEntitlement,
  premiumClassificationReconciles,
  type PremiumCalculationInput,
} from "../../../src/features/payroll/payroll-premium-calculator.js"

function fixture(): PremiumCalculationInput {
  return {
    employeeId: "synthetic",
    timeZone: "Asia/Manila",
    periodStart: "2099-01-01T00:00:00.000Z",
    periodEnd: "2099-01-03T00:00:00.000Z",
    compensationVersions: [
      {
        id: "compensation",
        payType: "HOURLY",
        baseRate: "100",
        currency: "PHP",
        effectiveFrom: "2099-01-01",
        effectiveTo: null,
        components: [],
      },
    ],
    policies: [
      {
        id: "policy",
        status: "ACTIVE",
        enabled: true,
        effectiveFrom: "2099-01-01",
        eligibilityGroups: ["HOURLY"],
        coverageConfirmed: true,
        monthlyAnnualDays: null,
        monthlyNormalHours: null,
        dailyNormalHours: null,
        nightEnabled: true,
        nightPercent: "10",
        nightStart: "22:00",
        nightEnd: "06:00",
        rules: [
          { classification: "ORDINARY", firstHours: "1", overtime: "1.25" },
          {
            classification: "REGULAR_HOLIDAY",
            firstHours: "2",
            overtime: "2.6",
          },
        ],
      },
    ],
    days: ["2099-01-01", "2099-01-02"].map((date) => ({
      date,
      assignmentId: "assignment",
      policyId: "policy",
      eligibility: "ELIGIBLE",
      legallyConfirmed: true,
      isWorkingDay: true,
      holidayCoverageConfirmed: true,
      holidays:
        date === "2099-01-02"
          ? [{ id: "holiday", classification: "REGULAR" }]
          : [],
    })),
    sessions: [
      {
        id: "session",
        employeeId: "synthetic",
        shiftId: "shift",
        scheduleAssignmentId: "synthetic-schedule",
        start: "2099-01-01T13:00:00.000Z",
        end: "2099-01-01T17:00:00.000Z",
        breaks: [],
        normalMinutes: 120,
        normalThresholdReference: "synthetic-policy-threshold",
      },
    ],
    overtime: [
      {
        id: "approved",
        employeeId: "synthetic",
        sessionId: "session",
        status: "APPROVED",
        start: "2099-01-01T15:00:00.000Z",
        end: "2099-01-01T17:00:00.000Z",
        overtimeMinutes: 120,
      },
    ],
    baseCoverageEvidence: [
      {
        employeeId: "synthetic",
        sessionId: "session",
        compensationId: "compensation",
        start: "2099-01-01T00:00:00.000Z",
        end: "2099-01-01T15:00:00.000Z",
        covered: true,
        sourceReference: "synthetic-base",
        reason: "Verified synthetic coverage",
      },
      {
        employeeId: "synthetic",
        sessionId: "session",
        compensationId: "compensation",
        start: "2099-01-01T15:00:00.000Z",
        end: "2099-01-03T00:00:00.000Z",
        covered: false,
        sourceReference: "synthetic-base",
        reason: "Verified synthetic exclusion",
      },
    ],
  }
}

test("synthetic reviewed premium treatments reconcile with existing gross-to-net services", () => {
  const calculated = calculatePremiumEntitlement(fixture())
  assert.equal(calculated.status, "CALCULATED")
  const evidence = {
    calculationId: "synthetic-calculation",
    itemId: "synthetic-item",
    employeeId: "synthetic",
    segments: calculated.segments,
    classifiedEarnings: calculated.classifiedEarnings,
  }
  const subject = {
    calculationId: evidence.calculationId,
    itemId: evidence.itemId,
    employeeId: evidence.employeeId,
    evidence,
  }
  const evidenceDigest = premiumTreatmentEvidenceDigest(subject)
  const treatments = {
    gross: "INCLUDED",
    sss: "INCLUDED",
    philhealth: "EXCLUDED",
    pagibig: "EXCLUDED",
    withholding: "INCLUDED",
    regularOrSupplementary: "SUPPLEMENTARY",
    minimumWageEarner: "EXCLUDED",
    thirteenthMonth: "EXCLUDED",
  } as const
  const references = Object.fromEntries(
    Object.keys(treatments).map((key) => [key, `synthetic-reviewed-${key}`]),
  )
  const reviews = calculated.classifiedEarnings.map((row) => ({
    evidenceDigest,
    calculationId: subject.calculationId,
    itemId: subject.itemId,
    employeeId: subject.employeeId,
    segmentId: row.segmentId,
    identity: row.identity,
    amount: row.amount,
    recordedBy: "synthetic-preparer",
    reviewedBy: "synthetic-reviewer",
    reviewedAt: "2026-01-02T00:00:00Z",
    references,
    treatments,
  }))
  const resolved = resolvePremiumTreatmentPreview({
    ...subject,
    earnings: calculated.classifiedEarnings,
    reviews,
  })
  assert.deepEqual(resolved.unresolved, [])
  assert.equal(resolved.operationalApproval, "BLOCKED")
  assert.equal(resolved.totals.gross, "433.50")
  const gross = new Prisma.Decimal("30000.00").plus(resolved.totals.gross!)
  const shares = monthlyStatutoryShares({
    sss: new Prisma.Decimal("30000").plus(resolved.totals.sss!),
    philhealth: new Prisma.Decimal("30000").plus(resolved.totals.philhealth!),
    pagibig: new Prisma.Decimal("30000").plus(resolved.totals.pagibig!),
  })
  const deductions = shares.reduce(
    (sum, row) => sum.plus(row.employee),
    new Prisma.Decimal(0),
  )
  const tax = periodicWithholding(gross.minus(deductions), "MONTHLY")!
  assert.equal(gross.toFixed(2), "30433.50")
  assert.equal(deductions.toFixed(2), "2475.00")
  assert.equal(tax.toFixed(2), "1068.83")
  assert.equal(gross.minus(deductions).minus(tax).toFixed(2), "26889.67")
  assert.equal(
    thirteenthMonthEntitlement(
      new Prisma.Decimal("30000").plus(resolved.totals.thirteenthMonth!),
    ).toFixed(2),
    "2500.00",
  )
  const stale = resolvePremiumTreatmentPreview({
    ...subject,
    evidence: { ...evidence, segments: [] },
    earnings: calculated.classifiedEarnings,
    reviews,
  })
  assert.ok(stale.unresolved.includes("gross"))
  const selfReview = resolvePremiumTreatmentPreview({
    ...subject,
    earnings: calculated.classifiedEarnings,
    reviews: reviews.map((review) => ({
      ...review,
      reviewedBy: review.recordedBy,
    })),
  })
  assert.ok(selfReview.unresolved.includes("sss"))
  const partial = resolvePremiumTreatmentPreview({
    ...subject,
    earnings: calculated.classifiedEarnings,
    reviews: reviews.map((review) => ({
      ...review,
      treatments: { ...review.treatments, pagibig: "UNRESOLVED" as const },
    })),
  })
  assert.equal(partial.totals.pagibig, null)
  assert.equal(partial.totals.sss, "433.50")
})

test("splits holiday and night boundaries while preserving overtime threshold", () => {
  const input = fixture(),
    result = calculatePremiumEntitlement(input)
  assert.equal(result.status, "CALCULATED")
  assert.deepEqual(
    result.segments.map((segment) => [
      segment.workDate,
      segment.timeKind,
      segment.minutes,
      segment.night,
    ]),
    [
      ["2099-01-01", "FIRST_HOURS", 60, false],
      ["2099-01-01", "FIRST_HOURS", 60, true],
      ["2099-01-01", "OVERTIME", 60, true],
      ["2099-01-02", "OVERTIME", 60, true],
    ],
  )
  assert.equal(result.totals?.overtimeEarnings, "385.00")
  assert.equal(result.totals?.nightDifferential, "48.50")
  assert.equal(result.totals?.totalAdditional, "433.50")
  assert.ok(
    result.classifiedEarnings.some(
      (row) =>
        row.identity === "OVERTIME" &&
        row.workClassification === "REGULAR_HOLIDAY",
    ),
  )
  assert.ok(
    result.classifiedEarnings.some(
      (row) => row.identity === "NIGHT_DIFFERENTIAL",
    ),
  )
  assert.ok(
    result.classifiedEarnings.some(
      (row) => row.identity === "ADDITIONAL_BASIC_COMPENSATION",
    ),
  )
  assert.ok(
    result.classifiedEarnings.every(
      (row) =>
        row.status === "REVIEW_REQUIRED" &&
        Object.values(row.treatments).every((value) => value === "UNRESOLVED"),
    ),
  )
  const classifiedCents = result.classifiedEarnings.reduce(
    (total, row) => total + Math.round(Number(row.amount) * 100),
    0,
  )
  assert.equal(classifiedCents, 43350)
  assert.equal(premiumClassificationReconciles(result), true)
  assert.equal(
    premiumClassificationReconciles({
      ...result,
      classifiedEarnings: result.classifiedEarnings.filter(
        (row) => row.amount === "0.00",
      ),
    }),
    false,
  )
  assert.equal(
    premiumClassificationReconciles({
      ...result,
      totals: { totalAdditional: "0.00" },
    }),
    false,
  )
  assert.equal(
    premiumClassificationReconciles({
      ...result,
      classifiedEarnings: [
        ...result.classifiedEarnings,
        { ...result.classifiedEarnings[0], amount: "0.01" },
      ],
    }),
    false,
  )
  assert.deepEqual(calculatePremiumEntitlement(input), result)
})

test("subtracts basic pay already included for overtime", () => {
  const input = fixture()
  input.baseCoverageEvidence[1].covered = true
  const result = calculatePremiumEntitlement(input)
  assert.equal(result.status, "CALCULATED")
  assert.equal(result.totals?.baseAlreadyCovered, "400.00")
  assert.equal(result.totals?.overtimeEarnings, "185.00")
  assert.equal(result.totals?.nightDifferential, "48.50")
  assert.equal(result.totals?.totalAdditional, "233.50")
  input.baseCoverageEvidence.pop()
  assert.equal(
    calculatePremiumEntitlement(input).warnings[0].code,
    "BASE_PAY_COVERAGE_UNCONFIRMED",
  )
})

test("does not calculate without approval, base coverage or eligibility", () => {
  const input = fixture()
  input.overtime[0].status = "VERIFIED"
  assert.equal(
    calculatePremiumEntitlement(input).warnings[0].code,
    "OVERTIME_APPROVAL_REQUIRED",
  )
  const coverage = input.baseCoverageEvidence
  input.baseCoverageEvidence = []
  assert.equal(
    calculatePremiumEntitlement(input).warnings[0].code,
    "BASE_PAY_COVERAGE_UNCONFIRMED",
  )
  input.baseCoverageEvidence = coverage
  input.overtime[0].status = "APPROVED"
  input.days[0].legallyConfirmed = false
  assert.equal(
    calculatePremiumEntitlement(input).warnings[0].code,
    "ELIGIBILITY_REVIEW_REQUIRED",
  )
})

test("detects duplicate overtime and refuses an unconfirmed rest-day threshold", () => {
  const input = fixture()
  input.overtime.push({ ...input.overtime[0], id: "duplicate" })
  assert.equal(
    calculatePremiumEntitlement(input).warnings[0].code,
    "OVERLAPPING_OVERTIME",
  )
  input.overtime.pop()
  input.sessions[0].normalMinutes = 0
  assert.equal(
    calculatePremiumEntitlement(input).warnings[0].code,
    "NORMAL_HOURS_UNCONFIRMED",
  )
})

test("uses configured monthly and daily divisors and blocks missing ones", () => {
  const input = fixture()
  input.compensationVersions[0].payType = "MONTHLY"
  input.compensationVersions[0].baseRate = "24000"
  input.policies[0].eligibilityGroups = ["MONTHLY"]
  input.policies[0].monthlyAnnualDays = "300"
  input.policies[0].monthlyNormalHours = "8"
  assert.equal(calculatePremiumEntitlement(input).segments[0].hourlyRate, "120")
  input.policies[0].monthlyAnnualDays = null
  assert.equal(
    calculatePremiumEntitlement(input).warnings[0].code,
    "RATE_DERIVATION_UNAVAILABLE",
  )
  input.compensationVersions[0].payType = "DAILY"
  input.compensationVersions[0].baseRate = "800"
  input.policies[0].eligibilityGroups = ["DAILY"]
  input.policies[0].dailyNormalHours = "8"
  assert.equal(calculatePremiumEntitlement(input).segments[0].hourlyRate, "100")
})

test("requires interval and compensation-specific base coverage for every pay basis", () => {
  for (const basis of ["MONTHLY", "DAILY", "HOURLY"] as const) {
    const input = fixture()
    input.compensationVersions[0].payType = basis
    input.policies[0].eligibilityGroups = [basis]
    input.policies[0].monthlyAnnualDays = "300"
    input.policies[0].monthlyNormalHours = "8"
    input.policies[0].dailyNormalHours = "8"
    assert.equal(calculatePremiumEntitlement(input).status, "CALCULATED")
    input.baseCoverageEvidence[0].compensationId = "another-revision"
    assert.equal(
      calculatePremiumEntitlement(input).warnings[0].code,
      "BASE_PAY_COVERAGE_UNCONFIRMED",
    )
  }
})

test("retains shift threshold across sessions and a cutoff", () => {
  const input = fixture()
  input.sessions = [
    { ...input.sessions[0], id: "part-one", end: "2099-01-01T14:00:00.000Z" },
    { ...input.sessions[0], id: "part-two", start: "2099-01-01T14:00:00.000Z" },
  ]
  input.overtime[0].sessionId = "part-two"
  input.baseCoverageEvidence = input.baseCoverageEvidence.map((row) => ({
    ...row,
    sessionId: "part-two",
  }))
  input.periodStart = "2099-01-01T15:00:00.000Z"
  const result = calculatePremiumEntitlement(input)
  assert.equal(result.status, "CALCULATED")
  assert.deepEqual(
    result.segments.map((segment) => segment.timeKind),
    ["OVERTIME", "OVERTIME"],
  )
  assert.equal(result.totals?.overtimeEarnings, "385.00")
})

test("removes unpaid breaks and rejects overlapping requests", () => {
  const input = fixture()
  input.sessions[0].breaks = [
    {
      id: "break",
      start: "2099-01-01T13:00:00.000Z",
      end: "2099-01-01T13:30:00.000Z",
      isPaid: false,
    },
  ]
  input.sessions[0].normalMinutes = 90
  const result = calculatePremiumEntitlement(input)
  assert.equal(result.status, "CALCULATED")
  assert.equal(
    result.segments.reduce((total, row) => total + row.minutes, 0),
    210,
  )
  const withOvertimeBreak = fixture()
  withOvertimeBreak.sessions[0].breaks = [
    {
      id: "ot-break",
      start: "2099-01-01T15:00:00.000Z",
      end: "2099-01-01T15:30:00.000Z",
      isPaid: false,
    },
  ]
  withOvertimeBreak.overtime[0].overtimeMinutes = 90
  const overtimeResult = calculatePremiumEntitlement(withOvertimeBreak)
  assert.equal(overtimeResult.status, "CALCULATED")
  assert.equal(
    overtimeResult.segments
      .filter((row) => row.timeKind === "OVERTIME")
      .reduce((sum, row) => sum + row.minutes, 0),
    90,
  )
})

test("uses configured holiday and rest-day multipliers", () => {
  for (const scenario of [
    {
      classification: "REST_DAY",
      holiday: null,
      working: false,
      multiplier: "1.50",
    },
    {
      classification: "SPECIAL_DAY",
      holiday: "SPECIAL_NON_WORKING" as const,
      working: true,
      multiplier: "1.70",
    },
    {
      classification: "SPECIAL_DAY_REST",
      holiday: "SPECIAL_NON_WORKING" as const,
      working: false,
      multiplier: "1.80",
    },
    {
      classification: "REGULAR_HOLIDAY",
      holiday: "REGULAR" as const,
      working: true,
      multiplier: "2.10",
    },
    {
      classification: "REGULAR_HOLIDAY_REST",
      holiday: "REGULAR" as const,
      working: false,
      multiplier: "2.70",
    },
    {
      classification: "DOUBLE_REGULAR",
      holiday: "DOUBLE_REGULAR" as const,
      working: true,
      multiplier: "3.10",
    },
    {
      classification: "DOUBLE_REGULAR_REST",
      holiday: "DOUBLE_REGULAR" as const,
      working: false,
      multiplier: "4.00",
    },
  ]) {
    const input = fixture()
    input.sessions[0].end = "2099-01-01T14:00:00.000Z"
    input.overtime = []
    input.days[0].isWorkingDay = scenario.working
    input.days[0].holidays = scenario.holiday
      ? [{ id: "holiday", classification: scenario.holiday }]
      : []
    input.policies[0].rules = [
      {
        classification: scenario.classification,
        firstHours: scenario.multiplier,
        overtime: "5",
      },
    ]
    const result = calculatePremiumEntitlement(input)
    assert.equal(result.status, "CALCULATED", scenario.classification)
    assert.equal(
      result.classifiedEarnings[0].identity,
      scenario.classification.startsWith("SPECIAL_DAY")
        ? "SPECIAL_NON_WORKING_HOLIDAY_PREMIUM"
        : scenario.classification.startsWith("REGULAR_HOLIDAY") ||
            scenario.classification.startsWith("DOUBLE_REGULAR")
          ? "REGULAR_HOLIDAY_PREMIUM"
          : "REST_DAY_PREMIUM",
    )
    assert.equal(
      result.classifiedEarnings[0].workClassification,
      scenario.classification,
    )
    assert.equal(
      result.segments[0].multiplier,
      String(Number(scenario.multiplier)),
    )
  }
})

test("resolves policy and compensation revisions at the local date boundary", () => {
  const input = fixture()
  const nextPolicy = {
    ...input.policies[0],
    id: "next-policy",
    effectiveFrom: "2099-01-02",
    rules: [
      { classification: "REGULAR_HOLIDAY", firstHours: "2.2", overtime: "3" },
    ],
  }
  input.policies.push(nextPolicy)
  input.days[1].policyId = nextPolicy.id
  input.compensationVersions[0].effectiveTo = "2099-01-01"
  input.compensationVersions.push({
    ...input.compensationVersions[0],
    id: "next-compensation",
    effectiveFrom: "2099-01-02",
    effectiveTo: null,
    baseRate: "200",
  })
  input.baseCoverageEvidence[1].end = "2099-01-01T16:00:00.000Z"
  input.baseCoverageEvidence.push({
    ...input.baseCoverageEvidence[1],
    compensationId: "next-compensation",
    start: "2099-01-01T16:00:00.000Z",
    end: "2099-01-03T00:00:00.000Z",
  })
  const result = calculatePremiumEntitlement(input)
  assert.equal(result.status, "CALCULATED")
  assert.equal(result.segments.at(-1)?.policyId, "next-policy")
  assert.equal(result.segments.at(-1)?.compensationId, "next-compensation")
  assert.equal(result.segments.at(-1)?.overtimeEarnings, "600.00")
  input.days[1].policyId = "policy"
  assert.equal(
    calculatePremiumEntitlement(input).warnings[0].code,
    "PREMIUM_POLICY_UNAVAILABLE",
  )
})

test("rounds fractional time and reconciles segment components", () => {
  const input = fixture()
  input.sessions[0].end = "2099-01-01T13:17:00.000Z"
  input.compensationVersions[0].baseRate = "100.01"
  input.baseCoverageEvidence[0].covered = false
  input.overtime = []
  const result = calculatePremiumEntitlement(input)
  assert.equal(result.status, "CALCULATED")
  assert.equal(result.totals?.totalAdditional, "28.34")
  assert.equal(result.segments[0].additionalPremium, "28.34")
})

test("preserves millisecond attendance and the approved whole-minute overtime limit", () => {
  const input = fixture()
  input.sessions[0].start = "2099-01-01T13:00:00.250Z"
  input.sessions[0].end = "2099-01-01T15:00:30.750Z"
  input.sessions[0].normalMinutes = 60
  input.overtime[0].start = "2099-01-01T14:00:00.250Z"
  input.overtime[0].end = input.sessions[0].end
  input.overtime[0].overtimeMinutes = 60
  input.baseCoverageEvidence[0].end = input.overtime[0].start
  input.baseCoverageEvidence[1].start = input.overtime[0].start
  const result = calculatePremiumEntitlement(input)
  assert.equal(result.status, "CALCULATED")
  assert.equal(
    result.segments.reduce((sum, row) => sum + row.durationMilliseconds, 0),
    7_200_000,
  )
  assert.equal(result.totals?.unpricedApprovedRemainderMilliseconds, 30_500)
  assert.equal(result.unpricedRemainders?.[0].durationMilliseconds, 30_500)
  assert.equal(result.totals?.overtimeMinutes, 60)
  assert.equal(result.segments[0].sourceStart, input.sessions[0].start)
})

test("conserves millisecond durations across a midnight break", () => {
  const input = fixture()
  input.sessions[0].start = "2099-01-01T15:59:20.125Z"
  input.sessions[0].end = "2099-01-01T16:02:10.625Z"
  input.sessions[0].normalMinutes = 60
  input.sessions[0].breaks = [
    {
      id: "break",
      start: "2099-01-01T15:59:40.250Z",
      end: "2099-01-01T16:00:15.750Z",
      isPaid: false,
    },
  ]
  input.overtime = []
  const result = calculatePremiumEntitlement(input)
  assert.equal(result.status, "CALCULATED")
  assert.deepEqual(
    result.segments.map((row) => row.workDate),
    ["2099-01-01", "2099-01-02"],
  )
  assert.equal(
    result.segments.reduce((sum, row) => sum + row.durationMilliseconds, 0),
    135_000,
  )
})

test("uses a confirmed rest-day threshold for first hours and overtime", () => {
  const input = fixture()
  input.days[0].isWorkingDay = false
  input.sessions[0].normalMinutes = 60
  input.sessions[0].end = "2099-01-01T15:00:00.000Z"
  input.overtime[0].start = "2099-01-01T14:00:00.000Z"
  input.overtime[0].end = input.sessions[0].end
  input.overtime[0].overtimeMinutes = 60
  input.baseCoverageEvidence[0].end = input.overtime[0].start
  input.baseCoverageEvidence[1].start = input.overtime[0].start
  input.policies[0].rules.push({
    classification: "REST_DAY",
    firstHours: "1.5",
    overtime: "1.95",
  })
  const result = calculatePremiumEntitlement(input)
  assert.equal(result.status, "CALCULATED")
  assert.equal(result.totals?.firstHoursAdditional, "50.00")
  assert.equal(result.totals?.overtimeEarnings, "195.00")
  assert.equal(result.totals?.nightDifferential, "19.50")
})

test("requires review if an approved fractional remainder crosses a holiday boundary", () => {
  const input = fixture()
  input.sessions[0].start = "2099-01-01T13:59:59.750Z"
  input.sessions[0].end = "2099-01-01T16:00:30.750Z"
  input.sessions[0].normalMinutes = 60
  input.overtime[0].start = "2099-01-01T14:59:59.750Z"
  input.overtime[0].end = input.sessions[0].end
  input.overtime[0].overtimeMinutes = 60
  assert.equal(
    calculatePremiumEntitlement(input).warnings[0].code,
    "OVERTIME_REMAINDER_RATE_BOUNDARY",
  )
})

test("separate cutoffs claim disjoint portions of the same source session", () => {
  const first = fixture(),
    second = fixture()
  first.periodEnd = "2099-01-01T15:30:00.500Z"
  second.periodStart = first.periodEnd
  const a = calculatePremiumEntitlement(first),
    b = calculatePremiumEntitlement(second)
  assert.equal(a.status, "CALCULATED")
  assert.equal(b.status, "CALCULATED")
  assert.equal(a.segments.at(-1)?.end, b.segments[0].start)
  assert.equal(
    [...a.segments, ...b.segments].reduce(
      (sum, row) => sum + row.durationMilliseconds,
      0,
    ),
    4 * 3600000,
  )
  assert.equal(a.segments[0].sessionId, b.segments[0].sessionId)
})
