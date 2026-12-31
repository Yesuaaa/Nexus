import assert from "node:assert/strict"
import { test } from "node:test"
import {
  account,
  pg036App,
  request,
  seedRun,
} from "../../support/pg036-payroll-documents.js"

test(
  "period freeze controls source writes, future compensation, reopening and approval revisions",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await pg036App(t)
    const admin = await account(prisma, "freeze-admin")
    const reviewer = await account(prisma, "freeze-reviewer")
    const reader = await account(prisma, "freeze-reader", "SUPERADMIN")
    const fixture = await seedRun(
      prisma,
      admin.user.id,
      reviewer.user.id,
      "Freeze test",
      undefined,
      "draft",
      false,
      2020,
    )
    const { period, run, calculation, items } = fixture
    const employeeId = items[0]!.employeeId
    const reason = { reason: "Payroll sources reconciled" }
    const path = `/payroll/periods/${period.id}`
    const change = (action: string, actor = admin, body = reason) =>
      request(base, actor, `${path}/${action}`, "POST", body)
    const responseStatus = async (response: Response, status: number) => {
      const body: unknown = await response.json()
      assert.equal(response.status, status, JSON.stringify(body))
      return body
    }

    await prisma.payrollRun.update({
      where: { id: run.id },
      data: { status: "CALCULATED" },
    })
    await prisma.employeeCompensation.create({
      data: {
        employeeId,
        payType: "MONTHLY",
        baseRate: "25000.00",
        effectiveFrom: period.startDate,
        createdById: admin.user.id,
        changeReason: "Synthetic initial compensation",
      },
    })
    const policy = await prisma.attendancePolicy.create({
      data: {
        name: "Freeze fixture",
        timeZone: "Asia/Manila",
        days: {
          create: Array.from({ length: 7 }, (_, weekday) => ({
            weekday,
            isWorkingDay: true,
            requiredMinutes: 480,
          })),
        },
      },
    })
    const assignment = await prisma.attendancePolicyAssignment.create({
      data: {
        employeeId,
        policyId: policy.id,
        effectiveFrom: period.startDate,
      },
    })
    const day = await prisma.attendanceWorkday.create({
      data: {
        employeeId,
        assignmentId: assignment.id,
        workDate: period.startDate,
        timeZone: "Asia/Manila",
        isWorkingDay: true,
        requiredMinutes: 480,
        policyName: "Freeze fixture",
        unpaidBreaksEnabled: true,
        overnightRequiresReview: false,
      },
    })
    const startedAt = new Date(period.startDate.getTime() + 60 * 60 * 1000)
    const endedAt = new Date(startedAt.getTime() + 60 * 60 * 1000)
    const session = await prisma.attendanceWorkSession.create({
      data: { employeeId, workdayId: day.id, startedAt, endedAt },
    })

    await prisma.attendanceWorkSession.update({
      where: { id: session.id },
      data: { endedAt: null },
    })
    await responseStatus(await change("freeze"), 409)
    await prisma.attendanceWorkSession.update({
      where: { id: session.id },
      data: { endedAt },
    })
    await responseStatus(await change("freeze", reader), 403)
    await responseStatus(await change("freeze", admin, { reason: "x" }), 400)
    const frozen = (await responseStatus(await change("freeze"), 200)) as {
      status: string
    }
    assert.equal(frozen.status, "FROZEN")
    await responseStatus(await change("freeze"), 409)
    await assert.rejects(
      prisma.attendanceWorkSession.update({
        where: { id: session.id },
        data: { endedAt: new Date(endedAt.getTime() + 60000) },
      }),
      /PAYROLL_PERIOD_FROZEN|payroll_period_source_frozen/,
    )
    await assert.rejects(
      prisma.attendanceBreak.create({
        data: {
          sessionId: session.id,
          startedAt: new Date(startedAt.getTime() + 60000),
          endedAt: new Date(startedAt.getTime() + 120000),
        },
      }),
      /PAYROLL_PERIOD_FROZEN|payroll_period_source_frozen/,
    )

    // Simulate a normal clock-in outside this cutoff. It must remain possible.
    const nextDate = new Date(period.endDate.getTime() + 86400000)
    const nextWorkday = await prisma.attendanceWorkday.create({
      data: {
        employeeId,
        assignmentId: assignment.id,
        workDate: nextDate,
        timeZone: "Asia/Manila",
        isWorkingDay: true,
        requiredMinutes: 480,
        policyName: "Freeze fixture",
        unpaidBreaksEnabled: true,
        overnightRequiresReview: false,
      },
    })
    await prisma.attendanceWorkSession.create({
      data: {
        employeeId,
        workdayId: nextWorkday.id,
        startedAt: new Date(nextDate.getTime() + 3600000),
        endedAt: null,
      },
    })

    const compensation = await prisma.employeeCompensation.findFirstOrThrow({
      where: { employeeId },
    })
    await assert.rejects(
      prisma.employeeCompensation.update({
        where: { id: compensation.id },
        data: { effectiveTo: period.startDate },
      }),
      /PAYROLL_PERIOD_FROZEN|payroll_period_source_frozen/,
    )
    const mutation = await responseStatus(
      await request(
        base,
        admin,
        `/payroll/compensation/${employeeId}/versions`,
        "POST",
        {
          payType: "MONTHLY",
          baseRate: "27000.00",
          currency: "PHP",
          effectiveFrom: period.endDate.toISOString().slice(0, 10),
          changeReason: "Attempt backdated compensation",
          components: [],
        },
      ),
      409,
    )
    assert.deepEqual(mutation, {
      error: "These source dates belong to a frozen payroll period.",
      code: "PAYROLL_PERIOD_FROZEN",
    })
    // Closing a historical version on the cutoff end and inserting the successor
    // after the cutoff must stay possible while the historical period is frozen.
    await prisma.employeeCompensation.update({
      where: { id: compensation.id },
      data: { effectiveTo: period.endDate },
    })
    await prisma.employeeCompensation.create({
      data: {
        employeeId,
        payType: "MONTHLY",
        baseRate: "26000.00",
        effectiveFrom: new Date(period.endDate.getTime() + 86400000),
        createdById: admin.user.id,
        changeReason: "Future compensation",
      },
    })

    const submit = () =>
      request(base, admin, `/payroll/runs/${run.id}/submit`, "POST", {
        calculationId: calculation.id,
      })
    await responseStatus(await submit(), 409)
    await responseStatus(await change("reopen", reader), 403)
    const reopened = (await responseStatus(await change("reopen"), 200)) as {
      status: string
    }
    assert.equal(reopened.status, "OPEN")
    await prisma.attendanceWorkSession.update({
      where: { id: session.id },
      data: { endedAt: new Date(endedAt.getTime() + 60000) },
    })
    await responseStatus(await submit(), 409)
    await responseStatus(await change("freeze"), 200)
    const history = await prisma.workforceManagementChange.findMany({
      where: { subjectId: period.id, action: "PAYROLL_PERIOD_FREEZE_CHANGED" },
    })
    assert.equal(history.length, 3)

    await prisma.payrollRun.update({
      where: { id: run.id },
      data: { status: "PENDING_APPROVAL" },
    })
    await responseStatus(await change("reopen"), 409)
    await prisma.payrollRun.update({
      where: { id: run.id },
      data: { status: "APPROVED" },
    })
    await responseStatus(await change("reopen"), 409)
  },
)

test(
  "a newly calculated frozen monthly cutoff can be submitted and independently approved",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await pg036App(t)
    const admin = await account(prisma, "freeze-positive-preparer")
    const reviewer = await account(prisma, "freeze-positive-reviewer")
    const startDate = new Date("2026-01-01T00:00:00.000Z")
    const configuration = await prisma.payrollConfiguration.create({
      data: {
        frequency: "MONTHLY",
        effectiveFrom: startDate,
        createdById: admin.user.id,
        changeReason: "Synthetic frozen monthly control",
      },
    })
    const period = await prisma.payrollPeriod.create({
      data: {
        configurationId: configuration.id,
        createdById: admin.user.id,
        startDate,
        endDate: new Date("2026-01-31T00:00:00.000Z"),
        cutoffLabel: "2026-01",
      },
    })
    const employee = await prisma.employee.create({
      data: {
        employeeId: "FREEZE-POSITIVE",
        fullName: "Synthetic freeze control",
        employmentType: "FULL_TIME",
        status: "ACTIVE",
        startDate,
      },
    })
    await prisma.employeeCompensation.create({
      data: {
        employeeId: employee.id,
        payType: "MONTHLY",
        baseRate: "25000.00",
        effectiveFrom: startDate,
        createdById: admin.user.id,
        changeReason: "Synthetic complete monthly salary",
      },
    })
    const post = async (
      path: string,
      actor = admin,
      body?: Record<string, unknown>,
      expected = 200,
    ) => {
      const response = await request(
        base,
        actor,
        "/payroll" + path,
        "POST",
        body,
      )
      const data: unknown = await response.json()
      assert.equal(response.status, expected, JSON.stringify(data))
      return data
    }
    const created = (await post(
      "/runs",
      admin,
      { periodId: period.id },
      201,
    )) as { id: string }
    await post("/periods/" + period.id + "/freeze", admin, {
      reason: "Monthly input reconciliation complete",
    })
    const calculated = (await post("/runs/" + created.id + "/calculate")) as {
      latestCalculation: {
        id: string
        status: string
        grossTotal: string
        calculatedItemCount: number
      }
    }
    assert.equal(calculated.latestCalculation.status, "COMPLETE")
    assert.equal(calculated.latestCalculation.grossTotal, "25000.00")
    assert.equal(calculated.latestCalculation.calculatedItemCount, 1)
    const approval = { calculationId: calculated.latestCalculation.id }
    await post("/runs/" + created.id + "/submit", admin, approval)
    await post("/runs/" + created.id + "/approve", admin, approval, 403)
    await post("/runs/" + created.id + "/approve", reviewer, approval)
    const approved = await prisma.payrollRun.findUniqueOrThrow({
      where: { id: created.id },
      include: { period: true },
    })
    assert.equal(approved.status, "APPROVED")
    assert.equal(approved.period.status, "FROZEN")
    await post(
      "/periods/" + period.id + "/reopen",
      reviewer,
      { reason: "Synthetic post-approval reopen" },
      409,
    )
  },
)
