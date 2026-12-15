import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { test } from "node:test"
import { Prisma } from "../../../src/generated/prisma/client.js"
import {
  annualIncomeTax,
  fixedDeMinimisLimits,
  periodicWithholding,
  remainingAnnualBenefitExemption,
} from "../../../src/features/payroll/payroll-withholding-tax.js"
import { startPgliteApp } from "../../support/pglite-app.js"
import { payrollActor, payrollRequest } from "../../support/pg033-payroll.js"
import { billingCashPlanning } from "../../../src/features/billing/billing-cash-planning.js"

const decimal = (value: string) => new Prisma.Decimal(value)

test("2026 Annex E uses independent monthly and semi-monthly schedules and holds printed centavo gaps", () => {
  assert.equal(
    periodicWithholding(decimal("20833.00"), "MONTHLY")?.toFixed(2),
    "0.00",
  )
  assert.equal(
    periodicWithholding(decimal("25140.00"), "MONTHLY")?.toFixed(2),
    "646.05",
  )
  assert.equal(
    periodicWithholding(decimal("12570.00"), "SEMI_MONTHLY")?.toFixed(2),
    "322.95",
  )
  assert.equal(periodicWithholding(decimal("33332.99"), "MONTHLY"), null)
  assert.equal(periodicWithholding(decimal("16666.01"), "SEMI_MONTHLY"), null)
  assert.equal(
    periodicWithholding(decimal("33333"), "MONTHLY")?.toFixed(2),
    "1875.00",
  )
  assert.equal(
    periodicWithholding(decimal("33333"), "SEMI_MONTHLY")?.toFixed(2),
    "4270.70",
  )
  assert.equal(
    periodicWithholding(decimal("666667"), "MONTHLY")?.toFixed(2),
    "183541.80",
  )
  assert.equal(annualIncomeTax(decimal("250000")).toFixed(2), "0.00")
  assert.equal(annualIncomeTax(decimal("400000")).toFixed(2), "22500.00")
  assert.equal(annualIncomeTax(decimal("485420")).toFixed(2), "39584.00")
  assert.equal(annualIncomeTax(decimal("8000000")).toFixed(2), "2202500.00")
  assert.equal(
    remainingAnnualBenefitExemption(decimal("30000"), decimal("59000")).toFixed(
      2,
    ),
    "1000.00",
  )
  assert.equal(fixedDeMinimisLimits.RICE.cap, 2500)
  assert.equal(fixedDeMinimisLimits.UNIFORM.cap, 8000)
  assert.equal(fixedDeMinimisLimits.CBA_PRODUCTIVITY.cap, 12000)
})

test(
  "BIR inputs revalidate at approval and approved benefits share a PHP 90,000 annual balance",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base, db } = await startPgliteApp(t)
    const author = await payrollActor(prisma, "bir-preparer", "ADMIN")
    const reviewer = await payrollActor(prisma, "bir-reviewer", "ADMIN")
    const reader = await payrollActor(prisma, "bir-reader", "SUPERADMIN")
    const staff = await payrollActor(prisma, "bir-staff", "STAFF")
    const client = await payrollActor(prisma, "bir-client", "USER")
    const employee = await prisma.employee.create({
      data: {
        employeeId: "BIR-001",
        fullName: "Synthetic withholding employee",
        startDate: new Date("2026-01-01"),
        employmentType: "FULL_TIME",
      },
    })
    const compensation = `/compensation/${employee.id}`
    async function post(
      path: string,
      body: object,
      expected: number,
      headers = author.headers,
    ) {
      const response = await payrollRequest(base, headers, path, body)
      assert.equal(response.status, expected, JSON.stringify(response.json))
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
        changeReason: "Synthetic salary and benefit",
        currency: "PHP",
        components: [
          {
            name: "Qualifying benefit fixture",
            amount: "50000.00",
            type: "ALLOWANCE",
          },
        ],
      },
      201,
    )
    await post(
      compensation + "/versions",
      {
        payType: "MONTHLY",
        baseRate: "27400.00",
        effectiveFrom: "2026-05-01",
        changeReason: "Synthetic salary only",
        currency: "PHP",
        components: [],
      },
      201,
    )
    const benefit = await prisma.compensationComponent.findFirstOrThrow({
      where: { compensation: { employeeId: employee.id } },
    })
    const schedule = await prisma.payrollConfiguration.create({
      data: {
        frequency: "MONTHLY",
        effectiveFrom: new Date("2026-01-01"),
        createdById: author.user.id,
        changeReason: "Synthetic schedule",
      },
    })
    async function makeRun(start: string, end: string) {
      await post(
        compensation + "/statutory-bases",
        {
          month: start,
          sss: "27400.00",
          philhealth: "27400.00",
          pagibig: "27400.00",
          confirmedStandardPrivateEmployee: true,
          evidenceReference: "Synthetic basis",
        },
        201,
      )
      const period = await prisma.payrollPeriod.create({
        data: {
          configurationId: schedule.id,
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
    const path = (runId: string) =>
      `/runs/${runId}/withholding-inputs/${employee.id}`
    const inputs = (payDate: string, classified = true) => ({
      payDate,
      confirmed: true,
      mode: "PERIODIC",
      wageStatus: "REGULAR",
      previousEmployer: null,
      openingBenefitExemption: "0.00",
      classifications: classified
        ? [{ sourceId: benefit.id, kind: "ANNUAL_BENEFIT" }]
        : [],
      evidenceReference: "Verified synthetic earnings and payment date",
    })
    async function calculate(runId: string) {
      await post(`/runs/${runId}/calculate`, {}, 200)
      return prisma.payrollRunCalculation.findFirstOrThrow({
        where: { runId },
        orderBy: { revision: "desc" },
        include: { items: { include: { components: true } } },
      })
    }
    async function approve(runId: string, calculationId: string) {
      await post(`/runs/${runId}/submit`, { calculationId }, 200)
      const responses = await Promise.all(
        [1, 2].map(() =>
          payrollRequest(base, reviewer.headers, `/runs/${runId}/approve`, {
            calculationId,
          }),
        ),
      )
      assert.deepEqual(responses.map(({ status }) => status).sort(), [200, 409])
    }
    const first = await makeRun("2026-02-01", "2026-02-28")
    const currentInputs = inputs("2026-02-28")
    await post(path(first.id), currentInputs, 403, reader.headers)
    await post(path(first.id), currentInputs, 403, staff.headers)
    await post(path(first.id), currentInputs, 403, client.headers)
    await post(path(first.id), { ...currentInputs, confirmed: false }, 400)
    await post(path(first.id), { ...currentInputs, payDate: "2026-02-26" }, 400)
    await post(
      path(first.id),
      {
        ...currentInputs,
        classifications: [{ sourceId: benefit.id, kind: "RICE" }],
        verifiedDeMinimisHistory: true,
      },
      201,
    )
    const rice = await calculate(first.id)
    assert.equal(
      (
        rice.items[0]?.components.find(
          ({ name }) => name === "BIR withholding tax",
        )?.metadata as { benefitExemption: string }
      ).benefitExemption,
      "47500.00",
    )
    const mwe = {
      ...currentInputs,
      wageStatus: "VERIFIED_MWE",
      wageOrderReference: "Synthetic wage order and verified basis",
    }
    await post(
      path(first.id),
      { ...mwe, minimumWageForPeriod: "25000.00" },
      201,
    )
    assert.equal((await calculate(first.id)).blockedItemCount, 1)
    await post(
      path(first.id),
      { ...mwe, minimumWageForPeriod: "27400.00" },
      201,
    )
    assert.equal((await calculate(first.id)).netTotal.toFixed(2), "75140.00")
    const previousEmployer = {
      taxable: "400000.00",
      withheld: "22000.00",
      exemptBenefits: "0.00",
      reference: "Synthetic verified Form 2316",
    }
    await post(path(first.id), { ...currentInputs, previousEmployer }, 201)
    assert.equal((await calculate(first.id)).blockedItemCount, 1)
    await post(path(first.id), currentInputs, 201)
    assert.equal(
      (await payrollRequest(base, reader.headers, path(first.id))).status,
      200,
    )
    assert.equal(
      (await payrollRequest(base, staff.headers, path(first.id))).status,
      403,
    )
    const stale = await calculate(first.id)
    await post(
      path(first.id),
      { ...currentInputs, evidenceReference: "Updated verified source" },
      201,
    )
    await post(`/runs/${first.id}/submit`, { calculationId: stale.id }, 409)
    const firstCalculation = await calculate(first.id)
    assert.equal(firstCalculation.netTotal.toFixed(2), "74493.95")
    await approve(first.id, firstCalculation.id)
    await post(path(first.id), currentInputs, 409)
    const firstApproved = await prisma.payrollTaxSnapshot.findFirstOrThrow({
      where: { runId: first.id },
    })
    assert.equal(firstApproved.benefitExemption.toFixed(2), "50000.00")

    await t.test(
      "approved agency payables reconcile verified partial remittances and reversals",
      async () => {
        const path = `/runs/${first.id}/reconciliation/remittances`
        const rows = async () => {
          const response = await payrollRequest(base, reader.headers, path)
          assert.equal(response.status, 200)
          return (
            response.json as {
              rows: {
                id: string
                category: string
                employeeAmount: string
                employerExpense: string
                payable: string
                outstanding: string
                paid: string
              }[]
            }
          ).rows
        }
        const sss = (await rows()).find(({ category }) => category === "SSS")!
        assert.deepEqual(
          [sss.employeeAmount, sss.employerExpense, sss.payable],
          ["1375", "2780", "4155"],
        )
        assert.equal(
          (await rows()).find(({ category }) => category === "BIR")?.payable,
          "646.05",
        )
        assert.equal(
          await prisma.payrollAgencyObligation.count({
            where: { calculationId: firstCalculation.id },
          }),
          4,
        )
        const evidence = {
          obligationId: sss.id,
          paymentDate: "2026-04-01",
          amount: "3000.00",
          reference: "SSS-TEST-01",
          evidence: "Synthetic payment evidence",
          reason: "Synthetic independent verification",
          confirmedLive: true,
        }
        await post(
          path,
          { ...evidence, confirmedLive: false },
          400,
          reviewer.headers,
        )
        await post(path, evidence, 403, author.headers)
        await post(path, evidence, 403, reader.headers)
        await post(path, evidence, 403, staff.headers)
        await post(path, evidence, 403, client.headers)
        const attempts = await Promise.all(
          ["SSS-TEST-01", "SSS-TEST-02"].map((reference) =>
            payrollRequest(base, reviewer.headers, path, {
              ...evidence,
              reference,
            }),
          ),
        )
        assert.deepEqual(
          attempts.map(({ status }) => status).sort(),
          [201, 409],
        )
        const actual = await prisma.payrollAgencyRemittance.findFirstOrThrow({
          where: { obligationId: sss.id },
        })
        const remaining = (await rows()).find(({ id }) => id === sss.id)!
        assert.deepEqual(
          [remaining.paid, remaining.outstanding],
          ["3000", "1155"],
        )
        await post(
          path,
          { ...evidence, amount: "1.00", reference: actual.reference },
          409,
          reviewer.headers,
        )
        await post(
          `/runs/${first.id}/reconciliation/verified-settlements`,
          {
            itemId: firstCalculation.items[0]!.id,
            amount: "1.00",
            paymentDate: evidence.paymentDate,
            method: "BANK_TRANSFER",
            reference: actual.reference,
            evidence: evidence.evidence,
            reason: evidence.reason,
            confirmedLive: true,
          },
          409,
          reviewer.headers,
        )
        const cash = await billingCashPlanning({
          from: "",
          to: "",
          search: "",
          type: "Payroll remittance",
          direction: "",
          status: "",
          sortBy: "expectedDate",
          sortOrder: "asc",
        })
        const payable = cash.rows.find(({ id }) => id === sss.id)!
        assert.equal(payable.status, "Unscheduled")
        assert.equal(payable.included, false)
        assert.ok(payable.cells.includes("1155.00"))
        const report = await payrollRequest(
          base,
          reader.headers,
          "/reports?category=remittances",
        )
        assert.equal(report.status, 200)
        const reportRows = (
          report.json as { rows: { id: string; cells: string[] }[] }
        ).rows
        assert.deepEqual(
          reportRows.find(({ id }) => id === sss.id)?.cells.slice(2),
          ["1375.00", "2780.00", "4155.00", "3000.00", "1155.00"],
        )
        const reversal = {
          ...evidence,
          reference: "SSS-TEST-REVERSAL",
          reversesId: actual.id,
        }
        await post(path, reversal, 201, reviewer.headers)
        await post(
          path,
          { ...reversal, reference: "SSS-TEST-SECOND-REVERSAL" },
          409,
          reviewer.headers,
        )
        assert.equal(
          (await rows()).find(({ id }) => id === sss.id)?.outstanding,
          "4155",
        )
        await assert.rejects(
          db.query(
            'UPDATE "PayrollAgencyRemittance" SET "amount" = 1 WHERE "id" = $1',
            [actual.id],
          ),
          /immutable/,
        )
      },
    )

    const second = await makeRun("2026-03-01", "2026-03-31")
    assert.equal((await calculate(second.id)).blockedItemCount, 1)
    await post(path(second.id), inputs("2026-03-31", false), 201)
    assert.equal((await calculate(second.id)).blockedItemCount, 1)
    await post(
      path(second.id),
      {
        ...inputs("2026-03-31"),
        classifications: [{ sourceId: benefit.id, kind: "SUPPLEMENTARY" }],
      },
      201,
    )
    assert.equal((await calculate(second.id)).blockedItemCount, 1)
    await post(path(second.id), inputs("2026-03-31"), 201)
    const secondCalculation = await calculate(second.id)
    assert.equal(secondCalculation.netTotal.toFixed(2), "72903.60")
    await approve(second.id, secondCalculation.id)
    const secondApproved = await prisma.payrollTaxSnapshot.findFirstOrThrow({
      where: { runId: second.id },
    })
    assert.equal(secondApproved.benefitExemption.toFixed(2), "40000.00")

    const december = await makeRun("2026-12-01", "2026-12-31")
    await post(
      path(december.id),
      {
        ...inputs("2026-12-31", false),
        mode: "YEAR_END",
        previousEmployer,
        yearEnd: {
          taxable: "60280.00",
          withheld: "2882.45",
          reference: "Verified synthetic year-to-date payroll",
        },
      },
      201,
    )
    const earlierOpen = await makeRun("2026-10-01", "2026-10-31")
    assert.equal(
      await prisma.payrollTaxInput.count({ where: { runId: earlierOpen.id } }),
      0,
    )
    assert.equal((await calculate(december.id)).blockedItemCount, 1)
    await prisma.payrollRun.delete({ where: { id: earlierOpen.id } })

    const reconciliation = `/runs/${first.id}/reconciliation`
    const recorded = await payrollRequest(
      base,
      reviewer.headers,
      reconciliation + "/verified-settlements",
      {
        itemId: firstCalculation.items[0]!.id,
        amount: "1.00",
        paymentDate: "2026-03-01",
        method: "BANK_TRANSFER",
        reference: "TAX-PERIOD-MISMATCH-001",
        evidence: "Actual March payment for February withholding",
        reason: "Fixture verified actual payment",
        confirmedLive: true,
      },
    )
    assert.equal(recorded.status, 201)
    const payment = recorded.json as {
      id: string
      taxPaymentPeriodMismatch?: object
    }
    assert.ok(payment.taxPaymentPeriodMismatch)
    assert.equal((await calculate(december.id)).blockedItemCount, 1)
    const bir = await prisma.payrollAgencyObligation.findFirstOrThrow({
      where: { calculationId: firstCalculation.id, agency: "BIR" },
    })
    await post(
      reconciliation + "/remittances",
      {
        obligationId: bir.id,
        amount: "1.00",
        paymentDate: "2026-03-01",
        reference: "BIR-GATED-001",
        evidence: "Fixture receipt",
        reason: "Fixture pending review",
        confirmedLive: true,
      },
      409,
      reviewer.headers,
    )
    await post(reconciliation + "/observations", {}, 200, reviewer.headers)
    const category = "TAX_PAYMENT_PERIOD_MISMATCH"
    const decision = {
      category,
      subjectId: payment.id,
      action: "RESOLVE",
      classification: "INVESTIGATION_CONCLUDED",
      requestId: randomUUID(),
      version: 0,
      reason: "Tax reconciliation completed under verified worksheet TAX-001",
    }
    await post(reconciliation + "/decisions", decision, 403, reviewer.headers)
    const taxReviewer = await payrollActor(
      prisma,
      "bir-independent-tax-reviewer",
      "ADMIN",
    )
    await post(
      reconciliation + "/decisions",
      decision,
      200,
      taxReviewer.headers,
    )
    const settled = await prisma.payrollVerifiedSettlement.findUniqueOrThrow({
      where: { id: payment.id },
    })
    assert.equal(settled.paymentDate.toISOString().slice(0, 10), "2026-03-01")
    assert.equal(
      (
        await prisma.payrollTaxSnapshot.findUniqueOrThrow({
          where: { id: firstApproved.id },
        })
      ).payDate
        .toISOString()
        .slice(0, 10),
      "2026-02-28",
    )
    const yearEnd = await calculate(december.id)
    assert.equal(yearEnd.netTotal.toFixed(2), "10438.45")
    await approve(december.id, yearEnd.id)
    const annualized = await prisma.payrollTaxSnapshot.findFirstOrThrow({
      where: { runId: december.id },
    })
    assert.equal(annualized.annualized, true)
    assert.equal(
      (annualized.details as { withholding: string }).withholding,
      "14701.55",
    )
    assert.equal(await prisma.payrollTaxSnapshot.count(), 3)
    await assert.rejects(
      db.query(
        'INSERT INTO "PayrollTaxSnapshot" ("id", "employeeId", "runId", "inputId", "componentId", "year", "payDate", "annualized", "openingBenefitExemption", "benefitExemption", "details") SELECT $2, "employeeId", "runId", "inputId", "componentId", "year", "payDate", false, 0, 0.01, "details" FROM "PayrollTaxSnapshot" WHERE "id" = $1',
        [firstApproved.id, "synthetic-over-cap"],
      ),
      /Annual benefit exemption exceeds/,
    )
    await assert.rejects(
      db.query(
        'UPDATE "PayrollTaxSnapshot" SET "benefitExemption" = 0 WHERE "id" = $1',
        [firstApproved.id],
      ),
      /immutable/,
    )
  },
)
