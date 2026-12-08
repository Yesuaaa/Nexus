import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"

type Call = (path: string, method?: string, body?: unknown) => Promise<Response>
type Message = {
  id: string
  body: string | null
  editedAt: string | null
  deletedAt: string | null
  purgeAt: string | null
  replyTo: { id: string; body: string | null; deletedAt: string | null } | null
}

export async function checkMessageActions(
  owner: Call,
  peer: Call,
  expire: (id: string, ageMs: number) => Promise<unknown>,
) {
  async function post(
    call: Call,
    input: { body: string; clientMessageId: string; replyToId?: string },
  ) {
    const response = await call("/messages", "POST", input)
    assert.equal(response.status, 201, await response.clone().text())
    return ((await response.json()) as { message: Message }).message
  }
  const original = await post(owner, {
    body: "Original test message",
    clientMessageId: randomUUID(),
  })
  const input = {
    body: "A reply",
    clientMessageId: randomUUID(),
    replyToId: original.id,
  }
  const reply = await post(peer, input)
  assert.equal(reply.replyTo?.id, original.id)
  assert.equal((await post(peer, input)).id, reply.id)
  assert.equal(
    (await peer("/messages", "POST", { ...input, replyToId: undefined }))
      .status,
    409,
  )
  const path = `/messages/${original.id}`
  assert.equal((await peer(path, "DELETE")).status, 404)
  const edited = await owner(path, "PATCH", { body: "Corrected" })
  assert.equal(edited.status, 200)
  assert.ok(((await edited.json()) as { message: Message }).message.editedAt)
  const deleted = await owner(path, "DELETE")
  assert.equal(deleted.status, 200)
  const { message } = (await deleted.json()) as { message: Message }
  assert.equal(message.body, null)
  assert.ok(message.deletedAt)
  assert.ok(message.purgeAt)
  const refreshed = await peer(`/messages?ids=${reply.id}`)
  assert.equal(refreshed.status, 200)
  const { messages } = (await refreshed.json()) as { messages: Message[] }
  assert.equal(messages[0]?.replyTo?.body, null)
  assert.ok(messages[0]?.replyTo?.deletedAt)
  assert.equal(
    (
      await peer("/messages", "POST", {
        ...input,
        clientMessageId: randomUUID(),
      })
    ).status,
    400,
  )
  await expire(reply.id, 3 * 60_000)
  assert.equal((await peer(`/messages/${reply.id}`, "DELETE")).status, 409)
  assert.equal(
    (await peer(`/messages/${reply.id}`, "PATCH", { body: "Still editable" }))
      .status,
    200,
  )
  await expire(reply.id, 16 * 60_000)
  assert.equal(
    (await peer(`/messages/${reply.id}`, "PATCH", { body: "Too late" })).status,
    409,
  )
  assert.equal((await peer(`/messages/${reply.id}`, "DELETE")).status, 409)
  return [original.id, reply.id]
}
