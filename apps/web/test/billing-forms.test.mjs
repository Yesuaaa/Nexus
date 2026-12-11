import assert from "node:assert/strict"
import { test } from "node:test"
import { ApiError } from "../src/features/auth/api/auth-api.ts"
import {
  forgetAccountSubmissions,
  submissionRefused,
} from "../src/features/billing/model/expense-submission.ts"
import { money } from "../src/features/billing/model/format.ts"
import { keepTyped } from "../src/features/billing/model/stale-save.ts"
import { moneyInputError } from "../src/lib/money-input.ts"

const refused = (status, code, firstAttempt = true) =>
  submissionRefused(new ApiError("Refused", status, code), firstAttempt)

test("the billing form reopens only when the server certainly created nothing", () => {
  for (const status of [400, 413, 422]) {
    assert.equal(refused(status), true)
    assert.equal(refused(status, undefined, false), true)
  }
  for (const code of ["REQUEST_CLOSED", "REPLACEMENT_UNAVAILABLE"])
    assert.equal(refused(409, code, false), true)
  // Answered before the key is looked up, so a retry may follow a created one.
  for (const status of [403, 404]) {
    assert.equal(refused(status), true)
    assert.equal(refused(status, undefined, false), false)
  }
  // Key conflicts, changed sessions, rate limits, timeouts and lost responses.
  for (const status of [401, 408, 409, 429, 500, 502, 504])
    assert.equal(refused(status), false, String(status))
  assert.equal(submissionRefused(new TypeError("Failed to fetch"), true), false)
})

test("a stale form keeps what was typed and takes the latest for the rest", () => {
  const opened = { terms: "Net 30", days: "30", items: [{ price: "1.00" }] }
  const typed = { ...opened, terms: "Net 15" }
  const latest = { terms: "Net 60", days: "7", items: [{ price: "2.00" }] }
  assert.deepEqual(keepTyped(typed, opened, latest), {
    terms: "Net 15",
    days: "7",
    items: [{ price: "2.00" }],
  })
})

test("refund amounts read as negative pesos", () => {
  assert.equal(money("-500"), "-₱500.00")
  assert.equal(money("12500.5"), "₱12,500.50")
  assert.equal(money("0.00"), "₱0.00")
})

test("money errors name the field only where it has its own name", () => {
  assert.equal(moneyInputError("", true), "Amount is required.")
  assert.equal(moneyInputError("0", true), "Amount must be greater than zero.")
  assert.equal(moneyInputError("", true, "Base rate"), "Base rate is required.")
})

test("signing out removes only that account's waiting submissions", async (t) => {
  const entries = new Map(
    [
      "ana",
      "invoice:ana",
      "vendor-payment:ana:bill-1",
      "vendor-payment:ana:bill-2",
      "ana-maria",
      "invoice:ben",
      "vendor-payment:ben:bill-1",
    ].map((key) => [key, {}]),
  )
  const store = {
    delete(range) {
      for (const key of entries.keys())
        if (
          typeof range === "string"
            ? key === range
            : key >= range.lower && key <= range.upper
        )
          entries.delete(key)
    },
  }
  const database = {
    close() {},
    transaction() {
      const transaction = { objectStore: () => store }
      queueMicrotask(() => transaction.oncomplete())
      return transaction
    },
  }
  t.after(() => {
    delete globalThis.indexedDB
    delete globalThis.IDBKeyRange
  })
  globalThis.IDBKeyRange = { bound: (lower, upper) => ({ lower, upper }) }
  globalThis.indexedDB = {
    open() {
      const request = { result: database }
      queueMicrotask(() => request.onsuccess())
      return request
    },
  }
  await forgetAccountSubmissions("ana")
  assert.deepEqual(
    [...entries.keys()],
    ["ana-maria", "invoice:ben", "vendor-payment:ben:bill-1"],
  )

  // A browser that blocks storage must not stop the sign-out.
  globalThis.indexedDB = {
    open() {
      throw new Error("Blocked")
    },
  }
  await forgetAccountSubmissions("ben")
})
