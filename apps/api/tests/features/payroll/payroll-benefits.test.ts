import assert from "node:assert/strict"
import { randomBytes } from "node:crypto"
import { test, type TestContext } from "node:test"
import pg from "pg"
import { createApp } from "../../../src/app.js"
import { disconnectPrisma, getPrisma } from "../../../src/lib/db.js"
import { Prisma } from "../../../src/generated/prisma/client.js"
import { thirteenthMonthEntitlement } from "../../../src/features/payroll/payroll-benefits.js"
import {
  closeServer,
  listen,
  startPgliteApp,
} from "../../support/pglite-app.js"
import { payrollActor, payrollRequest } from "../../support/pg033-payroll.js"

async function fixture(t: TestContext) {
  if (process.env.PAYROLL_BENEFITS_NATIVE !== "1") return startPgliteApp(t)
  const password = process.env.PAYROLL_POSTGRES_TEST_PASSWORD
  assert.match(password ?? "", /^[a-f0-9]{32}$/)
  const ownedUrl = `postgresql://payroll_91b:${password}@127.0.0.1:55433/nexus_payroll_91b?sslmode=disable`
  assert.equal(
    process.env.DATABASE_URL === ownedUrl &&
      process.env.DIRECT_URL === ownedUrl,
    true,
  )
  assert.equal(process.env.NODE_ENV, "test")
  const db = new pg.Client({ connectionString: ownedUrl })
  await db.connect()
  t.after(() => db.end())
  const { rows } = await db.query(
    "SELECT current_setting('data_directory') AS directory, version()",
  )
  assert.match(
    rows[0].directory,
    /[/\\]phase3-native-windows[/\\]cluster-[a-f0-9]{32}$/,
  )
  assert.match(rows[0].version, /^PostgreSQL /)
  const prisma = getPrisma()!
  assert.equal(await prisma.payrollConfiguration.count(), 0)
  process.env.JWT_SECRET = randomBytes(32).toString("base64url")
  const { server, origin } = await listen(createApp())
  t.after(async () => {
    await closeServer(server)
    await disconnectPrisma()
  })
  return { prisma, base: origin + "/api" }
}

test("13th month entitlement rounds once after division", () => {
  assert.equal(
    thirteenthMonthEntitlement(new Prisma.Decimal("344400")).toFixed(2),
    "28700.00",
  )
  assert.equal(
    thirteenthMonthEntitlement(new Prisma.Decimal("109600")).toFixed(2),
    "9133.33",
  )
})

test(
  "benefits use the tax accumulator and are claimed once on concurrent approval",
  { timeout: 90_000 },
  async (t) => {
    const { prisma, base } = await fixture(t)
    const author = await payrollActor(prisma, "benefit-author", "ADMIN")
    const reviewer = await payrollActor(prisma, "benefit-reviewer", "ADMIN")
    const reader = await payrollActor(prisma, "benefit-reader", "SUPERADMIN")
    const employee = await prisma.employee.create({
      data: {
        employeeId: "BENEFIT-001",
        fullName: "Synthetic benefit employee",
        startDate: new Date("2026-01-01"),
        employmentType: "FULL_TIME",
      },
    })
    const post = async (
      path: string,
      body: object,
      code: number,
      headers = author.headers,
    ) => {
      const result = await payrollRequest(base, headers, path, body)
      assert.equal(result.status, code, JSON.stringify(result.json))
    }
    const compensation = "/compensation/" + employee.id
    await post(
      compensation + "/employment-periods",
      {
        startDate: "2026-01-01",
        lastEmployedDate: "2026-03-31",
        separationReason: "Synthetic separation",
        reason: "Verified synthetic employment",
      },
      201,
    )
    await post(
      compensation + "/employment-periods",
      {
        startDate: "2026-07-01",
        lastEmployedDate: null,
        reason: "Verified synthetic rehire",
      },
      201,
    )
    await post(
      compensation + "/versions",
      {
        payType: "MONTHLY",
        baseRate: "24000.00",
        effectiveFrom: "2026-01-01",
        changeReason: "Synthetic monthly base",
        currency: "PHP",
        components: [],
      },
      201,
    )
    await post(
      compensation + "/versions",
      {
        payType: "MONTHLY",
        baseRate: "27400.00",
        effectiveFrom: "2026-07-01",
        changeReason: "Synthetic rehire salary",
        currency: "PHP",
        components: [],
      },
      201,
    )
    const schedule = await prisma.payrollConfiguration.create({
      data: {
        frequency: "MONTHLY",
        effectiveFrom: new Date("2026-01-01"),
        createdById: author.user.id,
        changeReason: "Synthetic benefits schedule",
      },
    })
    async function newRun(start: string, end: string) {
      const period = await prisma.payrollPeriod.create({
        data: {
          configurationId: schedule.id,
          startDate: new Date(start),
          endDate: new Date(end),
          cutoffLabel: "Synthetic " + start,
          createdById: author.user.id,
        },
      })
      return prisma.payrollRun.create({
        data: { periodId: period.id, createdById: author.user.id },
      })
    }
    let adjustmentTarget = ""
    for (const [start, end, amount] of [
      ["2026-03-01", "2026-03-31", "24000.00"],
      ["2026-07-01", "2026-07-31", "27400.00"],
    ]) {
      const source = await newRun(start!, end!)
      if (!adjustmentTarget) adjustmentTarget = source.id
      await post(`/runs/${source.id}/calculate`, {}, 200)
      const result = await prisma.payrollRunCalculation.findFirstOrThrow({
        where: { runId: source.id },
      })
      assert.equal(result.grossTotal.toFixed(2), amount)
      await post(`/runs/${source.id}/submit`, { calculationId: result.id }, 200)
      await post(
        `/runs/${source.id}/approve`,
        { calculationId: result.id },
        200,
        reviewer.headers,
      )
    }
    const adjustmentPeriod = await prisma.payrollPeriod.create({
      data: {
        configurationId: schedule.id,
        startDate: new Date("2026-03-01"),
        endDate: new Date("2026-03-31"),
        cutoffLabel: "Synthetic approved transition adjustment",
        isTransitionAdjustment: true,
        createdById: author.user.id,
      },
    })
    const adjustment = await prisma.payrollRun.create({
      data: {
        periodId: adjustmentPeriod.id,
        createdById: author.user.id,
        calculationCount: 1,
        transitionTargetRunId: adjustmentTarget,
        status: "PENDING_APPROVAL",
      },
    })
    const adjustmentRevision = await prisma.payrollRunCalculation.create({
      data: {
        runId: adjustment.id,
        revision: 1,
        createdById: author.user.id,
        status: "COMPLETE",
        calculatedItemCount: 1,
        grossTotal: "600.00",
        deductionsTotal: "0.00",
        netTotal: "600.00",
        inputSnapshot: {},
        items: {
          create: {
            employeeId: employee.id,
            employeeNameSnapshot: employee.fullName,
            employeeNumberSnapshot: employee.employeeId,
            employmentTypeSnapshot: "FULL_TIME",
            status: "CALCULATED",
            grossAmount: "600.00",
            deductionsAmount: "0.00",
            netAmount: "600.00",
            compensationSnapshot: [],
            attendanceSnapshot: {},
            warnings: [],
            blocks: [],
            components: {
              create: {
                componentType: "BASE_EARNING",
                status: "CALCULATED",
                name: "Monthly transition base pay",
                amount: "600.00",
                metadata: { payType: "MONTHLY" },
              },
            },
          },
        },
      },
    })
    await prisma.payrollApprovalEvent.create({
      data: {
        calculationId: adjustmentRevision.id,
        action: "PAYROLL_APPROVED",
        actorId: reviewer.user.id,
        actorName: "Synthetic reviewer",
      },
    })
    await prisma.payrollRun.update({
      where: { id: adjustment.id },
      data: { status: "APPROVED" },
    })
    await post(
      compensation + "/statutory-bases",
      {
        month: "2026-11-01",
        sss: "27400.00",
        philhealth: "27400.00",
        pagibig: "27400.00",
        confirmedStandardPrivateEmployee: true,
        evidenceReference: "Synthetic monthly bases",
      },
      201,
    )
    const run = await newRun("2026-11-01", "2026-11-30")
    const path = `/runs/${run.id}/benefits/${employee.id}`
    const input = {
      kind: "THIRTEENTH_MONTH",
      taxClass: "ANNUAL_BENEFIT",
      earningYear: 2026,
      reference: "synthetic-entitlement",
      evidence: "Verified opening earnings from synthetic salary register",
      sssEvidence: "Synthetic SSS review",
      philHealthEvidence: "Synthetic PhilHealth review",
      pagIbigEvidence: "Synthetic Pag-IBIG review",
      unchangedStatutoryBases: true,
      rankAndFile: true,
      minimumServiceVerified: true,
      externalEarnings: "265000.00",
    }
    await post(path, input, 403, reader.headers)
    await post(path, { ...input, evidence: "" }, 400)
    await post(path, { ...input, taxClass: "SUPPLEMENTARY" }, 400)
    await post(path, input, 201)
    await post(
      `/runs/${run.id}/withholding-inputs/${employee.id}`,
      {
        payDate: "2026-11-30",
        confirmed: true,
        mode: "PERIODIC",
        wageStatus: "REGULAR",
        previousEmployer: null,
        openingBenefitExemption: "80000.00",
        classifications: [],
        evidenceReference: "Synthetic verified opening exemption",
      },
      201,
    )
    await post(`/runs/${run.id}/calculate`, {}, 200)
    const calculation = await prisma.payrollRunCalculation.findFirstOrThrow({
      where: { runId: run.id },
      include: { items: { include: { components: true } } },
    })
    const lines = calculation.items[0]!.components
    const benefit = lines.find((line) => line.name === "13th month pay")
    assert.equal(benefit?.amount?.toFixed(2), "28700.00")
    const evidence = benefit!.metadata as {
      eligibleEarnings: string
      earningsSourceIds: string
    }
    assert.equal(evidence.eligibleEarnings, "344400.00")
    assert.equal(JSON.parse(evidence.earningsSourceIds).employment.length, 2)
    const sourceIds = JSON.parse(evidence.earningsSourceIds).lines as string[]
    assert.equal(sourceIds.length, 3)
    assert.equal(new Set(sourceIds).size, 3)
    const tax = lines.find((line) => line.name === "BIR withholding tax")
    const allocations = JSON.parse(
      (tax!.metadata as { benefitAllocations: string }).benefitAllocations,
    )
    assert.deepEqual(allocations, [
      { inputId: benefit?.sourceId, exempt: "10000.00", taxable: "18700.00" },
    ])
    const payload = { calculationId: calculation.id }
    await post(`/runs/${run.id}/submit`, payload, 200)
    const responses = await Promise.all(
      [1, 2].map(() =>
        payrollRequest(
          base,
          reviewer.headers,
          `/runs/${run.id}/approve`,
          payload,
        ),
      ),
    )
    assert.deepEqual(
      responses.map((result) => result.status).sort(),
      [200, 409],
    )
    const claims = await prisma.$queryRaw<
      { amount: string }[]
    >`SELECT amount::text FROM "PayrollBenefitClaim"`
    assert.deepEqual(claims, [{ amount: "28700.00" }])
    const settlementPath = `/runs/${run.id}/reconciliation/verified-settlements`
    await post(
      settlementPath,
      {
        itemId: calculation.items[0]!.id,
        amount: "500.00",
        paymentDate: "2026-11-30",
        method: "BANK_TRANSFER",
        reference: "BENEFIT-TEST-PARTIAL-MIXED",
        evidence: "Synthetic partial salary transfer",
        reason: "Verified synthetic transfer",
        confirmedLive: true,
      },
      201,
      reviewer.headers,
    )
    const paymentStatus = async () => {
      const response = await payrollRequest(
        base,
        reviewer.headers,
        compensation + "/benefit-installments",
      )
      assert.equal(response.status, 200)
      return (
        response.json as {
          installments: { state: string; verifiedGross: string }[]
        }
      ).installments[0]!
    }
    assert.equal((await paymentStatus()).state, "PARTIALLY_PAID")
    const remainder = {
      itemId: calculation.items[0]!.id,
      amount: calculation.items[0]!.netAmount!.minus(500).toFixed(2),
      paymentDate: "2026-11-30",
      method: "BANK_TRANSFER",
      reference: "BENEFIT-TEST-MIXED-REMAINDER",
      evidence: "Synthetic remainder of the mixed payroll obligation",
      reason: "Synthetic payment verification",
      confirmedLive: true,
    }
    const completed = await payrollRequest(
      base,
      reviewer.headers,
      settlementPath,
      remainder,
    )
    assert.equal(completed.status, 201, JSON.stringify(completed.json))
    assert.equal((await paymentStatus()).verifiedGross, "28700.00")
    await post(
      settlementPath,
      {
        ...remainder,
        reference: "BENEFIT-TEST-REVERSAL",
        reversesId: (completed.json as { id: string }).id,
      },
      201,
      reviewer.headers,
    )
    assert.equal((await paymentStatus()).verifiedGross, "0.00")
    const next = await newRun("2026-12-01", "2026-12-31")
    await post(
      compensation + "/statutory-bases",
      {
        month: "2026-12-01",
        sss: "27400.00",
        philhealth: "27400.00",
        pagibig: "27400.00",
        confirmedStandardPrivateEmployee: true,
        evidenceReference: "Synthetic December bases",
      },
      201,
    )
    const nextPath = `/runs/${next.id}/benefits/${employee.id}`
    await post(nextPath, input, 409)
    const bonus = {
      ...input,
      kind: "FIXED_BONUS",
      taxClass: "SUPPLEMENTARY",
      reference: "synthetic-bonus",
      amount: "1000",
      unchangedStatutoryBases: false,
    }
    await post(nextPath, bonus, 201)
    await post(`/runs/${next.id}/calculate`, {}, 200)
    const repeated = await prisma.payrollRunCalculation.findFirstOrThrow({
      where: { runId: next.id },
      include: { items: true },
    })
    assert.match(
      JSON.stringify(repeated.items[0]!.blocks),
      /authorized contribution review/,
    )
    await post(nextPath, { ...bonus, unchangedStatutoryBases: true }, 201)
    await post(
      nextPath,
      { ...input, reference: "synthetic-second-installment" },
      201,
    )
    await post(
      `/runs/${next.id}/withholding-inputs/${employee.id}`,
      {
        payDate: "2026-12-31",
        confirmed: true,
        mode: "YEAR_END",
        wageStatus: "REGULAR",
        previousEmployer: null,
        openingBenefitExemption: "80000.00",
        classifications: [],
        evidenceReference: "Synthetic verified opening exemption",
        yearEnd: {
          taxable: "280000.00",
          withheld: tax!.amount!.toFixed(2),
          reference: "Synthetic verified annual payroll register",
        },
      },
      201,
    )
    await post(`/runs/${next.id}/calculate`, {}, 200)
    const revised = await prisma.payrollRunCalculation.findFirstOrThrow({
      where: { runId: next.id },
      orderBy: { revision: "desc" },
      include: { items: { include: { components: true } } },
    })
    assert.equal(
      revised.status,
      "COMPLETE",
      JSON.stringify(revised.items[0]?.blocks),
    )
    assert.equal(
      revised.items[0]?.components
        .find((line) => line.name === "Fixed one-time bonus")
        ?.amount?.toFixed(2),
      "1000.00",
    )
    const installment = revised.items[0]?.components.find(
      (line) => line.name === "13th month pay",
    )
    assert.equal(installment?.amount?.toFixed(2), "2283.33")
    assert.equal(
      (installment?.metadata as { paidInstallments: string }).paidInstallments,
      "0.00",
    )
    assert.equal(
      (installment?.metadata as { reservedInstallments: string })
        .reservedInstallments,
      "28700.00",
    )
    assert.equal(
      (installment?.metadata as { previousInstallments: string })
        .previousInstallments,
      "28700.00",
    )
    await post(`/runs/${next.id}/submit`, { calculationId: revised.id }, 200)
    await post(
      `/runs/${next.id}/reject`,
      {
        calculationId: revised.id,
        reason: "Synthetic reviewer requested a recalculation",
      },
      200,
      reviewer.headers,
    )
    assert.equal(
      await prisma.$queryRaw<
        { total: number }[]
      >`SELECT count(*)::int AS total FROM "PayrollBenefitClaim"`.then(
        (rows) => rows[0]?.total,
      ),
      1,
    )
    await post(`/runs/${next.id}/calculate`, {}, 200)
    const corrected = await prisma.payrollRunCalculation.findFirstOrThrow({
      where: { runId: next.id },
      orderBy: { revision: "desc" },
    })
    assert.notEqual(corrected.id, revised.id)
    await post(`/runs/${next.id}/submit`, { calculationId: corrected.id }, 200)
    await post(
      `/runs/${next.id}/approve`,
      { calculationId: corrected.id },
      200,
      reviewer.headers,
    )
    await assert.rejects(
      prisma.$executeRaw`DELETE FROM "PayrollBenefitClaim"`,
      /append-only/,
    )
  },
)
