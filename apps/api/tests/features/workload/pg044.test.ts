import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { test, type TestContext } from "node:test"
import { pg036App } from "../../support/pg036-payroll-documents.js"
import {
  actor,
  calendarFixture,
  endpoint,
  on,
  policy,
  protectedState,
  seedWorkload,
} from "../../support/pg044-workload.js"

type WorkloadResult = {
  departments: { id: string; name: string }[]
  staff: {
    fullName: string
    status: string
    department: { name: string } | null
    capacity: { scheduledHours: number; timeOffHours: number } | null
    team: { id: string; name: string } | null
    assignments: {
      weeklyHours: number | null
      project: { id: string; name: string; status: string }
    }[]
    planning: {
      requirement: object
      commitments: unknown[]
      approvedLeave: unknown[]
      approvedLeaveHours: number
      confirmedAvailableSlots: null
      overlaps: unknown[]
    }
  }[]
}

async function setup(t: TestContext) {
  const { prisma, base } = await pg036App(t)
  const origin = new URL(base).origin
  const seed = await seedWorkload(prisma)
  const get = (token = seed.reader.token) =>
    fetch(origin + endpoint, {
      headers: { Authorization: `Bearer ${token}` },
    })
  const body = async () => {
    const response = await get()
    assert.equal(response.status, 200)
    return (await response.json()) as WorkloadResult
  }
  return { prisma, seed, get, body }
}

test("PG-044-T009 roster eligibility, grouping and direct order", async (t) => {
  const { prisma, seed, body } = await setup(t)
  const zulu = await prisma.department.create({ data: { name: "Zulu" } })
  const empty = await prisma.department.create({ data: { name: "Bravo" } })
  for (const [name, role, departmentId, status] of [
    ["Zed", "STAFF", zulu.id, "INACTIVE"],
    ["Uma", "STAFF", null, "ON_LEAVE"],
    ["Retired", "STAFF", seed.department.id, "ACTIVE"],
    ["Disabled", "STAFF", seed.department.id, "ACTIVE"],
    ["Client employee", "USER", seed.department.id, "ACTIVE"],
    ["Unlinked", "STAFF", seed.department.id, "ACTIVE"],
  ] as const) {
    const account = name === "Unlinked" ? null : await actor(prisma, name, role)
    if (account && (name === "Retired" || name === "Disabled"))
      await prisma.user.update({
        where: { id: account.user.id },
        data:
          name === "Retired"
            ? { accountDeletedAt: new Date() }
            : { isActive: false },
      })
    await prisma.employee.create({
      data: {
        employeeId: `PG044-${name}`,
        fullName: name,
        userId: account?.user.id,
        departmentId,
        status,
      },
    })
  }
  const result = await body()
  assert.deepEqual(result.departments, [
    { id: seed.department.id, name: "Alpha" },
    { id: empty.id, name: "Bravo" },
    { id: zulu.id, name: "Zulu" },
  ])
  assert.deepEqual(
    result.staff.map(
      (row: {
        fullName: string
        status: string
        department: { name: string } | null
      }) => [row.fullName, row.status, row.department?.name ?? null],
    ),
    [
      ["Alice", "ACTIVE", "Alpha"],
      ["Head", "ACTIVE", "Alpha"],
      ["Zed", "INACTIVE", "Zulu"],
      ["Uma", "ON_LEAVE", null],
    ],
  )
})

test("PG-044-T010 selects exact weekly capacity and eligible unsorted allocation membership", async (t) => {
  const { prisma, seed, body } = await setup(t)
  await prisma.workloadCapacity.create({
    data: {
      employeeId: seed.staff.id,
      week: "2026-11-16",
      scheduledHours: 12,
      timeOffHours: 2,
      updatedById: seed.head.user.id,
    },
  })
  const expected = { "Synthetic Project": 36 } as Record<string, number | null>
  for (const [name, status, start, end, hours, included] of [
    ["Sunday", "PLANNED", "2026-11-15T00:00:00.000Z", null, 168, true],
    ["Monday end", "IN_PROGRESS", null, "2026-11-09T00:00:00.000Z", 0.25, true],
    ["Late Sunday", "IN_PROGRESS", "2026-11-15T00:00:00.001Z", null, 1, false],
    ["Before week", "PLANNED", null, "2026-11-08T23:59:59.999Z", 1, false],
    ["Completed", "COMPLETED", null, null, 1, false],
    ["Cancelled", "CANCELLED", null, null, 1, false],
    ["Unknown", "ON_HOLD", null, null, null, true],
  ] as const) {
    await prisma.project.create({
      data: {
        name,
        status,
        clientId: seed.client.user.id,
        staff: {
          create: {
            employeeId: seed.staff.id,
            approvedById: seed.head.user.id,
            weeklyHours: hours,
            allocationStart: start ? new Date(start) : null,
            allocationEnd: end ? new Date(end) : null,
          },
        },
      },
    })
    if (included) expected[name] = hours
  }
  const [member, head] = (await body()).staff
  assert.deepEqual(member.capacity, { scheduledHours: 40, timeOffHours: 8 })
  assert.equal(head.capacity, null)
  assert.equal(member.assignments.length, 4)
  assert.deepEqual(
    Object.fromEntries(
      member.assignments.map(
        (a: { project: { name: string }; weeklyHours: number | null }) => [
          a.project.name,
          a.weeklyHours,
        ],
      ),
    ),
    expected,
  )
})

test("PG-044-T011 evaluates daily policies across exclusive transitions and unknown rest days", async (t) => {
  const { prisma, seed, body } = await setup(t)
  const early = await policy(prisma, "Early", 240)
  const late = await policy(prisma, "Late", 540)
  await prisma.attendancePolicyAssignment.createMany({
    data: [
      {
        employeeId: seed.staff.id,
        policyId: early.id,
        effectiveFrom: on("2026-11-01"),
        effectiveUntil: on("2026-11-12"),
      },
      {
        employeeId: seed.staff.id,
        policyId: late.id,
        effectiveFrom: on("2026-11-12"),
        effectiveUntil: on("2026-11-16"),
      },
      {
        employeeId: seed.staff.id,
        policyId: early.id,
        effectiveFrom: on("2026-11-16"),
      },
    ],
  })
  const requirement = async () => (await body()).staff[0].planning.requirement
  const days = [240, 240, 240, 540, 540, 0, 0].map(
    (requiredMinutes, index) => ({
      workDate: `2026-11-${String(index + 9).padStart(2, "0")}`,
      requiredMinutes,
      isWorkingDay: index < 5,
      policyName: index < 3 ? "Early" : "Late",
      timeZone: "UTC",
    }),
  )
  assert.deepEqual(await requirement(), {
    days,
    knownHours: 30,
    totalHours: 30,
  })
  await prisma.attendancePolicyAssignment.updateMany({
    where: { employeeId: seed.staff.id, policyId: late.id },
    data: { effectiveUntil: on("2026-11-15") },
  })
  const cancelled = await prisma.attendancePolicyAssignment.create({
    data: {
      employeeId: seed.staff.id,
      policyId: early.id,
      effectiveFrom: on("2026-11-15"),
      effectiveUntil: on("2026-11-16"),
    },
  })
  await prisma.attendancePolicyAssignment.update({
    where: { id: cancelled.id },
    data: { cancelledAt: on("2026-11-14") },
  })
  assert.deepEqual(await requirement(), {
    days: [
      ...days.slice(0, 6),
      {
        workDate: "2026-11-15",
        requiredMinutes: null,
        isWorkingDay: null,
        policyName: null,
        timeZone: null,
      },
    ],
    knownHours: 30,
    totalHours: null,
  })
})

test("PG-044-T012 projects approved leave and head-scoped neutral commitment conflicts", async (t) => {
  const { prisma, seed, body } = await setup(t)
  const calendar = await calendarFixture(prisma, seed)
  const headPolicy = await policy(prisma, "Head policy", 480)
  const assignment = await prisma.attendancePolicyAssignment.create({
    data: {
      employeeId: seed.lead.id,
      policyId: headPolicy.id,
      effectiveFrom: on("2026-11-01"),
    },
  })
  for (const [date, status, leaveMinutes] of [
    ["2026-11-10", "APPROVED", 90],
    ["2026-11-11", "SUBMITTED", 120],
    ["2026-11-16", "APPROVED", 180],
  ] as const) {
    await prisma.leaveRequest.create({
      data: {
        requestKey: randomUUID(),
        employeeId: seed.lead.id,
        requestedById: seed.head.user.id,
        type: "ANNUAL",
        status,
        reason: "PRIVATE-PG044-reason",
        startDate: on(date),
        endDate: on(date),
        days: {
          create: {
            employeeId: seed.lead.id,
            assignmentId: assignment.id,
            workDate: on(date),
            timeZone: "UTC",
            policyName: "Head policy",
            baseRequiredMinutes: 480,
            leaveMinutes,
          },
        },
      },
    })
  }
  const foreign = await prisma.department.create({ data: { name: "Foreign" } })
  const foreignConversation = await prisma.requestConversation.create({
    data: { clientId: seed.client.user.id, departmentId: foreign.id },
  })
  for (const [conversationId, start, end, status] of [
    [
      foreignConversation.id,
      "2026-11-10T10:10:00Z",
      "2026-11-10T10:20:00Z",
      "SCHEDULED",
    ],
    [
      calendar.conversation.id,
      "2026-11-08T23:00:00Z",
      "2026-11-09T00:00:00Z",
      "SCHEDULED",
    ],
    [
      calendar.conversation.id,
      "2026-11-16T00:00:00Z",
      "2026-11-16T01:00:00Z",
      "SCHEDULED",
    ],
    [
      calendar.conversation.id,
      "2026-11-10T10:10:00Z",
      "2026-11-10T10:20:00Z",
      "COMPLETED",
    ],
  ] as const) {
    await prisma.conversationMeeting.create({
      data: {
        conversationId,
        clientActionId: randomUUID(),
        startsAt: new Date(start),
        endsAt: new Date(end),
        status,
        notes: "PRIVATE-PG044",
        location: "PRIVATE-PG044",
      },
    })
  }
  const service = await prisma.service.create({
    data: { name: "Synthetic planning", description: "Synthetic only" },
  })
  for (const status of ["UNDER_REVIEW", "CANCELLED"] as const) {
    const request = await prisma.serviceRequest.create({
      data: {
        clientId: seed.client.user.id,
        serviceId: service.id,
        title: "Synthetic planning",
        status,
        acceptedDepartmentId: seed.department.id,
        workflow: { create: {} },
      },
    })
    await prisma.workflowConsultation.create({
      data: {
        requestId: request.id,
        startsAt: new Date("2026-11-10T09:00:00Z"),
        endsAt: new Date("2026-11-10T10:30:00Z"),
        location: "PRIVATE-PG044",
      },
    })
  }
  const result = await body()
  const [member, lead] = result.staff
  assert.deepEqual(member.planning.commitments, [])
  assert.deepEqual(lead.planning.approvedLeave, [
    { workDate: "2026-11-10", minutes: 90 },
  ])
  assert.equal(lead.planning.approvedLeaveHours, 1.5)
  assert.equal(lead.planning.confirmedAvailableSlots, null)
  assert.deepEqual(lead.planning.commitments, [
    {
      id: "commitment-1",
      title: "Service consultation",
      startsAt: "2026-11-10T09:00:00.000Z",
      endsAt: "2026-11-10T10:30:00.000Z",
      overlapsLeave: true,
    },
    ...calendar.meetings.slice(0, 3).map((meeting, index) => ({
      id: `commitment-${index + 2}`,
      title: "Service meeting",
      startsAt: meeting.startsAt.toISOString(),
      endsAt: meeting.endsAt.toISOString(),
      overlapsLeave: true,
    })),
  ])
  assert.deepEqual(lead.planning.overlaps, [
    { firstId: "commitment-1", secondId: "commitment-2" },
    { firstId: "commitment-2", secondId: "commitment-3" },
  ])
})

test("PG-044-T013 returns only explicitly safe workload projection fields", async (t) => {
  const { prisma, seed, body } = await setup(t)
  const calendar = await calendarFixture(prisma, seed)
  const team = await prisma.team.create({
    data: {
      name: "Synthetic team",
      departmentId: seed.department.id,
      description: "PRIVATE-PG044-team",
    },
  })
  await prisma.employee.update({
    where: { id: seed.staff.id },
    data: { teamId: team.id },
  })
  const result = await body()
  const keys = (value: object, expected: string[]) =>
    assert.deepEqual(Object.keys(value).sort(), expected.sort())
  keys(result, [
    "department",
    "departments",
    "week",
    "staff",
    "projects",
    "capabilities",
  ])
  for (const department of result.departments) keys(department, ["id", "name"])
  assert.deepEqual(result.staff[0].team, {
    id: team.id,
    name: "Synthetic team",
  })
  for (const member of result.staff) {
    keys(member, [
      "id",
      "fullName",
      "position",
      "status",
      "profileSpecialties",
      "team",
      "department",
      "capacity",
      "assignments",
      "planning",
    ])
    keys(member.planning, [
      "requirement",
      "approvedLeave",
      "approvedLeaveHours",
      "confirmedAvailableSlots",
      "commitments",
      "overlaps",
    ])
    if (member.department) keys(member.department, ["id", "name"])
    if (member.team) keys(member.team, ["id", "name"])
    for (const commitment of member.planning.commitments as object[]) {
      keys(commitment, ["id", "title", "startsAt", "endsAt", "overlapsLeave"])
    }
    for (const overlap of member.planning.overlaps as object[]) {
      keys(overlap, ["firstId", "secondId"])
    }
    keys(member.planning.requirement, ["days", "knownHours", "totalHours"])
    if (member.capacity)
      keys(member.capacity, ["scheduledHours", "timeOffHours"])
    for (const assignment of member.assignments) {
      keys(assignment, [
        "id",
        "employeeId",
        "projectId",
        "weeklyHours",
        "allocationStart",
        "allocationEnd",
        "project",
      ])
      keys(assignment.project, ["id", "name", "status"])
    }
  }
  assert.deepEqual(result.staff[0].assignments[0].project, {
    id: seed.project.id,
    name: seed.project.name,
    status: "ON_HOLD",
  })
  const serialized = JSON.stringify(result)
  for (const excluded of [
    "PRIVATE-PG044",
    seed.member.user.id,
    seed.client.user.id,
    calendar.conversation.id,
    ...calendar.meetings.map(({ id }) => id),
  ]) {
    assert.equal(serialized.includes(excluded), false, excluded)
  }
})

test("PG-044-T014 separates session activity from immutable domain and audit state", async (t) => {
  const { prisma, seed, get } = await setup(t)
  const before = await protectedState(prisma)
  const where = { userId: seed.reader.user.id }
  const fresh = new Date(Date.now() - 1000)
  await prisma.session.updateMany({ where, data: { lastActiveAt: fresh } })
  const readSession = () => prisma.session.findFirstOrThrow({ where })
  const baseline = await readSession()
  assert.equal((await get()).status, 200)
  assert.deepEqual(await readSession(), baseline)
  await prisma.session.updateMany({
    where,
    data: { lastActiveAt: new Date(Date.now() - 360001) },
  })
  assert.equal((await get()).status, 200)
  const touched = await readSession()
  assert.ok(touched.lastActiveAt && touched.lastActiveAt > fresh)
  assert.deepEqual({ ...touched, lastActiveAt: fresh }, baseline)
  for (const state of ["disabled", "archived", "expired", "revoked"]) {
    const candidate = await actor(prisma, state, "SUPERADMIN")
    const userId = candidate.user.id
    if (state === "disabled" || state === "archived")
      await prisma.user.update({
        where: { id: userId },
        data:
          state === "disabled"
            ? { isActive: false }
            : { accountDeletedAt: new Date() },
      })
    else if (state === "expired")
      await prisma.session.updateMany({
        where: { userId },
        data: { expiresAt: new Date(0) },
      })
    else await prisma.session.deleteMany({ where: { userId } })
    const denied = await get(candidate.token)
    assert.equal(denied.status, 401)
    assert.deepEqual(await denied.json(), {
      error: "Invalid or expired session",
    })
  }
  assert.deepEqual(await protectedState(prisma), before)
})
