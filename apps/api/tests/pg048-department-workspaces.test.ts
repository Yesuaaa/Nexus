import assert from "node:assert/strict"
import { test, type TestContext } from "node:test"
import { randomUUID } from "node:crypto"
import { SignJWT } from "jose"
import { jwtKey } from "../src/features/auth/auth.jwt.js"
import { pg036App } from "./support/pg036-payroll-documents.js"
import {
  account,
  aRows,
  baseTime,
  dept,
  detail,
  directory,
  directoryUrl,
  fixture,
  json,
  metadata,
  protectedState,
  type DetailResponse,
  type DirectoryResponse,
} from "./support/pg048-department-workspaces.js"

async function setup(t: TestContext) {
  const { prisma, origin } = await pg036App(t)
  const actors = await fixture(prisma)
  const get = (path: string, token: string | null = actors.root.token) =>
    fetch(origin + path, {
      headers: token === null ? {} : { Authorization: "Bearer " + token },
    })
  const list = async (
    department = dept.a,
    query = "view=all&sort=name",
    token?: string,
  ) =>
    json<DirectoryResponse>(await get(directoryUrl(department, query), token))
  const drawer = async (id = "group:shared") =>
    json<DetailResponse>(await get(detail(dept.a, id)))
  return { prisma, ...actors, get, list, drawer }
}
const ids = (response: DirectoryResponse) =>
  response.rows.map((row) => row.rowId)

test("PG-048-T003 company roles and current sessions", async (t) => {
  const s = await setup(t)
  for (const department of [dept.a, dept.b]) {
    assert.equal(
      (await s.get(directoryUrl(department))).status,
      200,
      "A003a-01",
    )
    for (const actor of [s.admin, s.staff, s.client]) {
      const response = await s.get(directoryUrl(department), actor.token)
      assert.equal(response.status, 403, "A003a-02")
      assert.match(
        JSON.stringify(await response.json()),
        /^\{"error":"[^"]+"\}$/,
        "A003b-05",
      )
    }
  }
  const revoked = await account(s.prisma, "pg048-revoked", "SUPERADMIN")
  const expired = await account(s.prisma, "pg048-expired", "SUPERADMIN")
  const mismatch = await account(s.prisma, "pg048-mismatch", "SUPERADMIN")
  const inactive = await account(s.prisma, "pg048-inactive", "SUPERADMIN", {
    isActive: false,
  })
  const deleted = await account(s.prisma, "pg048-deleted", "SUPERADMIN", {
    accountDeletedAt: new Date(),
  })
  await s.prisma.session.deleteMany({ where: { userId: revoked.user.id } })
  await s.prisma.session.updateMany({
    where: { userId: expired.user.id },
    data: { expiresAt: new Date(0) },
  })
  await s.prisma.session.updateMany({
    where: { userId: mismatch.user.id },
    data: { userId: s.root.user.id },
  })
  const session = await s.prisma.session.findFirstOrThrow({
    where: { userId: s.root.user.id },
  })
  const now = Math.floor(Date.now() / 1000)
  const expiredToken = await new SignJWT({ sid: session.id })
    .setProtectedHeader({ alg: "HS256", typ: "at+jwt" })
    .setSubject(s.root.user.id)
    .setIssuer("nexus-api")
    .setAudience("nexus-web")
    .setIssuedAt(now - 60)
    .setExpirationTime(now - 30)
    .setJti(randomUUID())
    .sign(jwtKey())
  for (const path of [
    directoryUrl(dept.a),
    metadata,
    detail(dept.a, "group:shared"),
  ]) {
    for (const token of [null, "invalid"]) {
      const res = await s.get(path, token)
      assert.equal(res.status, 401, "A003b-01")
      assert.deepEqual(
        await res.json(),
        { error: "Authentication required" },
        "A003b-05",
      )
    }
    for (const actor of [revoked, expired, mismatch, inactive, deleted]) {
      const res = await s.get(path, actor.token)
      assert.equal(res.status, 401, "A003b-02")
      assert.deepEqual(
        await res.json(),
        { error: "Invalid or expired session" },
        "A003b-03/A003b-05",
      )
    }
    for (const [token, code] of [
      ["e30.e30.invalid", "INVALID_ACCESS_TOKEN"],
      [expiredToken, "ACCESS_TOKEN_EXPIRED"],
    ]) {
      const res = await s.get(path, token)
      assert.equal(res.status, 401, "A003b-02")
      assert.deepEqual(
        await res.json(),
        { error: "Invalid or expired session", code },
        "A003b-04/A003b-05",
      )
    }
    for (const actor of [s.admin, s.staff, s.client]) {
      const res = await s.get(path, actor.token)
      assert.equal(res.status, 403, "A003a-02")
      assert.match(
        JSON.stringify(await res.json()),
        /^\{"error":"[^"]+"\}$/,
        "A003b-05",
      )
    }
  }
})

test("PG-048-T004 current Head has independent scoped directory authority", async (t) => {
  const s = await setup(t)
  const own = await s.list(dept.a, "view=all&sort=name", s.head.token)
  assert.deepEqual(ids(own), aRows, "A004a-01/A004a-02")
  const foreign = await s.list(dept.b, "view=all&sort=name", s.head.token)
  assert.deepEqual(foreign.rows, [], "A004b-01/A004b-02")
  assert.equal(
    (await s.get(directoryUrl(dept.a), s.staff.token)).status,
    403,
    "A004b-03",
  )
  assert.equal(
    (await s.get(detail(dept.a, "group:shared"), s.head.token)).status,
    403,
    "A004b-04",
  )
})

test("PG-048-T005 accepted department determines group members", async (t) => {
  const s = await setup(t)
  const baseline = await s.list()
  assert.deepEqual(ids(baseline), aRows, "A005a-01/A005a-02")
  assert.equal(baseline.rows[0].projectCount, 2, "A005a-03/A005b-02")
  assert.deepEqual(
    baseline.rows[0].progress,
    { completed: 2, total: 5 },
    "A005a-03",
  )
  await s.project({
    id: "unassigned",
    name: "Unassigned",
    department: null,
    status: "PLANNED",
    group: "shared",
  })
  assert.deepEqual(
    (await s.list()).rows,
    baseline.rows,
    "A005b-03 accepted department is null",
  )
  await s.prisma.project.create({
    data: {
      id: "requestless",
      name: "Requestless",
      clientId: s.client.user.id,
      workspaceGroupId: "shared",
    },
  })
  const a = await s.list()
  assert.ok(ids(a).includes("group:shared"), "A005a-01")
  assert.ok(ids(a).includes("ungrouped-project:shared"), "A005a-02")
  assert.equal(a.rows[0].projectCount, 2, "A005a-03/A005b-02/A005b-03")
  assert.deepEqual(a.rows, baseline.rows, "A005b-03 requestless")
  const b = await s.list(dept.b)
  assert.deepEqual(ids(b), ["group:shared"], "A005b-01")
  assert.equal(b.rows[0].projectCount, 1, "A005b-01")
  assert.deepEqual(b.rows[0].progress, { completed: 5, total: 5 }, "A005b-01")
})

test("PG-048-T006 lifecycle admission precedes row filtering", async (t) => {
  const s = await setup(t)
  const active = ids(await s.list(dept.a, "sort=name"))
  assert.ok(active.includes("group:shared"), "A006a-01")
  assert.ok(!active.includes("group:terminal"), "A006a-02")
  assert.ok(
    ids(await s.list(dept.a, "view=archive")).includes("group:terminal"),
    "A006a-03",
  )
  assert.ok(ids(await s.list()).includes("group:terminal"), "A006a-04")
  assert.ok(active.includes("ungrouped-project:shared"), "A006a-05")
  const filtered = await s.list(dept.a, "status=COMPLETED")
  assert.deepEqual(ids(filtered), ["group:shared"], "A006b-01")
  assert.equal(filtered.rows[0].projectCount, 2, "A006b-02")
  assert.deepEqual(
    filtered.rows[0].progress,
    { completed: 2, total: 5 },
    "A006b-03",
  )
})

test("PG-048-T007 safe aggregate projections and typed collision", async (t) => {
  const s = await setup(t)
  const response = await s.list()
  const row = response.rows[0]
  assert.equal(row.clientName, s.client.user.fullName, "A007a-01/A007a-02")
  assert.deepEqual(row.departmentNames, ["Design"], "A007a-03")
  assert.deepEqual(row.statuses, ["PLANNED", "COMPLETED"], "A007a-04")
  assert.deepEqual(
    Object.keys(row).sort(),
    "canManage canRename clientName departmentNames id kind name progress projectCount rowId statuses updatedAt".split(
      " ",
    ),
    "A007a-05",
  )
  assert.deepEqual(ids(response), aRows, "A007b-01")
  assert.equal(row.projectCount, 2, "A007b-02")
  const changed = await s.prisma.projectStaff.deleteMany({
    where: { projectId: "b1", employeeId: "local-employee" },
  })
  assert.equal(changed.count, 1, "A007b-02 fixture")
  assert.deepEqual((await s.list()).rows, response.rows, "A007b-02")
  assert.deepEqual(ids(await s.list(dept.b)), ["group:shared"], "A007b-02")
})

test("PG-048-T008 scoped case-insensitive and literal search", async (t) => {
  const s = await setup(t)
  for (const [query, expected, id] of [
    ["aLPHa", ["group:shared"], "A008a-01"],
    ["SYNTHETIC PG048-CLIENT", aRows, "A008a-02"],
    ["pRIMARY dESIGN", ["group:shared"], "A008a-03"],
    ["B-only project", [], "A008a-04"],
  ] as const) {
    assert.deepEqual(
      ids(
        await s.list(
          dept.a,
          "view=all&sort=name&search=" + encodeURIComponent(query),
        ),
      ),
      expected,
      id,
    )
  }
  for (const [index, literal] of ["%", "_", "\\"].entries()) {
    await s.project({
      id: "literal-" + index,
      name: "Literal " + literal,
      department: dept.a,
      status: "PLANNED",
    })
    await s.project({
      id: "control-" + index,
      name: "Literal X",
      department: dept.a,
      status: "PLANNED",
    })
    const result = ids(
      await s.list(dept.a, "search=" + encodeURIComponent(literal)),
    )
    assert.deepEqual(
      result,
      ["ungrouped-project:literal-" + index],
      "A008b-01/A008b-02",
    )
  }
})

test("PG-048-T009 ordered rows and bounded page metadata", async (t) => {
  const s = await setup(t)
  for (const [sort, expected] of [
    ["name", aRows],
    ["recent", ["group:shared", "group:terminal", "ungrouped-project:shared"]],
    ["client", ["group:shared", "group:terminal", "ungrouped-project:shared"]],
    [
      "projects",
      ["group:shared", "group:terminal", "ungrouped-project:shared"],
    ],
  ] as const) {
    assert.deepEqual(
      ids(await s.list(dept.a, "view=all&sort=" + sort)),
      expected,
      "A009a-01/A009a-02 " + sort,
    )
  }
  for (let i = 1; i <= 9; i++) {
    const suffix = String(i).padStart(2, "0")
    await s.project({
      id: "page-" + suffix,
      name: "Page " + suffix,
      department: dept.a,
      status: "PLANNED",
    })
  }
  const expected = [
    aRows[0],
    aRows[1],
    ...Array.from(
      { length: 9 },
      (_, i) => "ungrouped-project:page-0" + (i + 1),
    ),
    aRows[2],
  ]
  for (const page of [1, 2, 3]) {
    const data = await s.list(dept.a, "view=all&sort=name&page=" + page)
    assert.equal(data.pageSize, 10, "A009b-01")
    assert.equal(data.total, 12, "A009b-02")
    assert.equal(data.page, page, "A009b-03")
    assert.equal(data.totalPages, 2, "A009b-04")
    assert.deepEqual(
      ids(data),
      expected.slice((page - 1) * 10, page * 10),
      "A009b-07",
    )
  }
  assert.equal((await s.list(dept.c)).totalPages, 0, "A009b-05")
  assert.equal(
    (await s.list(dept.a, "search=no-such-result")).hasWorkspaces,
    true,
    "A009b-06",
  )
  const unnamed = await account(s.prisma, "pg048-unnamed", "USER")
  await s.prisma.user.update({
    where: { id: unnamed.user.id },
    data: { fullName: "" },
  })
  await s.project({
    id: "unnamed",
    name: "Unnamed client control",
    department: dept.a,
    status: "PLANNED",
    clientId: unnamed.user.id,
  })
  const clientPage = await s.list(dept.a, "view=all&sort=client&page=2")
  assert.equal(
    clientPage.rows.at(-1)?.rowId,
    "ungrouped-project:unnamed",
    "A009a-03",
  )
  assert.equal(clientPage.rows.at(-1)?.clientName, null, "A009a-03")
  for (const id of ["tie-02", "tie-01"]) {
    await s.project({
      id,
      name: "Exact sort tie",
      department: dept.a,
      status: "PLANNED",
    })
  }
  for (const sort of ["name", "recent", "projects", "client"]) {
    const tie = await s.list(dept.a, "search=Exact+sort+tie&sort=" + sort)
    assert.deepEqual(
      ids(tie),
      ["ungrouped-project:tie-01", "ungrouped-project:tie-02"],
      "A009a-02 " + sort,
    )
  }
})

test("PG-048-T010 API input boundaries", async (t) => {
  const s = await setup(t)
  for (const [query, expected, id] of [
    ["departmentId=unknown", 404, "A010a-01"],
    ["departmentId=" + "a".repeat(80), 404, "A010a-01"],
    ["departmentId=" + "a".repeat(81), 400, "A010a-02"],
    ["departmentId=bad%21", 400, "A010a-02"],
    ["departmentId=x&departmentId=y", 400, "A010a-02"],
    ["departmentId=%20" + dept.a + "%20", 200, "A010a-02"],
    ["sort=most-active", 400, "A010a-03"],
    ["view=bad", 400, "A010a-03"],
    ["status=bad", 400, "A010a-03"],
    ["search=" + "x".repeat(200), 200, "A010b-01"],
    ["search=%20" + "x".repeat(200), 400, "A010b-02"],
    ["page=0", 400, "A010b-04"],
    ["page=1&page=2", 400, "A010b-04"],
    ["page=1.5", 400, "A010b-04"],
    ["page=100001", 400, "A010b-04"],
    ["page=100000", 200, "A010b-05"],
  ] as const)
    assert.equal((await s.get(directory + "?" + query)).status, expected, id)
  assert.equal((await s.list()).page, 1, "A010b-03")
})

test("PG-048-T011 metadata counts projects independently of rows", async (t) => {
  const s = await setup(t)
  const { departments } = await json<{
    departments: {
      id: string
      projectCount: number
      memberCount: number
      head: { fullName: string }
    }[]
  }>(await s.get(metadata))
  const a = departments.find((d) => d.id === dept.a)
  assert.equal(a?.projectCount, 4, "A011a-01")
  assert.equal((await s.list()).total, 3, "A011a-02")
  assert.equal(
    departments.find((d) => d.id === dept.b)?.projectCount,
    1,
    "A011a-03",
  )
  assert.equal(
    departments.find((d) => d.id === dept.c)?.projectCount,
    0,
    "A011a-04",
  )
  assert.equal(a?.head.fullName, s.head.user.fullName, "A011b-02")
  assert.deepEqual(
    a?.head,
    {
      id: s.head.user.id,
      fullName: s.head.user.fullName,
      email: s.head.user.email,
      role: "STAFF",
    },
    "A011b-02",
  )
  assert.equal(a?.memberCount, 2, "A011b-03")
  for (const actor of [s.admin, s.head, s.staff, s.client]) {
    assert.equal((await s.get(metadata, actor.token)).status, 403, "A011b-04")
  }
})

test("PG-048-T012 typed detail scope and negative branches", async (t) => {
  const s = await setup(t)
  await s.project({
    id: "foreign-standalone",
    name: "Foreign only",
    department: dept.b,
    status: "PLANNED",
  })
  await s.project({
    id: "foreign-grouped",
    name: "Foreign group member",
    department: dept.b,
    status: "PLANNED",
    group: "foreign-only",
  })
  const group = await s.drawer()
  assert.deepEqual(
    group.projects.map((p) => p.id),
    ["a1", "a2"],
    "A012a-01/A012a-02",
  )
  for (const [identity, status, id] of [
    ["ungrouped-project:foreign-standalone", 404, "A012a-03"],
    ["group:foreign-only", 404, "A012a-04"],
    ["shared", 400, "A012b-01"],
  ] as const)
    assert.equal((await s.get(detail(dept.a, identity))).status, status, id)
  assert.equal(group.identity, "group:shared", "A012b-02")
  const standalone = await s.drawer("ungrouped-project:shared")
  assert.deepEqual(
    standalone.projects.map((p) => p.id),
    ["shared"],
    "A012b-03",
  )
})

test("PG-048-T013 projects local team and bounded safe workflow activity", async (t) => {
  const s = await setup(t)
  await s.prisma.workflowEvent.createMany({
    data: [
      ...Array.from({ length: 101 }, (_, index) => ({
        id: "activity-" + String(index).padStart(3, "0"),
        requestId: "request-a1",
        actorId: s.head.user.id,
        type: "STAFFING_APPROVED",
        createdAt: index === 1 ? new Date(baseTime.getTime() + 1000) : baseTime,
        summary:
          "The department head approved project staffing. Employee records: Private Foreign Employee",
      })),
      {
        id: "private-event",
        requestId: "request-b1",
        actorId: s.head.user.id,
        type: "STAFFING_APPROVED",
        summary: "Foreign sentinel",
      },
      {
        id: "unlisted-event",
        requestId: "request-a1",
        actorId: s.head.user.id,
        type: "UNLISTED",
        summary: "Unlisted sentinel",
      },
    ],
  })
  const d = await s.drawer()
  assert.ok(
    d.projects[0].team.some((p) => p.id === "local-employee"),
    "A013a-01",
  )
  assert.ok(
    d.projects[0].team.every((p) => p.id !== "foreign-employee"),
    "A013a-02",
  )
  assert.equal(d.projects[0].team[0].isTeamLead, true, "A013a-03")
  assert.ok(
    d.activity.every((e) => e.id !== "private-event"),
    "A013b-01",
  )
  assert.ok(
    d.activity.every((e) => e.id !== "unlisted-event"),
    "A013b-02",
  )
  assert.deepEqual(
    d.activity.map((e) => e.id),
    [
      "activity-001",
      ...Array.from(
        { length: 99 },
        (_, i) => "activity-" + String(100 - i).padStart(3, "0"),
      ),
    ],
    "A013b-03",
  )
  assert.equal(d.activity.length, 100, "A013b-04")
  assert.ok(
    d.activity.every(
      (e) => e.summary === "The department head updated the project team.",
    ),
    "A013b-05",
  )
  assert.deepEqual(
    Object.keys(d.activity[0]).sort(),
    ["actor", "createdAt", "id", "projectId", "projectName", "summary", "type"],
    "A013b-06",
  )
  assert.equal(d.department.head.email, s.head.user.email, "A031a-01")
})

test("PG-048-T014 detail arithmetic, team and due dates", async (t) => {
  const s = await setup(t)
  const project = await s.prisma.project.findUniqueOrThrow({
    where: { id: "a2" },
  })
  const plan = project.workPlan as {
    phases: { tasks: { dueDate: string }[] }[]
  }
  plan.phases[0].tasks[2].dueDate = "invalid"
  await s.prisma.project.update({
    where: { id: "a2" },
    data: { workPlan: plan },
  })
  const d = await s.drawer()
  assert.deepEqual(
    d.projects[0].progress,
    { completed: 1, total: 2 },
    "A014a-01",
  )
  assert.deepEqual(
    d.projects[1].progress,
    { completed: 1, total: 3 },
    "A014a-02",
  )
  assert.deepEqual(d.progress, { completed: 2, total: 5 }, "A014a-03")
  assert.equal(
    d.projects.reduce((sum, p) => sum + p.tasks.incomplete, 0),
    3,
    "A014a-04",
  )
  const noPlan = await s.drawer("ungrouped-project:shared")
  assert.equal(noPlan.progress, null, "A014a-05")
  assert.equal(noPlan.unplannedProjectCount, 1, "A014a-06")
  assert.deepEqual(
    d.teamMembers.map((m) => m.id),
    ["local-employee"],
    "A014b-01",
  )
  assert.deepEqual(
    new Set(d.clients.map((c) => c.id)),
    new Set([s.client.user.id, s.twin.user.id]),
    "A014b-02",
  )
  assert.ok(!d.projects[1].taskDueDates.includes("invalid"), "A014b-03")
  const first = await s.prisma.project.findUniqueOrThrow({
    where: { id: "a1" },
  })
  const firstPlan = first.workPlan as {
    phases: { tasks: { dueDate: string }[] }[]
  }
  firstPlan.phases[0].tasks[0].dueDate = "2026-02-01"
  await s.prisma.project.update({
    where: { id: "a1" },
    data: { workPlan: firstPlan },
  })
  assert.deepEqual(
    (await s.drawer()).projects[0].taskDueDates,
    ["2026-02-01"],
    "A014b-04",
  )
  assert.deepEqual(
    d.projects[1].taskDueDates,
    ["2026-02-01", "2026-02-10"],
    "A014b-05",
  )
  assert.equal(
    d.projects[0].description,
    "Primary Design synthetic description",
    "A014b-06/A031a-02",
  )
  assert.equal(d.projects[0].client.id, s.client.user.id, "A014b-07")
  await s.project({
    id: "duplicate-client",
    name: "Duplicate Client Control",
    department: dept.a,
    status: "PLANNED",
    group: "shared",
  })
  const deduplicated = await s.drawer()
  assert.equal(deduplicated.projects.length, 3, "A014b-02")
  assert.equal(deduplicated.clients.length, 2, "A014b-02")
  assert.deepEqual(
    new Set(deduplicated.clients.map((client) => client.id)),
    new Set([s.client.user.id, s.twin.user.id]),
    "A014b-02",
  )
})

test("PG-048-T015 domain history is immutable across reads and denials", async (t) => {
  const s = await setup(t)
  const getSession = () =>
    s.prisma.session.findFirstOrThrow({ where: { userId: s.root.user.id } })
  await s.prisma.session.updateMany({
    where: { userId: s.root.user.id },
    data: { lastActiveAt: baseTime },
  })
  const initial = await getSession()
  const paths = [metadata, directoryUrl(dept.a), detail(dept.a, "group:shared")]
  const before = await protectedState(s.prisma)
  for (const path of paths) {
    for (const [token, status] of [
      [s.root.token, 200],
      [s.admin.token, 403],
    ] as const) {
      assert.equal((await s.get(path, token)).status, status)
      const after = await protectedState(s.prisma)
      assert.deepEqual(after.projects, before.projects, "A015a-01")
      assert.deepEqual(after.requests, before.requests, "A015a-02")
      assert.deepEqual(after.groups, before.groups, "A015a-03")
      assert.deepEqual(after.staff, before.staff, "A015a-04")
      assert.deepEqual(after.history, before.history, "A015a-05")
      assert.deepEqual(after.workflow, before.workflow, "A015a-05")
    }
  }
  assert.deepEqual(
    await protectedState(s.prisma),
    before,
    "A015a-01 through A015a-05",
  )
  const { lastActiveAt: touched, ...after } = await getSession()
  const { lastActiveAt: old, ...other } = initial
  assert.ok(touched && old && touched > old, "A015b-01")
  assert.deepEqual(after, other, "A015b-02")
  assert.equal((await s.get(paths[0])).status, 200)
  assert.deepEqual((await getSession()).lastActiveAt, touched, "A015b-03")
})
