import assert from "node:assert/strict"
import { test, type TestContext } from "node:test"
import { issueSession } from "../src/features/auth/auth.service.js"
import { account, pg036App } from "./support/pg036-payroll-documents.js"
import {
  dept,
  directory,
  domain,
  expected,
  fixture,
} from "./support/pg047-directory.js"

type Summary = {
  id: string
  name: string
  memberCount: number
  projectCount: number
  head: object | null
}
type Detail = Summary & {
  members: { id: string; user: object | null; position: string | null }[]
  employees: object[]
}
async function setup(t: TestContext) {
  const { origin, prisma } = await pg036App(t)
  const actors = await fixture(prisma)
  const get = (path = "", token: string | null = actors.root.token) =>
    fetch(origin + directory + path, {
      headers: token ? { Authorization: "Bearer " + token } : {},
    })
  const list = async () =>
    ((await (await get()).json()) as { departments: Summary[] }).departments
  const details = async (id: string) =>
    ((await (await get("/" + id)).json()) as { department: Detail }).department
  return { prisma, ...actors, get, list, details }
}
const keyset = (row: object, csv: string) =>
  assert.deepEqual(Object.keys(row).sort(), csv.split(","))
const population = (rows: Summary[]) =>
  rows.map(({ id, name, memberCount, projectCount }) => ({
    id,
    name,
    memberCount,
    projectCount,
  }))

test("PG-047-T007 independently gates list and detail using current sessions", async (t) => {
  const { prisma, root, admin, staff, head, client, get } = await setup(t)
  const revoked = await account(prisma, "pg047-revoked", "SUPERADMIN")
  const expired = await account(prisma, "pg047-expired", "SUPERADMIN")
  const inactive = await account(prisma, "pg047-inactive", "SUPERADMIN")
  const archived = await account(prisma, "pg047-archived", "SUPERADMIN")
  const mismatch = await account(prisma, "pg047-mismatch", "SUPERADMIN")
  await prisma.session.deleteMany({ where: { userId: revoked.user.id } })
  await prisma.session.updateMany({
    where: { userId: expired.user.id },
    data: { expiresAt: new Date(0) },
  })
  await prisma.user.update({
    where: { id: inactive.user.id },
    data: { isActive: false },
  })
  await prisma.user.update({
    where: { id: archived.user.id },
    data: { accountDeletedAt: new Date() },
  })
  await prisma.session.updateMany({
    where: { userId: mismatch.user.id },
    data: { userId: root.user.id },
  })
  const before = await domain(prisma)
  for (const path of ["", "/" + dept.a]) {
    assert.equal((await get(path)).status, 200)
    for (const actor of [admin, staff, head, client]) {
      const response = await get(path, actor.token)
      assert.equal(response.status, 403)
      assert.deepEqual(await response.json(), {
        error: "Insufficient permissions",
      })
    }
    for (const token of [
      null,
      "invalid",
      revoked.token,
      expired.token,
      inactive.token,
      archived.token,
      mismatch.token,
    ]) {
      const response = await get(path, token)
      assert.equal(response.status, 401)
      assert.deepEqual(await response.json(), {
        error:
          token === null || token === "invalid"
            ? "Authentication required"
            : "Invalid or expired session",
      })
    }
  }
  assert.deepEqual(await domain(prisma), before)
})

test("PG-047-T008 validates IDs and keeps query input out of read scope", async (t) => {
  const { get, admin, list, details } = await setup(t)
  for (const [id, status, message] of [
    ["bad%20id", 400, "Invalid department ID"],
    ["missing-department", 404, "Department not found"],
  ] as const) {
    const response = await get("/" + id)
    assert.equal(response.status, status)
    assert.deepEqual(await response.json(), { error: message })
  }
  const precedence = await get("/bad%20id", admin.token)
  assert.equal(precedence.status, 400)
  assert.equal((await get("/bad%20id", null)).status, 401)
  const before = await list()
  const queried = await get(
    "?departmentId=" + dept.b + "&search=unmatched&page=999&sort=projects",
  )
  assert.equal(queried.status, 200)
  assert.deepEqual(await queried.json(), { departments: before })
  const redirectAttempt = await get("/" + dept.a + "?departmentId=" + dept.b)
  assert.deepEqual(
    ((await redirectAttempt.json()) as { department: Detail }).department,
    await details(dept.a),
  )
})

test("PG-047-T009 preserves exact authorized projections and Head identity", async (t) => {
  const { head, list, details } = await setup(t)
  const departments = await list()
  for (const row of departments)
    keyset(
      row,
      "code,color,createdAt,description,head,headId,id,memberCount,name,projectCount,serviceCount,teamCount,updatedAt",
    )
  assert.ok(departments[0].head)
  keyset(departments[0].head, "email,fullName,id,role")
  const data = await details(dept.a)
  keyset(
    data,
    "code,color,createdAt,description,employees,head,headId,id,memberCount,members,name,projectCount,updatedAt",
  )
  assert.ok(data.head)
  keyset(data.head, "fullName,id,position,role")
  assert.equal((data.head as { id: string }).id, head.user.id)
  assert.deepEqual(data.employees, data.members)
  assert.deepEqual(
    data.members.map(({ id }) => id),
    ["pg047-head-emp", "pg047-tie-a", "pg047-tie-z"],
  )
  for (const member of data.members) {
    keyset(member, "fullName,id,position,user,userId")
    if (member.user) keyset(member.user, "fullName,id,role")
  }
  assert.equal(data.members[1].position, "Department Head")
  assert.equal(data.members[2].user, null)
  assert.doesNotMatch(
    JSON.stringify(data),
    /private-pg047|contactNumber|passwordHash|Private Foreign Marker|storagePath/,
  )
})

test("PG-047-T010 counts distinct accepted-department projects and scoped people", async (t) => {
  const { list, details } = await setup(t)
  assert.deepEqual(population(await list()), expected)
  for (const [row, ids] of [
    [expected[0], ["pg047-head-emp", "pg047-tie-a", "pg047-tie-z"]],
    [expected[1], ["pg047-foreign"]],
    [expected[2], []],
  ] as const) {
    const data = await details(row.id)
    assert.deepEqual(population([data]), [row])
    assert.deepEqual(
      data.members.map(({ id }) => id),
      ids,
    )
  }
})

test("PG-047-T011 keeps ordinary reads immutable apart from permitted session activity", async (t) => {
  const { prisma, root, admin, get } = await setup(t)
  const current = await issueSession(root.user)
  const before = await domain(prisma)
  const sessions = () => prisma.session.findMany({ orderBy: { id: "asc" } })
  const fresh = await sessions()
  for (const path of ["", "/" + dept.a, "", "/" + dept.a, "/missing"]) {
    assert.equal(
      (await get(path, current.token)).status,
      path === "/missing" ? 404 : 200,
    )
    assert.equal((await get(path, admin.token)).status, 403)
  }
  assert.deepEqual(await sessions(), fresh)
  const stale = await prisma.session.findFirstOrThrow({
    where: { userId: root.user.id },
    orderBy: { createdAt: "desc" },
  })
  await prisma.session.update({
    where: { id: stale.id },
    data: { lastActiveAt: new Date(0) },
  })
  const staleState = await sessions()
  assert.equal((await get("", current.token)).status, 200)
  const after = await sessions()
  const mask = (items: typeof after) =>
    items.map((row) =>
      row.id === stale.id ? { ...row, lastActiveAt: null } : row,
    )
  assert.deepEqual(mask(after), mask(staleState))
  assert.ok(after.find((row) => row.id === stale.id)?.lastActiveAt?.getTime())
  assert.deepEqual(await domain(prisma), before)
})
