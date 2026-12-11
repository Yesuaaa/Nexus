import assert from "node:assert/strict"
import { test } from "node:test"
import { PrismaPg } from "@prisma/adapter-pg"
import { approveBooking, seedPg053 } from "./support/pg053-project-workspace.js"
import { startPgliteApp } from "./support/pglite-app.js"

import type { TestContext } from "node:test"

async function fixture(t: TestContext) {
  const { prisma, base } = await startPgliteApp(t)
  const seed = await seedPg053(prisma)
  const { sessions } = seed
  function call(path: string, actor?: string, method = "GET", body?: unknown) {
    const token = actor ? sessions.get(actor) : undefined
    return fetch(base + "/project-workspace" + path, {
      method,
      headers: {
        ...(token ? { authorization: "Bearer " + token } : {}),
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  }
  return { prisma, call, ...seed }
}

async function directory(
  f: Awaited<ReturnType<typeof fixture>>,
  query = "",
  token = f.headA.id,
) {
  return f.call("/directory" + query, token)
}

async function mutationSnapshot(f: Awaited<ReturnType<typeof fixture>>) {
  const orderBy = { id: "asc" } as const
  return {
    assignments: await f.prisma.projectStaff.findMany({ orderBy }),
    projects: await f.prisma.project.findMany({ orderBy }),
    groups: await f.prisma.projectWorkspaceGroup.findMany({ orderBy }),
    requests: await f.prisma.serviceRequest.findMany({ orderBy }),
    workflows: await f.prisma.requestWorkflow.findMany({
      orderBy: { requestId: "asc" },
    }),
    events: await f.prisma.workflowEvent.findMany({ orderBy }),
    projectAudits: await f.prisma.projectManagementLog.findMany({ orderBy }),
    serviceAudits: await f.prisma.serviceOperationLog.findMany({ orderBy }),
    milestones: await f.prisma.projectMilestone.findMany({ orderBy }),
    approvals: await f.prisma.workflowApproval.findMany({ orderBy }),
    payments: await f.prisma.workflowPayment.findMany({ orderBy }),
    invoices: await f.prisma.invoice.findMany({ orderBy }),
    invoicePayments: await f.prisma.invoicePayment.findMany({ orderBy }),
    departments: await f.prisma.department.findMany({ orderBy }),
    employees: await f.prisma.employee.findMany({ orderBy }),
    accounts: await f.prisma.user.findMany({ orderBy }),
    sessions: await f.prisma.session.findMany({
      orderBy,
      select: { id: true, userId: true, expiresAt: true },
    }),
  }
}

test("PG-053-T004 independent session and actor admission", async (t) => {
  const f = await fixture(t)
  const initial = await mutationSnapshot(f)
  assert.equal((await f.call("")).status, 401)
  assert.equal((await f.call("/directory")).status, 401)
  f.sessions.set("invalid-token", "eyJhbGciOiJIUzI1NiJ9.e30.invalid")
  assert.equal((await f.call("", "invalid-token")).status, 401)
  assert.equal((await f.call("/directory", "invalid-token")).status, 401)
  for (const actor of [f.client, f.admin, f.superadmin]) {
    assert.equal((await f.call("", actor.id)).status, 403)
  }
  assert.equal((await directory(f, "", f.superadmin.id)).status, 200)
  assert.equal((await directory(f, "", f.admin.id)).status, 403)
  assert.equal((await directory(f, "", f.client.id)).status, 403)
  assert.equal((await directory(f, "", f.staffA.id)).status, 403)
  assert.equal((await directory(f)).status, 200)
  assert.equal((await f.call("", f.staffA.id)).status, 200)
  assert.deepEqual(await mutationSnapshot(f), initial)
  await f.prisma.user.update({
    where: { id: f.staffA.id },
    data: { isActive: false },
  })
  assert.equal((await f.call("", f.staffA.id)).status, 401)
  assert.equal((await directory(f, "", f.staffA.id)).status, 401)
  await f.prisma.user.update({
    where: { id: f.staffA.id },
    data: {
      isActive: true,
      accountDeletedAt: new Date("2025-01-01T00:00:00Z"),
    },
  })
  assert.equal((await f.call("", f.staffA.id)).status, 401)
  assert.equal((await directory(f, "", f.staffA.id)).status, 401)
  await f.prisma.user.update({
    where: { id: f.staffA.id },
    data: { accountDeletedAt: null },
  })
  await f.prisma.session.updateMany({
    where: { userId: f.staffA.id },
    data: { expiresAt: new Date("2025-01-01T00:00:00Z") },
  })
  assert.equal((await f.call("", f.staffA.id)).status, 401)
  assert.equal((await directory(f, "", f.staffA.id)).status, 401)
  assert.deepEqual(
    await f.prisma.project.findUnique({ where: { id: f.assignedA.id } }),
    f.assignedA,
  )

  const knownActivity = new Date("2025-01-01T00:00:00Z")
  await f.prisma.session.updateMany({
    where: { userId: f.headA.id },
    data: { lastActiveAt: knownActivity },
  })
  const protectedBefore = await mutationSnapshot(f)
  const sessionsBefore = await f.prisma.session.findMany({
    orderBy: { id: "asc" },
  })
  assert.equal((await directory(f)).status, 200)
  const sessionsAfter = await f.prisma.session.findMany({
    orderBy: { id: "asc" },
  })
  const headSession = sessionsAfter.find(
    (session) => session.userId === f.headA.id,
  )
  assert.ok(
    headSession?.lastActiveAt && headSession.lastActiveAt > knownActivity,
  )
  assert.deepEqual(
    sessionsAfter,
    sessionsBefore.map((session) =>
      session.id === headSession.id
        ? { ...session, lastActiveAt: headSession.lastActiveAt }
        : session,
    ),
  )
  assert.deepEqual(await mutationSnapshot(f), protectedBefore)
})

test("PG-053-T005 assignment scope and removal", async (t) => {
  const f = await fixture(t)
  const ids = async () =>
    (
      (await (await f.call("", f.staffA.id)).json()) as {
        workspaces: { id: string }[]
      }
    ).workspaces.map(({ id }) => id)
  assert.deepEqual(await ids(), [f.assignedA.id])
  const assignment = await f.prisma.projectStaff.findFirstOrThrow({
    where: { projectId: f.assignedA.id },
  })
  await f.prisma.projectStaff.create({
    data: {
      projectId: f.assignedB.id,
      employeeId: assignment.employeeId,
      approvedById: f.headA.id,
    },
  })
  assert.deepEqual(
    new Set(await ids()),
    new Set([f.assignedA.id, f.assignedB.id]),
  )
  await f.prisma.employee.update({
    where: { id: assignment.employeeId },
    data: { status: "INACTIVE" },
  })
  assert.deepEqual(
    new Set(await ids()),
    new Set([f.assignedA.id, f.assignedB.id]),
  )
  await f.prisma.projectStaff.deleteMany({
    where: { employeeId: assignment.employeeId },
  })
  assert.deepEqual(await ids(), [])
  const unlinked = await f.call("", f.headB.id)
  assert.equal(unlinked.status, 200)
  await f.prisma.department.update({
    where: { id: f.departmentB.id },
    data: { headId: null },
  })
  const former = await f.call("", f.headB.id)
  assert.equal(former.status, 200)
  assert.deepEqual(
    ((await former.json()) as { workspaces: unknown[] }).workspaces,
    [],
  )
})

test("PG-053-T006 head scope and independent company directory", async (t) => {
  const f = await fixture(t)
  assert.equal((await directory(f, "", f.staffA.id)).status, 403)
  const own = await directory(f, "?sort=name")
  assert.equal(own.status, 200)
  const ownPage = (await own.json()) as {
    rows: { id: string }[]
    total: number
  }
  assert.equal(ownPage.total, 2)
  assert.deepEqual(
    ownPage.rows.map((row) => row.id),
    [f.assignedA.id, "pg053-project-a-unassigned"],
  )
  await f.prisma.department.update({
    where: { id: f.departmentA.id },
    data: { headId: null },
  })
  assert.equal((await directory(f)).status, 403)
  await f.prisma.department.update({
    where: { id: f.departmentA.id },
    data: { headId: f.headA.id },
  })
  const foreign = await directory(f, "?departmentId=" + f.departmentB.id)
  assert.equal(foreign.status, 200)
  assert.deepEqual(((await foreign.json()) as { rows: unknown[] }).rows, [])
  const company = await directory(
    f,
    "?departmentId=" + f.departmentB.id,
    f.superadmin.id,
  )
  assert.equal(company.status, 200)
  assert.deepEqual(
    ((await company.json()) as { rows: { id: string }[] }).rows.map(
      ({ id }) => id,
    ),
    [f.assignedB.id],
  )
  assert.equal(
    (await directory(f, "?departmentId=missing-pg053", f.superadmin.id)).status,
    404,
  )
  await f.prisma.user.update({
    where: { id: f.headA.id },
    data: { departmentId: f.departmentB.id },
  })
  await f.prisma.employee.create({
    data: {
      employeeId: "pg053-head-a-member-b",
      userId: f.headA.id,
      fullName: "PG-053 head with different membership",
      departmentId: f.departmentB.id,
    },
  })
  const readPage = async (actor: string, query = "?sort=name") => {
    const response = await directory(f, query, actor)
    assert.equal(response.status, 200)
    const page = (await response.json()) as {
      rows: { id: string }[]
      total: number
    }
    return { ids: page.rows.map(({ id }) => id), total: page.total }
  }
  const protectedBefore = await mutationSnapshot(f)
  assert.deepEqual(await readPage(f.headA.id), {
    ids: [f.assignedA.id, "pg053-project-a-unassigned"],
    total: 2,
  })
  for (const actor of [f.superadmin.id]) {
    assert.deepEqual(await readPage(actor), {
      ids: [f.assignedA.id, "pg053-project-a-unassigned", f.assignedB.id],
      total: 3,
    })
    assert.deepEqual(
      await readPage(actor, "?departmentId=" + f.departmentB.id),
      {
        ids: [f.assignedB.id],
        total: 1,
      },
    )
  }
  assert.equal((await directory(f, "", f.admin.id)).status, 403)
  assert.deepEqual(await mutationSnapshot(f), protectedBefore)
})

test("PG-053-T009 exact server page windows", async (t) => {
  const f = await fixture(t)
  for (let index = 0; index < 10; index++) {
    await f.project(
      `pg053-page-${index}`,
      f.departmentA.id,
      f.serviceA.id,
      "PLANNED",
    )
  }
  const expected = [
    "pg053-project-a-assigned",
    "pg053-project-a-unassigned",
    ...Array.from({ length: 10 }, (_, index) => `pg053-page-${index}`),
  ].sort()
  for (const page of [1, 2, 3]) {
    const response = await directory(f, `?sort=name&page=${page}`)
    assert.equal(response.status, 200)
    const result = (await response.json()) as {
      rows: { id: string }[]
      total: number
      page: number
      totalPages: number
    }
    assert.equal(result.total, 12)
    assert.equal(result.page, page)
    assert.equal(result.totalPages, 2)
    assert.deepEqual(
      result.rows.map(({ id }) => id),
      expected.slice((page - 1) * 10, page * 10),
    )
  }
  for (const [index, literal] of ["%", "_", "\\"].entries()) {
    const id = `pg053-literal-${index}`
    const project = await f.project(
      id,
      f.departmentA.id,
      f.serviceA.id,
      "PLANNED",
    )
    await f.prisma.project.update({
      where: { id: project.id },
      data: { name: `Needle${literal}Boundary` },
    })
    const control = await f.project(
      id + "-control",
      f.departmentA.id,
      f.serviceA.id,
      "PLANNED",
    )
    await f.prisma.project.update({
      where: { id: control.id },
      data: { name: "NeedleXBoundary" },
    })
    const search = await directory(
      f,
      "?" + new URLSearchParams({ search: literal }),
    )
    assert.equal(search.status, 200)
    const dto = (await search.json()) as {
      rows: { id: string }[]
      total: number
    }
    assert.equal(dto.total, 1)
    assert.deepEqual(
      dto.rows.map((row) => row.id),
      [id],
    )
  }
  const unnamedClient = await f.prisma.user.create({
    data: {
      id: "pg053-unlabelled-client",
      email: "pg053-unlabelled-client@example.test",
      passwordHash: "test-only",
      role: "USER",
      fullName: null,
    },
  })
  const group = await f.prisma.projectWorkspaceGroup.create({
    data: {
      id: "pg053-order-group",
      name: "PG053Order Group",
      structure: "MULTI_WORKSTREAM",
      clientId: f.client.id,
      createdById: f.headA.id,
    },
  })
  for (const [suffix, status, year, clientId, workspaceGroupId] of [
    ["a", "PLANNED", 2035, f.client.id, null],
    ["b", "IN_PROGRESS", 2035, f.client.id, null],
    ["c", "COMPLETED", 2036, unnamedClient.id, null],
    ["d", "ON_HOLD", 2034, f.client.id, group.id],
    ["e", "CANCELLED", 2034, f.client.id, group.id],
  ] as const) {
    const row = await f.project(
      "pg053-order-" + suffix,
      f.departmentA.id,
      f.serviceA.id,
      "PLANNED",
    )
    await f.prisma.project.update({
      where: { id: row.id },
      data: {
        name: "PG053Order " + (suffix === "b" ? "a" : suffix),
        status,
        updatedAt: new Date(`${year}-01-01T00:00:00Z`),
        clientId,
        workspaceGroupId,
      },
    })
  }
  const [a, b, c] = ["a", "b", "c"].map(
    (suffix) => "ungrouped-project:pg053-order-" + suffix,
  )
  const grouped = "group:" + group.id
  const protectedBefore = await mutationSnapshot(f)
  for (const [view, sort, expectedRows] of [
    ["active", "recent", [a, b, grouped]],
    ["archive", "recent", [c]],
    ["all", "recent", [c, a, b, grouped]],
    ["all", "name", [a, b, c, grouped]],
    ["all", "client", [grouped, a, b, c]],
    ["all", "projects", [grouped, a, b, c]],
  ] as const) {
    const response = await directory(
      f,
      `?search=PG053Order&view=${view}&sort=${sort}`,
    )
    assert.equal(response.status, 200)
    const dto = (await response.json()) as {
      rows: { rowId: string; clientName: string | null; projectCount: number }[]
      total: number
      hasWorkspaces: boolean
    }
    assert.deepEqual(
      dto.rows.map((row) => row.rowId),
      expectedRows,
    )
    assert.equal(dto.total, expectedRows.length)
    assert.equal(dto.hasWorkspaces, true)
    if (sort === "client") assert.equal(dto.rows.at(-1)?.clientName, null)
    if (sort === "projects")
      assert.deepEqual(
        dto.rows.map((row) => row.projectCount),
        [2, 1, 1, 1],
      )
  }
  const filtered = await directory(f, "?search=pg053-exact-no-match")
  assert.equal(filtered.status, 200)
  assert.deepEqual(await filtered.json(), {
    rows: [],
    page: 1,
    pageSize: 10,
    total: 0,
    totalPages: 0,
    hasWorkspaces: true,
  })
  assert.deepEqual(await mutationSnapshot(f), protectedBefore)
})

test("PG-053-T010 directory query validation", async (t) => {
  const f = await fixture(t)
  const protectedBefore = await mutationSnapshot(f)
  const before = await f.prisma.project.findMany({ orderBy: { id: "asc" } })
  for (const query of [
    "page=0",
    "page=100001",
    "page=1.5",
    "page=1&page=2",
    "search=a&search=b",
    "search=" + "x".repeat(201),
    "sort=invalid",
    "view=invalid",
    "status=invalid",
    "departmentId=invalid.id",
  ]) {
    assert.equal((await directory(f, "?" + query)).status, 400, query)
  }
  const response = await directory(f)
  assert.equal(response.status, 200)
  assert.equal(((await response.json()) as { page: number }).page, 1)
  for (const [query, page] of [
    ["page=0002", 2],
    ["page=100000", 100000],
    ["search=" + "x".repeat(200), 1],
  ] as const) {
    const allowed = await directory(f, "?" + query)
    assert.equal(allowed.status, 200, query)
    const dto = (await allowed.json()) as { page: number; rows: unknown[] }
    assert.equal(dto.page, page)
    assert.deepEqual(dto.rows, [])
  }
  assert.deepEqual(
    await f.prisma.project.findMany({ orderBy: { id: "asc" } }),
    before,
  )
  assert.deepEqual(await mutationSnapshot(f), protectedBefore)
})

test("PG-053-T007 typed identity and scoped projection", async (t) => {
  const f = await fixture(t)
  const r = await directory(f)
  assert.equal(r.status, 200)
  const { rows } = (await r.json()) as { rows: { rowId: string; id: string }[] }
  assert.deepEqual(rows.map((row) => [row.id, row.rowId]).sort(), [
    [f.assignedA.id, "ungrouped-project:" + f.assignedA.id],
    [
      "pg053-project-a-unassigned",
      "ungrouped-project:pg053-project-a-unassigned",
    ],
  ])
  assert.equal(
    (await f.call("/ungrouped-project:" + f.assignedB.id, f.headA.id)).status,
    404,
  )
  const collision = "pg053-project-a-unassigned"
  await f.prisma.projectWorkspaceGroup.create({
    data: {
      id: collision,
      name: "Scoped mixed group",
      structure: "MULTI_WORKSTREAM",
      clientId: f.client.id,
      createdById: f.headA.id,
    },
  })
  await f.prisma.project.updateMany({
    where: { id: { in: [f.assignedA.id, f.assignedB.id] } },
    data: { workspaceGroupId: collision },
  })
  const directoryResponse = await directory(f, "?sort=name")
  assert.equal(directoryResponse.status, 200)
  const page = (await directoryResponse.json()) as {
    rows: { rowId: string; projectCount: number; canRename: boolean }[]
  }
  assert.deepEqual(
    page.rows.map((row) => row.rowId),
    ["ungrouped-project:" + collision, "group:" + collision],
  )
  const group = page.rows[1]
  assert.equal(group.projectCount, 1)
  assert.equal(group.canRename, false)
  const staffResponse = await f.call("", f.staffA.id)
  assert.equal(staffResponse.status, 200)
  const staff = (await staffResponse.json()) as {
    workspaces: { rowId: string; workstreams: { id: string }[] }[]
  }
  assert.deepEqual(
    staff.workspaces.map((row) => row.rowId),
    ["group:" + collision],
  )
  assert.deepEqual(
    staff.workspaces[0].workstreams.map((row) => row.id),
    [f.assignedA.id],
  )
  assert.doesNotMatch(JSON.stringify(staff), /pg053-project-b-assigned/)

  const denied = await f.call(
    "/ungrouped-project:" + f.assignedB.id,
    f.headA.id,
  )
  assert.equal(denied.status, 404)
  const deniedBody = await denied.text()
  assert.match(deniedBody, /Project workspace not found/)
  assert.doesNotMatch(deniedBody, new RegExp(f.assignedB.id))
  const foreignClient = await f.prisma.user.create({
    data: {
      id: "pg053-foreign-client",
      email: "pg053-foreign-client@example.test",
      fullName: "PG053 Foreign Client Sentinel",
      role: "USER",
      passwordHash: "test-only",
    },
  })
  await f.prisma.project.update({
    where: { id: f.assignedB.id },
    data: {
      clientId: foreignClient.id,
      name: "PG053 Foreign Workstream Sentinel",
    },
  })
  await f.prisma.workflowEvent.createMany({
    data: [
      {
        requestId: f.assignedA.requestId!,
        type: "PROJECT_ACTIVATED",
        summary: "Synthetic local activation",
      },
      {
        requestId: f.assignedB.requestId!,
        type: "PROJECT_ACTIVATED",
        summary: "Synthetic foreign activation",
      },
      {
        requestId: f.assignedB.requestId!,
        type: "WORKSPACE_RENAMED",
        summary: "Synthetic foreign rename",
      },
    ],
  })
  const scoped = async (actor = f.staffA.id) => {
    const response = await f.call("", actor)
    assert.equal(response.status, 200)
    return (await response.json()) as {
      workspaces: {
        rowId: string
        status: string
        activityCount: number
        client: Record<string, unknown>
        workstreams: Record<string, unknown>[]
      }[]
    }
  }
  const mixed = await scoped()
  const mixedRow = mixed.workspaces[0]
  const keys = (object: object) => Object.keys(object).sort()
  assert.deepEqual(
    keys(mixedRow),
    [
      "id",
      "rowId",
      "kind",
      "name",
      "structure",
      "status",
      "client",
      "updatedAt",
      "activityCount",
      "canCreate",
      "canManage",
      "canRename",
      "workstreams",
    ].sort(),
  )
  assert.deepEqual(keys(mixedRow.client), ["fullName", "id"])
  assert.deepEqual(
    keys(mixedRow.workstreams[0]),
    [
      "id",
      "requestId",
      "name",
      "description",
      "serviceName",
      "referenceNumber",
      "workflowState",
      "status",
      "startDate",
      "createdAt",
      "updatedAt",
      "templateKey",
      "taskCount",
      "completedTaskCount",
      "milestones",
      "isTeamLead",
      "hasTeamLead",
      "isDepartmentHead",
      "canReviewDeliverables",
      "staff",
      "canUploadDeliverables",
      "canAssign",
      "canReviewRequests",
    ].sort(),
  )
  assert.equal(mixedRow.activityCount, 1)
  assert.doesNotMatch(
    JSON.stringify(mixed),
    /PG053 Foreign (Client|Workstream) Sentinel/,
  )
  for (const [identity, expectedName] of [
    ["group:" + collision, "Scoped mixed group"],
    ["ungrouped-project:" + collision, collision + " workspace"],
  ] as const) {
    const allowed = await f.call("/" + encodeURIComponent(identity), f.headA.id)
    assert.equal(allowed.status, 200)
    const body = (await allowed.json()) as { rowId: string; name: string }
    assert.equal(body.rowId, identity)
    assert.equal(body.name, expectedName)
    const denied = await f.call("/" + encodeURIComponent(identity), f.headB.id)
    if (identity.startsWith("ungrouped-project:")) {
      assert.equal(denied.status, 404)
    } else {
      assert.equal(denied.status, 200)
      const foreignScope = (await denied.json()) as {
        workstreams: { id: string }[]
      }
      assert.deepEqual(
        foreignScope.workstreams.map((row) => row.id),
        [f.assignedB.id],
      )
    }
  }

  await f.prisma.project.update({
    where: { id: f.assignedB.id },
    data: { workspaceGroupId: null },
  })
  const second = await f.project(
    "pg053-local-terminal",
    f.departmentA.id,
    f.serviceA.id,
    "PLANNED",
  )
  await f.prisma.project.update({
    where: { id: second.id },
    data: { workspaceGroupId: collision, status: "COMPLETED" },
  })
  const localRow = async () => {
    const result = (await scoped(f.headA.id)).workspaces.find(
      (row) => row.rowId === "group:" + collision,
    )
    assert.ok(result)
    assert.deepEqual(
      result.workstreams.map((row) => String(row.id)).sort(),
      [second.id, f.assignedA.id].sort(),
    )
    return result
  }
  assert.equal((await localRow()).status, "IN_PROGRESS")
  await f.prisma.project.update({
    where: { id: f.assignedA.id },
    data: { status: "CANCELLED" },
  })
  // A cancelled service does not hide that the others were finished.
  assert.equal((await localRow()).status, "COMPLETED")
  await f.prisma.project.update({
    where: { id: second.id },
    data: { status: "CANCELLED" },
  })
  assert.equal((await localRow()).status, "CANCELLED")
  const assigned = await f.prisma.projectStaff.findFirstOrThrow({
    where: { projectId: f.assignedA.id },
  })
  const requestless = await f.prisma.project.create({
    data: {
      id: "pg053-requestless",
      name: "PG053 requestless",
      clientId: f.client.id,
      status: "PLANNED",
    },
  })
  await f.prisma.projectStaff.create({
    data: {
      projectId: requestless.id,
      employeeId: assigned.employeeId,
      approvedById: f.headA.id,
    },
  })
  const requestlessRow = (await scoped()).workspaces.find(
    (row) => row.rowId === "ungrouped-project:" + requestless.id,
  )
  assert.ok(requestlessRow)
  assert.equal(requestlessRow.workstreams[0].requestId, null)
  assert.equal(requestlessRow.workstreams[0].serviceName, "Custom project")
})

test("PG-053-T008 project totals remain separate from limited rows", async (t) => {
  const f = await fixture(t)
  const r = await f.call("?limit=1", f.headA.id)
  assert.equal(r.status, 200)
  const result = (await r.json()) as {
    workspaces: unknown[]
    projectCounts: { total: number }
    resultsTruncated: boolean
  }
  assert.equal(result.projectCounts.total, 2)
  assert.equal(result.workspaces.length, 1)
  assert.equal(result.resultsTruncated, true)
  const date = new Date("2035-01-01T00:00:00Z")
  const ids = Array.from(
    { length: 249 },
    (_, index) => `pg053-cap-${String(index).padStart(3, "0")}`,
  )
  await f.prisma.serviceRequest.createMany({
    data: ids.map((id) => ({
      id: id + "-request",
      clientId: f.client.id,
      serviceId: f.serviceA.id,
      title: id,
      acceptedDepartmentId: f.departmentA.id,
    })),
  })
  await f.prisma.project.createMany({
    data: ids.map((id) => ({
      id,
      clientId: f.client.id,
      requestId: id + "-request",
      name: id,
      status: "PLANNED",
      updatedAt: date,
    })),
  })
  await f.prisma.project.update({
    where: { id: f.assignedA.id },
    data: { updatedAt: new Date("2034-01-01") },
  })
  const expected = [...ids, f.assignedA.id]
  for (const [query, count] of [
    ["", 200],
    ["?limit=1", 1],
    ["?limit=250", 250],
    ["?limit=251", 250],
  ] as const) {
    const response = await f.call(query, f.headA.id)
    assert.equal(response.status, 200)
    const dto = (await response.json()) as {
      workspaces: { id: string }[]
      projectCounts: { total: number }
      resultsTruncated: boolean
    }
    assert.deepEqual(
      dto.workspaces.map((row) => row.id),
      expected.slice(0, count),
    )
    assert.equal(dto.projectCounts.total, 251)
    assert.equal(dto.resultsTruncated, true)
  }
  assert.ok(f.assignedA.requestId)
  const firstRequest = ids[0] + "-request"
  const secondRequest = ids[1] + "-request"
  await f.prisma.requestWorkflow.createMany({
    data: [firstRequest, secondRequest].map((requestId) => ({ requestId })),
  })
  await f.prisma.workflowEvent.createMany({
    data: [
      { requestId: firstRequest, type: "WORKSPACE_RENAMED" },
      { requestId: firstRequest, type: "SYNTHETIC_UNLISTED" },
      { requestId: secondRequest, type: "PROJECT_ACTIVATED" },
      { requestId: secondRequest, type: "WORKSPACE_CREATED" },
      ...Array.from({ length: 5 }, () => ({
        requestId: f.assignedA.requestId!,
        type: "WORKSPACE_CREATED",
      })),
    ].map((event) => ({
      ...event,
      summary: "Synthetic ranking event",
      actorId: f.headA.id,
    })),
  })
  const ranked = await f.call("?sort=most-active&limit=2", f.headA.id)
  assert.equal(ranked.status, 200)
  const rankedDto = (await ranked.json()) as {
    workspaces: { id: string; activityCount: number }[]
  }
  assert.deepEqual(
    rankedDto.workspaces.map((row) => [row.id, row.activityCount]),
    [
      [ids[1], 2],
      [ids[0], 1],
    ],
  )
})

test("PG-053-T011 setup catalogue and bookings enforce role boundaries", async (t) => {
  const f = await fixture(t)
  assert.equal((await f.call("/templates", f.staffA.id)).status, 200)
  assert.equal((await f.call("/approved-bookings", f.staffA.id)).status, 403)
  const bookings = await f.call("/approved-bookings", f.headA.id)
  assert.equal(bookings.status, 200)
  assert.deepEqual(await bookings.json(), [])
  assert.ok(f.assignedA.requestId && f.assignedB.requestId)
  await approveBooking(f.prisma, f.headA.id, f.assignedA.requestId)
  await approveBooking(f.prisma, f.headA.id, f.assignedB.requestId)
  const eligible = await f.call("/approved-bookings", f.headA.id)
  assert.equal(eligible.status, 200)
  assert.deepEqual(
    ((await eligible.json()) as { projectId: string; requestId: string }[]).map(
      ({ projectId, requestId }) => [projectId, requestId],
    ),
    [[f.assignedA.id, f.assignedA.requestId]],
  )
  const group = await f.prisma.projectWorkspaceGroup.create({
    data: {
      id: "pg053-existing-booking-group",
      name: "Previously grouped",
      clientId: f.client.id,
      createdById: f.headA.id,
      structure: "SEPARATE",
    },
  })
  for (const variant of ["terminal", "template", "group"] as const) {
    const row = await f.project(
      "pg053-ineligible-" + variant,
      f.departmentA.id,
      f.serviceA.id,
      "PLANNED",
    )
    await approveBooking(f.prisma, f.headA.id, row.requestId!)
    await f.prisma.project.update({
      where: { id: row.id },
      data:
        variant === "terminal"
          ? { status: "COMPLETED" }
          : variant === "template"
            ? { templateKey: "blank-custom" }
            : { workspaceGroupId: group.id },
    })
  }
  const request = await f.prisma.serviceRequest.findUniqueOrThrow({
    where: { id: f.assignedA.requestId },
    include: { workflow: true },
  })
  const protectedBefore = await mutationSnapshot(f)
  for (const [actor, templates, approved] of [
    [undefined, 401, 401],
    [f.client.id, 403, 403],
    [f.admin.id, 403, 403],
    [f.superadmin.id, 403, 403],
    [f.staffA.id, 200, 403],
    [f.headA.id, 200, 200],
  ] as const) {
    assert.equal((await f.call("/templates", actor)).status, templates)
    const result = await f.call("/approved-bookings", actor)
    assert.equal(result.status, approved)
    if (approved === 200) {
      assert.deepEqual(await result.json(), [
        {
          projectId: f.assignedA.id,
          requestId: request.id,
          name: request.title,
          serviceName: f.serviceA.name,
          referenceNumber: request.referenceNumber,
          workflowState: request.workflow!.state,
          conversationId: request.conversationId,
          client: { id: f.client.id, fullName: f.client.fullName },
        },
      ])
    }
  }
  assert.deepEqual(await mutationSnapshot(f), protectedBefore)
})

test("PG-053-T012 setup rejection preserves groups and projects", async (t) => {
  const connect = PrismaPg.prototype.connect
  let armed = false
  let observedAudits = 0
  t.after(() => {
    PrismaPg.prototype.connect = connect
  })
  PrismaPg.prototype.connect = async function () {
    const adapter = await connect.call(this)
    const start = adapter.startTransaction.bind(adapter)
    adapter.startTransaction = async (...args) => {
      const tx = await start(...args)
      const raw = tx.queryRaw.bind(tx)
      tx.queryRaw = async (query) => {
        const result = await raw(query)
        if (
          armed &&
          /INSERT INTO .*"ProjectManagementLog"/i.test(query.sql) &&
          ++observedAudits === 2
        ) {
          armed = false
          throw new Error("PG-053 injected after the second setup audit insert")
        }
        return result
      }
      return tx
    }
    return adapter
  }
  const f = await fixture(t)
  const before = await f.prisma.projectWorkspaceGroup.findMany()
  const command = {
    requestIds: [f.assignedA.requestId, f.assignedA.requestId],
    structure: "SEPARATE",
    templateKeys: {},
  }
  assert.equal((await f.call("", f.headA.id, "POST", command)).status, 400)
  assert.deepEqual(await f.prisma.projectWorkspaceGroup.findMany(), before)
  assert.deepEqual(
    await f.prisma.project.findUnique({ where: { id: f.assignedA.id } }),
    f.assignedA,
  )
  const requestId = f.assignedA.requestId
  assert.ok(requestId)
  await approveBooking(f.prisma, f.headA.id, requestId)
  const setup = {
    requestIds: [requestId],
    structure: "SEPARATE",
    templateKeys: { [requestId]: "blank-custom" },
    customPlans: {
      [requestId]: {
        phases: [{ id: "pg053-plan", title: "Synthetic plan", tasks: [] }],
      },
    },
  }
  const response = await f.call("", f.headA.id, "POST", setup)
  assert.equal(response.status, 201, await response.clone().text())
  const created = (await response.json()) as { workspaces: { id: string }[] }
  assert.equal(created.workspaces.length, 1)
  const group = await f.prisma.projectWorkspaceGroup.findUniqueOrThrow({
    where: { id: created.workspaces[0].id },
    include: {
      projects: { select: { id: true, workPlan: true, templateKey: true } },
    },
  })
  assert.equal(group.createdById, f.headA.id)
  assert.equal(group.clientId, f.client.id)
  assert.deepEqual(
    group.projects.map((project) => project.id),
    [f.assignedA.id],
  )
  assert.equal(group.projects[0].templateKey, "blank-custom")
  assert.deepEqual(group.projects[0].workPlan, setup.customPlans[requestId])
  const events = await f.prisma.workflowEvent.findMany({
    where: { requestId, type: "WORKSPACE_CREATED" },
  })
  assert.deepEqual(
    events.map((event) => [event.entityId, event.actorId]),
    [[f.assignedA.id, f.headA.id]],
  )
  const audits = await f.prisma.projectManagementLog.findMany({
    where: { projectId: f.assignedA.id, event: "WORKSPACE_CREATED" },
  })
  assert.deepEqual(
    audits.map((audit) => audit.actorId),
    [f.headA.id],
  )
  assert.equal((await f.call("", f.headA.id, "POST", setup)).status, 409)
  assert.equal(await f.prisma.projectWorkspaceGroup.count(), 1)
  const first = await f.project(
    "pg053-rollback-first",
    f.departmentA.id,
    f.serviceA.id,
    "PLANNED",
  )
  const second = await f.project(
    "pg053-rollback-second",
    f.departmentA.id,
    f.serviceA.id,
    "PLANNED",
  )
  assert.ok(first.requestId && second.requestId)
  const requests = [first.requestId, second.requestId]
  for (const id of requests) await approveBooking(f.prisma, f.headA.id, id)
  const beforeRollback = await f.prisma.projectWorkspaceGroup.findMany()
  armed = true
  const rollback = await f.call("", f.headA.id, "POST", {
    requestIds: requests,
    structure: "SEPARATE",
    templateKeys: Object.fromEntries(
      requests.map((id) => [id, "blank-custom"]),
    ),
    customPlans: Object.fromEntries(
      requests.map((id) => [id, setup.customPlans[requestId]]),
    ),
  })
  assert.equal(rollback.status, 500)
  assert.equal(observedAudits, 2)
  assert.deepEqual(
    await f.prisma.projectWorkspaceGroup.findMany(),
    beforeRollback,
  )
  for (const row of [first, second]) {
    assert.deepEqual(
      await f.prisma.project.findUnique({ where: { id: row.id } }),
      row,
    )
    assert.equal(
      await f.prisma.projectManagementLog.count({
        where: { projectId: row.id, event: "WORKSPACE_CREATED" },
      }),
      0,
    )
    assert.equal(
      await f.prisma.workflowEvent.count({
        where: { requestId: row.requestId!, type: "WORKSPACE_CREATED" },
      }),
      0,
    )
  }
  const eight = []
  for (let index = 0; index < 8; index++) {
    const row = await f.project(
      `pg053-eight-${index}`,
      f.departmentA.id,
      f.serviceA.id,
      "PLANNED",
    )
    await approveBooking(f.prisma, f.headA.id, row.requestId!)
    eight.push(row)
  }
  await approveBooking(f.prisma, f.headA.id, f.assignedB.requestId!)
  const otherClient = await f.prisma.user.create({
    data: {
      id: "pg053-second-setup-client",
      email: "pg053-second-setup-client@example.test",
      passwordHash: "test-only",
      role: "USER",
      fullName: "Synthetic second setup client",
    },
  })
  await f.prisma.project.update({
    where: { id: second.id },
    data: { clientId: otherClient.id },
  })
  await f.prisma.serviceRequest.update({
    where: { id: second.requestId! },
    data: { clientId: otherClient.id },
  })
  const multi = (requestIds: string[]) => ({
    requestIds,
    structure: "MULTI_WORKSTREAM",
    name: "  PG-053 joined deliveries  ",
    templateKeys: Object.fromEntries(
      requestIds.map((id) => [id, "blank-custom"]),
    ),
    customPlans: Object.fromEntries(
      requestIds.map((id) => [id, setup.customPlans[requestId]]),
    ),
  })
  const eightIds = eight.map((row) => row.requestId!)
  for (const [payload, status, message] of [
    [
      multi([...eightIds, first.requestId!]),
      400,
      "Choose one to eight approved bookings",
    ],
    [
      multi([first.requestId!, second.requestId!]),
      400,
      "Combine bookings for the same client",
    ],
    [
      multi([f.assignedB.requestId!]),
      409,
      "One or more bookings are no longer available",
    ],
    [
      {
        ...multi([first.requestId!]),
        customPlans: { [first.requestId!]: { phases: [] } },
      },
      400,
      "Add 1",
    ],
  ] as const) {
    const protectedBefore = await mutationSnapshot(f)
    const rejection = await f.call("", f.headA.id, "POST", payload)
    assert.equal(rejection.status, status)
    const body = await rejection.text()
    assert.ok(body.includes(message), body)
    assert.deepEqual(await mutationSnapshot(f), protectedBefore)
  }
  const beforeMulti = await mutationSnapshot(f)
  const joined = await f.call("", f.headA.id, "POST", multi(eightIds))
  assert.equal(joined.status, 201, await joined.clone().text())
  const result = (await joined.json()) as {
    workspaces: { id: string; name: string }[]
  }
  assert.equal(result.workspaces.length, 1)
  const joinedGroup = await f.prisma.projectWorkspaceGroup.findUniqueOrThrow({
    where: { id: result.workspaces[0].id },
  })
  assert.equal(joinedGroup.name, "PG-053 joined deliveries")
  assert.equal(joinedGroup.structure, "MULTI_WORKSTREAM")
  assert.equal(joinedGroup.clientId, f.client.id)
  assert.equal(joinedGroup.createdById, f.headA.id)
  const afterMulti = await mutationSnapshot(f)
  assert.deepEqual(
    afterMulti.groups.filter((row) => row.id !== joinedGroup.id),
    beforeMulti.groups,
  )
  const intended = new Set(eight.map((row) => row.id))
  assert.deepEqual(
    afterMulti.projects.filter((row) => !intended.has(row.id)),
    beforeMulti.projects.filter((row) => !intended.has(row.id)),
  )
  assert.deepEqual(
    afterMulti.projects
      .filter((row) => row.workspaceGroupId === joinedGroup.id)
      .map((row) => [row.id, row.templateKey, row.workPlan]),
    eight.map((row) => [row.id, "blank-custom", setup.customPlans[requestId]]),
  )
  const auditKeys = new Set(beforeMulti.projectAudits.map((row) => row.id))
  const eventKeys = new Set(beforeMulti.events.map((row) => row.id))
  assert.deepEqual(
    afterMulti.projectAudits.filter((row) => auditKeys.has(row.id)),
    beforeMulti.projectAudits,
  )
  assert.deepEqual(
    afterMulti.events.filter((row) => eventKeys.has(row.id)),
    beforeMulti.events,
  )
  assert.deepEqual(
    afterMulti.projectAudits
      .filter((row) => !auditKeys.has(row.id))
      .map((row) =>
        [row.projectId, row.actorId, row.event, row.outcome].join("|"),
      )
      .sort(),
    eight
      .map((row) =>
        [row.id, f.headA.id, "WORKSPACE_CREATED", "SUCCESS"].join("|"),
      )
      .sort(),
  )
  assert.deepEqual(
    afterMulti.events
      .filter((row) => !eventKeys.has(row.id))
      .map((row) =>
        [row.entityId, row.requestId, row.actorId, row.type].join("|"),
      )
      .sort(),
    eight
      .map((row) =>
        [row.id, row.requestId, f.headA.id, "WORKSPACE_CREATED"].join("|"),
      )
      .sort(),
  )
  for (const key of [
    "assignments",
    "requests",
    "workflows",
    "serviceAudits",
    "milestones",
    "approvals",
    "payments",
    "invoices",
    "invoicePayments",
    "departments",
    "employees",
    "accounts",
    "sessions",
  ] as const) {
    assert.deepEqual(afterMulti[key], beforeMulti[key], key)
  }
})

test("PG-053-T013 rename rejects invalid name and foreign target", async (t) => {
  const f = await fixture(t)
  const beforeDenial = await mutationSnapshot(f)
  assert.equal(
    (
      await f.call("/group:" + f.assignedA.id, f.headA.id, "PATCH", {
        name: "A",
      })
    ).status,
    400,
  )
  assert.equal(
    (
      await f.call("/group:" + f.assignedB.id, f.headA.id, "PATCH", {
        name: "PG-053 renamed",
      })
    ).status,
    404,
  )
  assert.deepEqual(
    await f.prisma.project.findUnique({ where: { id: f.assignedB.id } }),
    f.assignedB,
  )
  assert.deepEqual(await mutationSnapshot(f), beforeDenial)
  const group = await f.prisma.projectWorkspaceGroup.create({
    data: {
      id: f.assignedB.id,
      name: "Before rename",
      structure: "SEPARATE",
      clientId: f.client.id,
      createdById: f.headA.id,
    },
  })
  await f.prisma.project.update({
    where: { id: f.assignedA.id },
    data: { workspaceGroupId: group.id },
  })
  const protectedProject = await f.prisma.project.findUnique({
    where: { id: f.assignedB.id },
  })
  const beforeRename = await mutationSnapshot(f)
  assert.deepEqual(
    {
      ...beforeRename,
      groups: beforeDenial.groups,
      projects: beforeDenial.projects,
    },
    beforeDenial,
  )
  assert.equal(
    (
      await f.call("/group:" + group.id, f.headA.id, "PATCH", {
        name: "  PG-053 persisted rename  ",
      })
    ).status,
    200,
  )
  const persisted = await f.prisma.projectWorkspaceGroup.findUniqueOrThrow({
    where: { id: group.id },
  })
  assert.equal(persisted.name, "PG-053 persisted rename")
  assert.deepEqual(
    await f.prisma.project.findUnique({ where: { id: f.assignedB.id } }),
    protectedProject,
  )
  const audit = await f.prisma.projectManagementLog.findFirstOrThrow({
    where: { projectId: f.assignedA.id, event: "WORKSPACE_RENAMED" },
  })
  assert.equal(audit.actorId, f.headA.id)
  const afterRename = await mutationSnapshot(f)
  const { groups, events, projectAudits, ...unchanged } = afterRename
  const {
    groups: oldGroups,
    events: oldEvents,
    projectAudits: oldAudits,
    ...oldUnchanged
  } = beforeRename
  assert.deepEqual(unchanged, oldUnchanged)
  assert.deepEqual(
    groups,
    oldGroups.map((row) =>
      row.id === group.id
        ? { ...row, name: persisted.name, updatedAt: persisted.updatedAt }
        : row,
    ),
  )
  assert.deepEqual(
    projectAudits.filter((row) => row.id !== audit.id),
    oldAudits,
  )
  assert.equal(events.length, oldEvents.length + 1)
  const event = events.find((row) => row.type === "WORKSPACE_RENAMED")
  assert.ok(event)
  assert.equal(event.actorId, f.headA.id)
  assert.equal(event.entityId, f.assignedA.id)
  assert.equal(event.requestId, f.assignedA.requestId)
  assert.equal(
    event.summary,
    "Renamed the project workspace to “PG-053 persisted rename”.",
  )
  assert.deepEqual(
    events.filter((row) => row.id !== event.id),
    oldEvents,
  )

  const rename = (identity: string, name: string) =>
    f.call("/" + encodeURIComponent(identity), f.headA.id, "PATCH", { name })
  const standalone = afterRename.projects.find(
    (row) => row.id !== f.assignedB.id && row.workspaceGroupId === null,
  )
  assert.ok(standalone)
  for (const [identity, name, status] of [
    ["group:" + group.id, "X".repeat(121), 400],
    ["unknown:" + group.id, "Valid rename", 400],
    ["ungrouped-project:" + standalone.id, "Valid rename", 403],
    ["ungrouped-project:" + f.assignedB.id, "Valid rename", 403],
  ] as const) {
    const before = await mutationSnapshot(f)
    assert.equal((await rename(identity, name)).status, status)
    assert.deepEqual(await mutationSnapshot(f), before)
  }

  await f.prisma.project.update({
    where: { id: f.assignedB.id },
    data: { workspaceGroupId: group.id },
  })
  const mixed = await mutationSnapshot(f)
  assert.equal((await rename("group:" + group.id, "Mixed rename")).status, 403)
  assert.deepEqual(await mutationSnapshot(f), mixed)

  await f.prisma.project.update({
    where: { id: f.assignedB.id },
    data: { workspaceGroupId: null },
  })
  await f.prisma.project.update({
    where: { id: f.assignedA.id },
    data: { status: "COMPLETED" },
  })
  const terminal = await mutationSnapshot(f)
  assert.equal(
    (await rename("group:" + group.id, "Terminal rename")).status,
    409,
  )
  assert.deepEqual(await mutationSnapshot(f), terminal)
})

test("PG-053-T014 cancellation excludes foreign projects", async (t) => {
  const f = await fixture(t)
  const before = await mutationSnapshot(f)
  assert.equal(
    (
      await f.call(
        "/ungrouped-project:" + f.assignedB.id + "/cancel",
        f.headA.id,
        "POST",
      )
    ).status,
    404,
  )
  assert.deepEqual(
    await f.prisma.project.findUnique({ where: { id: f.assignedB.id } }),
    f.assignedB,
  )
  assert.deepEqual(await mutationSnapshot(f), before)
  const path = "/ungrouped-project:" + f.assignedA.id + "/cancel"
  assert.equal((await f.call(path, f.headA.id, "POST")).status, 200)
  const cancelled = await f.prisma.project.findUniqueOrThrow({
    where: { id: f.assignedA.id },
  })
  assert.equal(cancelled.status, "CANCELLED")
  const after = await mutationSnapshot(f)
  assert.equal((await f.call(path, f.headA.id, "POST")).status, 409)
  assert.deepEqual(await mutationSnapshot(f), after)
  assert.deepEqual(
    after.projects,
    before.projects.map((row) =>
      row.id === cancelled.id
        ? { ...row, status: "CANCELLED", updatedAt: cancelled.updatedAt }
        : row,
    ),
  )
  assert.deepEqual(after.assignments, before.assignments)
  assert.deepEqual(after.groups, before.groups)
  assert.deepEqual(after.milestones, before.milestones)
  assert.deepEqual(after.approvals, before.approvals)
  assert.deepEqual(after.payments, before.payments)
  assert.deepEqual(after.sessions, before.sessions)
  assert.deepEqual(
    after.workflows,
    before.workflows.map((row) =>
      row.requestId === cancelled.requestId
        ? {
            ...row,
            state: "CANCELLED",
            updatedAt: after.workflows.find(
              (next) => next.requestId === row.requestId,
            )!.updatedAt,
          }
        : row,
    ),
  )
  assert.deepEqual(
    after.requests,
    before.requests.map((row) =>
      row.id === cancelled.requestId
        ? {
            ...row,
            status: "CANCELLED",
            updatedAt: after.requests.find((next) => next.id === row.id)!
              .updatedAt,
          }
        : row,
    ),
  )
  assert.deepEqual(
    after.events.map((row) => [
      row.requestId,
      row.entityId,
      row.actorId,
      row.type,
    ]),
    [[cancelled.requestId, cancelled.id, f.headA.id, "WORKSPACE_CANCELLED"]],
  )
  const audits = await f.prisma.projectManagementLog.findMany({
    where: {
      projectId: f.assignedA.id,
      event: "WORKSPACE_CANCELLED",
      outcome: "SUCCESS",
    },
  })
  assert.deepEqual(
    audits.map((audit) => audit.actorId),
    [f.headA.id],
  )
  assert.deepEqual(
    await f.prisma.project.findUnique({ where: { id: f.assignedB.id } }),
    f.assignedB,
  )

  const group = await f.prisma.projectWorkspaceGroup.create({
    data: {
      id: f.assignedA.id,
      name: "PG-053 cancellation scope",
      structure: "SEPARATE",
      clientId: f.client.id,
      createdById: f.headA.id,
    },
  })
  const reference = before.requests.find(
    (row) => row.id === f.assignedA.requestId,
  )
  assert.ok(reference)
  const projects = await Promise.all(
    (["PLANNED", "IN_PROGRESS", "ON_HOLD", "COMPLETED"] as const).map(
      async (status) => {
        const id = "pg053-cancel-" + status.toLowerCase()
        const request = await f.prisma.serviceRequest.create({
          data: {
            id: id + "-request",
            clientId: f.client.id,
            serviceId: reference.serviceId,
            referenceNumber: id,
            title: id,
            acceptedDepartmentId: f.departmentA.id,
            workflow: { create: {} },
          },
        })
        return f.prisma.project.create({
          data: {
            id,
            name: id,
            status,
            clientId: f.client.id,
            requestId: request.id,
            workspaceGroupId: group.id,
          },
        })
      },
    ),
  )
  await f.prisma.project.update({
    where: { id: f.assignedB.id },
    data: { workspaceGroupId: group.id },
  })
  const planned = projects[0]
  const settled = await f.prisma.workflowPayment.create({
    data: {
      requestId: planned.requestId!,
      amount: 50,
      currency: "PHP",
      status: "VERIFIED",
      reference: "pg053-synthetic-settled",
      isTest: true,
    },
  })
  const groupedPath = "/group:" + group.id + "/cancel"
  const paid = await mutationSnapshot(f)
  assert.equal((await f.call(groupedPath, f.headA.id, "POST")).status, 409)
  assert.deepEqual(await mutationSnapshot(f), paid)
  await f.prisma.workflowPayment.delete({ where: { id: settled.id } })
  const groupedBefore = await mutationSnapshot(f)
  assert.equal((await f.call(groupedPath, f.headA.id, "POST")).status, 200)
  const groupedAfter = await mutationSnapshot(f)
  const affected = projects.slice(0, 3)
  const requestIds = new Set(affected.map((project) => project.requestId))
  const projectIds = new Set(affected.map((project) => project.id))
  const {
    projects: afterProjects,
    requests: afterRequests,
    workflows: afterWorkflows,
    events: afterEvents,
    projectAudits: afterAudits,
    serviceAudits: afterServiceAudits,
    ...afterProtected
  } = groupedAfter
  const {
    projects: beforeProjects,
    requests: beforeRequests,
    workflows: beforeWorkflows,
    events: beforeEvents,
    projectAudits: beforeAudits,
    serviceAudits: beforeServiceAudits,
    ...beforeProtected
  } = groupedBefore
  assert.deepEqual(afterProtected, beforeProtected)
  assert.deepEqual(
    afterProjects,
    beforeProjects.map((row) =>
      projectIds.has(row.id)
        ? {
            ...row,
            status: "CANCELLED",
            updatedAt: afterProjects.find((next) => next.id === row.id)!
              .updatedAt,
          }
        : row,
    ),
  )
  assert.deepEqual(
    afterRequests,
    beforeRequests.map((row) =>
      requestIds.has(row.id)
        ? {
            ...row,
            status: "CANCELLED",
            updatedAt: afterRequests.find((next) => next.id === row.id)!
              .updatedAt,
          }
        : row,
    ),
  )
  assert.deepEqual(
    afterWorkflows,
    beforeWorkflows.map((row) =>
      requestIds.has(row.requestId)
        ? {
            ...row,
            state: "CANCELLED",
            updatedAt: afterWorkflows.find(
              (next) => next.requestId === row.requestId,
            )!.updatedAt,
          }
        : row,
    ),
  )
  const oldEvents = new Set(beforeEvents.map((row) => row.id))
  assert.deepEqual(
    afterEvents.filter((row) => oldEvents.has(row.id)),
    beforeEvents,
  )
  assert.deepEqual(
    afterEvents
      .filter((row) => !oldEvents.has(row.id))
      .map((row) =>
        [row.requestId, row.entityId, row.actorId, row.type].join("|"),
      )
      .sort(),
    affected
      .map((row) =>
        [row.requestId, row.id, f.headA.id, "WORKSPACE_CANCELLED"].join("|"),
      )
      .sort(),
  )
  const oldAudits = new Set(beforeAudits.map((row) => row.id))
  assert.deepEqual(
    afterAudits.filter((row) => oldAudits.has(row.id)),
    beforeAudits,
  )
  assert.deepEqual(
    afterAudits
      .filter((row) => !oldAudits.has(row.id))
      .map((row) =>
        [row.projectId, row.actorId, row.event, row.outcome].join("|"),
      )
      .sort(),
    affected
      .map((row) =>
        [row.id, f.headA.id, "WORKSPACE_CANCELLED", "SUCCESS"].join("|"),
      )
      .sort(),
  )
  const oldServiceAudits = new Set(beforeServiceAudits.map((row) => row.id))
  assert.deepEqual(
    afterServiceAudits.filter((row) => oldServiceAudits.has(row.id)),
    beforeServiceAudits,
  )
  assert.deepEqual(
    afterServiceAudits
      .filter((row) => !oldServiceAudits.has(row.id))
      .map((row) =>
        [
          row.subjectId,
          row.requestId,
          row.actorId,
          row.event,
          row.outcome,
        ].join("|"),
      )
      .sort(),
    affected
      .map((row) =>
        [
          row.requestId,
          row.requestId,
          f.headA.id,
          "REQUEST_CANCELLED",
          "SUCCESS",
        ].join("|"),
      )
      .sort(),
  )
  assert.equal((await f.call(groupedPath, f.headA.id, "POST")).status, 409)
  assert.deepEqual(await mutationSnapshot(f), groupedAfter)
})
