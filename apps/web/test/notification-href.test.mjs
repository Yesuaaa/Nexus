import assert from "node:assert/strict"
import { test } from "node:test"
import { workspaceNotificationHref } from "../src/features/workflow-notifications/model/notification-href.ts"

const href = (type, role = "STAFF", entityId = "project-1") =>
  workspaceNotificationHref({ entityId, type }, role)

test("staff open a client's review or request in Project Workspace", () => {
  for (const type of [
    "PROJECT_DELIVERABLE_REVISION_REQUESTED",
    "PROJECT_DELIVERABLE_CLIENT_APPROVED",
  ])
    assert.equal(href(type), "/project-workspace/project-1?tab=deliverables")
  for (const type of [
    "PROJECT_CHANGE_REQUESTED",
    "PROJECT_CANCELLATION_REQUESTED",
  ])
    assert.equal(href(type), "/project-workspace/project-1?tab=requests")
})

test("clients, other notifications and missing projects keep their own link", () => {
  const revision = "PROJECT_DELIVERABLE_REVISION_REQUESTED"
  assert.equal(href(revision, "USER"), null)
  assert.equal(href(revision, "STAFF", null), null)
  for (const type of [
    "PROJECT_ACTIVATED",
    "PROJECT_CANCELLATION_APPROVED",
    "LEAVE_APPROVED",
  ])
    assert.equal(href(type), null, type)
})
