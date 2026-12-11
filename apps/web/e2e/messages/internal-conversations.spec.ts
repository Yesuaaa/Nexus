import { expect, test, type Page } from "@playwright/test"
import type { InternalParticipant } from "../../src/features/request-conversations/api/internal-conversations-api"
import type { RequestMessage } from "../../src/features/request-conversations/api/request-conversations-api"
import { configureRegressionTest, restoreSession } from "../regression-support"
import { defaultPreferences } from "../../src/features/settings/api/settings-api"

configureRegressionTest()

async function internalChat(
  page: Page,
  role: "STAFF" | "ADMIN" | "SUPERADMIN",
) {
  await restoreSession(page, role, { account: { id: "sender-1" } })
  await page.route("**/api/auth/settings", (route) =>
    route.fulfill({ json: { preferences: defaultPreferences, sessions: [] } }),
  )
  const participant: InternalParticipant = {
    id: "recipient-1",
    fullName: "Dani Colleague",
    email: "dani@example.com",
    role: "STAFF",
    position: "Designer",
    isActive: true,
    accountDeletedAt: null,
    department: { id: "design", name: "Design" },
  }
  const state = {
    created: false,
    canSend: true,
    failAfterSave: false,
    failCreate: false,
    creates: [] as string[],
    sends: [] as { body: string; clientMessageId: string }[],
    messages: [] as RequestMessage[],
    unread: 0,
    reads: 0,
  }
  const history = () => ({
    conversation: participant,
    canSend: state.canSend,
    messages: state.messages,
    nextCursor: null,
  })
  await page.route("**/api/internal-conversations**", async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    expect(request.headers().authorization).toBe("Bearer test-session")
    if (path === "/api/internal-conversations/chat-1/events")
      return route.fulfill({
        contentType: "text/event-stream",
        body: "event: typing\ndata: {}\n\n",
      })
    if (path === "/api/internal-conversations/chat-1/typing")
      return route.fulfill({ status: 204 })
    if (path === "/api/internal-conversations/contacts") {
      expect(request.method()).toBe("GET")
      return route.fulfill({ json: [participant] })
    }
    if (path === "/api/internal-conversations" && request.method() === "GET")
      return route.fulfill({
        json: {
          conversations: state.created
            ? [
                {
                  id: "chat-1",
                  participant,
                  updatedAt: "2026-11-02T08:00:00Z",
                  lastMessage: state.messages.at(-1) ?? null,
                  unreadCount: state.unread,
                },
              ]
            : [],
          nextCursor: null,
          unreadCount: state.unread,
        },
      })
    if (path === "/api/internal-conversations" && request.method() === "POST") {
      const body = request.postDataJSON() as { recipientId: string }
      expect(body).toEqual({ recipientId: participant.id })
      state.creates.push(body.recipientId)
      if (state.failCreate)
        return route.fulfill({
          status: 503,
          json: { error: "Chat unavailable. Try again." },
        })
      state.created = true
      return route.fulfill({
        status: 201,
        json: { id: "chat-1", ...history() },
      })
    }
    if (
      path === "/api/internal-conversations/chat-1" &&
      request.method() === "GET"
    )
      return route.fulfill({ json: history() })
    if (path === "/api/internal-conversations/chat-1/read") {
      expect(request.method()).toBe("PATCH")
      state.reads++
      state.unread = 0
      return route.fulfill({
        json: { ok: true, unreadCount: 0, conversationUnreadCount: 0 },
      })
    }
    if (path === "/api/internal-conversations/chat-1/messages") {
      expect(request.method()).toBe("POST")
      const body = request.postDataJSON() as {
        body: string
        clientMessageId: string
      }
      expect(Object.keys(body).sort()).toEqual(["body", "clientMessageId"])
      state.sends.push(body)
      let message = state.messages.find(
        (item) => item.clientMessageId === body.clientMessageId,
      )
      if (!message) {
        message = {
          id: `message-${state.messages.length + 1}`,
          ...body,
          sender: { id: "sender-1", fullName: "Sender" },
          createdAt: new Date().toISOString(),
          editedAt: null,
          deletedAt: null,
          purgeAt: null,
        }
        state.messages.push(message)
      }
      if (state.failAfterSave) {
        state.failAfterSave = false
        return route.fulfill({
          status: 503,
          json: { error: "Connection interrupted. Retry your message." },
        })
      }
      return route.fulfill({ status: 201, json: { message } })
    }
    throw new Error(
      `Unexpected internal chat request: ${request.method()} ${path}`,
    )
  })
  await page.route("**/api/request-conversations", (route) =>
    route.fulfill({
      json: { conversations: [], nextCursor: null, unreadCount: 0 },
    }),
  )
  return state
}

test("Internal Messages separates current groups from read-only archives", async ({
  page,
}) => {
  await internalChat(page, "STAFF")
  const groupMessage = {
    id: "group-message",
    clientMessageId: "group-message",
    body: "The booking files are ready.",
    sender: { id: "recipient-1", fullName: "Dani Colleague" },
    createdAt: "2026-11-02T08:00:00Z",
    editedAt: null,
    deletedAt: null,
    purgeAt: null,
  } satisfies RequestMessage
  let archivedPageRequests = 0
  await page.route("**/api/internal-conversations**", (route) => {
    const { pathname, searchParams } = new URL(route.request().url())
    const archived =
      pathname.endsWith("/team-archive") ||
      searchParams.get("view") === "archived"
    const name = archived ? "Former Delivery Team" : "Launch Project"
    const id = archived ? "team-archive" : "staff-project"
    const group = {
      name,
      kind: archived ? "DEPARTMENT_TEAM" : "PROJECT_STAFF",
      archived,
    }
    if (pathname === "/api/internal-conversations") {
      const secondPage = searchParams.get("before") === "archive-cursor"
      if (archived && secondPage) archivedPageRequests++
      return route.fulfill({
        json: {
          conversations: [
            {
              id: archived && secondPage ? "older-team-archive" : id,
              participant: null,
              group:
                archived && secondPage
                  ? {
                      ...group,
                      name:
                        archivedPageRequests > 1
                          ? "Renamed Archived Team"
                          : "Older Archived Team",
                    }
                  : group,
              updatedAt: "2026-11-02T08:00:00Z",
              lastMessage: null,
              unreadCount: 0,
            },
          ],
          nextCursor: archived && !secondPage ? "archive-cursor" : null,
          unreadCount: 0,
        },
      })
    }
    if (pathname === `/api/internal-conversations/${id}`)
      return route.fulfill({
        json: {
          group,
          conversation: { fullName: name },
          canSend: !archived,
          archived,
          messages: [groupMessage],
          nextCursor: null,
        },
      })
    if (pathname.endsWith("/read"))
      return route.fulfill({
        json: { ok: true, unreadCount: 0, conversationUnreadCount: 0 },
      })
    if (pathname.endsWith("/events"))
      return route.fulfill({
        contentType: "text/event-stream",
        body: "event: connected\ndata: {}\n\n",
      })
    return route.fallback()
  })
  await page.goto("/messages?mode=internal")
  await page.getByRole("link", { name: "Launch Project" }).click()
  const message = page
    .getByRole("article")
    .filter({ hasText: groupMessage.body })
  await expect(
    message.getByText("Dani Colleague", { exact: true }),
  ).toBeVisible()
  await expect(
    message.getByText("Dani Colleague", { exact: true }),
  ).not.toHaveClass(/sr-only/)
  await expect(
    page.getByRole("textbox", { name: "Message Launch Project", exact: true }),
  ).toBeVisible()
  await page.getByRole("button", { name: "Archived conversations" }).click()
  await expect(page.getByRole("link", { name: "Launch Project" })).toHaveCount(
    0,
  )
  await page.getByRole("button", { name: "Load more chats" }).click()
  await expect(
    page.getByRole("link", { name: "Older Archived Team" }),
  ).toBeVisible()
  await page.evaluate(() => window.dispatchEvent(new Event("online")))
  await expect(
    page.getByRole("link", { name: "Renamed Archived Team" }),
  ).toBeVisible()
  await expect(page.getByRole("link", { name: "Launch Project" })).toHaveCount(
    0,
  )
  await page.getByRole("link", { name: "Former Delivery Team" }).click()
  await expect(
    message.getByText("Dani Colleague", { exact: true }),
  ).not.toHaveClass(/sr-only/)
  await expect(
    page.getByText("This chat is archived and read-only."),
  ).toBeVisible()
  await expect(page.getByRole("form", { name: "Send a message" })).toHaveCount(
    0,
  )
})

test("project staff chat attaches a file and lets the assigned Team Lead share it", async ({
  page,
}) => {
  await internalChat(page, "STAFF")
  const group = {
    kind: "PROJECT_STAFF",
    name: "Launch Project",
    archived: false,
  }
  const project = { id: "project-1", workspaceId: "group:workspace-1" }
  const deliverable = {
    id: "guide",
    title: "Brand guide",
    deliveryStatus: "NOT_SUBMITTED",
    workflowFileId: null as string | null,
    fileName: null as string | null,
  }
  let isLead = false
  const messages: RequestMessage[] = []
  await page.route("**/api/internal-conversations**", (route) => {
    const { pathname } = new URL(route.request().url())
    if (pathname === "/api/internal-conversations")
      return route.fulfill({
        json: {
          conversations: [
            {
              id: "staff-project",
              group,
              participant: null,
              unreadCount: 0,
              lastMessage: messages.at(-1) ?? null,
            },
          ],
          nextCursor: null,
          unreadCount: 0,
        },
      })
    if (pathname === "/api/internal-conversations/staff-project")
      return route.fulfill({
        json: {
          group,
          project,
          conversation: { fullName: group.name },
          canSend: true,
          canSubmitDeliverables: true,
          canShareDeliverables: isLead,
          deliverables: [
            {
              ...deliverable,
              canSendToClient:
                isLead && deliverable.deliveryStatus === "IN_REVIEW",
            },
          ],
          messages,
          nextCursor: null,
        },
      })
    if (pathname.endsWith("/read"))
      return route.fulfill({
        json: { ok: true, unreadCount: 0, conversationUnreadCount: 0 },
      })
    if (pathname.endsWith("/events"))
      return route.fulfill({
        contentType: "text/event-stream",
        body: ": ready\n\n",
      })
    return route.fallback()
  })
  const delivery =
    "**/api/project-workspace/group%3Aworkspace-1/projects/project-1/deliverables/guide"
  await page.route(delivery + "/attachment", async (route) => {
    const { name, internalConversationId, uploadId } = route
      .request()
      .postDataJSON() as {
      name: string
      internalConversationId: string
      uploadId: string
    }
    expect(internalConversationId).toBe("staff-project")
    Object.assign(deliverable, {
      deliveryStatus: "IN_REVIEW",
      workflowFileId: "file-1",
      fileName: name,
    })
    messages.push({
      id: "attachment-1",
      clientMessageId: uploadId,
      body: "Attached a deliverable.",
      sender: { id: "sender-1", fullName: "Sam Staff" },
      createdAt: new Date().toISOString(),
      editedAt: null,
      deletedAt: null,
      purgeAt: null,
      deliverable: {
        id: "guide",
        title: "Brand guide",
        fileName: name,
        fileId: "file-1",
        kind: "submission",
      },
    })
    await route.fulfill({ status: 201, json: {} })
  })
  await page.route(delivery + "/send", async (route) => {
    expect(route.request().postDataJSON()).toEqual({
      workflowFileId: "file-1",
      internalConversationId: "staff-project",
    })
    deliverable.deliveryStatus = "SENT_TO_CLIENT"
    await route.fulfill({ json: {} })
  })
  await page.goto("/messages?mode=internal")
  await page.getByRole("link", { name: "Launch Project" }).click()
  const tools = page.getByRole("button", { name: "Open project tools" })
  await tools.click()
  await expect(
    page.getByRole("menuitem", { name: "Share deliverable" }),
  ).toHaveCount(0)
  await page.getByRole("menuitem", { name: "Attach file" }).click()
  await page.locator('input[type="file"]').setInputFiles({
    name: "guide.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Brand guide"),
  })
  await page.getByRole("button", { name: "Attach file", exact: true }).click()
  const chat = page.getByRole("log", { name: "Internal conversation messages" })
  await expect(chat.getByText("guide.txt", { exact: true })).toBeVisible()
  await expect(
    chat.getByText("Visible to staff only", { exact: true }),
  ).toBeVisible()
  isLead = true
  await page.reload()
  await tools.click()
  await page.getByRole("menuitem", { name: "Share deliverable" }).click()
  await expect(
    page.getByRole("combobox", { name: "Deliverable to share" }),
  ).toHaveText("Brand guide · guide.txt")
  await page.getByRole("button", { name: "Share with client" }).click()
  await expect(
    page.getByRole("dialog", { name: "Share deliverable" }),
  ).toHaveCount(0)
  expect(deliverable.deliveryStatus).toBe("SENT_TO_CLIENT")
  await expect(
    chat.getByText("Visible to staff only", { exact: true }),
  ).toBeVisible()
})

for (const width of [1440, 390]) {
  test(`internal conversation search filters colleagues and retains the open thread at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 })
    const state = await internalChat(page, "STAFF")
    state.created = true
    state.unread = 3
    await page.goto("/messages?mode=internal")
    const rail = page.getByRole("navigation", {
      name: "Conversations",
      exact: true,
    })
    const search = rail.getByRole("searchbox", {
      name: "Search conversations",
      exact: true,
    })
    if (width >= 768) {
      await rail
        .getByRole("button", { name: "Collapse conversations", exact: true })
        .click()
      await rail
        .getByRole("button", { name: "Search conversations", exact: true })
        .click()
      await expect(search).toBeFocused()
    }
    await search.fill("  DANI   designer  ")
    const colleague = rail.getByRole("link", { name: /^Dani Colleague/ })
    await expect(colleague).toBeVisible()
    await expect(colleague).toHaveAttribute(
      "aria-label",
      "Dani Colleague, 3 unread messages",
    )
    await search.fill("no-such-colleague")
    await expect(
      rail.getByText("No conversations found.", { exact: true }),
    ).toBeVisible()
    await expect(colleague).toHaveCount(0)
    expect(state.reads).toBe(0)
    await rail
      .getByRole("button", { name: "Clear conversation search", exact: true })
      .click()
    await colleague.click()
    await expect(
      page.getByRole("region", { name: "Internal conversation", exact: true }),
    ).toBeVisible()
    if (width < 768)
      await page
        .getByRole("link", { name: "All internal conversations", exact: true })
        .click()
    await search.fill("no-such-colleague")
    if (width >= 768)
      await expect(
        page.getByRole("region", {
          name: "Internal conversation",
          exact: true,
        }),
      ).toBeVisible()
    expect(state.creates).toHaveLength(0)
  })
}

for (const width of [1440, 390]) {
  test(`Internal Messages shares the same thread across Admin modules at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 })
    const state = await internalChat(page, "ADMIN")
    for (const moduleName of ["Service Operations", "People & HR"]) {
      await page.goto("/module")
      // Keyboard focus brings the requested card into the visible carousel slot.
      await page
        .getByRole("link", {
          name: `Open ${moduleName} workspace`,
          exact: true,
        })
        .focus()
      await page
        .getByRole("link", {
          name: `Open ${moduleName} workspace`,
          exact: true,
        })
        .click()
      if (width < 768)
        await page.getByRole("button", { name: "Open navigation menu" }).click()
      const menu = page.getByRole("navigation", {
        name: "Main menu",
        exact: true,
      })
      await expect(menu.getByText("Shared", { exact: true })).toBeVisible()
      await menu
        .getByRole("link", { name: "Internal Messages", exact: true })
        .click()
      await expect(page).toHaveURL(/\/messages\?mode=internal$/)
      await expect(page.locator("#app-sidebar")).toHaveCount(0)
      const rail = page.getByRole("navigation", {
        name: "Conversations",
        exact: true,
      })
      if (!state.created) {
        await page
          .getByRole("button", { name: "Dani Colleague Designer", exact: true })
          .click()
        await page
          .getByRole("textbox", { name: "Message Dani Colleague", exact: true })
          .fill("Shared across workspaces")
        await page
          .getByRole("button", { name: "Send message", exact: true })
          .click()
      } else {
        await rail
          .getByRole("link", { name: "Dani Colleague", exact: true })
          .click()
      }
      await expect(page).toHaveURL(/\/messages\?mode=internal&internal=chat-1$/)
      await expect(
        page
          .getByRole("region", { name: "Internal conversation" })
          .getByRole("article"),
      ).toContainText("Shared across workspaces")
    }
    expect(state.creates).toEqual(["recipient-1"])
    expect(state.sends).toHaveLength(1)
    expect(state.messages).toHaveLength(1)
  })
}

for (const role of ["STAFF", "SUPERADMIN"] as const) {
  test(`${role} can open shared Internal Messages from its module`, async ({
    page,
  }) => {
    await internalChat(page, role)
    await page.goto(role === "STAFF" ? "/project-workspace" : "/accounts")
    await page
      .getByRole("navigation", { name: "Main menu", exact: true })
      .getByRole("link", { name: "Internal Messages", exact: true })
      .click()
    await expect(page).toHaveURL(/\/messages\?mode=internal$/)
    await expect(
      page.getByRole("button", {
        name: "Dani Colleague Designer",
        exact: true,
      }),
    ).toBeVisible()
  })
}

test("clients cannot open internal conversation presentation or controls", async ({
  page,
}) => {
  await restoreSession(page, "USER")
  const internalRequests: string[] = []
  page.on("request", (request) => {
    if (
      new URL(request.url()).pathname.startsWith("/api/internal-conversations")
    )
      internalRequests.push(request.url())
  })
  await page.goto("/messages?mode=internal&internal=chat-1")
  await expect(
    page.getByRole("heading", { name: "Messages", exact: true }),
  ).toBeVisible()
  await expect(
    page.getByRole("region", { name: "Internal conversation" }),
  ).toHaveCount(0)
  await expect(
    page.getByRole("link", { name: "Internal Messages", exact: true }),
  ).toHaveCount(0)
  await expect(
    page.getByRole("button", {
      name: "Open internal conversations",
      exact: true,
    }),
  ).toHaveCount(0)
  expect(internalRequests).toEqual([])
})

for (const role of ["STAFF", "ADMIN", "SUPERADMIN"] as const) {
  for (const width of [1440, 390]) {
    test(`${role} starts an internal chat and retries a saved message at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 })
      const state = await internalChat(page, role)
      await page.goto("/messages?mode=internal")
      await page
        .getByRole("button", { name: "Dani Colleague Designer", exact: true })
        .click()
      await expect(page).toHaveURL(/\/messages\?mode=internal&internal=chat-1$/)
      const chat = page.getByRole("region", { name: "Internal conversation" })
      const input = chat.getByRole("textbox", {
        name: "Message Dani Colleague",
        exact: true,
      })
      const send = chat.getByRole("button", {
        name: "Send message",
        exact: true,
      })
      await expect(send).toBeDisabled()
      await input.fill("   ")
      await expect(send).toBeDisabled()
      await expect(input).toHaveAttribute("maxlength", "4000")
      const body = "Hello Dani\n<script>alert('plain text')</script>"
      await input.fill(body)
      state.failAfterSave = true
      await send.click()
      await expect(
        page.getByText("Connection interrupted. Retry your message.", {
          exact: true,
        }),
      ).toBeVisible()
      await expect(chat.getByRole("alert")).toHaveCount(0)
      await expect(input).toHaveValue(body)
      await send.click()
      await expect(input).toHaveValue("")
      await expect(chat.getByRole("article")).toHaveCount(1)
      await expect(chat.getByRole("article")).toContainText(body)
      await expect(chat.getByRole("article").locator("script")).toHaveCount(0)
      expect(state.sends).toHaveLength(2)
      expect(state.sends[1]).toEqual(state.sends[0])
      expect(state.sends[0].clientMessageId).toMatch(/^[0-9a-f-]{36}$/)
      expect(state.messages).toHaveLength(1)
      await page.reload()
      await expect(chat.getByRole("article")).toHaveCount(1)
      if (width === 390)
        await chat
          .getByRole("link", {
            name: "All internal conversations",
            exact: true,
          })
          .click()
      else await page.goto("/messages?mode=internal")
      const navigation = page.getByRole("navigation", {
        name: "Conversations",
        exact: true,
      })
      await expect(
        navigation.getByRole("link", { name: "Dani Colleague", exact: true }),
      ).toHaveCount(1)
      await expect(
        navigation.getByRole("button", {
          name: "Dani Colleague Designer",
          exact: true,
        }),
      ).toHaveCount(0)
      expect(state.creates).toEqual(["recipient-1"])
      if (role === "STAFF" && width === 1440) {
        await navigation
          .getByRole("button", { name: "Collapse conversations", exact: true })
          .click()
        await expect(
          navigation.getByRole("button", {
            name: "Expand conversations",
            exact: true,
          }),
        ).toBeVisible()
      }
      const clientChats = navigation.getByRole("link", {
        name: "Back to client chats",
        exact: true,
      })
      await expect(clientChats).toHaveCount(0)
      await expect(
        navigation.getByRole("button", {
          name: "Open internal conversations",
          exact: true,
        }),
      ).toHaveCount(0)
      await expect(
        navigation.getByRole("link", { name: "Dani Colleague", exact: true }),
      ).toBeVisible()
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true)
    })
  }
}

test("internal chat creation failure can be retried without navigating to an absent thread", async ({
  page,
}) => {
  const state = await internalChat(page, "STAFF")
  state.failCreate = true
  await page.goto("/messages?mode=internal")
  const contact = page.getByRole("button", {
    name: "Dani Colleague Designer",
    exact: true,
  })
  await contact.click()
  await expect(
    page.getByText("Chat unavailable. Try again.", { exact: true }),
  ).toBeVisible()
  await expect(
    page
      .getByRole("navigation", { name: "Conversations", exact: true })
      .getByRole("alert"),
  ).toHaveCount(0)
  await expect(page).toHaveURL(/\/messages\?mode=internal$/)
  expect(state.created).toBe(false)
  state.failCreate = false
  await page.reload()
  await page
    .getByRole("button", { name: "Dani Colleague Designer", exact: true })
    .click()
  await expect(page).toHaveURL(/internal=chat-1$/)
  expect(state.creates).toEqual(["recipient-1", "recipient-1"])
})

test("internal chat polling receives replies, clears unread state and disables unavailable recipients", async ({
  page,
}) => {
  await page.clock.install()
  const state = await internalChat(page, "ADMIN")
  state.created = true
  await page.goto("/messages?mode=internal&internal=chat-1")
  const chat = page.getByRole("region", { name: "Internal conversation" })
  await expect(chat.getByRole("textbox")).toBeVisible()
  state.messages.push({
    id: "reply-1",
    clientMessageId: "reply-id",
    body: "Incoming colleague reply",
    sender: { id: "recipient-1", fullName: "Dani Colleague" },
    createdAt: new Date().toISOString(),
    editedAt: null,
    deletedAt: null,
    purgeAt: null,
  })
  state.unread = 1
  await page.clock.fastForward(15_000)
  await expect(chat.getByRole("article")).toContainText(
    "Incoming colleague reply",
  )
  await expect.poll(() => state.reads).toBe(1)
  expect(state.unread).toBe(0)
  await expect(
    page
      .getByRole("navigation", { name: "Conversations", exact: true })
      .getByRole("link", { name: "Dani Colleague", exact: true }),
  ).toBeVisible()
  state.canSend = false
  await page.clock.fastForward(15_000)
  await expect(
    chat.getByText("Messaging is unavailable for this account.", {
      exact: true,
    }),
  ).toBeVisible()
  await expect(chat.getByRole("textbox")).toHaveCount(0)
  await expect(chat.getByRole("article")).toContainText(
    "Incoming colleague reply",
  )
  expect(state.sends).toEqual([])
})

test("an access revocation event immediately hides the open internal conversation", async ({
  page,
}) => {
  const state = await internalChat(page, "STAFF")
  state.created = true
  state.messages.push({
    id: "private-message",
    clientMessageId: "private-message",
    body: "Previously visible message",
    sender: { id: "recipient-1", fullName: "Dani Colleague" },
    createdAt: new Date().toISOString(),
    editedAt: null,
    deletedAt: null,
    purgeAt: null,
  })
  const revoke = Promise.withResolvers<void>()
  await page.route(
    "**/api/internal-conversations/chat-1/events",
    async (route) => {
      await revoke.promise
      await route.fulfill({
        contentType: "text/event-stream",
        body: "event: access-revoked\ndata: {}\n\n",
      })
    },
  )
  try {
    await page.goto("/messages?mode=internal&internal=chat-1")
    const chat = page.getByRole("region", { name: "Internal conversation" })
    await expect(chat.getByText("Previously visible message")).toBeVisible()
    revoke.resolve()
    await expect(
      chat.getByText("You no longer have access to this conversation."),
    ).toBeVisible()
    await expect(chat.getByText("Previously visible message")).toHaveCount(0)
    await expect(chat.getByRole("textbox")).toHaveCount(0)
  } finally {
    revoke.resolve()
  }
})

test("collapsed internal rail keeps chats and contacts within its width", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const state = await internalChat(page, "STAFF")
  state.created = true
  state.unread = 3
  await page.route("**/api/internal-conversations/contacts", (route) =>
    route.fulfill({
      json: [
        {
          id: "recipient-2",
          fullName: "Alex Department Colleague With A Long Name",
          email: "alex@example.com",
          role: "STAFF",
          position: "Senior Designer",
          isActive: true,
          accountDeletedAt: null,
          department: { id: "design", name: "Design" },
        },
        ...Array.from({ length: 20 }, (_, index) => ({
          id: `extra-contact-${index}`,
          fullName: `Department colleague ${index}`,
          email: `colleague${index}@example.com`,
          role: "STAFF",
          position: "Staff",
          isActive: true,
          accountDeletedAt: null,
          department: { id: "design", name: "Design" },
        })),
      ],
    }),
  )
  await page.goto("/messages?mode=internal")
  const nav = page.getByRole("navigation", {
    name: "Conversations",
    exact: true,
  })
  await nav
    .getByRole("button", { name: "Collapse conversations", exact: true })
    .click()
  const chat = nav.getByRole("link", {
    name: "Dani Colleague, 3 unread messages",
    exact: true,
  })
  const contact = nav.getByRole("button", {
    name: "Alex Department Colleague With A Long Name Senior Designer",
    exact: true,
  })
  await expect(chat).toBeVisible()
  await expect(contact).toBeVisible()
  await expect(nav.getByText("Internal chats", { exact: true })).toBeHidden()
  await expect(nav.getByText("Start a chat", { exact: true })).toBeHidden()
  await expect(nav.getByText("Senior Designer", { exact: true })).toBeHidden()
  const list = nav.locator("#conversation-list")
  await expect
    .poll(() =>
      list.evaluate((element) => element.scrollHeight > element.clientHeight),
    )
    .toBe(true)
  await expect
    .poll(() =>
      list.evaluate((element) => element.scrollWidth <= element.clientWidth),
    )
    .toBe(true)
  const railBox = await nav.boundingBox()
  for (const row of [chat, contact]) {
    const box = await row.boundingBox()
    expect(box!.x).toBeGreaterThanOrEqual(railBox!.x)
    expect(box!.x + box!.width).toBeLessThanOrEqual(railBox!.x + railBox!.width)
  }
  await page.screenshot({ path: "test-results/internal-rail-collapsed.png" })
  await nav
    .getByRole("button", { name: "Expand conversations", exact: true })
    .click()
  await expect(nav.getByText("Internal chats", { exact: true })).toBeVisible()
  await expect(nav.getByText("Start a chat", { exact: true })).toBeVisible()
  await expect(nav.getByText("Senior Designer", { exact: true })).toBeVisible()
})

test("reading an internal chat clears its conversation badge immediately", async ({
  page,
}) => {
  const state = await internalChat(page, "STAFF")
  state.created = true
  state.unread = 3
  state.messages.push({
    id: "unread-reply",
    clientMessageId: "unread-reply",
    body: "Please review this update",
    sender: { id: "recipient-1", fullName: "Dani Colleague" },
    createdAt: new Date().toISOString(),
    editedAt: null,
    deletedAt: null,
    purgeAt: null,
  })
  await page.goto("/messages?mode=internal")
  const conversations = page.getByRole("navigation", {
    name: "Conversations",
    exact: true,
  })
  await conversations
    .getByRole("link", {
      name: "Dani Colleague, 3 unread messages",
      exact: true,
    })
    .click()
  await expect(
    conversations.getByRole("link", {
      name: "Dani Colleague",
      exact: true,
    }),
  ).toBeVisible()
  expect(state.unread).toBe(0)
})
