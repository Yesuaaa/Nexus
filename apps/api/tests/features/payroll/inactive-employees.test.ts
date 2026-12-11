import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { test } from "node:test"
import {
  account,
  json,
  request,
} from "../../support/pg036-payroll-documents.js"
import { startPgliteApp } from "../../support/pglite-app.js"

type RunDetail = {
  status: string
  latestCalculation: {
    id: string
    status: string
    netTotal: string
    calculatedItemCount: number
    blockedItemCount: number
    leftOutEmployees?: {
      id: string
      employeeNumber: string
      fullName: string
      payType: string | null
    }[]
  }
  calculationHistory: { leftOutEmployees?: object[] }[]
}

const workDate = new Date("2026-11-02")

async function setup(t: Parameters<typeof startPgliteApp>[0]) {
  const { prisma, base } = await startPgliteApp(t)
  const admin = await account(prisma, "inactive-preparer")
  const approver = await account(prisma, "inactive-approver")
  const configuration = await prisma.payrollConfiguration.create({
    data: {
      frequency: "MONTHLY",
      effectiveFrom: new Date("2026-01-01"),
      createdById: admin.user.id,
      changeReason: "Inactive employee fixture",
    },
  })
  const period = await prisma.payrollPeriod.create({
    data: {
      configurationId: configuration.id,
      createdById: admin.user.id,
      cutoffLabel: "One payroll day",
      startDate: workDate,
      endDate: workDate,
    },
  })
  const { id: runId } = await json<{ id: string }>(
    await request(base, admin, "/payroll/runs", "POST", {
      periodId: period.id,
    }),
    201,
  )
  const policy = await prisma.attendancePolicy.create({
    data: {
      name: "Inactive employee policy",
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

  async function employee(
    label: string,
    status: "ACTIVE" | "INACTIVE",
    payType: "MONTHLY" | "DAILY" | null,
    startDate: Date | null = new Date("2025-01-01"),
  ) {
    const user = await prisma.user.create({
      data: {
        email: `${label}@inactive-payroll.test`,
        fullName: `Payroll ${label}`,
        passwordHash: "test-only",
        role: "STAFF",
        isActive: status === "ACTIVE",
      },
    })
    const created = await prisma.employee.create({
      data: {
        employeeId: `EXP-${label}`,
        fullName: `Payroll ${label}`,
        employmentType: "FULL_TIME",
        userId: user.id,
        status,
        startDate,
      },
    })
    if (payType)
      await prisma.employeeCompensation.create({
        data: {
          employeeId: created.id,
          payType,
          baseRate: "1000.00",
          currency: "PHP",
          effectiveFrom: new Date("2026-01-01"),
          createdById: admin.user.id,
          changeReason: "Inactive employee fixture",
        },
      })
    const assignment = await prisma.attendancePolicyAssignment.create({
      data: {
        employeeId: created.id,
        policyId: policy.id,
        effectiveFrom: new Date("2026-01-01"),
      },
    })
    return { id: created.id, userId: user.id, assignmentId: assignment.id }
  }
  const work = (employeeId: string, day: string) =>
    prisma.attendanceWorkSession.create({
      data: {
        employeeId,
        startedAt: new Date(`${day}T01:00:00Z`),
        endedAt: new Date(`${day}T09:00:00Z`),
      },
    })
  const leave = (
    person: { id: string; userId: string; assignmentId: string },
    status: "SUBMITTED" | "APPROVED",
  ) =>
    prisma.leaveRequest.create({
      data: {
        requestKey: randomUUID(),
        employeeId: person.id,
        requestedById: person.userId,
        type: "ANNUAL",
        reason: "Inactive employee fixture",
        startDate: workDate,
        endDate: workDate,
        status,
        ...(status === "APPROVED"
          ? { verifiedById: admin.user.id, verifiedAt: new Date() }
          : {}),
        days: {
          create: {
            employeeId: person.id,
            assignmentId: person.assignmentId,
            workDate,
            timeZone: policy.timeZone,
            policyName: policy.name,
            baseRequiredMinutes: 480,
            leaveMinutes: 480,
          },
        },
      },
    })
  const calculate = () =>
    request(base, admin, `/payroll/runs/${runId}/calculate`, "POST")
  const detail = async () =>
    json<RunDetail>(await request(base, admin, `/payroll/runs/${runId}`))
  const decide = (
    actor: typeof admin,
    action: "submit" | "approve",
    calculationId: string,
  ) =>
    request(base, actor, `/payroll/runs/${runId}/${action}`, "POST", {
      calculationId,
    })
  return {
    prisma,
    base,
    admin,
    approver,
    runId,
    employee,
    work,
    leave,
    calculate,
    detail,
    decide,
  }
}

test(
  "inactive employees are left out only when nothing is recorded in the period",
  { timeout: 120_000 },
  async (t) => {
    const app = await setup(t)
    const { base, admin } = app
    const active = await app.employee("Active", "ACTIVE", "DAILY")
    await app.work(active.id, "2026-11-02")
    const monthly = await app.employee("Left-monthly", "INACTIVE", "MONTHLY")
    // Work outside the period doesn't count.
    await app.work(monthly.id, "2026-11-01")
    await app.work(monthly.id, "2026-11-03")
    const unapproved = await app.employee(
      "Left-unapproved",
      "INACTIVE",
      null,
      null,
    )
    await app.leave(unapproved, "SUBMITTED")
    const worked = await app.employee("Worked", "INACTIVE", "DAILY")
    await app.work(worked.id, "2026-11-02")
    const onLeave = await app.employee("On-leave", "INACTIVE", "DAILY")
    const approvedLeave = await app.leave(onLeave, "APPROVED")

    const leftOut = [
      {
        id: monthly.id,
        employeeNumber: "EXP-Left-monthly",
        fullName: "Payroll Left-monthly",
        payType: "MONTHLY",
      },
      {
        id: unapproved.id,
        employeeNumber: "EXP-Left-unapproved",
        fullName: "Payroll Left-unapproved",
        payType: null,
      },
    ]
    await json(await app.calculate())
    const first = (await app.detail()).latestCalculation
    assert.deepEqual(first.leftOutEmployees, leftOut)
    assert.deepEqual(
      [first.status, first.netTotal, first.calculatedItemCount],
      ["REVIEW_REQUIRED", "1000.00", 1],
    )
    const items = await json<{
      rows: {
        employeeId: string
        status: string
        netAmount: string | null
        blocks: { code: string; message: string }[]
      }[]
    }>(await request(base, admin, `/payroll/runs/${app.runId}/items`))
    assert.deepEqual(
      items.rows
        .map(({ employeeId, status, netAmount }) => [
          employeeId,
          status,
          netAmount,
        ])
        .sort(),
      [
        [active.id, "CALCULATED", "1000.00"],
        [worked.id, "BLOCKED", null],
        [onLeave.id, "BLOCKED", null],
      ].sort(),
    )
    const reason = (employeeId: string) =>
      items.rows
        .find((item) => item.employeeId === employeeId)
        ?.blocks.find(({ code }) => code === "EMPLOYEE_INACTIVE")?.message
    assert.match(reason(worked.id) ?? "", /back to Active in Employee Mana/)
    assert.match(reason(onLeave.id) ?? "", /reverse it in Leave Requests/)
    assert.equal((await app.decide(admin, "submit", first.id)).status, 409)

    // Both messages must lead to a run that can be submitted.
    await json(
      await request(base, admin, `/employees/${worked.id}`, "PUT", {
        status: "ACTIVE",
      }),
    )
    await json(
      await request(
        base,
        admin,
        `/leave/requests/${approvedLeave.id}/reverse`,
        "POST",
        {
          actionId: randomUUID(),
          expectedVersion: approvedLeave.version,
          note: "Left before the leave",
        },
      ),
    )
    await json(await app.calculate())
    const second = (await app.detail()).latestCalculation
    assert.deepEqual(
      [second.status, second.netTotal, second.calculatedItemCount],
      ["COMPLETE", "2000.00", 2],
    )
    assert.deepEqual(second.leftOutEmployees, [
      ...leftOut,
      {
        id: onLeave.id,
        employeeNumber: "EXP-On-leave",
        fullName: "Payroll On-leave",
        payType: "DAILY",
      },
    ])
    await json(await app.decide(admin, "submit", second.id))
    await json(await app.decide(app.approver, "approve", second.id))

    // Deactivating again doesn't disturb the approved snapshot.
    await json(
      await request(base, admin, `/employees/${worked.id}`, "PUT", {
        status: "INACTIVE",
      }),
    )
    const approved = await app.detail()
    assert.equal(approved.status, "APPROVED")
    assert.equal(approved.latestCalculation.netTotal, "2000.00")
    assert.equal(approved.latestCalculation.leftOutEmployees?.length, 3)
  },
)

test(
  "a run is refused when every employee would be left out, and old calculations still open",
  { timeout: 120_000 },
  async (t) => {
    const app = await setup(t)
    const { prisma, admin } = app
    await app.employee("Only", "INACTIVE", "MONTHLY")
    const response = await app.calculate()
    assert.equal(response.status, 409)
    assert.deepEqual(await response.json(), {
      error: "No employees are eligible for this payroll period",
    })
    assert.equal(await prisma.payrollRunCalculation.count(), 0)

    // Calculations saved before this rule have no left-out list.
    for (const [index, inputSnapshot] of [
      {},
      { algorithmVersion: "conservative-1", employeeCount: 1 },
    ].entries())
      await prisma.payrollRunCalculation.create({
        data: {
          runId: app.runId,
          revision: index + 1,
          status: "BLOCKED",
          createdById: admin.user.id,
          inputSnapshot,
        },
      })
    const { calculationHistory } = await app.detail()
    assert.equal(calculationHistory.length, 2)
    for (const calculation of calculationHistory) {
      assert.equal("leftOutEmployees" in calculation, false)
      assert.equal("inputSnapshot" in calculation, false)
    }
  },
)
