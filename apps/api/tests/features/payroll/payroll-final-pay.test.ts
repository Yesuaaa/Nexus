import assert from "node:assert/strict"
import { test } from "node:test"
import { Prisma } from "../../../src/generated/prisma/client.js"
import {
  finalPayDueDate,
  minimumSeparationPay,
} from "../../../src/features/payroll/payroll-final-pay.js"
import { payrollActor, payrollRequest } from "../../support/pg033-payroll.js"
import { startPayrollDisposableApp } from "../../support/payroll-disposable-app.js"

test("final-pay deadline uses calendar days across leap day and year-end", () => {
  assert.equal(finalPayDueDate(new Date("2028-02-01")), "2028-03-02")
  assert.equal(finalPayDueDate(new Date("2026-12-29"), 5), "2027-01-03")
  assert.equal(finalPayDueDate(new Date("2026-12-29"), 0), "2026-12-29")
})

test("statutory separation pay uses the certified ground, six-month threshold and floor", () => {
  const basis = new Prisma.Decimal(27400)
  assert.equal(minimumSeparationPay("NONE", 44, basis).toFixed(2), "0.00")
  assert.equal(
    minimumSeparationPay("REDUNDANCY", 41, basis).toFixed(2),
    "82200.00",
  )
  assert.equal(
    minimumSeparationPay("REDUNDANCY", 42, basis).toFixed(2),
    "109600.00",
  )
  assert.equal(
    minimumSeparationPay("RETRENCHMENT", 44, basis).toFixed(2),
    "54800.00",
  )
  assert.equal(
    minimumSeparationPay("QUALIFYING_DISEASE", 5, basis).toFixed(2),
    "27400.00",
  )
})

test(
  "final pay prorates monthly salary, revalidates tax and claims, and preserves an approved refund",
  { timeout: 90_000 },
  async (t) => {
    const { prisma, base } = await startPayrollDisposableApp(t)
    const author = await payrollActor(prisma, "final-preparer", "ADMIN")
    const reviewer = await payrollActor(prisma, "final-reviewer", "ADMIN")
    const reader = await payrollActor(prisma, "final-reader", "SUPERADMIN")
    const employee = await prisma.employee.create({
      data: {
        employeeId: "FINAL-001",
        fullName: "Synthetic separated employee",
        employmentType: "FULL_TIME",
        startDate: new Date("2024-01-01"),
      },
    })
    const compensation = "/compensation/" + employee.id
    const post = async (
      path: string,
      body: object,
      status: number,
      headers = author.headers,
    ) => {
      const result = await payrollRequest(base, headers, path, body)
      assert.equal(result.status, status, JSON.stringify(result.json))
      return result.json
    }
    const employment = (await post(
      compensation + "/employment-periods",
      {
        startDate: "2024-01-01",
        lastEmployedDate: "2026-11-15",
        separationReason: "Synthetic voluntary resignation",
        reason: "Verified synthetic employment",
      },
      201,
    )) as { id: string }
    await post(
      compensation + "/versions",
      {
        payType: "MONTHLY",
        baseRate: "30000.00",
        effectiveFrom: "2024-01-01",
        currency: "PHP",
        changeReason: "Synthetic salary evidence",
        components: [],
      },
      201,
    )
    await post(
      compensation + "/statutory-bases",
      {
        month: "2026-11-01",
        sss: "15000",
        philhealth: "30000",
        pagibig: "15000",
        confirmedStandardPrivateEmployee: true,
        evidenceReference: "Synthetic verified final bases",
      },
      201,
    )
    const loan = (await post(
      compensation + "/loans",
      {
        kind: "COMPANY_ISSUED",
        lender: "Synthetic employer",
        reference: "FINAL-LOAN-001",
        agreementReference: "FINAL-AGREEMENT",
        authorizationReference: "FINAL-LOAN-AUTHORITY",
        authorizedFrom: "2026-11-01",
        authorizedThrough: "2026-11-15",
        principal: "500.00",
        contractualInterest: "0.00",
        allowPartial: false,
        installments: [{ dueDate: "2026-11-10", amount: "500.00" }],
      },
      201,
    )) as { installments: { id: string }[] }
    await prisma.employee.update({
      where: { id: employee.id },
      data: { status: "INACTIVE" },
    })
    const schedule = await prisma.payrollConfiguration.create({
      data: {
        frequency: "MONTHLY",
        effectiveFrom: new Date("2026-01-01"),
        createdById: author.user.id,
        changeReason: "Synthetic final pay schedule",
      },
    })
    const period = await prisma.payrollPeriod.create({
      data: {
        configurationId: schedule.id,
        startDate: new Date("2026-11-01"),
        endDate: new Date("2026-11-30"),
        cutoffLabel: "Synthetic November final pay",
        createdById: author.user.id,
      },
    })
    const run = await prisma.payrollRun.create({
      data: { periodId: period.id, createdById: author.user.id },
    })
    const path = `/runs/${run.id}`
    const evidence = {
      employmentPeriodId: employment.id,
      cause: "NONE",
      serviceMonths: 34,
      evidence:
        "Verified resignation, service, and prior 13th month settlement",
      contributionEvidence:
        "Synthetic verified SSS, PhilHealth and Pag-IBIG bases by earning type",
      thirteenthMonthIneligibilityEvidence:
        "Reviewer verified this fixture is not eligible for 13th month pay.",
      leave: [
        {
          reference: "VERIFIED-LEAVE",
          days: "2.5",
          taxTreatment: "VERIFIED_TAXABLE",
          rate: "1000",
          evidence: "Certified convertible balance and taxable treatment",
        },
      ],
    }
    await post(
      path + "/final-pay/" + employee.id,
      evidence,
      403,
      reader.headers,
    )
    await post(path + "/final-pay/" + employee.id, evidence, 201)
    const tax = {
      payDate: "2026-11-20",
      confirmed: true,
      mode: "TERMINATION",
      wageStatus: "REGULAR",
      previousEmployer: null,
      openingBenefitExemption: "0",
      classifications: [],
      evidenceReference: "Verified synthetic termination tax evidence",
      yearEnd: {
        taxable: "250000.00",
        withheld: "0",
        reference: "Synthetic prior payroll and BIR 2316",
      },
    }
    const taxPath = path + "/withholding-inputs/" + employee.id
    async function calculate() {
      await post(path + "/calculate", {}, 200)
      return prisma.payrollRunCalculation.findFirstOrThrow({
        where: { runId: run.id },
        orderBy: { revision: "desc" },
        include: { items: { include: { components: true } } },
      })
    }
    await post(taxPath, tax, 201)
    const unapprovedOffset = await calculate()
    assert.match(
      JSON.stringify(unapprovedOffset.items[0]?.blocks),
      /FINAL_PAY_OFFSET_REVIEW_REQUIRED/,
    )
    await post(
      path + "/final-pay/" + employee.id,
      {
        ...evidence,
        authorizedOffsets: [loan.installments[0]!.id],
        offsetEvidence:
          "Verified synthetic installment authorization and outstanding balance",
      },
      201,
    )
    const due = await calculate()
    assert.equal(due.status, "COMPLETE", JSON.stringify(due.items[0]?.blocks))
    const dueLines = due.items[0]!.components
    assert.equal(
      dueLines
        .find((line) => line.sourceId === loan.installments[0]!.id)
        ?.amount?.toFixed(2),
      "500.00",
    )
    assert.equal(
      dueLines
        .find((line) => line.name === "Final monthly salary")
        ?.amount?.toFixed(2),
      "15000.00",
    )
    assert.equal(
      dueLines
        .find((line) => line.name === "Leave conversion · VERIFIED-LEAVE")
        ?.amount?.toFixed(2),
      "2500.00",
    )
    assert.equal(
      dueLines.some((line) => line.name === "Separation pay"),
      false,
    )
    assert.ok(
      dueLines
        .find((line) => line.name === "BIR withholding tax")
        ?.amount?.gt(0),
    )
    await post(
      taxPath,
      { ...tax, yearEnd: { ...tax.yearEnd, withheld: "9000.00" } },
      201,
    )
    const refund = await calculate()
    assert.equal(
      refund.status,
      "COMPLETE",
      JSON.stringify(refund.items[0]?.blocks),
    )
    assert.ok(
      refund.items[0]!.components.find(
        (line) => line.name === "BIR termination tax refund",
      )?.amount?.gt(0),
    )
    const payload = { calculationId: refund.id }
    await post(path + "/submit", payload, 200)
    const race = await Promise.all(
      [1, 2].map(() =>
        payrollRequest(base, reviewer.headers, path + "/approve", payload),
      ),
    )
    assert.deepEqual(
      race.map((response) => response.status).sort(),
      [200, 409],
      JSON.stringify(race),
    )
    const finalPayReview = refund.items[0]!.components.find(
      (line) => line.name === "Final pay review",
    )!
    assert.equal(
      (finalPayReview.metadata as { paymentDueDate: string }).paymentDueDate,
      "2026-12-15",
    )
    assert.equal(
      await prisma.payrollAgencyObligation.count({
        where: { calculationId: refund.id, agency: "BIR" },
      }),
      0,
    )
    assert.equal(
      (
        await prisma.$queryRaw<
          { count: number }[]
        >`SELECT count(*)::int FROM "PayrollFinalPayClaim"`
      )[0]?.count,
      2,
    )
    await post(path + "/generate-payslips", {}, 200)
    await post(path + "/publish-payslips", {}, 200)
    const item = refund.items[0]!
    const published = await prisma.payrollPayslip.findUniqueOrThrow({
      where: { itemId: item.id },
    })
    const formPath = path + "/form-2316/" + employee.id
    const formEvidence = {
      documentReference: "TEST-2316-001",
      evidence: "Synthetic protected document record",
    }
    const staff = await payrollActor(prisma, "final-form-staff", "STAFF")
    await post(
      formPath,
      { ...formEvidence, stage: "PREPARED" },
      403,
      staff.headers,
    )
    await post(formPath, { ...formEvidence, stage: "PREPARED" }, 201)
    await post(formPath, { ...formEvidence, stage: "REVIEWED" }, 403)
    await post(
      formPath,
      { ...formEvidence, stage: "REVIEWED" },
      201,
      reviewer.headers,
    )
    const issuance = await Promise.all(
      [1, 2].map(() =>
        payrollRequest(base, reviewer.headers, formPath, {
          ...formEvidence,
          stage: "ISSUED",
        }),
      ),
    )
    assert.deepEqual(issuance.map(({ status }) => status).sort(), [201, 409])
    await assert.rejects(prisma.$executeRaw`
      UPDATE "PayrollForm2316Event" SET evidence = 'Replacement' WHERE "documentReference" = ${formEvidence.documentReference}
    `)
    const settlementPath = path + "/reconciliation/verified-settlements"
    const paymentEvidence = {
      itemId: item.id,
      amount: "500.00",
      paymentDate: "2026-11-20",
      method: "BANK_TRANSFER",
      reference: "FINAL-PAY-PARTIAL",
      evidence: "Synthetic verified final-pay transfer",
      reason: "Verification fixture",
      confirmedLive: true,
    }
    const payments = await Promise.all(
      [1, 2].map(() =>
        payrollRequest(base, reviewer.headers, settlementPath, paymentEvidence),
      ),
    )
    assert.deepEqual(payments.map(({ status }) => status).sort(), [201, 409])
    const paid = payments.find(({ status }) => status === 201)!.json as {
      id: string
    }
    await post(
      settlementPath,
      {
        ...paymentEvidence,
        reference: "FINAL-PAY-PARTIAL-REVERSE",
        reversesId: paid.id,
      },
      201,
      reviewer.headers,
    )
    const delivery = {
      ...formEvidence,
      stage: "DELIVERED",
      lastPaymentDate: "2026-11-20",
      deliveredDate: "2026-11-20",
    }
    await post(formPath, delivery, 409)
    await post(
      settlementPath,
      {
        ...paymentEvidence,
        amount: item.netAmount!.toFixed(2),
        reference: "FINAL-PAY-FULL",
      },
      201,
      reviewer.headers,
    )
    await post(formPath, { ...delivery, lastPaymentDate: "2026-11-19" }, 409)
    const delivered = (await post(formPath, delivery, 201)) as {
      events: { evidence: string }[]
    }
    assert.match(delivered.events.at(-1)!.evidence, /Timing: same day/)
    await post(formPath, delivery, 409)
    assert.deepEqual(
      await prisma.payrollPayslip.findUniqueOrThrow({
        where: { itemId: item.id },
      }),
      published,
    )
  },
)

test(
  "an earlier approved salary can anchor a benefit-only final statement",
  { timeout: 90_000 },
  async (t) => {
    if (process.env.PAYROLL_FINAL_PAY_NATIVE === "1") {
      t.skip("Runs separately in its own embedded fixture")
      return
    }
    const { prisma, base } = await startPayrollDisposableApp(t)
    const author = await payrollActor(prisma, "benefit-final-preparer", "ADMIN")
    const reviewer = await payrollActor(
      prisma,
      "benefit-final-reviewer",
      "ADMIN",
    )
    const employee = await prisma.employee.create({
      data: {
        employeeId: "FINAL-BENEFIT",
        fullName: "Synthetic separated benefit recipient",
        employmentType: "FULL_TIME",
        startDate: new Date("2024-01-01"),
      },
    })
    const post = async (
      path: string,
      body: object,
      status: number,
      headers = author.headers,
    ) => {
      const result = await payrollRequest(base, headers, path, body)
      assert.equal(result.status, status, JSON.stringify(result.json))
      return result.json
    }
    const compensation = "/compensation/" + employee.id
    const employment = (await post(
      compensation + "/employment-periods",
      {
        startDate: "2024-01-01",
        lastEmployedDate: "2026-09-30",
        separationReason: "Synthetic resignation",
        reason: "Verified synthetic employment period",
      },
      201,
    )) as { id: string }
    await post(
      compensation + "/versions",
      {
        payType: "MONTHLY",
        baseRate: "30000",
        effectiveFrom: "2024-01-01",
        currency: "PHP",
        changeReason: "Verified synthetic salary",
        components: [],
      },
      201,
    )
    const schedule = await prisma.payrollConfiguration.create({
      data: {
        frequency: "MONTHLY",
        effectiveFrom: new Date("2026-01-01"),
        changeReason: "Synthetic schedule",
        createdById: author.user.id,
      },
    })
    const newRun = async (startDate: string, endDate: string) => {
      const period = await prisma.payrollPeriod.create({
        data: {
          configurationId: schedule.id,
          startDate: new Date(startDate),
          endDate: new Date(endDate),
          cutoffLabel: startDate,
          createdById: author.user.id,
        },
      })
      return prisma.payrollRun.create({
        data: { periodId: period.id, createdById: author.user.id },
      })
    }
    const prior = await newRun("2026-09-01", "2026-09-30")
    await post(`/runs/${prior.id}/calculate`, {}, 200)
    const salary = await prisma.payrollRunCalculation.findFirstOrThrow({
      where: { runId: prior.id },
    })
    await post(`/runs/${prior.id}/submit`, { calculationId: salary.id }, 200)
    await post(
      `/runs/${prior.id}/approve`,
      { calculationId: salary.id },
      200,
      reviewer.headers,
    )
    await prisma.employee.update({
      where: { id: employee.id },
      data: { status: "INACTIVE" },
    })
    const final = await newRun("2026-10-01", "2026-10-31")
    const path = "/runs/" + final.id
    await post(
      path + "/final-pay/" + employee.id,
      {
        employmentPeriodId: employment.id,
        cause: "NONE",
        serviceMonths: 32,
        thirteenthMonthIneligibilityEvidence:
          "Reviewer verified this fixture is not eligible for 13th month pay.",
        evidence: "Verified resignation and prior 13th month evidence",
        contributionEvidence:
          "Verified test-only treatment for the contractual payment",
        salaryAccountedEvidence:
          "Reviewed previously approved salary and contribution treatment",
        contractual: {
          amount: "1000",
          taxTreatment: "VERIFIED_TAXABLE",
          evidence: "Verified synthetic contract and taxable treatment",
        },
      },
      201,
    )
    await post(
      path + "/withholding-inputs/" + employee.id,
      {
        payDate: "2026-10-15",
        confirmed: true,
        mode: "TERMINATION",
        wageStatus: "REGULAR",
        previousEmployer: null,
        openingBenefitExemption: "0",
        classifications: [],
        evidenceReference: "Verified synthetic terminal withholding",
        yearEnd: {
          taxable: "250000",
          withheld: "0",
          reference: "Verified synthetic income and withholding",
        },
      },
      201,
    )
    await post(path + "/calculate", {}, 200)
    const result = await prisma.payrollRunCalculation.findFirstOrThrow({
      where: { runId: final.id },
      include: { items: { include: { components: true } } },
    })
    assert.equal(
      result.status,
      "COMPLETE",
      JSON.stringify(result.items[0]?.blocks),
    )
    assert.ok(
      result.items[0]!.components.every(
        (line) => line.componentType !== "BASE_EARNING",
      ),
    )
    assert.equal(result.netTotal.toFixed(2), "850.00")
    await post(path + "/submit", { calculationId: result.id }, 200)
    await post(
      path + "/approve",
      { calculationId: result.id },
      200,
      reviewer.headers,
    )
    await post(path + "/generate-payslips", {}, 200)
    await post(path + "/publish-payslips", {}, 200)
    assert.deepEqual(
      await prisma.payrollRunCalculation.findUnique({
        where: { id: salary.id },
      }),
      salary,
    )
  },
)
