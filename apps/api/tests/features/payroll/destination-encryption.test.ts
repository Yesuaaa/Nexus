import assert from "node:assert/strict"
import { test } from "node:test"
import {
  decryptPayrollDestination,
  encryptPayrollDestination,
} from "../../../src/features/payroll/payroll-destination-encryption.js"

test("payroll destination encryption binds ciphertext to its owner and record", (t) => {
  const previous = process.env.PAYROLL_DESTINATION_ENCRYPTION_KEY
  t.after(() => {
    if (previous === undefined)
      delete process.env.PAYROLL_DESTINATION_ENCRYPTION_KEY
    else process.env.PAYROLL_DESTINATION_ENCRYPTION_KEY = previous
  })
  process.env.PAYROLL_DESTINATION_ENCRYPTION_KEY = "01".repeat(32)
  const first = encryptPayrollDestination(
    "synthetic-account",
    "employee-1",
    "destination-1",
  )
  const second = encryptPayrollDestination(
    "synthetic-account",
    "employee-1",
    "destination-1",
  )
  assert.notEqual(first.nonce, second.nonce)
  assert.notEqual(first.ciphertext, "synthetic-account")
  assert.equal(
    decryptPayrollDestination(first, "employee-1", "destination-1"),
    "synthetic-account",
  )
  assert.throws(() =>
    decryptPayrollDestination(first, "employee-2", "destination-1"),
  )
  assert.throws(() =>
    decryptPayrollDestination(first, "employee-1", "destination-2"),
  )
  process.env.PAYROLL_DESTINATION_ENCRYPTION_KEY = "02".repeat(32)
  assert.throws(() =>
    decryptPayrollDestination(first, "employee-1", "destination-1"),
  )
  delete process.env.PAYROLL_DESTINATION_ENCRYPTION_KEY
  assert.throws(() =>
    encryptPayrollDestination(
      "synthetic-account",
      "employee-1",
      "destination-1",
    ),
  )
  process.env.PAYROLL_DESTINATION_ENCRYPTION_KEY = "invalid"
  assert.throws(() =>
    encryptPayrollDestination(
      "synthetic-account",
      "employee-1",
      "destination-1",
    ),
  )
  assert.throws(() =>
    decryptPayrollDestination(first, "employee-1", "destination-1"),
  )
})
