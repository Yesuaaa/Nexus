import assert from "node:assert/strict"
import { test, type TestContext } from "node:test"
import {
  assertPg057Unchanged,
  pg057Snapshot,
  seedPg057,
} from "./support/pg057-inbox.js"
import { startPgliteApp } from "./support/pglite-app.js"

async function fixture(t: TestContext) {
  for (const key of ["DATABASE_URL", "DIRECT_URL", "SHADOW_DATABASE_URL"])
    assert.ok(
      process.env[key] === undefined ||
        process.env[key] === "pg036-owned-embedded",
      `no inherited ${key}`,
    )
  const app = await startPgliteApp(t)
  const request = (path: string, token: string, method = "GET") =>
    fetch(`${app.base}/${path}`, {
      method,
      headers: { authorization: `Bearer ${token}` },
    })
  return { ...app, request }
}

test("PG-057-T010 acceptance rollback preserves complete related state", async (t) => {
  const f = await fixture(t)
  const seeded = await seedPg057(f.prisma, "pg057-rollback")
  await seeded.booking("foreign-control", seeded.foreign.id, seeded.other.id)
  for (const [variant, reuse, table] of [
    ["V057", false, "WorkflowEvent"],
    ["V059-workflow-event", false, "WorkflowEvent"],
    ["V058", true, "ServiceOperationLog"],
    ["V059-operation-log", true, "ServiceOperationLog"],
  ] as const) {
    await t.test(`${variant} A039–A042 A096`, async () => {
      const request = await seeded.booking(variant)
      const shared = reuse
        ? await f.prisma.requestConversation.upsert({
            where: {
              clientId_departmentId: {
                clientId: seeded.owner.id,
                departmentId: seeded.departmentA.id,
              },
            },
            create: {
              clientId: seeded.owner.id,
              departmentId: seeded.departmentA.id,
            },
            update: {},
          })
        : null
      const before = await pg057Snapshot(f.db)
      await f.db.exec(`
        CREATE FUNCTION pg057_reject() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN RAISE EXCEPTION 'synthetic pg057 failure'; END; $$;
        CREATE TRIGGER pg057_reject BEFORE INSERT ON "${table}"
        FOR EACH ROW EXECUTE FUNCTION pg057_reject();
      `)
      try {
        const reply = await f.request(
          `request-inbox/${request.id}/accept`,
          seeded.headA.token,
          "POST",
        )
        assert.equal(reply.status, 500)
        assert.ok(
          !(await reply.text()).includes("synthetic pg057 failure"),
          "sanitized response",
        )
        assertPg057Unchanged(before, await pg057Snapshot(f.db))
        assert.equal(
          await f.prisma.requestWorkflow.count({
            where: { requestId: request.id },
          }),
          0,
        )
        assert.equal(
          await f.prisma.workflowEvent.count({
            where: { requestId: request.id },
          }),
          0,
        )
        if (shared)
          assert.ok(
            await f.prisma.requestConversation.findUnique({
              where: { id: shared.id },
            }),
          )
      } finally {
        await f.db.exec(
          `DROP TRIGGER pg057_reject ON "${table}"; DROP FUNCTION pg057_reject();`,
        )
      }
    })
  }
})

test("PG-057-T011 exact conversation authorization and booking isolation", async (t) => {
  const f = await fixture(t)
  const s = await seedPg057(f.prisma, "pg057-conversation")
  const waiting = await s.booking("waiting")
  const first = await s.booking("first")
  const second = await s.booking("second")
  const foreign = await s.booking("foreign", s.foreign.id, s.other.id)
  const otherDepartment = await s.booking("other-department")
  for (const [booking, actor] of [
    [first, s.headA],
    [foreign, s.headC],
    [otherDepartment, s.headB],
  ] as const)
    assert.equal(
      (
        await f.request(
          `request-inbox/${booking.id}/accept`,
          actor.token,
          "POST",
        )
      ).status,
      200,
    )
  const state = await f.prisma.serviceRequest.findUniqueOrThrow({
    where: { id: first.id },
    select: { conversationId: true },
  })
  await t.test(
    "T007 supporting V039 V040 A025 A091 A092 legacy unclaimed acceptance reuses conversation",
    async () => {
      await f.prisma.serviceRequest.update({
        where: { id: second.id },
        data: { status: "UNDER_REVIEW" },
      })
      const identity = {
        clientId_departmentId: {
          clientId: s.owner.id,
          departmentId: s.departmentA.id,
        },
      }
      const existing = await f.prisma.requestConversation.findUniqueOrThrow({
        where: identity,
        include: { bookings: { select: { id: true } }, messages: true },
      })
      assert.equal(
        (
          await f.request(
            `request-inbox/${second.id}/accept`,
            s.headA.token,
            "POST",
          )
        ).status,
        200,
      )
      const current = await f.prisma.requestConversation.findUniqueOrThrow({
        where: identity,
        include: { bookings: { select: { id: true } }, messages: true },
      })
      const { updatedAt, bookings, ...oldStable } = existing
      const {
        updatedAt: newUpdatedAt,
        bookings: newBookings,
        ...newStable
      } = current
      assert.ok(newUpdatedAt >= updatedAt)
      assert.deepEqual(newStable, oldStable)
      assert.deepEqual(
        new Set(newBookings.map(({ id }) => id)),
        new Set([...bookings.map(({ id }) => id), second.id]),
      )
      const persisted = await f.prisma.serviceRequest.findUniqueOrThrow({
        where: { id: second.id },
      })
      assert.equal(persisted.acceptedById, s.headA.id)
      assert.equal(persisted.acceptedDepartmentId, s.departmentA.id)
      assert.equal(persisted.status, "UNDER_REVIEW")
      assert.equal(persisted.conversationId, existing.id)
    },
  )
  type ConversationResponse = {
    selectedBookingId: string | null
    conversation: {
      id: string
      bookings: { id: string }[]
      department: { id: string }
    } | null
    messages: unknown[]
  }
  const get = (id: string, token: string, query = "") =>
    f.request(`request-conversations/${id}${query}`, token)
  await t.test(
    "V060 V064 A043 A046 request alias selects exact booking",
    async () => {
      for (const row of [first, second]) {
        const response = await get(row.id, s.headA.token)
        assert.equal(response.status, 200)
        const data = (await response.json()) as ConversationResponse
        assert.equal(data.selectedBookingId, row.id)
        assert.equal(data.conversation?.id, state.conversationId)
        assert.equal(data.conversation?.department.id, s.departmentA.id)
        assert.deepEqual(
          new Set(data.conversation?.bookings.map(({ id }) => id)),
          new Set([first.id, second.id]),
        )
      }
    },
  )
  await t.test("V061 A045 A097 waiting owner only", async () => {
    const result = await get(waiting.id, s.owner.token)
    assert.equal(result.status, 200)
    const data = (await result.json()) as ConversationResponse
    assert.equal(data.conversation, null)
    assert.equal(data.selectedBookingId, null)
    assert.deepEqual(data.messages, [])
    assert.equal((await get(waiting.id, s.headA.token)).status, 404)
    assert.equal((await get(waiting.id, s.foreign.token)).status, 404)
  })
  await t.test(
    "V062 V063 V065 A044 A045 A046 current participants",
    async () => {
      assert.equal((await get(first.id, s.headB.token)).status, 404)
      assert.equal((await get(foreign.id, s.headA.token)).status, 404)
      assert.equal((await get(first.id, s.foreign.token)).status, 404)
      assert.equal((await get(first.id, s.owner.token)).status, 200)
      assert.equal((await get(otherDepartment.id, s.headA.token)).status, 404)
      const authorized = await get(otherDepartment.id, s.headB.token)
      assert.equal(authorized.status, 200)
      const data = (await authorized.json()) as ConversationResponse
      assert.equal(data.selectedBookingId, otherDepartment.id)
      assert.equal(data.conversation?.department.id, s.departmentB.id)
      assert.deepEqual(
        data.conversation?.bookings.map(({ id }) => id),
        [otherDepartment.id],
      )
    },
  )
  await t.test(
    "V105 A098 foreign explicit selector cannot cross conversation",
    async () => {
      const result = await get(
        first.id,
        s.headA.token,
        `?booking=${foreign.id}`,
      )
      assert.equal(result.status, 200)
      const data = (await result.json()) as ConversationResponse
      assert.equal(data.selectedBookingId, first.id)
      assert.equal(data.conversation?.id, state.conversationId)
      assert.ok(
        !data.conversation?.bookings.some(({ id }) => id === foreign.id),
      )
    },
  )
})
