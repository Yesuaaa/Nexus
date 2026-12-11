import assert from "node:assert/strict"
import { test } from "node:test"
import { startPgliteApp } from "../../support/pglite-app.js"
import {
  payrollActor,
  payrollRequest,
  payrollRows,
  payrollSnapshot,
} from "../../support/pg033-payroll.js"
import { verifiedObligationBalance } from "../../../src/features/payroll/payroll-phase-one-evidence.js"
import { readTransitionEvidence } from "../../../src/features/payroll/payroll-transition-evidence.js"

test(
  "Phase 1 evidence is verified separately from immutable payroll obligations",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startPgliteApp(t)
    const { user, headers } = await payrollActor(
      prisma,
      "phase-one-reviewer",
      "ADMIN",
    )
    const viewer = await payrollActor(prisma, "phase-one-viewer", "SUPERADMIN")
    const seed = await payrollRows(prisma, user.id)
    const approved = await seed(1, { status: "APPROVED" })
    const draft = await seed(2, { status: "CALCULATED" })
    const before = await payrollSnapshot(prisma)
    const item = await prisma.payrollRunItem.findUniqueOrThrow({
      where: { id: approved.revision.item },
    })
    const employmentPath = `/compensation/${item.employeeId}/employment-periods`
    const employment = {
      startDate: "2026-01-01",
      lastEmployedDate: "2026-01-07",
      separationReason: "Voluntary departure",
      reason: "Confirmed by HR",
    }
    assert.equal(
      (await payrollRequest(base, viewer.headers, employmentPath, employment))
        .status,
      403,
    )
    assert.equal(
      (await payrollRequest(base, headers, employmentPath, employment)).status,
      201,
    )
    assert.equal(
      (
        await payrollRequest(base, headers, employmentPath, {
          ...employment,
          startDate: "2026-01-07",
          lastEmployedDate: null,
        })
      ).status,
      409,
    )
    await prisma.employee.update({
      where: { id: item.employeeId },
      data: { startDate: new Date("2026-01-11") },
    })
    const profileVerification = {
      ...employment,
      startDate: "2026-01-10",
      profileStartDate: "2026-01-11",
      lastEmployedDate: null,
      useProfileStart: true,
    }
    assert.equal(
      (
        await payrollRequest(
          base,
          viewer.headers,
          employmentPath,
          profileVerification,
        )
      ).status,
      403,
    )
    assert.equal(
      (
        await payrollRequest(base, headers, employmentPath, {
          ...profileVerification,
          profileStartDate: "2026-01-09",
        })
      ).status,
      409,
    )
    assert.equal(
      (await payrollRequest(base, headers, employmentPath, profileVerification))
        .status,
      201,
    )
    const history = await prisma.payrollEmploymentPeriod.findMany({
      where: { employeeId: item.employeeId },
    })
    assert.equal(history.length, 2)
    assert.ok(
      history.every((row) => row.verifiedById === user.id && row.verifiedAt),
    )

    const path = (runId: string) =>
      `/runs/${runId}/reconciliation/verified-settlements`
    const evidence = {
      itemId: item.id,
      amount: "10000.00",
      paymentDate: "2026-01-02",
      method: "BANK_TRANSFER",
      reference: "test-bank-001",
      evidence: "Synthetic bank statement row",
      reason: "Matched independently verified statement",
      confirmedLive: true,
    }
    const balance = async () =>
      verifiedObligationBalance(
        item.netAmount!,
        await prisma.payrollVerifiedSettlement.findMany({
          where: { itemId: item.id },
        }),
      )
    assert.equal((await balance()).state, "OUTSTANDING")
    assert.equal(
      (
        await payrollRequest(base, headers, path(approved.id), {
          ...evidence,
          confirmedLive: false,
        })
      ).status,
      400,
    )
    assert.equal(
      (
        await payrollRequest(base, headers, path(approved.id), {
          ...evidence,
          method: "SANDBOX",
        })
      ).status,
      400,
    )
    assert.equal(
      (
        await payrollRequest(base, headers, path(draft.id), {
          ...evidence,
          itemId: draft.revision.item,
        })
      ).status,
      404,
    )
    const first = await payrollRequest(
      base,
      headers,
      path(approved.id),
      evidence,
    )
    assert.equal(first.status, 201, JSON.stringify(first.json))
    assert.equal((await balance()).state, "PARTIALLY_PAID")
    assert.equal((await balance()).outstanding.toFixed(2), "31500.00")
    const reversal = {
      ...evidence,
      reference: "test-reversal-001",
      reversesId: (first.json as { id: string }).id,
    }
    assert.equal(
      (await payrollRequest(base, headers, path(approved.id), reversal)).status,
      201,
    )
    assert.equal((await balance()).state, "REVERSED")
    assert.equal((await balance()).outstanding.toFixed(2), "41500.00")
    assert.equal(
      (
        await payrollRequest(base, headers, path(approved.id), {
          ...reversal,
          reference: "test-duplicate-reversal",
        })
      ).status,
      409,
    )
    assert.equal(
      (
        await payrollRequest(base, headers, path(approved.id), {
          ...evidence,
          reference: "test-bank-final",
          amount: "41500.00",
        })
      ).status,
      201,
    )
    assert.equal((await balance()).state, "SETTLED")
    assert.equal((await balance()).outstanding.toFixed(2), "0.00")
    assert.deepEqual(await payrollSnapshot(prisma), before)
  },
)

test(
  "shortened transition counts prior approved dates independently of settlement",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startPgliteApp(t)
    const { user, headers } = await payrollActor(
      prisma,
      "phase-one-transition",
      "ADMIN",
    )
    const seed = await payrollRows(prisma, user.id)
    const prior = await seed(1)
    const item = await prisma.payrollRunItem.findUniqueOrThrow({
      where: { id: prior.revision.item },
      include: { calculation: { include: { run: true } } },
    })
    const day = (number: number) => new Date(Date.UTC(2026, 11, number))
    await prisma.payrollPeriod.update({
      where: { id: item.calculation.run.periodId },
      data: { startDate: day(1), endDate: day(7) },
    })
    await prisma.payrollRunItemComponent.create({
      data: {
        itemId: item.id,
        componentType: "BASE_EARNING",
        status: "CALCULATED",
        name: "Monthly base pay",
        amount: "9590.00",
        metadata: {
          payType: "MONTHLY",
          salarySegments: JSON.stringify([
            { startDate: "2026-12-01", endDate: "2026-12-07" },
          ]),
        },
      },
    })
    const configuration = await prisma.payrollConfiguration.create({
      data: {
        frequency: "SEMI_MONTHLY",
        firstCutoffDay: 10,
        effectiveFrom: day(8),
        createdById: user.id,
        changeReason: "Transition integration fixture",
      },
    })
    const period = {
      startDate: day(8),
      endDate: day(10),
      configurationId: configuration.id,
      configuration,
    }
    const read = () =>
      prisma.$transaction((tx) =>
        readTransitionEvidence(tx, period, [item.employeeId]),
      )
    assert.equal((await read()).coverage.size, 0)
    await prisma.employeeCompensation.create({
      data: {
        employeeId: item.employeeId,
        payType: "MONTHLY",
        baseRate: "27400.00",
        effectiveFrom: day(1),
        createdById: user.id,
        changeReason: "Fixture base salary",
      },
    })
    assert.equal(
      (
        await payrollRequest(
          base,
          headers,
          `/compensation/${item.employeeId}/employment-periods`,
          {
            startDate: "2026-12-01",
            lastEmployedDate: null,
            reason: "Verified employment fixture",
          },
        )
      ).status,
      201,
    )
    const nextPeriod = await prisma.payrollPeriod.create({
      data: {
        configurationId: configuration.id,
        startDate: day(8),
        endDate: day(10),
        cutoffLabel: "December 1–10",
        createdById: user.id,
      },
    })
    const next = await prisma.payrollRun.create({
      data: { periodId: nextPeriod.id, createdById: user.id },
    })
    const calculate = async () => {
      const response = await payrollRequest(
        base,
        headers,
        `/runs/${next.id}/calculate`,
        {},
      )
      assert.equal(response.status, 200, JSON.stringify(response.json))
      return prisma.payrollRunCalculation.findFirstOrThrow({
        where: { runId: next.id },
        orderBy: { revision: "desc" },
        include: { items: true },
      })
    }
    const unresolved = await calculate()
    assert.equal(unresolved.items[0]?.status, "REVIEW_REQUIRED")
    const denied = await payrollRequest(
      base,
      headers,
      `/runs/${next.id}/submit`,
      { calculationId: unresolved.id },
    )
    assert.equal(denied.status, 409)
    await prisma.payrollApprovalEvent.create({
      data: {
        calculationId: prior.revision.id,
        action: "PAYROLL_APPROVED",
        actorId: user.id,
        actorName: "Fixture reviewer",
      },
    })
    await prisma.payrollRun.update({
      where: { id: prior.id },
      data: { status: "APPROVED" },
    })
    const unpaid = await read()
    assert.equal(unpaid.obligations[0]?.state, "OUTSTANDING")
    assert.deepEqual(
      Object.values(unpaid.coverage.get(item.employeeId) ?? {}),
      [1, 1, 1, 1, 1, 1, 1],
    )
    const reconciled = await calculate()
    assert.equal(reconciled.revision, unresolved.revision + 1)
    assert.equal(reconciled.status, "COMPLETE")
    assert.equal(reconciled.items[0]?.grossAmount?.toFixed(2), "4110.00")
    const snapshot = reconciled.inputSnapshot as {
      transitionObligations: { itemId: string; state: string }[]
    }
    assert.equal(snapshot.transitionObligations[0]?.itemId, item.id)
    assert.equal(snapshot.transitionObligations[0]?.state, "OUTSTANDING")
    const payment = await payrollRequest(
      base,
      headers,
      `/runs/${prior.id}/reconciliation/verified-settlements`,
      {
        itemId: item.id,
        amount: "41500.00",
        paymentDate: "2026-12-08",
        method: "BANK_TRANSFER",
        reference: "fixture-transition",
        evidence: "Synthetic statement",
        reason: "Verified fixture payment",
        confirmedLive: true,
      },
    )
    assert.equal(payment.status, 201, JSON.stringify(payment.json))
    const paid = await read()
    assert.equal(paid.obligations[0]?.state, "SETTLED")
    assert.deepEqual(paid.coverage, unpaid.coverage)
  },
)

test(
  "linked transition adjustment is a distinct, immutable and settleable obligation",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startPgliteApp(t)
    const preparer = await payrollActor(prisma, "adjustment-preparer", "ADMIN")
    const reviewer = await payrollActor(prisma, "adjustment-reviewer", "ADMIN")
    const viewer = await payrollActor(prisma, "adjustment-viewer", "SUPERADMIN")
    const day = (value: number) => new Date(Date.UTC(2026, 11, value))
    const common = {
      createdById: preparer.user.id,
      changeReason: "Isolated transition fixture",
    }
    const previous = await prisma.payrollConfiguration.create({
      data: {
        ...common,
        frequency: "MONTHLY",
        effectiveFrom: day(1),
        effectiveTo: day(7),
      },
    })
    const next = await prisma.payrollConfiguration.create({
      data: {
        ...common,
        frequency: "SEMI_MONTHLY",
        firstCutoffDay: 10,
        effectiveFrom: day(8),
      },
    })
    const period = await prisma.payrollPeriod.create({
      data: {
        configurationId: next.id,
        startDate: day(8),
        endDate: day(10),
        cutoffLabel: "December 1–10",
        createdById: preparer.user.id,
      },
    })
    const target = await prisma.payrollRun.create({
      data: { periodId: period.id, createdById: preparer.user.id },
    })
    const employee = await prisma.employee.create({
      data: {
        employeeId: "transition-1",
        fullName: "Transition test employee",
        startDate: day(1),
        compensations: {
          create: {
            ...common,
            effectiveFrom: day(1),
            payType: "MONTHLY",
            baseRate: "27400.00",
          },
        },
      },
    })
    const request = (path: string, body: object, headers = preparer.headers) =>
      payrollRequest(base, headers, path, body)
    assert.equal(
      (
        await request(`/compensation/${employee.id}/employment-periods`, {
          startDate: "2026-12-01",
          lastEmployedDate: null,
          reason: "Verified fixture",
        })
      ).status,
      201,
    )
    const path = `/runs/${target.id}/reconciliation/transition-adjustment`
    assert.equal((await request(path, {}, viewer.headers)).status, 403)
    const prepared = await Promise.all([request(path, {}), request(path, {})])
    assert.ok(
      prepared.every(({ status }) => status === 200),
      JSON.stringify(prepared),
    )
    const adjustment = prepared[0]!.json as {
      id: string
      transitionTargetRunId: string
    }
    assert.deepEqual(prepared[1]!.json, prepared[0]!.json)
    assert.equal(adjustment.transitionTargetRunId, target.id)
    const calculate = (id: string) => request(`/runs/${id}/calculate`, {})
    const unresolved = await calculate(target.id)
    assert.equal(unresolved.status, 200)
    const draftPeriod = await prisma.payrollPeriod.create({
      data: {
        configurationId: previous.id,
        startDate: day(1),
        endDate: day(7),
        cutoffLabel: "Regular draft conflict",
        createdById: preparer.user.id,
      },
    })
    const conflicting = await prisma.payrollRun.create({
      data: { periodId: draftPeriod.id, createdById: preparer.user.id },
    })
    assert.equal((await calculate(adjustment.id)).status, 409)
    await prisma.payrollRun.update({
      where: { id: conflicting.id },
      data: { status: "REJECTED" },
    })
    const prep = await calculate(adjustment.id)
    assert.equal(prep.status, 200, JSON.stringify(prep.json))
    assert.equal((await calculate(adjustment.id)).status, 200)
    const revision = await prisma.payrollRunCalculation.findFirstOrThrow({
      where: { runId: adjustment.id },
      orderBy: { revision: "desc" },
      include: { items: { include: { components: true } } },
    })
    assert.equal(revision.revision, 2)
    assert.equal(revision.netTotal.toFixed(2), "6187.10")
    assert.equal(
      revision.items[0]?.components[0]?.name,
      "Monthly transition base pay",
    )
    const details = revision.inputSnapshot as {
      period: { configurationId: string }
      transitionTargetRunId: string
    }
    assert.equal(details.period.configurationId, previous.id)
    assert.equal(details.transitionTargetRunId, target.id)
    const action = (verb: string, headers = preparer.headers) =>
      request(
        `/runs/${adjustment.id}/${verb}`,
        { calculationId: revision.id },
        headers,
      )
    assert.equal((await action("submit")).status, 200)
    assert.equal((await action("approve")).status, 403)
    assert.equal((await action("approve", reviewer.headers)).status, 200)
    assert.equal((await calculate(adjustment.id)).status, 409)
    assert.equal((await calculate(target.id)).status, 200)
    const newRevision = await prisma.payrollRunCalculation.findFirstOrThrow({
      where: { runId: target.id },
      orderBy: { revision: "desc" },
    })
    assert.equal(newRevision.status, "COMPLETE")
    assert.equal(newRevision.netTotal.toFixed(2), "4110.00")
    const before = await payrollSnapshot(prisma)
    const settlementPath = `/runs/${adjustment.id}/reconciliation/verified-settlements`
    const paid = {
      itemId: revision.items[0]!.id,
      amount: "6187.10",
      paymentDate: "2026-12-08",
      method: "BANK_TRANSFER",
      reference: "adjustment-fixture-settlement",
      evidence: "Synthetic bank record",
      reason: "Verified fixture settlement",
      confirmedLive: true,
    }
    const settlement = await request(settlementPath, paid, reviewer.headers)
    assert.equal(settlement.status, 201, JSON.stringify(settlement.json))
    assert.equal(
      (await request("/disbursements", { runId: adjustment.id })).status,
      409,
    )
    const report = await fetch(
      `${base}/billing/reports/payroll/dashboard?from=2026-12-01&to=2026-12-31&asOf=2026-12-08`,
      { headers: reviewer.headers },
    )
    assert.equal(report.status, 200)
    const { rows: reports } = (await report.json()) as {
      rows: {
        id: string
        payroll: {
          classification: string
          confirmed: string
          outstanding: string
        }
      }[]
    }
    assert.deepEqual(
      reports
        .filter(({ id }) => id === adjustment.id)
        .map(({ payroll }) => [
          payroll.classification,
          payroll.confirmed,
          payroll.outstanding,
        ]),
      [["Transition adjustment", "6187.10", "0.00"]],
    )
    const duplicate = await request(settlementPath, paid, reviewer.headers)
    assert.equal(duplicate.status, 409)
    const reversal = await request(
      settlementPath,
      {
        ...paid,
        reference: "adjustment-fixture-reversal",
        reversesId: (settlement.json as { id: string }).id,
      },
      reviewer.headers,
    )
    assert.equal(reversal.status, 201, JSON.stringify(reversal.json))
    const rows = await prisma.payrollVerifiedSettlement.findMany({
      where: { itemId: paid.itemId },
    })
    assert.equal(
      verifiedObligationBalance(revision.netTotal, rows).outstanding.toFixed(2),
      "6187.10",
    )
    assert.deepEqual(await payrollSnapshot(prisma), before)
  },
)

test(
  "verified balance agrees across Runs, Disbursements and Billing Payroll",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startPgliteApp(t)
    const { user, headers } = await payrollActor(
      prisma,
      "settlement-integration",
      "ADMIN",
    )
    const seed = await payrollRows(prisma, user.id)
    const run = await seed(1)
    const itemId = run.revision.item
    await prisma.payrollRunItem.update({
      where: { id: itemId },
      data: { grossAmount: "10000", deductionsAmount: "0", netAmount: "10000" },
    })
    await prisma.payrollRunCalculation.update({
      where: { id: run.revision.id },
      data: { grossTotal: "10000", deductionsTotal: "0", netTotal: "10000" },
    })
    await prisma.payrollApprovalEvent.create({
      data: {
        calculationId: run.revision.id,
        action: "PAYROLL_APPROVED",
        actorId: user.id,
        actorName: "Fixture reviewer",
      },
    })
    await prisma.payrollRun.update({
      where: { id: run.id },
      data: { status: "APPROVED" },
    })
    const before = await payrollSnapshot(prisma)
    const request = (path: string, body?: object) =>
      payrollRequest(base, headers, path, body)
    const path = `/runs/${run.id}/reconciliation/verified-settlements`
    const report = async (asOf: string) => {
      const response = await fetch(
        `${base}/billing/reports/payroll/dashboard?from=2026-01-01&to=2026-01-31&asOf=${asOf}`,
        { headers },
      )
      assert.equal(response.status, 200)
      return response.json() as Promise<{
        rows: { payroll: { outstanding: string; confirmed: string } }[]
      }>
    }
    const verify = async (outstanding: string, paid: string) => {
      const runResult = await request(`/runs/${run.id}`)
      assert.equal(
        (runResult.json as { paymentScheduleOutstanding: string })
          .paymentScheduleOutstanding,
        outstanding,
      )
      const result = await report("2026-01-31")
      assert.equal(result.rows[0]?.payroll.outstanding, outstanding)
      assert.equal(result.rows[0]?.payroll.confirmed, paid)
    }
    const evidence = {
      itemId,
      amount: "4000.00",
      paymentDate: "2026-01-02",
      method: "BANK_TRANSFER",
      reference: "integration-payment-001",
      evidence: "Isolated fixture evidence",
      reason: "Reviewed fixture statement",
      confirmedLive: true,
    }
    await verify("10000.00", "0.00")
    const payment = await request(path, evidence)
    assert.equal(payment.status, 201)
    await verify("6000.00", "4000.00")
    assert.equal(
      (await report("2026-01-01")).rows[0]?.payroll.outstanding,
      "10000.00",
    )
    const allocations = await Promise.all([
      request("/disbursements", { runId: run.id }),
      request("/disbursements", { runId: run.id }),
    ])
    assert.ok(
      allocations.every(({ status }) => status === 200),
      JSON.stringify(allocations),
    )
    const batchId = (allocations[0]!.json as { id: string }).id
    assert.equal((allocations[1]!.json as { id: string }).id, batchId)
    const batch = await request(`/disbursements/${batchId}`)
    const view = (
      batch.json as {
        settlement: {
          approved: string
          paid: string
          outstanding: string
          available: string
          allocated: string
          stale: boolean
        }
      }
    ).settlement
    assert.deepEqual(view, {
      approved: "10000.00",
      paid: "4000.00",
      outstanding: "6000.00",
      allocated: "6000.00",
      available: "0.00",
      stale: false,
    })
    assert.equal(
      (
        await prisma.payrollDisbursementItem.findUniqueOrThrow({
          where: { payrollItemId: itemId },
        })
      ).amount.toFixed(2),
      "6000.00",
    )
    const reversal = await request(path, {
      ...evidence,
      reference: "integration-reversal-001",
      paymentDate: "2026-01-03",
      reversesId: (payment.json as { id: string }).id,
    })
    assert.equal(reversal.status, 201)
    await verify("10000.00", "0.00")
    assert.equal(
      (await report("2026-01-02")).rows[0]?.payroll.outstanding,
      "6000.00",
    )
    assert.equal(
      (await request(`/disbursements/${batchId}/validate`, {})).status,
      409,
    )
    assert.equal(
      (await request(`/disbursements/${batchId}/cancel`, {})).status,
      200,
    )
    assert.equal(
      (await request("/disbursements", { runId: run.id })).status,
      200,
    )
    assert.equal(
      (
        await prisma.payrollDisbursementItem.findUniqueOrThrow({
          where: { payrollItemId: itemId },
        })
      ).amount.toFixed(2),
      "10000.00",
    )
    assert.equal(
      (
        await request(path, {
          ...evidence,
          reference: "integration-full-001",
          amount: "10000.00",
        })
      ).status,
      201,
    )
    await verify("0.00", "10000.00")
    assert.equal(
      (await request("/disbursements", { runId: run.id })).status,
      409,
    )
    assert.equal(
      (await request(path, { ...evidence, reference: "integration-excess" }))
        .status,
      409,
    )
    const after = await payrollSnapshot(prisma)
    assert.deepEqual(after.runs, before.runs)
    assert.deepEqual(after.calculations, before.calculations)
    assert.deepEqual(after.items, before.items)
    assert.equal(after.batches.length, 1)
    assert.ok(after.audit.length > before.audit.length)
  },
)
