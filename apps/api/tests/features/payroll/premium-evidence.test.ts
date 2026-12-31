import assert from "node:assert/strict"
import { test } from "node:test"
import { actor, startDisbursements } from "../../support/pg035-disbursements.js"
import {
  calculateEmployeePremiumEvidence,
  loadEmployeePremiumInput,
} from "../../../src/features/payroll/payroll-premium-evidence.js"

test(
  "loads actual synthetic evidence and requires explicit base coverage",
  { timeout: 120_000 },
  async (t) => {
    const { prisma } = await startDisbursements(t)
    const admin = await actor(prisma, "premium-evidence")
    const reviewer = await actor(prisma, "premium-evidence-reviewer")
    const head = await actor(prisma, "premium-evidence-head", "STAFF")
    const employee = await prisma.employee.create({
      data: { employeeId: "SYNTH-PREMIUM", fullName: "Synthetic Employee" },
    })
    const date = new Date("2099-01-01")
    const attendance = await prisma.attendancePolicy.create({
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
    const attendanceAssignment = await prisma.attendancePolicyAssignment.create(
      {
        data: {
          employeeId: employee.id,
          policyId: attendance.id,
          effectiveFrom: date,
        },
      },
    )
    const workday = await prisma.attendanceWorkday.create({
      data: {
        employeeId: employee.id,
        assignmentId: attendanceAssignment.id,
        workDate: date,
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
        workdayId: workday.id,
        startedAt: new Date("2099-01-01T01:00:00Z"),
        endedAt: new Date("2099-01-01T03:00:00Z"),
      },
    })
    const compensation = await prisma.employeeCompensation.create({
      data: {
        employeeId: employee.id,
        payType: "HOURLY",
        baseRate: "100",
        currency: "PHP",
        effectiveFrom: date,
        createdById: admin.user.id,
        changeReason: "Synthetic",
      },
    })
    const policy = await prisma.payrollPremiumPolicy.create({
      data: {
        name: "Synthetic",
        effectiveFrom: date,
        reason: "Synthetic",
        enabled: true,
        eligibilityGroups: ["HOURLY"],
        eligibilityNotes: "Synthetic",
        hourlyOvertimeThresholdMinutes: 60,
        coverageConfirmed: true,
        policyReference: "Synthetic",
        status: "DRAFT",
        createdBy: admin.user.id,
        rules: {
          create: [
            { classification: "ORDINARY", firstHours: "1", overtime: "1.25" },
          ],
        },
      },
    })
    await prisma.payrollPremiumPolicy.update({
      where: { id: policy.id },
      data: { status: "REVIEWED" },
    })
    await prisma.payrollPremiumPolicy.update({
      where: { id: policy.id },
      data: { status: "ACTIVE" },
    })
    const profile = await prisma.payrollPremiumEligibilityProfile.create({
      data: {
        name: "Synthetic",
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
        effectiveFrom: date,
        reason: "Synthetic",
        createdBy: admin.user.id,
      },
    })
    await prisma.payrollHolidayCoverage.create({
      data: {
        year: 2099,
        locationCode: "PH",
        source: "Synthetic",
        createdBy: admin.user.id,
      },
    })
    await prisma.attendanceAdjustment.create({
      data: {
        requestKey: "synthetic-premium",
        employeeId: employee.id,
        sessionId: session.id,
        type: "OVERTIME",
        overtimeMinutes: 60,
        proposedStartedAt: new Date("2099-01-01T02:00:00Z"),
        proposedEndedAt: new Date("2099-01-01T03:00:00Z"),
        reason: "Synthetic",
        status: "APPROVED",
        requestedById: admin.user.id,
        verifiedById: head.user.id,
        verifiedAt: new Date("2026-01-01T00:00:00Z"),
        reviewedById: reviewer.user.id,
        reviewedAt: new Date(),
      },
    })
    const input = {
      employeeId: employee.id,
      periodStart: new Date("2099-01-01T00:00:00Z"),
      periodEnd: new Date("2099-01-02T00:00:00Z"),
      baseCoverageEvidence: [],
    }
    for (const status of ["PENDING", "VERIFIED", "APPROVED"] as const) {
      await prisma.attendanceAdjustment.create({
        data: {
          requestKey: `incomplete-${status}`,
          employeeId: employee.id,
          sessionId: session.id,
          type: "OVERTIME",
          overtimeMinutes: 60,
          proposedStartedAt: new Date("2099-01-01T02:00:00Z"),
          proposedEndedAt: new Date("2099-01-01T03:00:00Z"),
          reason: "Incomplete synthetic review",
          status,
          requestedById: admin.user.id,
          ...(status === "VERIFIED"
            ? {
                verifiedById: head.user.id,
                verifiedAt: new Date("2026-01-01"),
                verificationNote: "Synthetic verification",
              }
            : {}),
          ...(status === "APPROVED"
            ? { reviewedById: reviewer.user.id, reviewedAt: new Date() }
            : {}),
        },
      })
    }
    const loaded = await loadEmployeePremiumInput(input)
    assert.equal(loaded.status, "LOADED")
    if (loaded.status !== "LOADED") throw new Error("Expected premium input")
    assert.deepEqual(
      loaded.evidence.overtime.map((row) => row.status),
      ["APPROVED"],
    )
    const unresolved = await calculateEmployeePremiumEvidence(input)
    assert.equal(unresolved.status, "REVIEW_REQUIRED")
    assert.equal(unresolved.warnings[0].code, "BASE_PAY_COVERAGE_UNCONFIRMED")
    const result = await calculateEmployeePremiumEvidence({
      ...input,
      baseCoverageEvidence: [
        {
          employeeId: employee.id,
          sessionId: session.id,
          compensationId: compensation.id,
          start: session.startedAt.toISOString(),
          end: session.endedAt!.toISOString(),
          covered: true,
          sourceReference: "Synthetic verified base",
          reason: "Synthetic base calculation",
        },
      ],
    })
    assert.equal(result.status, "CALCULATED")
    assert.equal(result.totals?.totalAdditional, "25.00")
    assert.equal(result.segments[1].sessionId, session.id)
    assert.equal(
      result.segments[0].scheduleAssignmentId,
      attendanceAssignment.id,
    )
    assert.equal(result.segments[0].thresholdReference, `${policy.id}:HOURLY`)
    assert.equal(
      result.segments[0].baseCoverageReason,
      "Synthetic base calculation",
    )
  },
)
