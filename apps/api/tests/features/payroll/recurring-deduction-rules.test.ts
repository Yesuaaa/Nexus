import assert from "node:assert/strict"
import { test } from "node:test"
import {
  calculatePayrollEmployee,
  allocateRecurringDeductions,
  type PayrollEmployeeCalculationInput,
} from "../../../src/features/payroll/payroll-calculator.js"
import {
  parseDeductionRule,
  planDeductionCollections,
  type DeductionRule,
} from "../../../src/features/payroll/payroll-deduction-rules.js"
import { validateCompensationVersion } from "../../../src/features/payroll/payroll.schema.js"
import { startPgliteApp } from "../../support/pglite-app.js"
import { payrollActor, payrollRequest } from "../../support/pg033-payroll.js"

const rule: DeductionRule = {
  basis: "MONTHLY",
  allocation: "BOTH_CUTOFFS",
  proration: "PRORATABLE",
  legalBasis: "Fixture authorization basis",
  authorizationReference: "AUTH-001",
  recipient: "Fixture recipient",
  authorizationStatus: "AUTHORIZED",
  authorizedFrom: "2026-12-01",
  authorizedThrough: null,
  allowPartial: true,
  allowCarryForward: true,
}

function input(
  startDate = "2026-12-01",
  endDate = "2026-12-10",
): PayrollEmployeeCalculationInput {
  return {
    period: {
      startDate,
      endDate,
      firstCutoffDay: 10,
      frequency: "SEMI_MONTHLY",
      currency: "PHP",
    },
    employee: {
      id: "employee",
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
        components: [
          {
            id: "deduction-v1",
            name: "Fixture deduction",
            type: "RECURRING_DEDUCTION",
            amount: "600.01",
            calculationType: "FIXED",
            deductionLineageId: "fixture-deduction",
            deductionRule: rule,
          },
        ],
      },
    ],
    attendance: {
      policyMissing: false,
      expectedWorkdays: [],
      workdays: [],
      overtimeAdjustments: [],
    },
  }
}

function planned(data: PayrollEmployeeCalculationInput) {
  return calculatePayrollEmployee(data).components.find(
    ({ componentType }) => componentType === "DEDUCTION",
  )
}

test("recurring deduction allocation uses the supplied available pay", () => {
  const source = input()
  const before = allocateRecurringDeductions(source, 10000n)
  const after = allocateRecurringDeductions(source, 30000n)
  assert.equal(before.lines[0]?.amount, "100.00")
  assert.equal(before.lines[0]?.metadata.outstanding, "200.00")
  assert.equal(after.lines[0]?.amount, "300.00")
  assert.equal(after.lines[0]?.metadata.outstanding, "0.00")
  assert.equal(after.lines.length, 1)
  assert.equal(after.total, 30000n)
})

test("premium earnings increase recurring deduction affordability after mandatory amounts", () => {
  const source = input("2026-12-01", "2026-12-31")
  source.period.frequency = "MONTHLY"
  source.compensationVersions[0]!.components[0]!.amount = "28000.00"
  const withoutPremium = allocateRecurringDeductions(source, 2707745n)
  const withPremium = allocateRecurringDeductions(source, 2832745n)
  assert.equal(withoutPremium.lines[0]?.amount, "27077.45")
  assert.equal(withoutPremium.lines[0]?.metadata.outstanding, "922.55")
  assert.equal(withPremium.lines[0]?.amount, "28000.00")
  assert.equal(withPremium.lines[0]?.metadata.outstanding, "0.00")
})

test("deduction rules split an odd centavo across full cutoffs and prorate a shortened cutoff", () => {
  const first = input()
  const result = calculatePayrollEmployee(first)
  assert.equal(result.status, "CALCULATED")
  assert.equal(planned(first)?.metadata.scheduled, "300.00")
  assert.equal(
    planned(input("2026-12-11", "2026-12-31"))?.metadata.scheduled,
    "300.01",
  )
  assert.equal(planned(input("2026-12-08"))?.metadata.scheduled, "90.00")
  first.compensationVersions[0]!.components[0]!.deductionRule = {
    ...rule,
    basis: "PER_CUTOFF",
  }
  assert.equal(planned(first)?.metadata.scheduled, "600.01")
  first.period.frequency = "MONTHLY"
  first.period.endDate = "2026-12-31"
  assert.ok(
    calculatePayrollEmployee(first).blocks.some(
      ({ code }) => code === "DEDUCTION_SCHEDULE_INCOMPATIBLE",
    ),
  )
})

test("deduction version changes aggregate before rounding and revoked authorization blocks", () => {
  const data = input()
  const version = data.compensationVersions[0]!
  version.effectiveTo = "2026-12-07"
  data.compensationVersions.push({
    ...version,
    id: "v2",
    effectiveFrom: "2026-12-08",
    effectiveTo: null,
    components: [
      { ...version.components[0]!, id: "deduction-v2", amount: "1000.00" },
    ],
  })
  assert.equal(planned(data)?.metadata.scheduled, "360.00")
  data.compensationVersions[1]!.components[0]!.deductionRule = {
    ...rule,
    authorizationStatus: "REVOKED",
  }
  assert.ok(
    calculatePayrollEmployee(data).blocks.some(
      ({ code }) => code === "DEDUCTION_AUTHORIZATION_REQUIRED",
    ),
  )
  assert.equal(planned(data), undefined)
})

test("a shortfall preserves scheduled, proposed and outstanding without prioritizing competing deductions", () => {
  const deduction = {
    scheduled: 150000n,
    allowPartial: true,
    allowCarryForward: true,
  }
  assert.deepEqual(planDeductionCollections(100000n, [deduction]), [
    {
      scheduled: 150000n,
      collected: 100000n,
      outstanding: 50000n,
      carryForwardEligible: true,
    },
  ])
  assert.equal(
    planDeductionCollections(100000n, [
      { ...deduction, allowPartial: false },
    ])[0]?.collected,
    0n,
  )
  const withoutCarryForward = planDeductionCollections(100000n, [
    { ...deduction, allowCarryForward: false },
  ])[0]
  assert.equal(withoutCarryForward?.outstanding, 50000n)
  assert.equal(withoutCarryForward?.carryForwardEligible, false)
  assert.deepEqual(
    planDeductionCollections(200000n, [deduction, deduction]).map(
      ({ collected }) => collected,
    ),
    [0n, 0n],
  )
})

test("authorized shortfalls preserve a zero net and skipped installments retain the full balance", () => {
  const data = input()
  const version = data.compensationVersions[0]!
  version.baseRate = "2000.00"
  const component = version.components[0]!
  component.amount = "1500.00"
  component.deductionRule = { ...rule, basis: "PER_CUTOFF" }
  const partial = calculatePayrollEmployee(data)
  assert.equal(partial.netAmount, "0.00")
  assert.equal(planned(data)?.amount, "1000.00")
  assert.equal(planned(data)?.metadata.outstanding, "500.00")
  component.deductionRule = {
    ...rule,
    basis: "PER_CUTOFF",
    allowPartial: false,
  }
  const skipped = calculatePayrollEmployee(data)
  assert.equal(skipped.netAmount, "1000.00")
  assert.equal(planned(data)?.amount, "0.00")
  assert.equal(planned(data)?.metadata.outstanding, "1500.00")
})

test("deduction authorization is explicit and cannot be applied to an allowance", () => {
  assert.deepEqual(parseDeductionRule(rule), rule)
  assert.equal(
    parseDeductionRule({ ...rule, authorizedThrough: "2026-11-30" }),
    null,
  )
  assert.equal(parseDeductionRule({ ...rule, legalBasis: " " }), null)
  const body = {
    payType: "MONTHLY",
    baseRate: "27400.00",
    currency: "PHP",
    effectiveFrom: "2026-12-01",
    changeReason: "Fixture rule",
    components: [
      {
        type: "RECURRING_DEDUCTION",
        name: "Fixture",
        amount: "600.00",
        deductionRule: rule,
      },
    ],
  }
  assert.ok("value" in validateCompensationVersion(body))
  body.components[0]!.type = "ALLOWANCE"
  assert.ok("error" in validateCompensationVersion(body))
})

for (const partial of [false, true])
  test(
    `confirmed ${partial ? "partial" : "full"} carry-forward reserves prior balance and verifies collection and reversal`,
    { timeout: 120_000 },
    async (t) => {
      const { prisma, base } = await startPgliteApp(t)
      const admin = await payrollActor(prisma, "carry-preparer", "ADMIN")
      const reviewer = await payrollActor(prisma, "carry-reviewer", "ADMIN")
      const staff = await payrollActor(prisma, "carry-staff", "STAFF")
      const employee = await prisma.employee.create({
        data: {
          employeeId: "CARRY-001",
          fullName: "Synthetic carry employee",
          startDate: new Date("2025-12-01"),
        },
      })
      async function post(
        path: string,
        body: object,
        expected = 200,
        headers = admin.headers,
      ) {
        const result = await payrollRequest(base, headers, path, body)
        assert.equal(result.status, expected, JSON.stringify(result.json))
      }
      await post(
        `/compensation/${employee.id}/employment-periods`,
        {
          startDate: "2025-12-01",
          lastEmployedDate: null,
          reason: "Synthetic verified employment",
        },
        201,
      )
      await post(
        `/compensation/${employee.id}/versions`,
        {
          payType: "MONTHLY",
          baseRate: "2000.00",
          currency: "PHP",
          effectiveFrom: "2025-12-01",
          changeReason: "Synthetic recurring deduction",
          components: [
            {
              type: "RECURRING_DEDUCTION",
              name: "Equipment",
              amount: "1500.00",
              deductionRule: {
                ...rule,
                authorizedFrom: "2025-12-01",
                basis: "PER_CUTOFF",
                allocation: "FIRST_CUTOFF_ONLY",
              },
            },
          ],
        },
        201,
      )
      const schedule = await prisma.payrollConfiguration.create({
        data: {
          frequency: "SEMI_MONTHLY",
          firstCutoffDay: 10,
          effectiveFrom: new Date("2025-12-01"),
          createdById: admin.user.id,
          changeReason: "Synthetic payroll",
        },
      })
      async function createRun(start: string, end: string) {
        const period = await prisma.payrollPeriod.create({
          data: {
            configurationId: schedule.id,
            startDate: new Date(start),
            endDate: new Date(end),
            cutoffLabel: start,
            createdById: admin.user.id,
          },
        })
        return prisma.payrollRun.create({
          data: { periodId: period.id, createdById: admin.user.id },
        })
      }
      async function calculate(runId: string) {
        await post(`/runs/${runId}/calculate`, {})
        return prisma.payrollRunCalculation.findFirstOrThrow({
          where: { runId },
          orderBy: { revision: "desc" },
          include: { items: true },
        })
      }
      async function approve(runId: string, calculationId: string) {
        await post(`/runs/${runId}/submit`, { calculationId })
        await post(
          `/runs/${runId}/approve`,
          { calculationId },
          200,
          reviewer.headers,
        )
      }
      const source = await createRun("2025-12-01", "2025-12-10")
      const initial = await calculate(source.id)
      assert.equal(initial.netTotal.toFixed(2), "0.00")
      await approve(source.id, initial.id)
      const original =
        await prisma.payrollDeductionInstallment.findFirstOrThrow()
      assert.equal(original.approved.toFixed(2), "1000.00")
      const sourcePath = `/runs/${source.id}/reconciliation/deductions`
      const requestPath = sourcePath + "/carry-forward"
      const evidence = {
        kind: "COLLECTION",
        paymentDate: "2026-02-01",
        evidence: "Synthetic withholding evidence",
        reason: "Verified fixture withholding",
        confirmedLive: true,
      }
      await post(
        sourcePath,
        {
          ...evidence,
          reference: "carry-original",
          installmentId: original.id,
          amount: "1000.00",
        },
        201,
      )
      const first = await createRun("2025-12-11", "2025-12-31")
      const second = await createRun("2026-01-11", "2026-01-31")
      const drafts = new Map([
        [first.id, await calculate(first.id)],
        [second.id, await calculate(second.id)],
      ])
      const allocation = {
        installmentId: original.id,
        amount: partial ? "300.00" : "500.00",
        confirmed: true,
        reason: "Verified continuing authorization",
      }
      await post(
        requestPath,
        { ...allocation, targetRunId: first.id },
        403,
        staff.headers,
      )
      const targets = await payrollRequest(
        base,
        admin.headers,
        requestPath + "?installmentId=" + original.id,
      )
      assert.equal(targets.status, 200, JSON.stringify(targets.json))
      assert.equal((targets.json as { rows: unknown[] }).rows.length, 2)
      if (partial) {
        const sourceSlot = await prisma.payrollDeductionSlot.findFirstOrThrow({
          where: { installmentId: original.id },
        })
        for (const scenario of [
          {
            month: "02",
            rate: "500.00",
            status: "AUTHORIZED",
            allowed: true,
            error: /exceeds available net pay/,
          },
          {
            month: "03",
            rate: "2000.00",
            status: "REVOKED",
            allowed: true,
            error: /Current authorization does not permit/,
          },
          {
            month: "04",
            rate: "2000.00",
            status: "AUTHORIZED",
            allowed: false,
            error: /Current authorization does not permit/,
          },
        ]) {
          const month = "2026-" + scenario.month
          await post(
            `/compensation/${employee.id}/versions`,
            {
              payType: "MONTHLY",
              baseRate: scenario.rate,
              currency: "PHP",
              effectiveFrom: month + "-01",
              changeReason: "Synthetic carry-forward policy case",
              components: [
                {
                  type: "RECURRING_DEDUCTION",
                  name: "Equipment",
                  amount: "1500.00",
                  deductionLineageId: sourceSlot.lineageId,
                  deductionRule: {
                    ...rule,
                    authorizedFrom: "2025-12-01",
                    basis: "PER_CUTOFF",
                    allocation: "FIRST_CUTOFF_ONLY",
                    authorizationStatus: scenario.status,
                    allowCarryForward: scenario.allowed,
                  },
                },
              ],
            },
            201,
          )
          const end =
            scenario.month === "02"
              ? "28"
              : scenario.month === "03"
                ? "31"
                : "30"
          const target = await createRun(month + "-11", month + "-" + end)
          await calculate(target.id)
          const denied = await payrollRequest(
            base,
            admin.headers,
            requestPath,
            { ...allocation, targetRunId: target.id },
          )
          assert.equal(denied.status, 409, JSON.stringify(denied.json))
          assert.match(JSON.stringify(denied.json), scenario.error)
        }
      }
      const races = await Promise.all(
        [first.id, second.id].map((targetRunId) =>
          payrollRequest(base, admin.headers, requestPath, {
            ...allocation,
            targetRunId,
          }),
        ),
      )
      assert.deepEqual(races.map(({ status }) => status).sort(), [201, 409])
      const winner = races[0]?.status === 201 ? first : second
      const other = winner.id === first.id ? second : first
      await post(
        `/runs/${winner.id}/submit`,
        { calculationId: drafts.get(winner.id)!.id },
        409,
      )
      await post(
        requestPath,
        { ...allocation, amount: "1.00", targetRunId: winner.id },
        409,
      )
      const rejectedRevision = await calculate(winner.id)
      await post(`/runs/${winner.id}/submit`, {
        calculationId: rejectedRevision.id,
      })
      await post(
        `/runs/${winner.id}/reject`,
        {
          calculationId: rejectedRevision.id,
          reason: "Synthetic rejection releases the reservation",
        },
        200,
        reviewer.headers,
      )
      const released =
        await prisma.payrollDeductionCarryForward.findFirstOrThrow({
          where: { targetRunId: winner.id, releasedAt: { not: null } },
          include: { applied: true },
        })
      assert.equal(released.applied, null)
      assert.equal((await calculate(winner.id)).netTotal.toFixed(2), "1000.00")
      await post(requestPath, { ...allocation, targetRunId: winner.id }, 201)
      const winningRevision = await calculate(winner.id)
      assert.equal(
        winningRevision.netTotal.toFixed(2),
        partial ? "700.00" : "500.00",
      )
      await approve(winner.id, winningRevision.id)
      async function balance(expected: string) {
        const result = await payrollRequest(base, admin.headers, sourcePath)
        assert.equal(result.status, 200)
        assert.equal(
          (result.json as { rows: { outstanding: string }[] }).rows[0]
            ?.outstanding,
          expected,
        )
      }
      await balance("500")
      async function settle(
        runId: string,
        revision: typeof winningRevision,
        amount: string,
      ) {
        const path = `/runs/${runId}/reconciliation`
        await post(
          path + "/verified-settlements",
          {
            itemId: revision.items[0]!.id,
            amount: revision.netTotal.toFixed(2),
            paymentDate: evidence.paymentDate,
            reference: runId + "-salary",
            evidence: evidence.evidence,
            reason: evidence.reason,
            method: "BANK_TRANSFER",
            confirmedLive: true,
          },
          201,
        )
        const salary = await prisma.payrollVerifiedSettlement.findUniqueOrThrow(
          {
            where: { reference: runId + "-salary" },
          },
        )
        const reservation =
          await prisma.payrollDeductionCarryForward.findFirstOrThrow({
            where: { targetRunId: runId, releasedAt: null },
            include: { applied: true },
          })
        await post(
          path + "/deductions",
          {
            ...evidence,
            reference: runId + "-withholding",
            installmentId: reservation.applied?.id,
            settlementId: salary.id,
            amount,
          },
          201,
        )
        return prisma.payrollDeductionEvidence.findUniqueOrThrow({
          where: { reference: runId + "-withholding" },
        })
      }
      const collection = await settle(
        winner.id,
        winningRevision,
        allocation.amount,
      )
      if (partial) {
        await balance("200")
        await post(
          requestPath,
          { ...allocation, amount: "200.00", targetRunId: other.id },
          201,
        )
        const remainingRevision = await calculate(other.id)
        await approve(other.id, remainingRevision.id)
        await settle(other.id, remainingRevision, "200.00")
      }
      await balance("0")
      const reversal = {
        ...evidence,
        reference: "carry-reversal",
        installmentId: collection.installmentId,
        reversesId: collection.id,
        amount: allocation.amount,
      }
      await post(`/runs/${winner.id}/reconciliation/deductions`, reversal, 201)
      await post(
        `/runs/${winner.id}/reconciliation/deductions`,
        { ...reversal, reference: "carry-reversal-repeat" },
        409,
      )
      await balance(partial ? "300" : "500")
      assert.equal(
        await prisma.payrollDeductionCarryForward.count(),
        partial ? 3 : 2,
      )
      assert.equal(
        (
          await prisma.payrollRunCalculation.findUniqueOrThrow({
            where: { id: initial.id },
          })
        ).netTotal.toFixed(2),
        "0.00",
      )
    },
  )

test(
  "deduction approval reserves one installment and verified evidence supports collection, remittance and reversal",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, db, base } = await startPgliteApp(t)
    const admin = await payrollActor(prisma, "deduction-admin", "ADMIN")
    const reviewer = await payrollActor(prisma, "deduction-reviewer", "ADMIN")
    const reader = await payrollActor(prisma, "deduction-reader", "SUPERADMIN")
    const staff = await payrollActor(prisma, "deduction-staff", "STAFF")
    const client = await payrollActor(prisma, "deduction-client", "USER")
    const employee = await prisma.employee.create({
      data: {
        employeeId: "DEDUCTION-001",
        fullName: "Synthetic employee",
        startDate: new Date("2026-12-01"),
      },
    })
    const request = (path: string, body: object) =>
      payrollRequest(base, admin.headers, path, body)
    const employment = await request(
      `/compensation/${employee.id}/employment-periods`,
      {
        startDate: "2026-12-01",
        lastEmployedDate: null,
        reason: "Synthetic payroll test",
      },
    )
    assert.equal(employment.status, 201, JSON.stringify(employment.json))
    const configure = (effectiveFrom: string, deductionLineageId?: string) =>
      request(`/compensation/${employee.id}/versions`, {
        effectiveFrom,
        payType: "MONTHLY",
        baseRate: "27400.00",
        currency: "PHP",
        changeReason: "Synthetic compensation test",
        components: [
          {
            type: "RECURRING_DEDUCTION",
            name: "Test deduction",
            amount: "600.01",
            deductionRule: rule,
            deductionLineageId,
          },
        ],
      })
    const first = await configure("2026-12-01")
    assert.equal(first.status, 201, JSON.stringify(first.json))
    const component = await prisma.compensationComponent.findFirstOrThrow({
      where: { compensation: { employeeId: employee.id } },
    })
    assert.ok(component.deductionLineageId)
    const second = await configure("2026-12-08", component.deductionLineageId)
    assert.equal(second.status, 201, JSON.stringify(second.json))
    assert.equal(
      await prisma.compensationComponent.count({
        where: { deductionLineageId: component.deductionLineageId },
      }),
      2,
    )
    const schedule = await prisma.payrollConfiguration.create({
      data: {
        frequency: "SEMI_MONTHLY",
        firstCutoffDay: 10,
        effectiveFrom: new Date("2026-12-01"),
        createdById: admin.user.id,
        changeReason: "Synthetic payroll test",
      },
    })
    const period = await prisma.payrollPeriod.create({
      data: {
        configurationId: schedule.id,
        startDate: new Date("2026-12-01"),
        endDate: new Date("2026-12-10"),
        cutoffLabel: "December first",
        createdById: admin.user.id,
      },
    })
    const run = await prisma.payrollRun.create({
      data: { periodId: period.id, createdById: admin.user.id },
    })
    const calculated = await request(`/runs/${run.id}/calculate`, {})
    assert.equal(calculated.status, 200, JSON.stringify(calculated.json))
    const revision = await prisma.payrollRunCalculation.findFirstOrThrow({
      where: { runId: run.id },
      include: { items: { include: { components: true } } },
    })
    assert.equal(revision.reviewItemCount, 0)
    const deduction = revision.items[0]?.components.find(
      ({ componentType }) => componentType === "DEDUCTION",
    )
    assert.equal(deduction?.amount?.toFixed(2), "300.00")
    assert.equal(await prisma.payrollDeductionInstallment.count(), 0)
    const submission = await request(`/runs/${run.id}/submit`, {
      calculationId: revision.id,
    })
    assert.equal(submission.status, 200, JSON.stringify(submission.json))
    assert.equal(await prisma.payrollDeductionInstallment.count(), 0)
    const approvals = await Promise.all(
      [1, 2].map(() =>
        payrollRequest(base, reviewer.headers, `/runs/${run.id}/approve`, {
          calculationId: revision.id,
        }),
      ),
    )
    assert.deepEqual(approvals.map(({ status }) => status).sort(), [200, 409])
    const installment =
      await prisma.payrollDeductionInstallment.findFirstOrThrow({
        include: { slots: true, evidence: true },
      })
    assert.equal(installment.componentId, deduction?.id)
    assert.equal(installment.approved.toFixed(2), "300.00")
    assert.equal(installment.evidence.length, 0)
    assert.equal(installment.slots.length, 1)
    const reconciliation = `/runs/${run.id}/reconciliation`
    const event = {
      installmentId: installment.id,
      kind: "COLLECTION",
      amount: "175.00",
      paymentDate: "2026-12-01",
      reference: "deduction-collection",
      evidence: "Synthetic payroll statement",
      reason: "Verify synthetic withholding",
      confirmedLive: true,
    }
    assert.equal(
      (await request(reconciliation + "/deductions", event)).status,
      409,
    )
    assert.equal(
      (
        await payrollRequest(
          base,
          reader.headers,
          reconciliation + "/deductions",
        )
      ).status,
      200,
    )
    for (const user of [reader, staff, client]) {
      assert.equal(
        (
          await payrollRequest(
            base,
            user.headers,
            reconciliation + "/deductions",
            event,
          )
        ).status,
        403,
      )
    }
    const item = revision.items[0]!
    const salary = await request(reconciliation + "/verified-settlements", {
      itemId: item.id,
      amount: item.netAmount?.toFixed(2),
      paymentDate: event.paymentDate,
      reference: "salary-payment",
      evidence: "Synthetic payment",
      reason: "Verify synthetic salary",
      method: "BANK_TRANSFER",
      confirmedLive: true,
    })
    assert.equal(salary.status, 201, JSON.stringify(salary.json))
    const settlement = await prisma.payrollVerifiedSettlement.findFirstOrThrow({
      where: { reference: "salary-payment" },
    })
    const collection = await request(reconciliation + "/deductions", {
      ...event,
      settlementId: settlement.id,
    })
    assert.equal(collection.status, 201, JSON.stringify(collection.json))
    assert.equal(
      (
        await request(reconciliation + "/deductions", {
          ...event,
          settlementId: settlement.id,
        })
      ).status,
      409,
    )
    const original = await prisma.payrollDeductionEvidence.findFirstOrThrow()
    const balances = await payrollRequest(
      base,
      admin.headers,
      reconciliation + "/deductions",
    )
    assert.equal(
      (balances.json as { rows: { collected: string; outstanding: string }[] })
        .rows[0]?.collected,
      "175",
    )
    assert.equal(
      (balances.json as { rows: { collected: string; outstanding: string }[] })
        .rows[0]?.outstanding,
      "125",
    )
    const details = await payrollRequest(
      base,
      admin.headers,
      `/runs/${run.id}/items?calculationId=${revision.id}`,
    )
    assert.equal(details.status, 200)
    assert.ok(
      (
        details.json as {
          rows: {
            components: {
              deduction?: { collected: string; outstanding: string }
            }[]
          }[]
        }
      ).rows[0]?.components.some(
        ({ deduction }) =>
          deduction?.collected === "175.00" &&
          deduction.outstanding === "125.00",
      ),
    )
    const remit = {
      ...event,
      kind: "REMITTANCE",
      amount: "100.00",
      reference: "recipient-remittance",
    }
    assert.equal(
      (await request(reconciliation + "/deductions", remit)).status,
      201,
    )
    const reversal = {
      ...event,
      reference: "reverse-collection",
      reversesId: original.id,
    }
    assert.equal(
      (await request(reconciliation + "/deductions", reversal)).status,
      409,
    )
    const remittance = await prisma.payrollDeductionEvidence.findUniqueOrThrow({
      where: { reference: remit.reference },
    })
    assert.equal(
      (
        await request(reconciliation + "/deductions", {
          ...remit,
          reference: "reverse-remittance",
          reversesId: remittance.id,
        })
      ).status,
      201,
    )
    assert.equal(
      (await request(reconciliation + "/deductions", reversal)).status,
      201,
    )
    assert.equal(
      (
        await request(reconciliation + "/deductions", {
          ...reversal,
          reference: "duplicate-reversal",
        })
      ).status,
      409,
    )
    const restored = await payrollRequest(
      base,
      admin.headers,
      reconciliation + "/deductions",
    )
    assert.equal(
      (restored.json as { rows: { outstanding: string }[] }).rows[0]
        ?.outstanding,
      "300",
    )
    assert.equal(await prisma.payrollDeductionEvidence.count(), 4)
    await assert.rejects(
      db.query(
        `UPDATE "CompensationComponent" SET "type" = 'ALLOWANCE' WHERE "id" = $1`,
        [component.id],
      ),
      { code: "23514", constraint: "deduction_rule_complete" },
    )
  },
)
