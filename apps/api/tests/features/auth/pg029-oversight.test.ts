import assert from "node:assert/strict"
import { test, type TestContext } from "node:test"
import { issueSession } from "../../../src/features/auth/auth.service.js"
import { verifyAccessToken } from "../../../src/features/auth/auth.jwt.js"
import { Prisma } from "../../../src/generated/prisma/client.js"
import { startPgliteApp } from "../../support/pglite-app.js"
import {
  oversightGet,
  seedOversight,
  stamp,
} from "../../support/pg029-fixture.js"

async function fixture(t: TestContext) {
  const { prisma, origin } = await startPgliteApp(t)
  const seeded = await seedOversight(prisma)
  return {
    ...seeded,
    prisma,
    origin,
    get: (suffix: string) => oversightGet(origin, seeded.session.token, suffix),
  }
}

test(
  "PG-029-F016-A001-T016 strict filter limits and literal search",
  { timeout: 120_000 },
  async (t) => {
    const f = await fixture(t)
    const special = "Literal %_\\ sentinel"
    await f.prisma.serviceRequest.update({
      where: { id: f.booking.id },
      data: { title: special },
    })
    const distractorDepartment = await f.prisma.department.create({
      data: { name: "Other fixture" },
    })
    const distractor = await f.prisma.requestConversation.create({
      data: { clientId: f.client.id, departmentId: distractorDepartment.id },
    })
    await f.prisma.serviceRequest.create({
      data: {
        title: "Literal ZZ\\ sentinel",
        clientId: f.client.id,
        serviceId: f.service.id,
        conversationId: distractor.id,
      },
    })
    const literal = await f.get("?" + new URLSearchParams({ search: "%_\\" }))
    const data = (await literal.json()) as {
      total: number
      conversations: { id: string }[]
    }
    assert.equal(literal.status, 200)
    assert.deepEqual(
      [data.total, data.conversations.map((row) => row.id)],
      [1, [f.thread.id]],
    )
    for (const suffix of [
      "?search=" + "x".repeat(101),
      "?departmentId=" + "x".repeat(81),
      "?kind=service&kind=project",
      "?search=a&search=b",
      "?departmentId=a&departmentId=b",
      "?page=1&page=2",
      "?page=0",
      "?page=100001",
      "?page=1.5",
      "/service/" + f.thread.id + "?page=100001",
    ]) {
      await t.test(suffix.replace(/[x]{10,}/g, "<long>"), async () =>
        assert.equal((await f.get(suffix)).status, 400),
      )
    }
    for (const [suffix, page, total] of [
      ["", 1, 2],
      ["?page=1", 1, 2],
      ["?page=100000", 100000, 2],
      ["?search=" + "x".repeat(100), 1, 0],
      ["?departmentId=" + "x".repeat(80), 1, 0],
      ["/service/" + f.thread.id + "?page=100000", 100000, 1],
    ] as const) {
      await t.test("valid " + suffix.slice(0, 50), async () => {
        const response = await f.get(suffix)
        assert.equal(response.status, 200)
        const result = (await response.json()) as {
          page: number
          pageSize: number
          total: number
          conversations?: unknown[]
          linkedRecords?: unknown[]
        }
        assert.deepEqual(
          [result.page, result.pageSize, result.total],
          [page, 10, total],
        )
        assert.equal(
          (result.conversations ?? result.linkedRecords)?.length,
          page === 1 ? total : 0,
        )
      })
    }
  },
)

test(
  "PG-029-F017-A001-T017 stable ordering and no domain side effects",
  { timeout: 120_000 },
  async (t) => {
    const f = await fixture(t)
    const serviceIds = [f.thread.id],
      projectIds = [f.project.id],
      bookingIds = [f.booking.id]
    for (let i = 0; i < 10; i++) {
      const department = await f.prisma.department.create({
        data: { name: "Fixture " + i },
      })
      serviceIds.push(
        (
          await f.prisma.requestConversation.create({
            data: {
              clientId: f.client.id,
              departmentId: department.id,
              updatedAt: stamp,
            },
          })
        ).id,
      )
      projectIds.push(
        (
          await f.prisma.project.create({
            data: {
              clientId: f.client.id,
              name: "Fixture " + i,
              status: "IN_PROGRESS",
              startDate: stamp,
              updatedAt: stamp,
            },
          })
        ).id,
      )
      bookingIds.push(
        (
          await f.prisma.serviceRequest.create({
            data: {
              title: "Fixture " + i,
              clientId: f.client.id,
              serviceId: f.service.id,
              conversationId: f.thread.id,
              createdAt: stamp,
            },
          })
        ).id,
      )
    }
    const before = await f.snapshot()
    for (const [endpoint, key, ids] of [
      ["?kind=service", "conversations", serviceIds],
      ["?kind=project", "conversations", projectIds],
      [
        "/service/" + f.thread.id + "?kind=service",
        "linkedRecords",
        bookingIds,
      ],
    ] as const) {
      await t.test(key + " " + endpoint, async () => {
        const expected = [...ids].sort().reverse()
        for (const page of [1, 2, 100000]) {
          const response = await f.get(endpoint + "&page=" + page)
          assert.equal(response.status, 200)
          const payload = (await response.json()) as {
            total: number
            conversations: { id: string }[]
            linkedRecords: { id: string }[]
          }
          assert.equal(payload.total, 11)
          assert.deepEqual(
            payload[key].map((row) => row.id),
            expected.slice((page - 1) * 10, page * 10),
          )
        }
      })
    }
    assert.deepEqual(await f.snapshot(), before)
  },
)

test(
  "PG-029-F025-A001-T025 expired and revoked oversight sessions",
  { timeout: 120_000 },
  async (t) => {
    const f = await fixture(t)
    const other = await issueSession(f.reader)
    const before = await f.snapshot()
    await f.prisma.session.update({
      where: { id: (await verifyAccessToken(f.session.token)).sessionId },
      data: { expiresAt: new Date(0) },
    })
    await f.prisma.session.delete({
      where: { id: (await verifyAccessToken(other.token)).sessionId },
    })
    const seen = []
    for (const token of [f.session.token, other.token])
      for (const suffix of ["", "/service/" + f.thread.id]) {
        const response = await oversightGet(f.origin, token, suffix)
        seen.push({
          status: response.status,
          body: (await response.json()) as unknown,
        })
      }
    assert.deepEqual(await f.snapshot(), before)
    assert.deepEqual(
      seen,
      Array.from({ length: 4 }, () => ({
        status: 401,
        body: { error: "Invalid or expired session" },
      })),
    )
  },
)

test(
  "PG-029-F026-A001-T026 endpoint outage and recovered read",
  { timeout: 120_000 },
  async (t) => {
    const f = await fixture(t)
    const before = await f.snapshot()
    const original = f.prisma.$transaction
    let failures = 1
    let attempts = 0
    const injected = ((...args: unknown[]) => {
      attempts++
      if (failures-- > 0)
        throw new Prisma.PrismaClientKnownRequestError("Synthetic transient", {
          code: "P1017",
          clientVersion: Prisma.prismaVersion.client,
        })
      return Reflect.apply(original, f.prisma, args)
    }) as typeof original
    f.prisma.$transaction = injected
    let firstAttempts: number
    let secondAttempts: number
    let oneShot: Response
    let persistent: Response
    try {
      oneShot = await f.get("")
      firstAttempts = attempts
      attempts = 0
      failures = 2
      persistent = await f.get("")
      secondAttempts = attempts
    } finally {
      f.prisma.$transaction = original
    }
    const oneShotBody = (await oneShot.json()) as {
      conversations?: { id: string }[]
    }
    const persistentBody: unknown = await persistent.json()
    const recovery = await f.get("")
    const recoveryBody = (await recovery.json()) as typeof oneShotBody
    assert.deepEqual(await f.snapshot(), before)
    assert.deepEqual(
      [
        oneShot.status,
        firstAttempts,
        oneShotBody.conversations?.map((row) => row.id),
      ],
      [200, 2, [f.thread.id]],
    )
    assert.deepEqual(
      [
        persistent.status,
        secondAttempts,
        persistent.headers.get("retry-after"),
        persistentBody,
      ],
      [
        503,
        2,
        "2",
        {
          error:
            "The database is temporarily busy or unavailable. Please try again.",
        },
      ],
    )
    assert.deepEqual(
      [recovery.status, recoveryBody.conversations?.map((row) => row.id)],
      [200, [f.thread.id]],
    )
  },
)
