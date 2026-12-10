import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { test, type TestContext } from "node:test"
import type { Prisma, Role } from "../../../src/generated/prisma/client.js"
import { issueSession } from "../../../src/features/auth/auth.service.js"
import { startPgliteApp } from "../../support/pglite-app.js"

const employeeEditor = ["employees:read", "employees:create", "employees:edit"]
const emailMessage = "Only a Superadmin can change an Admin's email"

async function setup(t: TestContext) {
  const { prisma, base } = await startPgliteApp(t)
  const tokens = new Map<string, string>()
  const account = async (
    id: string,
    role: Role,
    data: Partial<Prisma.UserUncheckedCreateInput> = {},
  ) => {
    const user = await prisma.user.create({
      data: {
        id,
        role,
        email: `${id}@example.test`,
        fullName: "Directory Person",
        contactNumber: "09123456789",
        passwordHash: "private",
        ...data,
      },
    })
    tokens.set(id, (await issueSession(user)).token)
    return user
  }
  const department = await prisma.department.create({
    data: { name: "Design", code: "DSN" },
  })
  const record = (userId: string | null, suffix: string, data = {}) =>
    prisma.employee.create({
      data: {
        employeeId: `EXP-${suffix}`,
        fullName: "Directory Person",
        email: userId ? `${userId}@example.test` : `${suffix}@example.test`,
        contactNumber: "09123456789",
        position: "Designer",
        departmentId: department.id,
        userId,
        ...data,
      },
    })
  const request = async (
    actor: string,
    path: string,
    method = "GET",
    body?: unknown,
  ) => {
    const response = await fetch(`${base}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${tokens.get(actor)}`,
        "content-type": "application/json",
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    })
    const text = await response.text()
    return {
      status: response.status,
      body: (text ? JSON.parse(text) : null) as Record<string, unknown>,
    }
  }
  await account("root", "SUPERADMIN")
  await account("hr", "ADMIN", { adminPageAccess: employeeEditor })
  return { prisma, account, department, record, request }
}

test(
  "only a Superadmin changes the sign-in email of an Admin account",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, account, department, record, request } = await setup(t)
    const admin = await account("target-admin", "ADMIN")
    const staff = await account("target-staff", "STAFF")
    const adminRecord = await record(admin.id, "ADMIN")
    const staffRecord = await record(staff.id, "STAFF")
    const ownRecord = await record("hr", "HR")
    const storedEmail = async (id: string) =>
      (await prisma.user.findUniqueOrThrow({ where: { id } })).email

    // Another Admin's account and the actor's own are both refused, and no
    // other field of the refused request is saved.
    for (const [id, accountId] of [
      [adminRecord.id, admin.id],
      [ownRecord.id, "hr"],
    ] as const) {
      const refused = await request("hr", `/employees/${id}`, "PUT", {
        email: "taken-over@example.test",
        position: "Changed Title",
      })
      assert.equal(refused.status, 403)
      assert.deepEqual(refused.body, { error: emailMessage })
      assert.equal(await storedEmail(accountId), `${accountId}@example.test`)
      const stored = await prisma.employee.findUniqueOrThrow({ where: { id } })
      assert.equal(stored.position, "Designer")
      assert.equal(stored.email, `${accountId}@example.test`)
    }

    // The address the form loaded is not a change, whatever its letter case.
    const unchanged = await request(
      "hr",
      `/employees/${adminRecord.id}`,
      "PUT",
      {
        email: " Target-Admin@Example.Test ",
        position: "Lead Designer",
      },
    )
    assert.equal(unchanged.status, 200)
    assert.equal(await storedEmail(admin.id), admin.email)

    // Completing the HR details of an Admin without a record follows the rule.
    const bare = await account("bare-admin", "ADMIN")
    const profile = {
      employeeId: "EXP-BARE",
      fullName: "Directory Person",
      email: "taken-over@example.test",
      contactNumber: "09123456789",
      position: "Designer",
      employmentType: "FULL_TIME",
      startDate: "2026-01-15",
      departmentId: department.id,
      teamId: null,
    }
    const path = `/employees/accounts/${bare.id}/profile`
    const refusedProfile = await request("hr", path, "POST", profile)
    assert.equal(refusedProfile.status, 403)
    assert.deepEqual(refusedProfile.body, { error: emailMessage })
    assert.equal(
      await prisma.employee.count({ where: { employeeId: "EXP-BARE" } }),
      0,
    )
    assert.equal(
      (await request("hr", path, "POST", { ...profile, email: bare.email }))
        .status,
      201,
    )

    assert.equal(
      (
        await request("hr", `/employees/${staffRecord.id}`, "PUT", {
          email: "renamed-staff@example.test",
        })
      ).status,
      200,
    )
    assert.equal(await storedEmail(staff.id), "renamed-staff@example.test")

    // Changing the address also ends a reset link sent to the old one.
    await prisma.passwordResetChallenge.create({
      data: {
        userId: admin.id,
        tokenHash: createHash("sha256").update("link").digest("hex"),
        requestedAt: new Date(),
        expiresAt: new Date(Date.now() + 60_000),
      },
    })
    assert.equal(
      (
        await request("root", `/employees/${adminRecord.id}`, "PUT", {
          email: "renamed-admin@example.test",
        })
      ).status,
      200,
    )
    const renamed = await prisma.user.findUniqueOrThrow({
      where: { id: admin.id },
    })
    assert.equal(renamed.email, "renamed-admin@example.test")
    assert.equal(renamed.emailRecoveryBlocked, true)
    assert.equal(await prisma.passwordResetChallenge.count(), 0)
  },
)

test(
  "employee editors read team names without department details access",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, account, department, request } = await setup(t)
    await account("staff", "STAFF")
    await prisma.team.createMany({
      data: [
        { id: "team-web", name: "Web", departmentId: department.id },
        {
          id: "team-brand",
          name: "Brand",
          departmentId: department.id,
          description: "Private note",
          leadId: "staff",
        },
      ],
    })
    const path = `/employees/team-options?departmentId=${department.id}`
    const options = await request("hr", path)
    assert.equal(options.status, 200)
    assert.deepEqual(options.body, {
      teams: [
        { id: "team-brand", name: "Brand" },
        { id: "team-web", name: "Web" },
      ],
    })
    assert.equal((await request("hr", "/employees/team-options")).status, 400)
    assert.equal((await request("staff", path)).status, 403)
    assert.equal(
      (await request("hr", `/departments/${department.id}`)).status,
      403,
    )
  },
)

test(
  "a save from an out-of-date copy is refused without changing the record",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, account, department, record, request } = await setup(t)
    await account("staff", "STAFF")
    const employee = await record("staff", "STAFF")
    const employeePath = `/employees/${employee.id}`
    const departmentPath = `/departments/${department.id}`
    for (const [path, first, stale, version] of [
      [
        employeePath,
        { position: "Lead Designer" },
        { contactNumber: "09999999999" },
        employee.updatedAt,
      ],
      [
        departmentPath,
        { description: "Design work" },
        { name: "Renamed" },
        department.updatedAt,
      ],
    ] as const) {
      const expectedUpdatedAt = version.toISOString()
      assert.equal(
        (await request("root", path, "PUT", { ...first, expectedUpdatedAt }))
          .status,
        200,
      )
      const refused = await request("root", path, "PUT", {
        ...stale,
        expectedUpdatedAt,
      })
      assert.equal(refused.status, 409)
      assert.equal(refused.body.code, "STALE_RECORD")
      assert.equal(
        (
          await request("root", path, "PUT", {
            ...stale,
            expectedUpdatedAt: "yesterday",
          })
        ).status,
        400,
      )
    }
    const after = await prisma.employee.findUniqueOrThrow({
      where: { id: employee.id },
    })
    assert.equal(after.position, "Lead Designer")
    assert.equal(after.contactNumber, "09123456789")
    const savedDepartment = await prisma.department.findUniqueOrThrow({
      where: { id: department.id },
    })
    assert.equal(savedDepartment.name, "Design")

    // With the latest version the same edit is accepted.
    assert.equal(
      (
        await request("root", employeePath, "PUT", {
          contactNumber: "09999999999",
          expectedUpdatedAt: after.updatedAt.toISOString(),
        })
      ).status,
      200,
    )

    // Completing HR details re-sends the account's contact details, so it is
    // checked against the account.
    const bare = await account("bare-staff", "STAFF")
    await prisma.user.update({
      where: { id: bare.id },
      data: { contactNumber: "09888888888" },
    })
    const profile = {
      employeeId: "EXP-BARE",
      fullName: "Directory Person",
      email: bare.email,
      contactNumber: "09123456789",
      position: "Designer",
      employmentType: "FULL_TIME",
      startDate: "2026-01-15",
      departmentId: department.id,
      teamId: null,
      expectedUpdatedAt: bare.updatedAt.toISOString(),
    }
    const refusedProfile = await request(
      "root",
      `/employees/accounts/${bare.id}/profile`,
      "POST",
      profile,
    )
    assert.equal(refusedProfile.status, 409)
    assert.equal(refusedProfile.body.code, "STALE_RECORD")
    const kept = await prisma.user.findUniqueOrThrow({
      where: { id: bare.id },
      include: { employee: true },
    })
    assert.equal(kept.contactNumber, "09888888888")
    assert.equal(kept.employee, null)
  },
)

test(
  "a Superadmin changes a Staff role from the employee record",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, account, record, request } = await setup(t)
    await account("staff", "STAFF")
    const employee = await record("staff", "STAFF")
    const path = `/employees/${employee.id}`
    const role = async () =>
      (await prisma.user.findUniqueOrThrow({ where: { id: "staff" } })).role
    const refused = await request("hr", path, "PUT", { accountRole: "ADMIN" })
    assert.equal(refused.status, 403)
    assert.equal(await role(), "STAFF")
    assert.equal(
      (await request("root", path, "PUT", { accountRole: "ADMIN" })).status,
      200,
    )
    const promoted = await prisma.user.findUniqueOrThrow({
      where: { id: "staff" },
    })
    assert.equal(promoted.role, "ADMIN")
    // A promoted account starts without any page access until it is granted.
    assert.deepEqual(promoted.adminAccessProfiles, [])
    const change = await prisma.accountManagementChange.findFirstOrThrow({
      where: { subjectAccountId: "staff", action: "ROLE_CHANGED" },
    })
    assert.equal(change.actorAccountId, "root")
    assert.deepEqual(change.changes, {
      role: { before: "STAFF", after: "ADMIN" },
    })
  },
)

test(
  "records without a login stay in the directory, after the accounts",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, account, record, request } = await setup(t)
    for (let index = 0; index < 9; index++)
      await account(`staff-${index}`, "STAFF", {
        fullName: `Person ${index}`,
      })
    const former = await record(null, "FORMER", {
      fullName: "Aaron Former",
      status: "INACTIVE",
    })
    const unlinked = await record(null, "UNLINKED", {
      fullName: "Bea Unlinked",
    })
    type Row = { id: string; hasAccount: boolean; status: string }
    const list = async (query: string) => {
      const { status, body } = await request("hr", `/employees?${query}`)
      assert.equal(status, 200, query)
      return body as { employees: Row[]; total: number; pageSize: number }
    }

    // Ten accounts (one HR Admin, nine Staff) fill page one.
    const [first, second] = [await list("page=1"), await list("page=2")]
    assert.deepEqual([first.total, second.total], [12, 12])
    assert.equal(first.employees.length, 10)
    assert.ok(first.employees.every((row) => row.hasAccount))
    assert.deepEqual(
      second.employees.map((row) => [row.id, row.hasAccount, row.status]),
      [
        [former.id, false, "INACTIVE"],
        [unlinked.id, false, "ACTIVE"],
      ],
    )
    // A page can hold the last accounts and the first records without one.
    const mixed = await list("page=2&pageSize=6")
    assert.equal(mixed.pageSize, 6)
    assert.equal(mixed.employees.length, 6)
    assert.equal(mixed.employees.at(-1)?.id, unlinked.id)
    assert.equal((await list("pageSize=100")).employees.length, 12)
    for (const query of ["pageSize=0", "pageSize=101", "pageSize=ten"])
      assert.equal((await request("hr", `/employees?${query}`)).status, 400)

    for (const [query, ids] of [
      ["search=EXP-FORMER", [former.id]],
      ["status=INACTIVE", [former.id]],
      ["status=ACTIVE&search=unlinked", [unlinked.id]],
      ["status=ON_LEAVE", []],
      ["archived=true", []],
    ] as const)
      assert.deepEqual(
        (await list(query)).employees.map((row) => row.id),
        ids,
        query,
      )

    const detail = await request("hr", `/employees/${former.id}`)
    assert.equal(detail.status, 200)
    assert.partialDeepStrictEqual(detail.body, {
      employee: {
        id: former.id,
        accountId: null,
        accountRole: null,
        hasAccount: false,
        hasEmployeeRecord: true,
        employeeId: "EXP-FORMER",
        email: former.email,
      },
    })
    assert.equal(
      (
        await request("hr", `/employees/${former.id}`, "PUT", {
          contactNumber: "09999999999",
        })
      ).status,
      200,
    )
    assert.equal(
      (await prisma.employee.findUniqueOrThrow({ where: { id: former.id } }))
        .contactNumber,
      "09999999999",
    )
  },
)

test(
  "account edits keep the fields they leave out",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, account, request } = await setup(t)
    await account("target", "ADMIN")
    assert.equal(
      (
        await request("root", "/users/target", "PATCH", {
          fullName: "Renamed Person",
        })
      ).status,
      200,
    )
    const saved = await prisma.user.findUniqueOrThrow({
      where: { id: "target" },
    })
    assert.equal(saved.fullName, "Renamed Person")
    assert.equal(saved.email, "target@example.test")
    assert.equal(saved.contactNumber, "09123456789")
    const [change, ...others] = await prisma.accountManagementChange.findMany({
      where: { subjectAccountId: "target" },
    })
    assert.equal(others.length, 0)
    assert.deepEqual(change?.changedFields, ["fullName"])
  },
)
