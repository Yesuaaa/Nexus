import assert from "node:assert/strict"
import { test } from "node:test"
import { validateEmployeeLoan } from "../../../src/features/payroll/payroll-employee-loans.js"
import { startPgliteApp } from "../../support/pglite-app.js"
import { payrollActor, payrollRequest } from "../../support/pg033-payroll.js"

const agreement = {
  kind: "COMPANY_ISSUED",
  lender: "Synthetic employer",
  reference: "LOAN-001",
  agreementReference: "AGR-001",
  authorizationReference: "AUTH-001",
  authorizedFrom: "2025-12-01",
  authorizedThrough: "2026-01-31",
  principal: "1500.00",
  contractualInterest: "0.00",
  allowPartial: true,
  installments: [{ dueDate: "2025-12-10", amount: "1500.00" }],
}

test("loan terms require an explicit reconciled schedule and payroll authorization", () => {
  assert.equal(
    validateEmployeeLoan(agreement).installments[0]?.amount.toFixed(2),
    "1500.00",
  )
  assert.throws(
    () => validateEmployeeLoan({ ...agreement, contractualInterest: "1.00" }),
    /schedule must match/,
  )
  assert.throws(
    () => validateEmployeeLoan({ ...agreement, authorizationReference: "" }),
    /authorization reference/,
  )
  assert.throws(
    () =>
      validateEmployeeLoan({ ...agreement, authorizedThrough: "2025-12-09" }),
    /installment dates/i,
  )
  assert.throws(
    () =>
      validateEmployeeLoan({
        ...agreement,
        installments: [...agreement.installments, ...agreement.installments],
      }),
    /distinct due date/,
  )
  assert.equal(
    validateEmployeeLoan({ ...agreement, kind: "THIRD_PARTY_LENDER" }).kind,
    "THIRD_PARTY_LENDER",
  )
})

test(
  "contractual payroll loans use the approved deduction ledger and preserve history on reversal and stop",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base, db } = await startPgliteApp(t)
    const admin = await payrollActor(prisma, "loan-preparer", "ADMIN")
    const reviewer = await payrollActor(prisma, "loan-reviewer", "ADMIN")
    const reader = await payrollActor(prisma, "loan-reader", "SUPERADMIN")
    const staff = await payrollActor(prisma, "loan-staff", "STAFF")
    const employee = await prisma.employee.create({
      data: {
        employeeId: "LOAN-001",
        fullName: "Synthetic loan employee",
        startDate: new Date("2025-12-01"),
      },
    })
    const other = await prisma.employee.create({
      data: {
        employeeId: "LOAN-002",
        fullName: "Other employee",
        status: "INACTIVE",
        startDate: new Date("2036-01-01"),
      },
    })
    async function post(
      path: string,
      value: object,
      expected = 200,
      headers = admin.headers,
    ) {
      const response = await payrollRequest(base, headers, path, value)
      assert.equal(response.status, expected, JSON.stringify(response.json))
    }
    const compensation = `/compensation/${employee.id}`
    const loans = compensation + "/loans"
    await post(
      compensation + "/employment-periods",
      {
        startDate: "2025-12-01",
        lastEmployedDate: null,
        reason: "Synthetic employment evidence",
      },
      201,
    )
    await post(
      compensation + "/versions",
      {
        payType: "MONTHLY",
        baseRate: "2000.00",
        effectiveFrom: "2025-12-01",
        changeReason: "Synthetic compensation",
        currency: "PHP",
        components: [],
      },
      201,
    )
    const schedule = await prisma.payrollConfiguration.create({
      data: {
        frequency: "SEMI_MONTHLY",
        firstCutoffDay: 10,
        effectiveFrom: new Date("2025-12-01"),
        createdById: admin.user.id,
        changeReason: "Fixture schedule",
      },
    })
    async function run(start: string, end: string) {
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
        include: { items: { include: { components: true } } },
      })
    }
    async function approve(runId: string, calculationId: string) {
      await post(`/runs/${runId}/submit`, { calculationId })
      const attempts = await Promise.all(
        [1, 2].map(() =>
          payrollRequest(base, reviewer.headers, `/runs/${runId}/approve`, {
            calculationId,
          }),
        ),
      )
      assert.deepEqual(attempts.map(({ status }) => status).sort(), [200, 409])
    }
    const first = await run("2025-12-01", "2025-12-10")
    const stale = await calculate(first.id)
    await post(loans, agreement, 403, reader.headers)
    await post(loans, agreement, 403, staff.headers)
    await post(loans, agreement, 201)
    await post(loans, agreement, 409)
    await post(`/runs/${first.id}/submit`, { calculationId: stale.id }, 409)
    const firstCalculation = await calculate(first.id)
    assert.equal(firstCalculation.netTotal.toFixed(2), "0.00")
    const loan = await prisma.payrollEmployeeLoan.findFirstOrThrow({
      include: { installments: true },
    })
    await post(
      `/compensation/${other.id}/loans/${loan.id}/stop`,
      { reason: "Forbidden employee scope" },
      404,
    )
    assert.equal(await prisma.payrollDeductionInstallment.count(), 0)
    await approve(first.id, firstCalculation.id)
    const installment =
      await prisma.payrollDeductionInstallment.findUniqueOrThrow({
        where: { loanInstallmentId: loan.installments[0]!.id },
        include: { evidence: true },
      })
    assert.equal(installment.approved.toFixed(2), "1000.00")
    assert.equal(installment.evidence.length, 0)
    const evidence = {
      installmentId: installment.id,
      kind: "COLLECTION",
      amount: "1000.00",
      paymentDate: "2026-02-01",
      evidence: "Fixture verified payroll withholding",
      reason: "Synthetic verification",
      confirmedLive: true,
    }
    const ledger = `/runs/${first.id}/reconciliation/deductions`
    await post(ledger, { ...evidence, reference: "loan-collection" }, 201)
    await post(
      ledger,
      { ...evidence, kind: "REMITTANCE", reference: "company-remittance" },
      409,
    )
    const collection = await prisma.payrollDeductionEvidence.findFirstOrThrow()
    const listed = async () =>
      (await payrollRequest(base, reader.headers, loans)).json as {
        rows: { reference: string; outstanding: string; reserved: string }[]
      }
    assert.equal(
      (await listed()).rows.find(
        ({ reference }) => reference === agreement.reference,
      )?.outstanding,
      "500",
    )
    await post(
      ledger,
      { ...evidence, reference: "loan-reversal", reversesId: collection.id },
      201,
    )
    await post(
      ledger,
      {
        ...evidence,
        reference: "loan-reversal-repeat",
        reversesId: collection.id,
      },
      409,
    )
    assert.equal(
      (await listed()).rows.find(
        ({ reference }) => reference === agreement.reference,
      )?.outstanding,
      "1500",
    )
    await approveExternal()
    const changePath = loans + "/" + loan.id + "/changes"
    const baseChange = {
      effectiveFrom: "2035-02-01",
      authorizedThrough: "2035-03-31",
      authorizationReference: "AUTH-CHANGE-01",
      reason: "Verified amended repayment instructions",
      confirmed: true,
    }
    await post(
      loans,
      {
        ...agreement,
        reference: "LOAN-MISSED",
        principal: "200.00",
        authorizedThrough: "2026-02-28",
        installments: [{ dueDate: "2026-02-10", amount: "200.00" }],
      },
      201,
    )
    const missed = await prisma.payrollEmployeeLoan.findFirstOrThrow({
      where: { reference: "LOAN-MISSED" },
      include: { installments: true },
    })
    await post(
      `${loans}/${missed.id}/changes`,
      {
        ...baseChange,
        kind: "RETRY",
        installmentId: missed.installments[0]!.id,
        evidenceReference: "MISSED-01",
        installments: [{ dueDate: "2035-03-20", amount: "200.00" }],
      },
      201,
    )
    assert.equal(
      (await listed()).rows.find(({ reference }) => reference === "LOAN-MISSED")
        ?.outstanding,
      "200",
    )
    await post(
      loans,
      {
        ...agreement,
        reference: "LOAN-RELEASE",
        installments: [{ dueDate: "2026-01-31", amount: "1500.00" }],
      },
      201,
    )
    const releasedLoan = await prisma.payrollEmployeeLoan.findFirstOrThrow({
      where: { reference: "LOAN-RELEASE" },
      include: { installments: true },
    })
    const releaseRun = await run("2026-01-11", "2026-01-31")
    const releaseCalculation = await calculate(releaseRun.id)
    await approve(releaseRun.id, releaseCalculation.id)
    const releasedDeduction =
      await prisma.payrollDeductionInstallment.findUniqueOrThrow({
        where: { loanInstallmentId: releasedLoan.installments[0]!.id },
      })
    const releaseLedger = `/runs/${releaseRun.id}/reconciliation/deductions`
    await post(
      releaseLedger,
      {
        ...evidence,
        installmentId: releasedDeduction.id,
        amount: "300.00",
        reference: "release-original-collection",
      },
      201,
    )
    await post(
      `${loans}/${releasedLoan.id}/changes`,
      {
        ...baseChange,
        kind: "RETRY",
        releaseApprovedRemainder: true,
        installmentId: releasedLoan.installments[0]!.id,
        evidenceReference: "RELEASE-01",
        installments: [{ dueDate: "2035-03-10", amount: "1200.00" }],
      },
      201,
    )
    await post(
      releaseLedger,
      {
        ...evidence,
        installmentId: releasedDeduction.id,
        amount: "1.00",
        reference: "release-late-collection",
      },
      409,
    )
    assert.equal(
      (await listed()).rows.find(
        ({ reference }) => reference === "LOAN-RELEASE",
      )?.outstanding,
      "1200",
    )
    const retry = {
      ...baseChange,
      kind: "RETRY",
      evidenceReference: "RETRY-01",
      installmentId: loan.installments[0]!.id,
      installments: [{ dueDate: "2035-02-10", amount: "500.00" }],
    }
    await post(changePath, { ...retry, confirmed: false }, 400)
    await post(
      changePath,
      { ...retry, installments: [{ dueDate: "2035-02-10", amount: "501.00" }] },
      409,
    )
    const retryResults = await Promise.all(
      ["RETRY-01", "RETRY-02"].map((evidenceReference) =>
        payrollRequest(base, admin.headers, changePath, {
          ...retry,
          evidenceReference,
        }),
      ),
    )
    assert.deepEqual(
      retryResults.map(({ status }) => status).sort(),
      [201, 409],
    )
    const retryBalance = (await listed()).rows.find(
      ({ reference }) => reference === loan.reference,
    )
    assert.equal(retryBalance?.outstanding, "1500")
    const future = await run("2035-02-01", "2035-02-10")
    const beforeAmendment = await calculate(future.id)
    assert.equal(beforeAmendment.netTotal.toFixed(2), "500.00")
    await post(
      changePath,
      {
        ...baseChange,
        kind: "AMENDMENT",
        evidenceReference: "AMEND-01",
        installments: [{ dueDate: "2035-02-20", amount: "500.00" }],
      },
      201,
    )
    await post(
      `/runs/${future.id}/submit`,
      { calculationId: beforeAmendment.id },
      409,
    )
    assert.equal((await calculate(future.id)).netTotal.toFixed(2), "1000.00")
    await post(
      changePath,
      {
        ...baseChange,
        kind: "PRINCIPAL_ADJUSTMENT",
        evidenceReference: "ADJUST-01",
        direction: "DECREASE",
        principalAdjustment: "50.00",
        installments: [{ dueDate: "2035-02-20", amount: "450.00" }],
      },
      201,
    )
    assert.equal(
      (await listed()).rows.find(
        ({ reference }) => reference === loan.reference,
      )?.outstanding,
      "1450",
    )
    await post(
      changePath,
      {
        ...baseChange,
        kind: "PAYOFF",
        evidenceReference: "QUOTE-01",
        installments: [{ dueDate: "2035-02-10", amount: "400.00" }],
      },
      409,
    )
    const payoffLoan = await prisma.payrollEmployeeLoan.findFirstOrThrow({
      where: { reference: "LOAN-002" },
    })
    // The original agency loan was stopped. A separate active agreement can be settled by quote.
    assert.ok(
      await prisma.payrollEmployeeLoanStop.findUnique({
        where: { loanId: payoffLoan.id },
      }),
    )
    await post(
      loans,
      {
        ...agreement,
        reference: "PAYOFF-LOAN",
        principal: "400.00",
        contractualInterest: "25.00",
        authorizedFrom: "2035-02-01",
        authorizedThrough: "2035-03-31",
        installments: [{ dueDate: "2035-03-10", amount: "425.00" }],
      },
      201,
    )
    const activePayoff = await prisma.payrollEmployeeLoan.findFirstOrThrow({
      where: { reference: "PAYOFF-LOAN" },
    })
    const payoff = {
      ...baseChange,
      kind: "PAYOFF",
      evidenceReference: "QUOTE-02",
      installments: [{ dueDate: "2035-02-10", amount: "400.00" }],
    }
    await post(
      loans + "/" + activePayoff.id + "/changes",
      {
        ...payoff,
        installments: [{ dueDate: "2035-02-10", amount: "426.00" }],
      },
      409,
    )
    await post(loans + "/" + activePayoff.id + "/changes", payoff, 201)
    const afterPayoff = await calculate(future.id)
    assert.equal(afterPayoff.netTotal.toFixed(2), "600.00")
    await approve(future.id, afterPayoff.id)
    const payoffDeduction =
      await prisma.payrollDeductionInstallment.findFirstOrThrow({
        where: { loanInstallment: { loanId: activePayoff.id } },
      })
    const payoffRunLedger = `/runs/${future.id}/reconciliation`
    const payoffEvidence = {
      ...evidence,
      installmentId: payoffDeduction.id,
      paymentDate: "2035-02-10",
      amount: "400.00",
      reference: "payoff-withholding",
    }
    const payoffBalance = async () =>
      (await listed()).rows.find(
        ({ reference }) => reference === "PAYOFF-LOAN",
      )!
    assert.equal((await payoffBalance()).reserved, "400")
    assert.equal(
      (await listed()).rows.find(({ reference }) => reference === "PAYOFF-LOAN")
        ?.outstanding,
      "400",
    )
    t.mock.timers.enable({
      apis: ["Date"],
      now: new Date("2035-02-11T04:00:00Z"),
    })
    const payoffVerifier = await payrollActor(
      prisma,
      "loan-payoff-verifier",
      "ADMIN",
    )
    const payoffReader = await payrollActor(
      prisma,
      "loan-payoff-reader",
      "SUPERADMIN",
    )
    Object.assign(admin.headers, payoffVerifier.headers)
    Object.assign(reader.headers, payoffReader.headers)
    await post(
      payoffRunLedger + "/verified-settlements",
      {
        itemId: afterPayoff.items[0]!.id,
        amount: "600.00",
        paymentDate: payoffEvidence.paymentDate,
        method: "BANK_TRANSFER",
        reference: "payoff-net-salary",
        evidence: evidence.evidence,
        reason: evidence.reason,
        confirmedLive: true,
      },
      201,
    )
    const payoffSalary =
      await prisma.payrollVerifiedSettlement.findFirstOrThrow({
        where: { reference: "payoff-net-salary" },
      })
    await post(
      payoffRunLedger + "/deductions",
      { ...payoffEvidence, settlementId: payoffSalary.id },
      201,
    )
    const verifiedPayoff =
      await prisma.payrollDeductionEvidence.findFirstOrThrow({
        where: { reference: payoffEvidence.reference },
      })
    assert.equal((await payoffBalance()).outstanding, "0")
    assert.equal((await payoffBalance()).reserved, "0")
    await post(
      payoffRunLedger + "/deductions",
      {
        ...payoffEvidence,
        reference: "payoff-overpayment",
        settlementId: payoffSalary.id,
      },
      409,
    )
    await post(
      payoffRunLedger + "/deductions",
      {
        ...payoffEvidence,
        reference: "payoff-reversed",
        reversesId: verifiedPayoff.id,
      },
      201,
    )
    assert.equal((await payoffBalance()).outstanding, "400")
    assert.equal((await payoffBalance()).reserved, "400")
    assert.equal(
      (
        await prisma.payrollRunCalculation.findUniqueOrThrow({
          where: { id: firstCalculation.id },
        })
      ).netTotal.toFixed(2),
      "0.00",
    )
    await assert.rejects(
      db.query(
        `UPDATE "PayrollEmployeeLoan" SET "reference" = 'changed' WHERE "id" = $1`,
        [loan.id],
      ),
      /immutable/,
    )

    async function approveExternal() {
      const external = {
        ...agreement,
        kind: "GOVERNMENT_AGENCY",
        lender: "Synthetic agency",
        reference: "LOAN-002",
        principal: "600.00",
        installments: [
          { dueDate: "2025-12-31", amount: "300.00" },
          { dueDate: "2026-01-10", amount: "300.00" },
        ],
      }
      await post(loans, external, 201)
      const second = await run("2025-12-11", "2025-12-31")
      const secondCalculation = await calculate(second.id)
      assert.equal(secondCalculation.netTotal.toFixed(2), "700.00")
      await approve(second.id, secondCalculation.id)
      const agencyLoan = await prisma.payrollEmployeeLoan.findFirstOrThrow({
        where: { reference: external.reference },
        include: { installments: { orderBy: { dueDate: "asc" } } },
      })
      const agencyInstallment =
        await prisma.payrollDeductionInstallment.findUniqueOrThrow({
          where: { loanInstallmentId: agencyLoan.installments[0]!.id },
        })
      const agencyLedger = `/runs/${second.id}/reconciliation`
      const projectedAgencyRepayment = async () => {
        const response = await payrollRequest(
          base,
          reader.headers,
          agencyLedger + "/remittances",
        )
        assert.equal(response.status, 200)
        return (
          response.json as {
            rows: {
              category: string
              recipient: string
              outstanding: string
              paid: string
            }[]
          }
        ).rows.find(
          ({ category, recipient }) =>
            category === "EXTERNAL_LOAN" && recipient === external.lender,
        )!
      }
      assert.equal((await projectedAgencyRepayment()).outstanding, "300")
      const externalEvidence = {
        ...evidence,
        installmentId: agencyInstallment.id,
        amount: "300.00",
      }
      await post(
        agencyLedger + "/deductions",
        { ...externalEvidence, reference: "external-no-salary" },
        409,
      )
      await post(
        agencyLedger + "/verified-settlements",
        {
          itemId: secondCalculation.items[0]!.id,
          amount: "700.00",
          paymentDate: evidence.paymentDate,
          method: "BANK_TRANSFER",
          reference: "external-salary",
          evidence: evidence.evidence,
          reason: evidence.reason,
          confirmedLive: true,
        },
        201,
      )
      const salary = await prisma.payrollVerifiedSettlement.findFirstOrThrow({
        where: { reference: "external-salary" },
      })
      await post(
        agencyLedger + "/deductions",
        {
          ...externalEvidence,
          settlementId: salary.id,
          reference: "external-collection",
        },
        201,
      )
      await post(
        agencyLedger + "/deductions",
        {
          ...externalEvidence,
          kind: "REMITTANCE",
          reference: "external-remittance",
        },
        201,
      )
      assert.equal((await projectedAgencyRepayment()).outstanding, "0")
      assert.equal((await projectedAgencyRepayment()).paid, "300")
      assert.equal(
        (await listed()).rows.find(
          ({ reference }) => reference === external.reference,
        )?.outstanding,
        "300",
      )
      const third = await run("2026-01-01", "2026-01-10")
      const beforeStop = await calculate(third.id)
      assert.equal(beforeStop.netTotal.toFixed(2), "700.00")
      await post(
        loans + "/" + agencyLoan.id + "/stop",
        { reason: "Authorization withdrawn in fixture" },
        201,
      )
      await post(
        `/runs/${third.id}/submit`,
        { calculationId: beforeStop.id },
        409,
      )
      assert.equal((await calculate(third.id)).netTotal.toFixed(2), "1000.00")
    }
  },
)
