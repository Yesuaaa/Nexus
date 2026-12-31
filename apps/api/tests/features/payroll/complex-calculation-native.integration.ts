import assert from "node:assert/strict"
import { test } from "node:test"
import { payrollActor, payrollRequest } from "../../support/pg033-payroll.js"
import { startNativePayrollQa } from "../../support/payroll-native-qa.js"

test(
  "native two-cutoff payroll reconciles independently calculated salary, allowances and deductions",
  { timeout: 180_000 },
  async (t) => {
    const { prisma, base } = await startNativePayrollQa(t)
    const maker = await payrollActor(prisma, "complex-maker", "ADMIN")
    const reviewer = await payrollActor(prisma, "complex-reviewer", "ADMIN")
    const originalFetch = globalThis.fetch
    t.mock.method(
      globalThis,
      "fetch",
      (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
        assert.equal(new URL(String(input)).hostname, "127.0.0.1")
        return originalFetch(input, init)
      },
    )
    const post = async (
      path: string,
      body: object,
      expected = 200,
      headers = maker.headers,
    ) => {
      const result = await payrollRequest(base, headers, path, body)
      assert.equal(result.status, expected, JSON.stringify(result.json))
      return result
    }
    const employee = await prisma.employee.create({
      data: {
        employeeId: "COMPLEX-001",
        fullName: "Synthetic mid-cutoff raise",
        startDate: new Date("2026-12-01"),
      },
    })
    await post(
      `/compensation/${employee.id}/employment-periods`,
      {
        startDate: "2026-12-01",
        lastEmployedDate: null,
        reason: "Synthetic verified employment",
      },
      201,
    )
    const deductionRule = {
      basis: "MONTHLY",
      allocation: "BOTH_CUTOFFS",
      proration: "PRORATABLE",
      legalBasis: "Synthetic authorization",
      authorizationReference: "SYNTHETIC-001",
      recipient: "Synthetic recipient",
      authorizationStatus: "AUTHORIZED",
      authorizedFrom: "2026-12-01",
      authorizedThrough: null,
      allowPartial: true,
      allowCarryForward: true,
    }
    const version = (
      effectiveFrom: string,
      baseRate: string,
      amount: string,
      lineage?: { allowance: string; deduction: string },
    ) =>
      post(
        `/compensation/${employee.id}/versions`,
        {
          payType: "MONTHLY",
          baseRate,
          currency: "PHP",
          effectiveFrom,
          changeReason: "Synthetic compensation",
          components: [
            {
              type: "ALLOWANCE",
              name: "Communication",
              amount,
              allowanceBasis: "MONTHLY",
              allowanceAllocation: "BOTH_CUTOFFS",
              allowanceProration: "PRORATABLE",
              ...(lineage ? { allowanceLineageId: lineage.allowance } : {}),
            },
            {
              type: "RECURRING_DEDUCTION",
              name: "Equipment",
              amount: "600.01",
              deductionRule,
              ...(lineage ? { deductionLineageId: lineage.deduction } : {}),
            },
          ],
        },
        201,
      )
    await version("2026-12-01", "27400.00", "1750.00")
    const components = await prisma.compensationComponent.findMany({
      where: { compensation: { employeeId: employee.id } },
    })
    const allowance = components.find(
      (c) => c.type === "ALLOWANCE",
    )?.allowanceLineageId
    const deduction = components.find(
      (c) => c.type === "RECURRING_DEDUCTION",
    )?.deductionLineageId
    assert.ok(allowance && deduction)
    await version("2026-12-08", "30000.01", "2000.01", { allowance, deduction })
    const configuration = await prisma.payrollConfiguration.create({
      data: {
        frequency: "SEMI_MONTHLY",
        firstCutoffDay: 10,
        effectiveFrom: new Date("2026-12-01"),
        createdById: maker.user.id,
        changeReason: "Synthetic cutoff",
      },
    })
    // First: (13700*.7 + 15000*.3) + (875*.7 + 1000*.3) - 300 = 14702.50.
    // Second: 15000.01 + 1000.01 - 300.01 = 15700.01.
    for (const [start, end, gross, deductions, net] of [
      ["2026-12-01", "2026-12-10", "15002.50", "300.00", "14702.50"],
      ["2026-12-11", "2026-12-31", "16000.02", "300.01", "15700.01"],
    ]) {
      const period = await prisma.payrollPeriod.create({
        data: {
          configurationId: configuration.id,
          startDate: new Date(start!),
          endDate: new Date(end!),
          cutoffLabel: `Synthetic ${start}`,
          createdById: maker.user.id,
        },
      })
      const run = await prisma.payrollRun.create({
        data: { periodId: period.id, createdById: maker.user.id },
      })
      await post(`/runs/${run.id}/calculate`, {})
      const calculation = await prisma.payrollRunCalculation.findFirstOrThrow({
        where: { runId: run.id },
      })
      assert.equal(calculation.status, "COMPLETE")
      assert.equal(calculation.grossTotal.toFixed(2), gross)
      assert.equal(calculation.netTotal.toFixed(2), net)
      assert.equal(
        calculation.grossTotal.minus(calculation.netTotal).toFixed(2),
        deductions,
      )
      await post(`/runs/${run.id}/submit`, { calculationId: calculation.id })
      const approvals = await Promise.all(
        [1, 2].map(() =>
          payrollRequest(base, reviewer.headers, `/runs/${run.id}/approve`, {
            calculationId: calculation.id,
          }),
        ),
      )
      assert.deepEqual(approvals.map(({ status }) => status).sort(), [200, 409])
      assert.equal(
        (await prisma.payrollRun.findUniqueOrThrow({ where: { id: run.id } }))
          .status,
        "APPROVED",
      )
      t.diagnostic(
        `${start}: gross ${gross}, deduction ${deductions}, net ${net}; exactly one concurrent approval`,
      )
    }
  },
)
