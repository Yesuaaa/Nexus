import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { test, type TestContext } from "node:test"
import type { ServiceRequestStatus } from "../src/generated/prisma/client.js"
import { assertPg057Unchanged, pg057Snapshot } from "./support/pg057-inbox.js"
import {
  descFirst,
  summaryA,
  summaryEmpty,
  seedPg059History,
} from "./support/pg059-history.js"
import { startPgliteApp, testImageStorage } from "./support/pglite-app.js"

async function fixture(t: TestContext, prefix: string) {
  for (const key of ["DATABASE_URL", "DIRECT_URL", "SHADOW_DATABASE_URL"]) {
    assert.equal(process.env[key], "pg036-owned-embedded", `unverified ${key}`)
  }
  const app = await startPgliteApp(t, { imageStorage: testImageStorage })
  const seed = await seedPg059History(app.prisma, prefix)
  async function read(path: string, token: string, method = "GET") {
    const result = await fetch(`${app.base}/${path}`, {
      method,
      headers: { authorization: `Bearer ${token}` },
    })
    return {
      status: result.status,
      body: (await result.json()) as {
        department?: object
        requests: {
          id: string
          service: object
          package: object | null
          project: object | null
          preferredSpecialist: object | null
        }[]
        summary: object
        conversation: { id: string }
        selectedBookingId: string
      },
      correlationId: result.headers.get("x-correlation-id"),
    }
  }
  return {
    ...app,
    ...seed,
    read,
    list: (token: string) => read("client/service-requests", token),
    cancel: (id: string, token = seed.owner.token) =>
      read(`client/service-requests/${id}/cancel`, token, "POST"),
  }
}

test("PG-059-T008 explicit projection and empty owner", async (t) => {
  const f = await fixture(t, "pg059-projection")
  const specialist = await f.prisma.employee.create({
    data: {
      employeeId: "PG059-PROJECTION",
      fullName: "Synthetic specialist",
      position: "Designer",
      status: "ACTIVE",
      departmentId: f.departmentA.id,
      userId: f.headA.id,
    },
  })
  await f.prisma.serviceRequest.update({
    where: { id: f.requestId("r02") },
    data: {
      preferredSpecialistId: specialist.id,
      preferredSpecialistName: specialist.fullName,
      agreedPrice: "1.00",
    },
  })
  await t.test("V023 A ownership and projection", async () => {
    const result = await f.list(f.owner.token)
    assert.equal(result.status, 200)
    assert.deepEqual(Object.keys(result.body).sort(), [
      "page",
      "pageSize",
      "requests",
      "summary",
      "total",
    ])
    assert.deepEqual(result.body.summary, summaryA)
    assert.deepEqual(
      (result.body.requests as { id: string }[]).map(({ id }) => id),
      descFirst.map(f.requestId),
    )
    const keys = [
      "acceptedDepartmentId",
      "additionalDetails",
      "billingInterval",
      "createdAt",
      "currency",
      "description",
      "expectedTimeline",
      "id",
      "package",
      "packageName",
      "preferredSpecialist",
      "preferredSpecialistName",
      "pricingModel",
      "project",
      "projectGoals",
      "projectRequirements",
      "quotedPrice",
      "referenceNumber",
      "service",
      "status",
      "title",
      "updatedAt",
    ].sort()
    const secondPage = await f.read(
      "client/service-requests?page=2",
      f.owner.token,
    )
    assert.equal(secondPage.status, 200)
    const nested = secondPage.body.requests.find(
      ({ id }) => id === f.requestId("r02"),
    )
    assert.ok(nested?.package)
    assert.ok(nested.preferredSpecialist)
    for (const row of [
      ...result.body.requests,
      ...secondPage.body.requests,
    ] as {
      service: object
      package: object | null
      preferredSpecialist: object | null
      project: object | null
    }[]) {
      assert.deepEqual(Object.keys(row).sort(), keys)
      assert.deepEqual(Object.keys(row.service).sort(), ["id", "name"])
      if (row.package)
        assert.deepEqual(Object.keys(row.package).sort(), ["id", "name"])
      if (row.project) assert.deepEqual(Object.keys(row.project).sort(), ["id"])
      if (row.preferredSpecialist)
        assert.deepEqual(Object.keys(row.preferredSpecialist).sort(), [
          "fullName",
          "id",
          "position",
        ])
    }
    const serialized = JSON.stringify([result.body, secondPage.body])
    for (const marker of [
      f.foreign.id,
      f.foreignConversation.id,
      f.requestId("b01"),
      "foreign-only-marker",
      "passwordHash",
      "workflowPayment",
      "agreedPrice",
    ]) {
      assert.ok(
        !serialized.includes(marker),
        `excluded synthetic marker ${marker}`,
      )
    }
  })
  await t.test("V024 C exact empty projection", async () => {
    const result = await f.list(f.empty.token)
    assert.equal(result.status, 200)
    assert.deepEqual(result.body, {
      page: 1,
      pageSize: 10,
      requests: [],
      summary: summaryEmpty,
      total: 0,
    })
  })
})

test("PG-059-T009 protected history reads and session activity", async (t) => {
  const f = await fixture(t, "pg059-read")
  await f.prisma.requestWorkflow.create({
    data: { requestId: f.requestId("r02") },
  })
  await f.prisma.serviceRequestMessage.create({
    data: {
      conversationId: f.ownerConversation.id,
      requestId: f.requestId("r02"),
      senderId: f.owner.id,
      clientMessageId: randomUUID(),
      body: "Synthetic protected message",
    },
  })
  await f.prisma.invoice.create({
    data: {
      invoiceNumber: "PG059-READ",
      clientId: f.owner.id,
      requestId: f.requestId("r02"),
      createdById: f.headA.id,
      description: "Synthetic retained invoice",
      total: 1,
      issueDate: new Date("2026-11-01"),
      dueDate: new Date("2026-11-15"),
    },
  })
  await f.prisma.serviceOperationLog.create({
    data: {
      event: "PG059_FIXTURE",
      source: "test",
      outcome: "success",
      correlationId: randomUUID(),
      requestId: f.requestId("r02"),
      actorId: f.headA.id,
    },
  })
  const session = await f.prisma.session.findFirstOrThrow({
    where: { userId: f.owner.id },
  })
  const observeSessions = async () =>
    (
      await f.db.query<{ id: string; lastActiveAt: Date | null }>(
        `SELECT id, "lastActiveAt" FROM "Session" ORDER BY id`,
      )
    ).rows
  for (const [variant, aged, token, status] of [
    ["V025", true, f.owner.token, 200],
    ["V026", false, f.owner.token, 200],
    ["V027", true, "bad", 401],
  ] as const) {
    await t.test(variant, async () => {
      await f.prisma.session.update({
        where: { id: session.id },
        data: { lastActiveAt: new Date(Date.now() - (aged ? 600_000 : 0)) },
      })
      const before = await pg057Snapshot(f.db)
      const sessionBefore = await observeSessions()
      assert.equal((await f.list(token)).status, status)
      assertPg057Unchanged(before, await pg057Snapshot(f.db))
      const after = await observeSessions()
      if (aged && status === 200) {
        assert.deepEqual(
          after.filter(({ id }) => id !== session.id),
          sessionBefore.filter(({ id }) => id !== session.id),
        )
        assert.ok(
          Number(after.find(({ id }) => id === session.id)?.lastActiveAt) >
            Number(
              sessionBefore.find(({ id }) => id === session.id)?.lastActiveAt,
            ),
        )
      } else assert.deepEqual(after, sessionBefore)
    })
  }
})

test("PG-059-T011 ineligible cancellations preserve related state", async (t) => {
  const f = await fixture(t, "pg059-denied")
  for (const [label, suffix] of [
    ["foreign", "b01"],
    ["missing", "missing"],
    ["accepted", "r02"],
    ["activated", "r03"],
    ["concluded", "r06"],
    ["closed", "r07"],
    ["cancelled", "r08"],
  ] as const) {
    await t.test(`V030 ${label}`, async () => {
      const before = await pg057Snapshot(f.db)
      const result = await f.cancel(f.requestId(suffix))
      assert.equal(result.status, 409)
      assert.deepEqual(result.body, {
        error:
          "This request is no longer available for cancellation. Refresh and try again.",
      })
      assertPg057Unchanged(before, await pg057Snapshot(f.db))
    })
  }
})

test("PG-059-T012 payment guards and audit rollback", async (t) => {
  const f = await fixture(t, "pg059-guard")
  for (const [label, status] of [
    ["paid-invoice", 409],
    ["live-invoice-checkout", 409],
    ["workflow-paid", 409],
    ["provider-unavailable", 409],
    ["audit-error", 500],
    ["unblocked", 200],
  ] as const) {
    await t.test(
      `${status === 409 ? "V031" : status === 500 ? "V032" : "V033"} ${label}`,
      async () => {
        const own = await f.booking(label)
        if (label === "paid-invoice" || label === "live-invoice-checkout") {
          const invoice = await f.prisma.invoice.create({
            data: {
              invoiceNumber: `PG059-${label}`,
              clientId: f.owner.id,
              requestId: own.id,
              createdById: f.headA.id,
              description: "Synthetic protected invoice",
              total: 1,
              issueDate: new Date("2026-11-01"),
              dueDate: new Date("2026-11-15"),
            },
          })
          if (label === "paid-invoice")
            await f.prisma.invoicePayment.create({
              data: {
                invoiceId: invoice.id,
                amount: 1,
                paidAt: new Date("2026-11-02"),
                createdById: f.headA.id,
                idempotencyKey: randomUUID(),
              },
            })
          else
            await f.prisma.invoiceCheckout.create({
              data: {
                invoiceId: invoice.id,
                reference: randomUUID(),
                amount: 1,
                currency: "PHP",
                expiresAt: new Date("2026-11-10"),
                isTest: false,
              },
            })
        }
        if (label === "workflow-paid" || label === "provider-unavailable") {
          await f.prisma.requestWorkflow.create({ data: { requestId: own.id } })
          await f.prisma.workflowPayment.create({
            data: {
              requestId: own.id,
              amount: 1,
              currency: "PHP",
              status: label === "workflow-paid" ? "VERIFIED" : "PENDING",
              xenditCheckoutId:
                label === "provider-unavailable"
                  ? "synthetic-unavailable"
                  : null,
              isTest: true,
            },
          })
        }
        if (label === "audit-error") {
          assert.match(own.id, /^[a-z0-9-]+$/)
          await f.db
            .exec(`CREATE FUNCTION pg059_reject_audit() RETURNS trigger LANGUAGE plpgsql AS $$
          BEGIN IF NEW."requestId" = '${own.id}' AND NEW.event = 'REQUEST_CANCELLED' THEN RAISE EXCEPTION 'synthetic PG059 audit failure'; END IF; RETURN NEW; END; $$;
          CREATE TRIGGER pg059_reject_audit BEFORE INSERT ON "ServiceOperationLog" FOR EACH ROW EXECUTE FUNCTION pg059_reject_audit();`)
        }
        try {
          const before = await pg057Snapshot(f.db)
          const result = await f.cancel(own.id)
          assert.equal(result.status, status)
          const row = await f.db.query<{ status: ServiceRequestStatus }>(
            `SELECT status FROM "ServiceRequest" WHERE id = $1`,
            [own.id],
          )
          assert.equal(
            row.rows[0]?.status,
            status === 200 ? "CANCELLED" : "SUBMITTED",
          )
          const after = await pg057Snapshot(f.db)
          if (status !== 200) {
            // A failure incident outside the transaction is separate from a successful cancellation.
            const history = after.ServiceOperationLog.filter(
              (entry) => !before.ServiceOperationLog.includes(entry),
            )
            for (const entry of history) {
              const log = JSON.parse(entry) as {
                outcome: string
                correlationId: string
              }
              assert.equal(status, 500)
              assert.notEqual(log.outcome, "SUCCESS")
              assert.equal(log.correlationId, result.correlationId)
            }
            assertPg057Unchanged(before, {
              ...after,
              ServiceOperationLog: after.ServiceOperationLog.filter(
                (entry) => !history.includes(entry),
              ),
            })
          }
        } finally {
          if (label === "audit-error")
            await f.db.exec(
              'DROP TRIGGER pg059_reject_audit ON "ServiceOperationLog"; DROP FUNCTION pg059_reject_audit()',
            )
        }
      },
    )
  }
})

test("PG-059-T013 waiting and accepted conversations are owner bound", async (t) => {
  const f = await fixture(t, "pg059-chat")
  const view = (id: string, query = "") =>
    f.read(`request-conversations/${id}${query}`, f.owner.token)
  await t.test("V034 waiting", async () => {
    const result = await view(f.requestId("r01"))
    assert.equal(result.status, 200)
    assert.deepEqual(result.body, {
      archived: false,
      selectedBookingId: null,
      conversation: null,
      canSend: false,
      messages: [],
      meetings: [],
      nextCursor: null,
    })
  })
  await t.test("V035 accepted", async () => {
    const result = await view(f.requestId("r02"))
    assert.equal(result.status, 200)
    assert.equal(result.body.conversation.id, f.ownerConversation.id)
    assert.equal(result.body.selectedBookingId, f.requestId("r02"))
  })
  for (const [label, id] of [
    ["request", f.requestId("b02")],
    ["conversation", f.foreignConversation.id],
  ]) {
    await t.test(`V036 foreign ${label}`, async () => {
      const result = await view(id)
      assert.equal(result.status, 404)
      assert.deepEqual(result.body, { error: "Conversation not found" })
    })
  }
  await t.test(
    "V037 foreign booking alias cannot select outside own conversation",
    async () => {
      const result = await view(
        f.requestId("r02"),
        `?booking=${f.requestId("b02")}`,
      )
      assert.equal(result.status, 200)
      assert.equal(result.body.selectedBookingId, f.requestId("r02"))
      assert.ok(!JSON.stringify(result.body).includes(f.requestId("b02")))
    },
  )
})
