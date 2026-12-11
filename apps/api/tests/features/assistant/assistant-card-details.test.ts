/*
 * What an Atlas card carries besides the request: a readable title, the real
 * names behind ids, and its own wording when "Delete" would mislead. Also: a
 * slow model call must not leave the stream silent, because the web app's
 * proxy drops a response after 30 quiet seconds.
 */

import assert from "node:assert/strict"
import { once } from "node:events"
import { createServer, type ServerResponse } from "node:http"
import type { AddressInfo } from "node:net"
import { test } from "node:test"
import { Role } from "../../../src/generated/prisma/client.js"
import { issueSession } from "../../../src/features/auth/auth.service.js"
import { closeServer, startPgliteApp } from "../../support/pglite-app.js"

type Body = Record<string, unknown>

const message = (text: string) => ({
  type: "message",
  role: "assistant",
  content: [{ type: "output_text", text }],
})
const call = (name: string, args: Body) => ({
  type: "function_call",
  call_id: `call_${name}`,
  name,
  arguments: JSON.stringify(args),
})

test("Atlas cards and slow answers", { timeout: 120_000 }, async (t) => {
  let script: unknown[][] = []
  let hold: ((response: ServerResponse) => void) | null = null
  const reply = (response: ServerResponse, output: unknown[]) => {
    response.writeHead(200, { "content-type": "application/json" })
    response.end(JSON.stringify({ output }))
  }
  const fake = createServer((request, response) => {
    request.resume().on("end", () => {
      if (hold) hold(response)
      else reply(response, script.shift() ?? [message("Done.")])
    })
  })
  fake.listen(0, "127.0.0.1")
  await once(fake, "listening")
  t.after(() => closeServer(fake))
  const saved = {
    OPENAI_API_KEY: process.env.OPENAI_API_KEY,
    OPENAI_BASE_URL: process.env.OPENAI_BASE_URL,
  }
  t.after(() => {
    for (const [key, value] of Object.entries(saved))
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
  })
  process.env.OPENAI_API_KEY = "test-openai-key"
  process.env.OPENAI_BASE_URL = `http://127.0.0.1:${(fake.address() as AddressInfo).port}/v1`

  const { prisma, base } = await startPgliteApp(t)
  const user = (email: string, fullName: string, role: Role) =>
    prisma.user.create({
      data: { email, fullName, passwordHash: "test-only", role },
    })
  const admin = await user("cards-admin@example.test", "Cara Cards", Role.ADMIN)
  const { token } = await issueSession(admin)
  const ask = (accept: string) =>
    fetch(`${base}/assistant/chat`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        accept,
      },
      body: JSON.stringify({ messages: [{ role: "user", content: "Go" }] }),
    })
  const cards = async (...output: unknown[]) => {
    script = [output, [message("Ready. Confirm?")]]
    const response = await ask("application/json")
    assert.equal(response.status, 200)
    return ((await response.json()) as { actions: Body[] }).actions
  }

  await t.test(
    "a title keeps every letter and loses extra spaces",
    async () => {
      const [card] = await cards(
        call("create_department", {
          name: "Business \n  Sales  Success",
          code: null,
          description: null,
          color: null,
        }),
      )
      assert.equal(card?.title, 'Create department "Business Sales Success"')
      assert.equal(card?.names, undefined)
      assert.equal(card?.card, undefined)
    },
  )

  await t.test("ids come with the names behind them", async () => {
    const ana = await user("ana.cards@example.test", "Ana Cruz", Role.STAFF)
    const ben = await user("ben.cards@example.test", "Ben Santos", Role.STAFF)
    const department = await prisma.department.create({
      data: { name: "Design" },
    })
    const [card] = await cards(
      call("add_department_members", {
        departmentId: department.id,
        departmentName: "Design",
        userIds: [ana.id, ben.id],
      }),
    )
    assert.deepEqual(card?.names, { userIds: "Ana Cruz, Ben Santos" })
    assert.deepEqual((card?.body as Body).userIds, [ana.id, ben.id])
  })

  await t.test("a change that can be undone says so", async () => {
    const method = await prisma.billingPaymentMethod.create({
      data: { label: "GCash" },
    })
    const [card] = await cards(
      call("remove_payment_method", { methodId: method.id, label: "GCash" }),
    )
    assert.equal(card?.method, "DELETE")
    assert.deepEqual(card?.card, {
      button: "Remove",
      note: "You can add it again later.",
    })
  })

  await t.test("a slow model call keeps the stream alive", async (t) => {
    t.mock.timers.enable({ apis: ["setInterval"] })
    const asked = new Promise<ServerResponse>((resolve) => {
      hold = resolve
    })
    const response = ask("application/x-ndjson")
    const held = await asked
    t.mock.timers.tick(10_000)
    t.mock.timers.tick(10_000)
    reply(held, [message("Sorry for the wait.")])
    const text = await (await response).text()
    assert.equal(text.split("\n").filter((line) => !line).length, 3)
    const events = text
      .split("\n")
      .filter(Boolean)
      .map((line) => JSON.parse(line) as Body)
    assert.equal(events.at(-1)?.reply, "Sorry for the wait.")
  })
})
