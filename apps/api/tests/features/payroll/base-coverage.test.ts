import assert from "node:assert/strict"
import { test } from "node:test"
import {
  deriveDailyBaseCoverage,
  deriveHourlyBaseCoverage,
} from "../../../src/features/payroll/payroll-base-coverage.js"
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
              breaks: [] as {
                id: string
                startedAt: string
                endedAt: string
                isPaid: boolean
              }[],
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
  const dailyVersion = { ...version, payType: "DAILY" as const }
  const dailySource = {
    ...source,
    compensationSnapshot: [dailyVersion],
    components: [
      {
        ...source.components[0],
        metadata: { ...source.components[0].metadata, payType: "DAILY" },
      },
    ],
  }
  const dailyPremium = { ...premium, compensationVersions: [dailyVersion] }
  assert.deepEqual(
    deriveDailyBaseCoverage(
      "employee",
      "calculation",
      dailySource,
      dailyPremium,
    ).map(({ covered }) => covered),
    [true, false],
  )
  assert.deepEqual(
    deriveDailyBaseCoverage("employee", "calculation", dailySource, {
      ...dailyPremium,
      overtime: [],
    }),
    [],
  )
  const splitSource = structuredClone(dailySource)
  const pause = {
    id: "break",
    startedAt: "2099-01-01T01:30:00.000Z",
    endedAt: "2099-01-01T02:00:00.000Z",
    isPaid: false,
  }
  splitSource.attendanceSnapshot.expectedWorkdays[0].requiredMinutes = 120
  splitSource.attendanceSnapshot.workdays[0].requiredMinutes = 120
  splitSource.attendanceSnapshot.workdays[0].sessions = [
    {
      id: "first",
      startedAt: start,
      endedAt: "2099-01-01T02:30:00.000Z",
      breaks: [pause],
      pendingCorrections: [],
    },
    {
      id: "second",
      startedAt: "2099-01-01T03:00:00.000Z",
      endedAt: "2099-01-01T05:00:00.000Z",
      breaks: [],
      pendingCorrections: [],
    },
  ]
  const splitPremium = {
    ...dailyPremium,
    sessions: [
      {
        id: "first",
        start,
        end: "2099-01-01T02:30:00.000Z",
        breaks: [
          {
            id: pause.id,
            start: pause.startedAt,
            end: pause.endedAt,
            isPaid: false,
          },
        ],
      },
      {
        id: "second",
        start: "2099-01-01T03:00:00.000Z",
        end: "2099-01-01T05:00:00.000Z",
        breaks: [],
      },
    ],
    overtime: [
      {
        ...dailyPremium.overtime[0],
        sessionId: "second",
        start: "2099-01-01T04:00:00.000Z",
        end: "2099-01-01T05:00:00.000Z",
      },
    ],
  }
  const split = deriveDailyBaseCoverage(
    "employee",
    "calculation",
    splitSource,
    splitPremium,
  )
  assert.deepEqual(
    split.map(({ start, end, covered }) => ({ start, end, covered })),
    [
      { start, end: "2099-01-01T01:30:00.000Z", covered: true },
      {
        start: "2099-01-01T02:00:00.000Z",
        end: "2099-01-01T02:30:00.000Z",
        covered: true,
      },
      {
        start: "2099-01-01T03:00:00.000Z",
        end: "2099-01-01T04:00:00.000Z",
        covered: true,
      },
      {
        start: "2099-01-01T04:00:00.000Z",
        end: "2099-01-01T05:00:00.000Z",
        covered: false,
      },
    ],
  )
  assert.deepEqual(
    deriveDailyBaseCoverage("employee", "calculation", splitSource, {
      ...splitPremium,
      overtime: [
        { ...splitPremium.overtime[0], start: "2099-01-01T03:59:00.000Z" },
      ],
    }),
    [],
  )
  assert.deepEqual(
    deriveDailyBaseCoverage("employee", "calculation", splitSource, {
      ...splitPremium,
      overtime: [
        splitPremium.overtime[0],
        { ...splitPremium.overtime[0], id: "duplicate" },
      ],
    }),
    [],
  )
  assert.deepEqual(
    deriveDailyBaseCoverage("employee", "calculation", splitSource, {
      ...splitPremium,
      overtime: [{ ...splitPremium.overtime[0], reviewedById: null }],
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
    if (basis === "MONTHLY")
      assert.deepEqual(
        deriveDailyBaseCoverage("employee", "calculation", source, premium),
        [],
      )
  }
  source.compensationSnapshot[0].payType = "DAILY"
  source.components[0].metadata.payType = "DAILY"
  source.components[0].amount = "100.00"
  assert.equal(
    deriveDailyBaseCoverage("employee", "calculation", source, premium).length,
    1,
  )
  source.components[0].amount = "99.00"
  assert.deepEqual(
    deriveDailyBaseCoverage("employee", "calculation", source, premium),
    [],
  )
  source.components[0].amount = "100.00"
  const secondSession = {
    ...session,
    id: "session-2",
    startedAt: "2099-01-01T03:00:00.000Z",
    endedAt: "2099-01-01T04:00:00.000Z",
  }
  source.attendanceSnapshot.workdays[0].sessions = [
    { ...session, endedAt: "2099-01-01T02:00:00.000Z" },
    secondSession,
  ]
  const splitPremium = {
    ...premium,
    sessions: [
      { ...premium.sessions[0], end: "2099-01-01T02:00:00.000Z" },
      {
        ...premium.sessions[0],
        id: secondSession.id,
        start: secondSession.startedAt,
        end: secondSession.endedAt,
      },
    ],
  }
  assert.equal(
    deriveDailyBaseCoverage("employee", "calculation", source, splitPremium)
      .length,
    2,
  )
})
