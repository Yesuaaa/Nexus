import assert from "node:assert/strict"
import { test } from "node:test"
import { registerHooks } from "node:module"

const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@/lib/format") {
      return nextResolve(
        new URL("../src/lib/format.ts", import.meta.url).href,
        context,
      )
    }
    return nextResolve(specifier, context)
  },
})
const { ownConcernNotice, requestResponseAccess } =
  await import("../src/features/payroll/model/payroll-documents.ts")
hooks.deregister()

const manager = { staff: false, manage: true }
const reader = { staff: false, manage: false }
const staff = { staff: true, manage: false }

test("payroll managers answer other people's open concerns", () => {
  for (const status of ["OPEN", "IN_REVIEW"]) {
    assert.equal(requestResponseAccess({ status }, manager), "respond")
    assert.equal(
      requestResponseAccess({ status, viewerIsSubject: false }, manager),
      "respond",
    )
  }
})

test("an Admin's own concern shows the separation-of-duties note, not the review form", () => {
  for (const status of ["OPEN", "IN_REVIEW"])
    assert.equal(
      requestResponseAccess({ status, viewerIsSubject: true }, manager),
      "own-concern",
    )
  // No My Payroll promise: an Admin no longer linked to the concern's
  // employee record cannot reply there.
  assert.equal(
    ownConcernNotice,
    "This is your own concern. Another payroll administrator must review it.",
  )
  assert.doesNotMatch(ownConcernNotice, /My Payroll/)
})

test("closed concerns, readers and missing selections offer no response", () => {
  for (const status of ["RESOLVED", "CLOSED"])
    for (const viewerIsSubject of [true, false])
      assert.equal(
        requestResponseAccess({ status, viewerIsSubject }, manager),
        "none",
      )
  assert.equal(
    requestResponseAccess({ status: "OPEN", viewerIsSubject: true }, reader),
    "none",
  )
  assert.equal(requestResponseAccess({ status: "OPEN" }, reader), "none")
  assert.equal(requestResponseAccess(null, manager), "none")
  assert.equal(requestResponseAccess(undefined, staff), "none")
})

test("staff reply to their own open concerns in My Payroll", () => {
  assert.equal(requestResponseAccess({ status: "OPEN" }, staff), "respond")
  assert.equal(requestResponseAccess({ status: "IN_REVIEW" }, staff), "respond")
})
