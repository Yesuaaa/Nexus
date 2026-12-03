import assert from "node:assert/strict"
import { test } from "node:test"
import { readPublicService } from "../src/features/public-services/api/public-service-detail.server.ts"

test("server-side service reads forward the visitor's address to the API", async (t) => {
  const calls = []
  t.mock.method(globalThis, "fetch", async (url, init) => {
    calls.push({ url, headers: init.headers })
    return new Response(JSON.stringify({ service: { id: "svc" } }), {
      status: 200,
    })
  })
  assert.deepEqual(await readPublicService("svc", "203.0.113.7"), {
    status: "available",
    service: { id: "svc" },
  })
  await readPublicService("svc", null)
  assert.deepEqual(calls[0].headers, { "x-forwarded-for": "203.0.113.7" })
  assert.deepEqual(calls[1].headers, {})
  assert.match(calls[0].url, /\/api\/public\/services\/svc$/)
})
