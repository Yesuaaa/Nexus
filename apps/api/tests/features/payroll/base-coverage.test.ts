import assert from "node:assert/strict"
import { test } from "node:test"
import { deriveHourlyBaseCoverage } from "../../../src/features/payroll/payroll-base-coverage.js"
import type { PremiumCalculationInput } from "../../../src/features/payroll/payroll-premium-calculator.js"

test("derives hourly overtime coverage only from an exact independently approved interval", () => {
  const start = "2099-01-01T01:00:00.000Z"
  const cutoff = "2099-01-01T02:00:00.000Z"
  const end = "2099-01-01T03:00:00.000Z"
  const version = {
    id: "comp",
    payType: "HOURLY" as const,
    baseRate: "100.00",
    currency: "PHP",
    effectiveFrom: "2099-01-01",
    effectiveTo: null,
    components: [],
  }
  const source = {
    status: "REVIEW_REQUIRED",
    warnings: [{ code: "OVERTIME_NOT_PRICED" }],
    blocks: [],
    attendanceSnapshot: {
      policyMissing: false,
      expectedWorkdays: [
        { workDate: "2099-01-01", isWorkingDay: true, requiredMinutes: 60 },
      ],
      workdays: [
        {
          workDate: "2099-01-01",
          isWorkingDay: true,
          requiredMinutes: 60,
          sessions: [
            {
              id: "session",
              startedAt: start,
              endedAt: end,
              breaks: [],
              pendingCorrections: [],
            },
          ],
        },
      ],
      overtimeAdjustments: [
        { id: "overtime", status: "APPROVED", overtimeMinutes: 60 },
      ],
    },
    compensationSnapshot: [version],
    components: [
      {
        id: "base",
        componentType: "BASE_EARNING",
        status: "CALCULATED",
        sourceId: "comp",
        amount: "100.00",
        metadata: {
          payType: "HOURLY",
          compensationVersionId: "comp",
          workedMilliseconds: 3600000,
          workdayCount: 1,
        },
      },
    ],
  }
  const premium = {
    compensationVersions: [version],
    sessions: [{ id: "session", start, end, breaks: [] }],
    overtime: [
      {
        id: "overtime",
        employeeId: "employee",
        sessionId: "session",
        status: "APPROVED",
        start: cutoff,
        end,
        overtimeMinutes: 60,
        reviewedById: "reviewer",
        reviewedAt: start,
      },
    ],
  }
  const result = deriveHourlyBaseCoverage(
    "employee",
    "calculation",
    source,
    premium,
  )
  assert.deepEqual(
    result.map(({ start, end, covered }) => ({ start, end, covered })),
    [
      { start, end: cutoff, covered: true },
      { start: cutoff, end, covered: false },
    ],
  )
  assert.deepEqual(
    deriveHourlyBaseCoverage("employee", "calculation", source, {
      ...premium,
      overtime: [{ ...premium.overtime[0], reviewedById: null }],
    }),
    [],
  )
  assert.deepEqual(
    deriveHourlyBaseCoverage("employee", "calculation", source, {
      ...premium,
      overtime: [{ ...premium.overtime[0], start }],
    }),
    [],
  )
  assert.deepEqual(
    deriveHourlyBaseCoverage(
      "employee",
      "calculation",
      {
        ...source,
        warnings: [...source.warnings, { code: "ATTENDANCE_INCOMPLETE" }],
      },
      premium,
    ),
    [],
  )
  assert.deepEqual(
    deriveHourlyBaseCoverage(
      "employee",
      "calculation",
      { ...source, components: [{ ...source.components[0], amount: "99.00" }] },
      premium,
    ),
    [],
  )
})

test("derives full hourly coverage only when source intervals reconcile to the base component", () => {
  const session = {
    id: "session",
    startedAt: "2099-01-01T01:00:00.000Z",
    endedAt: "2099-01-01T03:00:00.000Z",
    breaks: [],
    pendingCorrections: [],
  }
  const day = {
    id: "day",
    workDate: "2099-01-01",
    assignmentId: "assignment",
    policyId: "schedule",
    policyName: "Synthetic",
    timeZone: "Asia/Manila",
    isWorkingDay: true,
    requiredMinutes: 120,
    unpaidBreaksEnabled: true,
    overnightRequiresReview: false,
    sessions: [session],
  }
  const source = {
    status: "CALCULATED",
    attendanceSnapshot: {
      policyMissing: false,
      expectedWorkdays: [
        {
          workDate: day.workDate,
          assignmentId: "assignment",
          policyId: "schedule",
          policyName: "Synthetic",
          isWorkingDay: true,
          requiredMinutes: 120,
        },
      ],
      workdays: [day],
      overtimeAdjustments: [],
    },
    compensationSnapshot: [
      {
        id: "comp",
        payType: "HOURLY",
        baseRate: "100.00",
        currency: "PHP",
        effectiveFrom: "2099-01-01",
        effectiveTo: null,
        components: [],
      },
    ],
    components: [
      {
        id: "base-component",
        componentType: "BASE_EARNING",
        status: "CALCULATED",
        sourceId: "comp",
        amount: "200.00",
        metadata: {
          payType: "HOURLY",
          compensationVersionId: "comp",
          workedMilliseconds: 7200000,
          workdayCount: 1,
        },
      },
    ],
  }
  const premium = {
    sessions: [
      {
        id: "session",
        employeeId: "employee",
        shiftId: "day",
        scheduleAssignmentId: "assignment",
        start: session.startedAt,
        end: session.endedAt,
        breaks: [],
        normalMinutes: 60,
        normalThresholdReference: "policy",
      },
    ],
    compensationVersions: source.compensationSnapshot,
  } as Pick<PremiumCalculationInput, "sessions" | "compensationVersions">
  const coverage = deriveHourlyBaseCoverage(
    "employee",
    "calculation",
    source,
    premium,
  )
  assert.equal(coverage.length, 1)
  assert.equal(coverage[0].covered, true)
  assert.equal(coverage[0].sourceReference, "calculation:base-component")
  source.components[0].amount = "199.99"
  assert.deepEqual(
    deriveHourlyBaseCoverage("employee", "calculation", source, premium),
    [],
  )
  source.components[0].amount = "200.00"
  source.attendanceSnapshot.expectedWorkdays[0].requiredMinutes = 60
  assert.deepEqual(
    deriveHourlyBaseCoverage("employee", "calculation", source, premium),
    [],
  )
  source.attendanceSnapshot.expectedWorkdays[0].requiredMinutes = 120
  for (const basis of ["MONTHLY", "DAILY"]) {
    source.compensationSnapshot[0].payType = basis
    source.components[0].metadata.payType = basis
    assert.deepEqual(
      deriveHourlyBaseCoverage("employee", "calculation", source, premium),
      [],
    )
  }
})
