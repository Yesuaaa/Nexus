import assert from "node:assert/strict"
import { test } from "node:test"
import { openConversationBookings } from "../src/features/request-conversations/model/conversation-bookings.ts"
import {
  getMessagesView,
  messagesViewHref,
} from "../src/features/request-conversations/model/messages-view.ts"

test("meetings can only be scheduled for bookings the API still accepts", () => {
  const statuses = [
    "UNDER_REVIEW",
    "ACTIVATED",
    "CONCLUDED",
    "CANCELLED",
    "CLOSED",
  ]
  assert.deepEqual(
    openConversationBookings(statuses.map((status) => ({ status }))).map(
      ({ status }) => status,
    ),
    ["UNDER_REVIEW", "ACTIVATED"],
  )
})

test("clients default to service chats and project links select project chats", () => {
  const client = { role: "USER" }
  assert.equal(getMessagesView(client, null), "service")
  assert.equal(getMessagesView(client, null, { project: true }), "project")
  assert.equal(
    getMessagesView(client, "service-operations", { internal: true }),
    "service",
  )
})

test("module and legacy thread entry points select one inbox", () => {
  const head = { role: "STAFF", headOf: { id: "design" } }
  assert.equal(getMessagesView(head, "service-operations"), "service")
  assert.equal(getMessagesView(head, "project-management"), "project")
  assert.equal(
    getMessagesView(head, "service-operations", { project: true }),
    "project",
  )
  assert.equal(
    getMessagesView(head, "project-management", { service: true }),
    "service",
  )
  assert.equal(
    getMessagesView(head, "project-management", { internal: true }),
    "internal",
  )
  assert.equal(messagesViewHref("service"), "/messages?scope=service")
  assert.equal(messagesViewHref("project"), "/messages?scope=project")
  assert.equal(messagesViewHref("internal"), "/messages?mode=internal")
})
