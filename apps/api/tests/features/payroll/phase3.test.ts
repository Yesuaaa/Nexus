import assert from "node:assert/strict"
import { test } from "node:test"
import {
  Role,
  WorkforceManagementAction,
} from "../../../src/generated/prisma/client.js"
import { issueSession } from "../../../src/features/auth/auth.service.js"
import { startPgliteApp } from "../../support/pglite-app.js"
import {
  compensationState,
  embedded as pg034Embedded,
  startCompensation,
} from "../../support/pg034-compensation.js"
import {
  embeddedGuard,
  payrollFixture,
  payrollRequest,
  payrollRows,
  payrollSnapshot,
} from "../../support/pg033-payroll.js"

function startApprovalEvidence(t: Parameters<typeof startPgliteApp>[0]) {
  if (
    process.env.DATABASE_URL === embeddedGuard ||
    process.env.DIRECT_URL === embeddedGuard
  )
    return payrollFixture(t)
  return startPgliteApp(t)
}

test(
  "Payroll Phase 3 period and run reads enforce the existing Payroll role split",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startApprovalEvidence(t)

    async function actor(
      key: string,
      role: Role,
      options: { active?: boolean; deleted?: boolean } = {},
    ) {
      const user = await prisma.user.create({
        data: {
          id: `payroll-phase3-${key}`,
          role,
          email: `${key}@payroll-phase3.test`,
          passwordHash: "not-a-real-password-hash",
          isActive: options.active ?? true,
          accountDeletedAt: options.deleted
            ? new Date("2026-11-15T00:00:00.000Z")
            : null,
        },
      })
      return {
        user,
        headers: {
          Authorization: `Bearer ${(await issueSession(user)).token}`,
        },
      }
    }

    const admin = await actor("admin", Role.ADMIN)
    const superadmin = await actor("superadmin", Role.SUPERADMIN)
    const staff = await actor("staff", Role.STAFF)
    const client = await actor("client", Role.USER)
    const inactiveAdmin = await actor("inactive-admin", Role.ADMIN, {
      active: false,
    })
    const deletedSuperadmin = await actor(
      "deleted-superadmin",
      Role.SUPERADMIN,
      { deleted: true },
    )

    for (const path of [
      "/payroll/periods",
      "/payroll/runs",
      "/payroll/approvals",
    ]) {
      for (const user of [admin, superadmin]) {
        const response = await fetch(`${base}${path}`, {
          headers: user.headers,
        })
        assert.equal(response.status, 200, `${path} should be readable`)
      }
      for (const user of [staff, client]) {
        const response = await fetch(`${base}${path}`, {
          headers: user.headers,
        })
        assert.equal(response.status, 403, `${path} should deny this role`)
      }
      for (const user of [inactiveAdmin, deletedSuperadmin]) {
        const response = await fetch(`${base}${path}`, {
          headers: user.headers,
        })
        assert.equal(response.status, 401, `${path} should deny this account`)
      }
      const anonymous = await fetch(`${base}${path}`)
      assert.equal(anonymous.status, 401, `${path} should require a session`)
    }

    // PG-033-F001-A002-T002 preserves the existing status loop and expands exact read boundaries.
    const expired = await actor("expired", Role.ADMIN)
    const revoked = await actor("revoked", Role.ADMIN)
    await prisma.session.updateMany({
      where: { userId: expired.user.id },
      data: { expiresAt: new Date("2020-01-01") },
    })
    await prisma.session.deleteMany({ where: { userId: revoked.user.id } })
    const seed = await payrollRows(prisma, admin.user.id)
    const row = await seed(1)
    const before = await payrollSnapshot(prisma)
    const paths = [
      "/approvals",
      `/runs/${row.id}`,
      `/runs/${row.id}/approval-history`,
      `/runs/${row.id}/items?calculationId=${row.revision.id}`,
      `/runs/${row.id}/items/${row.revision.item}`,
    ]
    for (const path of paths) {
      for (const allowed of [admin, superadmin]) {
        const response = await payrollRequest(base, allowed.headers, path)
        assert.equal(response.status, 200)
        assert.match(JSON.stringify(response.json), new RegExp(row.id))
      }
      for (const denied of [staff, client])
        assert.deepEqual(await payrollRequest(base, denied.headers, path), {
          status: 403,
          json: { error: "Insufficient permissions" },
        })
      for (const denied of [inactiveAdmin, deletedSuperadmin, expired, revoked])
        assert.deepEqual(await payrollRequest(base, denied.headers, path), {
          status: 401,
          json: { error: "Invalid or expired session" },
        })
      assert.deepEqual(await payrollRequest(base, {}, path), {
        status: 401,
        json: { error: "Authentication required" },
      })
    }
    assert.deepEqual(await payrollSnapshot(prisma), before)
  },
)

test(
  "Admin can generate periods, create and recalculate a draft run with immutable revisions",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } =
      process.env.DATABASE_URL === pg034Embedded ||
      process.env.DIRECT_URL === pg034Embedded
        ? await startCompensation(t)
        : await startApprovalEvidence(t)
    const admin = await actor(prisma, "phase3-run-admin", Role.ADMIN)
    const superadmin = await actor(
      prisma,
      "phase3-run-superadmin",
      Role.SUPERADMIN,
    )
    const staff = await actor(prisma, "phase3-run-staff", Role.STAFF)
    const client = await actor(prisma, "phase3-run-client", Role.USER)

    await prisma.payrollConfiguration.create({
      data: {
        frequency: "MONTHLY",
        firstCutoffDay: null,
        currency: "PHP",
        effectiveFrom: new Date("2026-01-01T00:00:00.000Z"),
        createdById: admin.user.id,
        changeReason: "Phase 3 route fixture",
      },
    })

    const generatedResponse = await fetch(`${base}/payroll/periods`, {
      method: "POST",
      headers: { ...admin.headers, "Content-Type": "application/json" },
      body: JSON.stringify({ year: 2026 }),
    })
    assert.equal(generatedResponse.status, 201)
    const generated = (await generatedResponse.json()) as {
      year: number
      createdCount: number
      total: number
      rows: { id: string; startDate: string; endDate: string }[]
    }
    assert.equal(generated.year, 2026)
    assert.equal(generated.createdCount, 12)
    assert.equal(generated.total, 12)

    const duplicateGeneration = await fetch(`${base}/payroll/periods`, {
      method: "POST",
      headers: { ...admin.headers, "Content-Type": "application/json" },
      body: JSON.stringify({ year: 2026 }),
    })
    assert.equal(duplicateGeneration.status, 201)
    assert.equal(
      ((await duplicateGeneration.json()) as { createdCount: number })
        .createdCount,
      0,
    )

    const invalidYear = await fetch(`${base}/payroll/periods`, {
      method: "POST",
      headers: { ...admin.headers, "Content-Type": "application/json" },
      body: JSON.stringify({ year: 1899 }),
    })
    assert.equal(invalidYear.status, 400)

    const periodsResponse = await fetch(`${base}/payroll/periods?year=2026`, {
      headers: admin.headers,
    })
    assert.equal(periodsResponse.status, 200)
    assert.equal(
      ((await periodsResponse.json()) as { total: number }).total,
      12,
    )

    const november = generated.rows.find(
      (period) => period.startDate === "2026-11-01",
    )
    assert.ok(november)
    const runResponse = await fetch(`${base}/payroll/runs`, {
      method: "POST",
      headers: { ...admin.headers, "Content-Type": "application/json" },
      body: JSON.stringify({ periodId: november.id }),
    })
    assert.equal(runResponse.status, 201)
    const run = (await runResponse.json()) as { id: string; status: string }
    assert.equal(run.status, "DRAFT")
    const uncalculatedSubmission = await fetch(
      `${base}/payroll/runs/${run.id}/submit`,
      {
        method: "POST",
        headers: { ...admin.headers, "Content-Type": "application/json" },
        body: JSON.stringify({ calculationId: "missing-calculation" }),
      },
    )
    assert.equal(uncalculatedSubmission.status, 409)

    const duplicateRun = await fetch(`${base}/payroll/runs`, {
      method: "POST",
      headers: { ...admin.headers, "Content-Type": "application/json" },
      body: JSON.stringify({ periodId: november.id }),
    })
    assert.equal(duplicateRun.status, 409)

    const employee = await prisma.employee.create({
      data: {
        employeeId: "PHASE3-EMP-01",
        fullName: "Payroll Test Employee",
        employmentType: "FULL_TIME",
        status: "ACTIVE",
        startDate: new Date("2025-01-01T00:00:00.000Z"),
      },
    })
    await prisma.employeeCompensation.create({
      data: {
        employeeId: employee.id,
        payType: "MONTHLY",
        baseRate: "25000.00",
        currency: "PHP",
        effectiveFrom: new Date("2026-01-01T00:00:00.000Z"),
        createdById: admin.user.id,
        changeReason: "Phase 3 calculation fixture",
        components: {
          create: [
            {
              type: "ALLOWANCE",
              name: "Internet",
              amount: "500.00",
              calculationType: "FIXED",
            },
          ],
        },
      },
    })

    const calculatedResponse = await fetch(
      `${base}/payroll/runs/${run.id}/calculate`,
      { method: "POST", headers: admin.headers },
    )
    assert.equal(calculatedResponse.status, 200)
    const calculated = (await calculatedResponse.json()) as {
      status: string
      latestCalculation: {
        revision: number
        status: string
        grossTotal: string
      }
    }
    assert.equal(calculated.status, "CALCULATED")
    assert.equal(calculated.latestCalculation.revision, 1)
    assert.equal(calculated.latestCalculation.status, "COMPLETE")
    assert.equal(calculated.latestCalculation.grossTotal, "25500.00")

    const itemsResponse = await fetch(`${base}/payroll/runs/${run.id}/items`, {
      headers: admin.headers,
    })
    assert.equal(itemsResponse.status, 200)
    const items = (await itemsResponse.json()) as {
      total: number
      rows: {
        id: string
        employeeName: string
        grossAmount: string
        compensationSnapshot: { id: string; baseRate: string }[]
      }[]
    }
    assert.equal(items.total, 1)
    assert.equal(items.rows[0]?.employeeName, "Payroll Test Employee")
    assert.equal(items.rows[0]?.grossAmount, "25500.00")
    assert.equal(items.rows[0]?.compensationSnapshot[0]?.baseRate, "25000.00")

    const itemResponse = await fetch(
      `${base}/payroll/runs/${run.id}/items/${items.rows[0]!.id}`,
      { headers: admin.headers },
    )
    assert.equal(itemResponse.status, 200)

    // PG-034-F008-A002-T023 observes immutable calculation inputs independently.
    const pg034Before = await compensationState(prisma)
    const futureCompensationInput = {
      payType: "MONTHLY",
      baseRate: "30000.00",
      currency: "PHP",
      effectiveFrom: "2099-01-01",
      changeReason: "Future compensation must preserve historical payroll",
      components: [],
    }
    const createFutureCompensation = () =>
      fetch(`${base}/payroll/compensation/${employee.id}/versions`, {
        method: "POST",
        headers: { ...admin.headers, "Content-Type": "application/json" },
        body: JSON.stringify(futureCompensationInput),
      })
    const futureCompensation = await createFutureCompensation()
    assert.equal(
      futureCompensation.status,
      201,
      await futureCompensation.text(),
    )
    assert.equal((await createFutureCompensation()).status, 409)
    assert.equal(
      await prisma.employeeCompensation.count({
        where: { employeeId: employee.id },
      }),
      2,
      "retrying the committed effective-date update must not create a duplicate version",
    )
    const pg034After = await compensationState(prisma)
    for (const boundary of [
      "employees",
      "runs",
      "calculations",
      "items",
      "itemComponents",
      "payslips",
      "batches",
      "transfers",
    ] as const)
      assert.deepEqual(pg034After[boundary], pg034Before[boundary])
    assert.equal(
      pg034Before.items
        .find(({ id }) => id === items.rows[0]?.id)
        ?.grossAmount?.toFixed(2),
      "25500.00",
    )
    const originalCompensation = pg034Before.versions.find(
      ({ employeeId }) => employeeId === employee.id,
    )
    assert.equal(
      items.rows[0]?.compensationSnapshot[0]?.id,
      originalCompensation?.id,
    )
    await prisma.employee.update({
      where: { id: employee.id },
      data: { fullName: "Updated Payroll Test Employee" },
    })
    const recalculatedResponse = await fetch(
      `${base}/payroll/runs/${run.id}/calculate`,
      { method: "POST", headers: admin.headers },
    )
    assert.equal(recalculatedResponse.status, 200)
    const recalculated = (await recalculatedResponse.json()) as {
      calculationCount: number
      calculationHistory: { revision: number; id: string }[]
    }
    assert.equal(recalculated.calculationCount, 2)
    const historicalItemsResponse = await fetch(
      `${base}/payroll/runs/${run.id}/items`,
      { headers: admin.headers },
    )
    assert.equal(historicalItemsResponse.status, 200)
    const historicalItems = (await historicalItemsResponse.json()) as {
      rows: {
        grossAmount: string
        compensationSnapshot: { baseRate: string }[]
      }[]
    }
    assert.equal(historicalItems.rows[0]?.grossAmount, "25500.00")
    assert.equal(
      historicalItems.rows[0]?.compensationSnapshot[0]?.baseRate,
      "25000.00",
    )
    assert.deepEqual(
      recalculated.calculationHistory.map(({ revision }) => revision),
      [2, 1],
    )

    const latestItemsResponse = await fetch(
      `${base}/payroll/runs/${run.id}/items`,
      { headers: admin.headers },
    )
    const latestItems = (await latestItemsResponse.json()) as {
      rows: { employeeName: string }[]
    }
    assert.equal(
      latestItems.rows[0]?.employeeName,
      "Updated Payroll Test Employee",
    )

    const firstRevisionItemsResponse = await fetch(
      `${base}/payroll/runs/${run.id}/items?calculationId=${recalculated.calculationHistory[1]!.id}`,
      { headers: admin.headers },
    )
    const firstRevisionItems = (await firstRevisionItemsResponse.json()) as {
      rows: { employeeName: string }[]
    }
    assert.equal(
      firstRevisionItems.rows[0]?.employeeName,
      "Payroll Test Employee",
    )

    const superadminRead = await fetch(`${base}/payroll/runs/${run.id}`, {
      headers: superadmin.headers,
    })
    assert.equal(superadminRead.status, 200)
    const superadminCalculate = await fetch(
      `${base}/payroll/runs/${run.id}/calculate`,
      { method: "POST", headers: superadmin.headers },
    )
    assert.equal(superadminCalculate.status, 403)
    for (const user of [staff, client]) {
      const read = await fetch(`${base}/payroll/runs/${run.id}`, {
        headers: user.headers,
      })
      assert.equal(read.status, 403)
      const mutate = await fetch(`${base}/payroll/runs`, {
        method: "POST",
        headers: { ...user.headers, "Content-Type": "application/json" },
        body: JSON.stringify({ periodId: november.id }),
      })
      assert.equal(mutate.status, 403)
    }

    const reviewer = await actor(prisma, "phase4-reviewer", Role.ADMIN)
    const calculator = await actor(prisma, "phase4-calculator", Role.ADMIN)
    const approvalRequest = (
      user: typeof admin,
      action: "submit" | "approve" | "reject",
      calculationId: string,
      reason?: string,
      extra?: object,
    ) =>
      fetch(`${base}/payroll/runs/${run.id}/${action}`, {
        method: "POST",
        headers: { ...user.headers, "Content-Type": "application/json" },
        body: JSON.stringify({ calculationId, reason, ...extra }),
      })
    const secondId = recalculated.calculationHistory[0]!.id
    assert.equal(
      (
        await approvalRequest(
          reviewer,
          "submit",
          recalculated.calculationHistory[1]!.id,
        )
      ).status,
      409,
    )
    const authored = await fetch(`${base}/payroll/runs/${run.id}/calculate`, {
      method: "POST",
      headers: calculator.headers,
    })
    assert.equal(authored.status, 200)
    const authoredId = (
      (await authored.json()) as { latestCalculation: { id: string } }
    ).latestCalculation.id
    assert.equal(
      (await approvalRequest(reviewer, "submit", secondId)).status,
      409,
    )
    const submission = await approvalRequest(
      reviewer,
      "submit",
      authoredId,
      undefined,
      {
        actorId: admin.user.id,
        status: "APPROVED",
      },
    )
    assert.equal(submission.status, 200, await submission.text())
    assert.equal(
      (await approvalRequest(reviewer, "submit", authoredId)).status,
      409,
    )
    const readApprovalState = async () => ({
      run: await prisma.payrollRun.findUniqueOrThrow({ where: { id: run.id } }),
      revisions: await prisma.payrollRunCalculation.findMany({
        where: { runId: run.id },
        orderBy: { revision: "asc" },
        include: {
          items: {
            orderBy: { id: "asc" },
            include: { components: { orderBy: { id: "asc" } } },
          },
        },
      }),
      events: await prisma.payrollApprovalEvent.findMany({
        where: { calculation: { runId: run.id } },
        orderBy: { id: "asc" },
      }),
      audit: await prisma.workforceManagementChange.findMany({
        where: { subjectType: "PAYROLL_RUN", subjectId: run.id },
        orderBy: { id: "asc" },
      }),
    })
    const beforeDeniedApproval = await readApprovalState()
    const originalNodeEnv = process.env.NODE_ENV
    const originalSimulator = process.env.PAYROLL_LOCAL_SIMULATOR
    try {
      process.env.NODE_ENV = "development"
      for (const enabled of ["true", "false"]) {
        process.env.PAYROLL_LOCAL_SIMULATOR = enabled
        for (const user of [admin, calculator]) {
          const denied = await approvalRequest(user, "approve", authoredId)
          assert.equal(denied.status, 403, `Simulator setting: ${enabled}`)
          assert.deepEqual(await readApprovalState(), beforeDeniedApproval)
        }
      }
    } finally {
      if (originalNodeEnv === undefined) delete process.env.NODE_ENV
      else process.env.NODE_ENV = originalNodeEnv
      if (originalSimulator === undefined)
        delete process.env.PAYROLL_LOCAL_SIMULATOR
      else process.env.PAYROLL_LOCAL_SIMULATOR = originalSimulator
    }
    for (const denied of [superadmin, staff, client]) {
      assert.equal(
        (await approvalRequest(denied, "approve", authoredId)).status,
        403,
      )
      assert.equal(
        (await approvalRequest(denied, "reject", authoredId, "Check totals"))
          .status,
        403,
      )
    }
    assert.deepEqual(await readApprovalState(), beforeDeniedApproval)

    // PG-033-F004-A003-T012 checks operation guards through actual sessions.
    const inactive = await actor(prisma, "pg033-inactive-decider", Role.ADMIN)
    const revoked = await actor(prisma, "pg033-revoked-decider", Role.ADMIN)
    await prisma.user.update({
      where: { id: inactive.user.id },
      data: { isActive: false },
    })
    await prisma.session.deleteMany({ where: { userId: revoked.user.id } })
    const actorCases = [
      ...[superadmin, staff, client].map(({ headers }) => ({
        headers,
        status: 403,
        error: "Insufficient permissions",
      })),
      ...[inactive, revoked].map(({ headers }) => ({
        headers,
        status: 401,
        error: "Invalid or expired session",
      })),
      { headers: {}, status: 401, error: "Authentication required" },
    ]
    const deniedBaseline = await payrollSnapshot(prisma)
    for (const { headers, status, error } of actorCases) {
      for (const action of ["submit", "approve", "reject"] as const) {
        assert.deepEqual(
          await payrollRequest(base, headers, `/runs/${run.id}/${action}`, {
            calculationId: authoredId,
            reason: "Synthetic review",
          }),
          { status, json: { error } },
        )
      }
    }
    assert.deepEqual(await payrollSnapshot(prisma), deniedBaseline)
    assert.equal(
      (await approvalRequest(reviewer, "reject", authoredId, " ")).status,
      400,
    )
    const calculate = () =>
      fetch(`${base}/payroll/runs/${run.id}/calculate`, {
        method: "POST",
        headers: admin.headers,
      })
    assert.equal((await calculate()).status, 409)
    assert.equal(
      (await approvalRequest(reviewer, "reject", authoredId, "Check totals"))
        .status,
      200,
    )
    const rejectedState = await readApprovalState()
    assert.equal(
      rejectedState.events.find(
        ({ calculationId, action }) =>
          calculationId === authoredId && action === "PAYROLL_SUBMITTED",
      )?.actorId,
      reviewer.user.id,
    )
    const sibling = await prisma.payrollRun.create({
      data: {
        periodId: generated.rows.find(
          ({ startDate }) => startDate === "2026-01-01",
        )!.id,
        createdById: admin.user.id,
      },
    })
    const deferredFinancial = await payrollSnapshot(prisma)
    assert.equal(
      (await approvalRequest(reviewer, "submit", authoredId)).status,
      409,
    )
    const revised = await calculate()
    assert.equal(revised.status, 200)
    const revisedId = (
      (await revised.json()) as { latestCalculation: { id: string } }
    ).latestCalculation.id
    assert.equal(
      (await approvalRequest(admin, "submit", revisedId)).status,
      200,
    )
    const forged = await payrollRequest(
      base,
      reviewer.headers,
      `/runs/${run.id}/approve`,
      {
        calculationId: authoredId,
        actorId: admin.user.id,
        status: "APPROVED",
      },
    )
    assert.deepEqual(forged, {
      status: 409,
      json: {
        error:
          "The payroll calculation changed; refresh and review the current revision",
      },
    })
    const beforeStaleApproval = await readApprovalState()
    assert.equal(beforeStaleApproval.run.status, "PENDING_APPROVAL")
    assert.equal(
      (await approvalRequest(reviewer, "approve", authoredId)).status,
      409,
    )
    assert.deepEqual(await readApprovalState(), beforeStaleApproval)
    const competing = await Promise.all([
      approvalRequest(reviewer, "approve", revisedId),
      approvalRequest(calculator, "approve", revisedId),
    ])
    assert.deepEqual(competing.map(({ status }) => status).sort(), [200, 409])
    const approvedState = await readApprovalState()

    // PG-033-F005-A003-T015 verifies decision attribution, revision and independent financial rows.
    const decisionsByAction = Object.fromEntries(
      approvedState.events.map((event) => [event.action, event]),
    )
    const approvedBy =
      competing[0]!.status === 200 ? reviewer.user.id : calculator.user.id
    for (const [action, calculationId, actorId] of [
      ["PAYROLL_SUBMITTED", authoredId, reviewer.user.id],
      ["PAYROLL_REJECTED", authoredId, reviewer.user.id],
      ["PAYROLL_RESUBMITTED", revisedId, admin.user.id],
      ["PAYROLL_APPROVED", revisedId, approvedBy],
    ] as const) {
      assert.equal(decisionsByAction[action]?.calculationId, calculationId)
      assert.equal(decisionsByAction[action]?.actorId, actorId)
      const audit = approvedState.audit.find((event) => event.action === action)
      assert.equal(audit?.actorAccountId, actorId)
      assert.equal(audit?.actorRoleAtTime, "ADMIN")
      assert.equal(audit?.origin, "PAYROLL_MANAGEMENT")
      assert.match(audit?.operationId ?? "", /^[0-9a-f-]{36}$/)
      assert.equal(
        (audit?.changes as { calculationId?: string }).calculationId,
        calculationId,
      )
    }
    assert.equal(approvedState.run.status, "APPROVED")
    assert.deepEqual(
      approvedState.revisions.find(({ id }) => id === authoredId),
      rejectedState.revisions.find(({ id }) => id === authoredId),
    )
    const currentFinancial = await payrollSnapshot(prisma)
    assert.deepEqual(
      currentFinancial.runs.find(({ id }) => id === sibling.id),
      sibling,
    )
    assert.deepEqual(currentFinancial.payslips, deferredFinancial.payslips)
    assert.deepEqual(currentFinancial.batches, deferredFinancial.batches)
    assert.deepEqual(currentFinancial.transfers, deferredFinancial.transfers)
    assert.equal(
      (await approvalRequest(reviewer, "approve", revisedId)).status,
      409,
    )
    assert.equal(
      (await approvalRequest(reviewer, "reject", revisedId, "Check totals"))
        .status,
      409,
    )
    assert.equal((await calculate()).status, 409)
    assert.deepEqual(await readApprovalState(), approvedState)
    const queue = await fetch(`${base}/payroll/approvals`, {
      headers: superadmin.headers,
    })
    assert.equal(queue.status, 200)
    assert.equal(((await queue.json()) as { total: number }).total, 1)
    const history = await fetch(
      `${base}/payroll/runs/${run.id}/approval-history`,
      { headers: superadmin.headers },
    )
    assert.equal(history.status, 200)
    const events = (await history.json()) as {
      action: string
      calculationId: string
      reason: string | null
    }[]
    assert.equal(events.length, 5)
    assert.equal(
      events.find(({ action }) => action === "PAYROLL_REJECTED")?.reason,
      "Check totals",
    )
    assert.equal(
      events.find(({ action }) => action === "PAYROLL_APPROVED")?.calculationId,
      revisedId,
    )
    const december = generated.rows.find(
      ({ startDate }) => startDate === "2026-12-01",
    )!
    const concurrentRun = await prisma.payrollRun.create({
      data: { periodId: december.id, createdById: admin.user.id },
    })
    const concurrentCalculation = await fetch(
      `${base}/payroll/runs/${concurrentRun.id}/calculate`,
      {
        method: "POST",
        headers: admin.headers,
      },
    )
    assert.equal(concurrentCalculation.status, 200)
    const concurrentId = (
      (await concurrentCalculation.json()) as {
        latestCalculation: { id: string }
      }
    ).latestCalculation.id
    const decide = (action: "submit" | "approve" | "reject") =>
      fetch(`${base}/payroll/runs/${concurrentRun.id}/${action}`, {
        method: "POST",
        headers: { ...reviewer.headers, "Content-Type": "application/json" },
        body: JSON.stringify({
          calculationId: concurrentId,
          reason: action === "reject" ? "Check totals" : undefined,
        }),
      })
    assert.equal((await decide("submit")).status, 200)
    const conflicting = await Promise.all([decide("approve"), decide("reject")])
    assert.deepEqual(conflicting.map(({ status }) => status).sort(), [200, 409])
    const decisions = await prisma.payrollApprovalEvent.findMany({
      where: {
        calculationId: concurrentId,
        action: { in: ["PAYROLL_APPROVED", "PAYROLL_REJECTED"] },
      },
    })
    assert.equal(decisions.length, 1)
    const decidedRun = await prisma.payrollRun.findUniqueOrThrow({
      where: { id: concurrentRun.id },
    })
    assert.equal(
      decidedRun.status,
      decisions[0]!.action === "PAYROLL_APPROVED" ? "APPROVED" : "REJECTED",
    )
    const payrollEvents = await prisma.workforceManagementChange.findMany({
      where: { subjectType: "PAYROLL_RUN", subjectId: run.id },
      orderBy: { createdAt: "asc" },
    })
    assert.deepEqual(
      payrollEvents.map(({ action }) => action),
      [
        WorkforceManagementAction.PAYROLL_RUN_CREATED,
        WorkforceManagementAction.PAYROLL_CALCULATED,
        WorkforceManagementAction.PAYROLL_RECALCULATED,
        WorkforceManagementAction.PAYROLL_RECALCULATED,
        WorkforceManagementAction.PAYROLL_SUBMITTED,
        WorkforceManagementAction.PAYROLL_REJECTED,
        WorkforceManagementAction.PAYROLL_RECALCULATED,
        WorkforceManagementAction.PAYROLL_RETURNED_FOR_REVISION,
        WorkforceManagementAction.PAYROLL_RESUBMITTED,
        WorkforceManagementAction.PAYROLL_APPROVED,
      ],
    )
    for (const event of payrollEvents) {
      const changes = event.changes as Record<string, unknown>
      assert.equal(Object.hasOwn(changes, "grossTotal"), false)
      assert.equal(Object.hasOwn(changes, "baseRate"), false)
      assert.equal(Object.hasOwn(changes, "amount"), false)
    }
  },
)

test(
  "payroll migration declares uniqueness, money, range, and foreign-key constraints",
  { timeout: 120_000 },
  async (t) => {
    const { prisma } = await startPgliteApp(t)
    const admin = await actor(prisma, "phase3-integrity-admin", Role.ADMIN)
    const configuration = await prisma.payrollConfiguration.create({
      data: {
        frequency: "MONTHLY",
        firstCutoffDay: null,
        currency: "PHP",
        effectiveFrom: new Date("2026-01-01T00:00:00.000Z"),
        createdById: admin.user.id,
        changeReason: "Persistence integrity fixture",
      },
    })
    const periodInput = {
      configurationId: configuration.id,
      startDate: new Date("2026-01-01T00:00:00.000Z"),
      endDate: new Date("2026-01-31T00:00:00.000Z"),
      cutoffLabel: "2026-01",
      createdById: admin.user.id,
    }
    const period = await prisma.payrollPeriod.create({ data: periodInput })
    const runInput = { periodId: period.id, createdById: admin.user.id }
    const run = await prisma.payrollRun.create({ data: runInput })
    const calculationInput = {
      runId: run.id,
      revision: 1,
      status: "BLOCKED" as const,
      createdById: admin.user.id,
      inputSnapshot: {},
    }
    const calculation = await prisma.payrollRunCalculation.create({
      data: calculationInput,
    })
    const employee = await prisma.employee.create({
      data: {
        employeeId: "PHASE3-INTEGRITY-EMP",
        fullName: "Payroll Integrity Employee",
        employmentType: "FULL_TIME",
        status: "ACTIVE",
      },
    })
    const itemInput = {
      calculationId: calculation.id,
      employeeId: employee.id,
      employeeNumberSnapshot: employee.employeeId,
      employeeNameSnapshot: employee.fullName,
      employmentTypeSnapshot: employee.employmentType,
      status: "BLOCKED" as const,
      compensationSnapshot: [],
      attendanceSnapshot: {},
      warnings: [],
      blocks: [],
    }
    await prisma.payrollRunItem.create({ data: itemInput })
    const uniqueIndexes = await prisma.$queryRaw<{ indexname: string }[]>`
      SELECT indexname FROM pg_indexes WHERE schemaname = 'public' AND indexname IN (
        'payroll_period_configuration_boundary_uq',
        'payroll_run_period_uq',
        'payroll_run_calculation_revision_uq',
        'payroll_run_item_calculation_employee_uq'
      )`
    assert.deepEqual(
      uniqueIndexes.map(({ indexname }) => indexname).sort(),
      [
        "payroll_period_configuration_boundary_uq",
        "payroll_run_period_uq",
        "payroll_run_calculation_revision_uq",
        "payroll_run_item_calculation_employee_uq",
      ].sort(),
    )
    const integrityConstraints = await prisma.$queryRaw<
      { conname: string }[]
    >`SELECT conname::text AS conname FROM pg_constraint WHERE conname IN (
      'payroll_period_date_order',
      'payroll_run_calculation_totals_nonnegative',
      'PayrollPeriod_configurationId_fkey',
      'PayrollRun_periodId_fkey',
      'PayrollRunCalculation_runId_fkey',
      'PayrollRunItem_calculationId_fkey',
      'PayrollRunItem_employeeId_fkey'
    )`
    assert.deepEqual(
      integrityConstraints.map(({ conname }) => conname).sort(),
      [
        "PayrollPeriod_configurationId_fkey",
        "PayrollRunCalculation_runId_fkey",
        "PayrollRunItem_calculationId_fkey",
        "PayrollRunItem_employeeId_fkey",
        "PayrollRun_periodId_fkey",
        "payroll_period_date_order",
        "payroll_run_calculation_totals_nonnegative",
      ].sort(),
    )
    const moneyColumns = await prisma.$queryRaw<
      {
        table_name: string
        column_name: string
        numeric_precision: number
        numeric_scale: number
      }[]
    >`SELECT table_name, column_name, numeric_precision, numeric_scale
       FROM information_schema.columns
       WHERE table_name IN ('PayrollRunCalculation', 'PayrollRunItem')
         AND column_name IN ('grossTotal', 'grossAmount')
       ORDER BY table_name, column_name`
    assert.deepEqual(moneyColumns, [
      {
        table_name: "PayrollRunCalculation",
        column_name: "grossTotal",
        numeric_precision: 14,
        numeric_scale: 2,
      },
      {
        table_name: "PayrollRunItem",
        column_name: "grossAmount",
        numeric_precision: 14,
        numeric_scale: 2,
      },
    ])
    const storedAmount = await prisma.payrollRunCalculation.findUniqueOrThrow({
      where: { id: calculation.id },
      select: { grossTotal: true },
    })
    assert.equal(storedAmount.grossTotal.toFixed(2), "0.00")
  },
)

test(
  "run totals include complete employees and exclude review or blocked amounts",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startPgliteApp(t)
    const admin = await actor(prisma, "phase3-totals-admin", Role.ADMIN)
    await prisma.payrollConfiguration.create({
      data: {
        frequency: "MONTHLY",
        firstCutoffDay: null,
        currency: "PHP",
        effectiveFrom: new Date("2026-01-01T00:00:00.000Z"),
        createdById: admin.user.id,
        changeReason: "Known totals fixture",
      },
    })
    const generatedResponse = await fetch(`${base}/payroll/periods`, {
      method: "POST",
      headers: { ...admin.headers, "Content-Type": "application/json" },
      body: JSON.stringify({ year: 2026 }),
    })
    const generated = (await generatedResponse.json()) as {
      rows: { id: string; startDate: string }[]
    }
    const november = generated.rows.find(
      ({ startDate }) => startDate === "2026-11-01",
    )
    assert.ok(november)
    const runResponse = await fetch(`${base}/payroll/runs`, {
      method: "POST",
      headers: { ...admin.headers, "Content-Type": "application/json" },
      body: JSON.stringify({ periodId: november.id }),
    })
    const run = (await runResponse.json()) as { id: string }

    const completeEmployee = await prisma.employee.create({
      data: {
        employeeId: "PHASE3-KNOWN-EMP",
        fullName: "Known Payroll Employee",
        employmentType: "FULL_TIME",
        status: "ACTIVE",
        startDate: new Date("2025-01-01T00:00:00.000Z"),
      },
    })
    await prisma.employeeCompensation.create({
      data: {
        employeeId: completeEmployee.id,
        payType: "MONTHLY",
        baseRate: "10000.00",
        currency: "PHP",
        effectiveFrom: new Date("2026-01-01T00:00:00.000Z"),
        createdById: admin.user.id,
        changeReason: "Known calculation fixture",
      },
    })

    const blockedEmployee = await prisma.employee.create({
      data: {
        employeeId: "PHASE3-BLOCKED-EMP",
        fullName: "Blocked Payroll Employee",
        employmentType: "FULL_TIME",
        status: "ACTIVE",
        startDate: new Date("2025-01-01T00:00:00.000Z"),
      },
    })
    for (const [effectiveFrom, effectiveTo, baseRate] of [
      ["2026-01-01", "2026-11-15", "12000.00"],
      ["2026-11-16", null, "13000.00"],
    ] as const)
      await prisma.employeeCompensation.create({
        data: {
          employeeId: blockedEmployee.id,
          payType: "MONTHLY",
          baseRate,
          currency: "PHP",
          effectiveFrom: new Date(`${effectiveFrom}T00:00:00.000Z`),
          effectiveTo: effectiveTo
            ? new Date(`${effectiveTo}T00:00:00.000Z`)
            : null,
          createdById: admin.user.id,
          changeReason: "Unsupported revision fixture",
        },
      })

    const calculatedResponse = await fetch(
      `${base}/payroll/runs/${run.id}/calculate`,
      { method: "POST", headers: admin.headers },
    )
    assert.equal(calculatedResponse.status, 200)
    const calculated = (await calculatedResponse.json()) as {
      latestCalculation: {
        status: string
        grossTotal: string
        calculatedItemCount: number
        blockedItemCount: number
      }
    }
    assert.equal(calculated.latestCalculation.status, "REVIEW_REQUIRED")
    assert.equal(calculated.latestCalculation.grossTotal, "10000.00")
    assert.equal(calculated.latestCalculation.calculatedItemCount, 1)
    assert.equal(calculated.latestCalculation.blockedItemCount, 1)
    const blockedRevision = await prisma.payrollRunCalculation.findFirstOrThrow(
      { where: { runId: run.id } },
    )
    const blockedSubmission = await fetch(
      `${base}/payroll/runs/${run.id}/submit`,
      {
        method: "POST",
        headers: { ...admin.headers, "Content-Type": "application/json" },
        body: JSON.stringify({ calculationId: blockedRevision.id }),
      },
    )
    assert.equal(blockedSubmission.status, 409)

    const itemsResponse = await fetch(`${base}/payroll/runs/${run.id}/items`, {
      headers: admin.headers,
    })
    const items = (await itemsResponse.json()) as {
      rows: { status: string; grossAmount: string | null }[]
    }
    assert.deepEqual(
      items.rows.map(({ status, grossAmount }) => [status, grossAmount]),
      [
        ["BLOCKED", null],
        ["CALCULATED", "10000.00"],
      ],
    )
  },
)

test(
  "failed calculations roll back and append a payroll-safe failure event",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startPgliteApp(t)
    const admin = await actor(prisma, "phase3-failure-admin", Role.ADMIN)
    await prisma.payrollConfiguration.create({
      data: {
        frequency: "MONTHLY",
        firstCutoffDay: null,
        currency: "PHP",
        effectiveFrom: new Date("2026-01-01T00:00:00.000Z"),
        createdById: admin.user.id,
        changeReason: "Failure audit fixture",
      },
    })
    const generatedResponse = await fetch(`${base}/payroll/periods`, {
      method: "POST",
      headers: { ...admin.headers, "Content-Type": "application/json" },
      body: JSON.stringify({ year: 2026 }),
    })
    const generated = (await generatedResponse.json()) as {
      rows: { id: string }[]
    }
    const runResponse = await fetch(`${base}/payroll/runs`, {
      method: "POST",
      headers: { ...admin.headers, "Content-Type": "application/json" },
      body: JSON.stringify({ periodId: generated.rows[0]!.id }),
    })
    const run = (await runResponse.json()) as { id: string }

    const failed = await fetch(`${base}/payroll/runs/${run.id}/calculate`, {
      method: "POST",
      headers: admin.headers,
    })
    assert.equal(failed.status, 409)
    const persistedRun = await prisma.payrollRun.findUniqueOrThrow({
      where: { id: run.id },
    })
    assert.equal(persistedRun.status, "DRAFT")
    assert.equal(persistedRun.calculationCount, 0)
    assert.equal(
      await prisma.payrollRunCalculation.count({ where: { runId: run.id } }),
      0,
    )

    const failure = await prisma.workforceManagementChange.findFirstOrThrow({
      where: { subjectType: "PAYROLL_RUN", subjectId: run.id },
      orderBy: { createdAt: "desc" },
    })
    assert.equal(
      failure.action,
      WorkforceManagementAction.PAYROLL_CALCULATION_FAILED,
    )
    assert.deepEqual(failure.changedFields, [
      "attemptId",
      "revision",
      "failureCode",
    ])
    const changes = failure.changes as Record<string, unknown>
    assert.equal(changes.failureCode, "CALCULATION_INPUT_INVALID")
    assert.equal(changes.revision, 1)
    assert.equal(Object.hasOwn(changes, "baseRate"), false)
    assert.equal(Object.hasOwn(changes, "grossTotal"), false)
    assert.equal(Object.hasOwn(changes, "employeeName"), false)
  },
)

test(
  "concurrent payroll generation, run creation, and calculation preserve unique revisions",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startPgliteApp(t)
    const admin = await actor(prisma, "phase3-concurrent-admin", Role.ADMIN)
    await prisma.payrollConfiguration.create({
      data: {
        frequency: "MONTHLY",
        firstCutoffDay: null,
        currency: "PHP",
        effectiveFrom: new Date("2026-01-01T00:00:00.000Z"),
        createdById: admin.user.id,
        changeReason: "Concurrency fixture",
      },
    })

    const generationResponses = await Promise.all(
      Array.from({ length: 2 }, () =>
        fetch(`${base}/payroll/periods`, {
          method: "POST",
          headers: { ...admin.headers, "Content-Type": "application/json" },
          body: JSON.stringify({ year: 2026 }),
        }),
      ),
    )
    assert.deepEqual(
      generationResponses.map(({ status }) => status),
      [201, 201],
    )
    const generations = await Promise.all(
      generationResponses.map((response) => response.json()) as Promise<{
        createdCount: number
        rows: { id: string; startDate: string }[]
      }>[],
    )
    assert.equal(
      generations.reduce((total, result) => total + result.createdCount, 0),
      12,
    )
    assert.equal(await prisma.payrollPeriod.count(), 12)
    const november = generations
      .flatMap(({ rows }) => rows)
      .find(({ startDate }) => startDate === "2026-11-01")
    assert.ok(november)

    const runResponses = await Promise.all(
      Array.from({ length: 2 }, () =>
        fetch(`${base}/payroll/runs`, {
          method: "POST",
          headers: { ...admin.headers, "Content-Type": "application/json" },
          body: JSON.stringify({ periodId: november.id }),
        }),
      ),
    )
    assert.deepEqual(
      runResponses.map(({ status }) => status).sort(),
      [201, 409],
    )
    const run = (await runResponses
      .find((response) => response.status === 201)!
      .json()) as { id: string }
    assert.equal(
      await prisma.payrollRun.count({ where: { periodId: november.id } }),
      1,
    )

    const employee = await prisma.employee.create({
      data: {
        employeeId: "PHASE3-CONCURRENT-EMP",
        fullName: "Payroll Concurrency Employee",
        employmentType: "FULL_TIME",
        status: "ACTIVE",
        startDate: new Date("2025-01-01T00:00:00.000Z"),
      },
    })
    await prisma.employeeCompensation.create({
      data: {
        employeeId: employee.id,
        payType: "MONTHLY",
        baseRate: "18000.00",
        currency: "PHP",
        effectiveFrom: new Date("2026-01-01T00:00:00.000Z"),
        createdById: admin.user.id,
        changeReason: "Concurrency calculation fixture",
      },
    })

    const calculationResponses = await Promise.all(
      Array.from({ length: 2 }, () =>
        fetch(`${base}/payroll/runs/${run.id}/calculate`, {
          method: "POST",
          headers: admin.headers,
        }),
      ),
    )
    assert.deepEqual(
      calculationResponses.map(({ status }) => status).sort(),
      [200, 409],
    )
    const persistedRun = await prisma.payrollRun.findUniqueOrThrow({
      where: { id: run.id },
    })
    assert.equal(persistedRun.calculationCount, 1)
    assert.equal(
      await prisma.payrollRunCalculation.count({ where: { runId: run.id } }),
      1,
    )
    assert.equal(
      await prisma.payrollRunItem.count({
        where: { calculation: { runId: run.id } },
      }),
      1,
    )
  },
)

test(
  "Payroll HTTP calculation reads persisted attendance, unpaid breaks and leave blockers",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startPgliteApp(t)
    const admin = await actor(prisma, "attendance-payroll-admin", Role.ADMIN)
    const configuration = await prisma.payrollConfiguration.create({
      data: {
        frequency: "MONTHLY",
        currency: "PHP",
        effectiveFrom: new Date("2026-01-01"),
        createdById: admin.user.id,
        changeReason: "Attendance payroll integration",
      },
    })
    const period = await prisma.payrollPeriod.create({
      data: {
        configurationId: configuration.id,
        startDate: new Date("2026-11-02"),
        endDate: new Date("2026-11-02"),
        cutoffLabel: "Attendance test day",
        createdById: admin.user.id,
      },
    })
    const policy = await prisma.attendancePolicy.create({
      data: {
        name: "Payroll integration policy",
        timeZone: "Asia/Manila",
        overnightRequiresReview: false,
        days: {
          create: Array.from({ length: 7 }, (_, weekday) => ({
            weekday,
            isWorkingDay: true,
            requiredMinutes: 480,
          })),
        },
      },
    })
    const overnightReviewPolicy = await prisma.attendancePolicy.create({
      data: {
        name: "Payroll overnight review policy",
        timeZone: "Asia/Manila",
        overnightRequiresReview: true,
        days: {
          create: Array.from({ length: 7 }, (_, weekday) => ({
            weekday,
            isWorkingDay: true,
            requiredMinutes: 480,
          })),
        },
      },
    })
    for (const [name, payType, status] of [
      ["Daily complete", "DAILY", "ACTIVE"],
      ["Hourly unpaid break", "HOURLY", "ACTIVE"],
      ["Missing attendance", "DAILY", "ACTIVE"],
      ["Open session", "HOURLY", "ACTIVE"],
      ["Overnight without review", "HOURLY", "ACTIVE"],
      ["Overnight requiring review", "HOURLY", "ACTIVE"],
      ["Leave treatment", "DAILY", "ON_LEAVE"],
    ] as const) {
      const employee = await prisma.employee.create({
        data: {
          employeeId: name.replaceAll(" ", "-"),
          fullName: name,
          employmentType: "FULL_TIME",
          status,
          startDate: new Date("2025-01-01"),
        },
      })
      await prisma.employeeCompensation.create({
        data: {
          employeeId: employee.id,
          payType,
          baseRate: payType === "DAILY" ? "1000.00" : "100.00",
          currency: "PHP",
          effectiveFrom: new Date("2026-01-01"),
          createdById: admin.user.id,
          changeReason: "Attendance integration compensation",
        },
      })
      if (name === "Daily complete") {
        const cancelledAssignment =
          await prisma.attendancePolicyAssignment.create({
            data: {
              employeeId: employee.id,
              policyId: overnightReviewPolicy.id,
              effectiveFrom: new Date("2026-11-02"),
            },
          })
        await prisma.attendancePolicyAssignment.update({
          where: { id: cancelledAssignment.id },
          data: { cancelledAt: new Date("2026-10-31T01:00:00Z") },
        })
      }
      await prisma.attendancePolicyAssignment.create({
        data: {
          employeeId: employee.id,
          policyId:
            name === "Overnight requiring review"
              ? overnightReviewPolicy.id
              : policy.id,
          effectiveFrom: new Date("2026-01-01"),
        },
      })
      if (name === "Missing attendance" || name === "Leave treatment") continue
      const session = await prisma.attendanceWorkSession.create({
        data: {
          employeeId: employee.id,
          startedAt: name.startsWith("Overnight")
            ? new Date("2026-11-02T15:00:00Z")
            : new Date("2026-11-02T01:00:00Z"),
          endedAt:
            name === "Open session"
              ? null
              : name.startsWith("Overnight")
                ? new Date("2026-11-02T23:00:00Z")
                : new Date("2026-11-02T09:00:00Z"),
        },
      })
      if (name === "Hourly unpaid break") {
        await prisma.attendanceBreak.create({
          data: {
            sessionId: session.id,
            startedAt: new Date("2026-11-02T04:00:00Z"),
            endedAt: new Date("2026-11-02T05:00:00Z"),
            isPaid: false,
          },
        })
      }
    }
    const runResponse = await fetch(base + "/payroll/runs", {
      method: "POST",
      headers: { ...admin.headers, "Content-Type": "application/json" },
      body: JSON.stringify({ periodId: period.id }),
    })
    assert.equal(runResponse.status, 201)
    const run = (await runResponse.json()) as { id: string }
    const calculated = await fetch(`${base}/payroll/runs/${run.id}/calculate`, {
      method: "POST",
      headers: admin.headers,
    })
    assert.equal(calculated.status, 200, await calculated.text())
    const itemsResponse = await fetch(`${base}/payroll/runs/${run.id}/items`, {
      headers: admin.headers,
    })
    assert.equal(itemsResponse.status, 200)
    const { rows } = (await itemsResponse.json()) as {
      rows: {
        employeeName: string
        grossAmount: string | null
        status: string
        blocks: { code: string }[]
        warnings: { code: string }[]
      }[]
    }
    const byName = new Map(rows.map((row) => [row.employeeName, row]))
    assert.equal(byName.get("Daily complete")?.grossAmount, "1000.00")
    assert.equal(byName.get("Hourly unpaid break")?.grossAmount, "700.00")
    assert.equal(byName.get("Missing attendance")?.status, "BLOCKED")
    assert.notEqual(byName.get("Open session")?.status, "CALCULATED")
    assert.equal(byName.get("Overnight without review")?.status, "CALCULATED")
    assert.equal(byName.get("Overnight without review")?.grossAmount, "800.00")
    assert.equal(
      byName.get("Overnight requiring review")?.status,
      "REVIEW_REQUIRED",
    )
    assert.equal(
      byName.get("Overnight requiring review")?.grossAmount,
      "800.00",
    )
    assert.ok(
      byName
        .get("Overnight requiring review")
        ?.warnings.some(({ code }) => code === "OVERNIGHT_ATTENDANCE_REVIEW"),
    )
    assert.ok(
      byName
        .get("Leave treatment")
        ?.blocks.some(({ code }) => code === "LEAVE_POLICY_UNAVAILABLE"),
    )
  },
)

async function actor(
  prisma: Awaited<ReturnType<typeof startPgliteApp>>["prisma"],
  key: string,
  role: Role,
  options: { active?: boolean; deleted?: boolean } = {},
) {
  const user = await prisma.user.create({
    data: {
      id: key,
      role,
      email: `${key}@payroll-phase3.test`,
      passwordHash: "not-a-real-password-hash",
      isActive: options.active ?? true,
      accountDeletedAt: options.deleted
        ? new Date("2026-11-15T00:00:00.000Z")
        : null,
    },
  })
  return {
    user,
    headers: {
      Authorization: `Bearer ${(await issueSession(user)).token}`,
    },
  }
}
