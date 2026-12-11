import assert from "node:assert/strict"
import { test } from "node:test"
import {
  actionFields,
  actionOutcome,
  canRetry,
  failedState,
  historyFor,
  isSettled,
  readStreamLines,
} from "../src/features/assistant/model/transcript.ts"

const invoice = {
  id: "call_1",
  tool: "create_invoice_draft",
  title: "Create a draft invoice for Website",
  method: "POST",
  path: "/api/billing/invoices",
  body: {
    requestId: "req_1",
    projectId: null,
    notes: "First half",
    idempotencyKey: "9f1c",
  },
  names: { requestId: "Website (NX-001)" },
}

class ApiError extends Error {
  constructor(message, status) {
    super(message)
    this.status = status
  }
}

test("only a 4xx answer proves a confirmed change was refused", () => {
  assert.equal(failedState(new ApiError("Name already used", 409)), "failed")
  assert.equal(failedState(new ApiError("Not allowed", 403)), "failed")
  assert.equal(failedState(new ApiError("Bad gateway", 502)), "unknown")
  assert.equal(failedState(new TypeError("Failed to fetch")), "unknown")
  assert.equal(failedState(undefined), "unknown")
})

test("an unknown outcome is settled and tells Atlas not to prepare it again", () => {
  assert.equal(isSettled("unknown"), true)
  const result = actionOutcome(invoice, "unknown")
  assert.match(result, /not known whether this was saved/)
  assert.match(result, /Don't prepare it again/)
  assert.doesNotMatch(result, /failed|succeeded/)
  assert.deepEqual(
    historyFor([
      { kind: "action", id: "1", action: invoice, state: "unknown", result },
    ]),
    [{ role: "action", content: result }],
  )
})

test("only a change with a one-time key can be sent again", () => {
  assert.equal(canRetry(invoice), true)
  assert.equal(canRetry({ ...invoice, body: { clientMessageId: "m1" } }), true)
  assert.equal(canRetry({ ...invoice, body: { name: "Design" } }), false)
  // Here requestId names a service request; it is no one-time key.
  assert.equal(canRetry({ ...invoice, body: { requestId: "r1" } }), false)
  assert.equal(
    canRetry({
      ...invoice,
      path: "/api/payroll/runs/run_1/reconciliation/decisions",
      body: { requestId: "r1" },
    }),
    true,
  )
})

test("cards show names instead of ids and hide technical fields", () => {
  assert.deepEqual(actionFields(invoice), [
    ["Request", "Website (NX-001)"],
    ["Notes", "First half"],
  ])
  assert.deepEqual(
    actionFields({
      ...invoice,
      method: "POST",
      body: { userIds: ["u1", "u2"], version: 4, expectedVersion: 2 },
      names: { userIds: "Ana Cruz, Ben Santos" },
    }),
    [["Users", "Ana Cruz, Ben Santos"]],
  )
})

test("history stays under the server's request limit and keeps the newest message", () => {
  const entries = Array.from({ length: 40 }, (_, index) => ({
    kind: "message",
    id: String(index),
    role: "assistant",
    // Three bytes each, so 40 full messages would be about 480 KB.
    text: index === 39 ? "newest" : "₱".repeat(4000),
  }))
  const history = historyFor(entries)
  assert.equal(history.at(-1).content, "newest")
  assert.ok(history.length > 1)
  assert.ok(
    Buffer.byteLength(JSON.stringify({ messages: history })) < 128 * 1024,
  )
})

test("keep-alive blank lines in the stream are ignored", () => {
  assert.deepEqual(
    readStreamLines('\n\n{"type":"done","reply":"Hi","actions":[]}\n\n'),
    { events: [{ type: "done", reply: "Hi", actions: [] }], rest: "" },
  )
})
