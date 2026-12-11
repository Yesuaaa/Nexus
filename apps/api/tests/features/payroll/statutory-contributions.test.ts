import assert from "node:assert/strict"
import { test } from "node:test"
import { Prisma } from "../../../src/generated/prisma/client.js"
import {
  monthlyStatutoryShares,
  statutoryAllocation,
  applyStatutoryContributions,
  revalidateStatutoryApproval,
} from "../../../src/features/payroll/payroll-statutory-contributions.js"
import type { PayrollEmployeeCalculationResult } from "../../../src/features/payroll/payroll-calculator.js"
import { startPgliteApp } from "../../support/pglite-app.js"
import { startPremiumApprovalNativeApp } from "../../support/premium-approval-native.js"
import { payrollActor, payrollRequest } from "../../support/pg033-payroll.js"
import { issueSession } from "../../../src/features/auth/auth.service.js"
import {
  assertPremiumSnapshotsFresh,
  assertNoUnpaidPremiumPreviews,
} from "../../../src/features/payroll/payroll-premium-snapshot.js"
import {
  loadReconciledPremiumClaims,
  reconcilePayablePremiumClaims,
} from "../../../src/features/payroll/payroll-premium-claims.js"

const decimal = (value: string) => new Prisma.Decimal(value)

for (const scenario of ["low", "high", "deduction"] as const) {
  const high = scenario !== "low"
  const recurring = scenario === "deduction"
  test(
    recurring
      ? "reviewed premium earnings fund recurring deductions"
      : high
        ? "reviewed premium withholding uses the ordinary method"
        : "authenticated hourly premium basis review is consumed and rejects stale sources",
    { timeout: 120_000 },
    async (t) => {
      t.mock.timers.enable({
        apis: ["Date"],
        now: new Date("2025-12-01T08:00:00Z"),
      })
      const { prisma, base, db } = process.env.PREMIUM_APPROVAL_NATIVE_URL
        ? await startPremiumApprovalNativeApp(t)
        : await startPgliteApp(t)
      const author = await payrollActor(prisma, "premium-basis-author", "ADMIN")
      const reviewer = await payrollActor(
        prisma,
        "premium-basis-reviewer",
        "ADMIN",
      )
      const staff = await payrollActor(prisma, "premium-basis-staff", "STAFF")
      async function post(
        path: string,
        body: object,
        status: number,
        who = author,
      ) {
        const response = await payrollRequest(base, who.headers, path, body)
        assert.equal(response.status, status, JSON.stringify(response.json))
        return response.json
      }
      const employee = await prisma.employee.create({
        data: {
          employeeId: "SYN-HOURLY-PREMIUM-REVIEW",
          fullName: "Synthetic hourly",
          startDate: new Date("2026-01-01"),
          employmentType: "FULL_TIME",
        },
      })
      await post(
        `/compensation/${employee.id}/employment-periods`,
        {
          startDate: "2026-01-01",
          lastEmployedDate: null,
          reason: "Synthetic employment",
        },
        201,
      )
      await post(
        `/compensation/${employee.id}/versions`,
        {
          payType: "HOURLY",
          baseRate: high ? "1000.00" : "100.00",
          effectiveFrom: "2026-01-01",
          changeReason: "Synthetic compensation",
          currency: "PHP",
          components: recurring
            ? [
                {
                  type: "RECURRING_DEDUCTION",
                  name: "Synthetic deduction",
                  amount: "28000.00",
                  deductionRule: {
                    basis: "MONTHLY",
                    allocation: "BOTH_CUTOFFS",
                    proration: "PRORATABLE",
                    legalBasis: "Synthetic authorization",
                    authorizationReference: "SYNTHETIC",
                    recipient: "Synthetic recipient",
                    authorizationStatus: "AUTHORIZED",
                    authorizedFrom: "2026-01-01",
                    authorizedThrough: null,
                    allowPartial: true,
                    allowCarryForward: true,
                  },
                },
              ]
            : [],
        },
        201,
      )
      const salary = await prisma.employeeCompensation.findFirstOrThrow({
        where: { employeeId: employee.id },
      })
      const classifications = [
        ["ORDINARY", "1.00", "1.25"],
        ["REST_DAY", "1.30", "1.69"],
        ["SPECIAL_DAY", "1.30", "1.69"],
        ["SPECIAL_DAY_REST", "1.50", "1.95"],
        ["REGULAR_HOLIDAY", "2.00", "2.60"],
        ["REGULAR_HOLIDAY_REST", "2.60", "3.38"],
        ["DOUBLE_REGULAR", "3.00", "3.90"],
        ["DOUBLE_REGULAR_REST", "3.90", "5.07"],
        ["DOUBLE_SPECIAL", "1.50", "1.95"],
        ["DOUBLE_SPECIAL_REST", "1.95", "2.535"],
      ].map(([classification, firstHours, overtime]) => ({
        classification,
        firstHours,
        overtime,
      }))
      const treatments = {
        gross: "INCLUDED",
        sss: "INCLUDED",
        philhealth: "EXCLUDED",
        pagibig: "EXCLUDED",
        withholding: "INCLUDED",
        regularOrSupplementary: "SUPPLEMENTARY",
        minimumWageEarner: "EXCLUDED",
        thirteenthMonth: "EXCLUDED",
      }
      const references = Object.fromEntries(
        Object.keys(treatments).map((key) => [
          key,
          `Synthetic ${key} reference`,
        ]),
      )
      const financialTreatmentRules = [
        "OVERTIME",
        "ADDITIONAL_BASIC_COMPENSATION",
      ].map((identity) => ({
        identity,
        workClassification: "ORDINARY",
        payBasis: "HOURLY",
        treatments,
        references,
      }))
      const policy = (await post(
        "/settings/premium-policies",
        {
          name: "Synthetic reviewed policy",
          effectiveFrom: "2026-01-01",
          reason: "Synthetic rules",
          enabled: true,
          eligibilityGroups: ["HOURLY"],
          eligibilityNotes: "Synthetic eligibility",
          coverageConfirmed: true,
          policyReference: "Synthetic policy reference",
          hourlyOvertimeThresholdMinutes: 60,
          nightEnabled: false,
          rules: classifications,
          financialTreatmentRules,
        },
        201,
      )) as { id: string }
      await post(
        `/settings/premium-policies/${policy.id}/review`,
        {},
        200,
        reviewer,
      )
      await post(
        `/settings/premium-policies/${policy.id}/activate`,
        {},
        200,
        author,
      )
      const schedule = await prisma.attendancePolicy.create({
        data: {
          name: "Synthetic daily schedule",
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
          effectiveFrom: new Date("2026-01-01"),
        },
      })
      for (let date = 1; date <= 31; date++) {
        const day = await prisma.attendanceWorkday.create({
          data: {
            employeeId: employee.id,
            assignmentId: assignment.id,
            workDate: new Date(Date.UTC(2026, 0, date)),
            timeZone: "Asia/Manila",
            isWorkingDay: true,
            requiredMinutes: 60,
            policyName: "Synthetic daily schedule",
            unpaidBreaksEnabled: true,
            overnightRequiresReview: false,
          },
        })
        const session = await prisma.attendanceWorkSession.create({
          data: {
            employeeId: employee.id,
            workdayId: day.id,
            startedAt: new Date(Date.UTC(2026, 0, date, 1)),
            endedAt: new Date(Date.UTC(2026, 0, date, date === 1 ? 3 : 2)),
          },
        })
        if (date === 1)
          await prisma.attendanceAdjustment.create({
            data: {
              requestKey: "synthetic-reviewed-overtime",
              employeeId: employee.id,
              sessionId: session.id,
              type: "OVERTIME",
              overtimeMinutes: 60,
              proposedStartedAt: new Date("2026-01-01T02:00:00Z"),
              proposedEndedAt: new Date("2026-01-01T03:00:00Z"),
              reason: "Synthetic overtime",
              status: "APPROVED",
              requestedById: author.user.id,
              verifiedById: staff.user.id,
              verifiedAt: new Date("2026-01-01T03:30:00Z"),
              reviewedById: reviewer.user.id,
              reviewedAt: new Date("2026-01-01T04:00:00Z"),
            },
          })
      }
      const profile = await prisma.payrollPremiumEligibilityProfile.create({
        data: {
          name: "Synthetic eligible",
          eligibility: "ELIGIBLE",
          legallyConfirmed: true,
          legalReference: "Synthetic eligibility reference",
          policyId: policy.id,
          createdBy: author.user.id,
        },
      })
      await prisma.payrollPremiumEligibilityAssignment.create({
        data: {
          employeeId: employee.id,
          profileId: profile.id,
          locationCode: "PH",
          effectiveFrom: new Date("2026-01-01"),
          reason: "Synthetic assignment",
          createdBy: author.user.id,
        },
      })
      await prisma.payrollHolidayCoverage.create({
        data: {
          year: 2026,
          locationCode: "PH",
          source: "Synthetic coverage",
          createdBy: author.user.id,
        },
      })
      const configuration = await prisma.payrollConfiguration.create({
        data: {
          frequency: "MONTHLY",
          effectiveFrom: new Date("2026-01-01"),
          createdById: author.user.id,
          changeReason: "Synthetic schedule",
        },
      })
      const period = await prisma.payrollPeriod.create({
        data: {
          configurationId: configuration.id,
          startDate: new Date("2026-01-01"),
          endDate: new Date("2026-01-31"),
          cutoffLabel: "Synthetic month",
          createdById: author.user.id,
        },
      })
      const run = await prisma.payrollRun.create({
        data: { periodId: period.id, createdById: author.user.id },
      })
      t.mock.timers.setTime(new Date("2026-12-11T08:00:00Z").getTime())
      for (const account of [author, reviewer, staff])
        account.headers.Authorization = `Bearer ${(await issueSession(account.user)).token}`
      await post(
        `/runs/${run.id}/withholding-inputs/${employee.id}`,
        {
          payDate: "2026-01-31",
          confirmed: true,
          mode: "PERIODIC",
          wageStatus: "REGULAR",
          previousEmployer: null,
          openingBenefitExemption: "0.00",
          classifications: [],
          evidenceReference: "Synthetic reviewed withholding inputs",
        },
        201,
      )
      await post(`/runs/${run.id}/calculate`, {}, 200)
      const preview = await prisma.payrollPremiumEvidence.findFirstOrThrow({
        where: {
          item: { employeeId: employee.id, calculation: { runId: run.id } },
        },
        include: { item: { include: { calculation: true } } },
      })
      const snapshot = preview.evidence as {
        financialBasisFingerprint: string
        classifiedEarnings: { amount: string; status: string }[]
      }
      assert.match(snapshot.financialBasisFingerprint, /^[a-f0-9]{64}$/)
      assert.ok(
        snapshot.classifiedEarnings.some(
          (entry) =>
            new Prisma.Decimal(entry.amount).gt(0) &&
            entry.status === "REVIEWED",
        ),
      )
      const basis = (await post(
        `/compensation/${employee.id}/statutory-bases`,
        {
          month: "2026-01-01",
          sss: high ? "32250.00" : "3225.00",
          philhealth: high ? "31000.00" : "3100.00",
          pagibig: high ? "31000.00" : "3100.00",
          confirmedStandardPrivateEmployee: true,
          evidenceReference: "Synthetic monthly basis",
          hourlyEvidence: {
            compensationId: salary.id,
            reference: "Synthetic reviewed hourly basis",
            confirmedPhilhealthBasicExcludesPremiums: true,
            confirmedSssActualRemuneration: true,
            confirmedPagibigFundSalary: true,
          },
        },
        201,
      )) as { id: string }
      const reviewPath = `/compensation/${employee.id}/statutory-bases/${basis.id}/premium-review`
      const reviewBody = {
        premiumEvidenceId: preview.id,
        confirmedAgencyBases: true,
        reviewReference: "Synthetic independent review",
      }
      await post(reviewPath, reviewBody, 403, author)
      await post(reviewPath, reviewBody, 403, staff)
      const firstSession = await prisma.attendanceWorkSession.findFirstOrThrow({
        where: { employeeId: employee.id },
        orderBy: { startedAt: "asc" },
      })
      await prisma.attendanceWorkSession.update({
        where: { id: firstSession.id },
        data: { endedAt: new Date("2026-01-01T03:30:00Z") },
      })
      await post(reviewPath, reviewBody, 409, reviewer)
      await prisma.attendanceWorkSession.update({
        where: { id: firstSession.id },
        data: { endedAt: new Date("2026-01-01T03:00:00Z") },
      })
      const review = (await post(reviewPath, reviewBody, 201, reviewer)) as {
        id: string
        fingerprint: string
        reviewedById: string
      }
      assert.equal(review.fingerprint, snapshot.financialBasisFingerprint)
      assert.equal(review.reviewedById, reviewer.user.id)
      await assert.rejects(
        (
          db as unknown as {
            query: (sql: string, params: string[]) => Promise<unknown>
          }
        ).query(`DELETE FROM "PayrollHourlyPremiumBasisReview" WHERE id = $1`, [
          review.id,
        ]),
        { code: "23514" },
      )
      await post(`/runs/${run.id}/calculate`, {}, 200)
      const current = await prisma.payrollRunCalculation.findFirstOrThrow({
        where: { runId: run.id },
        orderBy: { revision: "desc" },
        include: { items: { include: { components: true } } },
      })
      const calculated = current.items.find(
        (item) => item.employeeId === employee.id,
      )!
      await assert.rejects(
        prisma.$transaction(async (tx) => {
          await tx.payrollRun.update({
            where: { id: run.id },
            data: { status: "PENDING_APPROVAL" },
          })
          const pending = await tx.payrollRun.findUniqueOrThrow({
            where: { id: run.id },
            include: { period: { include: { configuration: true } } },
          })
          await revalidateStatutoryApproval(tx, pending, current.id, false)
          throw new Error("synthetic rollback after pending basis validation")
        }),
        /synthetic rollback after pending basis validation/,
      )
      await prisma.$transaction((tx) =>
        assertPremiumSnapshotsFresh(tx, {
          runId: run.id,
          calculationId: current.id,
          revision: current.revision,
          startDate: "2026-01-01",
          endDate: "2026-01-31",
        }),
      )
      const statutory = calculated.components.filter(
        (component) =>
          component.metadata &&
          typeof component.metadata === "object" &&
          !Array.isArray(component.metadata) &&
          "statutoryAgency" in component.metadata,
      )
      assert.equal(statutory.length, 3)
      const expected = {
        SSS: high
          ? ["32250.00", "1625.00", "3280.00"]
          : ["3225.00", "250.00", "510.00"],
        PHILHEALTH: high
          ? ["31000.00", "775.00", "775.00"]
          : ["3100.00", "250.00", "250.00"],
        PAGIBIG: high
          ? ["31000.00", "200.00", "200.00"]
          : ["3100.00", "62.00", "62.00"],
      }
      for (const component of statutory) {
        const metadata = component.metadata as Record<string, string>
        const values =
          expected[metadata.statutoryAgency as keyof typeof expected]
        assert.ok(values)
        assert.deepEqual(
          [
            metadata.contributionBasis,
            component.amount?.toFixed(2),
            metadata.employerShare,
          ],
          values,
        )
      }
      const tax = calculated.components.find(
        (component) => component.name === "BIR withholding tax",
      )
      if (high) {
        assert.equal(tax?.amount?.toFixed(2), "1322.55")
        const taxEvidence = tax?.metadata as Record<string, string>
        assert.equal(taxEvidence.taxable, "29650.00")
        assert.equal(taxEvidence.taxableSupplementary, "1250.00")
      } else {
        assert.equal(tax, undefined)
        assert.ok(
          (calculated.warnings as { code: string; message: string }[]).some(
            ({ code, message }) =>
              code === "WITHHOLDING_REVIEW_REQUIRED" &&
              message.includes("cumulative average"),
          ),
        )
      }
      assert.equal(calculated.status, high ? "CALCULATED" : "REVIEW_REQUIRED")
      const premiums = calculated.components.filter(
        (component) => component.componentType === "PREMIUM_EARNING",
      )
      assert.equal(premiums.length, 2)
      const savedEvidence =
        await prisma.payrollPremiumEvidence.findUniqueOrThrow({
          where: { itemId: calculated.id },
        })
      const payable = {
        employeeId: employee.id,
        itemId: calculated.id,
        calculationId: current.id,
        revision: current.revision,
        evidence: savedEvidence.evidence,
        components: calculated.components.map((component) => ({
          ...component,
          amount: component.amount?.toFixed(2) ?? null,
        })),
      }
      const claimCandidates = reconcilePayablePremiumClaims(payable)
      assert.equal(claimCandidates.length, 1)
      assert.equal(claimCandidates[0]?.category, "WORK_COMPENSATION")
      const loaded = await prisma.$transaction((tx) =>
        loadReconciledPremiumClaims(tx, current.id),
      )
      assert.equal(loaded.length, 1)
      assert.equal(loaded[0]?.evidenceId, savedEvidence.id)
      if (high)
        await prisma.$transaction((tx) =>
          assertNoUnpaidPremiumPreviews(tx, current.id),
        )
      else
        await assert.rejects(
          prisma.$transaction((tx) =>
            assertNoUnpaidPremiumPreviews(tx, current.id),
          ),
        )
      if (high) {
        const mismatchedItem = {
          ...calculated,
          grossAmount: calculated.grossAmount!.plus("0.01"),
          calculation: { revision: current.revision },
          premiumEvidence: savedEvidence,
        }
        const alteredTx = {
          payrollRunItem: { findMany: async () => [mismatchedItem] },
        } as unknown as Prisma.TransactionClient
        await assert.rejects(
          assertNoUnpaidPremiumPreviews(alteredTx, current.id),
          /financial totals do not reconcile/i,
        )
      }
      const firstPremium = payable.components.find(
        (component) => component.componentType === "PREMIUM_EARNING",
      )!
      assert.throws(
        () =>
          reconcilePayablePremiumClaims({
            ...payable,
            components: [...payable.components, firstPremium],
          }),
        /do not reconcile/,
      )
      assert.throws(
        () =>
          reconcilePayablePremiumClaims({
            ...payable,
            revision: payable.revision + 1,
          }),
        /do not reconcile/,
      )
      const alteredEvidence = structuredClone(payable.evidence) as {
        claimReview: { candidates: { end: string }[] }
      }
      alteredEvidence.claimReview.candidates[0]!.end =
        "2026-01-01T03:30:00.000Z"
      assert.throws(
        () =>
          reconcilePayablePremiumClaims({
            ...payable,
            evidence: alteredEvidence,
          }),
        /do not reconcile/,
      )
      const unresolvedEvidence = structuredClone(payable.evidence) as {
        classifiedEarnings: { amount: string; status: string }[]
      }
      unresolvedEvidence.classifiedEarnings.find(
        (row) => row.amount !== "0.00",
      )!.status = "REVIEW_REQUIRED"
      assert.throws(
        () =>
          reconcilePayablePremiumClaims({
            ...payable,
            evidence: unresolvedEvidence,
          }),
        /do not reconcile/,
      )
      assert.throws(
        () =>
          reconcilePayablePremiumClaims({
            ...payable,
            components: payable.components.map((component) =>
              component === firstPremium
                ? { ...component, amount: "1.00" }
                : component,
            ),
          }),
        /do not reconcile/,
      )
      assert.equal(
        premiums
          .reduce((sum, component) => sum.plus(component.amount!), decimal("0"))
          .toFixed(2),
        high ? "1250.00" : "125.00",
      )
      assert.ok(
        premiums.every(
          (component) =>
            component.sourceId &&
            component.metadata &&
            typeof component.metadata === "object" &&
            !Array.isArray(component.metadata) &&
            component.metadata.premiumBasisReviewId === review.id,
        ),
      )
      assert.equal(
        calculated.grossAmount?.toFixed(2),
        high ? "32250.00" : "3225.00",
      )
      assert.equal(
        calculated.deductionsAmount?.toFixed(2),
        recurring ? "31922.55" : high ? "3922.55" : "562.00",
      )
      assert.equal(
        calculated.netAmount?.toFixed(2) ?? null,
        recurring ? "327.45" : high ? "28327.45" : null,
      )
      assert.equal(
        calculated.components
          .filter((component) => component.componentType === "BASE_EARNING")
          .reduce((sum, component) => sum.plus(component.amount!), decimal("0"))
          .plus(
            premiums.reduce(
              (sum, component) => sum.plus(component.amount!),
              decimal("0"),
            ),
          )
          .toFixed(2),
        calculated.grossAmount?.toFixed(2),
      )
      if (recurring) {
        const deduction = calculated.components.find(
          (component) => component.name === "Synthetic deduction",
        )
        assert.equal(deduction?.amount?.toFixed(2), "28000.00")
        assert.equal(
          (deduction?.metadata as Record<string, unknown>).outstanding,
          "0.00",
        )
      }
      if (high) {
        assert.equal(await prisma.payrollPremiumClaim.count(), 0)
        await post(`/runs/${run.id}/submit`, { calculationId: current.id }, 200)
        assert.equal(await prisma.payrollPremiumClaim.count(), 0)
        await post(
          `/runs/${run.id}/approve`,
          { calculationId: current.id },
          403,
          author,
        )
        await post(
          `/runs/${run.id}/approve`,
          { calculationId: current.id },
          200,
          reviewer,
        )
        assert.equal(
          (await prisma.payrollRun.findUniqueOrThrow({ where: { id: run.id } }))
            .status,
          "APPROVED",
        )
        const event = await prisma.payrollApprovalEvent.findUniqueOrThrow({
          where: {
            calculationId_action: {
              calculationId: current.id,
              action: "PAYROLL_APPROVED",
            },
          },
        })
        assert.equal(event.actorId, reviewer.user.id)
        const claims = await prisma.payrollPremiumClaim.findMany({
          where: { evidenceId: savedEvidence.id },
        })
        assert.equal(claims.length, 1)
        assert.equal(claims[0]!.employeeId, employee.id)
        assert.equal(claims[0]!.category, "WORK_COMPENSATION")
        assert.equal(claims[0]!.sessionId, claimCandidates[0]!.sessionId)
        assert.equal(
          claims[0]!.startedAt.toISOString(),
          new Date(claimCandidates[0]!.start).toISOString(),
        )
        assert.equal(
          claims[0]!.endedAt.toISOString(),
          new Date(claimCandidates[0]!.end).toISOString(),
        )
        const obligations = await prisma.payrollStatutoryObligation.findMany({
          where: { employeeId: employee.id },
          include: {
            claims: { include: { component: { include: { item: true } } } },
          },
        })
        assert.equal(obligations.length, 3)
        assert.ok(
          obligations.every(
            (row) =>
              row.basisId === basis.id &&
              row.claims.length > 0 &&
              row.claims.every(
                (claim) => claim.component.item.calculationId === current.id,
              ),
          ),
        )
        const agencies = await prisma.payrollAgencyObligation.findMany({
          where: { calculationId: current.id },
          orderBy: { agency: "asc" },
        })
        assert.deepEqual(
          agencies.map((row) => [
            row.agency,
            row.employeeAmount.toFixed(2),
            row.employerExpense.toFixed(2),
          ]),
          [
            ["BIR", "1322.55", "0.00"],
            ["PAGIBIG", "200.00", "200.00"],
            ["PHILHEALTH", "775.00", "775.00"],
            ["SSS", "1625.00", "3280.00"],
          ],
        )
        return
      }
      const beforeSubmission = await prisma.payrollRun.findUniqueOrThrow({
        where: { id: run.id },
      })
      await post(`/runs/${run.id}/submit`, { calculationId: current.id }, 409)
      assert.equal(
        (await prisma.payrollRun.findUniqueOrThrow({ where: { id: run.id } }))
          .status,
        beforeSubmission.status,
      )
      assert.equal(
        await prisma.payrollApprovalEvent.count({
          where: { calculationId: current.id },
        }),
        0,
      )
      assert.equal(
        await prisma.payrollAgencyObligation.count({
          where: { calculationId: current.id },
        }),
        0,
      )
      assert.equal(
        await prisma.payrollStatutoryObligation.count({
          where: { employeeId: employee.id },
        }),
        0,
      )
      const originalItem = await prisma.payrollRunItem.findUniqueOrThrow({
        where: { id: preview.itemId },
        include: { components: true },
      })
      assert.equal(
        originalItem.grossAmount?.toFixed(2),
        high ? "31000.00" : "3100.00",
      )
      assert.equal(
        originalItem.components.filter(
          (component) => component.componentType === "PREMIUM_EARNING",
        ).length,
        0,
      )
      assert.ok(
        statutory.every(
          (component) =>
            component.metadata &&
            typeof component.metadata === "object" &&
            !Array.isArray(component.metadata) &&
            component.metadata.premiumBasisReviewId === review.id,
        ),
      )
      assert.equal(await prisma.payrollPremiumClaim.count(), 0)
      const session = await prisma.attendanceWorkSession.findFirstOrThrow({
        where: { employeeId: employee.id },
        orderBy: { startedAt: "asc" },
      })
      await prisma.attendanceWorkSession.update({
        where: { id: session.id },
        data: { endedAt: new Date("2026-01-01T03:30:00Z") },
      })
      const attendanceStale = (await post(
        `/runs/${run.id}/calculate`,
        {},
        409,
      )) as { error: string }
      assert.match(attendanceStale.error, /premium evidence changed/i)
      await prisma.attendanceWorkSession.update({
        where: { id: session.id },
        data: { endedAt: new Date("2026-01-01T03:00:00Z") },
      })
      t.mock.timers.setTime(new Date("2025-12-01T08:00:00Z").getTime())
      for (const account of [author, reviewer])
        account.headers.Authorization = `Bearer ${(await issueSession(account.user)).token}`
      const changed = (await post(
        "/settings/premium-policies",
        {
          previousId: policy.id,
          name: "Changed synthetic policy",
          effectiveFrom: "2026-01-02",
          reason: "Synthetic changed treatment",
          enabled: true,
          eligibilityGroups: ["HOURLY"],
          eligibilityNotes: "Synthetic eligibility",
          coverageConfirmed: true,
          policyReference: "Synthetic policy reference",
          hourlyOvertimeThresholdMinutes: 60,
          nightEnabled: false,
          rules: classifications,
          financialTreatmentRules: financialTreatmentRules.map((rule) => ({
            ...rule,
            treatments: { ...treatments, sss: "EXCLUDED" },
          })),
        },
        201,
      )) as { id: string }
      await post(
        `/settings/premium-policies/${changed.id}/review`,
        {},
        200,
        reviewer,
      )
      await post(
        `/settings/premium-policies/${changed.id}/activate`,
        {},
        200,
        author,
      )
      t.mock.timers.setTime(new Date("2026-12-11T08:00:00Z").getTime())
      author.headers.Authorization = `Bearer ${(await issueSession(author.user)).token}`
      const treatmentStale = (await post(
        `/runs/${run.id}/calculate`,
        {},
        409,
      )) as { error: string }
      assert.match(treatmentStale.error, /premium evidence changed/i)
    },
  )
}

for (const payType of ["HOURLY", "DAILY"] as const) {
  test(`${payType.toLowerCase()} statutory basis without supported review remains blocked`, async () => {
    const month = new Date("2026-01-01T00:00:00.000Z")
    const tx = {
      payrollStatutoryBasis: {
        findMany: async () => [
          {
            employeeId: "synthetic-employee",
            month,
            sss: decimal("30000"),
            philhealth: decimal("30000"),
            pagibig: decimal("10000"),
          },
        ],
      },
      employee: { findUnique: async () => ({ employmentType: "FULL_TIME" }) },
      payrollEmploymentPeriod: {
        findMany: async () => [
          {
            startDate: month,
            lastEmployedDate: null,
            verifiedAt: month,
            verifiedById: "reviewer",
          },
        ],
      },
      employeeCompensation: {
        findMany: async () => [
          {
            id: "hourly-version",
            payType,
            currency: "PHP",
            effectiveFrom: month,
            effectiveTo: null,
            baseRate: decimal("100"),
          },
        ],
      },
    } as unknown as Prisma.TransactionClient
    const run = {
      transitionTargetRunId: null,
      period: {
        startDate: month,
        endDate: new Date("2026-01-31T00:00:00.000Z"),
        configuration: {
          id: "monthly",
          frequency: "MONTHLY" as const,
          firstCutoffDay: null,
          effectiveFrom: month,
          effectiveTo: null,
        },
      },
    }
    const result = {
      employee: { id: "synthetic-employee" },
      status: "CALCULATED",
      grossAmount: "30000.00",
      netAmount: "30000.00",
      deductionsAmount: "0.00",
      components: [],
      blocks: [],
    } as unknown as PayrollEmployeeCalculationResult
    await applyStatutoryContributions(tx, run, [result])
    assert.equal(result.status, "BLOCKED")
    assert.equal(result.grossAmount, null)
    assert.equal(result.netAmount, null)
    assert.match(
      result.blocks[0]!.message,
      payType === "HOURLY"
        ? /Hourly contributions require reviewed agency bases/
        : /Review statutory eligibility/,
    )
    if (payType === "HOURLY") {
      const staleTx = {
        ...tx,
        payrollStatutoryBasis: {
          findMany: async () => [
            {
              employeeId: "synthetic-employee",
              month,
              sss: decimal("30000"),
              philhealth: decimal("30000"),
              pagibig: decimal("10000"),
              hourlyCompensationId: "superseded-version",
              hourlyBasisEvidence: "Synthetic prior review",
            },
          ],
        },
      } as unknown as Prisma.TransactionClient
      const stale = {
        ...result,
        status: "CALCULATED",
        grossAmount: "30000.00",
        netAmount: "30000.00",
        deductionsAmount: "0.00",
        blocks: [],
      } as PayrollEmployeeCalculationResult
      await applyStatutoryContributions(staleTx, run, [stale])
      assert.equal(stale.status, "BLOCKED")
      assert.equal(stale.netAmount, null)
    }
  })
}

test(
  "reviewed hourly monthly agency bases require explicit evidence and retain contribution checks",
  { timeout: 120_000 },
  async (t) => {
    t.mock.timers.enable({
      apis: ["Date"],
      now: new Date("2026-12-11T08:00:00Z"),
    })
    const { prisma, base, db } = await startPgliteApp(t)
    const author = await payrollActor(
      prisma,
      "hourly-statutory-author",
      "ADMIN",
    )
    const reviewer = await payrollActor(
      prisma,
      "hourly-statutory-reviewer",
      "ADMIN",
    )
    const employee = await prisma.employee.create({
      data: {
        employeeId: "SYN-HOURLY-STAT",
        fullName: "Synthetic Hourly",
        startDate: new Date("2026-01-01"),
        employmentType: "FULL_TIME",
      },
    })
    const compensation = `/compensation/${employee.id}`
    const post = async (path: string, body: object, status: number) => {
      const response = await payrollRequest(base, author.headers, path, body)
      assert.equal(response.status, status, JSON.stringify(response.json))
      return response
    }
    await post(
      `${compensation}/employment-periods`,
      {
        startDate: "2026-01-01",
        lastEmployedDate: null,
        reason: "Synthetic verified employment",
      },
      201,
    )
    await post(
      `${compensation}/versions`,
      {
        payType: "HOURLY",
        baseRate: "100.00",
        effectiveFrom: "2026-01-01",
        changeReason: "Synthetic hourly pay",
        currency: "PHP",
        components: [],
      },
      201,
    )
    const salary = await prisma.employeeCompensation.findFirstOrThrow({
      where: { employeeId: employee.id, payType: "HOURLY" },
    })
    const evidence = {
      compensationId: salary.id,
      reference: "Synthetic reviewed agency bases",
      confirmedPhilhealthBasicExcludesPremiums: true,
      confirmedSssActualRemuneration: true,
      confirmedPagibigFundSalary: true,
    }
    const input = {
      month: "2026-01-01",
      sss: "30000.00",
      philhealth: "30000.00",
      pagibig: "10000.00",
      confirmedStandardPrivateEmployee: true,
      evidenceReference: "Synthetic monthly payroll record",
      hourlyEvidence: evidence,
    }
    await post(
      `${compensation}/statutory-bases`,
      {
        ...input,
        hourlyEvidence: { ...evidence, confirmedSssActualRemuneration: false },
      },
      400,
    )
    await post(
      `${compensation}/statutory-bases`,
      {
        ...input,
        hourlyEvidence: { ...evidence, compensationId: "wrong-version" },
      },
      409,
    )
    await post(
      `${compensation}/statutory-bases`,
      { ...input, month: "2026-12-01" },
      409,
    )
    await assert.rejects(
      db.query(
        `INSERT INTO "PayrollStatutoryBasis" (id, "employeeId", month, revision, sss, philhealth, pagibig, "evidenceReference", "createdById", "hourlyCompensationId") VALUES ('invalid-hourly-basis', $1, '2026-01-01', 999, 1, 1, 1, 'synthetic', $2, $3)`,
        [employee.id, author.user.id, salary.id],
      ),
      { code: "23514" },
    )
    await post(`${compensation}/statutory-bases`, input, 201)
    const basis = await prisma.payrollStatutoryBasis.findFirstOrThrow({
      where: { employeeId: employee.id },
    })
    assert.equal(basis.hourlyCompensationId, salary.id)
    assert.equal(basis.hourlyBasisEvidence, evidence.reference)
    await assert.rejects(
      db.query('DELETE FROM "EmployeeCompensation" WHERE id = $1', [salary.id]),
      { code: "23503" },
    )
    const configuration = await prisma.payrollConfiguration.create({
      data: {
        frequency: "MONTHLY",
        effectiveFrom: new Date("2026-01-01"),
        createdById: author.user.id,
        changeReason: "Synthetic monthly schedule",
      },
    })
    const run = {
      transitionTargetRunId: null,
      period: {
        startDate: new Date("2026-01-01"),
        endDate: new Date("2026-01-31"),
        configuration: {
          id: configuration.id,
          frequency: "MONTHLY" as const,
          firstCutoffDay: null,
          effectiveFrom: new Date("2026-01-01"),
          effectiveTo: null,
        },
      },
    }
    const approvalTx = {
      payrollRunItem: {
        findMany: async () => [{ employeeId: employee.id, components: [] }],
      },
      payrollStatutoryBasis: { findMany: async () => [basis] },
    } as unknown as Prisma.TransactionClient
    await assert.rejects(
      revalidateStatutoryApproval(
        approvalTx,
        run,
        "synthetic-calculation",
        true,
        author.user.id,
      ),
      /independent administrator/,
    )
    await assert.rejects(
      revalidateStatutoryApproval(
        approvalTx,
        run,
        "synthetic-calculation",
        true,
      ),
      /independent administrator/,
    )
    const result = {
      employee: { id: employee.id },
      status: "CALCULATED",
      grossAmount: "30000.00",
      netAmount: "30000.00",
      deductionsAmount: "0.00",
      components: [],
      blocks: [],
    } as unknown as PayrollEmployeeCalculationResult
    await prisma.$transaction((tx) =>
      applyStatutoryContributions(tx, run, [result]),
    )
    assert.equal(result.status, "CALCULATED")
    assert.equal(result.deductionsAmount, "2450.00")
    assert.equal(result.netAmount, "27550.00")
    assert.equal(
      result.components.filter((line) => line.componentType === "DEDUCTION")
        .length,
      3,
    )
    assert.equal(result.components[0]!.metadata.hourlyCompensationId, salary.id)
    const period = await prisma.payrollPeriod.create({
      data: {
        configurationId: configuration.id,
        startDate: run.period.startDate,
        endDate: run.period.endDate,
        cutoffLabel: "Synthetic hourly month",
        createdById: author.user.id,
      },
    })
    const payrollRun = await prisma.payrollRun.create({
      data: {
        periodId: period.id,
        createdById: author.user.id,
        status: "CALCULATED",
        calculationCount: 1,
      },
    })
    const calculation = await prisma.payrollRunCalculation.create({
      data: {
        runId: payrollRun.id,
        revision: 1,
        status: "COMPLETE",
        createdById: author.user.id,
        calculatedItemCount: 1,
        grossTotal: "30000.00",
        deductionsTotal: result.deductionsAmount!,
        netTotal: result.netAmount!,
        inputSnapshot: {},
        items: {
          create: {
            employeeId: employee.id,
            employeeNumberSnapshot: employee.employeeId,
            employeeNameSnapshot: employee.fullName,
            employmentTypeSnapshot: "FULL_TIME",
            status: "CALCULATED",
            grossAmount: result.grossAmount,
            deductionsAmount: result.deductionsAmount,
            netAmount: result.netAmount,
            compensationSnapshot: [],
            attendanceSnapshot: {},
            warnings: [],
            blocks: [],
            components: {
              create: result.components.map((line) => ({
                componentType: line.componentType,
                status: line.status,
                sourceId: line.sourceId,
                name: line.name,
                amount: line.amount,
                metadata: line.metadata,
              })),
            },
          },
        },
      },
    })
    await prisma.$transaction((tx) =>
      revalidateStatutoryApproval(
        tx,
        run,
        calculation.id,
        true,
        reviewer.user.id,
      ),
    )
    assert.equal(
      await prisma.payrollStatutoryObligation.count({
        where: { employeeId: employee.id },
      }),
      3,
    )
    assert.equal(
      await prisma.payrollStatutoryClaim.count({
        where: { obligation: { employeeId: employee.id } },
      }),
      6,
    )
    const semi = {
      ...run,
      period: {
        ...run.period,
        endDate: new Date("2026-01-15"),
        configuration: {
          ...run.period.configuration,
          frequency: "SEMI_MONTHLY" as const,
          firstCutoffDay: 15,
        },
      },
    }
    const blocked = {
      ...result,
      status: "CALCULATED",
      grossAmount: "30000.00",
      netAmount: "30000.00",
      deductionsAmount: "0.00",
      components: [],
      blocks: [],
    } as PayrollEmployeeCalculationResult
    await prisma.$transaction((tx) =>
      applyStatutoryContributions(tx, semi, [blocked]),
    )
    assert.equal(blocked.status, "BLOCKED")
  },
)

test("2026 contribution amounts match the SSS brackets, PhilHealth premium and Pag-IBIG rates", () => {
  const shares = (sss: string, philhealth: string, pagibig: string) =>
    monthlyStatutoryShares({
      sss: decimal(sss),
      philhealth: decimal(philhealth),
      pagibig: decimal(pagibig),
    })
  const amounts = (...bases: [string, string, string]) =>
    shares(...bases).map(({ employee, employer }) => [
      employee.toFixed(2),
      employer.toFixed(2),
    ])
  assert.deepEqual(amounts("5249.99", "9000", "1500"), [
    ["250.00", "510.00"],
    ["250.00", "250.00"],
    ["15.00", "30.00"],
  ])
  assert.deepEqual(amounts("5250", "100000.01", "1500.01"), [
    ["275.00", "560.00"],
    ["2500.00", "2500.00"],
    ["30.00", "30.00"],
  ])
  assert.deepEqual(amounts("14749.99", "10000", "10000")[0], [
    "725.00",
    "1460.00",
  ])
  assert.deepEqual(amounts("14750", "10000", "10000")[0], ["750.00", "1530.00"])
  assert.deepEqual(amounts("26500", "27400", "27400"), [
    ["1325.00", "2680.00"],
    ["685.00", "685.00"],
    ["200.00", "200.00"],
  ])
  assert.deepEqual(amounts("50000", "10000.20", "50000"), [
    ["1750.00", "3530.00"],
    ["250.00", "250.01"],
    ["200.00", "200.00"],
  ])
  const sss = shares("50000", "10000", "50000")[0]!
  assert.equal(sss.employeeRegular, "1000.00")
  assert.equal(sss.employeeMPF, "750.00")
  assert.equal(sss.employerMPF, "1500.00")
  assert.equal(sss.employerEC, "30.00")
  assert.deepEqual(
    [0, 1, 2].map((slot) => {
      const { employee, employer } = statutoryAllocation(
        decimal("600.01"),
        decimal("1200.00"),
        slot,
      )
      return [employee.toFixed(2), employer.toFixed(2)]
    }),
    [
      ["600.01", "1200.00"],
      ["300.00", "0.00"],
      ["300.01", "1200.00"],
    ],
  )
})

test(
  "statutory approval stores one monthly obligation per agency and prevents duplicate claims",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base, db } = await startPgliteApp(t)
    const author = await payrollActor(prisma, "statutory-author", "ADMIN")
    const reviewer = await payrollActor(prisma, "statutory-reviewer", "ADMIN")
    const superadmin = await payrollActor(
      prisma,
      "statutory-superadmin",
      "SUPERADMIN",
    )
    const staff = await payrollActor(prisma, "statutory-staff", "STAFF")
    const employee = await prisma.employee.create({
      data: {
        employeeId: "STAT-001",
        fullName: "Synthetic statutory employee",
        startDate: new Date("2026-01-01"),
        employmentType: "FULL_TIME",
      },
    })
    const compensation = `/compensation/${employee.id}`
    const bases = compensation + "/statutory-bases"
    async function post(
      path: string,
      body: object,
      status: number,
      headers = author.headers,
    ) {
      const result = await payrollRequest(base, headers, path, body)
      assert.equal(result.status, status, JSON.stringify(result.json))
    }
    await post(
      compensation + "/employment-periods",
      {
        startDate: "2026-01-01",
        lastEmployedDate: null,
        reason: "Synthetic verified employment",
      },
      201,
    )
    await post(
      compensation + "/versions",
      {
        payType: "MONTHLY",
        baseRate: "27400.00",
        effectiveFrom: "2026-01-01",
        changeReason: "Synthetic salary",
        currency: "PHP",
        components: [],
      },
      201,
    )
    const schedule = await prisma.payrollConfiguration.create({
      data: {
        frequency: "SEMI_MONTHLY",
        firstCutoffDay: 15,
        effectiveFrom: new Date("2026-01-01"),
        effectiveTo: new Date("2026-06-30"),
        createdById: author.user.id,
        changeReason: "Synthetic payroll schedule",
      },
    })
    const monthly = await prisma.payrollConfiguration.create({
      data: {
        frequency: "MONTHLY",
        effectiveFrom: new Date("2026-07-01"),
        createdById: author.user.id,
        changeReason: "Synthetic monthly schedule",
      },
    })
    async function run(
      start: string,
      end: string,
      configurationId = schedule.id,
    ) {
      const period = await prisma.payrollPeriod.create({
        data: {
          configurationId,
          startDate: new Date(start),
          endDate: new Date(end),
          cutoffLabel: start,
          createdById: author.user.id,
        },
      })
      return prisma.payrollRun.create({
        data: { periodId: period.id, createdById: author.user.id },
      })
    }
    async function calculate(runId: string) {
      await post(`/runs/${runId}/calculate`, {}, 200)
      return prisma.payrollRunCalculation.findFirstOrThrow({
        where: { runId },
        orderBy: { revision: "desc" },
        include: {
          items: { include: { components: true, premiumEvidence: true } },
        },
      })
    }
    const input = {
      month: "2026-02-01",
      sss: "27400.00",
      philhealth: "27400.00",
      pagibig: "27400.00",
      confirmedStandardPrivateEmployee: true,
      evidenceReference: "SYNTHETIC-AUTH-001",
    }
    await post(bases, input, 403, superadmin.headers)
    await post(bases, input, 403, staff.headers)
    await post(
      bases,
      { ...input, confirmedStandardPrivateEmployee: false },
      400,
    )
    await post(bases, { ...input, month: "2027-02-01" }, 400)
    await post(bases, input, 201)
    assert.equal(
      (await payrollRequest(base, superadmin.headers, bases)).status,
      200,
    )
    assert.equal((await payrollRequest(base, staff.headers, bases)).status, 403)
    const first = await run("2026-02-01", "2026-02-15")
    const second = await run("2026-02-16", "2026-02-28")
    assert.equal((await calculate(second.id)).blockedItemCount, 1)
    const stale = await calculate(first.id)
    await post(
      bases,
      { ...input, evidenceReference: "SYNTHETIC-AUTH-002" },
      201,
    )
    await post(`/runs/${first.id}/submit`, { calculationId: stale.id }, 409)
    const current = await calculate(first.id)
    assert.equal(current.netTotal.toFixed(2), "12570.00")
    const finalItem = current.items[0]!
    const intermediate = finalItem.premiumEvidence!.evidence as {
      calculationId: string
      itemId: string
      baseCalculation: {
        grossAmount: string
        components: {
          id: string
          componentType: string
          metadata: Record<string, unknown>
        }[]
      }
    }
    assert.equal(intermediate.calculationId, current.id)
    assert.equal(intermediate.itemId, finalItem.id)
    assert.equal(intermediate.baseCalculation.grossAmount, "13700.00")
    assert.ok(
      finalItem.components.some(
        (line) =>
          line.metadata &&
          typeof line.metadata === "object" &&
          !Array.isArray(line.metadata) &&
          "statutoryAgency" in line.metadata,
      ),
    )
    assert.ok(
      intermediate.baseCalculation.components.every(
        (line) => !("statutoryAgency" in line.metadata),
      ),
    )
    assert.ok(
      intermediate.baseCalculation.components.every((line) =>
        finalItem.components.some((saved) => saved.id === line.id),
      ),
    )
    await post(`/runs/${first.id}/submit`, { calculationId: current.id }, 200)
    assert.equal(await prisma.payrollStatutoryObligation.count(), 0)
    const attempts = await Promise.all(
      [1, 2].map(() =>
        payrollRequest(base, reviewer.headers, `/runs/${first.id}/approve`, {
          calculationId: current.id,
        }),
      ),
    )
    assert.deepEqual(attempts.map(({ status }) => status).sort(), [200, 409])
    await post(bases, input, 409)
    const final = await calculate(second.id)
    assert.equal(final.netTotal.toFixed(2), "12570.00")
    await post(`/runs/${second.id}/submit`, { calculationId: final.id }, 200)
    await post(
      `/runs/${second.id}/approve`,
      { calculationId: final.id },
      200,
      reviewer.headers,
    )
    const obligations = await prisma.payrollStatutoryObligation.findMany({
      include: {
        claims: { orderBy: { slot: "asc" }, include: { component: true } },
      },
    })
    assert.equal(obligations.length, 3)
    for (const obligation of obligations) {
      assert.deepEqual(
        obligation.claims.map(({ slot }) => slot),
        [1, 2],
      )
      const [firstClaim, secondClaim] = obligation.claims
      assert.equal(
        (firstClaim!.component.metadata as { employerShare: string })
          .employerShare,
        "0.00",
      )
      const monthlyEmployer = (
        obligation.snapshot as { monthlyEmployerShare: string }
      ).monthlyEmployerShare
      assert.equal(
        (secondClaim!.component.metadata as { employerShare: string })
          .employerShare,
        monthlyEmployer,
      )
    }
    const [obligation] = obligations
    const missing = await run("2026-03-01", "2026-03-15")
    assert.equal((await calculate(missing.id)).blockedItemCount, 1)
    await post(bases, { ...input, month: "2026-07-01" }, 201)
    const monthlyRun = await run("2026-07-01", "2026-07-31", monthly.id)
    const july = await calculate(monthlyRun.id)
    assert.equal(july.netTotal.toFixed(2), "25140.00")
    await post(`/runs/${monthlyRun.id}/submit`, { calculationId: july.id }, 200)
    await post(
      `/runs/${monthlyRun.id}/approve`,
      { calculationId: july.id },
      200,
      reviewer.headers,
    )
    assert.equal(await prisma.payrollStatutoryObligation.count(), 6)
    assert.equal(await prisma.payrollStatutoryClaim.count(), 12)
    const future = await run("2027-01-01", "2027-01-31", monthly.id)
    assert.equal((await calculate(future.id)).blockedItemCount, 1)
    await assert.rejects(
      db.query(
        'INSERT INTO "PayrollStatutoryClaim" ("obligationId", "slot", "componentId") VALUES ($1, 1, $2)',
        [obligation!.id, obligation!.claims[0]!.componentId],
      ),
      { code: "23505" },
    )
    await assert.rejects(
      db.query('DELETE FROM "PayrollStatutoryObligation" WHERE "id" = $1', [
        obligation!.id,
      ]),
      /immutable/,
    )
  },
)
