import { expect, test } from "@playwright/test"
import { configureRegressionTest, restoreSession } from "../regression-support"

configureRegressionTest()
test.use({ hasTouch: true })

test("a corrected draft sends the corrected text after a failed attempt", async ({
  page,
}) => {
  await restoreSession(page, "USER", { account: { id: "inquiry-client" } })
  const service = { id: "design", name: "Website Design", isActive: true }
  const client = { id: "inquiry-client", fullName: "Client" }
  const details = {
    id: "inquiry-1",
    client,
    service,
    canSend: true,
    hasResponders: true,
  }
  const messages: object[] = []
  const sends: { body: string; clientMessageId: string }[] = []
  await page.route("**/api/inquiry-conversations**", async (route) => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith("/events")) return route.fulfill({ status: 503 })
    if (url.pathname.endsWith("/typing")) return route.fulfill({ status: 204 })
    if (url.pathname.endsWith("/read"))
      return route.fulfill({
        json: { unreadCount: 0, conversationUnreadCount: 0 },
      })
    if (url.pathname.endsWith("/unread"))
      return route.fulfill({ json: { unreadCount: 0 } })
    if (url.pathname === "/api/inquiry-conversations/services")
      return route.fulfill({ json: [] })
    if (url.pathname === "/api/inquiry-conversations")
      return route.fulfill({
        json: { conversations: [], nextCursor: null, unreadCount: 0 },
      })
    if (url.pathname === "/api/inquiry-conversations/services/design")
      return route.fulfill({ json: { ...details, messages, nextCursor: null } })
    if (
      url.pathname === "/api/inquiry-conversations/services/design/messages"
    ) {
      const input = route.request().postDataJSON() as {
        body: string
        clientMessageId: string
      }
      sends.push(input)
      if (sends.length === 1 || sends.length === 3)
        return route.fulfill({ status: 503, json: { error: "Unavailable" } })
      const message = {
        ...input,
        id: "sent",
        sender: client,
        createdAt: new Date().toISOString(),
        editedAt: null,
        deletedAt: null,
        purgeAt: null,
      }
      messages.push(message)
      return route.fulfill({ status: 201, json: { id: details.id, message } })
    }
    throw new Error(`Unexpected inquiry request: ${url.pathname}`)
  })
  await page.goto("/messages?mode=inquiry&service=design")
  const input = page.getByRole("textbox", { name: "Message Website Design" })
  await input.fill("Original text")
  await page.getByRole("button", { name: "Send message" }).click()
  await expect.poll(() => sends.length).toBe(1)
  await input.fill("Corrected text")
  await page.getByRole("button", { name: "Send message" }).click()
  await expect.poll(() => sends.length).toBe(2)
  expect(sends[1]!.body).toBe("Corrected text")
  await expect(page.getByRole("log")).toContainText("Corrected text")
  await input.fill("Retry after reopening")
  await page.getByRole("button", { name: "Send message" }).click()
  await expect.poll(() => sends.length).toBe(3)
  await expect(
    page.getByText("Your text is saved here so you can retry."),
  ).toBeVisible()
  await page.reload()
  await expect(input).toHaveValue("Retry after reopening")
  await page.getByRole("button", { name: "Send message" }).click()
  await expect.poll(() => sends.length).toBe(4)
  expect(sends[3]!.clientMessageId).toBe(sends[2]!.clientMessageId)
})

test("a saved reply can be retried after its original is unsent", async ({
  page,
}) => {
  await restoreSession(page, "USER", { account: { id: "inquiry-client" } })
  const service = { id: "design", name: "Website Design", isActive: true }
  const client = { id: "inquiry-client", fullName: "Client" }
  const original = {
    id: "original",
    body: "Original question",
    clientMessageId: "original",
    sender: { id: "head", fullName: "Department Head" },
    createdAt: new Date().toISOString(),
    editedAt: null,
    deletedAt: null as string | null,
    purgeAt: null,
  }
  const messages = [original]
  const sends: { body: string; clientMessageId: string; replyToId?: string }[] =
    []
  await page.route("**/api/inquiry-conversations**", async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const details = {
      id: "inquiry-1",
      client,
      service,
      canSend: true,
      hasResponders: true,
    }
    if (url.pathname.endsWith("/unread"))
      return route.fulfill({ json: { unreadCount: 0 } })
    if (url.pathname.endsWith("/events")) return route.fulfill({ status: 503 })
    if (url.pathname.endsWith("/typing")) return route.fulfill({ status: 204 })
    if (url.pathname.endsWith("/read"))
      return route.fulfill({
        json: { unreadCount: 0, conversationUnreadCount: 0 },
      })
    if (url.pathname === "/api/inquiry-conversations/services")
      return route.fulfill({ json: [] })
    if (url.pathname === "/api/inquiry-conversations")
      return route.fulfill({
        json: {
          conversations: [
            { ...details, unreadCount: 0, lastMessage: original },
          ],
          nextCursor: null,
          unreadCount: 0,
        },
      })
    if (url.pathname === "/api/inquiry-conversations/services/design")
      return route.fulfill({ json: { ...details, messages, nextCursor: null } })
    if (
      url.pathname === "/api/inquiry-conversations/services/design/messages"
    ) {
      const input = request.postDataJSON() as {
        body: string
        clientMessageId: string
        replyToId?: string
      }
      sends.push(input)
      if (sends.length === 1) {
        original.deletedAt = new Date().toISOString()
        return route.fulfill({ status: 503, json: { error: "Response lost" } })
      }
      const message = {
        ...input,
        id: "saved-reply",
        sender: client,
        createdAt: new Date().toISOString(),
        editedAt: null,
        deletedAt: null,
        purgeAt: null,
      }
      messages.push(message)
      return route.fulfill({ status: 201, json: { id: "inquiry-1", message } })
    }
    throw new Error(`Unexpected inquiry request: ${url.pathname}`)
  })
  await page.goto("/messages?mode=inquiry&service=design")
  const chat = page.getByRole("region", { name: "Inquiry conversation" })
  await chat
    .getByRole("button", { name: /Actions for message from Department Head/ })
    .click()
  await page.getByRole("menuitem", { name: "Reply", exact: true }).click()
  const input = chat.getByRole("textbox", { name: "Message Website Design" })
  await input.fill("Saved reply")
  await chat.getByRole("button", { name: "Send message" }).click()
  await expect.poll(() => sends.length).toBe(1)
  await expect(chat.getByText("Original message unavailable")).toBeVisible({
    timeout: 10_000,
  })
  await input.fill("Changed draft")
  await expect(
    chat.getByRole("button", { name: "Send message" }),
  ).toBeDisabled()
  await input.fill("Saved reply")
  await chat.getByRole("button", { name: "Send message" }).click()
  await expect(chat.getByText("Saved reply", { exact: true })).toBeVisible()
  expect(sends).toHaveLength(2)
  expect(sends[1]).toEqual(sends[0])
})

for (const width of [1440, 390]) {
  test(`a client searches services and reopens the same inquiry at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 })
    await restoreSession(page, "USER", { account: { id: "inquiry-client" } })
    const service = { id: "design", name: "Website Design", isActive: true }
    const client = { id: "inquiry-client", fullName: "Client" }
    const details = { service, client, canSend: true, hasResponders: true }
    const messages: {
      id: string
      body: string
      clientMessageId: string
      sender: typeof client
      createdAt: string
    }[] = []
    let historyReads = 0
    let sends = 0
    await page.route("**/api/inquiry-conversations**", async (route) => {
      const request = route.request()
      const { pathname, searchParams } = new URL(request.url())
      expect(request.headers().authorization).toBe("Bearer test-session")
      const latest = messages.at(-1)
      switch (pathname) {
        case "/api/inquiry-conversations/unread":
          return route.fulfill({ json: { unreadCount: 0 } })
        case "/api/inquiry-conversations":
          return route.fulfill({
            json: {
              conversations:
                latest &&
                service.name
                  .toLowerCase()
                  .includes((searchParams.get("q") ?? "").toLowerCase())
                  ? [
                      {
                        ...details,
                        id: "inquiry-1",
                        unreadCount: 0,
                        lastMessage: latest,
                      },
                    ]
                  : [],
              nextCursor: null,
              unreadCount: 0,
            },
          })
        case "/api/inquiry-conversations/services":
          return route.fulfill({
            json: [
              ...(!latest ? [service] : []),
              { id: "recruiting", name: "Recruiting" },
            ],
          })
        case "/api/inquiry-conversations/services/design":
          historyReads++
          return route.fulfill({
            json: {
              ...details,
              id: latest ? "inquiry-1" : null,
              messages,
              nextCursor: null,
            },
          })
        case "/api/inquiry-conversations/services/design/messages": {
          sends++
          expect(request.method()).toBe("POST")
          const body = request.postDataJSON() as {
            body: string
            clientMessageId: string
          }
          const message = {
            ...body,
            id: "message-1",
            sender: client,
            createdAt: new Date().toISOString(),
          }
          messages.push(message)
          return route.fulfill({
            status: 201,
            json: { id: "inquiry-1", message },
          })
        }
        case "/api/inquiry-conversations/inquiry-1/read":
          expect(request.postDataJSON()).toEqual({ messageId: latest?.id })
          return route.fulfill({
            json: { unreadCount: 0, conversationUnreadCount: 0 },
          })
        case "/api/inquiry-conversations/events":
        case "/api/inquiry-conversations/inquiry-1/events":
          return route.fulfill({
            contentType: "text/event-stream",
            body: "event: connected\ndata: {}\n\n",
          })
        default:
          throw new Error(`Unexpected inquiry endpoint ${pathname}`)
      }
    })

    await page.goto("/dashboard")
    if (width < 768)
      await page.getByRole("button", { name: "Open navigation menu" }).click()
    const menu = page.getByRole("navigation", { name: "Main menu" })
    await expect(menu.getByRole("group", { name: "Services" })).toContainText(
      "Booked Requests",
    )
    await expect(
      menu.getByRole("group", { name: "Projects & Schedule" }),
    ).toContainText("My Projects")
    await expect(menu.getByRole("group", { name: "Messages" })).toContainText(
      "Inquiry Chat",
    )
    await page
      .getByRole("navigation", { name: "Main menu" })
      .getByRole("link", { name: "Inquiry Chat", exact: true })
      .click()
    const search = page.getByRole("searchbox", { name: "Search services" })
    await search.fill("website")
    await expect(
      page.getByRole("link", { name: "Ask about Recruiting" }),
    ).toHaveCount(0)
    await page.getByRole("link", { name: "Ask about Website Design" }).click()
    await page
      .getByRole("textbox", { name: "Message Website Design" })
      .fill("Can you redesign our site?")
    await page.getByRole("button", { name: "Send message" }).click()
    await expect(page.getByRole("log")).toContainText(
      "Can you redesign our site?",
    )
    const message = page
      .getByRole("log")
      .locator("article [tabindex='0']")
      .first()
    await expect(message.locator(".sr-only")).toContainText("Sent at")
    const timestamp = page.locator("span[data-hover-tooltip='true'] time")
    if (width < 768) {
      await message.tap()
      await expect(timestamp).toBeVisible()
      await page.getByRole("log").tap()
    } else {
      await page.keyboard.press("Tab")
      await message.focus()
      await expect(timestamp).toBeVisible()
      await page.keyboard.press("Escape")
    }
    await expect(timestamp).toHaveCount(0)
    if (width < 768) {
      await page.getByRole("link", { name: "All inquiries" }).click()
    } else {
      await expect(
        page.getByRole("link", { name: "Back to dashboard" }),
      ).toHaveAttribute("href", "/dashboard")
      await page.getByRole("link", { name: "Back to dashboard" }).click()
      await expect(page).toHaveURL(/\/dashboard$/)
      await page.goto("/messages?mode=inquiry")
    }
    await page
      .getByRole("link", { name: "Website Design, Service inquiry" })
      .click()
    await expect(page.getByRole("log")).toContainText(
      "Can you redesign our site?",
    )
    expect(sends).toBe(1)
    expect(historyReads).toBeGreaterThan(1)
  })
}

test("an inquiry waits for a visible tab and retries a failed read marker", async ({
  page,
}) => {
  await page.clock.install()
  await page.addInitScript(() => {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "hidden",
    })
  })
  await restoreSession(page, "USER", { account: { id: "inquiry-client" } })

  const id = "inquiry-1"
  const details = {
    id,
    service: { id: "design", name: "Website Design", isActive: true },
    client: { id: "inquiry-client", fullName: "Client" },
    canSend: true,
    hasResponders: true,
  }
  const message = {
    id: "reply-1",
    body: "We can help with your launch.",
    sender: { id: "design-head", fullName: "Design Head" },
    clientMessageId: "reply-1",
    createdAt: new Date().toISOString(),
  }
  let arrived = false
  let unreadCount = 1
  const readAttempts: string[] = []

  await page.route("**/api/inquiry-conversations**", (route) => {
    switch (new URL(route.request().url()).pathname) {
      case "/api/inquiry-conversations":
        return route.fulfill({
          json: {
            conversations: [{ ...details, lastMessage: message, unreadCount }],
            nextCursor: null,
            unreadCount,
          },
        })
      case "/api/inquiry-conversations/services":
        return route.fulfill({ json: [] })
      case "/api/inquiry-conversations/unread":
        return route.fulfill({ json: { unreadCount } })
      case "/api/inquiry-conversations/services/design":
        return route.fulfill({
          json: {
            ...details,
            messages: arrived ? [message] : [],
            nextCursor: null,
          },
        })
      case "/api/inquiry-conversations/events":
        return route.fulfill({
          status: 503,
          json: { error: "Live inbox unavailable" },
        })
      case `/api/inquiry-conversations/${id}/events`: {
        const firstUpdate = !arrived
        arrived = true
        return route.fulfill({
          contentType: "text/event-stream",
          body: firstUpdate ? "event: messages-changed\ndata: {}\n\n" : "",
        })
      }
      case `/api/inquiry-conversations/${id}/read`:
        readAttempts.push(route.request().postDataJSON().messageId)
        if (readAttempts.length === 1)
          return route.fulfill({ status: 503, json: { error: "Try again" } })
        unreadCount = 0
        return route.fulfill({
          json: { unreadCount, conversationUnreadCount: unreadCount },
        })
      default:
        throw new Error(`Unexpected inquiry endpoint ${route.request().url()}`)
    }
  })

  await page.goto("/messages?mode=inquiry&service=design")
  await expect(page.getByRole("log")).toContainText(message.body)
  await page.clock.fastForward(5_000)
  expect(readAttempts).toEqual([])

  const failedRead = page.waitForResponse(
    (response) => response.url().endsWith("/read") && response.status() === 503,
  )
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { value: "visible" })
    document.dispatchEvent(new Event("visibilitychange"))
  })
  await failedRead
  await page.clock.fastForward(5_000)
  await expect(
    page.getByRole("link", {
      name: "Website Design, Service inquiry",
      exact: true,
    }),
  ).toBeVisible()
  expect(readAttempts).toEqual([message.id, message.id])
})

test("a department head replies in a shared client inquiry", async ({
  page,
}) => {
  await restoreSession(page, "STAFF", {
    account: {
      id: "delivery-head",
      headOf: { id: "delivery", name: "Delivery" },
    },
  })
  await page.route("**/api/auth/profile", (route) =>
    route.fulfill({ status: 503, json: { error: "Profile unavailable" } }),
  )
  await page.route("**/api/request-inbox**", (route) =>
    route.fulfill({
      json: {
        department: { id: "delivery", name: "Delivery" },
        serviceRequests: [],
        total: 0,
        page: 1,
        pageSize: 10,
      },
    }),
  )
  const id = "shared-inquiry"
  const client = { id: "inquiry-client", fullName: "Alex Client" }
  const service = { id: "design", name: "Website Design", isActive: true }
  const details = { id, client, service, canSend: true, hasResponders: true }
  const makeMessage = (id: string, body: string, sender: typeof client) => ({
    id,
    body,
    sender,
    clientMessageId: id,
    createdAt: new Date().toISOString(),
    replyTo: null as {
      id: string
      body: string
      sender: typeof client
      deletedAt: null
    } | null,
    editedAt: null,
    deletedAt: null,
    purgeAt: null,
  })
  const messages = [
    makeMessage("first-question", "Do you handle launch support?", client),
    makeMessage("first-reply", "Our design team can help.", {
      id: "design-head",
      fullName: "Design Head",
    }),
  ]
  let typingSignals = 0
  let eventConnections = 0
  let accessRevoked = false
  let inboxUpdated = false
  const inboxEvent = Promise.withResolvers<void>()

  await page.route("**/api/inquiry-conversations**", async (route) => {
    const request = route.request()
    const { pathname } = new URL(request.url())
    if (pathname.endsWith("/unread"))
      return route.fulfill({ json: { unreadCount: 1 } })
    if (pathname.endsWith("/read"))
      return route.fulfill({
        json: { unreadCount: 0, conversationUnreadCount: 0 },
      })
    if (pathname === "/api/inquiry-conversations/events") {
      await inboxEvent.promise
      return route.fulfill({
        contentType: "text/event-stream",
        body: "event: messages-changed\ndata: {}\n\n",
      })
    }
    if (pathname.endsWith("/events"))
      return route.fulfill({
        contentType: "text/event-stream",
        body: eventConnections++ === 0 ? "event: typing\ndata: {}\n\n" : "",
      })
    if (pathname.endsWith("/typing")) {
      typingSignals++
      return route.fulfill({ status: 204 })
    }
    if (pathname.endsWith("/messages")) {
      const { body, replyToId } = request.postDataJSON() as {
        body: string
        replyToId?: string
      }
      expect(replyToId).toBe("first-question")
      const message = makeMessage("second-reply", body, {
        id: "delivery-head",
        fullName: "Delivery Head",
      })
      message.replyTo = { ...messages[0]!, deletedAt: null }
      messages.push(message)
      return route.fulfill({ status: 201, json: { id, message } })
    }
    if (pathname.endsWith(id)) {
      if (accessRevoked)
        return route.fulfill({
          status: 404,
          json: { error: "Inquiry not found" },
        })
      return route.fulfill({ json: { ...details, messages, nextCursor: null } })
    }
    expect(pathname).toBe("/api/inquiry-conversations")
    return route.fulfill({
      json: {
        conversations: [
          {
            ...details,
            unreadCount: inboxUpdated ? 2 : 1,
            lastMessage: messages.at(-1),
          },
        ],
        nextCursor: null,
        unreadCount: 1,
      },
    })
  })
  await page.goto("/profile")
  await expect(
    page
      .getByRole("navigation", { name: "Main menu" })
      .getByRole("link", { name: "Inquiry Chat", exact: true }),
  ).toHaveCount(0)
  await page.goto("/messages?mode=inquiry")
  await expect(
    page.getByRole("link", { name: "Back to dashboard" }),
  ).toHaveAttribute("href", "/request-inbox/overview")
  await page.goto("/request-inbox")
  await expect(
    page.getByRole("link", { name: "Inquiry Chat", exact: true }),
  ).toHaveAccessibleDescription("1 unread message")
  await page
    .getByRole("navigation", { name: "Main menu" })
    .getByRole("link", { name: "Inquiry Chat", exact: true })
    .click()
  await expect(page).toHaveURL(/\/messages\?mode=inquiry/)
  await expect(
    page.getByRole("link", { name: "Back to dashboard" }),
  ).toHaveAttribute("href", "/request-inbox/overview")
  await expect(
    page.getByRole("link", { name: "Alex Client, Website Design, 1 unread" }),
  ).toBeVisible()
  inboxUpdated = true
  inboxEvent.resolve()
  await page
    .getByRole("link", { name: "Alex Client, Website Design, 2 unread" })
    .click()
  const log = page.getByRole("log")
  await expect(
    page.getByRole("status", { name: "Someone is typing" }),
  ).toBeVisible()
  await expect(log).toContainText("Design Head")
  await expect(log).toContainText("Our design team can help.")
  await log
    .getByRole("button", { name: /Actions for message from Alex Client/ })
    .click()
  await page.getByRole("menuitem", { name: "Reply", exact: true }).click()
  await expect(page.getByText("Replying to Alex Client")).toBeVisible()
  await page
    .getByRole("textbox", { name: "Message Alex Client" })
    .fill("Delivery can help with launch.")
  await expect.poll(() => typingSignals).toBe(1)
  await expect(
    page.getByRole("status", { name: "Someone is typing" }),
  ).toBeHidden({ timeout: 8000 })
  await page.getByRole("button", { name: "Send message" }).click()
  await expect(log).toContainText("Delivery can help with launch.")
  await expect(
    log.getByRole("button", {
      name: "Jump to original message from Alex Client",
    }),
  ).toBeVisible()
  accessRevoked = true
  await expect(log).toBeHidden({ timeout: 8000 })
  await expect(
    page.getByRole("textbox", { name: "Message Alex Client" }),
  ).toBeHidden()
})
