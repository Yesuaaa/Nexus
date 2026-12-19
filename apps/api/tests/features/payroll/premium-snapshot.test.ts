import assert from "node:assert/strict"
import { test } from "node:test"
import {
  preparePremiumSnapshot,
  appendPremiumSnapshot,
  assertNoUnpaidPremiumPreviews,
  assertPremiumSnapshotsFresh,
  buildRunPremiumPreviews,
} from "../../../src/features/payroll/payroll-premium-snapshot.js"
import { Prisma } from "../../../src/generated/prisma/client.js"
import {
  actor,
  call,
  itemAction,
  simulationKey,
  startDisbursements,
} from "../../support/pg035-disbursements.js"
import { payrollRows, payrollRequest } from "../../support/pg033-payroll.js"
import {
  calculatePremiumEntitlement,
  type PremiumCalculationInput,
} from "../../../src/features/payroll/payroll-premium-calculator.js"

test("premium approval guard rejects missing, unresolved, unpaid and unpriced premiums", async () => {
  const emptyAttendance = { workdays: [], overtimeAdjustments: [] }
  const workAttendance = {
    workdays: [{ sessions: [{}] }],
    overtimeAdjustments: [],
  }
  const check = (
    evidence: unknown,
    attendanceSnapshot: unknown = emptyAttendance,
    baseOnly = false,
    components: { status: string; amount: Prisma.Decimal | null }[] = [],
  ) =>
    assertNoUnpaidPremiumPreviews(
      {
        payrollRunItem: {
          findMany: async () => [
            {
              attendanceSnapshot,
              premiumEvidence: evidence === undefined ? null : { evidence },
              components: components.map((component) => ({
                ...component,
                componentType: "PREMIUM_EARNING",
              })),
            },
          ],
        },
      } as unknown as Prisma.TransactionClient,
      "synthetic-calculation",
      { baseOnly },
    )
  await check({
    status: "CALCULATED",
    totals: {
      totalAdditional: "0.00",
      unpricedApprovedRemainderMilliseconds: 0,
    },
  })
  await check({
    status: "NOT_APPLICABLE",
    premiumInput: {
      days: [
        {
          eligibility: "INELIGIBLE",
          legallyConfirmed: true,
          eligibilityLegalReference: "synthetic rule",
        },
      ],
    },
  })
  await check({ status: "REVIEW_REQUIRED" })
  const ordinaryAttendance = {
    status: "REVIEW_REQUIRED",
    ordinaryAttendanceWithoutPremiumPolicy: true,
  }
  await check(ordinaryAttendance, workAttendance)
  await assert.rejects(
    check(ordinaryAttendance, {
      ...workAttendance,
      overtimeAdjustments: [{ status: "APPROVED" }],
    }),
    /requires review/,
  )
  await assert.rejects(
    check(ordinaryAttendance, workAttendance, false, [
      { status: "CALCULATED", amount: new Prisma.Decimal("0.01") },
    ]),
    /do not reconcile/,
  )
  for (const status of ["PENDING", "VERIFIED", "REJECTED"]) {
    await check(
      { status: "REVIEW_REQUIRED" },
      { ...emptyAttendance, overtimeAdjustments: [{ status }] },
    )
  }
  for (const status of ["APPROVED", "UNKNOWN"]) {
    await assert.rejects(
      check(
        { status: "REVIEW_REQUIRED" },
        { ...emptyAttendance, overtimeAdjustments: [{ status }] },
      ),
      /requires review/,
    )
  }
  await check(undefined, {}, true)
  await assert.rejects(
    check(undefined, {}, true, [
      { status: "CALCULATED", amount: new Prisma.Decimal("0.01") },
    ]),
    /do not reconcile/,
  )
  await assert.rejects(
    check(undefined, {}, true, [{ status: "UNRESOLVED", amount: null }]),
    /premium earning components require review/i,
  )
  await assert.rejects(check(undefined), /evidence is incomplete/)
  await assert.rejects(
    check({ status: "REVIEW_REQUIRED" }, workAttendance),
    /requires review/,
  )
  await assert.rejects(
    check({ status: "REVIEW_REQUIRED" }, {}),
    /requires review/,
  )
  await assert.rejects(
    check({ status: "NOT_APPLICABLE" }),
    /evidence is incomplete/,
  )
  await assert.rejects(
    check({
      status: "CALCULATED",
      totals: {
        totalAdditional: "0.00",
        unpricedApprovedRemainderMilliseconds: 1,
      },
    }),
    /unpriced/,
  )
  await assert.rejects(
    check({ status: "CALCULATED", totals: { totalAdditional: "0.01" } }),
    /not included in payroll totals/,
  )
  await assert.rejects(
    check({ status: "CALCULATED", totals: null }),
    /evidence is incomplete/,
  )
  await assert.rejects(check(null), /evidence is incomplete/)
  await assert.rejects(check({ status: "UNKNOWN" }), /evidence is incomplete/)
})

test(
  "submission and approval reject missing or unresolved synthetic premium evidence",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startDisbursements(t)
    const preparer = await actor(prisma, "premium-guard-preparer")
    const reviewer = await actor(prisma, "premium-guard-reviewer")
    const seed = await payrollRows(prisma, preparer.user.id)
    const run = await seed(1, { status: "CALCULATED" })
    const submit = () =>
      payrollRequest(base, preparer.headers, `/runs/${run.id}/submit`, {
        calculationId: run.revision.id,
      })
    const missing = await submit()
    assert.equal(missing.status, 409)
    assert.match(
      JSON.stringify(missing.json),
      /premium evidence is incomplete/i,
    )
    await prisma.payrollRunItem.update({
      where: { id: run.revision.item },
      data: {
        attendanceSnapshot: {
          workdays: [{ sessions: [{}] }],
          overtimeAdjustments: [],
        },
      },
    })
    await prisma.payrollPremiumEvidence.create({
      data: {
        itemId: run.revision.item,
        evidence: { status: "REVIEW_REQUIRED" },
      },
    })
    const unresolved = await submit()
    assert.equal(unresolved.status, 409)
    assert.match(
      JSON.stringify(unresolved.json),
      /premium evidence requires review/i,
    )
    await prisma.payrollApprovalEvent.create({
      data: {
        calculationId: run.revision.id,
        action: "PAYROLL_SUBMITTED",
        actorId: preparer.user.id,
      },
    })
    await prisma.payrollRun.update({
      where: { id: run.id },
      data: { status: "PENDING_APPROVAL" },
    })
    const approval = await payrollRequest(
      base,
      reviewer.headers,
      `/runs/${run.id}/approve`,
      { calculationId: run.revision.id },
    )
    assert.equal(approval.status, 409)
    assert.match(
      JSON.stringify(approval.json),
      /premium evidence requires review/i,
    )
    assert.equal(await prisma.payrollPremiumClaim.count(), 0)
    const draft = await seed(2, { status: "CALCULATED" })
    await prisma.payrollRunItemComponent.create({
      data: {
        itemId: draft.revision.item,
        componentType: "PREMIUM_EARNING",
        status: "CALCULATED",
        name: "Synthetic premium",
        amount: "10.00",
        metadata: {},
      },
    })
    const draftSubmission = await payrollRequest(
      base,
      preparer.headers,
      `/runs/${draft.id}/submit`,
      { calculationId: draft.revision.id },
    )
    assert.equal(draftSubmission.status, 409)
    assert.match(
      JSON.stringify(draftSubmission.json),
      /premium components do not reconcile/i,
    )
    await prisma.payrollApprovalEvent.create({
      data: {
        calculationId: draft.revision.id,
        action: "PAYROLL_SUBMITTED",
        actorId: preparer.user.id,
      },
    })
    await prisma.payrollRun.update({
      where: { id: draft.id },
      data: { status: "PENDING_APPROVAL" },
    })
    const draftApproval = await payrollRequest(
      base,
      reviewer.headers,
      `/runs/${draft.id}/approve`,
      { calculationId: draft.revision.id },
    )
    assert.equal(draftApproval.status, 409)
    assert.match(
      JSON.stringify(draftApproval.json),
      /premium components do not reconcile/i,
    )
    assert.equal(await prisma.payrollPremiumClaim.count(), 0)
  },
)

test("snapshot preserves detached evidence and does not invent base-pay allocations", () => {
  const source: PremiumCalculationInput = {
    employeeId: "synthetic",
    timeZone: "Asia/Manila",
    periodStart: "2099-01-01T16:00:00.000Z",
    periodEnd: "2099-01-02T16:00:00.000Z",
    compensationVersions: [],
    policies: [],
    days: [],
    sessions: [],
    overtime: [],
    baseCoverageEvidence: [],
  }
  const input = {
    runId: "run",
    calculationId: "calc",
    revision: 1,
    itemId: "item",
    employeeId: "synthetic",
    periodStart: "2099-01-02",
    periodEnd: "2099-01-02",
    baseCalculation: { component: { value: "100.00" } },
    premiumInput: source,
  }
  const snapshot = preparePremiumSnapshot(input)
  assert.equal(snapshot.status, "REVIEW_REQUIRED")
  assert.equal(
    snapshot.baseCoverage.code,
    "BASE_INTERVAL_ALLOCATION_UNAVAILABLE",
  )
  input.baseCalculation.component.value = "999.00"
  assert.equal(
    (snapshot.baseCalculation as typeof input.baseCalculation).component.value,
    "100.00",
  )
  assert.throws(() =>
    preparePremiumSnapshot({ ...input, periodEnd: "2099-01-03" }),
  )
  assert.throws(() =>
    preparePremiumSnapshot({
      ...input,
      premiumInput: { ...source, periodStart: "2099-01-02T00:00:00.000Z" },
    }),
  )
})

test(
  "persisted preview is immutable and never reserves premium claims",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, db } = await startDisbursements(t)
    const admin = await actor(prisma, "premium-snapshot")
    const seed = await payrollRows(prisma, admin.user.id)
    const run = await seed(1, { status: "CALCULATED" })
    const item = await prisma.payrollRunItem.findUniqueOrThrow({
      where: { id: run.revision.item },
    })
    const premiumInput: PremiumCalculationInput = {
      employeeId: item.employeeId,
      timeZone: "Asia/Manila",
      periodStart: "2025-12-31T16:00:00.000Z",
      periodEnd: "2026-01-01T16:00:00.000Z",
      compensationVersions: [],
      policies: [],
      days: [],
      sessions: [],
      overtime: [],
      baseCoverageEvidence: [],
    }
    const snapshot = await prisma.$transaction((tx) =>
      appendPremiumSnapshot(tx, {
        runId: run.id,
        calculationId: run.revision.id,
        revision: 1,
        itemId: item.id,
        employeeId: item.employeeId,
        periodStart: "2026-01-01",
        periodEnd: "2026-01-01",
        baseCalculation: {},
        premiumInput,
      }),
    )
    assert.equal(await prisma.payrollPremiumClaim.count(), 0)
    assert.equal(
      (snapshot.evidence as { status: string }).status,
      "REVIEW_REQUIRED",
    )
    await assert.rejects(
      db.query(
        `UPDATE "PayrollPremiumEvidence" SET evidence = '{}' WHERE id = $1`,
        [snapshot.id],
      ),
    )
  },
)

test(
  "payroll calculates a sourced hourly holiday preview without changing gross pay",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startDisbursements(t)
    const admin = await actor(prisma, "premium-sourced-preview")
    const treatmentReviewer = await actor(
      prisma,
      "premium-sourced-treatment-reviewer",
    )
    const seed = await payrollRows(prisma, admin.user.id)
    const run = await seed(1, { status: "CALCULATED" })
    const employee = await prisma.employee.findUniqueOrThrow({
      where: { employeeId: "PG033-EMP-001" },
    })
    const workDate = new Date("2026-01-01")
    await prisma.employeeCompensation.create({
      data: {
        employeeId: employee.id,
        payType: "HOURLY",
        baseRate: "100.00",
        currency: "PHP",
        effectiveFrom: workDate,
        createdById: admin.user.id,
        changeReason: "Synthetic hourly pay",
      },
    })
    const schedule = await prisma.attendancePolicy.create({
      data: {
        name: "Synthetic",
        timeZone: "Asia/Manila",
        days: {
          create: Array.from({ length: 7 }, (_, weekday) => ({
            weekday,
            isWorkingDay: true,
            requiredMinutes: 60,
          })),
        },
      },
    })
    const assignment = await prisma.attendancePolicyAssignment.create({
      data: {
        employeeId: employee.id,
        policyId: schedule.id,
        effectiveFrom: workDate,
      },
    })
    const day = await prisma.attendanceWorkday.create({
      data: {
        employeeId: employee.id,
        assignmentId: assignment.id,
        workDate,
        timeZone: "Asia/Manila",
        isWorkingDay: true,
        requiredMinutes: 60,
        policyName: "Synthetic",
        unpaidBreaksEnabled: true,
        overnightRequiresReview: false,
      },
    })
    const session = await prisma.attendanceWorkSession.create({
      data: {
        employeeId: employee.id,
        workdayId: day.id,
        startedAt: new Date("2026-01-01T01:00:00Z"),
        endedAt: new Date("2026-01-01T02:00:00Z"),
      },
    })
    const policy = await prisma.payrollPremiumPolicy.create({
      data: {
        name: "Synthetic",
        effectiveFrom: workDate,
        reason: "Synthetic",
        enabled: true,
        eligibilityGroups: ["HOURLY"],
        eligibilityNotes: "Synthetic",
        coverageConfirmed: true,
        policyReference: "Synthetic",
        financialTreatmentRules: [
          {
            identity: "REGULAR_HOLIDAY_PREMIUM",
            workClassification: "REGULAR_HOLIDAY",
            payBasis: "HOURLY",
            treatments: {
              gross: "INCLUDED",
              sss: "INCLUDED",
              philhealth: "EXCLUDED",
              pagibig: "UNRESOLVED",
              withholding: "INCLUDED",
              regularOrSupplementary: "SUPPLEMENTARY",
              minimumWageEarner: "UNRESOLVED",
              thirteenthMonth: "EXCLUDED",
            },
            references: {
              gross: "Synthetic gross evidence",
              sss: "Synthetic SSS evidence",
              philhealth: "Synthetic PhilHealth evidence",
              withholding: "Synthetic tax evidence",
              regularOrSupplementary: "Synthetic supplementary evidence",
              thirteenthMonth: "Synthetic 13th month evidence",
            },
          },
        ],
        hourlyOvertimeThresholdMinutes: 60,
        createdBy: admin.user.id,
        rules: {
          create: [
            {
              classification: "REGULAR_HOLIDAY",
              firstHours: "2",
              overtime: "2.6",
            },
          ],
        },
      },
    })
    await prisma.payrollPremiumPolicy.update({
      where: { id: policy.id },
      data: {
        status: "REVIEWED",
        reviewedBy: treatmentReviewer.user.id,
        reviewedAt: new Date("2026-01-01T00:00:00Z"),
      },
    })
    await prisma.payrollPremiumPolicy.update({
      where: { id: policy.id },
      data: { status: "ACTIVE" },
    })
    const profile = await prisma.payrollPremiumEligibilityProfile.create({
      data: {
        name: "Synthetic eligible",
        eligibility: "ELIGIBLE",
        legallyConfirmed: true,
        legalReference: "Synthetic",
        policyId: policy.id,
        createdBy: admin.user.id,
      },
    })
    await prisma.payrollPremiumEligibilityAssignment.create({
      data: {
        employeeId: employee.id,
        profileId: profile.id,
        locationCode: "PH",
        effectiveFrom: workDate,
        reason: "Synthetic",
        createdBy: admin.user.id,
      },
    })
    await prisma.payrollHolidayCoverage.create({
      data: {
        year: 2026,
        locationCode: "PH",
        source: "Synthetic",
        createdBy: admin.user.id,
      },
    })
    await prisma.payrollHolidayRevision.create({
      data: {
        holidayId: "holiday",
        revision: 1,
        name: "Synthetic holiday",
        holidayDate: workDate,
        classification: "REGULAR",
        description: "",
        scope: "NATIONAL",
        locationCode: "PH",
        source: "Synthetic",
        active: true,
        reason: "Synthetic",
        createdBy: admin.user.id,
      },
    })
    const other = await prisma.employee.create({
      data: {
        employeeId: "SYNTH-INELIGIBLE",
        fullName: "Synthetic Ineligible",
        startDate: workDate,
      },
    })
    await prisma.employeeCompensation.create({
      data: {
        employeeId: other.id,
        payType: "HOURLY",
        baseRate: "100",
        currency: "PHP",
        effectiveFrom: workDate,
        createdById: admin.user.id,
        changeReason: "Synthetic",
      },
    })
    const otherAssignment = await prisma.attendancePolicyAssignment.create({
      data: {
        employeeId: other.id,
        policyId: schedule.id,
        effectiveFrom: workDate,
      },
    })
    const otherDay = await prisma.attendanceWorkday.create({
      data: {
        employeeId: other.id,
        assignmentId: otherAssignment.id,
        workDate,
        timeZone: "Asia/Manila",
        isWorkingDay: true,
        requiredMinutes: 60,
        policyName: "Synthetic",
        unpaidBreaksEnabled: true,
        overnightRequiresReview: false,
      },
    })
    await prisma.attendanceWorkSession.create({
      data: {
        employeeId: other.id,
        workdayId: otherDay.id,
        startedAt: new Date("2026-01-01T01:00:00Z"),
        endedAt: new Date("2026-01-01T02:00:00Z"),
      },
    })
    const ineligible = await prisma.payrollPremiumEligibilityProfile.create({
      data: {
        name: "Synthetic ineligible",
        eligibility: "INELIGIBLE",
        legallyConfirmed: true,
        legalReference: "Synthetic determination",
        policyId: policy.id,
        createdBy: admin.user.id,
      },
    })
    await prisma.payrollPremiumEligibilityAssignment.create({
      data: {
        employeeId: other.id,
        profileId: ineligible.id,
        locationCode: "PH",
        effectiveFrom: workDate,
        reason: "Synthetic",
        createdBy: admin.user.id,
      },
    })
    const response = await payrollRequest(
      base,
      admin.headers,
      `/runs/${run.id}/calculate`,
      {},
    )
    assert.equal(response.status, 200, JSON.stringify(response.json))
    const calculation = await prisma.payrollRunCalculation.findFirstOrThrow({
      where: { runId: run.id },
      orderBy: { revision: "desc" },
      include: { items: { include: { premiumEvidence: true } } },
    })
    assert.equal(calculation.grossTotal.toFixed(2), "200.00")
    const eligibleItem = calculation.items.find(
      (item) => item.employeeId === employee.id,
    )!
    const ineligibleItem = calculation.items.find(
      (item) => item.employeeId === other.id,
    )!
    assert.equal(
      (ineligibleItem.premiumEvidence!.evidence as { status: string }).status,
      "NOT_APPLICABLE",
    )
    const evidence = eligibleItem.premiumEvidence!.evidence as {
      status: string
      totals: { totalAdditional: string }
      claimReview: { status: string; candidates: unknown[] }
      financialBasisFingerprint: string | null
      classifiedEarnings: {
        identity: string
        status: string
        policyId: string
        unresolvedReasons: string[]
        financialTreatmentEvidence?: { reviewedBy: string }
      }[]
    }
    assert.equal(evidence.status, "CALCULATED")
    assert.equal(evidence.totals.totalAdditional, "100.00")
    assert.equal(evidence.claimReview.status, "AVAILABLE_PREVIEW")
    assert.equal(evidence.claimReview.candidates.length, 1)
    assert.ok(
      evidence.classifiedEarnings.some(
        (row) =>
          row.identity === "REGULAR_HOLIDAY_PREMIUM" &&
          row.status === "REVIEW_REQUIRED" &&
          row.policyId === policy.id &&
          row.financialTreatmentEvidence?.reviewedBy ===
            treatmentReviewer.user.id &&
          row.unresolvedReasons.includes(
            "FINANCIAL_TREATMENT_UNRESOLVED:pagibig",
          ),
      ),
    )
    assert.equal(await prisma.payrollPremiumClaim.count(), 0)
    const freshness = {
      runId: run.id,
      calculationId: calculation.id,
      revision: calculation.revision,
      startDate: "2026-01-01",
      endDate: "2026-01-01",
    }
    await prisma.$transaction((tx) =>
      assertPremiumSnapshotsFresh(tx, freshness),
    )
    await prisma.attendanceWorkSession.update({
      where: { id: session.id },
      data: { endedAt: new Date("2026-01-01T02:30:00Z") },
    })
    await assert.rejects(
      prisma.$transaction((tx) => assertPremiumSnapshotsFresh(tx, freshness)),
      /Premium evidence changed since calculation/,
    )
    await prisma.attendanceWorkSession.update({
      where: { id: session.id },
      data: { endedAt: new Date("2026-01-01T02:00:00Z") },
    })
    const countBefore = await prisma.payrollPremiumEvidence.count()
    const evaluations: string[] = []
    const calculatedPreviews = await prisma.$transaction(async (tx) => {
      const items = await tx.payrollRunItem.findMany({
        where: { calculationId: calculation.id },
        include: { components: true },
      })
      const draftItems = items.map((item) => ({
        ...item,
        id: `draft-${item.employeeId}`,
        components: item.components.map((component) => ({
          ...component,
          id: `draft-${component.id}`,
        })),
      }))
      return buildRunPremiumPreviews(
        tx,
        "synthetic-unpersisted-calculation",
        run.id,
        calculation.revision,
        "2026-01-01",
        "2026-01-01",
        draftItems,
        (input) => {
          evaluations.push(input.employeeId)
          return calculatePremiumEntitlement(input)
        },
      )
    })
    const precomputed = calculatedPreviews.find(
      (entry) => entry.itemId === `draft-${eligibleItem.employeeId}`,
    )!.evidence as {
      status: string
      totals: { totalAdditional: string }
      financialBasisFingerprint: string | null
    }
    assert.equal(precomputed.status, "CALCULATED")
    assert.equal(precomputed.totals.totalAdditional, "100.00")
    assert.match(evidence.financialBasisFingerprint ?? "", /^[a-f0-9]{64}$/)
    assert.equal(
      precomputed.financialBasisFingerprint,
      evidence.financialBasisFingerprint,
    )
    assert.equal(evaluations.filter((id) => id === employee.id).length, 1)
    assert.equal(await prisma.payrollPremiumEvidence.count(), countBefore)
    assert.equal(await prisma.payrollPremiumClaim.count(), 0)
    const submission = await payrollRequest(
      base,
      admin.headers,
      `/runs/${run.id}/submit`,
      { calculationId: calculation.id },
    )
    assert.equal(submission.status, 409)
    assert.match(
      JSON.stringify(submission.json),
      /premium is not included in payroll totals/i,
    )
    const reviewer = await actor(prisma, "premium-overtime-reviewer")
    const overtimeHead = await actor(prisma, "premium-overtime-head", "STAFF")
    // Simulate an already-pending revision to exercise the separate approval gate.
    await prisma.payrollApprovalEvent.create({
      data: {
        calculationId: calculation.id,
        action: "PAYROLL_SUBMITTED",
        actorId: admin.user.id,
      },
    })
    await prisma.payrollRun.update({
      where: { id: run.id },
      data: { status: "PENDING_APPROVAL" },
    })
    const approval = await payrollRequest(
      base,
      reviewer.headers,
      `/runs/${run.id}/approve`,
      { calculationId: calculation.id },
    )
    assert.equal(approval.status, 409)
    assert.match(
      JSON.stringify(approval.json),
      /premium is not included in payroll totals/i,
    )
    await prisma.payrollRun.update({
      where: { id: run.id },
      data: { status: "CALCULATED" },
    })
    await prisma.attendanceWorkSession.update({
      where: { id: session.id },
      data: { endedAt: new Date("2026-01-01T03:00:00Z") },
    })
    await prisma.attendanceAdjustment.create({
      data: {
        requestKey: "synthetic-preview-overtime",
        employeeId: employee.id,
        sessionId: session.id,
        type: "OVERTIME",
        overtimeMinutes: 60,
        proposedStartedAt: new Date("2026-01-01T02:00:00Z"),
        proposedEndedAt: new Date("2026-01-01T03:00:00Z"),
        reason: "Synthetic approved overtime",
        status: "APPROVED",
        requestedById: admin.user.id,
        verifiedById: overtimeHead.user.id,
        verifiedAt: new Date("2025-01-01T00:00:00Z"),
        reviewedById: reviewer.user.id,
        reviewedAt: new Date(),
      },
    })
    await assert.rejects(
      prisma.$transaction((tx) => assertPremiumSnapshotsFresh(tx, freshness)),
      /Premium evidence changed since calculation/,
    )
    const recalculated = await payrollRequest(
      base,
      admin.headers,
      `/runs/${run.id}/calculate`,
      {},
    )
    assert.equal(recalculated.status, 200, JSON.stringify(recalculated.json))
    const latest = await prisma.payrollRunCalculation.findFirstOrThrow({
      where: { runId: run.id },
      orderBy: { revision: "desc" },
      include: { items: { include: { premiumEvidence: true } } },
    })
    const overtimeItem = latest.items.find(
      (item) => item.employeeId === employee.id,
    )!
    const preview = overtimeItem.premiumEvidence!.evidence as {
      status: string
      totals: { firstHoursAdditional: string; overtimeEarnings: string }
      claimReview: { candidates: unknown[] }
      financialBasisFingerprint: string | null
    }
    assert.equal(overtimeItem.status, "REVIEW_REQUIRED")
    assert.equal(preview.status, "CALCULATED")
    assert.equal(preview.totals.firstHoursAdditional, "100.00")
    assert.equal(preview.totals.overtimeEarnings, "260.00")
    assert.equal(preview.claimReview.candidates.length, 2)
    assert.match(preview.financialBasisFingerprint ?? "", /^[a-f0-9]{64}$/)
    assert.notEqual(
      preview.financialBasisFingerprint,
      evidence.financialBasisFingerprint,
    )
    assert.equal(await prisma.payrollPremiumClaim.count(), 0)
  },
)

test(
  "payroll recalculation stores separate review previews without reserving claims",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base, db } = await startDisbursements(t)
    const admin = await actor(prisma, "premium-preview-run")
    const seed = await payrollRows(prisma, admin.user.id)
    const run = await seed(1, { status: "CALCULATED" })
    const savedRun = await prisma.payrollRun.findUniqueOrThrow({
      where: { id: run.id },
    })
    const employee = await prisma.employee.findUniqueOrThrow({
      where: { employeeId: "PG033-EMP-001" },
    })
    await prisma.payrollPeriod.update({
      where: { id: savedRun.periodId },
      data: { endDate: new Date("2026-01-31") },
    })
    await prisma.employeeCompensation.create({
      data: {
        employeeId: employee.id,
        payType: "MONTHLY",
        baseRate: "30000.00",
        currency: "PHP",
        effectiveFrom: new Date("2026-01-01"),
        createdById: admin.user.id,
        changeReason: "Synthetic base",
      },
    })
    await prisma.payrollPremiumPolicy.create({
      data: {
        name: "First synthetic policy",
        effectiveFrom: new Date("2026-01-01"),
        reason: "Synthetic",
        eligibilityGroups: [],
        eligibilityNotes: "",
        policyReference: "",
        createdBy: admin.user.id,
      },
    })
    const holiday = {
      holidayId: "synthetic-holiday",
      name: "Synthetic holiday",
      holidayDate: new Date("2026-01-01"),
      classification: "REGULAR",
      description: "",
      scope: "NATIONAL",
      locationCode: "PH",
      source: "Synthetic",
      active: true,
      reason: "Synthetic",
      createdBy: admin.user.id,
    }
    await prisma.payrollHolidayRevision.create({
      data: { ...holiday, revision: 1 },
    })
    const profile = await prisma.payrollPremiumEligibilityProfile.create({
      data: {
        name: "Synthetic unconfirmed",
        eligibility: "UNCONFIRMED",
        legallyConfirmed: false,
        legalReference: "",
        createdBy: admin.user.id,
      },
    })
    await prisma.payrollPremiumEligibilityAssignment.create({
      data: {
        employeeId: employee.id,
        profileId: profile.id,
        locationCode: "PH",
        effectiveFrom: new Date("2026-01-01"),
        reason: "Synthetic",
        createdBy: admin.user.id,
      },
    })
    const first = await payrollRequest(
      base,
      admin.headers,
      `/runs/${run.id}/calculate`,
      {},
    )
    assert.equal(first.status, 200, JSON.stringify(first.json))
    const firstCalculation =
      await prisma.payrollRunCalculation.findFirstOrThrow({
        where: { runId: run.id },
        orderBy: { revision: "desc" },
        include: { items: { include: { premiumEvidence: true } } },
      })
    assert.ok(firstCalculation.items.length > 0)
    assert.equal(firstCalculation.grossTotal.toFixed(2), "30000.00")
    assert.ok(
      firstCalculation.items.every(
        (item) =>
          (item.premiumEvidence?.evidence as { status: string }).status ===
          "REVIEW_REQUIRED",
      ),
    )
    const employeePreview = firstCalculation.items.find(
      (item) => item.employeeId === employee.id,
    )
    assert.ok(employeePreview)
    assert.ok(
      (
        employeePreview.premiumEvidence!.evidence as {
          warnings: { code: string }[]
        }
      ).warnings.some(({ code }) => code === "ATTENDANCE_EVIDENCE_UNAVAILABLE"),
    )
    assert.equal(await prisma.payrollPremiumClaim.count(), 0)
    const firstFreshness = {
      runId: run.id,
      calculationId: firstCalculation.id,
      revision: firstCalculation.revision,
      startDate: "2026-01-01",
      endDate: "2026-01-31",
    }
    await prisma.$transaction((tx) =>
      assertPremiumSnapshotsFresh(tx, firstFreshness),
    )
    await prisma.payrollPremiumPolicy.create({
      data: {
        name: "Later synthetic policy",
        effectiveFrom: new Date("2026-01-02"),
        reason: "Synthetic",
        eligibilityGroups: [],
        eligibilityNotes: "",
        policyReference: "",
        createdBy: admin.user.id,
      },
    })
    await assert.rejects(
      prisma.$transaction((tx) =>
        assertPremiumSnapshotsFresh(tx, firstFreshness),
      ),
      /Premium evidence changed since calculation/,
    )
    await prisma.payrollHolidayRevision.create({
      data: { ...holiday, name: "Revised synthetic holiday", revision: 2 },
    })
    await prisma.payrollPremiumEligibilityAssignment.create({
      data: {
        employeeId: employee.id,
        profileId: profile.id,
        locationCode: "PH",
        effectiveFrom: new Date("2026-01-02"),
        reason: "Synthetic revision",
        createdBy: admin.user.id,
      },
    })
    const second = await payrollRequest(
      base,
      admin.headers,
      `/runs/${run.id}/calculate`,
      {},
    )
    assert.equal(second.status, 200, JSON.stringify(second.json))
    const secondCalculation =
      await prisma.payrollRunCalculation.findFirstOrThrow({
        where: { runId: run.id },
        orderBy: { revision: "desc" },
        include: { items: { include: { premiumEvidence: true } } },
      })
    assert.equal(secondCalculation.revision, firstCalculation.revision + 1)
    assert.equal(
      secondCalculation.grossTotal.toString(),
      firstCalculation.grossTotal.toString(),
    )
    assert.equal(
      secondCalculation.netTotal.toString(),
      firstCalculation.netTotal.toString(),
    )
    assert.ok(secondCalculation.items.every((item) => item.premiumEvidence))
    const names = (item: (typeof firstCalculation.items)[number]) =>
      (
        item.premiumEvidence!.evidence as {
          premiumSourceEvidence: { policies: { name: string }[] }
        }
      ).premiumSourceEvidence.policies.map((policy) => policy.name)
    assert.deepEqual(names(firstCalculation.items[0]), [
      "First synthetic policy",
    ])
    assert.deepEqual(names(secondCalculation.items[0]), [
      "First synthetic policy",
      "Later synthetic policy",
    ])
    const sources = (item: (typeof firstCalculation.items)[number]) =>
      (
        item.premiumEvidence!.evidence as {
          premiumSourceEvidence: {
            holidays: { revision: number }[]
            eligibility: { id: string }[]
          }
        }
      ).premiumSourceEvidence
    assert.deepEqual(
      sources(firstCalculation.items[0]).holidays.map((row) => row.revision),
      [1],
    )
    assert.deepEqual(
      sources(secondCalculation.items[0]).holidays.map((row) => row.revision),
      [1, 2],
    )
    assert.equal(sources(firstCalculation.items[0]).eligibility.length, 1)
    assert.equal(sources(secondCalculation.items[0]).eligibility.length, 2)
    const itemPath = `/runs/${run.id}/items/${secondCalculation.items[0].id}`
    const detail = await payrollRequest(base, admin.headers, itemPath)
    assert.equal(detail.status, 200)
    assert.equal(
      (detail.json as { premiumEvidence: { evidence: { status: string } } })
        .premiumEvidence.evidence.status,
      "REVIEW_REQUIRED",
    )
    const staff = await actor(prisma, "premium-preview-staff", "STAFF")
    assert.equal(
      (await payrollRequest(base, staff.headers, itemPath)).status,
      403,
    )
    assert.equal(await prisma.payrollPremiumClaim.count(), 0)
    const revisionsBefore = await prisma.payrollRunCalculation.count({
      where: { runId: run.id },
    })
    const evidenceBefore = await prisma.payrollPremiumEvidence.count()
    await db.exec(`CREATE FUNCTION synthetic_fail_premium_persistence() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Synthetic premium persistence failure'; END $$;
      CREATE TRIGGER synthetic_fail_premium_persistence BEFORE INSERT ON "PayrollPremiumEvidence" FOR EACH ROW EXECUTE FUNCTION synthetic_fail_premium_persistence();`)
    const failure = await payrollRequest(
      base,
      admin.headers,
      `/runs/${run.id}/calculate`,
      {},
    )
    assert.equal(failure.status, 500)
    assert.equal(
      await prisma.payrollRunCalculation.count({ where: { runId: run.id } }),
      revisionsBefore,
    )
    assert.equal(await prisma.payrollPremiumEvidence.count(), evidenceBefore)
    assert.equal(
      (await prisma.payrollRun.findUniqueOrThrow({ where: { id: run.id } }))
        .calculationCount,
      secondCalculation.revision,
    )
    const secondFreshness = {
      ...firstFreshness,
      calculationId: secondCalculation.id,
      revision: secondCalculation.revision,
    }
    await prisma.$transaction((tx) =>
      assertPremiumSnapshotsFresh(tx, secondFreshness),
    )
    const policy = await prisma.attendancePolicy.create({
      data: {
        name: "Synthetic freshness",
        timeZone: "Asia/Manila",
        days: {
          create: Array.from({ length: 7 }, (_, weekday) => ({
            weekday,
            isWorkingDay: true,
            requiredMinutes: 480,
          })),
        },
      },
    })
    const assignment = await prisma.attendancePolicyAssignment.create({
      data: {
        employeeId: employee.id,
        policyId: policy.id,
        effectiveFrom: new Date("2026-01-01"),
      },
    })
    const day = await prisma.attendanceWorkday.create({
      data: {
        employeeId: employee.id,
        assignmentId: assignment.id,
        workDate: new Date("2026-01-01"),
        timeZone: "Asia/Manila",
        isWorkingDay: true,
        requiredMinutes: 480,
        policyName: "Synthetic freshness",
        unpaidBreaksEnabled: true,
        overnightRequiresReview: false,
      },
    })
    await prisma.attendanceWorkSession.create({
      data: {
        employeeId: employee.id,
        workdayId: day.id,
        startedAt: new Date("2026-01-01T01:00:00Z"),
        endedAt: new Date("2026-01-01T02:00:00Z"),
      },
    })
    await assert.rejects(
      prisma.$transaction((tx) =>
        assertPremiumSnapshotsFresh(tx, secondFreshness),
      ),
      /Premium evidence changed since calculation/,
    )
    await prisma.payrollRunCalculation.update({
      where: { id: secondCalculation.id },
      data: {
        status: "COMPLETE",
        calculatedItemCount: secondCalculation.items.length,
        reviewItemCount: 0,
        blockedItemCount: 0,
      },
    })
    const staleSubmit = await payrollRequest(
      base,
      admin.headers,
      `/runs/${run.id}/submit`,
      { calculationId: secondCalculation.id },
    )
    assert.equal(staleSubmit.status, 409)
    assert.match(
      JSON.stringify(staleSubmit.json),
      /Premium evidence changed since calculation/i,
    )
    const reviewer = await actor(prisma, "premium-freshness-reviewer")
    await prisma.payrollApprovalEvent.create({
      data: {
        calculationId: secondCalculation.id,
        action: "PAYROLL_SUBMITTED",
        actorId: admin.user.id,
      },
    })
    await prisma.payrollRun.update({
      where: { id: run.id },
      data: { status: "PENDING_APPROVAL" },
    })
    const staleApproval = await payrollRequest(
      base,
      reviewer.headers,
      `/runs/${run.id}/approve`,
      { calculationId: secondCalculation.id },
    )
    assert.equal(staleApproval.status, 409)
    assert.match(
      JSON.stringify(staleApproval.json),
      /Premium evidence changed since calculation/i,
    )
  },
)

test(
  "ordinary attendance without a premium policy can be approved, but unresolved holiday work cannot",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startDisbursements(t)
    const simulatorEnv = {
      NODE_ENV: "development",
      PAYROLL_LOCAL_SIMULATOR: "true",
      PAYROLL_SIMULATOR_SKIP_PREMIUM_REVIEW: "false",
    }
    for (const [key, value] of Object.entries(simulatorEnv)) {
      const previous = process.env[key]
      process.env[key] = value
      t.after(() => {
        if (previous === undefined) delete process.env[key]
        else process.env[key] = previous
      })
    }
    const preparer = await actor(prisma, "ordinary-attendance-preparer")
    const reviewer = await actor(prisma, "ordinary-attendance-reviewer")
    const seed = await payrollRows(prisma, preparer.user.id)
    const ordinary = await seed(1, { status: "CALCULATED" })
    const holiday = await seed(2, { status: "CALCULATED" })
    const employee = await prisma.employee.findUniqueOrThrow({
      where: { employeeId: "PG033-EMP-001" },
    })
    const effectiveFrom = new Date("2026-01-01")
    await prisma.employeeCompensation.create({
      data: {
        employeeId: employee.id,
        payType: "MONTHLY",
        baseRate: "30000",
        currency: "PHP",
        effectiveFrom,
        createdById: preparer.user.id,
        changeReason: "Synthetic monthly compensation",
      },
    })
    const policy = await prisma.attendancePolicy.create({
      data: {
        name: "Synthetic daytime schedule",
        timeZone: "Asia/Manila",
        days: {
          create: Array.from({ length: 7 }, (_, weekday) => ({
            weekday,
            isWorkingDay: true,
            requiredMinutes: 480,
          })),
        },
      },
    })
    const assignment = await prisma.attendancePolicyAssignment.create({
      data: { employeeId: employee.id, policyId: policy.id, effectiveFrom },
    })
    const dates = [
      ...Array.from({ length: 31 }, (_, index) =>
        new Date(Date.UTC(2026, 0, index + 1)).toISOString().slice(0, 10),
      ),
      ...Array.from({ length: 28 }, (_, index) =>
        new Date(Date.UTC(2026, 1, index + 1)).toISOString().slice(0, 10),
      ),
    ]
    for (const date of dates) {
      const day = await prisma.attendanceWorkday.create({
        data: {
          employeeId: employee.id,
          assignmentId: assignment.id,
          workDate: new Date(date),
          timeZone: "Asia/Manila",
          isWorkingDay: true,
          requiredMinutes: 480,
          policyName: policy.name,
          unpaidBreaksEnabled: true,
          overnightRequiresReview: false,
        },
      })
      await prisma.attendanceWorkSession.create({
        data: {
          employeeId: employee.id,
          workdayId: day.id,
          startedAt: new Date(date + "T01:00:00Z"),
          endedAt: new Date(date + "T09:00:00Z"),
        },
      })
    }
    await prisma.payrollHolidayRevision.create({
      data: {
        holidayId: "synthetic-february-holiday",
        revision: 1,
        name: "Synthetic February holiday",
        holidayDate: new Date("2026-02-05"),
        classification: "REGULAR",
        description: "",
        scope: "NATIONAL",
        locationCode: "PH",
        source: "Synthetic",
        active: true,
        reason: "Synthetic",
        createdBy: preparer.user.id,
      },
    })
    assert.equal(await prisma.payrollPremiumPolicy.count(), 0)

    for (const [run, from, to, expectedOrdinary] of [
      [ordinary, "2026-01-01", "2026-01-31", true],
      [holiday, "2026-02-01", "2026-02-28", false],
    ] as const) {
      const savedRun = await prisma.payrollRun.findUniqueOrThrow({
        where: { id: run.id },
      })
      await prisma.payrollPeriod.update({
        where: { id: savedRun.periodId },
        data: { startDate: new Date(from), endDate: new Date(to) },
      })
      const calculated = await payrollRequest(
        base,
        preparer.headers,
        `/runs/${run.id}/calculate`,
        {},
      )
      assert.equal(calculated.status, 200, JSON.stringify(calculated.json))
      const revision = await prisma.payrollRunCalculation.findFirstOrThrow({
        where: { runId: run.id },
        orderBy: { revision: "desc" },
        include: {
          items: { include: { components: true, premiumEvidence: true } },
        },
      })
      assert.equal(
        revision.status,
        "COMPLETE",
        JSON.stringify(
          revision.items.map(({ blocks, warnings }) => ({ blocks, warnings })),
        ),
      )
      const item = revision.items.find((row) => row.employeeId === employee.id)!
      assert.ok(item)
      assert.equal(
        (
          item.premiumEvidence?.evidence as {
            ordinaryAttendanceWithoutPremiumPolicy: boolean
          }
        ).ordinaryAttendanceWithoutPremiumPolicy,
        expectedOrdinary,
      )
      assert.equal(
        item.components.some((row) => row.componentType === "PREMIUM_EARNING"),
        false,
      )
      const payload = { calculationId: revision.id }
      const submit = await payrollRequest(
        base,
        preparer.headers,
        `/runs/${run.id}/submit`,
        payload,
      )
      if (expectedOrdinary) {
        assert.equal(submit.status, 200, JSON.stringify(submit.json))
        const prepareEarly = await call(base, preparer.headers, "", {
          runId: run.id,
        })
        assert.equal(
          prepareEarly.status,
          409,
          JSON.stringify(prepareEarly.json),
        )
        assert.equal(await prisma.payrollDisbursementBatch.count(), 0)
        const approval = await payrollRequest(
          base,
          reviewer.headers,
          `/runs/${run.id}/approve`,
          payload,
        )
        assert.equal(approval.status, 200, JSON.stringify(approval.json))
        const prepared = await call(base, preparer.headers, "", {
          runId: run.id,
        })
        assert.equal(prepared.status, 200, JSON.stringify(prepared.json))
        const batch = await prisma.payrollDisbursementBatch.findUniqueOrThrow({
          where: { calculationId: revision.id },
          include: { items: true },
        })
        assert.equal(batch.status, "DRAFT")
        assert.equal(batch.items.length, 1)
        const [payout] = batch.items
        assert.equal(payout.payrollItemId, item.id)
        assert.equal(payout.amount.toFixed(2), item.netAmount?.toFixed(2))
        const validate = await call(
          base,
          preparer.headers,
          "/" + batch.id + "/validate",
          {},
        )
        assert.equal(validate.status, 200, JSON.stringify(validate.json))
        const simulatePath = itemAction(batch.id, payout.id, "simulate")
        const simulation = {
          outcome: "SUCCEEDED",
          idempotencyKey: simulationKey,
        }
        const missingDestination = await call(
          base,
          preparer.headers,
          simulatePath,
          simulation,
        )
        assert.equal(
          missingDestination.status,
          409,
          JSON.stringify(missingDestination.json),
        )
        assert.match(
          JSON.stringify(missingDestination.json),
          /cannot be simulated/i,
        )
        assert.equal(await prisma.payrollTransferAttempt.count(), 0)

        const destination = await call(
          base,
          preparer.headers,
          itemAction(batch.id, payout.id, "destination"),
          {
            kind: "TEST_BANK",
            institutionName: "Synthetic Bank",
            holderName: "Test Employee",
            testReference: "1234",
            currency: "PHP",
          },
        )
        assert.equal(destination.status, 200, JSON.stringify(destination.json))
        for (let attempt = 0; attempt < 2; attempt++) {
          const simulated = await call(
            base,
            preparer.headers,
            simulatePath,
            simulation,
          )
          assert.equal(simulated.status, 200, JSON.stringify(simulated.json))
        }
        const attempts = await prisma.payrollTransferAttempt.findMany({
          where: { itemId: payout.id },
          select: { outcome: true, idempotencyKey: true },
        })
        assert.deepEqual(attempts, [
          { outcome: "SUCCEEDED", idempotencyKey: simulationKey },
        ])
        assert.equal(await prisma.payrollXenditPayout.count(), 0)
      } else {
        assert.equal(submit.status, 409, JSON.stringify(submit.json))
        assert.match(
          JSON.stringify(submit.json),
          /Premium evidence requires review/,
        )
      }
      assert.equal(
        (await prisma.payrollRun.findUniqueOrThrow({ where: { id: run.id } }))
          .status,
        expectedOrdinary ? "APPROVED" : "CALCULATED",
      )
      const events = await prisma.payrollApprovalEvent.findMany({
        where: { calculationId: revision.id },
      })
      assert.deepEqual(
        events.map(({ action, actorId }) => [action, actorId]).sort(),
        expectedOrdinary
          ? [
              ["PAYROLL_APPROVED", reviewer.user.id],
              ["PAYROLL_SUBMITTED", preparer.user.id],
            ]
          : [],
      )
    }
    assert.equal(await prisma.payrollPremiumClaim.count(), 0)
  },
)
