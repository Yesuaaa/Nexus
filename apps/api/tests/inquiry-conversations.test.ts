import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { checkMessageActions } from "./support/message-actions.js"
import { test } from "node:test"
import { issueSession } from "../src/features/auth/auth.service.js"
import type { Role } from "../src/generated/prisma/client.js"
import { applyMigrations, startPgliteApp } from "./support/pglite-app.js"

type Actor = { id: string; token: string }
type History = {
  id: string | null
  canSend: boolean
  hasResponders: boolean
  messages: { id: string; body: string; sender: { id: string } }[]
}

test(
  "service inquiries share one client thread across current department heads",
  { timeout: 120_000 },
  async (t) => {
    let notifyAccess: (() => void) | undefined
    let typing: ((senderId: string) => void) | undefined
    const { prisma, origin, db } = await startPgliteApp(t, {
      async migrate(database) {
        await database.exec(`
        CREATE SCHEMA realtime;
        CREATE TABLE realtime.test_broadcasts (payload jsonb, event text, topic text, private boolean);
        CREATE FUNCTION realtime.send(jsonb, text, text, boolean) RETURNS void LANGUAGE sql AS $$
          INSERT INTO realtime.test_broadcasts VALUES ($1, $2, $3, $4);
        $$;
      `)
        await applyMigrations(database)
      },
      app: {
        conversationRealtime: {
          async subscribeAccess(_userId, onChange) {
            notifyAccess = onChange
            return async () => {
              notifyAccess = undefined
            }
          },
          async subscribe(_id, _onChange, onStatus, topic, onTyping) {
            assert.equal(topic, "inquiry-conversation")
            typing = onTyping
            onStatus(true)
            return async () => {
              typing = undefined
            }
          },
        },
      },
    })
    async function account(fullName: string, role: Role): Promise<Actor> {
      const user = await prisma.user.create({
        data: {
          fullName,
          email: `${fullName.toLowerCase()}@inquiry.test`,
          role,
          passwordHash: "test-only",
        },
      })
      return { id: user.id, token: (await issueSession(user)).token }
    }
    const client = await account("Client", "USER")
    const otherClient = await account("Other", "USER")
    const designHead = await account("Design", "STAFF")
    const deliveryHead = await account("Delivery", "STAFF")
    const newHead = await account("Replacement", "STAFF")
    const admin = await account("Admin", "SUPERADMIN")
    const design = await prisma.department.create({
      data: { name: "Design", headId: designHead.id },
    })
    const delivery = await prisma.department.create({
      data: { name: "Delivery", headId: deliveryHead.id },
    })
    const service = await prisma.service.create({
      data: {
        name: "Website design",
        description: "Design inquiry",
        departments: { connect: [design, delivery].map(({ id }) => ({ id })) },
      },
    })
    const unassigned = await prisma.service.create({
      data: { name: "Unassigned", description: "Unassigned service" },
    })
    async function call(
      actor: Actor,
      path = "",
      method = "GET",
      body?: unknown,
    ) {
      return fetch(`${origin}/api/inquiry-conversations${path}`, {
        method,
        headers: {
          authorization: `Bearer ${actor.token}`,
          "content-type": "application/json",
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      })
    }
    async function history(actor: Actor, path: string) {
      const response = await call(actor, path)
      assert.equal(response.status, 200)
      return (await response.json()) as History
    }
    async function unread(actor: Actor) {
      const response = await call(actor, "/unread")
      assert.equal(response.status, 200)
      return ((await response.json()) as { unreadCount: number }).unreadCount
    }
    const servicePath = `/services/${service.id}`
    assert.equal((await history(client, servicePath)).id, null)
    assert.equal(await prisma.inquiryConversation.count(), 0)
    assert.equal((await call(designHead, servicePath)).status, 403)
    assert.equal((await call(admin)).status, 403)
    const noResponders = await history(client, `/services/${unassigned.id}`)
    assert.equal(noResponders.canSend, true)
    assert.equal(noResponders.hasResponders, false)
    const first = {
      body: "Do you provide design and delivery?",
      clientMessageId: randomUUID(),
      senderId: admin.id,
    }
    const attempts = await Promise.all(
      [first, first].map((input) =>
        call(client, `${servicePath}/messages`, "POST", input),
      ),
    )
    for (const response of attempts)
      assert.equal(response.status, 201, await response.clone().text())
    const { id, message } = (await attempts[0]!.json()) as {
      id: string
      message: History["messages"][number]
    }
    assert.equal(((await attempts[1]!.json()) as { id: string }).id, id)
    assert.equal(message.sender.id, client.id)
    assert.equal(await prisma.inquiryConversation.count(), 1)
    assert.equal(await prisma.inquiryMessage.count(), 1)
    assert.equal(await prisma.serviceRequest.count(), 0)
    assert.equal((await history(client, servicePath)).id, id)
    assert.deepEqual(await (await call(client, "/services")).json(), [
      { id: unassigned.id, name: unassigned.name },
    ])
    for (let index = 0; index < 31; index++) {
      const pagedService = await prisma.service.create({
        data: { name: `Pagination ${index}`, description: "Pagination" },
      })
      await prisma.inquiryConversation.create({
        data: {
          clientId: client.id,
          serviceId: pagedService.id,
          updatedAt: new Date(Date.now() - index * 1000),
        },
      })
    }
    const pageOne = (await (await call(client, "?q=Pagination")).json()) as {
      conversations: { id: string }[]
      nextCursor: string
    }
    assert.equal(pageOne.conversations.length, 30)
    await prisma.inquiryConversation.update({
      where: { id: pageOne.conversations[29]!.id },
      data: { updatedAt: new Date(Date.now() + 10000) },
    })
    const pageTwo = (await (
      await call(
        client,
        `?q=Pagination&before=${encodeURIComponent(pageOne.nextCursor)}`,
      )
    ).json()) as { conversations: { id: string }[] }
    assert.equal(pageTwo.conversations.length, 1)
    assert.ok(
      !pageOne.conversations.some(
        (row) => row.id === pageTwo.conversations[0]!.id,
      ),
    )
    const otherCatalog = (await (
      await call(otherClient, "/services")
    ).json()) as { id: string }[]
    assert.ok(otherCatalog.some((entry) => entry.id === service.id))
    assert.equal(
      (
        await call(client, `${servicePath}/messages`, "POST", {
          ...first,
          body: "Different text",
        })
      ).status,
      409,
    )
    const thread = `/${id}`
    assert.equal(
      (await call(otherClient, `${thread}/typing`, "POST")).status,
      404,
    )
    assert.equal((await call(client, `${thread}/typing`, "POST")).status, 204)
    for (const outsider of [otherClient, newHead]) {
      assert.equal((await call(outsider, thread)).status, 404)
      assert.equal(
        (await call(outsider, `${thread}/messages`, "POST", first)).status,
        404,
      )
      assert.equal(
        (
          await call(outsider, `${thread}/read`, "PATCH", {
            messageId: message.id,
          })
        ).status,
        404,
      )
      assert.equal((await call(outsider, `${thread}/events`)).status, 404)
      assert.equal(await unread(outsider), 0)
    }
    for (const head of [designHead, deliveryHead]) {
      assert.deepEqual(
        (await history(head, thread)).messages.map((entry) => entry.sender.id),
        [client.id],
      )
      assert.equal(await unread(head), 1)
    }
    assert.equal(
      (
        await call(designHead, `${thread}/read`, "PATCH", {
          messageId: message.id,
        })
      ).status,
      200,
    )
    assert.equal(await unread(designHead), 0)
    assert.equal(await unread(deliveryHead), 1)
    for (const [head, body] of [
      [designHead, "We handle design."],
      [deliveryHead, "We also handle delivery."],
    ] as const) {
      assert.equal(
        (
          await call(head, `${thread}/messages`, "POST", {
            body,
            clientMessageId: randomUUID(),
          })
        ).status,
        201,
      )
    }
    const shared = await history(client, servicePath)
    assert.deepEqual(
      shared.messages.map((entry) => entry.sender.id),
      [client.id, designHead.id, deliveryHead.id],
    )
    assert.equal(await unread(client), 2)
    assert.equal(
      (
        await call(client, `${thread}/read`, "PATCH", {
          messageId: shared.messages[1]!.id,
        })
      ).status,
      200,
    )
    assert.equal(await unread(client), 1)

    const secondClient = await call(
      otherClient,
      `${servicePath}/messages`,
      "POST",
      { body: "Private question", clientMessageId: randomUUID() },
    )
    assert.equal(secondClient.status, 201)
    const second = (await secondClient.json()) as {
      id: string
      message: { id: string }
    }
    assert.notEqual(second.id, id)
    assert.equal((await call(client, `/${second.id}`)).status, 404)
    assert.equal(
      (
        await call(client, `${thread}/read`, "PATCH", {
          messageId: second.message.id,
        })
      ).status,
      400,
    )
    const inbox = await call(designHead, "?q=Website")
    assert.equal(inbox.status, 200)
    assert.equal(
      ((await inbox.json()) as { conversations: unknown[] }).conversations
        .length,
      2,
    )

    const broadcasts = await db.query(
      "SELECT payload, private FROM realtime.test_broadcasts WHERE topic = $1 AND event = 'messages-changed'",
      [`inquiry-conversation:${id}`],
    )
    assert.deepEqual(
      broadcasts.rows,
      Array.from({ length: 3 }, () => ({ payload: {}, private: true })),
    )
    const typingBroadcast = await db.query(
      "SELECT payload, private FROM realtime.test_broadcasts WHERE topic = $1 AND event = 'typing'",
      [`inquiry-conversation:${id}`],
    )
    assert.deepEqual(typingBroadcast.rows, [
      { payload: { senderId: client.id }, private: true },
    ])
    const inboxBroadcasts = await db.query(
      "SELECT topic, payload, private FROM realtime.test_broadcasts WHERE topic LIKE 'inquiry-inbox:%'",
    )
    assert.deepEqual(
      new Set(
        inboxBroadcasts.rows.map((row) => (row as { topic: string }).topic),
      ),
      new Set(
        [client.id, otherClient.id, designHead.id, deliveryHead.id].map(
          (id) => `inquiry-inbox:${id}`,
        ),
      ),
    )
    assert.ok(
      inboxBroadcasts.rows.every((row) => {
        const event = row as { payload: unknown; private: boolean }
        return event.private && JSON.stringify(event.payload) === "{}"
      }),
    )
    assert.equal((await call(newHead, "/events")).status, 403)

    const retryOriginalResponse = await call(
      client,
      `${thread}/messages`,
      "POST",
      {
        body: "Retry original",
        clientMessageId: randomUUID(),
      },
    )
    const retryOriginal = (await retryOriginalResponse.json()) as {
      message: { id: string }
    }
    const retryInput = {
      body: "Reply safely",
      clientMessageId: randomUUID(),
      replyToId: retryOriginal.message.id,
    }
    const retryResponse = await call(
      deliveryHead,
      `${thread}/messages`,
      "POST",
      retryInput,
    )
    assert.equal(retryResponse.status, 201)
    const savedReply = (await retryResponse.json()) as {
      message: { id: string }
    }
    const savedReplyPath = `${thread}/messages/${savedReply.message.id}`
    await prisma.inquiryMessage.delete({
      where: { id: retryOriginal.message.id },
    })
    const retried = await call(
      deliveryHead,
      `${thread}/messages`,
      "POST",
      retryInput,
    )
    assert.equal(retried.status, 201)
    assert.equal(
      ((await retried.json()) as { message: { id: string } }).message.id,
      savedReply.message.id,
    )
    assert.equal(
      (
        await call(deliveryHead, `${thread}/messages`, "POST", {
          ...retryInput,
          replyToId: undefined,
        })
      ).status,
      409,
    )
    const editedBody = "Edited while the send was pending"
    assert.equal(
      (await call(deliveryHead, savedReplyPath, "PATCH", { body: editedBody }))
        .status,
      200,
    )
    const retryAfterEdit = await call(
      deliveryHead,
      `${thread}/messages`,
      "POST",
      retryInput,
    )
    assert.equal(retryAfterEdit.status, 201)
    const { message: editedReply } = (await retryAfterEdit.json()) as {
      message: { id: string; body: string }
    }
    assert.equal(editedReply.id, savedReply.message.id)
    assert.equal(editedReply.body, editedBody)
    assert.equal(
      (
        await call(deliveryHead, `${thread}/messages`, "POST", {
          ...retryInput,
          body: editedBody,
        })
      ).status,
      409,
    )
    assert.equal(
      (await call(deliveryHead, savedReplyPath, "DELETE")).status,
      200,
    )
    const retryAfterUnsend = await call(
      deliveryHead,
      `${thread}/messages`,
      "POST",
      retryInput,
    )
    assert.equal(retryAfterUnsend.status, 201)
    const { message: unsentReply } = (await retryAfterUnsend.json()) as {
      message: { id: string; body: null; deletedAt: string }
    }
    assert.equal(unsentReply.id, savedReply.message.id)
    assert.equal(unsentReply.body, null)
    assert.ok(unsentReply.deletedAt)
    await prisma.inquiryMessage.delete({ where: { id: savedReply.message.id } })

    const addedHead = await account("AddedHead", "STAFF")
    const addedDepartment = await prisma.department.create({
      data: { name: "New assignment", headId: addedHead.id },
    })
    await prisma.service.update({
      where: { id: service.id },
      data: { departments: { connect: { id: addedDepartment.id } } },
    })
    assert.equal((await history(addedHead, thread)).messages.length, 3)
    assert.deepEqual(
      (
        await db.query(
          "SELECT payload, private FROM realtime.test_broadcasts WHERE topic = $1",
          [`inquiry-inbox:${addedHead.id}`],
        )
      ).rows,
      [{ payload: {}, private: true }],
    )
    await prisma.service.update({
      where: { id: service.id },
      data: { departments: { disconnect: { id: addedDepartment.id } } },
    })

    assert.equal(
      (
        await call(designHead, `${thread}/messages`, "POST", {
          body: "Wrong inquiry",
          clientMessageId: randomUUID(),
          replyToId: second.message.id,
        })
      ).status,
      400,
    )
    const actionIds = await checkMessageActions(
      (path, method, body) => call(client, `${thread}${path}`, method, body),
      (path, method, body) =>
        call(deliveryHead, `${thread}${path}`, method, body),
      (id, ageMs) =>
        prisma.inquiryMessage.update({
          where: { id },
          data: { createdAt: new Date(Date.now() - ageMs) },
        }),
    )
    await prisma.inquiryMessage.deleteMany({ where: { id: { in: actionIds } } })

    const controller = new AbortController()
    try {
      const response = await fetch(
        `${origin}/api/inquiry-conversations${thread}/events`,
        {
          headers: { authorization: `Bearer ${designHead.token}` },
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(5000),
          ]),
        },
      )
      assert.equal(response.status, 200)
      assert.match(response.headers.get("content-type")!, /text\/event-stream/)
      const reader = response.body!.getReader()
      const initial = new TextDecoder().decode((await reader.read()).value)
      assert.match(initial, /event: connected/)
      typing?.(client.id)
      let updates = ""
      while (!updates.includes("event: typing"))
        updates += new TextDecoder().decode((await reader.read()).value)
      await prisma.department.update({
        where: { id: design.id },
        data: { headId: newHead.id },
      })
      assert.deepEqual(
        (
          await db.query(
            "SELECT payload, private FROM realtime.test_broadcasts WHERE topic = $1",
            [`conversation-access:${designHead.id}`],
          )
        ).rows,
        [{ payload: {}, private: true }],
      )
      assert.ok(notifyAccess)
      notifyAccess()
      while (!updates.includes("event: access-revoked")) {
        const chunk = await reader.read()
        if (chunk.done) break
        updates += new TextDecoder().decode(chunk.value)
      }
      assert.match(updates, /event: access-revoked/)
    } finally {
      controller.abort()
    }
    assert.equal((await call(designHead, thread)).status, 404)
    assert.equal((await history(newHead, thread)).messages.length, 3)
    await prisma.service.update({
      where: { id: service.id },
      data: { departments: { disconnect: { id: delivery.id } } },
    })
    assert.equal((await call(deliveryHead, thread)).status, 404)
    assert.equal(await unread(deliveryHead), 0)
    await prisma.service.update({
      where: { id: service.id },
      data: { isActive: false },
    })
    assert.equal((await history(client, servicePath)).canSend, false)
    assert.equal((await history(newHead, thread)).canSend, false)
    assert.equal(
      (
        await call(newHead, `${thread}/messages`, "POST", {
          body: "Late reply",
          clientMessageId: randomUUID(),
        })
      ).status,
      409,
    )
    assert.deepEqual(await (await call(client, "/services")).json(), [
      { id: unassigned.id, name: unassigned.name },
    ])
  },
)
