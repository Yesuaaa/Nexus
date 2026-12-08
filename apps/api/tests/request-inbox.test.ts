import assert from "node:assert/strict"
import { test } from "node:test"
import { issueSession } from "../src/features/auth/auth.service.js"
import { signAccessToken } from "../src/features/auth/auth.jwt.js"
import type { Role } from "../src/generated/prisma/client.js"
import { assertPg057Unchanged, pg057Snapshot } from "./support/pg057-inbox.js"
import {
  applyMigrations,
  readMigration,
  startPgliteApp,
} from "./support/pglite-app.js"

test(
  "department request inbox enforces current head routing and accepts bookings atomically",
  { timeout: 120_000 },
  async (t) => {
    // This migration is deliberately safe on normalized and previously deployed databases.
    const inboxMigration = await readMigration(
      "20261030153000_department_request_inbox",
    )
    const {
      prisma,
      db: database,
      origin,
    } = await startPgliteApp(t, {
      async migrate(db) {
        await applyMigrations(db)
        await db.exec(inboxMigration)
      },
    })
    const base = `${origin}/api`
    async function user(name: string, role: Role) {
      const record = await prisma.user.create({
        data: {
          email: `${name}@example.com`,
          fullName: name,
          contactNumber: "09123456789",
          passwordHash: "private-hash",
          role,
        },
      })
      const session = await issueSession(record)
      return {
        ...record,
        headers: { authorization: `Bearer ${session.token}` },
      }
    }
    const client = await user("Client", "USER")
    const head = await user("Head", "STAFF")
    const otherHead = await user("OtherHead", "STAFF")
    const staff = await user("Staff", "STAFF")
    const admin = await user("Admin", "ADMIN")
    const superadmin = await user("Superadmin", "SUPERADMIN")
    const design = await prisma.department.create({
      data: { name: "Design", headId: head.id },
    })
    const marketing = await prisma.department.create({
      data: { name: "Marketing", headId: otherHead.id },
    })
    await prisma.user.update({
      where: { id: head.id },
      data: { departmentId: design.id },
    })
    const service = await prisma.service.create({
      data: {
        name: "Website",
        description: "Website design",
        departments: { connect: { id: design.id } },
      },
    })
    const foreign = await prisma.service.create({
      data: {
        name: "Campaign",
        description: "Campaign",
        departments: { connect: { id: marketing.id } },
      },
    })
    const unassigned = await prisma.service.create({
      data: { name: "Unassigned", description: "Unassigned" },
    })
    const shared = await prisma.service.create({
      data: {
        name: "Shared",
        description: "Shared",
        departments: { connect: [{ id: design.id }, { id: marketing.id }] },
      },
    })
    const booking = await prisma.serviceRequest.create({
      data: {
        referenceNumber: "SR-INBOX-REFERENCE",
        clientId: client.id,
        serviceId: service.id,
        title: "Website request",
        projectGoals: "Reach new customers",
        projectRequirements: "Five pages",
        expectedTimeline: "Six weeks",
        additionalDetails: "Brand guidelines",
        packageName: "Business",
      },
    })
    const foreignBooking = await prisma.serviceRequest.create({
      data: {
        referenceNumber: "SR-FOREIGN-REFERENCE",
        clientId: client.id,
        serviceId: foreign.id,
        title: "Private campaign",
      },
    })
    await prisma.serviceRequest.create({
      data: {
        clientId: client.id,
        serviceId: unassigned.id,
        title: "No route",
      },
    })
    const contested = await prisma.serviceRequest.create({
      data: {
        clientId: client.id,
        serviceId: shared.id,
        title: "Shared booking",
      },
    })
    const get = (path: string, actor = head) =>
      fetch(`${base}${path}`, { headers: actor.headers })
    const accept = (id: string, actor = head) =>
      fetch(`${base}/request-inbox/${id}/accept`, {
        method: "POST",
        headers: { ...actor.headers, "content-type": "application/json" },
        body: JSON.stringify({
          status: "COMPLETED",
          clientId: "forged",
          departmentId: marketing.id,
        }),
      })
    const decline = (id: string, actor = head) =>
      fetch(`${base}/request-inbox/${id}/decline`, {
        method: "POST",
        headers: actor.headers,
      })
    const remove = (id: string, actor = head) =>
      fetch(`${base}/request-inbox/${id}`, {
        method: "DELETE",
        headers: actor.headers,
      })
    const inboxRequest = (
      title: string,
      fields: {
        status?: "SUBMITTED" | "UNDER_REVIEW" | "CLOSED" | "CANCELLED"
        acceptedDepartmentId?: string
        serviceId?: string
        referenceNumber?: string
      } = {},
    ) =>
      prisma.serviceRequest.create({
        data: { clientId: client.id, serviceId: service.id, title, ...fields },
      })
    const statusOf = async (id: string) =>
      (await prisma.serviceRequest.findUnique({
        where: { id },
        select: { status: true, acceptedDepartmentId: true },
      })) ?? null

    await t.test(
      "decline closes an unaccepted booking for linked heads only and is logged",
      async (check) => {
        const pending = await inboxRequest("Decline pending", {
          referenceNumber: "SR-DECLINE-1",
        })
        const reviewed = await inboxRequest("Decline reviewed", {
          status: "UNDER_REVIEW",
          referenceNumber: "SR-DECLINE-2",
        })
        const accepted = await inboxRequest("Decline accepted", {
          status: "UNDER_REVIEW",
          acceptedDepartmentId: design.id,
          referenceNumber: "SR-DECLINE-3",
        })
        const cancelled = await inboxRequest("Decline cancelled", {
          status: "CANCELLED",
          referenceNumber: "SR-DECLINE-4",
        })
        const ids = [pending.id, reviewed.id, accepted.id, cancelled.id]
        try {
          const path = `${base}/request-inbox/${pending.id}/decline`
          assert.equal((await fetch(path, { method: "POST" })).status, 401)
          for (const actor of [client, staff, admin, superadmin])
            assert.equal((await decline(pending.id, actor)).status, 403)
          // Marketing isn't linked to this service, so it can't see the booking.
          assert.equal((await decline(pending.id, otherHead)).status, 404)
          assert.equal((await decline("missing")).status, 404)
          assert.deepEqual(await statusOf(pending.id), {
            status: "SUBMITTED",
            acceptedDepartmentId: null,
          })

          const response = await decline(pending.id)
          assert.equal(response.status, 200)
          const body = (await response.json()) as {
            serviceRequest: { id: string; status: string }
          }
          assert.equal(body.serviceRequest.id, pending.id)
          assert.equal(body.serviceRequest.status, "CLOSED")
          assert.deepEqual(await statusOf(pending.id), {
            status: "CLOSED",
            acceptedDepartmentId: null,
          })
          assert.equal(
            await prisma.requestWorkflow.count({
              where: { requestId: pending.id },
            }),
            0,
          )
          const clientView = (await (
            await get(`/service-requests/${pending.id}`, client)
          ).json()) as { serviceRequest: { status: string } }
          assert.equal(clientView.serviceRequest.status, "CLOSED")
          const log = await prisma.serviceOperationLog.findFirstOrThrow({
            where: { event: "REQUEST_DECLINED", requestId: pending.id },
          })
          assert.equal(log.actorId, head.id)
          assert.equal(log.targetType, "Service request")
          assert.deepEqual(log.changes, [
            { field: "Status", before: "Submitted", after: "Closed" },
          ])
          // A declined booking can be neither declined again nor accepted.
          assert.equal((await decline(pending.id)).status, 409)
          assert.equal((await accept(pending.id)).status, 409)

          // A booking accepted earlier but released can still be declined.
          assert.equal((await decline(reviewed.id)).status, 200)
          assert.equal((await statusOf(reviewed.id))?.status, "CLOSED")
          for (const id of [accepted.id, cancelled.id])
            assert.equal((await decline(id)).status, 409)
          assert.deepEqual(await statusOf(accepted.id), {
            status: "UNDER_REVIEW",
            acceptedDepartmentId: design.id,
          })
          assert.equal((await statusOf(cancelled.id))?.status, "CANCELLED")

          // Declined bookings are listed under the inbox's Cancelled filter.
          const cancelledView = (await (
            await get("/request-inbox?view=cancelled&search=SR-DECLINE-")
          ).json()) as { serviceRequests: { id: string }[] }
          assert.deepEqual(
            new Set(cancelledView.serviceRequests.map((row) => row.id)),
            new Set([pending.id, reviewed.id, cancelled.id]),
          )
        } finally {
          await prisma.serviceRequest.deleteMany({ where: { id: { in: ids } } })
        }
        for (const [variant, checkout, status, config, expected] of [
          ["V046", null, "VERIFIED", false, 409],
          ["V047-expired", "EXPIRED", "PENDING", true, 200],
          ["V047-canceled", "CANCELED", "PENDING", true, 200],
          ["V047-active", "ACTIVE", "PENDING", true, 409],
          ["V048", "ACTIVE", "PENDING", false, 409],
        ] as const) {
          await check.test(
            `PG-057 T008 ${variant} A031 A032 A094`,
            async (lane) => {
              const row = await inboxRequest(`QA ${variant}`)
              await prisma.requestWorkflow.create({
                data: { requestId: row.id },
              })
              const checkoutId = checkout
                ? `ps-pg057-${variant.toLowerCase()}`
                : null
              await prisma.workflowPayment.create({
                data: {
                  requestId: row.id,
                  amount: 100,
                  currency: "PHP",
                  status,
                  isTest: true,
                  xenditCheckoutId: checkoutId,
                },
              })
              const originalFetch = globalThis.fetch
              let reads = 0
              const values = {
                WORKFLOW_XENDIT_TEST_ENABLED: config ? "true" : "false",
                XENDIT_TEST_SECRET_KEY: "xnd_development_synthetic_pg057",
                XENDIT_TEST_WEBHOOK_TOKEN: "synthetic-pg057",
                XENDIT_TEST_PUBLIC_API_ORIGIN: "https://pg057.invalid",
              }
              const original = Object.fromEntries(
                Object.keys(values).map((key) => [key, process.env[key]]),
              )
              lane.mock.method(
                globalThis,
                "fetch",
                async (
                  input: Parameters<typeof fetch>[0],
                  init?: RequestInit,
                ) => {
                  const url = new URL(
                    input instanceof Request ? input.url : input,
                  )
                  if (url.origin === origin) return originalFetch(input, init)
                  if (
                    url.href !==
                      `https://api.xendit.co/sessions/${checkoutId}` ||
                    init?.method !== "GET"
                  )
                    throw new Error("Unexpected nonlocal request blocked")
                  reads++
                  return Response.json({
                    payment_session_id: checkoutId,
                    session_type: "PAY",
                    mode: "PAYMENT_LINK",
                    country: "PH",
                    status: checkout,
                  })
                },
              )
              Object.assign(process.env, values)
              try {
                const before = await pg057Snapshot(database)
                assert.equal((await decline(row.id)).status, expected)
                assert.equal(reads, Number(config))
                const after = await pg057Snapshot(database)
                if (expected === 409) assertPg057Unchanged(before, after)
                else {
                  assert.equal((await statusOf(row.id))?.status, "CLOSED")
                  assert.equal(
                    await prisma.serviceOperationLog.count({
                      where: {
                        requestId: row.id,
                        event: "REQUEST_DECLINED",
                        actorId: head.id,
                      },
                    }),
                    1,
                  )
                  for (const [table, rows] of Object.entries(before)) {
                    if (
                      !["ServiceRequest", "ServiceOperationLog"].includes(table)
                    )
                      assert.ok(
                        JSON.stringify(rows) === JSON.stringify(after[table]),
                        `protected ${table}`,
                      )
                  }
                }
              } finally {
                lane.mock.restoreAll()
                for (const [key, value] of Object.entries(original)) {
                  if (value === undefined) delete process.env[key]
                  else process.env[key] = value
                }
                await prisma.workflowPayment.delete({
                  where: { requestId: row.id },
                })
                await prisma.requestWorkflow.delete({
                  where: { requestId: row.id },
                })
                await prisma.serviceRequest.delete({ where: { id: row.id } })
              }
            },
          )
        }
      },
    )
    await t.test(
      "a decline racing an accept on a shared booking has exactly one winner",
      async () => {
        const raced = await inboxRequest("Shared race", {
          serviceId: shared.id,
        })
        const responses = await Promise.all([
          decline(raced.id),
          accept(raced.id, otherHead),
        ])
        assert.deepEqual(
          responses.map((response) => response.status).sort(),
          [200, 409],
        )
        const stored = await statusOf(raced.id)
        if (responses[0]!.status === 200) {
          assert.deepEqual(stored, {
            status: "CLOSED",
            acceptedDepartmentId: null,
          })
          await prisma.serviceRequest.delete({ where: { id: raced.id } })
        } else
          // Marketing won; the booking leaves Design's inbox scope.
          assert.deepEqual(stored, {
            status: "UNDER_REVIEW",
            acceptedDepartmentId: marketing.id,
          })
      },
    )
    await t.test(
      "delete removes only declined or cancelled bookings no department accepted",
      async (check) => {
        const submitted = await inboxRequest("Delete submitted")
        const cancelled = await inboxRequest("Delete cancelled", {
          status: "CANCELLED",
        })
        const declined = await inboxRequest("Delete declined", {
          status: "CLOSED",
        })
        const acceptedThenCancelled = await inboxRequest("Delete accepted", {
          status: "CANCELLED",
          acceptedDepartmentId: design.id,
        })
        const discussed = await inboxRequest("Delete with messages", {
          status: "CANCELLED",
        })
        const conversation = await prisma.requestConversation.create({
          data: { clientId: client.id, departmentId: design.id },
        })
        await prisma.serviceRequestMessage.create({
          data: {
            conversationId: conversation.id,
            requestId: discussed.id,
            senderId: client.id,
            clientMessageId: "4d6c0e5e-1f36-4b8e-9c55-1f1e5c3a7b21",
            body: "Still interested?",
          },
        })
        const ids = [
          submitted.id,
          cancelled.id,
          declined.id,
          acceptedThenCancelled.id,
          discussed.id,
        ]
        try {
          const path = `${base}/request-inbox/${cancelled.id}`
          assert.equal((await fetch(path, { method: "DELETE" })).status, 401)
          for (const actor of [client, staff, admin, superadmin])
            assert.equal((await remove(cancelled.id, actor)).status, 403)
          assert.equal((await remove(cancelled.id, otherHead)).status, 404)
          for (const id of [
            submitted.id,
            acceptedThenCancelled.id,
            discussed.id,
          ])
            assert.equal((await remove(id)).status, 409)
          assert.equal(
            await prisma.serviceRequest.count({
              where: {
                id: {
                  in: [submitted.id, acceptedThenCancelled.id, discussed.id],
                },
              },
            }),
            3,
          )

          for (const id of [cancelled.id, declined.id]) {
            const response = await remove(id)
            assert.equal(response.status, 204)
            assert.equal(await statusOf(id), null)
            const log = await prisma.serviceOperationLog.findFirstOrThrow({
              where: { event: "REQUEST_DELETED", requestId: id },
            })
            assert.equal(log.actorId, head.id)
            assert.match(log.targetLabel ?? "", /^Website \(/)
            assert.deepEqual(log.changes, [
              { field: "Record", before: "Existing", after: "Deleted" },
            ])
          }
          assert.equal((await remove(cancelled.id)).status, 404)
          await check.test(
            "PG-057 T009 V055 A037 foreign delete preserves state",
            async () => {
              const before = await pg057Snapshot(database)
              assert.equal((await remove(foreignBooking.id)).status, 404)
              assert.equal((await remove("invalid.id")).status, 400)
              assertPg057Unchanged(before, await pg057Snapshot(database))
            },
          )
          for (const kind of [
            "workflow",
            "project",
            "invoice",
            "meeting",
          ] as const) {
            await check.test(
              `PG-057 T009 V054-${kind} A036 dependent protection`,
              async () => {
                const record = await inboxRequest(`QA retained ${kind}`, {
                  status: "CANCELLED",
                })
                let cleanup: () => Promise<unknown>
                if (kind === "workflow") {
                  await prisma.requestWorkflow.create({
                    data: { requestId: record.id, state: "CANCELLED" },
                  })
                  cleanup = () =>
                    prisma.requestWorkflow.delete({
                      where: { requestId: record.id },
                    })
                } else if (kind === "project") {
                  const project = await prisma.project.create({
                    data: {
                      clientId: client.id,
                      requestId: record.id,
                      name: "QA protected project",
                    },
                  })
                  cleanup = () =>
                    prisma.project.delete({ where: { id: project.id } })
                } else if (kind === "invoice") {
                  const invoice = await prisma.invoice.create({
                    data: {
                      clientId: client.id,
                      requestId: record.id,
                      invoiceNumber: "PG057-PROTECTED-INVOICE",
                      description: "QA protected invoice",
                      total: 100,
                      createdById: admin.id,
                      issueDate: new Date(),
                      dueDate: new Date(),
                    },
                  })
                  cleanup = () =>
                    prisma.invoice.delete({ where: { id: invoice.id } })
                } else {
                  const meeting = await prisma.conversationMeeting.create({
                    data: {
                      conversationId: conversation.id,
                      senderId: head.id,
                      clientActionId: "pg057-meeting-delete",
                      startsAt: new Date("2026-11-10T05:00:00Z"),
                      endsAt: new Date("2026-11-10T06:00:00Z"),
                      location: "QA Room",
                      notes: "Synthetic agenda",
                      bookings: { create: { bookingId: record.id } },
                    },
                  })
                  cleanup = () =>
                    prisma.conversationMeeting.delete({
                      where: { id: meeting.id },
                    })
                }
                try {
                  const before = await pg057Snapshot(database)
                  assert.equal((await remove(record.id)).status, 409)
                  assertPg057Unchanged(before, await pg057Snapshot(database))
                } finally {
                  await cleanup()
                  await prisma.serviceRequest.delete({
                    where: { id: record.id },
                  })
                }
              },
            )
          }
          await check.test(
            "PG-057 T009 V056 A038 A095 failed delete rolls back history",
            async () => {
              const record = await inboxRequest("Delete injected failure", {
                status: "CLOSED",
              })
              const before = await pg057Snapshot(database)
              await database.exec(`
              CREATE FUNCTION pg057_reject_delete() RETURNS trigger LANGUAGE plpgsql AS $$
              BEGIN RAISE EXCEPTION 'synthetic PG057 delete failure'; END; $$;
              CREATE TRIGGER pg057_reject_delete BEFORE DELETE ON "ServiceRequest"
              FOR EACH ROW EXECUTE FUNCTION pg057_reject_delete();
            `)
              try {
                assert.equal((await remove(record.id)).status, 500)
                assertPg057Unchanged(before, await pg057Snapshot(database))
              } finally {
                await database.exec(
                  'DROP TRIGGER pg057_reject_delete ON "ServiceRequest"; DROP FUNCTION pg057_reject_delete();',
                )
                await prisma.serviceRequest.delete({ where: { id: record.id } })
              }
            },
          )
        } finally {
          await prisma.requestConversation.delete({
            where: { id: conversation.id },
          })
          await prisma.serviceRequest.deleteMany({ where: { id: { in: ids } } })
        }
      },
    )

    await t.test(
      "all status filters and stable column sorting work across pages",
      async (check) => {
        const names = await Promise.all(
          ["Aardvark", "Zebra"].map((name) =>
            prisma.service.create({
              data: {
                name,
                description: name,
                departments: { connect: { id: design.id } },
              },
            }),
          ),
        )
        const statuses = [
          "SUBMITTED",
          "UNDER_REVIEW",
          "AWAITING_CLIENT_INFO",
          "READY_FOR_QUOTATION",
          "CLOSED",
          "CANCELLED",
        ] as const
        const alphaClient = await user("AlphaClient", "USER")
        const zebraClient = await user("ZebraClient", "USER")
        const unnamedClient = await user("UnnamedClient", "USER")
        await prisma.user.update({
          where: { id: unnamedClient.id },
          data: { fullName: null },
        })
        const clients = [client, zebraClient, alphaClient, unnamedClient]
        await check.test(
          "PG-057 T006 V033 V034 V035 independent ordered populations",
          async (lane) => {
            const statuses = [
              "SUBMITTED",
              "UNDER_REVIEW",
              "ACTIVATED",
              "CONCLUDED",
              "AWAITING_CLIENT_INFO",
              "READY_FOR_QUOTATION",
              "CLOSED",
              "CANCELLED",
            ] as const
            const ids = statuses.map((_, index) => `pg057-status-${index + 1}`)
            const dates = statuses.map(
              (_, index) => new Date(Date.UTC(2026, 0, index + 1)),
            )
            const statusSearch = "pg057-status"
            const keySearch = "pg057-key"
            const keyIds = [
              "pg057-key-1",
              "pg057-key-2",
              "pg057-key-3",
              "pg057-key-4",
            ]
            const rows = statuses.map((status, index) => ({
              id: ids[index],
              clientId: client.id,
              serviceId: service.id,
              title: statusSearch,
              status,
              createdAt: dates[index],
            }))
            await prisma.serviceRequest.createMany({
              data: [
                ...rows,
                {
                  id: "pg057-status-foreign",
                  clientId: client.id,
                  serviceId: foreign.id,
                  title: statusSearch,
                  createdAt: new Date("2026-01-29"),
                },
                ...keyIds.map((id, index) => ({
                  id,
                  title: keySearch,
                  clientId: [
                    unnamedClient.id,
                    zebraClient.id,
                    alphaClient.id,
                    alphaClient.id,
                  ][index],
                  serviceId: [
                    names[1].id,
                    names[1].id,
                    names[0].id,
                    names[0].id,
                  ][index],
                  referenceNumber: [null, "QA-REF-B", "QA-REF-A1", "QA-REF-A2"][
                    index
                  ],
                  createdAt: dates[index < 2 ? 0 : 1],
                })),
              ],
            })
            try {
              async function verify(
                search: string,
                query: string,
                expected: string[],
              ) {
                const result = await get(
                  `/request-inbox?search=${search}&${query}`,
                )
                assert.equal(result.status, 200)
                const body = (await result.json()) as {
                  total: number
                  serviceRequests: { id: string }[]
                }
                assert.equal(body.total, expected.length)
                assert.deepEqual(
                  body.serviceRequests.map(({ id }) => id),
                  expected,
                )
              }
              for (const [index, view] of [
                "pending",
                "under-review",
                "activated",
                "concluded",
                "awaiting-information",
                "ready-for-quotation",
                "closed",
                "cancelled",
                "all",
              ].entries()) {
                await lane.test(`V033 ${view}`, async () => {
                  await verify(
                    statusSearch,
                    `view=${view}&sortBy=createdAt&sortDir=asc`,
                    index === 8
                      ? ids
                      : index === 7
                        ? ids.slice(6)
                        : [ids[index]],
                  )
                })
              }
              for (const [field, asc, desc] of [
                ["reference", [2, 3, 1, 0], [1, 3, 2, 0]],
                ["client", [2, 3, 1, 0], [1, 2, 3, 0]],
                ["service", [2, 3, 0, 1], [0, 1, 2, 3]],
                ["createdAt", [0, 1, 2, 3], [2, 3, 0, 1]],
              ] as const) {
                await lane.test(`V034 V035 A021 A090 ${field}`, async () => {
                  await verify(
                    keySearch,
                    `view=all&sortBy=${field}&sortDir=asc`,
                    asc.map((index) => keyIds[index]),
                  )
                  await verify(
                    keySearch,
                    `view=all&sortBy=${field}&sortDir=desc`,
                    desc.map((index) => keyIds[index]),
                  )
                })
              }
              await lane.test(
                "V035 approved status order ascending",
                async () => {
                  await verify(
                    statusSearch,
                    "view=all&sortBy=status&sortDir=asc",
                    ids,
                  )
                },
              )
              await lane.test(
                "V035 approved status order descending",
                async () => {
                  await verify(
                    statusSearch,
                    "view=all&sortBy=status&sortDir=desc",
                    [...ids].reverse(),
                  )
                },
              )
              await lane.test(
                "V035 supplemental migrated enum characterization",
                async (sample) => {
                  const migrated = [
                    ids[0],
                    ids[1],
                    ids[4],
                    ids[5],
                    ids[6],
                    ids[7],
                    ids[2],
                    ids[3],
                  ]
                  const catalog = await database.query<{ label: string }>(
                    `SELECT enumlabel::text AS label FROM pg_enum WHERE enumtypid = to_regtype('"ServiceRequestStatus"') ORDER BY enumsortorder`,
                  )
                  sample.diagnostic(
                    JSON.stringify({
                      variant: "V035",
                      physicalEnum: catalog.rows.map(({ label }) => label),
                      migrated,
                    }),
                  )
                  await verify(
                    statusSearch,
                    "view=all&sortBy=status&sortDir=asc",
                    migrated,
                  )
                  await verify(
                    statusSearch,
                    "view=all&sortBy=status&sortDir=desc",
                    [...migrated].reverse(),
                  )
                },
              )
            } finally {
              await prisma.serviceRequest.deleteMany({
                where: {
                  id: { in: [...ids, ...keyIds, "pg057-status-foreign"] },
                },
              })
            }
          },
        )
        try {
          await prisma.serviceRequest.createMany({
            data: Array.from({ length: 13 }, (_, index) => ({
              clientId: clients[index % clients.length]!.id,
              serviceId: names[index % 2]!.id,
              referenceNumber: `SR-SORT-${String(index).padStart(2, "0")}`,
              title: "Sorting fixture",
              status: statuses[index % statuses.length],
              createdAt: new Date(Date.UTC(2026, 9, 1 + (index % 5))),
            })),
          })
          type Row = {
            id: string
            referenceNumber: string
            status: string
            createdAt: string
            service: { name: string }
            client: { fullName: string | null }
          }
          const list = async (query: string) => {
            const response = await get(
              `/request-inbox?search=SR-SORT-&${query}`,
            )
            assert.equal(response.status, 200)
            return (await response.json()) as {
              serviceRequests: Row[]
              total: number
            }
          }
          for (const [view, status] of Object.entries({
            pending: "SUBMITTED",
            "under-review": "UNDER_REVIEW",
            "awaiting-information": "AWAITING_CLIENT_INFO",
            "ready-for-quotation": "READY_FOR_QUOTATION",
            closed: "CLOSED",
            cancelled: "CANCELLED",
          })) {
            const result = await list(
              `view=${view}&sortBy=reference&sortDir=asc`,
            )
            // Declined (CLOSED) bookings also appear under Cancelled.
            const expected =
              view === "cancelled" ? ["CANCELLED", "CLOSED"] : [status]
            assert.equal(
              result.total,
              status === "SUBMITTED" ? 3 : view === "cancelled" ? 4 : 2,
            )
            assert.ok(
              result.serviceRequests.every((row) =>
                expected.includes(row.status),
              ),
            )
          }
          for (const sortBy of [
            "reference",
            "service",
            "client",
            "status",
            "createdAt",
          ] as const)
            for (const direction of ["asc", "desc"]) {
              const one = await list(
                `view=all&sortBy=${sortBy}&sortDir=${direction}&page=1`,
              )
              const two = await list(
                `view=all&sortBy=${sortBy}&sortDir=${direction}&page=2`,
              )
              const rows = [...one.serviceRequests, ...two.serviceRequests]
              assert.equal(one.total, 13)
              assert.equal(rows.length, 13)
              assert.equal(new Set(rows.map((row) => row.id)).size, 13)
              const expected = [...rows].sort((a, b) => {
                if (sortBy === "client") {
                  if (a.client.fullName === null && b.client.fullName !== null)
                    return 1
                  if (a.client.fullName !== null && b.client.fullName === null)
                    return -1
                }
                const values = (row: Row) => ({
                  reference: row.referenceNumber,
                  service: row.service.name,
                  client: row.client.fullName ?? "",
                  status: String(
                    statuses.indexOf(row.status as (typeof statuses)[number]),
                  ),
                  createdAt: row.createdAt,
                })
                const left = values(a)[sortBy]
                const right = values(b)[sortBy]
                return (
                  left.localeCompare(right) * (direction === "asc" ? 1 : -1) ||
                  a.id.localeCompare(b.id)
                )
              })
              assert.deepEqual(
                rows.map((row) => row.id),
                expected.map((row) => row.id),
              )
            }
          for (const query of [
            "sortBy=invalid",
            "sortDir=invalid",
            "sortBy=reference&sortBy=service",
          ])
            assert.equal((await get(`/request-inbox?${query}`)).status, 400)
          assert.equal(
            (
              (await (
                await get(
                  "/request-inbox?view=closed&search=missing-sort-fixture",
                )
              ).json()) as { total: number }
            ).total,
            0,
          )
        } finally {
          await prisma.serviceRequest.deleteMany({
            where: { serviceId: { in: names.map((item) => item.id) } },
          })
          await prisma.service.deleteMany({
            where: { id: { in: names.map((item) => item.id) } },
          })
        }
        await check.test(
          "PG-057 T008 V045 A031 A032 A094 existing invoice payment",
          async () => {
            const row = await inboxRequest("QA invoice payment")
            const invoice = await prisma.invoice.create({
              data: {
                invoiceNumber: "PG057-INVOICE",
                clientId: client.id,
                requestId: row.id,
                description: "Synthetic invoice",
                total: 100,
                issueDate: new Date(),
                dueDate: new Date(),
                createdById: admin.id,
              },
            })
            const payment = await prisma.invoicePayment.create({
              data: {
                invoiceId: invoice.id,
                amount: 100,
                paidAt: new Date(),
                createdById: admin.id,
                idempotencyKey: "pg057-invoice-payment",
              },
            })
            try {
              const before = await pg057Snapshot(database)
              const response = await decline(row.id)
              assert.equal(response.status, 409)
              assert.match(await response.text(), /invoice payment/)
              assertPg057Unchanged(before, await pg057Snapshot(database))
            } finally {
              await prisma.invoicePayment.delete({ where: { id: payment.id } })
              await prisma.invoice.delete({ where: { id: invoice.id } })
              await prisma.serviceRequest.delete({ where: { id: row.id } })
            }
          },
        )
        await check.test(
          "PG-057 T008 V049 A032 A033 linked versus unrelated conflict",
          async () => {
            const row = await inboxRequest("QA accepted downstream", {
              serviceId: shared.id,
              status: "UNDER_REVIEW",
              acceptedDepartmentId: marketing.id,
            })
            try {
              const before = await pg057Snapshot(database)
              assert.equal((await decline(row.id)).status, 409)
              assert.equal((await decline(foreignBooking.id)).status, 404)
              assertPg057Unchanged(before, await pg057Snapshot(database))
            } finally {
              await prisma.serviceRequest.delete({ where: { id: row.id } })
            }
          },
        )
      },
    )
    await t.test(
      "only assigned staff heads have access, with no administrator override",
      async (check) => {
        assert.equal((await fetch(`${base}/request-inbox`)).status, 401)
        for (const actor of [client, staff, admin, superadmin]) {
          assert.equal((await get("/request-inbox", actor)).status, 403)
          assert.equal(
            (await get(`/request-inbox/${booking.id}`, actor)).status,
            403,
          )
          assert.equal((await accept(booking.id, actor)).status, 403)
        }
        const me = (await (await get("/auth/me")).json()) as {
          user: { headOf: { id: string; name: string } }
        }
        assert.deepEqual(me.user.headOf, { id: design.id, name: "Design" })
        await check.test(
          "PG-057 T003 V015 V016 V017 A007 role and assignment do not grant inbox",
          async () => {
            for (const actor of [client, admin, superadmin]) {
              const department = await prisma.department.create({
                data: { name: `QA role ${actor.role}`, headId: actor.id },
              })
              try {
                assert.equal((await get("/request-inbox", actor)).status, 403)
              } finally {
                await prisma.department.delete({ where: { id: department.id } })
              }
            }
            const employee = await prisma.employee.create({
              data: {
                fullName: "QA Assigned Employee",
                employeeId: "PG057-ASSIGNED",
                departmentId: design.id,
                userId: staff.id,
              },
            })
            try {
              await prisma.serviceRequest.update({
                where: { id: booking.id },
                data: { preferredSpecialistId: employee.id },
              })
              assert.equal((await get("/request-inbox", staff)).status, 403)
              assert.equal(
                (await get(`/request-inbox/${booking.id}`, staff)).status,
                403,
              )
            } finally {
              await prisma.serviceRequest.update({
                where: { id: booking.id },
                data: {
                  preferredSpecialistId: null,
                  updatedAt: booking.updatedAt,
                },
              })
              await prisma.employee.delete({ where: { id: employee.id } })
            }
          },
        )
        await check.test(
          "PG-057 T003 V012 V013 V019 A006 A009 A087 session boundaries",
          async () => {
            assert.equal(
              await prisma.employee.count({ where: { userId: head.id } }),
              0,
            )
            const session = await prisma.session.findFirstOrThrow({
              where: { userId: head.id },
            })
            await prisma.session.update({
              where: { id: session.id },
              data: { lastActiveAt: new Date(Date.now() - 360_000) },
            })
            const before = await prisma.session.findUniqueOrThrow({
              where: { id: session.id },
            })
            assert.equal((await get("/request-inbox")).status, 200)
            const after = await prisma.session.findUniqueOrThrow({
              where: { id: session.id },
            })
            assert.ok(
              (after.lastActiveAt?.getTime() ?? 0) >
                (before.lastActiveAt?.getTime() ?? 0),
            )
            assert.ok(
              JSON.stringify({ ...after, lastActiveAt: null }) ===
                JSON.stringify({ ...before, lastActiveAt: null }),
              "only session lastActiveAt changed",
            )
            const expired = await signAccessToken(
              head.id,
              session.id,
              new Date(Date.now() - 120_000),
            )
            const missing = await signAccessToken(
              head.id,
              "pg057-revoked-session",
              session.expiresAt,
            )
            for (const token of [expired.token, missing.token])
              assert.equal(
                (
                  await fetch(`${base}/request-inbox`, {
                    headers: { authorization: `Bearer ${token}` },
                  })
                ).status,
                401,
              )
          },
        )
      },
    )
    await t.test(
      "list and details are department scoped and use explicit safe fields",
      async (check) => {
        const response = await get("/request-inbox")
        assert.equal(response.status, 200)
        const list = (await response.json()) as {
          serviceRequests: {
            id: string
            referenceNumber: string | null
            client: object
          }[]
          total: number
          department: object
        }
        assert.equal(list.total, 2)
        assert.deepEqual(
          new Set(list.serviceRequests.map((item) => item.id)),
          new Set([booking.id, contested.id]),
        )
        assert.deepEqual(list.department, { id: design.id, name: "Design" })
        const overviewResponse = await get("/request-inbox/overview")
        assert.equal(overviewResponse.status, 200)
        const overview = (await overviewResponse.json()) as {
          department: object
          total: number
          statusCounts: Record<string, number>
          recentRequests: { id: string }[]
        }
        assert.deepEqual(overview.department, {
          id: design.id,
          name: "Design",
        })
        assert.equal(overview.total, 2)
        assert.equal(overview.statusCounts.SUBMITTED, 2)
        assert.deepEqual(
          new Set(overview.recentRequests.map((item) => item.id)),
          new Set([booking.id, contested.id]),
        )
        assert.equal(
          list.serviceRequests.find((item) => item.id === booking.id)
            ?.referenceNumber,
          booking.referenceNumber,
        )
        assert.equal(
          list.serviceRequests.find((item) => item.id === contested.id)
            ?.referenceNumber,
          null,
        )
        assert.deepEqual(Object.keys(list.serviceRequests[0]!.client).sort(), [
          "contactNumber",
          "email",
          "fullName",
        ])
        const detailsResponse = await get(`/request-inbox/${booking.id}`)
        assert.equal(detailsResponse.status, 200)
        const { serviceRequest: details } = (await detailsResponse.json()) as {
          serviceRequest: Record<string, unknown>
        }
        assert.equal(details.projectGoals, "Reach new customers")
        assert.equal(details.projectRequirements, "Five pages")
        assert.equal(details.additionalDetails, "Brand guidelines")
        assert.equal(details.referenceNumber, booking.referenceNumber)
        assert.equal("submissionKey" in details, false)
        assert.equal("quotedPrice" in details, false)
        for (const id of [foreignBooking.id, "missing"]) {
          assert.equal((await get(`/request-inbox/${id}`)).status, 404)
          assert.equal((await accept(id)).status, 404)
        }
        for (const query of [
          "page=0",
          "page=100001",
          "page=1.2",
          "search=" + "x".repeat(101),
          "view=COMPLETED",
          "view=pending&view=under-review",
          "search=a&search=b",
        ])
          assert.equal((await get(`/request-inbox?${query}`)).status, 400)
        assert.equal((await get("/request-inbox/bad.id")).status, 400)
        const search = (await (
          await get("/request-inbox?search=business")
        ).json()) as { total: number }
        assert.equal(search.total, 1)
        const referenceSearch = (await (
          await get("/request-inbox?search=sr-inbox-ref")
        ).json()) as { total: number; serviceRequests: { id: string }[] }
        assert.equal(referenceSearch.total, 1)
        assert.equal(referenceSearch.serviceRequests[0]?.id, booking.id)
        const foreignReferenceSearch = (await (
          await get("/request-inbox?search=SR-FOREIGN-REFERENCE")
        ).json()) as { total: number }
        assert.equal(foreignReferenceSearch.total, 0)
        const scoped = (await (
          await get(
            "/request-inbox?search=campaign&departmentId=" + marketing.id,
          )
        ).json()) as { total: number }
        assert.equal(scoped.total, 0)
        await check.test(
          "intake, waiting ages, and acceptance use the current department scope",
          async () => {
            const hour = 3_600_000
            const day = 24 * hour
            const today = new Date().setUTCHours(0, 0, 0, 0)
            const created = await prisma.serviceRequest.createManyAndReturn({
              data: [
                { daysAgo: 2 },
                { daysAgo: 10 },
                { daysAgo: 31 },
                { daysAgo: 4, delayHours: 2, acceptedDepartmentId: design.id },
                { daysAgo: 17, delayHours: 8, acceptedDepartmentId: design.id },
                { daysAgo: 5, delayHours: -1, acceptedDepartmentId: design.id },
                { daysAgo: 9, acceptedDepartmentId: design.id },
                {
                  daysAgo: 1,
                  delayHours: 13,
                  acceptedDepartmentId: marketing.id,
                },
              ].map(({ daysAgo, delayHours, acceptedDepartmentId }) => {
                const time = today + 12 * hour - daysAgo * day
                return {
                  clientId: client.id,
                  serviceId: shared.id,
                  title: `Analytics fixture ${daysAgo}`,
                  createdAt: new Date(time),
                  status: acceptedDepartmentId ? "UNDER_REVIEW" : "SUBMITTED",
                  acceptedDepartmentId,
                  acceptedAt:
                    delayHours === undefined
                      ? null
                      : new Date(time + delayHours * hour),
                }
              }),
            })
            try {
              const response = await get("/request-inbox/overview")
              assert.equal(response.status, 200)
              const result = (await response.json()) as {
                analytics: {
                  intake: { count: number }[]
                  aging: {
                    underDay: number
                    oneToTwoDays: number
                    threeOrMoreDays: number
                    oldest: {
                      id: string
                      createdAt: string
                      service: { name: string }
                    }
                  }
                  acceptance: { count: number; medianSeconds: number | null }
                }
              }
              const { intake, aging, acceptance } = result.analytics
              assert.deepEqual(
                intake.map(({ count }) => count),
                [0, 1, 2, 5],
              )
              assert.deepEqual(
                [aging.underDay, aging.oneToTwoDays, aging.threeOrMoreDays],
                [2, 1, 2],
              )
              assert.equal(
                aging.oldest.id,
                created.find((row) => row.title === "Analytics fixture 31")?.id,
              )
              assert.deepEqual(Object.keys(aging.oldest).sort(), [
                "createdAt",
                "id",
                "referenceNumber",
                "service",
              ])
              assert.deepEqual(acceptance, { count: 2, medianSeconds: 18_000 })
            } finally {
              await prisma.serviceRequest.deleteMany({
                where: { id: { in: created.map(({ id }) => id) } },
              })
            }
          },
        )
        await check.test(
          "PG-057 T004 V020 V022 V023 V026 department visibility transitions",
          async () => {
            const row = await inboxRequest("QA shared routing", {
              serviceId: shared.id,
              referenceNumber: "pg057-routing-boundary",
            })
            async function listing(actor: typeof head, expected: string[]) {
              const response = await get(
                "/request-inbox?view=all&search=pg057-routing-boundary",
                actor,
              )
              assert.equal(response.status, 200)
              const result = (await response.json()) as {
                total: number
                serviceRequests: { id: string }[]
              }
              assert.equal(result.total, expected.length)
              assert.deepEqual(
                result.serviceRequests.map(({ id }) => id),
                expected,
              )
            }
            try {
              await listing(head, [row.id])
              await listing(otherHead, [row.id])
              await prisma.serviceRequest.update({
                where: { id: row.id },
                data: {
                  acceptedDepartmentId: design.id,
                  status: "UNDER_REVIEW",
                },
              })
              await prisma.service.update({
                where: { id: shared.id },
                data: { departments: { disconnect: { id: design.id } } },
              })
              await listing(head, [row.id])
              await listing(otherHead, [])
              assert.equal(
                (await get(`/request-inbox/${row.id}`, head)).status,
                200,
              )
              assert.equal(
                (await get(`/request-inbox/${row.id}`, otherHead)).status,
                404,
              )
            } finally {
              await prisma.service.update({
                where: { id: shared.id },
                data: { departments: { connect: { id: design.id } } },
              })
              await prisma.serviceRequest.delete({ where: { id: row.id } })
            }
          },
        )
        await check.test(
          "PG-057 T004 T005 DTO allowlist and scoped search",
          async (lane) => {
            const keys = [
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
            ]
            for (const item of list.serviceRequests)
              assert.deepEqual(Object.keys(item).sort(), keys)
            assert.deepEqual(
              Object.keys(details).sort(),
              [
                ...keys,
                "projectGoals",
                "projectRequirements",
                "additionalDetails",
              ].sort(),
            )
            await lane.test(
              "V027 A015 service, package, name and email search",
              async () => {
                for (const [text, expected] of [
                  ["wEbSiTe", [booking.id]],
                  ["bUsInEsS", [booking.id]],
                  ["cLiEnT", [booking.id, contested.id]],
                  ["CLIENT@EXAMPLE.COM", [booking.id, contested.id]],
                ] as const) {
                  const response = await get(
                    `/request-inbox?search=${encodeURIComponent(text)}`,
                  )
                  assert.equal(response.status, 200)
                  const result = (await response.json()) as {
                    total: number
                    serviceRequests: { id: string }[]
                  }
                  assert.equal(result.total, expected.length)
                  assert.deepEqual(
                    new Set(result.serviceRequests.map(({ id }) => id)),
                    new Set(expected),
                  )
                }
              },
            )
            assert.deepEqual(
              await (await get(`/request-inbox/${foreignBooking.id}`)).json(),
              await (await get("/request-inbox/missing")).json(),
            )
            const punctuation = await inboxRequest("title-only-nonsense", {
              referenceNumber: "pg057-Q%_\\X",
            })
            try {
              for (const [variant, search, expected] of [
                ["V027-id", punctuation.id, [punctuation.id]],
                ["V027-reference", "q%_\\x", [punctuation.id]],
                ["V028-title", "title-only-nonsense", []],
                ["V029-percent", "%", [punctuation.id]],
                ["V029-underscore", "_", [punctuation.id]],
                ["V029-backslash", "\\", [punctuation.id]],
              ] as const) {
                await lane.test(variant, async () => {
                  const reply = await get(
                    `/request-inbox?search=${encodeURIComponent(search)}`,
                  )
                  assert.equal(reply.status, 200)
                  const body = (await reply.json()) as {
                    total: number
                    serviceRequests: { id: string }[]
                  }
                  assert.deepEqual(
                    body.serviceRequests.map(({ id }) => id),
                    expected,
                  )
                  assert.equal(body.total, expected.length)
                })
              }
            } finally {
              await prisma.serviceRequest.delete({
                where: { id: punctuation.id },
              })
            }
            assert.equal(
              (await get("/request-inbox/bad.id", staff)).status,
              403,
            )
          },
        )
      },
    )
    await t.test(
      "acceptance changes only the initial status and is visible to the booking client",
      async (check) => {
        const acceptedResponse = await accept(booking.id)
        assert.equal(acceptedResponse.status, 200)
        const accepted = (await acceptedResponse.json()) as {
          serviceRequest: { referenceNumber: string | null }
        }
        assert.equal(
          accepted.serviceRequest.referenceNumber,
          booking.referenceNumber,
        )
        const stored = await prisma.serviceRequest.findUniqueOrThrow({
          where: { id: booking.id },
        })
        assert.equal(stored.status, "UNDER_REVIEW")
        assert.equal(stored.clientId, client.id)
        assert.equal(stored.agreedPrice, null)
        await check.test(
          "PG-057 T007 V038 V040 V042 A024–A028 A091 A093 persisted effects",
          async () => {
            assert.equal(stored.acceptedDepartmentId, design.id)
            assert.equal(stored.acceptedById, head.id)
            assert.ok(stored.acceptedAt)
            const conversation =
              await prisma.requestConversation.findUniqueOrThrow({
                where: {
                  clientId_departmentId: {
                    clientId: client.id,
                    departmentId: design.id,
                  },
                },
              })
            assert.equal(stored.conversationId, conversation.id)
            const workflow = await prisma.requestWorkflow.findUniqueOrThrow({
              where: { requestId: booking.id },
            })
            assert.equal(workflow.state, "CONSULTATION")
            assert.equal(
              workflow.consultationRequired,
              service.requiresConsultation,
            )
            assert.equal(workflow.agreementRequired, service.requiresAgreement)
            assert.equal(workflow.paymentRequired, service.requiresPayment)
            assert.equal(
              workflow.quotationApprovalRequired,
              service.requiresQuotationApproval,
            )
            const events = await prisma.workflowEvent.findMany({
              where: { requestId: booking.id },
            })
            assert.equal(events.length, 1)
            assert.equal(events[0].actorId, head.id)
            assert.equal(events[0].type, "CONSULTATION_OPENED")
            const logs = await prisma.serviceOperationLog.findMany({
              where: { requestId: booking.id, event: "REQUEST_ACCEPTED" },
            })
            assert.equal(logs.length, 1)
            assert.equal(logs[0].actorId, head.id)
            const foreignStored = await prisma.serviceRequest.findUniqueOrThrow(
              { where: { id: foreignBooking.id } },
            )
            assert.deepEqual(foreignStored, foreignBooking)
            assert.equal(
              await prisma.invoice.count({ where: { requestId: booking.id } }),
              0,
            )
            assert.equal(
              await prisma.project.count({ where: { requestId: booking.id } }),
              0,
            )
          },
        )
        assert.equal((await accept(booking.id)).status, 409)
        const clientBooking = (await (
          await get(`/service-requests/${booking.id}`, client)
        ).json()) as { serviceRequest: { status: string } }
        assert.equal(clientBooking.serviceRequest.status, "UNDER_REVIEW")
        const reviewed = (await (
          await get("/request-inbox?view=under-review")
        ).json()) as { total: number }
        assert.equal(reviewed.total, 1)
        for (const status of [
          "CLOSED",
          "CANCELLED",
          "READY_FOR_QUOTATION",
        ] as const) {
          await prisma.serviceRequest.update({
            where: { id: booking.id },
            data: { status },
          })
          assert.equal((await accept(booking.id)).status, 409)
        }
      },
    )
    await t.test(
      "two department heads cannot both accept a shared request",
      async () => {
        const responses = await Promise.all([
          accept(contested.id),
          accept(contested.id, otherHead),
        ])
        assert.deepEqual(
          responses.map((response) => response.status).sort(),
          [200, 409],
        )
        assert.equal(
          (
            await prisma.serviceRequest.findUniqueOrThrow({
              where: { id: contested.id },
            })
          ).status,
          "UNDER_REVIEW",
        )
      },
    )
    await t.test(
      "head handoffs and role/account changes revoke access on the next request",
      async () => {
        await prisma.department.update({
          where: { id: design.id },
          data: { headId: staff.id },
        })
        assert.equal((await get("/request-inbox")).status, 403)
        assert.equal((await accept(booking.id)).status, 403)
        assert.equal((await get("/request-inbox", staff)).status, 200)
        await prisma.user.update({
          where: { id: staff.id },
          data: { role: "ADMIN" },
        })
        assert.equal((await get("/request-inbox", staff)).status, 403)
        await prisma.user.update({
          where: { id: staff.id },
          data: { role: "STAFF", isActive: false },
        })
        assert.equal((await get("/request-inbox", staff)).status, 401)
        await prisma.user.update({
          where: { id: staff.id },
          data: { isActive: true, accountDeletedAt: new Date() },
        })
        assert.equal((await get("/request-inbox", staff)).status, 401)
        await prisma.user.update({
          where: { id: staff.id },
          data: { accountDeletedAt: null },
        })
        await prisma.department.update({
          where: { id: design.id },
          data: { headId: head.id },
        })
      },
    )
    await t.test(
      "pagination is stable and scoped, including empty result pages",
      async () => {
        const createdAt = new Date("2026-10-01T00:00:00Z")
        for (let index = 0; index < 11; index++)
          await prisma.serviceRequest.create({
            data: {
              id: `page-${String(index).padStart(2, "0")}`,
              clientId: client.id,
              serviceId: service.id,
              title: "Page request",
              createdAt,
            },
          })
        const first = (await (
          await get("/request-inbox?search=page-&page=1")
        ).json()) as { total: number; serviceRequests: { id: string }[] }
        const second = (await (
          await get("/request-inbox?search=page-&page=2")
        ).json()) as { total: number; serviceRequests: { id: string }[] }
        assert.equal(first.total, 11)
        assert.deepEqual(
          first.serviceRequests.map((item) => item.id),
          Array.from(
            { length: 10 },
            (_, index) => `page-${String(index).padStart(2, "0")}`,
          ),
        )
        assert.deepEqual(
          second.serviceRequests.map((item) => item.id),
          ["page-10"],
        )
        const empty = (await (
          await get("/request-inbox?search=page-&page=3")
        ).json()) as { total: number; serviceRequests: unknown[] }
        assert.equal(empty.total, 11)
        assert.deepEqual(empty.serviceRequests, [])
      },
    )
    await t.test(
      "normalized SUBMITTED-only initial status works without a PENDING enum label",
      async () => {
        await database.exec(`
      ALTER TABLE "ServiceRequest" ALTER COLUMN "status" DROP DEFAULT;
      ALTER TYPE "ServiceRequestStatus" RENAME TO "LegacyInboxStatus";
      CREATE TYPE "ServiceRequestStatus" AS ENUM ('SUBMITTED', 'UNDER_REVIEW', 'CLOSED', 'CANCELLED', 'AWAITING_CLIENT_INFO', 'READY_FOR_QUOTATION');
      ALTER TABLE "ServiceRequest" ALTER COLUMN "status" TYPE "ServiceRequestStatus" USING (CASE "status"::text WHEN 'PENDING' THEN 'SUBMITTED' WHEN 'IN_PROGRESS' THEN 'UNDER_REVIEW' WHEN 'COMPLETED' THEN 'CLOSED' ELSE "status"::text END)::"ServiceRequestStatus";
      ALTER TABLE "ServiceRequest" ALTER COLUMN "status" SET DEFAULT 'SUBMITTED';
      DROP TYPE "LegacyInboxStatus";
    `)
        await database.exec(inboxMigration)
        assert.equal((await get("/request-inbox")).status, 200)
        assert.equal((await accept("page-00")).status, 200)
        assert.equal(
          (
            await prisma.serviceRequest.findUniqueOrThrow({
              where: { id: "page-00" },
            })
          ).status,
          "UNDER_REVIEW",
        )
      },
    )
    await t.test(
      "workload capacity is department scoped and validates weekly hours",
      async (workload) => {
        const employee = await prisma.employee.create({
          data: {
            employeeId: "WL-1",
            fullName: "Workload Staff",
            departmentId: design.id,
            userId: staff.id,
          },
        })
        const foreignEmployee = await prisma.employee.create({
          data: {
            employeeId: "WL-2",
            fullName: "Foreign Staff",
            departmentId: marketing.id,
          },
        })
        const onLeaveUser = await user("WorkloadOnLeave", "STAFF")
        const onLeaveEmployee = await prisma.employee.create({
          data: {
            employeeId: "WL-4",
            fullName: "On Leave Staff",
            departmentId: design.id,
            userId: onLeaveUser.id,
            status: "ON_LEAVE",
          },
        })
        const inactiveUser = await user("WorkloadInactive", "STAFF")
        const inactiveEmployee = await prisma.employee.create({
          data: {
            employeeId: "WL-5",
            fullName: "Inactive Staff",
            departmentId: design.id,
            userId: inactiveUser.id,
            status: "INACTIVE",
          },
        })
        const noAccountEmployee = await prisma.employee.create({
          data: {
            employeeId: "WL-6",
            fullName: "Staff Without Account",
            departmentId: design.id,
          },
        })
        const nonStaffEmployee = await prisma.employee.create({
          data: {
            employeeId: "WL-7",
            fullName: "Non-staff Account",
            departmentId: design.id,
            userId: client.id,
          },
        })
        const deletedUser = await user("WorkloadDeleted", "STAFF")
        await prisma.user.update({
          where: { id: deletedUser.id },
          data: { accountDeletedAt: new Date(), isActive: false },
        })
        const deletedAccountEmployee = await prisma.employee.create({
          data: {
            employeeId: "WL-8",
            fullName: "Deleted Account Staff",
            departmentId: design.id,
            userId: deletedUser.id,
          },
        })
        const inactiveAccountUser = await user("WorkloadDisabled", "STAFF")
        await prisma.user.update({
          where: { id: inactiveAccountUser.id },
          data: { isActive: false },
        })
        const inactiveAccountEmployee = await prisma.employee.create({
          data: {
            employeeId: "WL-9",
            fullName: "Disabled Account Staff",
            departmentId: design.id,
            userId: inactiveAccountUser.id,
          },
        })
        const save = (body: unknown, actor = head) =>
          fetch(base + "/workload/capacity", {
            method: "PUT",
            headers: { ...actor.headers, "content-type": "application/json" },
            body: JSON.stringify(body),
          })
        const input = {
          employeeId: employee.id,
          week: "2026-11-02",
          scheduledHours: 40,
          timeOffHours: 8,
        }
        assert.equal((await save(input)).status, 200)
        assert.equal(
          (await save({ ...input, employeeId: onLeaveEmployee.id })).status,
          200,
        )
        assert.equal(
          (await save({ ...input, employeeId: foreignEmployee.id })).status,
          404,
        )
        for (const employee of [
          noAccountEmployee,
          nonStaffEmployee,
          deletedAccountEmployee,
          inactiveAccountEmployee,
        ])
          assert.equal(
            (await save({ ...input, employeeId: employee.id })).status,
            404,
          )
        assert.equal((await save(input, admin)).status, 403)
        assert.equal((await save(input, superadmin)).status, 403)
        assert.equal((await save({ ...input, timeOffHours: 41 })).status, 400)
        assert.equal((await save({ ...input, scheduledHours: -1 })).status, 400)
        assert.equal((await save({ ...input, week: "2026-11-03" })).status, 400)
        const result = await get("/workload?week=2026-11-02")
        assert.equal(result.status, 200)
        const body = (await result.json()) as {
          staff: {
            id: string
            capacity: { scheduledHours: number; timeOffHours: number } | null
          }[]
        }
        assert.deepEqual(
          body.staff.map((member) => member.id).sort(),
          [employee.id, onLeaveEmployee.id, inactiveEmployee.id].sort(),
        )
        assert.equal(
          body.staff.find((member) => member.id === employee.id)?.capacity
            ?.timeOffHours,
          8,
        )
        assert.equal(
          (await get("/workload?week=2026-11-02", staff)).status,
          403,
        )
        const blocked = await fetch(base + "/workload/assignment", {
          method: "PUT",
          headers: { ...head.headers, "content-type": "application/json" },
          body: JSON.stringify({
            employeeId: employee.id,
            projectId: "not-authorized",
            weeklyHours: 10,
            week: input.week,
            endDate: "2026-11-08",
          }),
        })
        assert.equal(blocked.status, 409)
        const request = await prisma.serviceRequest.create({
          data: {
            clientId: client.id,
            serviceId: service.id,
            title: "Workload project",
            referenceNumber: "SR-WORKLOAD-001",
            acceptedDepartmentId: design.id,
            workflow: { create: { state: "READY_FOR_ACTIVATION" } },
          },
        })
        const project = await prisma.project.create({
          data: {
            clientId: client.id,
            name: "Workload project",
            requestId: request.id,
          },
        })
        const assign = (body: unknown, actor = head) =>
          fetch(base + "/workload/assignment", {
            method: "PUT",
            headers: { ...actor.headers, "content-type": "application/json" },
            body: JSON.stringify(body),
          })
        const available = await get("/workload?week=2026-11-02")
        const availableBody = (await available.json()) as {
          projects: {
            id: string
            request: { referenceNumber: string; service: { name: string } }
          }[]
        }
        assert.deepEqual(
          availableBody.projects.find((entry) => entry.id === project.id)
            ?.request,
          {
            referenceNumber: "SR-WORKLOAD-001",
            service: { name: service.name },
          },
        )
        const allocation = {
          employeeId: employee.id,
          projectId: project.id,
          weeklyHours: 26,
          week: input.week,
          endDate: "2026-11-08",
        }
        assert.equal(
          (await assign({ ...allocation, employeeId: onLeaveEmployee.id }))
            .status,
          409,
        )
        assert.equal(
          (await assign({ ...allocation, employeeId: inactiveEmployee.id }))
            .status,
          409,
        )
        for (const employee of [
          noAccountEmployee,
          nonStaffEmployee,
          deletedAccountEmployee,
          inactiveAccountEmployee,
        ])
          assert.equal(
            (await assign({ ...allocation, employeeId: employee.id })).status,
            409,
          )
        assert.equal((await assign(allocation)).status, 200)
        assert.equal(
          (await assign({ ...allocation, employeeId: foreignEmployee.id }))
            .status,
          409,
        )
        assert.equal((await assign(allocation, otherHead)).status, 409)
        const assignment = await prisma.projectStaff.findFirstOrThrow({
          where: { projectId: project.id },
        })
        assert.equal(assignment.weeklyHours, 26)
        const deletedAccountAssignment = await prisma.projectStaff.create({
          data: {
            projectId: project.id,
            employeeId: deletedAccountEmployee.id,
            weeklyHours: 12,
            allocationStart: new Date("2026-11-02T00:00:00Z"),
            allocationEnd: new Date("2026-11-08T00:00:00Z"),
            approvedById: head.id,
          },
        })
        const staleProjectResponse = await get("/workload?week=2026-11-02")
        const staleProjects = (await staleProjectResponse.json()) as {
          projects: {
            id: string
            staff: {
              id: string
              employeeId: string
              employeeName: string
              weeklyHours: number | null
              eligible: boolean
            }[]
          }[]
        }
        const staleAllocation = staleProjects.projects
          .find((entry) => entry.id === project.id)
          ?.staff.find((member) => member.id === deletedAccountAssignment.id)
        assert.deepEqual(staleAllocation, {
          id: deletedAccountAssignment.id,
          employeeId: deletedAccountEmployee.id,
          employeeName: deletedAccountEmployee.fullName,
          weeklyHours: 12,
          allocationStart: "2026-11-02T00:00:00.000Z",
          allocationEnd: "2026-11-08T00:00:00.000Z",
          eligible: false,
        })
        assert.equal(
          (
            await fetch(
              base + "/workload/assignment/" + deletedAccountAssignment.id,
              { method: "DELETE", headers: head.headers },
            )
          ).status,
          200,
        )
        const nextWeek = await get("/workload?week=2026-11-09")
        const nextBody = (await nextWeek.json()) as {
          staff: { assignments: unknown[] }[]
        }
        assert.equal(nextBody.staff[0]!.assignments.length, 0)
        const secondUser = await user("WorkloadSecond", "STAFF")
        const second = await prisma.employee.create({
          data: {
            employeeId: "WL-3",
            fullName: "Second staff",
            userId: secondUser.id,
            departmentId: design.id,
          },
        })
        await prisma.employee.update({
          where: { id: employee.id },
          data: { departmentId: marketing.id },
        })
        const transferredProjectResponse = await get(
          "/workload?week=2026-11-02",
        )
        const transferredProjects =
          (await transferredProjectResponse.json()) as {
            projects: {
              id: string
              staff: {
                id: string
                employeeId: string
                employeeName: string
                weeklyHours: number | null
                allocationStart: string | null
                allocationEnd: string | null
                eligible: boolean
              }[]
            }[]
            staff: { id: string }[]
          }
        const transferredAllocation = transferredProjects.projects
          .find((entry) => entry.id === project.id)
          ?.staff.find((member) => member.employeeId === employee.id)
        assert.deepEqual(transferredAllocation, {
          id: assignment.id,
          employeeId: employee.id,
          employeeName: employee.fullName,
          weeklyHours: 26,
          allocationStart: "2026-11-02T00:00:00.000Z",
          allocationEnd: "2026-11-08T00:00:00.000Z",
          eligible: false,
        })
        assert.equal(
          transferredProjects.staff.some((member) => member.id === employee.id),
          false,
        )
        assert.equal(
          (
            await assign({
              ...allocation,
              employeeId: second.id,
              previousEmployeeId: employee.id,
            })
          ).status,
          200,
        )
        assert.equal(
          await prisma.projectStaff.count({
            where: { projectId: project.id, employeeId: employee.id },
          }),
          0,
        )
        const replacement = await prisma.projectStaff.findFirstOrThrow({
          where: { projectId: project.id },
        })
        assert.equal(
          (
            await fetch(base + "/workload/assignment/" + replacement.id, {
              method: "DELETE",
              headers: otherHead.headers,
            })
          ).status,
          404,
        )
        assert.equal(
          (
            await fetch(base + "/workload/assignment/" + replacement.id, {
              method: "DELETE",
              headers: head.headers,
            })
          ).status,
          200,
        )
        await workload.test(
          "PG-063 T013 exact assignment scope and rejection equality",
          async (lane) => {
            const legal = { ...allocation, employeeId: second.id }
            const projectFor = async (
              label: string,
              acceptedDepartmentId: string,
              status: "PLANNED" | "ON_HOLD" | "COMPLETED",
              state: "PENDING_REVIEW" | "READY_FOR_ACTIVATION",
            ) => {
              const related = await prisma.serviceRequest.create({
                data: {
                  clientId: client.id,
                  serviceId: service.id,
                  title: label,
                  acceptedDepartmentId,
                  workflow: { create: { state } },
                },
              })
              return prisma.project.create({
                data: {
                  name: label,
                  clientId: client.id,
                  requestId: related.id,
                  status,
                },
              })
            }
            const pending = await projectFor(
              "PG063 pending",
              design.id,
              "PLANNED",
              "PENDING_REVIEW",
            )
            const foreign = await projectFor(
              "PG063 foreign",
              marketing.id,
              "PLANNED",
              "READY_FOR_ACTIVATION",
            )
            const hold = await projectFor(
              "PG063 hold",
              design.id,
              "ON_HOLD",
              "READY_FOR_ACTIVATION",
            )
            const terminal = await projectFor(
              "PG063 terminal",
              design.id,
              "COMPLETED",
              "READY_FOR_ACTIVATION",
            )
            for (const [id, input, status, error] of [
              [
                "V104",
                { ...legal, projectId: pending.id },
                409,
                "Service must be authorized before allocating staff",
              ],
              [
                "V105",
                { ...legal, projectId: foreign.id },
                409,
                "Service must be authorized before allocating staff",
              ],
              [
                "V106 on hold",
                { ...legal, projectId: hold.id },
                409,
                "Service must be authorized before allocating staff",
              ],
              [
                "V106 terminal",
                { ...legal, projectId: terminal.id },
                409,
                "Service must be authorized before allocating staff",
              ],
              [
                "V108",
                { ...legal, previousEmployeeId: employee.id },
                404,
                "Previous assignment was not found",
              ],
            ] as const) {
              await lane.test(id, async () => {
                const before = await pg057Snapshot(database)
                const response = await assign(input)
                assert.equal(response.status, status)
                assert.deepEqual(await response.json(), { error })
                assertPg057Unchanged(before, await pg057Snapshot(database))
              })
            }
            for (const invalid of [
              onLeaveEmployee,
              inactiveEmployee,
              foreignEmployee,
              noAccountEmployee,
              nonStaffEmployee,
              deletedAccountEmployee,
              inactiveAccountEmployee,
            ]) {
              await lane.test(`V107 ${invalid.employeeId}`, async () => {
                const before = await pg057Snapshot(database)
                const response = await assign({
                  ...legal,
                  employeeId: invalid.id,
                })
                assert.equal(response.status, 409)
                assert.deepEqual(await response.json(), {
                  error: "Choose active department staff with an active login",
                })
                assertPg057Unchanged(before, await pg057Snapshot(database))
              })
            }
            let savedId: string | undefined
            for (const [id, extras] of [
              ["V103", {}],
              ["V109", { previousEmployeeId: second.id, weeklyHours: 30 }],
              [
                "V110",
                { approvedById: otherHead.id, departmentId: marketing.id },
              ],
            ] as const) {
              await lane.test(id, async () => {
                const before = await pg057Snapshot(database)
                const response = await assign({ ...legal, ...extras })
                assert.equal(response.status, 200)
                assert.deepEqual(await response.json(), { saved: true })
                const row = await prisma.projectStaff.findUniqueOrThrow({
                  where: {
                    projectId_employeeId: {
                      projectId: project.id,
                      employeeId: second.id,
                    },
                  },
                })
                assert.equal(row.id, savedId ?? row.id)
                savedId = row.id
                assert.equal(
                  row.weeklyHours,
                  "weeklyHours" in extras
                    ? extras.weeklyHours
                    : legal.weeklyHours,
                )
                assert.equal(row.approvedById, head.id)
                const after = await pg057Snapshot(database)
                assert.deepEqual(
                  Object.keys(before).filter(
                    (key) =>
                      JSON.stringify(before[key]) !==
                      JSON.stringify(after[key]),
                  ),
                  [
                    "Employee",
                    "Project",
                    "ProjectStaff",
                    "ServiceOperationLog",
                    "WorkflowEvent",
                    "WorkflowNotification",
                  ],
                )
              })
            }
          },
        )
        await workload.test(
          "PG-063 T015 exact staffing effects and project access",
          async (lane) => {
            const headEmployee =
              (await prisma.employee.findUnique({
                where: { userId: head.id },
              })) ??
              (await prisma.employee.create({
                data: {
                  employeeId: "PG063-HEAD-ALLOC",
                  userId: head.id,
                  fullName: head.fullName!,
                  departmentId: design.id,
                },
              }))
            const path = `/projects/${project.id}`
            const projectMembership = (employeeId: string) =>
              prisma.projectStaff.findUnique({
                where: {
                  projectId_employeeId: { projectId: project.id, employeeId },
                },
              })
            const oldMemberBefore = await get(path, staff)
            assert.equal(oldMemberBefore.status, 404)
            await prisma.projectStaff.deleteMany({
              where: { projectId: project.id },
            })
            const allocations = [
              ["V121", second.id, undefined, [secondUser.id]],
              ["V122", second.id, second.id, [secondUser.id]],
              ["V123", headEmployee.id, employee.id, []],
              ["V124", second.id, employee.id, [secondUser.id]],
              ["V125", second.id, headEmployee.id, [secondUser.id]],
            ] as const
            for (const [
              id,
              employeeId,
              previousEmployeeId,
              recipients,
            ] of allocations) {
              await lane.test(id, async () => {
                if (previousEmployeeId === employee.id)
                  await prisma.projectStaff.create({
                    data: {
                      projectId: project.id,
                      employeeId: employee.id,
                      weeklyHours: 2,
                      approvedById: head.id,
                    },
                  })
                const previous = await projectMembership(employeeId)
                const before = await pg057Snapshot(database)
                const response = await assign({
                  ...allocation,
                  employeeId,
                  previousEmployeeId,
                  weeklyHours: 31,
                })
                assert.equal(response.status, 200)
                assert.deepEqual(await response.json(), { saved: true })
                const saved = await projectMembership(employeeId)
                assert.ok(saved)
                assert.equal(saved.id, previous?.id ?? saved.id)
                assert.equal(saved.weeklyHours, 31)
                assert.equal(saved.approvedById, head.id)
                if (previousEmployeeId && previousEmployeeId !== employeeId)
                  assert.equal(
                    await projectMembership(previousEmployeeId),
                    null,
                  )
                const log = await prisma.serviceOperationLog.findFirstOrThrow({
                  where: {
                    correlationId: response.headers.get("x-correlation-id")!,
                  },
                })
                assert.deepEqual(
                  [log.event, log.actorId, log.subjectId, log.requestId],
                  ["STAFF_ALLOCATED", head.id, project.id, request.id],
                )
                const related = await prisma.workflowEvent.findMany({
                  where: { requestId: request.id, type: "STAFFING_ALLOCATED" },
                  include: { notifications: true },
                })
                const prior = new Set(
                  before.WorkflowEvent.map(
                    (raw) => (JSON.parse(raw) as { id: string }).id,
                  ),
                )
                const added = related.filter(
                  ({ id: eventId }) => !prior.has(eventId),
                )
                assert.equal(added.length, 1)
                assert.deepEqual(
                  [added[0].actorId, added[0].entityId],
                  [head.id, project.id],
                )
                assert.deepEqual(
                  added[0].notifications.map(({ userId }) => userId),
                  recipients,
                )
                const after = await pg057Snapshot(database)
                const rowsExcept = (rows: string[], ids: string[]) =>
                  rows.filter(
                    (raw) =>
                      !ids.includes((JSON.parse(raw) as { id: string }).id),
                  )
                assert.deepEqual(
                  rowsExcept(after.WorkflowEvent, [added[0].id]),
                  before.WorkflowEvent,
                )
                assert.deepEqual(
                  rowsExcept(
                    after.WorkflowNotification,
                    added[0].notifications.map(({ id }) => id),
                  ),
                  before.WorkflowNotification,
                )
                assert.deepEqual(
                  rowsExcept(after.ServiceOperationLog, [log.id]),
                  before.ServiceOperationLog,
                )
                for (const [table, target] of [
                  ["Project", project.id],
                  ["Employee", employeeId],
                ] as const) {
                  const normalize = (rows: string[]) =>
                    rows.map((raw) => {
                      const row = JSON.parse(raw) as Record<string, unknown>
                      if (row.id === target) delete row.updatedAt
                      return row
                    })
                  assert.deepEqual(
                    normalize(after[table]),
                    normalize(before[table]),
                  )
                }
                assert.deepEqual(
                  Object.keys(before).filter(
                    (key) =>
                      JSON.stringify(before[key]) !==
                      JSON.stringify(after[key]),
                  ),
                  [
                    "Employee",
                    "Project",
                    "ProjectStaff",
                    "ServiceOperationLog",
                    "WorkflowEvent",
                    ...(recipients.length ? ["WorkflowNotification"] : []),
                  ],
                )
                const reader = employeeId === second.id ? secondUser : head
                assert.equal((await get(path, reader)).status, 200)
              })
            }
            await lane.test(
              "V126 remove and repeat without another audit",
              async () => {
                const row = await projectMembership(second.id)
                assert.ok(row)
                const remove = () =>
                  fetch(`${base}/workload/assignment/${row.id}`, {
                    method: "DELETE",
                    headers: head.headers,
                  })
                const before = await pg057Snapshot(database)
                const first = await remove()
                assert.equal(first.status, 200)
                assert.deepEqual(await first.json(), { saved: true })
                assert.equal(await projectMembership(second.id), null)
                const log = await prisma.serviceOperationLog.findFirstOrThrow({
                  where: {
                    correlationId: first.headers.get("x-correlation-id")!,
                  },
                })
                assert.deepEqual(
                  [log.event, log.actorId, log.subjectId],
                  ["STAFF_REMOVED", head.id, project.id],
                )
                const after = await pg057Snapshot(database)
                assert.deepEqual(
                  Object.keys(before).filter(
                    (key) =>
                      JSON.stringify(before[key]) !==
                      JSON.stringify(after[key]),
                  ),
                  ["ProjectStaff", "ServiceOperationLog"],
                )
                const repeat = await remove()
                assert.equal(repeat.status, 404)
                assert.deepEqual(await repeat.json(), {
                  error: "Assignment not found",
                })
                assert.equal((await get(path, secondUser)).status, 404)
                assertPg057Unchanged(after, await pg057Snapshot(database))
              },
            )
          },
        )
      },
    )
  },
)
