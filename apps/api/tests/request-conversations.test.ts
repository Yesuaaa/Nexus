import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { test } from "node:test"
import { issueSession } from "../src/features/auth/auth.service.js"
import type { Role } from "../src/generated/prisma/client.js"
import { Prisma } from "../src/generated/prisma/client.js"
import { authRepository } from "../src/features/auth/auth.repository.js"
import { completeElapsedConversationMeetings } from "../src/features/request-conversations/request-conversations.service.js"
import {
  migrationNames,
  readMigration,
  startPgliteApp,
} from "./support/pglite-app.js"

const sharedConversationMigration =
  "20261102000000_shared_request_conversations"

test(
  "request conversations share chronology while booking workflows stay independent",
  { timeout: 120_000 },
  async (t) => {
    let notify: (() => void) | undefined
    let released = 0
    const { prisma, db, origin } = await startPgliteApp(t, {
      async migrate(db) {
        await db.exec(`CREATE SCHEMA realtime;
          CREATE TABLE realtime.test_broadcasts (payload jsonb, event text, topic text, private boolean);
          CREATE FUNCTION realtime.send(payload jsonb, event text, topic text, private boolean) RETURNS void LANGUAGE sql AS $$
            INSERT INTO realtime.test_broadcasts VALUES (payload, event, topic, private);
          $$;`)

        const names = await migrationNames()
        for (const name of names) {
          if (name >= sharedConversationMigration) continue
          await db.exec(await readMigration(name))
        }

        // Seed the pre-migration shape to verify that multiple historical request
        // threads consolidate without losing messages or booking associations.
        await db.exec(`
          INSERT INTO "User" ("id", "email", "fullName", "passwordHash", "role", "updatedAt") VALUES
            ('legacy-client', 'legacy-client@example.com', 'Legacy client', 'private', 'USER', CURRENT_TIMESTAMP),
            ('legacy-head', 'legacy-head@example.com', 'Legacy head', 'private', 'STAFF', CURRENT_TIMESTAMP);
          INSERT INTO "Department" ("id", "name", "headId", "updatedAt")
            VALUES ('legacy-department', 'Legacy design', 'legacy-head', CURRENT_TIMESTAMP);
          INSERT INTO "Service" ("id", "name", "description", "updatedAt")
            VALUES ('legacy-service', 'Legacy service', 'Historical service', CURRENT_TIMESTAMP);
          INSERT INTO "ServiceRequest" (
            "id", "clientId", "serviceId", "title", "status",
            "acceptedDepartmentId", "acceptedById", "acceptedAt", "updatedAt"
          ) VALUES
            ('legacy-booking-a', 'legacy-client', 'legacy-service', 'Legacy A', 'UNDER_REVIEW', 'legacy-department', 'legacy-head', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
            ('legacy-booking-b', 'legacy-client', 'legacy-service', 'Legacy B', 'UNDER_REVIEW', 'legacy-department', 'legacy-head', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
          INSERT INTO "ServiceRequestMessage" (
            "id", "requestId", "senderId", "clientMessageId", "body"
          ) VALUES (
            'legacy-message', 'legacy-booking-b', 'legacy-client',
            '00000000-0000-4000-8000-000000000001', 'Historical message'
          );
        `)
        await db.exec(await readMigration(sharedConversationMigration))

        for (const name of names.filter(
          (name) => name > sharedConversationMigration,
        ))
          await db.exec(await readMigration(name))
      },
      app: {
        conversationRealtime: {
          async subscribe(_id, onChange, onStatus) {
            notify = onChange
            onStatus(true)
            return async () => {
              released++
            }
          },
        },
      },
    })
    const base = `${origin}/api`

    const legacyConversation = await prisma.requestConversation.findUnique({
      where: {
        clientId_departmentId: {
          clientId: "legacy-client",
          departmentId: "legacy-department",
        },
      },
      include: { bookings: true, messages: true },
    })
    assert.ok(legacyConversation)
    assert.equal(legacyConversation.bookings.length, 2)
    assert.equal(legacyConversation.messages.length, 1)
    assert.equal(legacyConversation.messages[0]!.id, "legacy-message")
    assert.equal(legacyConversation.messages[0]!.requestId, "legacy-booking-b")

    async function user(name: string, role: Role) {
      const record = await prisma!.user.create({
        data: {
          email: `${name.toLowerCase()}@example.com`,
          fullName: name,
          passwordHash: "private",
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
    const foreignClient = await user("ForeignClient", "USER")
    const head = await user("Head", "STAFF")
    const otherHead = await user("OtherHead", "STAFF")
    const staff = await user("Staff", "STAFF")
    const admin = await user("Admin", "ADMIN")
    const design = await prisma.department.create({
      data: { name: "Design", headId: head.id },
    })
    const marketing = await prisma.department.create({
      data: { name: "Marketing", headId: otherHead.id },
    })
    const service = await prisma.service.create({
      data: {
        name: "Growth services",
        description: "Design and marketing",
        requiresAgreement: false,
        requiresPayment: false,
        departments: { connect: [{ id: design.id }, { id: marketing.id }] },
      },
    })
    const [bookingA, bookingB, bookingC] = await Promise.all(
      ["Website development", "SEO optimization", "Campaign strategy"].map(
        (title) =>
          prisma!.serviceRequest.create({
            data: { clientId: client.id, serviceId: service.id, title },
          }),
      ),
    )

    const accept = (id: string, actor = head) =>
      fetch(`${base}/request-inbox/${id}/accept`, {
        method: "POST",
        headers: actor.headers,
      })
    const list = (actor = client, suffix = "") =>
      fetch(`${base}/request-conversations${suffix}`, {
        headers: actor.headers,
      })
    const history = (id: string, actor = client, suffix = "") =>
      fetch(`${base}/request-conversations/${id}${suffix}`, {
        headers: actor.headers,
      })
    const send = (
      id: string,
      actor: typeof client | typeof head,
      body: string,
      bookingId?: string,
      clientMessageId = randomUUID(),
      replyToId?: string,
    ) =>
      fetch(`${base}/request-conversations/${id}/messages`, {
        method: "POST",
        headers: { ...actor.headers, "content-type": "application/json" },
        body: JSON.stringify({
          body,
          bookingId: bookingId ?? null,
          clientMessageId,
          replyToId,
        }),
      })

    await t.test(
      "malformed conversation identifiers are rejected before record lookup",
      async () => {
        const response = await history("invalid id", client)
        assert.equal(response.status, 400)
        assert.deepEqual(await response.json(), {
          error: "Invalid request id",
        })
      },
    )

    await t.test(
      "concurrent acceptance reuses one client-department conversation",
      async () => {
        const [acceptedA, acceptedB] = await Promise.all([
          accept(bookingA.id),
          accept(bookingB.id),
        ])
        assert.equal(acceptedA.status, 200)
        assert.equal(acceptedB.status, 200)
        assert.equal((await accept(bookingC.id, otherHead)).status, 200)

        const designConversations = await prisma!.requestConversation.findMany({
          where: { clientId: client.id, departmentId: design.id },
          include: { bookings: true },
        })
        assert.equal(designConversations.length, 1)
        assert.deepEqual(
          new Set(designConversations[0]!.bookings.map((row) => row.id)),
          new Set([bookingA.id, bookingB.id]),
        )
        assert.equal(
          await prisma!.requestConversation.count({
            where: { clientId: client.id },
          }),
          2,
        )

        const inbox = (await (await list()).json()) as {
          conversations: { id: string; bookings: { id: string }[] }[]
        }
        assert.equal(inbox.conversations.length, 2)
        assert.equal(
          inbox.conversations.find((row) => row.bookings.length === 2)?.bookings
            .length,
          2,
        )
      },
    )

    const designConversation =
      await prisma.requestConversation.findUniqueOrThrow({
        where: {
          clientId_departmentId: {
            clientId: client.id,
            departmentId: design.id,
          },
        },
      })

    await t.test(
      "temporary database failures return 503 without discarding the session",
      async (subtest) => {
        const failure = new Prisma.PrismaClientKnownRequestError(
          "Connection closed",
          {
            code: "P1017",
            clientVersion: Prisma.prismaVersion.client,
          },
        )
        subtest.mock.method(authRepository, "findSessionById", async () => {
          throw failure
        })
        const logs = subtest.mock.method(console, "error", () => {})
        const response = await fetch(`${base}/auth/me`, {
          headers: client.headers,
        })
        assert.equal(response.status, 503)
        assert.equal(response.headers.get("retry-after"), "2")
        assert.match(
          ((await response.json()) as { error: string }).error,
          /temporarily/,
        )
        assert.ok(
          logs.mock.calls.some((call) => {
            const [message, details] = call.arguments as [
              string,
              { endpoint: string; status: number },
            ]
            return (
              message === "API request failed" &&
              details.endpoint === "GET /api/auth/me" &&
              details.status === 503
            )
          }),
        )

        // Authentication for a whole router fails before any route matches.
        logs.mock.resetCalls()
        await fetch(`${base}/request-conversations/private-id?before=secret`, {
          headers: client.headers,
        })
        const failures = logs.mock.calls.filter(
          (call) => call.arguments[0] === "API request failed",
        )
        assert.deepEqual(
          failures.map(
            (call) => (call.arguments[1] as { endpoint: string }).endpoint,
          ),
          ["GET /api/request-conversations"],
        )
      },
    )

    await t.test(
      "streams stay alive during slow validation, queue changes, and revoke access on a heartbeat",
      { timeout: 25_000 },
      async (subtest) => {
        // Drive the keep-alive independently of the PostgreSQL pool's idle timer.
        subtest.mock.timers.enable({ apis: ["setInterval"] })
        const controller = new AbortController()
        subtest.after(() => controller.abort())
        const response = await fetch(
          `${base}/request-conversations/${designConversation.id}/events`,
          {
            headers: head.headers,
            signal: controller.signal,
          },
        )
        assert.equal(response.status, 200)
        const reader = response.body!.getReader()
        let received = ""
        const readUntil = async (ready: () => boolean) => {
          while (!ready()) {
            const next = await reader.read()
            assert.equal(next.done, false)
            received += new TextDecoder().decode(next.value)
          }
        }
        await readUntil(() => received.includes("event: messages-changed"))
        received = ""
        let unblock = () => {}
        const blocked = new Promise<void>((resolve) => {
          unblock = resolve
        })
        let markValidationStarted = () => {}
        const validationStarted = new Promise<void>((resolve) => {
          markValidationStarted = resolve
        })
        subtest.after(unblock)
        const originalMethod = prisma.session.findFirst
        const originalFind = originalMethod.bind(prisma.session)
        let checks = 0
        const restore = () => {
          Reflect.set(prisma.session, "findFirst", originalMethod)
        }
        subtest.after(restore)
        Reflect.set(
          prisma.session,
          "findFirst",
          async (...args: Parameters<typeof originalFind>) => {
            checks++
            markValidationStarted()
            await blocked
            return originalFind(...args)
          },
        )
        notify!()
        notify!()
        await validationStarted
        subtest.mock.timers.tick(10_000)
        await readUntil(() => received.includes(": keep-alive"))
        assert.equal(checks, 1)
        assert.equal(received.includes("event: messages-changed"), false)
        unblock()
        await readUntil(
          () => (received.match(/event: messages-changed/g) ?? []).length === 2,
        )
        assert.equal(checks, 2)
        restore()

        await prisma.department.update({
          where: { id: design.id },
          data: { headId: null },
        })
        try {
          subtest.mock.timers.tick(5_000)
          await readUntil(() => received.includes("event: access-revoked"))
          assert.equal((await reader.read()).done, true)
          assert.equal(released, 1)
        } finally {
          await prisma.department.update({
            where: { id: design.id },
            data: { headId: head.id },
          })
          await reader.cancel()
        }
      },
    )

    await t.test(
      "a temporary stream failure ends cleanly and asks the client to reconnect",
      async (subtest) => {
        const controller = new AbortController()
        subtest.after(() => controller.abort())
        const response = await fetch(
          `${base}/request-conversations/${designConversation.id}/events`,
          {
            headers: head.headers,
            signal: controller.signal,
          },
        )
        assert.equal(response.status, 200)
        const original = prisma.session.findFirst
        subtest.after(() => {
          Reflect.set(prisma.session, "findFirst", original)
        })
        subtest.mock.method(console, "error", () => {})
        Reflect.set(prisma.session, "findFirst", async () => {
          throw new Prisma.PrismaClientKnownRequestError("Connection closed", {
            code: "P1017",
            clientVersion: Prisma.prismaVersion.client,
          })
        })
        notify!()
        const events = await response.text()
        assert.match(events, /event: reconnecting/)
        assert.doesNotMatch(events, /event: access-revoked/)
        assert.equal(released, 2)
      },
    )

    await t.test(
      "general and booking-specific messages share one chronological history",
      async () => {
        const generalMessageId = randomUUID()
        assert.equal(
          (
            await send(
              designConversation.id,
              head,
              "General update",
              undefined,
              generalMessageId,
            )
          ).status,
          201,
        )
        const retry = await send(
          bookingB.id,
          head,
          "General update",
          undefined,
          generalMessageId,
        )
        assert.equal(retry.status, 201)
        assert.equal(
          ((await retry.json()) as { message: { booking: unknown } }).message
            .booking,
          null,
        )
        assert.equal(
          (
            await send(
              designConversation.id,
              client,
              "SEO requirements attached",
              bookingB.id,
            )
          ).status,
          201,
        )
        const response = await history(bookingB.id)
        assert.equal(response.status, 200)
        const payload = (await response.json()) as {
          selectedBookingId: string
          conversation: { id: string; bookingCount: number }
          messages: {
            body: string
            booking: { id: string; serviceName: string } | null
          }[]
        }
        assert.equal(payload.conversation.id, designConversation.id)
        assert.equal(payload.conversation.bookingCount, 2)
        assert.equal(payload.selectedBookingId, bookingB.id)
        assert.deepEqual(
          payload.messages.map((message) => message.body),
          ["General update", "SEO requirements attached"],
        )
        assert.equal(payload.messages[0]!.booking, null)
        assert.equal(payload.messages[1]!.booking?.id, bookingB.id)
        assert.equal(
          (
            await send(
              designConversation.id,
              client,
              "Forged association",
              bookingC.id,
            )
          ).status,
          400,
        )
      },
    )

    await t.test(
      "a workflow action changes only its selected booking",
      async () => {
        const workflowA = await prisma!.requestWorkflow.findUniqueOrThrow({
          where: { requestId: bookingA.id },
        })
        const workflowB = await prisma!.requestWorkflow.findUniqueOrThrow({
          where: { requestId: bookingB.id },
        })
        assert.equal(workflowA.state, "CONSULTATION")
        assert.equal(workflowB.state, "CONSULTATION")
        const action = await fetch(
          `${base}/request-workflows/${bookingB.id}/actions`,
          {
            method: "POST",
            headers: { ...head.headers, "content-type": "application/json" },
            body: JSON.stringify({
              type: "PREPARE_QUOTATION",
              actionId: randomUUID(),
              expectedVersion: workflowB.version,
            }),
          },
        )
        assert.equal(action.status, 200)
        const [afterA, afterB] = await Promise.all([
          prisma!.requestWorkflow.findUniqueOrThrow({
            where: { requestId: bookingA.id },
          }),
          prisma!.requestWorkflow.findUniqueOrThrow({
            where: { requestId: bookingB.id },
          }),
        ])
        assert.equal(afterA.state, "CONSULTATION")
        assert.equal(afterA.version, workflowA.version)
        assert.equal(afterB.state, "QUOTATION_PENDING")
        assert.equal(afterB.version, workflowB.version + 1)
      },
    )

    await t.test(
      "access and unread state belong to the shared conversation",
      async () => {
        for (const actor of [foreignClient, otherHead, staff, admin]) {
          assert.equal(
            (await history(designConversation.id, actor)).status,
            404,
          )
        }
        const beforeRead = (await (await list(client)).json()) as {
          conversations: { id: string; unreadCount: number }[]
        }
        assert.equal(
          beforeRead.conversations.find(
            (row) => row.id === designConversation.id,
          )?.unreadCount,
          1,
        )
        const read = await fetch(
          `${base}/request-conversations/${bookingA.id}/read`,
          { method: "PATCH", headers: client.headers },
        )
        assert.equal(read.status, 200)
        const readPayload = (await read.json()) as {
          conversationId: string
          conversationUnreadCount: number
        }
        assert.equal(readPayload.conversationId, designConversation.id)
        assert.equal(readPayload.conversationUnreadCount, 0)
      },
    )

    await t.test(
      "meetings belong to the conversation with optional multiple services and strict participant access",
      async () => {
        const input = {
          startsAt: new Date(Date.now() + 86_400_000).toISOString(),
          endsAt: new Date(Date.now() + 88_200_000).toISOString(),
          location: "https://meet.example.com/shared",
          notes: "General catch-up",
          bookingIds: [] as string[],
          clientActionId: randomUUID(),
        }
        const invite = (data: typeof input, actor = head) =>
          fetch(
            `${base}/request-conversations/${designConversation.id}/meetings`,
            {
              method: "POST",
              headers: { ...actor.headers, "content-type": "application/json" },
              body: JSON.stringify(data),
            },
          )
        const action = (meetingId: string, data: object, actor = head) =>
          fetch(
            `${base}/request-conversations/${designConversation.id}/meetings/${meetingId}`,
            {
              method: "PATCH",
              headers: { ...actor.headers, "content-type": "application/json" },
              body: JSON.stringify(data),
            },
          )
        const workflowsBefore = await prisma.requestWorkflow.findMany({
          where: { requestId: { in: [bookingA.id, bookingB.id] } },
          orderBy: { requestId: "asc" },
        })
        const created = await invite(input)
        assert.equal(created.status, 201)
        const { meeting } = (await created.json()) as {
          meeting: {
            id: string
            bookings: unknown[]
            version: number
            senderId: string | null
          }
        }
        assert.equal(meeting.senderId, head.id)
        assert.deepEqual(meeting.bookings, [])
        assert.equal((await invite(input)).status, 201)
        assert.equal(await prisma.conversationMeeting.count(), 1)
        assert.equal(
          (await invite({ ...input, bookingIds: [bookingA.id] })).status,
          409,
        )
        assert.equal(
          (await invite({ ...input, clientActionId: randomUUID() }, client))
            .status,
          403,
        )
        for (const actor of [staff, admin, foreignClient, otherHead])
          assert.equal(
            (await invite({ ...input, clientActionId: randomUUID() }, actor))
              .status,
            404,
          )
        assert.equal(
          (
            await invite({
              ...input,
              clientActionId: randomUUID(),
              bookingIds: [bookingC.id],
            })
          ).status,
          400,
        )
        assert.equal(
          (
            await invite({
              ...input,
              clientActionId: randomUUID(),
              startsAt: "not-a-date",
            })
          ).status,
          400,
        )
        for (const location of [
          "http://meet.example.com/shared",
          "https://meet.example.com@other.example.com/shared",
        ]) {
          const refused = await invite({
            ...input,
            clientActionId: randomUUID(),
            location,
          })
          assert.equal(refused.status, 400, location)
          assert.match(await refused.text(), /starts with https:\/\//)
          assert.equal(
            (
              await action(meeting.id, {
                type: "RESCHEDULE",
                expectedVersion: 0,
                startsAt: input.startsAt,
                endsAt: input.endsAt,
                location,
              })
            ).status,
            400,
            location,
          )
        }
        assert.equal(
          (await action(meeting.id, { type: "COMPLETE", expectedVersion: 0 }))
            .status,
          409,
        )
        assert.equal(
          (
            await action(
              meeting.id,
              { type: "CANCEL", expectedVersion: 0 },
              client,
            )
          ).status,
          403,
        )
        assert.equal(
          (
            await action(
              meeting.id,
              { type: "CANCEL", expectedVersion: 0 },
              staff,
            )
          ).status,
          404,
        )
        assert.equal(
          (await action("unknown", { type: "CANCEL", expectedVersion: 0 }))
            .status,
          404,
        )
        assert.equal(
          (
            await action(
              meeting.id,
              {
                type: "REQUEST_RESCHEDULE",
                expectedVersion: 0,
                startsAt: input.startsAt,
                note: "Can we meet later?",
              },
              client,
            )
          ).status,
          200,
        )
        assert.equal(
          (
            await action(meeting.id, {
              type: "KEEP_SCHEDULE",
              expectedVersion: 0,
            })
          ).status,
          409,
        )
        assert.equal(
          (
            await action(meeting.id, {
              type: "KEEP_SCHEDULE",
              expectedVersion: 1,
            })
          ).status,
          200,
        )
        assert.equal(
          (
            await action(meeting.id, {
              type: "RESCHEDULE",
              expectedVersion: 2,
              startsAt: input.startsAt,
              endsAt: input.endsAt,
              location: "Office",
            })
          ).status,
          200,
        )
        assert.equal(
          (await action(meeting.id, { type: "CANCEL", expectedVersion: 3 }))
            .status,
          200,
        )
        const after = await prisma.requestWorkflow.findMany({
          where: { requestId: { in: [bookingA.id, bookingB.id] } },
          orderBy: { requestId: "asc" },
        })
        assert.deepEqual(after, workflowsBefore)
        const sharedHistory = (await (await history(bookingB.id)).json()) as {
          meetings: { id: string; status: string }[]
        }
        assert.deepEqual(
          sharedHistory.meetings.map((item) => [item.id, item.status]),
          [[meeting.id, "CANCELLED"]],
        )
        const broadcasts = await db.query<{ count: number }>(
          `SELECT count(*)::int AS count FROM realtime.test_broadcasts WHERE topic = 'request-conversation:${designConversation.id}'`,
        )
        assert.ok(broadcasts.rows[0]!.count >= 5)
      },
    )

    await t.test(
      "appointments cannot overlap for either clients or department heads",
      async () => {
        const otherConversation =
          await prisma.requestConversation.findUniqueOrThrow({
            where: {
              clientId_departmentId: {
                clientId: client.id,
                departmentId: marketing.id,
              },
            },
          })
        const start = Date.now() + 7 * 86_400_000
        const slot = (minutes: number) => ({
          startsAt: new Date(start + minutes * 60_000).toISOString(),
          endsAt: new Date(start + (minutes + 30) * 60_000).toISOString(),
          location: "Office",
        })
        const meetings = `${base}/request-conversations/${designConversation.id}/meetings`
        const otherMeetings = `${base}/request-conversations/${otherConversation.id}/meetings`
        const workflow = `${base}/request-workflows/${bookingC.id}/actions`
        const send = (
          url: string,
          actor: typeof head,
          body: object,
          method = "POST",
        ) =>
          fetch(url, {
            method,
            headers: { ...actor.headers, "content-type": "application/json" },
            body: JSON.stringify(body),
          })
        const meeting = (minutes: number) => ({
          ...slot(minutes),
          clientActionId: randomUUID(),
          bookingIds: [],
          notes: "",
        })
        const workflowState = await prisma.requestWorkflow.findUniqueOrThrow({
          where: { requestId: bookingC.id },
        })
        const consultation = (minutes: number) => ({
          ...slot(minutes),
          actionId: randomUUID(),
          expectedVersion: workflowState.version,
          type: "SCHEDULE_CONSULTATION",
          notes: "",
        })

        const invite = meeting(0)
        const [first, second] = await Promise.all([
          send(meetings, head, invite),
          send(otherMeetings, otherHead, meeting(0)),
        ])
        assert.deepEqual([first.status, second.status].sort(), [201, 409])
        const rejected = first.ok ? second : first
        assert.match(
          await rejected.text(),
          /client already has an appointment/i,
        )
        const appointment = (await (first.ok ? first : second).json()) as {
          meeting: { id: string; version: number }
        }
        const appointmentUrl = `${first.ok ? meetings : otherMeetings}/${appointment.meeting.id}`
        const appointmentHead = first.ok ? head : otherHead
        const conflict = await send(workflow, otherHead, consultation(15))
        assert.equal(conflict.status, 409)
        assert.match(
          await conflict.text(),
          /client already has an appointment/i,
        )
        const adjacent = await send(workflow, otherHead, consultation(30))
        assert.equal(adjacent.status, 200, await adjacent.clone().text())

        const reschedule = await send(
          appointmentUrl,
          appointmentHead,
          {
            ...slot(45),
            type: "RESCHEDULE",
            expectedVersion: appointment.meeting.version,
          },
          "PATCH",
        )
        assert.equal(reschedule.status, 409)
        assert.match(
          await reschedule.text(),
          /client already has an appointment/i,
        )
        const unchanged = await prisma.conversationMeeting.findUniqueOrThrow({
          where: { id: appointment.meeting.id },
        })
        assert.equal(unchanged.startsAt.toISOString(), invite.startsAt)

        const foreignBooking = await prisma.serviceRequest.create({
          data: {
            clientId: foreignClient.id,
            serviceId: service.id,
            title: "Another client's appointment",
          },
        })
        assert.equal((await accept(foreignBooking.id, otherHead)).status, 200)
        const foreignConversation =
          await prisma.requestConversation.findUniqueOrThrow({
            where: {
              clientId_departmentId: {
                clientId: foreignClient.id,
                departmentId: marketing.id,
              },
            },
          })
        const foreignMeetings = `${base}/request-conversations/${foreignConversation.id}/meetings`
        const [oneClient, anotherClient] = await Promise.all([
          send(otherMeetings, otherHead, meeting(120)),
          send(foreignMeetings, otherHead, meeting(120)),
        ])
        assert.deepEqual(
          [oneClient.status, anotherClient.status].sort(),
          [201, 409],
        )
        const headConflict = oneClient.ok ? anotherClient : oneClient
        assert.match(
          await headConflict.text(),
          /you already have an appointment/i,
        )

        const foreignInvite = await send(
          foreignMeetings,
          otherHead,
          meeting(180),
        )
        assert.equal(
          foreignInvite.status,
          201,
          await foreignInvite.clone().text(),
        )
        const { meeting: foreignAppointment } =
          (await foreignInvite.json()) as {
            meeting: { id: string; version: number }
          }
        const headReschedule = await send(
          `${foreignMeetings}/${foreignAppointment.id}`,
          otherHead,
          {
            ...slot(45),
            type: "RESCHEDULE",
            expectedVersion: foreignAppointment.version,
          },
          "PATCH",
        )
        assert.equal(headReschedule.status, 409)
        assert.match(
          await headReschedule.text(),
          /you already have an appointment/i,
        )

        const headConsultation = await send(workflow, otherHead, {
          ...consultation(195),
          expectedVersion: workflowState.version + 1,
        })
        assert.equal(headConsultation.status, 409)
        assert.match(
          await headConsultation.text(),
          /you already have an appointment/i,
        )
      },
    )

    await t.test(
      "ended bookings reject new meetings but keep idempotent retries of saved invitations",
      async (meetingTest) => {
        const booking = await prisma.serviceRequest.create({
          data: {
            clientId: client.id,
            serviceId: bookingA.serviceId,
            title: "Booking that ends during meeting setup",
            conversationId: designConversation.id,
            status: "UNDER_REVIEW",
          },
        })
        const now = Date.now()
        const input = {
          startsAt: new Date(now + 60_000).toISOString(),
          endsAt: new Date(now + 1_860_000).toISOString(),
          location: "Office",
          notes: "Initial meeting",
          bookingIds: [booking.id],
          clientActionId: randomUUID(),
        }
        const invite = (data: typeof input) =>
          fetch(
            `${base}/request-conversations/${designConversation.id}/meetings`,
            {
              method: "POST",
              headers: { ...head.headers, "content-type": "application/json" },
              body: JSON.stringify(data),
            },
          )
        try {
          const created = await invite(input)
          assert.equal(created.status, 201, await created.clone().text())
          const original = await created.json()
          await prisma.serviceRequest.update({
            where: { id: booking.id },
            data: { status: "CANCELLED" },
          })
          const retry = await invite(input)
          assert.equal(retry.status, 201, await retry.clone().text())
          assert.deepEqual(await retry.json(), original)
          const rescheduled = new Date(now + 7_200_000)
          await prisma.conversationMeeting.update({
            where: {
              conversationId_clientActionId: {
                conversationId: designConversation.id,
                clientActionId: input.clientActionId,
              },
            },
            data: { startsAt: rescheduled, endsAt: new Date(now + 9_000_000) },
          })
          meetingTest.mock.method(Date, "now", () => now + 90_000)
          const elapsedRetry = await invite(input)
          assert.equal(
            elapsedRetry.status,
            201,
            await elapsedRetry.clone().text(),
          )
          const saved = (await elapsedRetry.json()) as {
            meeting: { startsAt: string }
          }
          assert.equal(saved.meeting.startsAt, rescheduled.toISOString())
          assert.equal(
            (await invite({ ...input, notes: "Different invitation" })).status,
            409,
          )
          const refused = await invite({
            ...input,
            clientActionId: randomUUID(),
          })
          assert.equal(refused.status, 400)
          meetingTest.mock.restoreAll()
          assert.equal(
            await prisma.conversationMeetingBooking.count({
              where: { bookingId: booking.id },
            }),
            1,
          )
        } finally {
          await prisma.conversationMeeting.deleteMany({
            where: {
              conversationId: designConversation.id,
              clientActionId: input.clientActionId,
            },
          })
          await prisma.serviceRequest.delete({ where: { id: booking.id } })
        }
      },
    )

    await t.test(
      "one completed meeting satisfies consultation only for its explicitly related services",
      async () => {
        await prisma.requestWorkflow.updateMany({
          where: { requestId: { in: [bookingA.id, bookingB.id] } },
          data: { consultationRequired: true },
        })
        const invite = await fetch(
          `${base}/request-conversations/${designConversation.id}/meetings`,
          {
            method: "POST",
            headers: { ...head.headers, "content-type": "application/json" },
            body: JSON.stringify({
              clientActionId: randomUUID(),
              startsAt: new Date(Date.now() + 86_400_000).toISOString(),
              endsAt: new Date(Date.now() + 88_200_000).toISOString(),
              location: "Office",
              notes: "Website and SEO",
              bookingIds: [bookingA.id, bookingB.id],
            }),
          },
        )
        assert.equal(invite.status, 201)
        const { meeting } = (await invite.json()) as {
          meeting: { id: string; bookings: { booking: { id: string } }[] }
        }
        assert.deepEqual(
          new Set(meeting.bookings.map((link) => link.booking.id)),
          new Set([bookingA.id, bookingB.id]),
        )
        const before = await prisma.requestWorkflow.findMany({
          where: { requestId: { in: [bookingA.id, bookingB.id] } },
        })
        await prisma.conversationMeeting.update({
          where: { id: meeting.id },
          data: {
            startsAt: new Date(Date.now() - 3_600_000),
            endsAt: new Date(Date.now() - 1_800_000),
          },
        })
        const elapsedHistory = (await (
          await history(designConversation.id, head)
        ).json()) as { meetings: { id: string; status: string }[] }
        assert.equal(
          elapsedHistory.meetings.find((item) => item.id === meeting.id)
            ?.status,
          "COMPLETED",
        )
        const blockedAction = await fetch(
          `${base}/request-conversations/${designConversation.id}/meetings/${meeting.id}`,
          {
            method: "PATCH",
            headers: { ...head.headers, "content-type": "application/json" },
            body: JSON.stringify({ type: "CANCEL", expectedVersion: 0 }),
          },
        )
        assert.equal(blockedAction.status, 409)
        const immediateSnapshot = await fetch(
          `${base}/request-workflows/${bookingA.id}`,
          { headers: client.headers },
        )
        assert.equal(
          (
            (await immediateSnapshot.json()) as {
              consultationComplete: boolean
            }
          ).consultationComplete,
          true,
        )
        const cancelledBefore = await prisma.conversationMeeting.findMany({
          where: { status: "CANCELLED" },
          select: { id: true, version: true },
        })
        await completeElapsedConversationMeetings()
        await completeElapsedConversationMeetings()
        for (const prior of cancelledBefore) {
          const cancelled = await prisma.conversationMeeting.findUniqueOrThrow({
            where: { id: prior.id },
          })
          assert.equal(cancelled.status, "CANCELLED")
          assert.equal(cancelled.version, prior.version)
        }
        const completed = await prisma.conversationMeeting.findUniqueOrThrow({
          where: { id: meeting.id },
        })
        assert.equal(completed.status, "COMPLETED")
        assert.equal(completed.version, 1)
        for (const originalWorkflow of before) {
          const workflow = await prisma.requestWorkflow.findUniqueOrThrow({
            where: { requestId: originalWorkflow.requestId },
          })
          assert.equal(workflow.state, originalWorkflow.state)
          assert.equal(workflow.version, originalWorkflow.version)
          const snapshot = await fetch(
            `${base}/request-workflows/${originalWorkflow.requestId}`,
            { headers: client.headers },
          )
          assert.equal(
            ((await snapshot.json()) as { consultationComplete: boolean })
              .consultationComplete,
            true,
          )
        }
        const unrelated = await fetch(
          `${base}/request-workflows/${bookingC.id}`,
          { headers: client.headers },
        )
        assert.equal(
          ((await unrelated.json()) as { consultationComplete: boolean })
            .consultationComplete,
          false,
        )
        const workflowA = await prisma.requestWorkflow.findUniqueOrThrow({
          where: { requestId: bookingA.id },
        })
        const quote = await fetch(
          `${base}/request-workflows/${bookingA.id}/actions`,
          {
            method: "POST",
            headers: { ...head.headers, "content-type": "application/json" },
            body: JSON.stringify({
              type: "PREPARE_QUOTATION",
              expectedVersion: workflowA.version,
              actionId: randomUUID(),
            }),
          },
        )
        assert.equal(quote.status, 200)
      },
    )

    await t.test(
      "the conversation archives when its last booking ends and reopens on acceptance",
      async () => {
        await prisma!.serviceRequest.update({
          where: { id: bookingA.id },
          data: { status: "CLOSED" },
        })
        const activeWithOne = (await (await list()).json()) as {
          conversations: { id: string }[]
        }
        assert.ok(
          activeWithOne.conversations.some(
            (row) => row.id === designConversation.id,
          ),
        )
        await prisma!.serviceRequest.update({
          where: { id: bookingB.id },
          data: { status: "CONCLUDED" },
        })
        const id = designConversation.id
        for (const actor of [client, head]) {
          for (const view of ["active", "archived"]) {
            const response = await list(actor, `?view=${view}`)
            assert.equal(response.status, 200)
            const inbox = (await response.json()) as {
              conversations: { id: string; status: string }[]
            }
            assert.equal(
              inbox.conversations.find((row) => row.id === id)?.status,
              view === "archived" ? "ARCHIVED" : undefined,
            )
          }
          const response = await history(id, actor)
          assert.equal(response.status, 200)
          const sharedHistory = (await response.json()) as {
            archived: boolean
            canSend: boolean
            conversation: { status: string }
            messages: unknown[]
          }
          assert.equal(sharedHistory.archived, true)
          assert.equal(sharedHistory.canSend, false)
          assert.equal(sharedHistory.conversation.status, "ARCHIVED")
          assert.equal(sharedHistory.messages.length, 2)
          const sent = await send(id, actor, "This chat is closed")
          assert.equal(sent.status, 409)
          assert.match(await sent.text(), /there are no active bookings/)
        }
        assert.equal((await history(id, foreignClient)).status, 404)
        const savedMessage =
          await prisma.serviceRequestMessage.findFirstOrThrow({
            where: { conversationId: id, senderId: client.id },
          })
        for (const method of ["PATCH", "DELETE"]) {
          const response = await fetch(
            `${base}/request-conversations/${id}/messages/${savedMessage.id}`,
            {
              method,
              headers: {
                ...client.headers,
                "content-type": "application/json",
              },
              body:
                method === "PATCH"
                  ? JSON.stringify({ body: "Edited" })
                  : undefined,
            },
          )
          assert.equal(response.status, 409)
          assert.match(await response.text(), /there are no active bookings/)
        }
        const meeting = await fetch(
          `${base}/request-conversations/${id}/meetings`,
          {
            method: "POST",
            headers: { ...head.headers, "content-type": "application/json" },
            body: JSON.stringify({
              startsAt: new Date(Date.now() + 60_000).toISOString(),
              endsAt: new Date(Date.now() + 1_860_000).toISOString(),
              location: "Office",
              notes: "General meeting",
              bookingIds: [],
              clientActionId: randomUUID(),
            }),
          },
        )
        assert.equal(meeting.status, 409)
        const hidden = await fetch(`${base}/request-conversations/${id}`, {
          method: "DELETE",
          headers: client.headers,
        })
        assert.ok(hidden.ok, await hidden.text())
        assert.equal((await history(id, client)).status, 404)

        const newBooking = await prisma.serviceRequest.create({
          data: {
            clientId: client.id,
            serviceId: service.id,
            title: "A new booking",
          },
        })
        assert.equal((await accept(newBooking.id)).status, 200)
        const response = await history(newBooking.id)
        assert.equal(response.status, 200)
        const reopened = (await response.json()) as {
          archived: boolean
          canSend: boolean
          conversation: { id: string }
          messages: unknown[]
        }
        assert.equal(reopened.conversation.id, id)
        assert.equal(reopened.archived, false)
        assert.equal(reopened.canSend, true)
        assert.equal(reopened.messages.length, 2)

        // Hiding the old thread must not hide it again after it was reopened.
        const setStatus = (status: "CLOSED" | "UNDER_REVIEW") =>
          prisma.serviceRequest.update({
            where: { id: newBooking.id },
            data: { status },
          })
        await setStatus("CLOSED")
        assert.equal((await history(id, client)).status, 200)
        await setStatus("UNDER_REVIEW")
      },
    )

    await t.test(
      "service reads stop at the shown message and only senders can change recent messages",
      async () => {
        const id = designConversation.id
        const add = async (
          actor: typeof client | typeof head,
          body: string,
        ) => {
          const response = await send(id, actor, body)
          assert.equal(response.status, 201)
          return ((await response.json()) as { message: { id: string } })
            .message.id
        }
        const shown = await add(head, "Shown reply")
        const pending = await add(head, "Reply still in flight")
        const sentAt = new Date()
        await prisma.serviceRequestMessage.updateMany({
          where: { id: { in: [shown, pending] } },
          data: { createdAt: sentAt },
        })
        const [first, second] = [shown, pending].sort()
        const read = async (messageId: string) => {
          const response = await fetch(
            `${base}/request-conversations/${id}/read`,
            {
              method: "PATCH",
              headers: {
                ...client.headers,
                "content-type": "application/json",
              },
              body: JSON.stringify({ messageId }),
            },
          )
          assert.equal(response.status, 200)
          return (
            (await response.json()) as { conversationUnreadCount: number }
          ).conversationUnreadCount
        }
        assert.equal(await read(first!), 1)
        assert.equal(await read(second!), 0)
        assert.equal(await read(first!), 0)
        const own = await add(client, "Client message")
        const change = (messageId: string, method: "PATCH" | "DELETE") =>
          fetch(`${base}/request-conversations/${id}/messages/${messageId}`, {
            method,
            headers: { ...client.headers, "content-type": "application/json" },
            body:
              method === "PATCH"
                ? JSON.stringify({ body: "Edited text" })
                : undefined,
          })
        assert.equal((await change(first!, "DELETE")).status, 404)
        assert.equal((await change(own, "PATCH")).status, 200)
        await prisma.serviceRequestMessage.update({
          where: { id: own },
          data: { createdAt: new Date(Date.now() - 3 * 60_000) },
        })
        assert.equal((await change(own, "DELETE")).status, 409)
        assert.equal((await change(own, "PATCH")).status, 200)
        await prisma.serviceRequestMessage.update({
          where: { id: own },
          data: { createdAt: new Date(Date.now() - 16 * 60_000) },
        })
        assert.equal((await change(own, "PATCH")).status, 409)
        assert.equal((await change(own, "DELETE")).status, 409)
        await prisma.serviceRequestMessage.update({
          where: { id: own },
          data: { createdAt: sentAt },
        })
        assert.equal((await change(own, "DELETE")).status, 200)
        const batch = await history(id, client, `/messages?ids=${own},${first}`)
        assert.equal(batch.status, 200)
        const { messages } = (await batch.json()) as {
          messages: {
            id: string
            body: string | null
            deletedAt: string | null
          }[]
        }
        const deleted = messages.find((message) => message.id === own)
        assert.equal(deleted?.body, null)
        assert.ok(deleted?.deletedAt)
      },
    )

    await t.test(
      "replies persist and only reference available messages in the same conversation",
      async () => {
        type ReplyMessage = {
          id: string
          replyTo: {
            id: string
            body: string | null
            deletedAt: string | null
            sender: { id: string; fullName: string }
          } | null
        }
        const id = designConversation.id
        const originalResponse = await send(
          id,
          client,
          "Can we discuss the design?",
        )
        assert.equal(originalResponse.status, 201)
        const { message: original } = (await originalResponse.json()) as {
          message: { id: string }
        }
        const nonce = randomUUID()
        const reply = (target: string) =>
          send(id, head, "Yes, let's discuss it.", undefined, nonce, target)
        assert.equal((await reply("legacy-message")).status, 400)
        const response = await reply(original.id)
        assert.equal(response.status, 201)
        const saved = (await response.json()) as { message: ReplyMessage }
        assert.deepEqual(saved.message.replyTo, {
          id: original.id,
          body: "Can we discuss the design?",
          deletedAt: null,
          sender: { id: client.id, fullName: client.fullName },
        })
        assert.deepEqual(await (await reply(original.id)).json(), saved)
        assert.equal((await reply("legacy-message")).status, 409)
        const deletion = await fetch(
          `${base}/request-conversations/${id}/messages/${original.id}`,
          {
            method: "DELETE",
            headers: client.headers,
          },
        )
        assert.equal(deletion.status, 200)
        const batch = await history(
          id,
          client,
          `/messages?ids=${saved.message.id}`,
        )
        assert.equal(batch.status, 200)
        const { messages } = (await batch.json()) as {
          messages: ReplyMessage[]
        }
        assert.equal(messages[0]?.replyTo?.body, null)
        assert.ok(messages[0]?.replyTo?.deletedAt)
        assert.equal(
          (
            await send(
              id,
              head,
              "Too late",
              undefined,
              randomUUID(),
              original.id,
            )
          ).status,
          400,
        )
        await prisma.serviceRequestMessage.delete({
          where: { id: original.id },
        })
        const afterPurge = await history(
          id,
          client,
          `/messages?ids=${saved.message.id}`,
        )
        assert.equal(afterPurge.status, 200)
        const purged = (await afterPurge.json()) as { messages: ReplyMessage[] }
        assert.equal(purged.messages[0]?.replyTo, null)
      },
    )

    const rls = await db.query<{ table: string; enabled: boolean }>(`
      SELECT relname AS table, relrowsecurity AS enabled
      FROM pg_class
      WHERE relname IN ('RequestConversation', 'RequestConversationDeletion', 'ServiceRequestMessage', 'ConversationMeeting', 'ConversationMeetingBooking')
      ORDER BY relname
    `)
    assert.equal(rls.rows.length, 5)
    assert.ok(rls.rows.every((row) => row.enabled))
  },
)
