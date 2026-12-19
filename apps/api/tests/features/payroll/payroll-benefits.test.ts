import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { test } from "node:test"
import { Prisma } from "../../../src/generated/prisma/client.js"
import { thirteenthMonthEntitlement } from "../../../src/features/payroll/payroll-benefits.js"
import { startPayrollDisposableApp } from "../../support/payroll-disposable-app.js"
import { payrollActor, payrollRequest } from "../../support/pg033-payroll.js"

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
  "an independent December release pays a verified benefit after November approval",
  { timeout: 90_000 },
  async (t) => {
    t.mock.timers.enable({
      apis: ["Date"],
      now: new Date("2026-12-31T12:00:00Z"),
    })
    const { prisma, base } = await startPayrollDisposableApp(t)
    const author = await payrollActor(prisma, "release-author", "ADMIN")
    const reviewer = await payrollActor(prisma, "release-reviewer", "ADMIN")
    const employee = await prisma.employee.create({
      data: {
        employeeId: "BENEFIT-RELEASE-001",
        fullName: "Synthetic December employee",
        startDate: new Date("2026-01-01"),
        employmentType: "FULL_TIME",
      },
    })
    const post = async (
      path: string,
      body: object,
      status: number,
      headers = author.headers,
    ) => {
      const response = await payrollRequest(base, headers, path, body)
      assert.equal(response.status, status, JSON.stringify(response.json))
      return response.json
    }
    const comp = `/compensation/${employee.id}`
    await post(
      comp + "/employment-periods",
      {
        startDate: "2026-01-01",
        lastEmployedDate: null,
        reason: "Verified synthetic employment",
      },
      201,
    )
    await post(
      comp + "/versions",
      {
        payType: "MONTHLY",
        baseRate: "27400.00",
        effectiveFrom: "2026-01-01",
        changeReason: "Synthetic verified salary",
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
        changeReason: "Synthetic monthly payroll schedule",
      },
    })
    const novemberPeriod = await prisma.payrollPeriod.create({
      data: {
        configurationId: schedule.id,
        startDate: new Date("2026-11-01"),
        endDate: new Date("2026-11-30"),
        cutoffLabel: "November",
        createdById: author.user.id,
      },
    })
    const november = await prisma.payrollRun.create({
      data: { periodId: novemberPeriod.id, createdById: author.user.id },
    })
    await post(`/runs/${november.id}/calculate`, {}, 200)
    const salary = await prisma.payrollRunCalculation.findFirstOrThrow({
      where: { runId: november.id },
    })
    await post(`/runs/${november.id}/submit`, { calculationId: salary.id }, 200)
    await post(
      `/runs/${november.id}/approve`,
      { calculationId: salary.id },
      200,
      reviewer.headers,
    )
    const created = (await post(
      "/runs/december-benefit-release",
      { verifiedThrough: "2026-12-20" },
      201,
    )) as { id: string; period: { isBenefitRelease: boolean } }
    assert.equal(created.period.isBenefitRelease, true)
    await post(
      "/runs/december-benefit-release",
      { verifiedThrough: "2026-12-20" },
      409,
    )
    const release = `/runs/${created.id}`
    const evidence = {
      kind: "THIRTEENTH_MONTH",
      taxClass: "ANNUAL_BENEFIT",
      earningYear: 2026,
      reference: "DECEMBER-RELEASE-001",
      evidence: "Verified annual salary register",
      sssEvidence: "Verified unchanged basis",
      philHealthEvidence: "Verified unchanged basis",
      pagIbigEvidence: "Verified unchanged basis",
      unchangedStatutoryBases: true,
      rankAndFile: true,
      minimumServiceVerified: true,
      externalEarnings: "317000.00",
      integratedEarnings: "0.00",
      priorExternalInstallments: "0.00",
    }
    await post(`${release}/benefits/${employee.id}`, evidence, 201)
    const attachmentPath = `${release}/benefits/${employee.id}`
    const attachmentText = "Verified synthetic annual earnings"
    const withFile = (await post(
      attachmentPath,
      {
        ...evidence,
        evidence: "",
        evidenceFile: {
          uploadId: randomUUID(),
          name: "earnings.txt",
          mimeType: "text/plain",
          content: Buffer.from(attachmentText).toString("base64"),
        },
        decemberEarnedThrough: "2026-12-20",
        decemberEarnedAmount: "1200.00",
        decemberEarningsReference:
          "Verified performed work, December 1 through 20",
      },
      201,
    )) as { id: string }
    const download = await fetch(
      `${base}/payroll${attachmentPath}/evidence/${withFile.id}`,
      { headers: reviewer.headers },
    )
    assert.equal(download.status, 200)
    assert.match(
      download.headers.get("content-disposition") ?? "",
      /^attachment/,
    )
    assert.equal(await download.text(), attachmentText)
    const wrongScope = await fetch(
      `${base}/payroll/runs/${november.id}/benefits/${employee.id}/evidence/${withFile.id}`,
      { headers: reviewer.headers },
    )
    assert.equal(wrongScope.status, 404)
    await post(
      `${release}/withholding-inputs/${employee.id}`,
      {
        payDate: "2026-12-24",
        confirmed: true,
        mode: "PERIODIC",
        wageStatus: "REGULAR",
        previousEmployer: null,
        openingBenefitExemption: "0.00",
        classifications: [],
        evidenceReference: "Verified annual benefit exemption balance",
      },
      201,
    )
    await post(`${release}/calculate`, {}, 200)
    const calculated = await prisma.payrollRunCalculation.findFirstOrThrow({
      where: { runId: created.id },
      include: { items: { include: { components: true } } },
    })
    assert.equal(
      calculated.status,
      "COMPLETE",
      JSON.stringify(calculated.items[0]?.blocks),
    )
    assert.equal(calculated.netTotal.toFixed(2), "28800.00")
    assert.equal(
      calculated.items[0]?.components.some(
        ({ componentType }) => componentType === "BASE_EARNING",
      ),
      false,
    )
    await post(`${release}/submit`, { calculationId: calculated.id }, 200)
    await post(
      `${release}/approve`,
      { calculationId: calculated.id },
      200,
      reviewer.headers,
    )
    assert.equal(
      (
        await prisma.payrollRun.findUniqueOrThrow({
          where: { id: november.id },
        })
      ).calculationCount,
      1,
    )
    const settlement = `${release}/reconciliation/verified-settlements`
    const payment = {
      itemId: calculated.items[0]!.id,
      amount: "500.00",
      paymentDate: "2026-12-24",
      method: "BANK_TRANSFER",
      reference: "DECEMBER-RELEASE-PARTIAL",
      evidence: "Synthetic bank receipt",
      reason: "Verified synthetic payment",
      confirmedLive: true,
    }
    const partial = (await post(
      settlement,
      payment,
      201,
      reviewer.headers,
    )) as { id: string }
    await post(settlement, payment, 409, reviewer.headers)
    await post(
      settlement,
      {
        ...payment,
        reference: "DECEMBER-RELEASE-REVERSAL",
        reversesId: partial.id,
      },
      201,
      reviewer.headers,
    )
    await post(
      settlement,
      { ...payment, reference: "DECEMBER-RELEASE-FULL", amount: "28800.00" },
      201,
      reviewer.headers,
    )

    const decemberPeriod = await prisma.payrollPeriod.create({
      data: {
        configurationId: schedule.id,
        startDate: new Date("2026-12-01"),
        endDate: new Date("2026-12-31"),
        cutoffLabel: "December",
        createdById: author.user.id,
      },
    })
    const december = await prisma.payrollRun.create({
      data: { periodId: decemberPeriod.id, createdById: author.user.id },
    })
    const regular = `/runs/${december.id}`
    await post(
      comp + "/statutory-bases",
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
    await post(
      `${regular}/benefits/${employee.id}`,
      { ...evidence, reference: "DECEMBER-RELEASE-FINAL-ADJUSTMENT" },
      201,
    )
    await post(
      `${regular}/withholding-inputs/${employee.id}`,
      {
        payDate: "2026-12-31",
        confirmed: true,
        mode: "YEAR_END",
        wageStatus: "REGULAR",
        previousEmployer: null,
        openingBenefitExemption: "0.00",
        classifications: [],
        evidenceReference: "Verified annual benefit exemption balance",
        yearEnd: {
          taxable: "280000.00",
          withheld: "0.00",
          reference: "Synthetic annual payroll register",
        },
      },
      201,
    )
    await post(`${regular}/calculate`, {}, 200)
    const finalized = await prisma.payrollRunCalculation.findFirstOrThrow({
      where: { runId: december.id },
      include: { items: { include: { components: true } } },
    })
    assert.equal(
      finalized.status,
      "COMPLETE",
      JSON.stringify(finalized.items[0]?.blocks),
    )
    const linked = finalized.items[0]?.components.find(
      ({ name }) => name === "13th month pay",
    )
    assert.equal(linked?.amount?.toFixed(2), "2183.33")
    assert.equal(
      (linked?.metadata as { previousInstallments: string })
        .previousInstallments,
      "28800.00",
    )
    await post(`${regular}/submit`, { calculationId: finalized.id }, 200)
    const approvals = await Promise.all(
      [1, 2].map(() =>
        payrollRequest(base, reviewer.headers, `${regular}/approve`, {
          calculationId: finalized.id,
        }),
      ),
    )
    assert.deepEqual(approvals.map(({ status }) => status).sort(), [200, 409])
  },
)

test(
  "benefits use the tax accumulator and are claimed once on concurrent approval",
  { timeout: 90_000 },
  async (t) => {
    t.mock.timers.enable({
      apis: ["Date"],
      now: new Date("2026-12-31T12:00:00Z"),
    })
    const { prisma, base } = await startPayrollDisposableApp(t)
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
      return result.json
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
      integratedEarnings: "0.00",
      priorExternalInstallments: "0.00",
    }
    await post(path, input, 403, reader.headers)
    await post(path, { ...input, evidence: "" }, 201)
    await post(path, { ...input, taxClass: "SUPPLEMENTARY" }, 400)
    await post(
      path,
      {
        ...input,
        decemberEarnedThrough: "2026-12-01",
        decemberEarnedAmount: "1200.00",
      },
      400,
    )
    await post(
      path,
      {
        ...input,
        decemberEarnedThrough: "2026-12-25",
        decemberEarnedAmount: "1200.00",
        decemberEarningsReference: "Synthetic out-of-window evidence",
      },
      400,
    )
    await post(path, input, 201)
    await post(
      `/runs/${run.id}/withholding-inputs/${employee.id}`,
      {
        payDate: "2026-12-02",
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
    await post(
      path,
      { kind: "FIXED_BONUS", amount: "1000.00", reference: input.reference },
      201,
    )
    const historyResponse = await payrollRequest(
      base,
      author.headers,
      compensation + "/additional-earnings?page=1",
    )
    assert.equal(historyResponse.status, 200)
    const history = historyResponse.json as {
      rows: { kind: string; revision: number; amount: string | null }[]
    }
    assert.ok(
      history.rows.some(
        (entry) =>
          entry.kind === "FIXED_BONUS" &&
          entry.amount === "1000.00" &&
          entry.revision === 3,
      ),
    )
    const proposed = {
      payType: "MONTHLY",
      baseRate: "27400.00",
      effectiveFrom: "2026-11-01",
      changeReason: "Synthetic revision preview",
      currency: "PHP",
      components: [],
    }
    const runBeforePreview = await prisma.payrollRun.findUniqueOrThrow({
      where: { id: run.id },
    })
    const versionsBeforePreview = await prisma.employeeCompensation.count({
      where: { employeeId: employee.id },
    })
    const auditBeforePreview = await prisma.workforceManagementChange.count({
      where: { subjectId: run.id },
    })
    const benefitClaimsBeforePreview = await prisma.payrollBenefitClaim.count()
    const taxSnapshotsBeforePreview = await prisma.payrollTaxSnapshot.count()
    await post(
      compensation + "/preview",
      { runId: run.id, proposed },
      403,
      reader.headers,
    )
    await post(
      compensation + "/preview",
      { runId: run.id, proposed: { ...proposed, effectiveFrom: "2026-12-01" } },
      409,
    )
    const pendingPreview = (await post(
      compensation + "/preview",
      { runId: run.id, proposed },
      200,
    )) as {
      preview: {
        status: string
        grossAmount: string | null
        blocks: { code: string }[]
        components: { name: string }[]
      }
    }
    assert.equal(pendingPreview.preview.status, "BLOCKED")
    assert.equal(pendingPreview.preview.grossAmount, null)
    assert.ok(
      pendingPreview.preview.blocks.some(
        ({ code }) => code === "BENEFIT_REVIEW_REQUIRED",
      ),
    )
    assert.equal(
      pendingPreview.preview.components.some(
        ({ name }) => name === "Fixed one-time bonus",
      ),
      false,
    )
    assert.equal(
      await prisma.payrollRunCalculation.count({ where: { runId: run.id } }),
      0,
    )
    assert.equal(
      await prisma.employeeCompensation.count({
        where: { employeeId: employee.id },
      }),
      versionsBeforePreview,
    )
    assert.equal(
      await prisma.workforceManagementChange.count({
        where: { subjectId: run.id },
      }),
      auditBeforePreview,
    )
    assert.equal(
      await prisma.payrollBenefitClaim.count(),
      benefitClaimsBeforePreview,
    )
    assert.equal(
      await prisma.payrollTaxSnapshot.count(),
      taxSnapshotsBeforePreview,
    )
    assert.deepEqual(
      await prisma.payrollRun.findUniqueOrThrow({ where: { id: run.id } }),
      runBeforePreview,
    )
    await post(`/runs/${run.id}/calculate`, {}, 200)
    const pending = await prisma.payrollRunCalculation.findFirstOrThrow({
      where: { runId: run.id },
      orderBy: { revision: "desc" },
      include: { items: { include: { components: true } } },
    })
    assert.match(
      JSON.stringify(pending.items[0]?.blocks),
      /BENEFIT_REVIEW_REQUIRED/,
    )
    assert.equal(pending.items[0]?.grossAmount, null)
    assert.equal(
      pending.items[0]?.components.some(
        (line) => line.name === "Fixed one-time bonus",
      ),
      false,
    )
    await post(
      path,
      {
        kind: "FIXED_BONUS",
        amount: "1000.00",
        correctsReference: "OLD-AWARD",
      },
      400,
    )
    await post(
      path,
      {
        ...input,
        decemberEarnedThrough: "2026-12-02",
        decemberEarnedAmount: "1200.00",
        decemberEarningsReference: "Synthetic verified completed December work",
      },
      201,
    )
    const runBeforeVerifiedPreview = await prisma.payrollRun.findUniqueOrThrow({
      where: { id: run.id },
    })
    const verifiedPreview = (await post(
      compensation + "/preview",
      { runId: run.id, proposed },
      200,
    )) as {
      preview: {
        status: string
        grossAmount: string | null
        deductionsAmount: string | null
        netAmount: string | null
        components: { name: string; amount: string | null }[]
      }
    }
    assert.equal(verifiedPreview.preview.status, "CALCULATED")
    const changedPreview = (await post(
      compensation + "/preview",
      { runId: run.id, proposed: { ...proposed, baseRate: "30000.00" } },
      200,
    )) as {
      preview: {
        status: string
        grossAmount: string | null
        components: { componentType: string; amount: string | null }[]
      }
    }
    assert.equal(changedPreview.preview.status, "CALCULATED")
    assert.equal(
      changedPreview.preview.components.find(
        ({ componentType }) => componentType === "BASE_EARNING",
      )?.amount,
      "30000.00",
    )
    assert.notEqual(
      changedPreview.preview.grossAmount,
      verifiedPreview.preview.grossAmount,
    )
    assert.equal(
      verifiedPreview.preview.components.find(
        ({ name }) => name === "13th month pay",
      )?.amount,
      "28800.00",
    )
    assert.deepEqual(
      await prisma.payrollRun.findUniqueOrThrow({ where: { id: run.id } }),
      runBeforeVerifiedPreview,
    )
    assert.equal(
      await prisma.employeeCompensation.count({
        where: { employeeId: employee.id },
      }),
      versionsBeforePreview,
    )
    await post(compensation + "/versions", proposed, 201)
    await post(`/runs/${run.id}/calculate`, {}, 200)
    const decemberPreview = await prisma.payrollRunCalculation.findFirstOrThrow(
      {
        where: { runId: run.id },
        orderBy: { revision: "desc" },
        include: { items: { include: { components: true } } },
      },
    )
    assert.equal(
      decemberPreview.items[0]?.components
        .find((line) => line.name === "13th month pay")
        ?.amount?.toFixed(2),
      "28800.00",
    )
    const calculation = decemberPreview
    assert.equal(
      calculation.items[0]?.grossAmount?.toFixed(2),
      verifiedPreview.preview.grossAmount,
    )
    assert.equal(
      calculation.items[0]?.deductionsAmount?.toFixed(2),
      verifiedPreview.preview.deductionsAmount,
    )
    assert.equal(
      calculation.items[0]?.netAmount?.toFixed(2),
      verifiedPreview.preview.netAmount,
    )
    const lines = calculation.items[0]!.components
    const benefit = lines.find((line) => line.name === "13th month pay")
    assert.equal(benefit?.amount?.toFixed(2), "28800.00")
    const evidence = benefit!.metadata as {
      eligibleEarnings: string
      earningsSourceIds: string
    }
    assert.equal(evidence.eligibleEarnings, "345600.00")
    assert.equal(JSON.parse(evidence.earningsSourceIds).employment.length, 2)
    const sourceIds = JSON.parse(evidence.earningsSourceIds).lines as string[]
    assert.equal(sourceIds.length, 3)
    assert.equal(new Set(sourceIds).size, 3)
    const tax = lines.find((line) => line.name === "BIR withholding tax")
    const allocations = JSON.parse(
      (tax!.metadata as { benefitAllocations: string }).benefitAllocations,
    )
    assert.deepEqual(allocations, [
      { inputId: benefit?.sourceId, exempt: "10000.00", taxable: "18800.00" },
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
    assert.deepEqual(claims, [{ amount: "28800.00" }])
    const settlementPath = `/runs/${run.id}/reconciliation/verified-settlements`
    const early = await payrollRequest(base, reviewer.headers, settlementPath, {
      itemId: calculation.items[0]!.id,
      amount: "500.00",
      paymentDate: "2026-12-01",
      method: "BANK_TRANSFER",
      reference: "BENEFIT-TEST-EARLY-TRANSFER",
      evidence: "Synthetic transfer before the verified earnings date",
      reason: "Verified synthetic transfer",
      confirmedLive: true,
    })
    assert.equal(early.status, 201)
    assert.equal(
      (early.json as { paymentBeforeVerifiedEarnings: boolean })
        .paymentBeforeVerifiedEarnings,
      true,
    )
    assert.equal("taxPaymentPeriodMismatch" in (early.json as object), false)
    const held = await payrollRequest(
      base,
      reviewer.headers,
      compensation + "/benefit-installments",
    )
    assert.equal(
      (held.json as { installments: { state: string; netPaid: string }[] })
        .installments[0]?.state,
      "REVIEW_REQUIRED",
    )
    assert.equal(
      (held.json as { installments: { netPaid: string }[] }).installments[0]
        ?.netPaid,
      "500.00",
    )
    await post(
      settlementPath,
      {
        itemId: calculation.items[0]!.id,
        amount: "500.00",
        paymentDate: "2026-12-02",
        method: "BANK_TRANSFER",
        reference: "BENEFIT-TEST-EARLY-REVERSAL",
        evidence: "Synthetic reversal of early transfer",
        reason: "Verified synthetic reversal",
        confirmedLive: true,
        reversesId: (early.json as { id: string }).id,
      },
      201,
      reviewer.headers,
    )
    await post(
      settlementPath,
      {
        itemId: calculation.items[0]!.id,
        amount: "500.00",
        paymentDate: "2026-12-02",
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
      paymentDate: "2026-12-02",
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
    assert.equal((await paymentStatus()).verifiedGross, "28800.00")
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
    const savedBonus = (await post(nextPath, bonus, 201)) as { id: string }
    await post(`/runs/${next.id}/calculate`, {}, 200)
    const repeated = await prisma.payrollRunCalculation.findFirstOrThrow({
      where: { runId: next.id },
      include: { items: true },
    })
    assert.match(
      JSON.stringify(repeated.items[0]!.blocks),
      /authorized contribution review/,
    )
    const bonusVerification = {
      verifiesInputId: savedBonus.id,
      evidence: bonus.evidence,
      sssEvidence: bonus.sssEvidence,
      philHealthEvidence: bonus.philHealthEvidence,
      pagIbigEvidence: bonus.pagIbigEvidence,
      unchangedStatutoryBases: true,
      amount: "99999.00",
      reference: "must-not-replace-reference",
    }
    const verified = (await post(nextPath, bonusVerification, 201)) as {
      reference: string
    }
    assert.equal(verified.reference, "SYNTHETIC-BONUS")
    await post(nextPath, bonusVerification, 409)
    const other = {
      ...bonus,
      kind: "OTHER_EARNINGS",
      reference: "synthetic-other-award",
      earningName: "Synthetic approved award",
      amount: "350.00",
      unchangedStatutoryBases: true,
      taxTreatmentConfirmed: true,
      notWorkPremium: true,
    }
    await post(nextPath, { ...other, taxTreatmentConfirmed: false }, 400)
    await post(nextPath, { ...other, notWorkPremium: false }, 400)
    await post(nextPath, { ...other, taxClass: "ANNUAL_BENEFIT" }, 400)
    await post(nextPath, other, 201)
    await post(
      nextPath,
      {
        ...input,
        reference: "synthetic-second-installment",
        reconcilePriorInstallments: true,
      },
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
    const otherLine = revised.items[0]?.components.find(
      (line) => line.name === other.earningName,
    )
    assert.equal(otherLine?.amount?.toFixed(2), "350.00")
    assert.equal(
      (otherLine?.metadata as { benefitKind: string }).benefitKind,
      "OTHER_EARNINGS",
    )
    assert.equal(
      (otherLine?.metadata as { benefitTaxClass: string }).benefitTaxClass,
      "SUPPLEMENTARY",
    )
    assert.equal(
      (otherLine?.metadata as { taxTreatmentConfirmed: boolean })
        .taxTreatmentConfirmed,
      true,
    )
    assert.equal(
      (otherLine?.metadata as { notWorkPremium: boolean }).notWorkPremium,
      true,
    )
    const installment = revised.items[0]?.components.find(
      (line) => line.name === "13th month pay",
    )
    assert.equal(installment?.amount?.toFixed(2), "2183.33")
    assert.deepEqual(
      JSON.parse(
        (installment?.metadata as { priorInstallmentComponentIds: string })
          .priorInstallmentComponentIds,
      ),
      [benefit?.id],
    )
    const priorBalances = JSON.parse(
      (installment?.metadata as { priorInstallmentBalances: string })
        .priorInstallmentBalances,
    ) as { state: string; netPaid: string; gross: string }[]
    assert.equal(priorBalances.length, 1)
    assert.equal(priorBalances[0]?.state, "PARTIALLY_PAID")
    assert.equal(priorBalances[0]?.netPaid, "500.00")
    assert.equal(priorBalances[0]?.gross, "28800.00")
    assert.equal(
      (installment?.metadata as { paidInstallments: string }).paidInstallments,
      "0.00",
    )
    assert.equal(
      (installment?.metadata as { reservedInstallments: string })
        .reservedInstallments,
      "28800.00",
    )
    assert.equal(
      (installment?.metadata as { previousInstallments: string })
        .previousInstallments,
      "28800.00",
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
    const later = await newRun("2027-01-01", "2027-01-31")
    await post(`/runs/${later.id}/benefits/${employee.id}`, other, 409)
    await assert.rejects(
      prisma.$executeRaw`DELETE FROM "PayrollBenefitClaim"`,
      /append-only/,
    )
  },
)
