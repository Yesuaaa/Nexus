import assert from "node:assert/strict"
import { test } from "node:test"
import {
  createExpense,
  deleteExpense,
} from "../../../src/features/billing/billing-expenses.js"

test("expense deletion requires a nonnegative integer reviewed version", async () => {
  for (const version of [undefined, null, "0", -1, 1.5, Infinity, {}]) {
    await assert.rejects(deleteExpense("expense-1", "admin-1", version), {
      status: 400,
      message: "Invalid expense version",
    })
  }
})

test("expense creation rejects missing and invalid submission keys before touching the database", async () => {
  for (const idempotencyKey of [undefined, null, "not-a-key", 42]) {
    await assert.rejects(createExpense("admin-1", { idempotencyKey }), {
      status: 400,
      message: "Invalid expense submission key",
    })
  }
})
