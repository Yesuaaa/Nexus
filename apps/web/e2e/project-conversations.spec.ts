import { expect, test, type Page } from "@playwright/test"
import {
  accountFor,
  configureRegressionTest,
  restoreSession,
} from "./regression-support"
import type { RequestMessage } from "../src/features/request-conversations/api/request-conversations-api"
import type { ConversationSummary } from "../src/features/request-conversations/api/request-conversations-api"

configureRegressionTest()

async function projectChat(
  page: Page,
  role: "USER" | "STAFF",
  { isDepartmentHead = false, canRelease = false, canAttach = false } = {},
) {
  await restoreSession(page, role, {
    account: { id: role === "USER" ? "client" : "staff" },
  })
  await page.route("**/api/inquiry-conversations/unread", (route) =>
    route.fulfill({ json: { unreadCount: 0 } }),
  )
  const participants = [
    { id: "client", fullName: "Casey Client" },
    { id: "staff", fullName: "Sam Designer" },
    { id: "teammate", fullName: "Taylor Developer" },
  ]
  const state = {
    archived: false,
    sends: 0,
    uploads: [] as { uploadId: string; name: string }[],
    failNextUpload: false,
    messages: [
      {
        id: "message-1",
        body: "The team is ready.",
        clientMessageId: "00000000-0000-4000-8000-000000000001",
        createdAt: "2026-11-09T08:00:00Z",
        editedAt: null,
        deletedAt: null,
        purgeAt: null,
        sender: participants[2],
      },
    ] as RequestMessage[],
  }
  const booking: ConversationSummary = {
    id: "booking-chat",
    status: "ACTIVE",
    title: "Website booking",
    referenceNumber: null,
    updatedAt: "2026-11-09T09:00:00Z",
    service: { name: "Website Development" },
    client: participants[0],
    acceptedDepartment: {
      id: "design",
      name: "Design",
      head: { id: "head", fullName: "Dani Head" },
    },
    lastMessage: null,
    unreadCount: 0,
  }
  await page.route("**/api/request-conversations", (route) =>
    route.fulfill({
      json: { conversations: [booking], nextCursor: null, unreadCount: 0 },
    }),
  )
  await page.route(
    "**/api/project-conversations/project-1/attachments",
    async (route) => {
      const input = route.request().postDataJSON() as {
        uploadId: string
        name: string
      }
      state.uploads.push(input)
      const existing = state.messages.find(
        (message) => message.clientMessageId === input.uploadId,
      )
      const message = existing ?? {
        id: "submission-1",
        clientMessageId: input.uploadId,
        body: "Shared a file.",
        createdAt: new Date().toISOString(),
        sender: participants[role === "USER" ? 0 : 1],
        editedAt: null,
        deletedAt: null,
        purgeAt: null,
        attachment: { name: input.name, mimeType: "text/plain", size: 11 },
      }
      if (!existing) state.messages.push(message)
      if (state.failNextUpload) {
        state.failNextUpload = false
        return route.fulfill({
          status: 503,
          json: { error: "Response lost. Retry sending the file." },
        })
      }
      return route.fulfill({
        status: 201,
        json: { message },
      })
    },
  )
  await page.route("**/api/project-conversations**", async (route) => {
    const request = route.request()
    expect(request.headers().authorization).toBe("Bearer test-session")
    const url = new URL(request.url())
    if (url.pathname.endsWith("/attachments")) return route.fallback()
    if (url.pathname === "/api/project-conversations") {
      const matches =
        (url.searchParams.get("view") === "archived") === state.archived
      return route.fulfill({
        json: {
          conversations: matches
            ? [
                {
                  id: "project-1",
                  name: "Website launch",
                  participants,
                  isGroup: true,
                  archived: state.archived,
                  updatedAt:
                    state.messages.at(-1)?.createdAt || "2026-11-09T08:00:00Z",
                  lastMessage: state.messages.at(-1),
                  unreadCount: 0,
                },
              ]
            : [],
          unreadCount: 0,
          nextCursor: null,
        },
      })
    }
    if (url.pathname.endsWith("/read"))
      return route.fulfill({
        json: { ok: true, unreadCount: 0, conversationUnreadCount: 0 },
      })
    if (url.pathname.endsWith("/messages")) {
      if (state.archived)
        return route.fulfill({
          status: 409,
          json: { error: "This project chat is archived and read-only." },
        })
      const input = request.postDataJSON() as {
        body: string
        clientMessageId: string
        replyToId?: string
      }
      const original = state.messages.find(
        (message) => message.id === input.replyToId,
      )
      const message = {
        ...state.messages[0],
        ...input,
        id: `sent-${++state.sends}`,
        createdAt: new Date().toISOString(),
        sender: participants[role === "USER" ? 0 : 1],
        replyTo: original
          ? {
              id: original.id,
              body: original.body,
              sender: original.sender,
              deletedAt: original.deletedAt,
            }
          : null,
      }
      state.messages.push(message)
      return route.fulfill({ status: 201, json: { message } })
    }
    if (url.pathname.endsWith("/messages/sent-1")) {
      const message = state.messages.find((row) => row.id === "sent-1")!
      if (request.method() === "PATCH") {
        message.body = (request.postDataJSON() as { body: string }).body
        message.editedAt = new Date().toISOString()
      } else {
        expect(request.method()).toBe("DELETE")
        message.body = null
        message.deletedAt = new Date().toISOString()
        message.purgeAt = new Date(Date.now() + 30 * 86_400_000).toISOString()
      }
      return route.fulfill({ json: { message } })
    }
    const latestDelivery = state.messages.findLast(
      (message) => message.deliverable?.kind === "delivery",
    )?.deliverable
    const attachment = state.messages.findLast(
      (message) => message.deliverable?.kind === "submission",
    )?.deliverable
    return route.fulfill({
      json: {
        conversation: {
          fullName: "Website launch",
          imageUrl: null,
          position: "Project group chat",
          department: null,
        },
        participants,
        project: {
          id: "project-1",
          name: "Website launch",
          description: "Build an accessible company website.",
          status: state.archived ? "COMPLETED" : "IN_PROGRESS",
          startDate: "2026-11-09T08:00:00Z",
          workspaceId: "group:workspace-1",
          serviceName: "Website Development",
          referenceNumber: "SR-WEB-001",
        },
        archived: state.archived,
        canSend: !state.archived,
        canAttachFiles: canAttach && !state.archived,
        canShareDeliverables: canRelease && !state.archived,
        canManageMeetings: isDepartmentHead && !state.archived,
        deliverables: [
          {
            id: "guide",
            title: "Brand guide",
            description: "Prepare the brand guide.",
            expectedFileType: "Plain text",
            workflowFileId:
              latestDelivery?.fileId ?? attachment?.fileId ?? null,
            fileName: latestDelivery?.fileName ?? attachment?.fileName ?? null,
            canSendToClient: canRelease && !state.archived && !latestDelivery,
            deliveryStatus: latestDelivery
              ? "SENT_TO_CLIENT"
              : attachment
                ? "IN_REVIEW"
                : "NOT_SUBMITTED",
          },
        ],
        messages: state.messages,
        nextCursor: null,
      },
    })
  })
  return state
}

for (const role of ["USER", "STAFF"] as const) {
  test(`${role} searches conversations without mixing module lists`, async ({
    page,
  }) => {
    await projectChat(page, role)
    await page.goto("/messages?scope=project")
    if (role === "STAFF")
      await expect(page.locator("#app-sidebar")).toHaveCount(0)
    const rail = page.getByRole("navigation", {
      name: "Conversations",
      exact: true,
    })
    const search = rail.getByRole("searchbox", {
      name: "Search conversations",
      exact: true,
    })
    await search.fill("website launch")
    await expect(rail.locator("[data-conversation-id]")).toHaveCount(1)
    await expect(
      rail.locator('[data-conversation-id="project-1"]'),
    ).toBeVisible()
    await search.fill("Taylor developer")
    await expect(
      rail.locator('[data-conversation-id="project-1"]'),
    ).toBeVisible()
    await search.fill("team is ready")
    await expect(
      rail.locator('[data-conversation-id="project-1"]'),
    ).toBeVisible()
    await search.fill("Website booking")
    await expect(
      rail.locator('[data-conversation-id="booking-chat"]'),
    ).toHaveCount(0)
    await expect(
      rail.getByText("No conversations found.", { exact: true }),
    ).toBeVisible()
    await rail
      .getByRole("button", { name: "Clear conversation search", exact: true })
      .click()
    await expect(rail.locator("[data-conversation-id]")).toHaveCount(1)
  })
}

test("department head topbar opens the matching inbox for service and project views", async ({
  page,
}) => {
  await projectChat(page, "STAFF")
  await page.route("**/api/auth/me", (route) =>
    route.fulfill({
      json: {
        user: accountFor("STAFF", {
          id: "staff",
          headOf: { id: "design", name: "Design" },
        }),
      },
    }),
  )
  await page.route("**/api/internal-conversations/contacts", (route) =>
    route.fulfill({ json: [] }),
  )
  const rail = page.getByRole("navigation", {
    name: "Conversations",
    exact: true,
  })
  const messages = page
    .getByRole("banner")
    .getByRole("button", { name: /^Messages/ })
  const viewAll = page.getByRole("menuitem", { name: "View all messages" })
  await page.goto("/messages?scope=service")
  await expect(rail.locator("[data-conversation-id]")).toHaveCount(1)
  await expect(
    rail.locator('[data-conversation-id="booking-chat"]'),
  ).toHaveCount(1)
  await messages.click()
  await expect(viewAll).toHaveAttribute("href", "/messages?scope=service")
  await page.goto("/project-workspace")
  await messages.click()
  await viewAll.click()
  await expect(page).toHaveURL(/\/messages\?scope=project$/)
  await expect(rail.locator("[data-conversation-id]")).toHaveCount(1)
  await expect(rail.locator('[data-conversation-id="project-1"]')).toHaveCount(
    1,
  )
  await page.goto("/messages?project=project-1")
  await expect(
    rail.locator('[data-conversation-id="booking-chat"]'),
  ).toHaveCount(0)
  await page.goto("/messages?mode=projects&project=project-1")
  await messages.click()
  await expect(viewAll).toHaveAttribute("href", "/messages?scope=project")
  await page.keyboard.press("Escape")
  await expect(
    page.getByRole("region", { name: "Project conversation", exact: true }),
  ).toBeVisible()
  await page.goto("/messages?mode=internal")
  await expect(page).toHaveURL(/\/messages\?mode=internal$/)
  await expect(
    page.getByRole("link", { name: "Back to client chats", exact: true }),
  ).toHaveCount(0)
  await expect(
    page.getByRole("button", {
      name: "Open internal conversations",
      exact: true,
    }),
  ).toHaveCount(0)
  await expect(rail.locator("[data-conversation-id]")).toHaveCount(0)
})

for (const width of [1440, 390]) {
  test(`Project Management separates project messages and preserves scoped history at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 })
    const state = await projectChat(page, "STAFF")
    await page.goto("/project-workspace")
    if (width < 768)
      await page.getByRole("button", { name: "Open navigation menu" }).click()
    await page
      .getByRole("link", { name: "Project Messages", exact: true })
      .click()
    await expect(page).toHaveURL(/\/messages\?scope=project$/)
    await expect(
      page.getByRole("heading", { name: "Project Messages", exact: true }),
    ).toBeVisible()
    const nav = page.getByRole("navigation", {
      name: "Conversations",
      exact: true,
    })
    await expect(nav.locator("[data-conversation-id]")).toHaveCount(1)
    await expect(
      nav.locator('[data-conversation-id="booking-chat"]'),
    ).toHaveCount(0)
    const link = nav.getByRole("link", { name: /Website launch/ })
    await expect(link).toHaveAttribute(
      "href",
      "/messages?scope=project&project=project-1",
    )
    await link.click()
    const panel = page.getByRole("region", {
      name: "Project conversation",
      exact: true,
    })
    await expect(
      panel.getByText("The team is ready.", { exact: true }),
    ).toBeVisible()
    await expect(
      panel.getByRole("button", { name: "Open request actions" }),
    ).toHaveCount(0)
    await page
      .getByRole("textbox", { name: "Message Website launch" })
      .fill("Scoped project update")
    await page
      .getByRole("button", { name: "Send message", exact: true })
      .click()
    await expect(
      panel.getByText("Scoped project update", { exact: true }),
    ).toBeVisible()
    expect(state.sends).toBe(1)
    await page.reload()
    await expect(
      panel.getByText("Scoped project update", { exact: true }),
    ).toBeVisible()
    if (width < 768)
      await page
        .getByRole("link", { name: "All project conversations" })
        .click()
    await page
      .getByRole("button", { name: "Archived conversations", exact: true })
      .click()
    await expect(page).toHaveURL(/\/messages\?scope=project&view=archived$/)
    state.archived = true
    await page.reload()
    await nav.getByRole("link", { name: /Website launch/ }).click()
    await expect(page).toHaveURL(
      /scope=project&project=project-1&view=archived$/,
    )
    await expect(
      panel.getByText("Archived · Read-only", { exact: true }),
    ).toBeVisible()
    await expect(
      panel.getByRole("button", { name: "Send message" }),
    ).toHaveCount(0)
    if (width < 768) {
      await page
        .getByRole("link", { name: "All project conversations" })
        .click()
      await expect(page).toHaveURL(/\/messages\?scope=project&view=archived$/)
    }
  })
}

test("clients switch between service and project chats in Messages", async ({
  page,
}) => {
  await projectChat(page, "USER")
  await page.goto("/messages?scope=project&project=project-1")
  await expect(
    page.getByRole("heading", { name: "Messages", exact: true }),
  ).toBeVisible()
  const nav = page.getByRole("navigation", {
    name: "Conversations",
    exact: true,
  })
  await expect(
    nav.getByRole("button", { name: "Project chats" }),
  ).toHaveAttribute("aria-pressed", "true")
  await expect(nav.locator('[data-conversation-id="project-1"]')).toBeVisible()
  await expect(
    nav.locator('[data-conversation-id="booking-chat"]'),
  ).toHaveCount(0)
  await nav.getByRole("button", { name: "Service chats" }).click()
  await expect(
    nav.getByRole("button", { name: "Service chats" }),
  ).toHaveAttribute("aria-pressed", "true")
  await expect(
    nav.locator('[data-conversation-id="booking-chat"]'),
  ).toBeVisible()
  await expect(nav.locator('[data-conversation-id="project-1"]')).toHaveCount(0)
  await nav.getByRole("button", { name: "Project chats" }).click()
  await expect(nav.locator('[data-conversation-id="project-1"]')).toBeVisible()
  await expect(
    page.getByRole("link", { name: "Project Messages", exact: true }),
  ).toHaveCount(0)
  await expect(
    page.getByRole("link", { name: "Switch Workspace", exact: true }),
  ).toHaveCount(0)
})

for (const role of ["ADMIN", "SUPERADMIN"] as const) {
  test(`${role} receives no Project Messages module navigation`, async ({
    page,
  }) => {
    await restoreSession(page, role)
    await page.goto(role === "ADMIN" ? "/employees" : "/accounts")
    await expect(
      page.getByRole("link", { name: "Project Messages", exact: true }),
    ).toHaveCount(0)
  })
}

for (const role of ["USER", "STAFF"] as const) {
  test(`${role} can message the project team and read archived history`, async ({
    page,
  }) => {
    const state = await projectChat(page, role)
    await page.goto("/messages")
    const nav = page.getByRole("navigation", {
      name: "Conversations",
      exact: true,
    })
    const rows = nav.locator("[data-conversation-id]")
    if (role === "USER")
      await nav.getByRole("button", { name: "Project chats" }).click()
    await expect(rows).toHaveCount(1)
    await expect(rows.first()).toHaveAttribute(
      "data-conversation-id",
      "project-1",
    )
    await expect(
      page.getByRole("link", { name: "Open project chats" }),
    ).toHaveCount(0)
    await page.getByRole("link", { name: /Website launch/ }).click()
    await expect(page).toHaveURL(/\/messages\?scope=project&project=project-1$/)
    const panel = page.getByRole("region", {
      name: "Project conversation",
      exact: true,
    })
    await expect(
      panel.getByText("The team is ready.", { exact: true }),
    ).toBeVisible()
    await expect(
      panel.getByText("Taylor Developer", { exact: true }),
    ).toBeVisible()
    const details = page.locator('aside[aria-label="Project context"]')
    await expect(details).toBeVisible()
    await expect(
      details.getByText("Build an accessible company website.", {
        exact: true,
      }),
    ).toBeVisible()
    await expect(details.getByText("SR-WEB-001", { exact: true })).toBeVisible()
    await expect(
      details.getByRole("link", { name: "Open project", exact: true }),
    ).toHaveAttribute(
      "href",
      role === "USER"
        ? "/projects/project-1"
        : "/project-workspace/group%3Aworkspace-1",
    )
    await expect(
      details.getByText("Sam Designer", { exact: false }),
    ).toBeVisible()
    await expect(
      details.getByText("Casey Client", { exact: false }),
    ).toBeVisible()
    await panel.locator('button[aria-controls^="project-context-"]').click()
    await expect(details).toHaveAttribute("aria-hidden", "true")
    await expect(
      panel.getByRole("button", { name: "Open request actions" }),
    ).toHaveCount(0)
    await expect(
      panel.getByRole("button", { name: "Open attachment options" }),
    ).toHaveCount(0)
    await panel
      .getByRole("button", {
        name: /Actions for message from Taylor Developer/,
      })
      .click()
    await page.getByRole("menuitem", { name: "Reply", exact: true }).click()
    await expect(panel.getByText("Replying to Taylor Developer")).toBeVisible()
    await page
      .getByRole("textbox", { name: "Message Website launch" })
      .fill("Here is our project update.")
    await page
      .getByRole("button", { name: "Send message", exact: true })
      .click()
    await expect(
      panel.getByText("Here is our project update.", { exact: true }),
    ).toBeVisible()
    expect(state.sends).toBe(1)
    await expect(
      panel.getByRole("button", {
        name: "Jump to original message from Taylor Developer",
      }),
    ).toBeVisible()
    const ownActions = panel.getByRole("button", {
      name: /Actions for your message/,
    })
    await ownActions.click()
    await page
      .getByRole("menuitem", { name: "Edit message", exact: true })
      .click()
    await panel
      .getByRole("textbox", { name: "Edit message", exact: true })
      .fill("Corrected project update.")
    await panel
      .getByRole("button", { name: "Save message", exact: true })
      .click()
    await expect(
      panel.getByText("Corrected project update.", { exact: true }),
    ).toBeVisible()
    await ownActions.click()
    await page
      .getByRole("menuitem", { name: "Unsend message", exact: true })
      .click()
    await page
      .getByRole("button", { name: "Unsend message", exact: true })
      .click()
    await expect(
      panel.getByText("This message was deleted", { exact: true }),
    ).toBeVisible()
    await expect(rows.nth(0)).toHaveAttribute(
      "data-conversation-id",
      "project-1",
    )
    state.archived = true
    await page.reload()
    await expect(
      page.getByText("The chat is archived and read-only.", { exact: false }),
    ).toBeVisible()
    await expect(
      page.getByRole("textbox", { name: "Message Website launch" }),
    ).toHaveCount(0)
    await page
      .getByRole("button", { name: "Archived conversations", exact: true })
      .click()
    await expect(page).toHaveURL(/view=archived$/)
    await expect(
      page.getByRole("link", { name: /Website launch/ }),
    ).toBeVisible()
    await page.getByRole("link", { name: /Website launch/ }).click()
    await expect(
      panel.getByText("Archived · Read-only", { exact: true }),
    ).toBeVisible()
    await expect(
      panel.locator('button[aria-controls^="project-context-"]'),
    ).toBeVisible()
    await expect(
      panel.getByRole("button", { name: "Send message" }),
    ).toHaveCount(0)
    expect(state.sends).toBe(1)
  })
}

test("an open staff project chat refreshes on a live message event", async ({
  page,
}) => {
  const state = await projectChat(page, "STAFF")
  const announce = Promise.withResolvers<void>()
  await page.route(
    "**/api/project-conversations/project-1/events",
    async (route) => {
      await announce.promise
      await route.fulfill({
        contentType: "text/event-stream",
        body: "event: messages-changed\ndata: {}\n\n",
      })
    },
  )
  try {
    await page.goto("/messages?scope=project&project=project-1")
    const chat = page.getByRole("region", { name: "Project conversation" })
    await expect(chat.getByText("The team is ready.")).toBeVisible()
    state.messages.push({
      ...state.messages[0]!,
      id: "staff-update",
      body: "A draft is ready for internal review.",
      createdAt: new Date().toISOString(),
    })
    announce.resolve()
    await expect(
      chat.getByText("A draft is ready for internal review."),
    ).toBeVisible()
  } finally {
    announce.resolve()
  }
})

test("project group chat stays usable on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await projectChat(page, "USER")
  await page.goto("/messages")
  await page.getByRole("button", { name: "Project chats" }).click()
  await page.getByRole("link", { name: /Website launch/ }).click()
  await expect(
    page.getByRole("textbox", { name: "Message Website launch" }),
  ).toBeVisible()
  await page.getByRole("button", { name: "Show project information" }).click()
  const details = page.getByRole("dialog", { name: "Message details" })
  await expect(details.getByText("SR-WEB-001", { exact: true })).toBeVisible()
  await details.getByRole("button", { name: "Close message details" }).click()
  await expect(details).toBeHidden()
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true)
  await page.getByRole("link", { name: "All project conversations" }).click()
  await expect(page).toHaveURL(/\/messages\?scope=project$/)
  await expect(page.getByRole("link", { name: /Website launch/ })).toBeVisible()
})

test("legacy project-chat links open the shared conversation list", async ({
  page,
}) => {
  await projectChat(page, "USER")
  await page.goto("/messages?project=project-1&workspace=project-1")
  const nav = page.getByRole("navigation", {
    name: "Conversations",
    exact: true,
  })
  await expect(
    nav.getByRole("button", { name: "Project chats" }),
  ).toHaveAttribute("aria-pressed", "true")
  await expect(nav.locator("[data-conversation-id]")).toHaveCount(1)
  await expect(
    page.getByRole("region", { name: "Project conversation", exact: true }),
  ).toBeVisible()
})

for (const width of [1440, 390]) {
  test(`a one-to-one project chat sends a regular file and safely retries at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 })
    const state = await projectChat(page, width === 1440 ? "STAFF" : "USER", {
      canAttach: true,
    })
    state.failNextUpload = true
    await page.goto("/messages?project=project-1")
    await page
      .getByRole("textbox", { name: "Message Website launch" })
      .fill("Unsent chat draft")
    await page.getByRole("button", { name: "Open project tools" }).click()
    await page
      .getByRole("menuitem", { name: "Attach file", exact: true })
      .click()
    const dialog = page.getByRole("dialog", {
      name: "Attach file",
      exact: true,
    })
    await dialog.getByLabel("File", { exact: true }).setInputFiles({
      name: "guide.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("Brand guide"),
    })
    await dialog.getByRole("button", { name: "Send file", exact: true }).click()
    await expect(dialog.getByRole("alert")).toContainText(
      "Retry sending the file",
    )
    await dialog.getByRole("button", { name: "Send file", exact: true }).click()
    await expect(dialog).toHaveCount(0)
    expect(state.uploads).toHaveLength(2)
    expect(state.uploads[0].uploadId).toBe(state.uploads[1].uploadId)
    expect(state.sends).toBe(0)
    await expect(
      page.getByRole("textbox", { name: "Message Website launch" }),
    ).toHaveValue("Unsent chat draft")
    const chat = page.getByRole("region", {
      name: "Project conversation",
      exact: true,
    })
    await expect(
      chat.getByRole("button", { name: "Download guide.txt" }),
    ).toBeVisible()
    await expect(
      chat.getByRole("link", { name: "View deliverable", exact: true }),
    ).toHaveCount(0)
    await page.reload()
    await expect(
      chat.getByRole("button", { name: "Download guide.txt" }),
    ).toHaveCount(1)
    state.archived = true
    await page.reload()
    await expect(
      chat.getByRole("button", { name: "Open project tools" }),
    ).toHaveCount(0)
    await expect(
      chat.getByRole("button", { name: "Download guide.txt" }),
    ).toBeVisible()
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true)
  })
}

test("client chats offer approved deliverable access without staff submission tools", async ({
  page,
}) => {
  const state = await projectChat(page, "USER")
  state.messages.push({
    ...state.messages[0],
    id: "shared-guide",
    body: "Shared a deliverable.",
    deliverable: {
      id: "guide",
      title: "Brand guide",
      fileName: "final-guide.txt",
      fileId: "file-1",
      kind: "delivery",
    },
  })
  await page.goto("/messages?project=project-1")
  const chat = page.getByRole("region", {
    name: "Project conversation",
    exact: true,
  })
  await expect(
    chat.getByRole("button", { name: "Open project tools" }),
  ).toBeVisible()
  await chat.getByRole("button", { name: "Open project tools" }).click()
  await expect(
    page.getByRole("menuitem", { name: "Open project" }),
  ).toHaveAttribute("href", "/projects/project-1")
  await expect(page.getByRole("menuitem", { name: "Attach file" })).toHaveCount(
    0,
  )
  await page.keyboard.press("Escape")
  await expect(chat.getByText("Sent to client", { exact: true })).toBeVisible()
  await expect(
    chat.getByRole("link", { name: "View deliverable", exact: true }),
  ).toHaveAttribute("href", "/projects/project-1/deliverables/guide")
})

test("assigned Team Lead creates and shares a deliverable with an attachment", async ({
  page,
}) => {
  const state = await projectChat(page, "STAFF", { canRelease: true })
  await page.route(
    "**/api/project-workspace/group%3Aworkspace-1/projects/project-1/deliverables",
    async (route) => {
      expect(route.request().method()).toBe("POST")
      expect(route.request().postDataJSON()).toMatchObject({
        title: "Final brand guide",
        description: "Includes the approved palette.",
        attachment: {
          name: "final-guide.txt",
          mimeType: "text/plain",
          content: Buffer.from("Brand guide").toString("base64"),
        },
      })
      state.messages.push({
        ...state.messages[0],
        id: "shared-guide",
        createdAt: new Date().toISOString(),
        body: "Shared a deliverable.",
        deliverable: {
          id: "guide",
          title: "Final brand guide",
          fileName: "final-guide.txt",
          fileId: "file-1",
          kind: "delivery",
        },
      })
      await route.fulfill({ json: { id: "workspace-1", workstreams: [] } })
    },
  )
  await page.goto("/messages?project=project-1")
  const tools = page.getByRole("button", { name: "Open project tools" })
  const composer = page.getByRole("textbox", { name: "Message Website launch" })
  await composer.fill("Keep this draft")
  await tools.click()
  const shareAction = page.getByRole("menuitem", {
    name: "Share deliverable",
    exact: true,
  })
  await expect(shareAction).toBeVisible()
  await shareAction.click()
  const share = page.getByRole("dialog", { name: "Share deliverable" })
  await expect(share.getByRole("combobox")).toHaveCount(0)
  await expect(
    share.getByRole("button", { name: "Share with client" }),
  ).toBeDisabled()
  await share.getByLabel("Title", { exact: true }).fill("Final brand guide")
  await share
    .getByLabel("Description", { exact: true })
    .fill("Includes the approved palette.")
  await share.getByLabel("File (optional)", { exact: true }).setInputFiles({
    name: "final-guide.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Brand guide"),
  })
  await share.getByRole("button", { name: "Share with client" }).click()
  await expect(page.getByText("Sent to client", { exact: true })).toBeVisible()
  await expect(composer).toHaveValue("Keep this draft")
  expect(state.sends).toBe(0)
})

test("an assigned sender shares a deliverable without attaching a file", async ({
  page,
}) => {
  const state = await projectChat(page, "STAFF", { canRelease: true })
  await page.route(
    "**/api/project-workspace/group%3Aworkspace-1/projects/project-1/deliverables",
    async (route) => {
      expect(route.request().postDataJSON()).toEqual({
        title: "Handoff complete",
        description: "Delivered during the client meeting.",
        uploadId: expect.any(String),
      })
      state.messages.push({
        ...state.messages[0],
        id: "shared-record",
        body: "Shared a deliverable.",
        deliverable: {
          id: "guide",
          title: "Handoff complete",
          fileName: null,
          fileId: null,
          kind: "delivery",
        },
      })
      await route.fulfill({ json: { id: "workspace-1", workstreams: [] } })
    },
  )
  await page.goto("/messages?project=project-1")
  await page.getByRole("button", { name: "Open project tools" }).click()
  await page.getByRole("menuitem", { name: "Share deliverable" }).click()
  const share = page.getByRole("dialog", { name: "Share deliverable" })
  await share.getByLabel("Title", { exact: true }).fill("Handoff complete")
  await share
    .getByLabel("Description", { exact: true })
    .fill("Delivered during the client meeting.")
  await share.getByRole("button", { name: "Share with client" }).click()
  await expect(page.getByText("Sent to client", { exact: true })).toBeVisible()
  expect(state.uploads).toHaveLength(0)
})

test("department head sends a consultation from the project tools", async ({
  page,
}) => {
  const state = await projectChat(page, "STAFF", { isDepartmentHead: true })
  await page.route(
    "**/api/project-conversations/project-1/meetings",
    async (route) => {
      expect(route.request().method()).toBe("POST")
      const { clientActionId, startsAt, endsAt, location, notes } = route
        .request()
        .postDataJSON() as {
        clientActionId: string
        startsAt: string
        endsAt: string
        location: string
        notes: string
      }
      expect(Date.parse(endsAt) - Date.parse(startsAt)).toBe(30 * 60_000)
      const createdAt = new Date().toISOString()
      const meeting = {
        id: "consultation",
        conversationId: null,
        startsAt,
        endsAt,
        location,
        notes,
        status: "SCHEDULED" as const,
        version: 0,
        proposedStartsAt: null,
        rescheduleNote: null,
        createdAt,
        updatedAt: createdAt,
        bookings: [],
      }
      state.messages.push({
        ...state.messages[0],
        id: "consultation-message",
        clientMessageId: clientActionId,
        body: "Scheduled a consultation.",
        createdAt,
        meeting,
      })
      await route.fulfill({ status: 201, json: { meeting } })
    },
  )
  await page.goto("/messages?project=project-1")
  const tools = page.getByRole("button", { name: "Open project tools" })
  const composer = page.getByRole("textbox", { name: "Message Website launch" })
  await composer.fill("Keep this draft")
  await tools.click()
  await expect(
    page.getByRole("menuitem", { name: "Share deliverable", exact: true }),
  ).toHaveCount(0)
  await page
    .getByRole("menuitem", { name: "Schedule consultation/meeting" })
    .click()
  const scheduler = page.getByRole("dialog", { name: "Project consultation" })
  await scheduler
    .getByLabel("Meeting topic", { exact: true })
    .fill("Review the handoff")
  const date = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10)
  await scheduler
    .getByLabel("Date and time", { exact: true })
    .fill(`${date}T14:00`)
  await scheduler
    .getByLabel("Meeting link or location")
    .fill("https://example.com/consultation")
  await scheduler.getByRole("button", { name: "Send invitation" }).click()
  await expect(scheduler).toHaveCount(0)
  await expect(
    page.getByText("Review the handoff", { exact: true }),
  ).toBeVisible()
  await expect(
    page.getByRole("link", { name: "Join meeting" }),
  ).toHaveAttribute("href", "https://example.com/consultation")
  await expect(composer).toHaveValue("Keep this draft")
  expect(state.sends).toBe(0)
})
