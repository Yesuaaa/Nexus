import { mockWorkflow, workflowFixture } from "./workflow-fixture"
import { test, type Page } from "@playwright/test"
import { restoreSession } from "../regression-support"
import { configureValidation, rejectInvalid } from "./validation"
configureValidation()
async function internal(page: Page) {
  await restoreSession(page, "STAFF", { account: { id: "sender-1" } })
  const participant = {
    id: "qa-peer",
    fullName: "Dani Colleague",
    email: "dani@example.test",
    role: "STAFF",
    position: "Designer",
    isActive: true,
    accountDeletedAt: null,
    department: { id: "design", name: "Design" },
  }
  await page.route("**/api/internal-conversations**", (r) => {
    const path = new URL(r.request().url()).pathname
    if (path.endsWith("/events"))
      return r.fulfill({
        contentType: "text/event-stream",
        body: "event: typing\ndata: {}\n\n",
      })
    if (path.endsWith("/contacts")) return r.fulfill({ json: [participant] })
    if (path.endsWith("/internal-conversations"))
      return r.fulfill({
        json: {
          conversations: [
            {
              id: "chat-1",
              participant,
              updatedAt: "2026-11-02T08:00:00Z",
              lastMessage: null,
              unreadCount: 0,
            },
          ],
          nextCursor: null,
          unreadCount: 0,
        },
      })
    return r.fulfill({
      json: {
        conversation: participant,
        canSend: true,
        messages: [],
        nextCursor: null,
        ok: true,
        unreadCount: 0,
        conversationUnreadCount: 0,
      },
    })
  })
  await page.goto("/messages?mode=internal&internal=chat-1")
}

const chatCases = [
  {
    id: "NEG-UI-P7-001",
    field: "Message",
    problem: "Empty message",
    value: "",
    feedback:
      /enter a message|message (is required|cannot|must)|4,?000 characters|too long/i,
  },
  {
    id: "NEG-UI-P7-002",
    field: "Message",
    problem: "Whitespace only",
    value: "   ",
    feedback:
      /enter a message|message (is required|cannot|must)|4,?000 characters|too long/i,
  },
  {
    id: "NEG-UI-P7-003",
    field: "Message",
    problem: "Newlines and tabs only",
    value: "\n\t",
    feedback:
      /enter a message|message (is required|cannot|must)|4,?000 characters|too long/i,
  },
  {
    id: "NEG-UI-P7-004",
    field: "Message",
    problem: "4001 characters",
    value: "x".repeat(4001),
    feedback:
      /enter a message|message (is required|cannot|must)|4,?000 characters|too long/i,
  },
] as const
for (const c of chatCases) {
  test(`[${c.id}] Internal conversation - ${c.field}: ${c.problem}`, async ({
    page,
  }) => {
    await internal(page)
    const panel = page.getByRole("region", { name: "Internal conversation" })
    await rejectInvalid(
      page,
      panel.getByRole("textbox", { name: "Message Dani Colleague" }),
      panel.getByRole("button", { name: "Send message" }),
      c.value,
      c.feedback,
      /\/api\/internal-conversations\/chat-1\/messages$/,
    )
  })
}

const atlasCases = [
  {
    id: "NEG-UI-P7-005",
    field: "Message",
    problem: "Empty message",
    value: "",
    feedback:
      /enter a message|message (is required|cannot|must)|4,?000 characters|too long/i,
  },
  {
    id: "NEG-UI-P7-006",
    field: "Message",
    problem: "Whitespace only",
    value: "   ",
    feedback:
      /enter a message|message (is required|cannot|must)|4,?000 characters|too long/i,
  },
  {
    id: "NEG-UI-P7-007",
    field: "Message",
    problem: "Newlines and tabs only",
    value: "\n\t",
    feedback:
      /enter a message|message (is required|cannot|must)|4,?000 characters|too long/i,
  },
  {
    id: "NEG-UI-P7-008",
    field: "Message",
    problem: "4001 characters",
    value: "x".repeat(4001),
    feedback:
      /enter a message|message (is required|cannot|must)|4,?000 characters|too long/i,
  },
] as const
for (const c of atlasCases) {
  test(`[${c.id}] Atlas assistant - ${c.field}: ${c.problem}`, async ({
    page,
  }) => {
    await restoreSession(page, "ADMIN")
    await page.route("**/api/assistant/status", (r) =>
      r.fulfill({ json: { configured: true, model: "qa-model" } }),
    )
    await page.goto("/settings")
    await page.getByRole("button", { name: "Open Atlas", exact: true }).click()
    const panel = page.getByRole("dialog", { name: "Atlas" })
    await rejectInvalid(
      page,
      panel.getByLabel("Message the assistant"),
      panel.getByRole("button", { name: "Send", exact: true }),
      c.value,
      c.feedback,
      /\/api\/assistant\/chat$/,
    )
  })
}

const requestChatCases = [
  {
    id: "NEG-UI-P7-009",
    field: "Message",
    problem: "Empty message",
    value: "",
    feedback: /enter a message|message (is required|cannot|must)/i,
  },
  {
    id: "NEG-UI-P7-010",
    field: "Message",
    problem: "Spaces only",
    value: "   ",
    feedback: /enter a message|message (is required|cannot|must)/i,
  },
] as const
for (const c of requestChatCases) {
  test(`[${c.id}] Booking conversation - ${c.field}: ${c.problem}`, async ({
    page,
  }) => {
    await mockWorkflow(page, workflowFixture())
    await page.goto("/messages?request=request-1")
    const form = page.getByRole("form", { name: "Send a message" })
    await rejectInvalid(
      page,
      form.getByRole("textbox", { name: "Message", exact: true }),
      form.getByRole("button", { name: /send/i }),
      c.value,
      c.feedback,
      /\/api\/request-conversations\/request-1\/messages$/,
    )
  })
}

const inquiryChatCases = [
  {
    id: "NEG-UI-P7-011",
    field: "Message",
    problem: "Empty message",
    value: "",
    feedback: /enter a message|message (is required|cannot|must)/i,
  },
  {
    id: "NEG-UI-P7-012",
    field: "Message",
    problem: "Spaces only",
    value: "   ",
    feedback: /enter a message|message (is required|cannot|must)/i,
  },
] as const
for (const c of inquiryChatCases) {
  test(`[${c.id}] Service inquiry chat - ${c.field}: ${c.problem}`, async ({
    page,
  }) => {
    await restoreSession(page, "USER", { account: { id: "inquiry-client" } })
    await page.route("**/api/inquiry-conversations**", (r) => {
      const path = new URL(r.request().url()).pathname
      if (path.endsWith("/events"))
        return r.fulfill({
          contentType: "text/event-stream",
          body: "event: connected\ndata: {}\n\n",
        })
      if (path.endsWith("/services/design"))
        return r.fulfill({
          json: {
            id: "inquiry-1",
            client: { id: "inquiry-client", fullName: "Client" },
            service: { id: "design", name: "Website Design", isActive: true },
            canSend: true,
            hasResponders: true,
            messages: [],
            nextCursor: null,
          },
        })
      return r.fulfill({
        json: path.endsWith("/services")
          ? []
          : { conversations: [], nextCursor: null, unreadCount: 0 },
      })
    })
    await page.goto("/messages?mode=inquiry&service=design")
    await rejectInvalid(
      page,
      page.getByRole("textbox", { name: "Message Website Design" }),
      page.getByRole("button", { name: "Send message" }),
      c.value,
      c.feedback,
      /\/api\/inquiry-conversations\/services\/design\/messages$/,
    )
  })
}

const projectChatCases = [
  {
    id: "NEG-UI-P7-013",
    field: "Message",
    problem: "Empty message",
    value: "",
    feedback: /enter a message|message (is required|cannot|must)/i,
  },
  {
    id: "NEG-UI-P7-014",
    field: "Message",
    problem: "Spaces only",
    value: "   ",
    feedback: /enter a message|message (is required|cannot|must)/i,
  },
] as const
for (const c of projectChatCases) {
  test(`[${c.id}] Project chat - ${c.field}: ${c.problem}`, async ({
    page,
  }) => {
    await restoreSession(page, "USER", { account: { id: "client" } })
    const participants = [
      { id: "client", fullName: "Casey Client" },
      { id: "staff", fullName: "Sam Designer" },
    ]
    const name = "Website launch"
    await page.route("**/api/project-conversations**", (r) => {
      const path = new URL(r.request().url()).pathname
      if (path.endsWith("/events"))
        return r.fulfill({
          contentType: "text/event-stream",
          body: "event: connected\ndata: {}\n\n",
        })
      if (path.endsWith("/project-1"))
        return r.fulfill({
          json: {
            conversation: {
              fullName: name,
              imageUrl: null,
              position: "Project group chat",
              department: null,
            },
            participants,
            project: {
              id: "project-1",
              name,
              status: "IN_PROGRESS",
              workspaceId: "workspace-1",
            },
            archived: false,
            canSend: true,
            canSubmitDeliverables: false,
            deliverables: [],
            messages: [],
            nextCursor: null,
          },
        })
      return r.fulfill({
        json: {
          conversations: [
            {
              id: "project-1",
              name,
              participants,
              isGroup: true,
              archived: false,
              updatedAt: "2026-11-09T08:00:00Z",
              lastMessage: null,
              unreadCount: 0,
            },
          ],
          nextCursor: null,
          unreadCount: 0,
        },
      })
    })
    await page.goto("/messages?mode=projects&project=project-1")
    await rejectInvalid(
      page,
      page.getByRole("textbox", { name: "Message Website launch" }),
      page.getByRole("button", { name: "Send message" }),
      c.value,
      c.feedback,
      /\/api\/project-conversations\/project-1\/messages$/,
    )
  })
}

const meetingCases = [
  {
    id: "NEG-UI-P7-015",
    field: "Meeting topic",
    problem: "Empty topic",
    value: "",
    feedback: /complete this field|required|please fill/i,
  },
  {
    id: "NEG-UI-P7-016",
    field: "Meeting topic",
    problem: "Spaces only",
    value: "   ",
    feedback: /topic|complete this field|required/i,
  },
  {
    id: "NEG-UI-P7-017",
    field: "Date and time",
    problem: "Past meeting",
    value: "2000-01-01T09:00",
    feedback: /future|past|after/i,
  },
  {
    id: "NEG-UI-P7-018",
    field: "Date and time",
    problem: "Missing time",
    value: "",
    feedback: /date and time|required|please fill/i,
  },
] as const
for (const c of meetingCases) {
  test(`[${c.id}] Schedule consultation/meeting - ${c.field}: ${c.problem}`, async ({
    page,
  }) => {
    const workflow = workflowFixture()
    workflow.permissions.manage = true
    workflow.permissions.isClient = false
    await mockWorkflow(page, workflow, true)
    await page.goto("/messages?request=request-1")
    await page.getByRole("button", { name: "Open request actions" }).click()
    await page
      .getByRole("menuitem", { name: "Schedule consultation/meeting" })
      .click()
    const panel = page.getByRole("region", {
      name: "Schedule consultation/meeting",
    })
    await panel.getByLabel("Meeting topic").fill("Review the project")
    const tomorrow = new Date(Date.now() + 86400000)
    await panel
      .getByLabel("Date and time")
      .fill(tomorrow.toISOString().slice(0, 16))
    await panel.getByLabel("Meeting link or location").fill("QA meeting room")
    await rejectInvalid(
      page,
      panel.getByLabel(c.field),
      panel.getByRole("button", { name: "Send invitation" }),
      c.value,
      c.feedback,
      /\/api\/request-conversations\/request-1\/meetings$/,
    )
  })
}
