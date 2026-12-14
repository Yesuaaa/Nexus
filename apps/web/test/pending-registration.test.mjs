import assert from "node:assert/strict"
import { test } from "node:test"
import {
  clearPendingRegistration,
  cooldownSeconds,
  readPendingRegistration,
  sameEmail,
  writePendingRegistration,
} from "../src/features/auth/model/pending-registration.ts"

function storage() {
  const values = new Map()
  return {
    values,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  }
}

const pending = {
  challengeId: "211f65b9-bad3-41f8-8b46-17c5cb6859ce",
  firstName: "Anne-Marie",
  lastName: "O'Brien",
  contactNumber: "+63 917 123 4567",
  email: "anne@example.com",
  sentAt: 1_000_000,
}

test("a sign-up waiting for its code survives a reload until the code expires", () => {
  const tab = storage()
  assert.equal(readPendingRegistration(tab, pending.sentAt), null)
  writePendingRegistration(tab, pending)
  assert.deepEqual(readPendingRegistration(tab, pending.sentAt), pending)
  assert.deepEqual(
    readPendingRegistration(tab, pending.sentAt + 15 * 60_000 - 1),
    pending,
  )
  assert.equal(
    readPendingRegistration(tab, pending.sentAt + 15 * 60_000),
    null,
    "an expired code is not offered",
  )
  clearPendingRegistration(tab)
  assert.equal(readPendingRegistration(tab, pending.sentAt), null)
})

test("pending registration can be resumed without a contact number", () => {
  const tab = storage()
  const withoutContact = { ...pending }
  delete withoutContact.contactNumber
  writePendingRegistration(tab, withoutContact)
  assert.deepEqual(readPendingRegistration(tab, pending.sentAt), withoutContact)
})

test("unreadable or blocked storage leaves the sign-up form usable", () => {
  const tab = storage()
  for (const value of ["{", "null", "[]", '"text"', '{"challengeId":1}']) {
    writePendingRegistration(tab, pending)
    for (const key of tab.values.keys()) tab.values.set(key, value)
    assert.equal(readPendingRegistration(tab, pending.sentAt), null, value)
  }
  const blocked = () => {
    throw new Error("blocked")
  }
  const closed = { getItem: blocked, setItem: blocked, removeItem: blocked }
  assert.equal(readPendingRegistration(closed), null)
  writePendingRegistration(closed, pending)
  clearPendingRegistration(closed)
})

test("the email countdown outlasts the API's one-minute wait", () => {
  assert.equal(cooldownSeconds(1000, 1000), 65)
  assert.ok(cooldownSeconds(1000, 1000 + 60_000) > 0)
  assert.equal(cooldownSeconds(1000, 1000 + 65_000), 0)
  assert.equal(cooldownSeconds(1000, 1000 + 900_000), 0)
})

test("emails match the way the API stores them", () => {
  assert.equal(sameEmail(" Anne@Example.com ", "anne@example.com"), true)
  assert.equal(sameEmail("anne@example.com", "ann@example.com"), false)
})
