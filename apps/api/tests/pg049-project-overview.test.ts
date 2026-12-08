import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { test, type TestContext } from "node:test"
import { SignJWT } from "jose"
import { jwtKey } from "../src/features/auth/auth.jwt.js"
import type { Prisma } from "../src/generated/prisma/client.js"
import { pg036App } from "./support/pg036-payroll-documents.js"
import {
  account,
  clock,
  departments,
  endpoint,
  expectedTotals,
  fixture,
  overview,
  plan,
  protectedState,
  recentOrder,
  statuses,
} from "./support/pg049-project-overview.js"

async function setup(t: TestContext, populate = true) {
  const { prisma, origin } = await pg036App(t)
  const actors = await fixture(prisma, populate)
  const get = (
    token: string | null = actors.root.token,
    query = "",
    method = "GET",
  ) =>
    fetch(origin + endpoint + query, {
      method,
      headers: token ? { authorization: "Bearer " + token } : {},
    })
  return { prisma, ...actors, get, read: async () => overview(await get()) }
}

test("PG-049-T003 independent Express authentication and current sessions", async (t) => {
  const s = await setup(t)
  for (const token of [null, "invalid"]) {
    const res = await s.get(token)
    assert.equal(res.status, 401)
    assert.deepEqual(await res.json(), { error: "Authentication required" })
  }
  const actors = await Promise.all(
    ["revoked", "mismatch", "expired", "inactive", "deleted"].map((label) =>
      account(s.prisma, "pg049-" + label, "SUPERADMIN"),
    ),
  )
  await s.prisma.session.deleteMany({ where: { userId: actors[0].user.id } })
  await s.prisma.session.updateMany({
    where: { userId: actors[1].user.id },
    data: { userId: s.root.user.id },
  })
  await s.prisma.session.updateMany({
    where: { userId: actors[2].user.id },
    data: { expiresAt: new Date(0) },
  })
  await s.prisma.user.update({
    where: { id: actors[3].user.id },
    data: { isActive: false },
  })
  await s.prisma.user.update({
    where: { id: actors[4].user.id },
    data: { accountDeletedAt: clock },
  })
  for (const actor of actors) {
    const response = await s.get(actor.token)
    assert.equal(response.status, 401)
    assert.deepEqual(await response.json(), {
      error: "Invalid or expired session",
    })
  }
  const session = await s.prisma.session.findFirstOrThrow({
    where: { userId: s.root.user.id },
  })
  const now = Math.floor(Date.now() / 1000)
  const expired = await new SignJWT({ sid: session.id })
    .setProtectedHeader({ alg: "HS256", typ: "at+jwt" })
    .setSubject(s.root.user.id)
    .setIssuer("nexus-api")
    .setAudience("nexus-web")
    .setIssuedAt(now - 60)
    .setExpirationTime(now - 30)
    .setJti(randomUUID())
    .sign(jwtKey())
  const response = await s.get(expired)
  assert.equal(response.status, 401)
  assert.deepEqual(await response.json(), {
    error: "Invalid or expired session",
    code: "ACCESS_TOKEN_EXPIRED",
  })
  for (const denied of [s.admin, s.ordinary, s.head, s.client, s.staff]) {
    const res = await s.get(denied.token)
    assert.equal(res.status, 403)
    assert.deepEqual(await res.json(), { error: "Insufficient permissions" })
  }
})

test("PG-049-T004 query parameters cannot alter the overview population", async (t) => {
  const s = await setup(t)
  const baseline = await s.read()
  for (const query of [
    "departmentId=" + departments.a,
    "departmentId=" + departments.b,
    "status=CANCELLED",
    "from=2099",
    "page=99",
    "departmentId=a&departmentId=b",
  ])
    assert.deepEqual(
      await overview(await s.get(s.root.token, "?" + query)),
      baseline,
      query,
    )
  assert.equal((await s.get(s.root.token, "", "POST")).ok, false)
})

test("PG-049-T005 counts projects, accepted departments and unused groups independently", async (t) => {
  const s = await setup(t)
  const data = await s.read()
  assert.equal(data.totals.totalProjects, 8)
  assert.equal(data.totals.departmentsWithProjects, 2)
  assert.equal(data.totals.workspaceGroups, 3)
  assert.equal(data.totals.projectsWithoutDepartment, 2)
  assert.deepEqual(
    data.departments.map((d) => [d.departmentId, d.projectCount]),
    [
      [departments.a, 3],
      [departments.b, 3],
      [null, 2],
    ],
  )
  for (const [id, department, identity] of [
    ["p1", departments.a, "group:g1"],
    ["p2", departments.a, "group:g1"],
    ["p3", departments.b, "group:g1"],
    ["p7", null, "ungrouped-project:p7"],
    ["p8", null, "ungrouped-project:p8"],
  ]) {
    const found = data.recentlyUpdatedProjects.find((p) => p.id === id)
    assert.equal(found?.departmentId, department)
    assert.equal(found?.identity, identity)
  }
})

test("PG-049-T006 validates supported and invalid work-plan shapes", async (t) => {
  const s = await setup(t, false)
  await s.add("one", departments.a, "PLANNED")
  const first = plan(1, 1).phases[0]
  for (const [label, value] of [
    ["sql-null", undefined],
    ["scalar", 42],
    ["empty-phases", { phases: [] }],
    ["empty-tasks", plan(0, 0)],
    ["phase-type", { phases: [false] }],
    ["task-type", { phases: [{ ...first, tasks: [false] }] }],
    [
      "status",
      {
        phases: [
          { ...first, tasks: [{ ...first.tasks[0], status: "UNKNOWN" }] },
        ],
      },
    ],
    ["phase-duplicate", { phases: [first, { ...first, tasks: [] }] }],
    [
      "task-duplicate",
      { phases: [{ ...first, tasks: [first.tasks[0], first.tasks[0]] }] },
    ],
    ["phase-task-duplicate", { phases: [{ ...first, id: first.tasks[0].id }] }],
  ] as const) {
    await s.prisma.project.update({
      where: { id: "one" },
      data: {
        workPlan:
          value === undefined
            ? (await import("../src/generated/prisma/client.js")).Prisma.DbNull
            : (value as Prisma.InputJsonValue),
      },
    })
    const { totals } = await s.read()
    assert.equal(totals.totalTasks, 0, label)
    assert.equal(totals.completedTasks, 0, label)
    assert.equal(totals.projectsWithoutTasks, 1, label)
  }
  await s.prisma.project.update({
    where: { id: "one" },
    data: {
      workPlan: {
        phases: [
          first,
          {
            id: "second",
            title: "Second phase",
            tasks: [
              { ...first.tasks[0], id: "second-task", status: "NOT_STARTED" },
            ],
          },
        ],
      },
    },
  })
  const { totals } = await s.read()
  assert.equal(totals.projectsWithTasks, 1)
  assert.equal(totals.totalTasks, 2)
  assert.equal(totals.completedTasks, 1)
})

test("PG-049-T007 characterizes SQL missing-key behavior independently", async (t) => {
  const s = await setup(t, false)
  await s.add("one", departments.a, "PLANNED")
  const phase = plan(1, 1).phases[0],
    task = phase.tasks[0]
  const omit = (x: Record<string, unknown>, key: string) =>
    Object.fromEntries(Object.entries(x).filter(([k]) => k !== key))
  for (const [label, entry, expected] of [
    ["phase-id", omit(phase, "id"), 1],
    ["phase-title", omit(phase, "title"), 1],
    ["tasks", omit(phase, "tasks"), 0],
    ...["id", "title", "role", "status"].map(
      (key) =>
        [
          key,
          { ...phase, tasks: [omit(task, key)] },
          key === "status" ? 0 : 1,
        ] as const,
    ),
    ["json-null", { ...phase, title: null }, 0],
    ["duplicate-null", { ...omit(phase, "id"), tasks: [omit(task, "id")] }, 0],
  ] as const) {
    await s.prisma.project.update({
      where: { id: "one" },
      data: { workPlan: { phases: [entry] } as Prisma.InputJsonValue },
    })
    assert.equal((await s.read()).totals.totalTasks, expected, label)
  }
})

test("PG-049-T008 proves exact all-status weighted tasks", async (t) => {
  const s = await setup(t, false)
  assert.equal((await s.read()).totals.totalTasks, 0)
  await s.add("single", undefined, "PLANNED")
  let control = (await s.read()).totals
  assert.equal(control.totalProjects, 1)
  assert.equal(control.projectsWithoutTasks, 1)
  assert.equal(control.totalTasks, 0)
  await s.prisma.project.update({
    where: { id: "single" },
    data: { workPlan: plan(0, 1) },
  })
  control = (await s.read()).totals
  assert.equal(control.projectsWithTasks, 1)
  assert.equal(control.totalTasks, 1)
  assert.equal(control.completedTasks, 0)
  await s.prisma.project.delete({ where: { id: "single" } })
  await s.populateProjects()
  const data = await s.read()
  assert.deepEqual(data.totals, expectedTotals)
  assert.deepEqual(
    data.statusDistribution,
    statuses.map((status, i) => ({ status, count: [1, 2, 1, 2, 2][i] })),
  )
  assert.deepEqual(
    data.departments.map((d) => [
      d.departmentId,
      d.planned,
      d.inProgress,
      d.onHold,
      d.completed,
      d.cancelled,
      d.completedTasks,
      d.totalTasks,
    ]),
    [
      [departments.a, 1, 1, 0, 1, 0, 2, 5],
      [departments.b, 0, 1, 1, 1, 0, 1, 3],
      [null, 0, 0, 0, 0, 2, 0, 0],
    ],
  )
  const check = await setupTaskControl(s)
  assert.equal(check.totals.totalTasks, 9)
  assert.equal(check.totals.completedTasks, 3)
})
async function setupTaskControl(s: Awaited<ReturnType<typeof setup>>) {
  await s.prisma.project.update({
    where: { id: "p7" },
    data: { workPlan: plan(0, 1) },
  })
  return s.read()
}

test("PG-049-T009 separates active staffing, ownership and accepted department", async (t) => {
  const s = await setup(t)
  const data = await s.read()
  const {
    activeProjects,
    activeAssignments,
    activeProjectsWithoutLead,
    activeProjectsWithoutTeam,
  } = data.totals
  assert.deepEqual(
    [
      activeProjects,
      activeAssignments,
      activeProjectsWithoutLead,
      activeProjectsWithoutTeam,
    ],
    [4, 4, 3, 1],
  )
  assert.deepEqual(
    data.topStaffAssignments.map((r) => [
      r.employeeId,
      r.departmentName,
      r.activeProjects,
      r.leadProjects,
    ]),
    [
      ["e1", "Design", 2, 1],
      ["e2", "Marketing", 1, 0],
      ["e3", null, 1, 0],
    ],
  )
  assert.equal(
    data.recentlyUpdatedProjects.find((p) => p.id === "p2")?.departmentId,
    departments.a,
  )
})

test("PG-049-T010 staff ranking cap, exact tie order and composite uniqueness", async (t) => {
  const s = await setup(t, false)
  await s.add("one", departments.a, "PLANNED")
  await s.add("two", departments.b, "IN_PROGRESS")
  await s.add("closed", departments.b, "CANCELLED")
  for (const [i, name] of ["A", "A", "B", "C", "D", "E", "F"].entries()) {
    const id = "e0" + (i + 1)
    await s.prisma.employee.create({
      data: {
        id,
        employeeId: "Rank-" + id,
        fullName: name,
        departmentId: i === 2 ? null : departments.a,
        status: i === 3 ? "INACTIVE" : "ACTIVE",
      },
    })
    await s.assign("one", id, i === 0)
    if (i < 2) await s.assign("two", id)
  }
  await s.assign("closed", "e03", true)
  const rows = (await s.read()).topStaffAssignments
  assert.deepEqual(
    rows.map((r) => r.employeeId),
    ["e01", "e02", "e03", "e04", "e05", "e06"],
  )
  assert.deepEqual(
    rows.map((r) => r.activeProjects),
    [2, 2, 1, 1, 1, 1],
  )
  assert.deepEqual(
    rows.map((r) => r.leadProjects),
    [1, 0, 0, 0, 0, 0],
  )
  assert.equal(rows[2].departmentName, null)
  assert.deepEqual(Object.keys(rows[0]).sort(), [
    "activeProjects",
    "departmentName",
    "employeeId",
    "fullName",
    "leadProjects",
  ])
  await s.prisma.employee.update({
    where: { id: "e06" },
    data: { fullName: "AA" },
  })
  assert.deepEqual(
    (await s.read()).topStaffAssignments.map((r) => r.employeeId),
    ["e01", "e02", "e06", "e03", "e04", "e05"],
  )
  await assert.rejects(() => s.assign("one", "e01"), { code: "P2002" })
})

test("PG-049-T011 recency has an exact cap and cutoff tie without a time window", async (t) => {
  const s = await setup(t)
  await s.add("p9", departments.a, "COMPLETED", plan(0, 0), undefined, clock)
  await s.prisma.projectWorkspaceGroup.create({
    data: {
      id: "p8",
      name: "Synthetic colliding group",
      clientId: s.client.user.id,
      createdById: s.head.user.id,
      structure: "MULTI_WORKSTREAM",
    },
  })
  await s.prisma.project.update({
    where: { id: "p2" },
    data: {
      workspaceGroupId: "p8",
      updatedAt: new Date(clock.getTime() + 86400000),
    },
  })
  const future = new Date("2099-01-01T00:30:00Z")
  await s.prisma.project.update({
    where: { id: "p8" },
    data: { updatedAt: future },
  })
  const rows = (await s.read()).recentlyUpdatedProjects
  assert.deepEqual(
    rows.map((r) => r.id),
    recentOrder,
  )
  assert.equal(rows[0].updatedAt, future.toISOString())
  assert.equal(rows[0].status, "CANCELLED")
  assert.equal(rows[0].departmentName, "Unassigned department")
  assert.equal(rows[0].identity, "ungrouped-project:p8")
  assert.equal(rows.find((r) => r.id === "p2")?.identity, "group:p8")
  assert.equal(rows.at(-1)?.identity, "group:g1")
  assert.deepEqual(Object.keys(rows[0]).sort(), [
    "departmentId",
    "departmentName",
    "id",
    "identity",
    "name",
    "status",
    "updatedAt",
  ])
})

test("PG-049-T012 safe projections and unchanged domain and history", async (t) => {
  const s = await setup(t)
  await s.prisma.session.updateMany({
    where: { userId: s.root.user.id },
    data: { lastActiveAt: clock },
  })
  const session = () =>
    s.prisma.session.findFirstOrThrow({ where: { userId: s.root.user.id } })
  const initial = await session()
  const pre = await protectedState(s.prisma)
  const data = await s.read()
  assert.deepEqual(Object.keys(data).sort(), [
    "departments",
    "recentlyUpdatedProjects",
    "statusDistribution",
    "topStaffAssignments",
    "totals",
  ])
  assert.deepEqual(Object.keys(data.departments[0]).sort(), [
    "cancelled",
    "completed",
    "completedTasks",
    "departmentId",
    "departmentName",
    "inProgress",
    "onHold",
    "planned",
    "projectCount",
    "projectsWithTasks",
    "projectsWithoutTasks",
    "totalTasks",
  ])
  assert.doesNotMatch(
    JSON.stringify(data),
    /private-pg049|00005550100|private project description|clientId|passwordHash|workPlan|payment|invoice/,
  )
  assert.deepEqual(await protectedState(s.prisma), pre)
  assert.equal((await s.get(s.admin.token)).status, 403)
  assert.deepEqual(await protectedState(s.prisma), pre)
  const after = await session()
  assert.ok(
    after.lastActiveAt &&
      initial.lastActiveAt &&
      after.lastActiveAt > initial.lastActiveAt,
  )
  await s.read()
  assert.deepEqual(await session(), after)
})
