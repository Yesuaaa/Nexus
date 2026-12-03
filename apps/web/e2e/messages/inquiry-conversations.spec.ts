import { expect, test } from "@playwright/test"
import { configureRegressionTest, restoreSession } from "../regression-support"

configureRegressionTest()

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
            json: [service, { id: "recruiting", name: "Recruiting" }],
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
    if (width < 768) {
      await page.getByRole("link", { name: "All inquiries" }).click()
    } else {
      await page.getByRole("link", { name: "Back to Messages" }).click()
      await page
        .getByRole("link", { name: "Inquiry Chat", exact: true })
        .click()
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

  await page.route("**/api/inquiry-conversations**", async (route) => {
    const request = route.request()
    const { pathname } = new URL(request.url())
    if (pathname.endsWith("/unread"))
      return route.fulfill({ json: { unreadCount: 1 } })
    if (pathname.endsWith("/read"))
      return route.fulfill({
        json: { unreadCount: 0, conversationUnreadCount: 0 },
      })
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
      const { body } = request.postDataJSON() as { body: string }
      const message = makeMessage("second-reply", body, {
        id: "delivery-head",
        fullName: "Delivery Head",
      })
      messages.push(message)
      return route.fulfill({ status: 201, json: { id, message } })
    }
    if (pathname.endsWith(id))
      return route.fulfill({ json: { ...details, messages, nextCursor: null } })
    expect(pathname).toBe("/api/inquiry-conversations")
    return route.fulfill({
      json: {
        conversations: [
          { ...details, unreadCount: 1, lastMessage: messages.at(-1) },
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
  await page.goto("/request-inbox")
  await page
    .getByRole("navigation", { name: "Main menu" })
    .getByRole("link", { name: "Inquiry Chat", exact: true })
    .click()
  await expect(page).toHaveURL(/\/messages\?mode=inquiry/)
  await page.getByRole("link", { name: "Back to Messages" }).click()
  const inquiries = page.getByRole("link", {
    name: "Inquiry Chat",
    exact: true,
  })
  await expect(inquiries).toHaveAccessibleDescription(
    "1 unread inquiry message",
  )
  await inquiries.click()
  await page
    .getByRole("link", { name: "Alex Client, Website Design, 1 unread" })
    .click()
  const log = page.getByRole("log")
  await expect(
    page.getByRole("status", { name: "Someone is typing" }),
  ).toBeVisible()
  await expect(log).toContainText("Design Head")
  await expect(log).toContainText("Our design team can help.")
  await page
    .getByRole("textbox", { name: "Message Alex Client" })
    .fill("Delivery can help with launch.")
  await expect.poll(() => typingSignals).toBe(1)
  await expect(
    page.getByRole("status", { name: "Someone is typing" }),
  ).toBeHidden({ timeout: 8000 })
  await page.getByRole("button", { name: "Send message" }).click()
  await expect(log).toContainText("Delivery can help with launch.")
})
