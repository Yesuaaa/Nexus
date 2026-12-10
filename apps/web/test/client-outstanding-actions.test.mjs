import assert from "node:assert/strict"
import { test } from "node:test"
import {
  actionLink,
  nextActionExpiry,
  validActionDestination,
} from "../src/features/dashboard/model/outstanding-actions.ts"

test("each action opens the place where it can be completed", () => {
  const link = (id, extra = {}) =>
    actionLink({ id, requestId: "req 1", ...extra })
  assert.deepEqual(link("payment:1"), {
    href: "/messages?request=req%201",
    label: "View payment request",
  })
  assert.deepEqual(link("quotation:1"), {
    href: "/messages?request=req%201",
    label: "View quote request",
  })
  for (const id of ["requirement:1", "agreement:1"])
    assert.equal(link(id).href, "/messages?request=req%201")
  // No conversation exists before a department accepts the request.
  assert.equal(link("info:1").href, "/service-requests?request=req%201")
  assert.deepEqual(
    link("deliverable:1", { destination: "/projects/p/deliverables/d" }),
    { href: "/projects/p/deliverables/d", label: "Open deliverable" },
  )
  assert.deepEqual(
    link("invoice:1", { destination: "/billing-logs?invoice=1" }),
    { href: "/billing-logs?invoice=1", label: "View invoice" },
  )
  assert.equal(link("payment:1", { requestId: null }).href, "/service-requests")
})

test("only known portal pages are accepted as destinations", () => {
  for (const destination of [
    undefined,
    null,
    "/projects/p1/deliverables/d1",
    "/billing-logs?invoice=cm123",
  ])
    assert.equal(validActionDestination(destination), true)
  for (const destination of [
    "https://example.test/projects/p1/deliverables/d1",
    "//example.test",
    "/billing-logs?invoice=1&next=//example.test",
    "/billing-logs",
    7,
  ])
    assert.equal(validActionDestination(destination), false)
})

test("an overdue invoice does not hide when a quotation expires", () => {
  const quotation = {
    id: "quotation:1",
    requestId: "r",
    deadline: "2030-01-05T00:00:00Z",
  }
  const invoice = {
    id: "invoice:1",
    requestId: "r",
    deadline: "2020-01-01T00:00:00Z",
  }
  assert.equal(
    nextActionExpiry([invoice, quotation]),
    Date.parse(quotation.deadline),
  )
  assert.equal(nextActionExpiry([invoice]), Infinity)
})
