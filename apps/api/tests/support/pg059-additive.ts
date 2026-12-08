import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import type { TestContext } from "node:test"
import { signAccessToken } from "../../src/features/auth/auth.jwt.js"
import { issueSession } from "../../src/features/auth/auth.service.js"
import type {
  PrismaClient,
  ServiceRequestStatus,
} from "../../src/generated/prisma/client.js"
import type { PGlite } from "@electric-sql/pglite"
import {
  assertPg057Unchanged,
  pg057Snapshot,
  seedPg057,
} from "./pg057-inbox.js"
import {
  ascFirst,
  ascSecond,
  descFirst,
  descSecond,
  seedPg059History,
  summaryA,
} from "./pg059-history.js"

type Fixture = { prisma: PrismaClient; db: PGlite; origin: string }

function request(
  f: Fixture,
  path: string,
  token?: string,
  method = "GET",
  body?: unknown,
) {
  return fetch(`${f.origin}/api/client/service-requests${path}`, {
    method,
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(body !== undefined ? { "content-type": "application/json" } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  })
}

export async function pg059Vertical(t: TestContext, f: Fixture) {
  const s = await seedPg059History(f.prisma, "pg059-vertical")
  await f.prisma.service.updateMany({
    where: { id: { in: [s.shared.id, s.other.id] } },
    data: { isActive: false },
  })
  const makeClient = (suffix: string) =>
    f.prisma.user.create({
      data: {
        id: `pg059-${suffix}`,
        email: `pg059-${suffix}@example.test`,
        fullName: `Synthetic ${suffix}`,
        role: "USER",
        passwordHash: "synthetic-unused",
      },
    })
  const revoked = await makeClient("revoked")
  const revokedToken = (await issueSession(revoked)).token
  await f.prisma.session.deleteMany({ where: { userId: revoked.id } })
  const expiredSession = await makeClient("expire")
  const expiredToken = (await issueSession(expiredSession)).token
  await f.prisma.session.updateMany({
    where: { userId: expiredSession.id },
    data: { expiresAt: new Date(0) },
  })
  const direct = await f.prisma.session.findFirstOrThrow({
    where: { userId: s.owner.id },
  })
  const expiredJwt = (
    await signAccessToken(s.owner.id, direct.id, new Date(Date.now() - 120_000))
  ).token
  const disabled = await makeClient("disabled")
  const disabledToken = (await issueSession(disabled)).token
  await f.prisma.user.update({
    where: { id: disabled.id },
    data: { isActive: false },
  })
  const deleted = await makeClient("deleted")
  const deletedToken = (await issueSession(deleted)).token
  await f.prisma.user.update({
    where: { id: deleted.id },
    data: { accountDeletedAt: new Date() },
  })
  await f.prisma.department.update({
    where: { id: s.departmentC.id },
    data: { headId: null },
  })
  const lanes = [
    ["V012 missing", undefined, 401],
    ["V012 invalid", "invalid", 401],
    ["V012 expired JWT", expiredJwt, 401],
    ["V012 expired session", expiredToken, 401],
    ["V012 revoked", revokedToken, 401],
    ["V013 inactive", disabledToken, 401],
    ["V013 trashed", deletedToken, 401],
    ["V014 ordinary STAFF", s.staff.token, 403],
    ["V014 head", s.headA.token, 403],
    ["V014 former head", s.headC.token, 403],
    ["V014 ADMIN", s.admin.token, 403],
    ["V014 SUPERADMIN", s.superadmin.token, 403],
  ] as const
  for (const [lane, token, status] of lanes) {
    for (const [method, path] of [
      ["GET", ""],
      ["POST", `/${s.requestId("r01")}/cancel`],
    ]) {
      await t.test(`${lane} ${method}`, async () => {
        const before = await pg057Snapshot(f.db)
        const res = await request(f, path, token, method)
        assert.equal(res.status, status)
        assert.ok(
          Object.keys((await res.json()) as object).every(
            (key) => key === "error" || key === "code",
          ),
        )
        assertPg057Unchanged(before, await pg057Snapshot(f.db))
      })
    }
  }
}

export async function pg059OrderedHistory(t: TestContext, f: Fixture) {
  const s = await seedPg059History(f.prisma, "pg059-order")
  for (const [lane, sort, page, ids] of [
    ["V017", "desc", 1, descFirst],
    ["V017", "desc", 2, descSecond],
    ["V018", "asc", 1, ascFirst],
    ["V018", "asc", 2, ascSecond],
  ] as const) {
    await t.test(`${lane} ${sort} page ${page}`, async () => {
      const res = await request(
        f,
        `?page=${page}&sortOrder=${sort}`,
        s.owner.token,
      )
      assert.equal(res.status, 200)
      const payload = (await res.json()) as {
        requests: { id: string }[]
        total: number
        summary: object
        page: number
        pageSize: number
      }
      assert.deepEqual(
        payload.requests.map(({ id }) => id),
        ids.map(s.requestId),
      )
      assert.deepEqual(
        [payload.total, payload.page, payload.pageSize],
        [12, page, 10],
      )
      assert.deepEqual(payload.summary, summaryA)
    })
  }
  await t.test("V017 filtered subset and owner-wide summary", async () => {
    const res = await request(f, "?status=SUBMITTED", s.owner.token)
    assert.equal(res.status, 200)
    const payload = (await res.json()) as {
      requests: { id: string }[]
      total: number
      summary: object
    }
    assert.deepEqual(
      payload.requests.map(({ id }) => id),
      ["r10", "r09", "r01"].map(s.requestId),
    )
    assert.equal(payload.total, 3)
    assert.deepEqual(payload.summary, summaryA)
  })
  await f.prisma.serviceRequest.update({
    where: { id: s.requestId("r03") },
    data: { title: "Synthetic%marker" },
  })
  await f.prisma.serviceRequest.update({
    where: { id: s.requestId("r04") },
    data: { title: "Synthetic_marker" },
  })
  await f.prisma.serviceRequest.update({
    where: { id: s.requestId("r05") },
    data: { title: "Synthetic\\marker" },
  })
  await f.prisma.serviceRequest.update({
    where: { id: s.requestId("r06") },
    data: { title: "SyntheticXmarker" },
  })
  await f.prisma.serviceRequest.update({
    where: { id: s.requestId("r07") },
    data: { referenceNumber: "UNIQUE-PG059-REF" },
  })
  for (const [variant, search, ids] of [
    ["V019", "%", ["r03"]],
    ["V019", "_", ["r04"]],
    ["V019", "\\", ["r05"]],
    ["V020", "unique-pg059-ref", ["r07"]],
    ["V020", "SYNTHETIC R09", ["r09"]],
    ["V020", "pg059-order-r08", ["r08"]],
    ["V020", "snapshot-UNIQUE-marker", ["r02"]],
    ["V020", "pg059-order shared", descFirst],
    ["V021", "relation-only-marker", []],
    ["V021", "foreign-only-marker", []],
  ] as const) {
    await t.test(`${variant} query ${search}`, async () => {
      const actualSearch = search
      const expected = ids
      const res = await request(
        f,
        `?search=${encodeURIComponent(actualSearch)}`,
        s.owner.token,
      )
      assert.equal(res.status, 200)
      const payload = (await res.json()) as {
        requests: { id: string }[]
        total: number
        summary: object
      }
      assert.deepEqual(
        payload.requests.map(({ id }) => id),
        expected.map(s.requestId),
      )
      assert.equal(
        payload.total,
        search === "pg059-order shared" ? 12 : expected.length,
      )
      assert.deepEqual(payload.summary, summaryA)
    })
  }
  await t.test("V022 page 100000", async () => {
    const res = await request(f, "?page=100000", s.owner.token)
    assert.equal(res.status, 200)
    assert.deepEqual(await res.json(), {
      requests: [],
      total: 12,
      page: 100000,
      pageSize: 10,
      summary: summaryA,
    })
  })
}

export async function pg059Cancellation(t: TestContext, f: Fixture) {
  const s = await seedPg057(f.prisma, "pg059-cancel")
  let repeatId = ""
  for (const status of [
    "SUBMITTED",
    "UNDER_REVIEW",
    "AWAITING_CLIENT_INFO",
    "READY_FOR_QUOTATION",
  ] satisfies ServiceRequestStatus[]) {
    await t.test(`V028 ${status}`, async () => {
      const row = await s.booking(status.toLowerCase())
      await f.prisma.serviceRequest.update({
        where: { id: row.id },
        data: { status, updatedAt: new Date("2026-01-01") },
      })
      if (status === "SUBMITTED") repeatId = row.id
      const before = await pg057Snapshot(f.db)
      const res = await request(f, `/${row.id}/cancel`, s.owner.token, "POST")
      assert.equal(res.status, 200)
      assert.deepEqual(await res.json(), { success: true })
      const after = await pg057Snapshot(f.db)
      const find = (rows: string[]) =>
        JSON.parse(
          rows.find(
            (entry) => (JSON.parse(entry) as { id: string }).id === row.id,
          )!,
        ) as Record<string, unknown>
      const original = find(before.ServiceRequest)
      const current = find(after.ServiceRequest)
      assert.deepEqual(current, {
        ...original,
        status: "CANCELLED",
        updatedAt: current.updatedAt,
      })
      assert.notEqual(current.updatedAt, original.updatedAt)
      const logs = after.ServiceOperationLog.filter(
        (entry) => !before.ServiceOperationLog.includes(entry),
      )
      assert.equal(logs.length, 1)
      const log = JSON.parse(logs[0]) as Record<string, unknown>
      assert.equal(log.event, "REQUEST_CANCELLED")
      assert.equal(log.actorId, s.owner.id)
      assert.equal(log.requestId, row.id)
      assert.equal(log.correlationId, res.headers.get("x-correlation-id"))
      assert.deepEqual(log.changes, [
        {
          field: "Status",
          before: {
            SUBMITTED: "Submitted",
            UNDER_REVIEW: "Under Review",
            AWAITING_CLIENT_INFO: "Awaiting Client Info",
            READY_FOR_QUOTATION: "Ready For Quotation",
          }[status],
          after: "Cancelled",
        },
      ])
      assertPg057Unchanged(
        {
          ...before,
          ServiceRequest: before.ServiceRequest.filter(
            (entry) => (JSON.parse(entry) as { id: string }).id !== row.id,
          ),
        },
        {
          ...after,
          ServiceRequest: after.ServiceRequest.filter(
            (entry) => (JSON.parse(entry) as { id: string }).id !== row.id,
          ),
          ServiceOperationLog: after.ServiceOperationLog.filter(
            (entry) => !logs.includes(entry),
          ),
        },
      )
    })
  }
  await t.test(
    "V029 repeat cancellation cannot append successful audit",
    async () => {
      assert.ok(repeatId)
      const before = await pg057Snapshot(f.db)
      assert.equal(
        (await request(f, `/${repeatId}/cancel`, s.owner.token, "POST")).status,
        409,
      )
      assertPg057Unchanged(before, await pg057Snapshot(f.db))
    },
  )
}

export async function pg059Submission(t: TestContext, f: Fixture) {
  const s = await seedPg057(f.prisma, "pg059-submit")
  const pkg = await f.prisma.servicePackage.create({
    data: {
      serviceId: s.shared.id,
      name: "Synthetic PG059 fixed",
      description: "Synthetic",
      pricingModel: "FIXED",
      amount: "25000.00",
    },
  })
  const specialist = await f.prisma.employee.create({
    data: {
      employeeId: "PG059-SPEC",
      fullName: "Synthetic specialist",
      userId: s.headA.id,
      departmentId: s.departmentA.id,
      position: "Specialist",
      status: "ACTIVE",
    },
  })
  const input = {
    serviceId: s.shared.id,
    packageId: pkg.id,
    preferredSpecialistId: specialist.id,
    submissionKey: randomUUID(),
    goals: "Synthetic goal",
    requirements: "Synthetic requirement",
    expectedTimeline: "Synthetic timeline",
    additionalDetails: "Synthetic note",
  }
  const send = (body: unknown, token = s.owner.token) =>
    request(f, "", token, "POST", body)
  const initial = await send(input)
  assert.equal(initial.status, 201)
  const receipt = ((await initial.json()) as { serviceRequest: { id: string } })
    .serviceRequest
  const getAudit = () =>
    f.db.query<{ actorId: string; requestId: string }>(
      `SELECT "actorId","requestId" FROM "ServiceOperationLog" WHERE event='REQUEST_SUBMITTED' AND "requestId"=$1`,
      [receipt.id],
    )
  await t.test(
    "V038 identical replay and V041 persisted snapshot",
    async () => {
      const again = await send(input)
      assert.equal(again.status, 201)
      assert.deepEqual(await again.json(), { serviceRequest: receipt })
      const row = (
        await f.db.query<Record<string, unknown>>(
          `SELECT * FROM "ServiceRequest" WHERE id=$1`,
          [receipt.id],
        )
      ).rows[0]
      assert.equal(row.projectGoals, input.goals)
      assert.equal(row.projectRequirements, input.requirements)
      assert.equal(row.expectedTimeline, input.expectedTimeline)
      assert.equal(row.additionalDetails, input.additionalDetails)
      assert.equal(row.packageName, pkg.name)
      assert.equal(row.preferredSpecialistName, specialist.fullName)
      assert.equal(Number(row.quotedPrice), 25000)
      assert.equal(row.currency, "PHP")
      assert.deepEqual((await getAudit()).rows, [
        { actorId: s.owner.id, requestId: receipt.id },
      ])
    },
  )
  await t.test("V039 changed payload", async () => {
    const before = await pg057Snapshot(f.db)
    assert.equal(
      (await send({ ...input, goals: "Other synthetic goal" })).status,
      409,
    )
    assertPg057Unchanged(before, await pg057Snapshot(f.db))
  })
  for (const [label, token] of [
    ["owner", s.owner.token],
    ["other", s.foreign.token],
  ]) {
    await t.test(`V040 ${label} scope`, async () => {
      const response = await send(input, token)
      assert.equal(response.status, 201)
      const id = ((await response.json()) as { serviceRequest: { id: string } })
        .serviceRequest.id
      assert.equal(id === receipt.id, label === "owner")
      const actual = (
        await f.db.query<{ clientId: string }>(
          `SELECT "clientId" FROM "ServiceRequest" WHERE id=$1`,
          [id],
        )
      ).rows
      assert.deepEqual(actual, [
        { clientId: label === "owner" ? s.owner.id : s.foreign.id },
      ])
      const logs = await f.db.query<{ actorId: string }>(
        `SELECT "actorId" FROM "ServiceOperationLog" WHERE event='REQUEST_SUBMITTED' AND "requestId"=$1`,
        [id],
      )
      assert.deepEqual(logs.rows, [{ actorId: actual[0].clientId }])
    })
  }
  const service = await f.prisma.service.create({
    data: {
      name: "Synthetic inactive PG059",
      description: "Synthetic",
      isActive: false,
    },
  })
  const noHead = await f.prisma.service.create({
    data: {
      name: "Synthetic no-head PG059",
      description: "Synthetic",
      isActive: true,
    },
  })
  const wrong = await f.prisma.servicePackage.create({
    data: {
      serviceId: service.id,
      name: "Wrong package",
      description: "Synthetic",
      pricingModel: "FIXED",
    },
  })
  const other = await f.prisma.employee.create({
    data: {
      employeeId: "PG059-OTHER",
      fullName: "Synthetic foreign specialist",
      userId: s.headC.id,
      departmentId: s.departmentC.id,
      position: "Specialist",
      status: "ACTIVE",
    },
  })
  const inactive = await f.prisma.employee.create({
    data: {
      employeeId: "PG059-INACTIVE",
      fullName: "Synthetic inactive specialist",
      departmentId: s.departmentA.id,
      position: "Specialist",
      status: "INACTIVE",
    },
  })
  for (const [label, overrides, status] of [
    ["body", null, 400],
    ["key", { submissionKey: "bad" }, 400],
    ["inactive service", { serviceId: service.id }, 409],
    ["head", { serviceId: noHead.id }, 409],
    ["foreign package", { packageId: wrong.id }, 409],
    ["missing package", { packageId: null }, 409],
    ["inactive specialist", { preferredSpecialistId: inactive.id }, 409],
    ["foreign specialist", { preferredSpecialistId: other.id }, 409],
  ] as const) {
    await t.test(`V042 ${label}`, async () => {
      const before = await pg057Snapshot(f.db)
      assert.equal(
        (
          await send(
            overrides === null
              ? null
              : {
                  ...input,
                  ...overrides,
                  submissionKey:
                    "submissionKey" in overrides
                      ? overrides.submissionKey
                      : randomUUID(),
                },
          )
        ).status,
        status,
      )
      assertPg057Unchanged(before, await pg057Snapshot(f.db))
    })
  }
  await f.prisma.service.updateMany({
    where: { id: { in: [s.shared.id, s.other.id, noHead.id] } },
    data: { isActive: false },
  })
}
