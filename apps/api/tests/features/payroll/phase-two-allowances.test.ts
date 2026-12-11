import assert from "node:assert/strict"
import { test } from "node:test"
import {
  calculatePayrollEmployee,
  type PayrollEmployeeCalculationInput,
} from "../../../src/features/payroll/payroll-calculator.js"
import { startPgliteApp } from "../../support/pglite-app.js"
import { payrollActor, payrollRequest } from "../../support/pg033-payroll.js"

const lineage = "356468bb-47f4-43c2-90e2-77f21a02de95"
const component = {
  id: "allowance-1",
  name: "Communication",
  type: "ALLOWANCE",
  calculationType: "FIXED",
  amount: "1750.00",
  allowanceBasis: "MONTHLY",
  allowanceAllocation: "BOTH_CUTOFFS",
  allowanceProration: "PRORATABLE",
  allowanceLineageId: lineage,
} as const
const base: PayrollEmployeeCalculationInput = {
  period: {
    startDate: "2026-12-01",
    endDate: "2026-12-10",
    firstCutoffDay: 10,
    frequency: "SEMI_MONTHLY",
    currency: "PHP",
  },
  employee: {
    id: "staff-1",
    employeeNumber: "1",
    fullName: "Fixture employee",
    status: "ACTIVE",
    employmentType: "FULL_TIME",
    startDate: "2026-12-01",
    employmentPeriods: [
      {
        id: "employment",
        startDate: "2026-12-01",
        lastEmployedDate: null,
        verified: true,
      },
    ],
  },
  compensationVersions: [
    {
      id: "v1",
      payType: "MONTHLY",
      baseRate: "27400.00",
      currency: "PHP",
      effectiveFrom: "2026-12-01",
      effectiveTo: null,
      components: [component],
    },
  ],
  attendance: {
    policyMissing: false,
    expectedWorkdays: [],
    workdays: [],
    overtimeAdjustments: [],
  },
}
const allowance = (input: PayrollEmployeeCalculationInput) =>
  calculatePayrollEmployee(input).components.filter(
    ({ componentType }) => componentType === "ALLOWANCE",
  )

test("classified allowances allocate by schedule, actual dates and effective rates", () => {
  assert.equal(allowance(base)[0]?.amount, "875.00")
  assert.equal(
    allowance({
      ...base,
      period: { ...base.period, startDate: "2026-12-08" },
    })[0]?.amount,
    "262.50",
  )
  const copy = structuredClone(base)
  copy.compensationVersions[0]!.components[0]!.amount = "1750.01"
  assert.equal(allowance(copy)[0]?.amount, "875.00")
  assert.equal(
    allowance({
      ...copy,
      period: {
        ...copy.period,
        startDate: "2026-12-11",
        endDate: "2026-12-31",
      },
    })[0]?.amount,
    "875.01",
  )
  const revised = structuredClone(base)
  revised.compensationVersions[0]!.effectiveTo = "2026-12-07"
  revised.compensationVersions.push({
    ...revised.compensationVersions[0]!,
    id: "v2",
    effectiveFrom: "2026-12-08",
    effectiveTo: null,
    components: [{ ...component, id: "allowance-2", amount: "2000.00" }],
  })
  assert.deepEqual(
    allowance(revised).map(({ amount }) => amount),
    ["912.50"],
  )
  const perCutoff = structuredClone(base)
  perCutoff.compensationVersions[0]!.components[0]!.allowanceBasis =
    "PER_CUTOFF"
  assert.equal(
    allowance({
      ...perCutoff,
      period: { ...perCutoff.period, startDate: "2026-12-08" },
    })[0]?.amount,
    "525.00",
  )
  assert.ok(
    calculatePayrollEmployee({
      ...perCutoff,
      period: {
        ...perCutoff.period,
        frequency: "MONTHLY",
        endDate: "2026-12-31",
      },
    }).blocks.some(({ code }) => code === "ALLOWANCE_MONTHLY_INCOMPATIBLE"),
  )
})

test("a salary-only compensation revision preserves the odd-cent allowance split", () => {
  const input = structuredClone(base)
  const firstVersion = input.compensationVersions[0]!
  firstVersion.effectiveTo = "2026-12-07"
  firstVersion.components[0]!.amount = "1750.01"
  input.compensationVersions.push({
    ...firstVersion,
    id: "v2",
    baseRate: "30000.00",
    effectiveFrom: "2026-12-08",
    effectiveTo: null,
    components: [{ ...firstVersion.components[0]!, id: "allowance-2" }],
  })
  assert.deepEqual(
    allowance(input).map(({ amount }) => amount),
    ["875.00"],
  )
  assert.deepEqual(
    allowance({
      ...input,
      period: {
        ...input.period,
        startDate: "2026-12-11",
        endDate: "2026-12-31",
      },
    }).map(({ amount }) => amount),
    ["875.01"],
  )
})

test("non-proratable Monthly allowance belongs to the generated period containing the entitlement", () => {
  const input = structuredClone(base)
  input.compensationVersions[0]!.components[0]!.allowanceProration =
    "NON_PRORATABLE"
  input.period = {
    ...input.period,
    frequency: "MONTHLY",
    endDate: "2026-12-07",
    allowancePeriodId: "first",
    allowanceWindows: [
      { id: "first", startDate: "2026-12-01", endDate: "2026-12-07" },
      { id: "second", startDate: "2026-12-08", endDate: "2026-12-31" },
    ],
  }
  assert.equal(allowance(input)[0]?.amount, "1750.00")
  assert.deepEqual(
    allowance({
      ...input,
      period: {
        ...input.period,
        startDate: "2026-12-08",
        endDate: "2026-12-31",
        allowancePeriodId: "second",
      },
    }),
    [],
  )
  assert.ok(
    calculatePayrollEmployee({
      ...input,
      period: { ...input.period, allowanceWindows: [] },
    }).blocks.some(
      ({ code }) => code === "ALLOWANCE_ENTITLEMENT_OWNER_INVALID",
    ),
  )
  assert.ok(
    calculatePayrollEmployee({
      ...input,
      period: {
        ...input.period,
        allowanceWindows: [
          ...input.period.allowanceWindows!,
          { id: "overlap", startDate: "2026-12-01", endDate: "2026-12-31" },
        ],
      },
    }).blocks.some(
      ({ code }) => code === "ALLOWANCE_ENTITLEMENT_OWNER_INVALID",
    ),
  )
})

for (const scenario of ["approval", "stale", "benefit release"] as const) {
  const stale = scenario === "stale"
  const overlapsBenefitRelease = scenario === "benefit release"
  test(
    overlapsBenefitRelease
      ? "a regular monthly allowance calculates, submits and approves alongside a December benefit release"
      : stale
        ? "approval rejects changed employment when the revision omitted the allowance"
        : "approval records the allowance entitlement once and PostgreSQL rejects duplicate claims",
    { timeout: 120_000 },
    async (t) => {
      const { prisma, base: origin } = await startPgliteApp(t)
      const preparer = await payrollActor(prisma, "phase-two-preparer", "ADMIN")
      const reviewer = await payrollActor(prisma, "phase-two-reviewer", "ADMIN")
      const employee = await prisma.employee.create({
        data: {
          employeeId: "phase-two-employee",
          fullName: "Payroll fixture",
          startDate: new Date("2026-12-01"),
        },
      })
      const request = (
        path: string,
        body: object,
        headers = preparer.headers,
      ) => payrollRequest(origin, headers, path, body)
      assert.equal(
        (
          await request(`/compensation/${employee.id}/employment-periods`, {
            startDate: stale ? "2026-12-08" : "2026-12-01",
            lastEmployedDate: null,
            reason: "Verified fixture employment",
          })
        ).status,
        201,
      )
      const createVersion = (effectiveFrom: string, rules: object | null) =>
        request(`/compensation/${employee.id}/versions`, {
          payType: "MONTHLY",
          baseRate: "27400.00",
          currency: "PHP",
          effectiveFrom,
          changeReason: "Fixture classification",
          components: rules
            ? [
                {
                  type: "ALLOWANCE",
                  name: "Communication",
                  amount: "1750.00",
                  ...rules,
                },
              ]
            : [],
        })
      const classified = await createVersion("2026-12-01", {
        allowanceBasis: "MONTHLY",
        allowanceAllocation: "BOTH_CUTOFFS",
        allowanceProration: "NON_PRORATABLE",
      })
      assert.equal(classified.status, 201, JSON.stringify(classified.json))
      const first = await prisma.compensationComponent.findFirstOrThrow({
        where: { compensation: { employeeId: employee.id } },
      })
      assert.ok(first.allowanceLineageId)
      const carried = await createVersion(
        stale ? "2026-12-08" : "2026-12-07",
        stale
          ? null
          : {
              allowanceBasis: "MONTHLY",
              allowanceAllocation: "BOTH_CUTOFFS",
              allowanceProration: "NON_PRORATABLE",
              allowanceLineageId: first.allowanceLineageId,
            },
      )
      assert.equal(carried.status, 201, JSON.stringify(carried.json))
      const configuration = await prisma.payrollConfiguration.create({
        data: {
          frequency: overlapsBenefitRelease ? "MONTHLY" : "SEMI_MONTHLY",
          firstCutoffDay: overlapsBenefitRelease ? null : 10,
          effectiveFrom: new Date("2026-12-01"),
          createdById: preparer.user.id,
          changeReason: "Calculator fixture",
        },
      })
      const period = await prisma.payrollPeriod.create({
        data: {
          configurationId: configuration.id,
          startDate: new Date("2026-12-01"),
          endDate: new Date(
            overlapsBenefitRelease ? "2026-12-31" : "2026-12-10",
          ),
          cutoffLabel: "December first",
          createdById: preparer.user.id,
        },
      })
      const run = await prisma.payrollRun.create({
        data: { periodId: period.id, createdById: preparer.user.id },
      })
      if (overlapsBenefitRelease) {
        // A benefit-only release overlaps the regular allowance entitlement
        // date, but cannot own a recurring allowance.
        await prisma.payrollPeriod.create({
          data: {
            configurationId: configuration.id,
            startDate: new Date("2026-12-01"),
            endDate: new Date("2026-12-09"),
            cutoffLabel: "December benefit release",
            isBenefitRelease: true,
            createdById: preparer.user.id,
            run: { create: { createdById: preparer.user.id } },
          },
        })
      }
      const calculated = await request(`/runs/${run.id}/calculate`, {})
      assert.equal(calculated.status, 200, JSON.stringify(calculated.json))
      const calculation = await prisma.payrollRunCalculation.findFirstOrThrow({
        where: { runId: run.id },
        include: { items: { include: { components: true } } },
      })
      assert.equal(calculation.status, "COMPLETE")
      assert.equal(
        calculation.grossTotal.toFixed(2),
        stale ? "4110.00" : overlapsBenefitRelease ? "29150.00" : "14575.00",
      )
      assert.deepEqual(
        calculation.items[0]?.components
          .filter(({ componentType }) => componentType === "ALLOWANCE")
          .map(({ amount }) => amount?.toFixed(2)),
        stale ? [] : [overlapsBenefitRelease ? "1750.00" : "875.00"],
      )
      assert.equal(
        (
          await request(`/runs/${run.id}/submit`, {
            calculationId: calculation.id,
          })
        ).status,
        200,
      )
      if (stale) {
        const employment = await request(
          `/compensation/${employee.id}/employment-periods`,
          {
            startDate: "2026-12-01",
            lastEmployedDate: "2026-12-07",
            separationReason: "End of earlier employment period",
            reason: "Verified earlier employment after submission",
          },
        )
        assert.equal(employment.status, 201, JSON.stringify(employment.json))
        const approval = await request(
          `/runs/${run.id}/approve`,
          { calculationId: calculation.id },
          reviewer.headers,
        )
        assert.equal(approval.status, 409, JSON.stringify(approval.json))
        assert.match(
          JSON.stringify(approval.json),
          /Allowance or employment evidence changed/,
        )
        assert.equal(
          (await prisma.payrollRun.findUniqueOrThrow({ where: { id: run.id } }))
            .status,
          "PENDING_APPROVAL",
        )
        assert.equal(await prisma.payrollAllowanceClaim.count(), 0)
        return
      }
      const approvals = await Promise.all(
        [1, 2].map(() =>
          request(
            `/runs/${run.id}/approve`,
            { calculationId: calculation.id },
            reviewer.headers,
          ),
        ),
      )
      assert.deepEqual(approvals.map(({ status }) => status).sort(), [200, 409])
      const claims = await prisma.payrollAllowanceClaim.findMany({
        where: { calculationId: calculation.id },
        orderBy: { slot: "asc" },
      })
      assert.deepEqual(
        claims.map(({ slot }) => slot),
        overlapsBenefitRelease ? [1, 2] : [1],
      )
      assert.equal(await prisma.payrollAllowanceClaim.count(), claims.length)
      await assert.rejects(
        prisma.payrollAllowanceClaim.create({ data: claims[0]! }),
        {
          code: "P2002",
        },
      )
      await assert.rejects(
        prisma.payrollAllowanceClaim.deleteMany({
          where: { calculationId: calculation.id },
        }),
      )
      assert.equal(await prisma.payrollAllowanceClaim.count(), claims.length)
    },
  )
}
