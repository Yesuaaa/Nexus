import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { test, type TestContext } from "node:test"
import { signAccessToken } from "../src/features/auth/auth.jwt.js"
import { issueSession } from "../src/features/auth/auth.service.js"
import type { Role } from "../src/generated/prisma/client.js"
import {
  assertPg057Unchanged,
  pg057Snapshot,
  seedPg057,
} from "./support/pg057-inbox.js"
import {
  expectedHeadA,
  expectedHeadB,
  seedPg058Overview,
} from "./support/pg058-overview.js"
import { testImageStorage, startPgliteApp } from "./support/pglite-app.js"

async function fixture(t: TestContext) {
  for (const key of ["DATABASE_URL", "DIRECT_URL", "SHADOW_DATABASE_URL"]) {
    assert.equal(
      process.env[key],
      "pg036-owned-embedded",
      `refuse unverified ${key}`,
    )
  }
  const app = await startPgliteApp(t, { imageStorage: testImageStorage })
  async function read(token?: string, query = "") {
    const response = await fetch(`${app.base}/request-inbox/overview${query}`, {
      headers: token ? { authorization: `Bearer ${token}` } : {},
    })
    return {
      status: response.status,
      body: (await response.json()) as Overview,
    }
  }
  async function actor(id: string, role: Role) {
    const user = await app.prisma.user.create({
      data: {
        id,
        role,
        email: `${id}@example.test`,
        fullName: id,
        passwordHash: "synthetic-unused",
      },
    })
    return { user, token: (await issueSession(user)).token }
  }
  return { ...app, actor, read }
}

type Overview = {
  department: { id: string; name: string }
  total: number
  statusCounts: Record<string, number>
  recentRequests: {
    id: string
    referenceNumber: string | null
    service: object
    client: object
  }[]
  error?: string
  code?: string
}

function verifyDenial(
  result: { status: number; body: Overview },
  status: number,
) {
  assert.equal(result.status, status)
  assert.equal(typeof result.body.error, "string")
  assert.ok(
    Object.keys(result.body).every((key) => key === "error" || key === "code"),
  )
}

function verifyCohort(
  result: Awaited<ReturnType<Awaited<ReturnType<typeof fixture>>["read"]>>,
  prefix: string,
  expected: typeof expectedHeadA | typeof expectedHeadB,
) {
  assert.equal(result.status, 200)
  assert.deepEqual(Object.keys(result.body).sort(), [
    "department",
    "recentRequests",
    "statusCounts",
    "total",
  ])
  assert.equal(result.body.total, expected.total)
  assert.deepEqual(result.body.statusCounts, expected.statusCounts)
  assert.deepEqual(
    result.body.recentRequests.map(({ id }) => id),
    expected.ids.map((id) => `${prefix}-${id}`),
  )
}

test("PG-058-T002 overview authentication", async (t) => {
  const f = await fixture(t)
  const seed = await seedPg057(f.prisma, "pg058-auth")
  const session = await f.prisma.session.findFirstOrThrow({
    where: { userId: seed.headA.id },
  })
  const future = new Date(Date.now() + 600_000)
  const expired = await signAccessToken(
    seed.headA.id,
    session.id,
    new Date(Date.now() - 120_000),
  )
  const revoked = await f.actor("pg058-revoked", "STAFF")
  await f.prisma.session.deleteMany({ where: { userId: revoked.user.id } })
  const mismatched = await signAccessToken(seed.headB.id, session.id, future)
  for (const [name, token] of [
    ["V007 A006 A010", undefined],
    ["V008 A006 A010", "bad"],
    ["V009 A007 A010", expired.token],
    ["V011 A008 A010", revoked.token],
    ["V012 A008 A010", mismatched.token],
  ] as const) {
    await t.test(name, async () => verifyDenial(await f.read(token), 401))
  }
  await t.test("V010 A007 A010", async () => {
    await f.prisma.session.update({
      where: { id: session.id },
      data: { expiresAt: new Date(0) },
    })
    verifyDenial(await f.read(seed.headA.token), 401)
  })
  await t.test("V013 A009 A010", async () => {
    await f.prisma.user.update({
      where: { id: seed.headB.id },
      data: { isActive: false },
    })
    verifyDenial(await f.read(seed.headB.token), 401)
  })
  await t.test("V014 A009 A010", async () => {
    await f.prisma.user.update({
      where: { id: seed.headC.id },
      data: { accountDeletedAt: new Date() },
    })
    verifyDenial(await f.read(seed.headC.token), 401)
  })
})

test("PG-058-T003 current STAFF head authorization", async (t) => {
  const f = await fixture(t)
  const seed = await seedPg058Overview(f.prisma, "pg058-head")
  const successor = await f.actor("pg058-successor", "STAFF")
  const superadmin = await f.actor("pg058-super", "SUPERADMIN")
  for (const [variant, token] of [
    ["V015", successor.token],
    ["V016", seed.owner.token],
    ["V017", seed.admin.token],
    ["V018", superadmin.token],
  ])
    await t.test(`${variant} A011`, async () =>
      verifyDenial(await f.read(token), 403),
    )
  await t.test("V019 A012", async () => {
    const linked = await f.db.query<{ count: number }>(
      `SELECT count(*)::int AS count FROM "Employee" WHERE "userId" = $1`,
      [seed.headA.id],
    )
    assert.equal(linked.rows[0]?.count, 0)
    verifyCohort(await f.read(seed.headA.token), seed.prefix, expectedHeadA)
  })
  await t.test("V020 A013 A014", async () => {
    await f.prisma.department.update({
      where: { id: seed.departmentA.id },
      data: { headId: successor.user.id },
    })
    verifyDenial(await f.read(seed.headA.token), 403)
    const result = await f.read(successor.token)
    verifyCohort(result, seed.prefix, expectedHeadA)
    assert.deepEqual(result.body.department, {
      id: seed.departmentA.id,
      name: seed.departmentA.name,
    })
  })
})

test("PG-058-T005 scoped aggregation and ordered top five", async (t) => {
  const f = await fixture(t)
  const seed = await seedPg058Overview(f.prisma, "pg058-cohort")
  const original = await f.read(seed.headA.token)
  await t.test("V022 A020–A023", () =>
    verifyCohort(original, seed.prefix, expectedHeadA),
  )
  await t.test("V025 A020–A023", async () =>
    verifyCohort(await f.read(seed.headB.token), seed.prefix, expectedHeadB),
  )
  await t.test("V023 A024", async () => {
    const f03 = await seed.request("f03", seed.sb.id, "SUBMITTED", 13)
    const f04 = await seed.request(
      "f04",
      seed.shared.id,
      "UNDER_REVIEW",
      14,
      "B",
    )
    const observation = await f.db.query<{ id: string }>(
      `SELECT id FROM "ServiceRequest" WHERE id IN ($1,$2) ORDER BY id`,
      [f03.id, f04.id],
    )
    assert.deepEqual(
      observation.rows.map(({ id }) => id),
      [f03.id, f04.id],
    )
    assert.deepEqual(await f.read(seed.headA.token), original)
  })
  await t.test("V024 A025", async () => {
    assert.deepEqual(
      await f.read(
        seed.headA.token,
        "?view=cancelled&search=irrelevant&page=7&from=2026-02-31",
      ),
      original,
    )
  })
})

test("PG-058-T006 empty and limited recent cohorts", async (t) => {
  const f = await fixture(t)
  const seed = await seedPg057(f.prisma, "pg058-limits")
  let created = 0
  for (const [variant, size] of [
    ["V026", 0],
    ["V027", 1],
    ["V028", 4],
    ["V029", 5],
    ["V030", 6],
  ] as const) {
    await t.test(
      `${variant} A026–A029${size === 1 ? " A030" : ""}`,
      async () => {
        while (created < size) {
          const id = `pg058-limit-${++created}`
          await f.prisma.serviceRequest.create({
            data: {
              id,
              title: id,
              clientId: seed.owner.id,
              serviceId: seed.shared.id,
              createdAt: new Date(Date.UTC(2026, 0, created)),
            },
          })
        }
        const result = await f.read(seed.headA.token)
        assert.equal(result.status, 200)
        assert.equal(result.body.total, size)
        assert.deepEqual(
          result.body.statusCounts,
          size === 0 ? {} : { SUBMITTED: size },
        )
        const recent = result.body.recentRequests
        assert.equal(recent.length, Math.min(size, 5))
        assert.deepEqual(
          recent.map(({ id }) => id),
          Array.from(
            { length: Math.min(size, 5) },
            (_, i) => `pg058-limit-${size - i}`,
          ),
        )
        if (size === 1) assert.equal(recent[0]?.referenceNumber, null)
      },
    )
  }
})

test("PG-058-T007 authorized projection and exclusions", async (t) => {
  const f = await fixture(t)
  const seed = await seedPg058Overview(f.prisma, "pg058-project")
  await t.test("V031 A031–A034", async () => {
    const result = await f.read(seed.headA.token)
    assert.equal(result.status, 200)
    assert.deepEqual(Object.keys(result.body.department).sort(), ["id", "name"])
    assert.equal(result.body.recentRequests.length, 5)
    for (const row of result.body.recentRequests) {
      assert.deepEqual(Object.keys(row).sort(), [
        "acceptedAt",
        "acceptedDepartmentId",
        "client",
        "createdAt",
        "expectedTimeline",
        "id",
        "packageName",
        "preferredSpecialistName",
        "referenceNumber",
        "service",
        "status",
        "title",
        "updatedAt",
      ])
      assert.deepEqual(Object.keys(row.service).sort(), ["id", "name"])
      assert.deepEqual(Object.keys(row.client).sort(), [
        "contactNumber",
        "email",
        "fullName",
      ])
    }
    assert.ok(!JSON.stringify(result.body).includes("pg058-private-"))
  })
  await t.test("V032 A034", async () =>
    verifyDenial(await f.read(seed.admin.token), 403),
  )
})

test("PG-058-T008 independent protected state and session activity", async (t) => {
  const f = await fixture(t)
  const seed = await seedPg058Overview(f.prisma, "pg058-read")
  const requestId = `${seed.prefix}-m03`
  const conversation = await f.prisma.requestConversation.create({
    data: { clientId: seed.owner.id, departmentId: seed.departmentA.id },
  })
  await f.prisma.serviceRequest.update({
    where: { id: requestId },
    data: { conversationId: conversation.id },
  })
  await f.prisma.requestWorkflow.create({ data: { requestId } })
  await f.prisma.serviceRequestMessage.create({
    data: {
      conversationId: conversation.id,
      requestId,
      senderId: seed.owner.id,
      clientMessageId: randomUUID(),
      body: "Synthetic protected message",
    },
  })
  await f.prisma.serviceOperationLog.create({
    data: {
      event: "PG058_FIXTURE",
      source: "test",
      outcome: "success",
      requestId,
      actorId: seed.headA.id,
      correlationId: randomUUID(),
    },
  })
  const readSessions = async () =>
    (
      await f.db.query<{ id: string; lastActiveAt: Date | null }>(
        `SELECT id,"lastActiveAt" FROM "Session" ORDER BY id`,
      )
    ).rows
  for (const [variant, user, token, aged, status] of [
    ["V033", seed.headA, seed.headA.token, false, 200],
    ["V034", seed.headA, seed.headA.token, true, 200],
    ["V035", seed.admin, seed.admin.token, true, 403],
    ["V036", seed.admin, "bad", true, 401],
  ] as const) {
    await t.test(
      `${variant} A035 ${variant === "V033" ? "A036" : variant === "V036" ? "A038" : "A037"}`,
      async () => {
        const session = await f.prisma.session.findFirstOrThrow({
          where: { userId: user.id },
        })
        await f.prisma.session.update({
          where: { id: session.id },
          data: { lastActiveAt: new Date(Date.now() - (aged ? 600_000 : 0)) },
        })
        const snapshots = await pg057Snapshot(f.db)
        const before = await readSessions()
        assert.equal((await f.read(token)).status, status)
        assert.equal((await f.read(token)).status, status)
        const after = await readSessions()
        assertPg057Unchanged(snapshots, await pg057Snapshot(f.db))
        if (aged && status !== 401) {
          assert.deepEqual(
            after.filter(({ id }) => id !== session.id),
            before.filter(({ id }) => id !== session.id),
          )
          assert.ok(
            Number(after.find(({ id }) => id === session.id)?.lastActiveAt) >
              Number(before.find(({ id }) => id === session.id)?.lastActiveAt),
          )
        } else {
          assert.deepEqual(after, before)
        }
      },
    )
  }
})
