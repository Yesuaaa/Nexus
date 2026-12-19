import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { test } from "node:test"
import { startPgliteApp } from "../../support/pglite-app.js"
import { bootstrapShowcase } from "../../../prisma/demo-seed/showcase-phase2-foundation.js"
import { seedShowcase } from "../../../prisma/demo-seed/showcase-core.js"
import {
  seedShowcaseAttendance,
  showcasePayrollMonths,
} from "../../../prisma/seed/showcase-integrated-attendance.js"
import { applyIntegratedShowcase } from "../../../prisma/seed/showcase-integrated-apply.js"
import { issueSession } from "../../../src/features/auth/auth.service.js"
import { showcaseId } from "../../../prisma/demo-seed/showcase-plan.js"

test(
  "integrated showcase aligns attendance and payroll while retaining fictional billing",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startPgliteApp(t)
    const password = "IllustrativeStrongPass1!"
    await bootstrapShowcase(prisma, password)
    await seedShowcase(
      prisma,
      password,
      new Date("2025-12-12T00:00:00Z"),
      "HOURLY",
    )
    const attendance = await seedShowcaseAttendance(prisma)
    assert.equal(attendance.employees, 20)
    assert.equal(attendance.months, 12)
    const weekdays = Array.from(
      {
        length:
          (attendance.through.getTime() - attendance.from.getTime()) /
            86_400_000 +
          1,
      },
      (_, index) =>
        new Date(attendance.from.getTime() + index * 86_400_000).getUTCDay(),
    ).filter((day) => day >= 1 && day <= 5).length
    assert.equal(attendance.sessionsCreated, weekdays * 20)
    assert.equal((await seedShowcaseAttendance(prisma)).sessionsCreated, 0)

    const login = await fetch(base + "/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "operations@showcase.invalid", password }),
    })
    assert.equal(login.status, 200, await login.clone().text())
    const { token } = (await login.json()) as { token: string }
    async function call(path: string, body?: object, accessToken = token) {
      const response = await fetch(base + path, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: body ? JSON.stringify(body) : undefined,
      })
      assert.ok(
        response.ok,
        `${path} returned ${response.status}: ${await response.clone().text()}`,
      )
      return response.json() as Promise<{ id: string }>
    }
    const baseline = await prisma.employeeCompensation.findUniqueOrThrow({
      where: { id: showcaseId("compensation", 0) },
    })
    const periodStart = attendance.from
    assert.ok(
      showcasePayrollMonths(baseline.effectiveFrom).every(
        (date) => date >= attendance.from && date <= attendance.through,
      ),
    )
    await call("/payroll/settings/versions", {
      frequency: "MONTHLY",
      currency: "PHP",
      effectiveFrom: periodStart.toISOString().slice(0, 10),
      changeReason: "Fictional local showcase payroll schedule",
      expectedLatestId: null,
    })
    await call("/payroll/periods", { year: periodStart.getUTCFullYear() })
    const period = await prisma.payrollPeriod.findFirstOrThrow({
      where: { startDate: periodStart },
    })
    const run = await call("/payroll/runs", { periodId: period.id })
    await call(`/payroll/runs/${run.id}/calculate`)
    const calculation = await prisma.payrollRunCalculation.findFirstOrThrow({
      where: { runId: run.id },
      include: { items: true },
    })
    assert.equal(calculation.items.length, 20)
    for (const item of calculation.items)
      assert.equal(
        item.status,
        "CALCULATED",
        JSON.stringify({
          employee: item.employeeNumberSnapshot,
          blocks: item.blocks,
          warnings: item.warnings,
        }),
      )
    assert.equal(calculation.blockedItemCount, 0)
    assert.equal(calculation.reviewItemCount, 0)
    await call(`/payroll/runs/${run.id}/submit`, {
      calculationId: calculation.id,
    })
    const reviewer = await prisma.user.create({
      data: {
        email: "integrated-reviewer@example.test",
        fullName: "Integrated fixture reviewer",
        role: "ADMIN",
        passwordHash: "fixture",
        adminPageAccess: ["payroll-approvals:read", "payroll-approvals:edit"],
      },
    })
    const approval = await issueSession(reviewer)
    await call(
      `/payroll/runs/${run.id}/approve`,
      { calculationId: calculation.id },
      approval.token,
    )
    await call(`/payroll/runs/${run.id}/generate-payslips`)
    await call(`/payroll/runs/${run.id}/publish-payslips`)
    assert.equal(
      await prisma.payrollRun.count({
        where: { id: run.id, status: "APPROVED" },
      }),
      1,
    )
    const environment = process.env.NODE_ENV
    const simulator = process.env.PAYROLL_LOCAL_SIMULATOR
    try {
      process.env.NODE_ENV = "development"
      process.env.PAYROLL_LOCAL_SIMULATOR = "true"
      const batch = await call("/payroll/disbursements", { runId: run.id })
      await call(`/payroll/disbursements/${batch.id}/validate`)
      const payout = await prisma.payrollDisbursementItem.findFirstOrThrow({
        where: { batchId: batch.id },
      })
      const itemPath = `/payroll/disbursements/${batch.id}/items/${payout.id}`
      const simulation = { outcome: "SUCCEEDED", idempotencyKey: randomUUID() }
      const blocked = await fetch(base + itemPath + "/simulate", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(simulation),
      })
      assert.equal(blocked.status, 409)
      await blocked.text()
      await call(itemPath + "/destination", { kind: "TEST_BANK" })
      await call(itemPath + "/simulate", simulation)
      await call(itemPath + "/simulate", simulation)
      assert.equal(
        await prisma.payrollTransferAttempt.count({
          where: { itemId: payout.id, outcome: "SUCCEEDED" },
        }),
        1,
      )
      assert.equal(await prisma.payrollXenditPayout.count(), 0)
    } finally {
      if (environment === undefined) delete process.env.NODE_ENV
      else process.env.NODE_ENV = environment
      if (simulator === undefined) delete process.env.PAYROLL_LOCAL_SIMULATOR
      else process.env.PAYROLL_LOCAL_SIMULATOR = simulator
    }
    assert.equal(await prisma.invoice.count(), 36)
    assert.equal(await prisma.invoicePayment.count(), 24)
  },
)

test(
  "full integrated seed completes every planned payroll and disbursement stage",
  { timeout: 360_000 },
  async (t) => {
    const { prisma } = await startPgliteApp(t)
    const original = process.env.NODE_ENV
    const simulator = process.env.PAYROLL_LOCAL_SIMULATOR
    process.env.NODE_ENV = "development"
    process.env.PAYROLL_LOCAL_SIMULATOR = "true"
    try {
      const result = await applyIntegratedShowcase(
        "IllustrativeStrongPass1!",
        "postgres",
      )
      assert.equal(result.accounts.length, 37)
      assert.equal(
        result.accounts.filter(({ role }) => role === "SUPERADMIN").length,
        2,
      )
      assert.equal(result.attendance.months, 12)
      assert.equal(await prisma.invoice.count(), 36)
      const reviewer = await prisma.user.findUniqueOrThrow({
        where: { email: "payroll.reviewer@showcase.invalid" },
        include: { employee: true },
      })
      assert.ok(reviewer.employee)
      const runs = await prisma.payrollRun.findMany({
        orderBy: { period: { startDate: "asc" } },
        include: {
          period: true,
          calculations: {
            include: {
              approvalEvents: true,
              items: { select: { employeeId: true } },
              disbursement: {
                include: {
                  items: { include: { destination: true, attempt: true } },
                },
              },
            },
          },
        },
      })
      assert.deepEqual(
        runs.map(({ status }) => status),
        [
          "APPROVED",
          "APPROVED",
          "PENDING_APPROVAL",
          "REJECTED",
          "DRAFT",
          "DRAFT",
        ],
      )
      for (const run of runs) {
        const current = run.calculations.find(
          ({ revision }) => revision === run.calculationCount,
        )
        if (run.status === "DRAFT") {
          assert.equal(run.calculations.length, 0)
          continue
        }
        assert.ok(current)
        assert.equal(current.status, "COMPLETE")
        assert.equal(current.reviewItemCount, 0)
        assert.equal(current.blockedItemCount, 0)
        assert.equal(current.calculatedItemCount, 21)
        assert.ok(
          current.items.some(
            ({ employeeId }) => employeeId === reviewer.employee?.id,
          ),
        )
        if (run.status !== "APPROVED") {
          assert.equal(current.disbursement, null)
          continue
        }
        assert.ok(
          current.approvalEvents.some(
            ({ action }) => action === "PAYROLL_APPROVED",
          ),
        )
        const batch = current.disbursement
        assert.ok(batch)
        assert.equal(batch.status, "BLOCKED")
        assert.equal(batch.items.length, 21)
        assert.ok(
          batch.items.every(
            ({ destination, attempt }) => destination && attempt,
          ),
        )
        const allocated = batch.items.reduce(
          (sum, item) => sum.plus(item.amount),
          current.netTotal.minus(current.netTotal),
        )
        assert.ok(allocated.eq(current.netTotal))
        const outcomes = batch.items.map(({ attempt }) => attempt?.outcome)
        assert.deepEqual(
          ["SUCCEEDED", "FAILED", "PENDING"].map(
            (outcome) => outcomes.filter((value) => value === outcome).length,
          ),
          [19, 1, 1],
        )
      }
      assert.equal(await prisma.payrollDisbursementBatch.count(), 2)
      assert.equal(await prisma.payrollXenditPayout.count(), 0)
      console.log(
        JSON.stringify({
          runs: result.payroll.runs,
          attendance: result.attendance,
          disbursementBatches: 2,
          payoutItems: 42,
        }),
      )
    } finally {
      if (original === undefined) delete process.env.NODE_ENV
      else process.env.NODE_ENV = original
      if (simulator === undefined) delete process.env.PAYROLL_LOCAL_SIMULATOR
      else process.env.PAYROLL_LOCAL_SIMULATOR = simulator
    }
  },
)
