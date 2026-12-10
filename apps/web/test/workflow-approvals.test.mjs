import assert from "node:assert/strict"
import { test } from "node:test"
import { Permissions } from "../src/features/auth/model/permissions.ts"
import { defaultValidUntil } from "../src/features/request-workflow/model/quotation-validity.ts"
import { isReturnedByApprover } from "../src/features/request-workflow/model/workflow.ts"
import { approvalNotificationHref } from "../src/features/workflow-notifications/model/notification-href.ts"
import {
  canAccessRoute,
  getNavigationPolicies,
} from "../src/features/workspaces/model/route-policy.ts"

const account = (role, overrides = {}) => ({
  id: role,
  email: `${role}@example.com`,
  fullName: role,
  contactNumber: null,
  role,
  isActive: true,
  permissions: [],
  headOf: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  ...overrides,
})

test("only people who can be assigned as approvers open the approvals page", () => {
  const path = "/workflow-approvals"
  const billing = [Permissions.BILLING_MANAGE]
  assert.equal(canAccessRoute(account("SUPERADMIN"), path), true)
  assert.equal(
    canAccessRoute(account("ADMIN", { permissions: billing }), path),
    true,
  )
  for (const denied of [
    account("ADMIN"),
    account("ADMIN", {
      permissions: billing,
      adminPageAccess: ["billing-invoices:read"],
    }),
    account("SUPERADMIN", { isActive: false }),
    account("STAFF", { headOf: { id: "department", name: "Design" } }),
    account("USER"),
  ])
    assert.equal(canAccessRoute(denied, path), false, denied.role)
  assert.equal(
    getNavigationPolicies(account("SUPERADMIN"), "main").some(
      ({ id }) => id === "workflow-approvals",
    ),
    false,
  )
})

test("approval notifications open the approvals page for approvers only", () => {
  const item = { requestId: "request/1", type: "QUOTATION_INTERNAL_REVIEW" }
  const href = "/workflow-approvals?request=request%2F1"
  assert.equal(approvalNotificationHref(item, "ADMIN"), href)
  assert.equal(approvalNotificationHref(item, "SUPERADMIN"), href)
  for (const role of ["STAFF", "USER"])
    assert.equal(approvalNotificationHref(item, role), null)
  assert.equal(
    approvalNotificationHref({ ...item, requestId: null }, "ADMIN"),
    null,
  )
  assert.equal(
    approvalNotificationHref({ ...item, type: "MESSAGE_RECEIVED" }, "ADMIN"),
    null,
  )
})

test("a new quotation stays open for 14 days and a revision keeps its date", () => {
  const now = Date.parse("2026-03-01T08:00:00.000Z")
  const fortnight = "2026-03-15T08:00:00.000Z"
  assert.equal(defaultValidUntil(undefined, now).toISOString(), fortnight)
  assert.equal(
    defaultValidUntil("2026-03-20T08:00:00.000Z", now).toISOString(),
    "2026-03-20T08:00:00.000Z",
  )
  for (const stale of ["2026-02-20T08:00:00.000Z", "2026-03-01T20:00:00.000Z"])
    assert.equal(defaultValidUntil(stale, now).toISOString(), fortnight)
})

test("a quotation returned by the approver is told apart from a client revision", () => {
  const quotation = { id: "quotation", status: "REVISION_REQUESTED" }
  const workflow = (events) => ({ internal: { events } })
  const returned = { type: "QUOTATION_RETURNED", entityId: "quotation" }
  assert.equal(isReturnedByApprover(workflow([returned]), quotation), true)
  assert.equal(isReturnedByApprover(workflow([]), quotation), false)
  assert.equal(
    isReturnedByApprover(
      workflow([{ ...returned, entityId: "earlier" }]),
      quotation,
    ),
    false,
  )
  assert.equal(isReturnedByApprover({ internal: null }, quotation), false)
})
