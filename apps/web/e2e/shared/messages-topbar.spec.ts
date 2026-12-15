import { expect, test } from "@playwright/test"
import { configureRegressionTest, restoreSession } from "../regression-support"

configureRegressionTest()

for (const appearance of ["light", "dark"] as const) {
  test(`topbar menus restore focus only for keyboard dismissal in ${appearance} mode`, async ({
    page,
  }) => {
    await restoreSession(page, "USER")
    await page.goto("/dashboard")
    await page.evaluate((value) => {
      document.body.dataset.portalAppearance = value
    }, appearance)
    for (const name of ["Notifications", "Messages"]) {
      const trigger = page.locator(
        `[data-portal-topbar] button[aria-label^="${name}"]`,
      )
      await trigger.click()
      await expect(trigger).toHaveAttribute("data-state", "open")
      const main = await page.locator("main").boundingBox()
      if (!main) throw new Error("Dashboard has no bounds")
      await page.mouse.click(main.x + 5, main.y + 5)
      await expect(trigger).toHaveAttribute("data-state", "closed")
      await expect(trigger).not.toBeFocused()
      await expect(trigger).toHaveCSS("outline-style", "none")
      await trigger.focus()
      await page.keyboard.press("Enter")
      await expect(trigger).toHaveAttribute("data-state", "open")
      await page.keyboard.press("Escape")
      await expect(trigger).toBeFocused()
      await expect(trigger).toHaveCSS("outline-style", "solid")
    }
  })
}

for (const role of ["USER", "STAFF", "ADMIN", "SUPERADMIN"] as const) {
  test(`${role} sees unread chat totals in the topbar`, async ({ page }) => {
    await page.clock.install()
    await restoreSession(page, role)
    let requests = 2
    let internal = 3
    let unavailable = false
    let internalReads = 0
    let requestReads = 0
    await page.route("**/api/request-conversations", (route) => {
      requestReads++
      return route.fulfill(
        unavailable
          ? { status: 503, json: { error: "Temporarily unavailable" } }
          : {
              json: {
                conversations: [],
                nextCursor: null,
                unreadCount: requests,
              },
            },
      )
    })
    await page.route("**/api/internal-conversations", (route) => {
      internalReads++
      return route.fulfill({
        json: { conversations: [], nextCursor: null, unreadCount: internal },
      })
    })
    await page.route("**/api/internal-conversations/contacts", (route) =>
      route.fulfill({ json: [] }),
    )
    await page.goto("/messages")
    const topbar = page.getByRole("banner")
    const initialCount = role === "USER" ? 2 : 5
    await expect(
      topbar.getByRole("button", {
        name: `Messages, ${initialCount} unread`,
        exact: true,
      }),
    ).toHaveText(String(initialCount))
    if (role === "USER") expect(internalReads).toBe(0)
    expect(requestReads).toBe(1)

    requests = 101
    await page.clock.fastForward(30_000)
    const largeCount = role === "USER" ? 101 : 104
    await expect(
      topbar.getByRole("button", {
        name: `Messages, ${largeCount} unread`,
        exact: true,
      }),
    ).toHaveText("99+")

    // A failed refresh keeps the last known total instead of clearing the badge.
    unavailable = true
    await page.clock.fastForward(30_000)
    await expect(
      topbar.getByRole("button", {
        name: `Messages, ${largeCount} unread`,
        exact: true,
      }),
    ).toHaveText("99+")

    unavailable = false
    requests = 0
    internal = 0
    await page.clock.fastForward(30_000)
    const trigger = topbar.getByRole("button", {
      name: "Messages",
      exact: true,
    })
    await expect(trigger).toBeVisible()
    await expect(trigger.locator("span")).toHaveCount(0)
    await trigger.click()
    const menu = page.getByRole("menu", { name: "Messages", exact: true })
    await expect(menu).toBeVisible()
    await menu.getByRole("menuitem", { name: "View all messages" }).click()
    await expect(page).toHaveURL(
      role === "USER"
        ? /\/messages$/
        : role === "STAFF"
          ? /\/messages\?scope=project$/
          : /\/messages\?mode=internal$/,
    )
  })
}

test("the Messages menu shows the five latest chats and opens the selected thread", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 820 })
  await restoreSession(page, "USER")
  const timestamp = (day: number) => `2026-11-${day}T08:00:00.000Z`
  const services = [21, 26, 22, 25, 23, 24].map((day) => ({
    id: `service-${day}`,
    service: { name: `Service chat ${day}` },
    updatedAt: timestamp(day),
    lastMessage: { body: `Message ${day}`, createdAt: timestamp(day) },
    unreadCount: day === 26 || day === 21 ? 1 : 0,
  }))
  await page.route("**/api/request-conversations", (route) =>
    route.fulfill({
      json: { conversations: services, nextCursor: null, unreadCount: 2 },
    }),
  )
  await page.route("**/api/project-conversations?*", (route) =>
    route.fulfill({
      json: {
        conversations: [
          {
            id: "project-27",
            name: "Project chat 27",
            participants: [],
            updatedAt: timestamp(29),
            lastMessage: { body: "Project update", createdAt: timestamp(27) },
            unreadCount: 0,
          },
        ],
        nextCursor: null,
        unreadCount: 0,
      },
    }),
  )
  await page.route("**/api/inquiry-conversations?*", (route) =>
    route.fulfill({
      json: {
        conversations: [
          {
            id: "inquiry-28",
            service: { id: "inquiry-service", name: "Inquiry chat 28" },
            lastMessage: { body: "Inquiry reply", createdAt: timestamp(28) },
            unreadCount: 0,
          },
        ],
        nextCursor: null,
        unreadCount: 0,
      },
    }),
  )
  await page.goto("/messages")
  const trigger = page
    .getByRole("banner")
    .getByRole("button", { name: "Messages, 2 unread" })
  await expect(trigger).toBeVisible()
  await trigger.focus()
  await trigger.press("Enter")
  const menu = page.getByRole("menu", { name: "Messages, 2 unread" })
  const items = menu
    .getByRole("group", { name: "Recent chats" })
    .getByRole("menuitem")
  await expect(items).toHaveText([
    /Inquiry chat 28.*Inquiry reply/,
    /Project chat 27.*Project update/,
    /Unread.*Service chat 26.*Message 26/,
    /Service chat 25.*Message 25/,
    /Service chat 24.*Message 24/,
  ])
  const bounds = await menu.boundingBox()
  expect(bounds?.x).toBeGreaterThanOrEqual(12)
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(378)

  const categories = menu.getByRole("group", { name: "Chat category" })
  const category = (name: string) =>
    categories.getByRole("menuitemradio", { name, exact: true })
  const unread = menu.getByRole("menuitemcheckbox", { name: /^Unread/ })
  await expect(category("All")).toHaveAttribute("aria-checked", "true")
  await expect(unread).toHaveAccessibleName("Unread (2)")
  await unread.focus()
  await unread.press("Enter")
  await expect(unread).toHaveAttribute("aria-checked", "true")
  await expect(items).toHaveText([/Service chat 26/, /Service chat 21/])
  await category("Projects").click()
  await expect(category("Projects")).toHaveAttribute("aria-checked", "true")
  await expect(unread).toHaveAccessibleName("Unread (0)")
  await expect(unread).toHaveAttribute("aria-checked", "true")
  await expect(menu.getByRole("status")).toHaveText("No recent unread chats.")
  await category("Services").click()
  await expect(unread).toHaveAccessibleName("Unread (2)")
  await expect(items).toHaveText([/Service chat 26/, /Service chat 21/])
  await unread.click()
  await expect(items).toHaveText([
    /Inquiry chat 28/,
    /Service chat 26/,
    /Service chat 25/,
    /Service chat 24/,
    /Service chat 23/,
  ])
  await category("Projects").click()
  await expect(items).toHaveText([/Project chat 27/])
  await category("Internal").click()
  await expect(menu.getByRole("status")).toHaveText("No recent chats.")
  await category("All").click()
  await page.keyboard.press("Escape")
  await expect(menu).toBeHidden()
  await expect(trigger).toBeFocused()
  await trigger.click()
  await menu.getByRole("menuitem", { name: /Project chat 27/ }).click()
  await expect(page).toHaveURL(/\/messages\?scope=project&project=project-27$/)
  await expect(menu).toBeHidden()
})
