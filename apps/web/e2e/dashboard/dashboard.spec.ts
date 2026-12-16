import { expect, test } from "@playwright/test"
import {
  accountFor,
  configureRegressionTest,
  restoreSession,
} from "../regression-support"

configureRegressionTest()

type NotificationResponse = {
  notifications: {
    id: string
    requestId: string
    summary: string
    type: string
    entityId: string | null
    createdAt: string
    readAt: string | null
  }[]
  unreadCount: number
}

type NotificationFetchRecord = {
  signalPresent: boolean
  aborted: boolean
  abortEvents: number
  deferredResponse: boolean
  lateResponseReleased: boolean
  responseBodyParsed: boolean
}

type NotificationFetchControl = {
  requests: NotificationFetchRecord[]
  deferNextNotificationResponse: boolean
  releaseLateNotificationResponse?: (payload: NotificationResponse) => void
}

type WindowWithNotificationFetchControl = Window & {
  __pg020NotificationFetchControl?: NotificationFetchControl
}

for (const role of ["SUPERADMIN", "ADMIN", "STAFF", "USER"] as const) {
  test(
    role === "USER"
      ? "Dashboard renders its accessible shell for USER"
      : `Dashboard access for ${role} redirects to the workspace selector`,
    async ({ page }) => {
      await restoreSession(page, role)
      await page.route("**/api/request-conversations", (route) =>
        route.fulfill({
          json: { conversations: [], nextCursor: null, unreadCount: 2 },
        }),
      )
      await page.route("**/api/project-conversations?view=active", (route) =>
        route.fulfill({
          json: { conversations: [], nextCursor: null, unreadCount: 3 },
        }),
      )
      await page.goto("/dashboard")

      if (role !== "USER") {
        await expect(page).toHaveURL(/\/module$/)
        await expect(
          page.getByRole("main", { name: "Workspace selector", exact: true }),
        ).toBeVisible()
        await expect(
          page.getByRole("heading", { name: "Module", exact: true }),
        ).toBeVisible()
        return
      }

      await expect(page.locator(`[data-role="${role}"]`)).toBeVisible()
      await expect(
        page.getByRole("main", { name: "Client dashboard", exact: true }),
      ).toBeVisible()
      await expect(
        page
          .getByRole("navigation", { name: "Main menu" })
          .getByRole("link", { name: "Dashboard", exact: true }),
      ).toHaveAttribute("aria-current", "page")
      await expect(
        page.getByRole("button", { name: /^Notifications/ }),
      ).toBeVisible()
      await expect(
        page.getByRole("button", { name: /^Messages/ }),
      ).toBeVisible()
      await expect(
        page.getByRole("button", { name: "Account menu" }),
      ).toBeVisible()
      // PG-020-F001-A002-T001 and A005-T002: additive shell assertions.
      await expect(
        page.getByRole("heading", { name: "Welcome back, Test!", exact: true }),
      ).toBeVisible()
      await expect(
        page.getByText("Explore services to get started.", { exact: false }),
      ).toBeVisible()
      const messages = page.getByRole("button", {
        name: "Messages, 5 unread",
        exact: true,
      })
      await messages.click()
      await expect(
        page.getByRole("menuitem", { name: "View all messages" }),
      ).toHaveAttribute("href", "/messages")
      await page.keyboard.press("Escape")
      // PG-020-F001-A005-T001: preserve control assertion and inspect USER entries.
      await page
        .getByRole("button", { name: "Account menu", exact: true })
        .click()
      for (const [name, href] of [
        ["Profile", "/profile"],
        ["Billing Logs", "/billing-logs"],
        ["Settings", "/settings"],
      ]) {
        await expect(
          page.getByRole("menuitem", { name, exact: true }),
        ).toHaveAttribute("href", href)
      }
      await expect(
        page.getByRole("menuitem", { name: "Log out", exact: true }),
      ).toBeVisible()
      await page.getByRole("menuitem", { name: "Log out", exact: true }).click()
      await expect(page).toHaveURL(/\/login$/)
      expect(
        await page.evaluate(() => sessionStorage.getItem("nexus.auth.token")),
      ).toBeNull()
    },
  )
}

test("Dashboard draws the EXP logo on reload before hydration", async ({
  page,
}) => {
  await restoreSession(page, "USER")
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.route("**/api/auth/me", (route) =>
    route.fulfill({ json: { user: accountFor("USER") } }),
  )
  await page.goto("/dashboard")
  await expect(
    page.getByRole("main", { name: "Client dashboard" }),
  ).toBeVisible()
  await page.route("**/_next/static/**/*.js", (route) => route.abort())
  await page.reload({ waitUntil: "commit" })

  const loader = page.getByRole("status", { name: "Loading", exact: true })
  await expect(loader).toBeVisible()
  const path = loader.locator("mask [data-draw]").first()
  const dashOffset = (element: Element) =>
    getComputedStyle(element).strokeDashoffset
  const initial = await path.evaluate(dashOffset)
  await expect.poll(() => path.evaluate(dashOffset)).not.toBe(initial)
})

for (const appearance of ["light", "dark"] as const) {
  test(`Dashboard shows the EXP logo reveal in ${appearance} mode until account lookup completes`, async ({
    page,
  }) => {
    await restoreSession(page, "USER")
    await page.addInitScript((mode) => {
      sessionStorage.setItem("nexus.portal.appearance", mode)
    }, appearance)
    await page.emulateMedia({ reducedMotion: "no-preference" })
    let releaseLookup: () => void = () => {}
    const lookupGate = new Promise<void>((resolve) => {
      releaseLookup = resolve
    })
    await page.route("**/api/auth/me", async (route) => {
      await lookupGate
      await route.fulfill({ json: { user: accountFor("USER") } })
    })

    const loader = page.locator(".portal-account-state")
    try {
      await page.goto("/dashboard")
      await expect(loader).toHaveAccessibleName("Loading")
      await expect(loader.locator("[data-logo-fill]")).toHaveCSS(
        "height",
        "40px",
      )
      const base = loader.locator("[data-exp-base]")
      await expect(base.locator("path")).toHaveCount(4)
      await expect(base.locator("path").first()).toHaveCSS(
        "fill",
        appearance === "dark" ? "rgb(84, 84, 84)" : "rgb(146, 146, 146)",
      )
      const coloredMark = loader.locator("[data-exp-mark]")
      const mark = coloredMark.locator("path")
      await expect(mark).toHaveCount(4)
      await expect(mark.first()).toHaveCSS("stroke", "none")
      await expect(mark.first()).toHaveCSS(
        "fill",
        appearance === "dark" ? "rgb(242, 241, 238)" : "rgb(38, 38, 38)",
      )
      await expect(mark.nth(2)).toHaveAttribute("fill", /^url\(#.+\)$/)
      const accentStops = loader.locator("linearGradient > stop")
      const accentColors =
        appearance === "dark"
          ? ["rgb(242, 241, 238)", "rgb(242, 241, 238)", "rgb(242, 241, 238)"]
          : ["rgb(50, 226, 245)", "rgb(44, 145, 183)", "rgb(52, 48, 110)"]
      for (const [index, color] of accentColors.entries()) {
        await expect(accentStops.nth(index)).toHaveCSS("stop-color", color)
      }
      await expect(mark.first()).toHaveCSS("mask-image", /^url\(/)
      const paths = loader.locator("mask [data-draw]")
      await expect(paths).toHaveCount(4)
      const reveal = paths.first()
      await expect(reveal).toHaveCSS("animation-duration", "0.95s")
      const dash = (element: Element) =>
        getComputedStyle(element).strokeDashoffset
      const initialDash = await reveal.evaluate(dash)
      await expect
        .poll(() => reveal.evaluate(dash), { intervals: [50] })
        .not.toBe(initialDash)
      await page.emulateMedia({ reducedMotion: "reduce" })
      await expect(base).toBeHidden()
      await expect(coloredMark).toBeVisible()
      await expect(mark.first()).toHaveCSS("mask-image", "none")
      await page.emulateMedia({ reducedMotion: "no-preference" })
    } finally {
      releaseLookup()
    }

    await expect(
      page.getByRole("main", { name: "Client dashboard", exact: true }),
    ).toBeVisible()
    await expect(loader).toHaveCount(0)
  })
}

test("Dashboard reports an account lookup failure without showing the portal", async ({
  page,
}) => {
  await restoreSession(page, "USER")
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.route("**/api/auth/me", (route) =>
    route.fulfill({ status: 503, json: { error: "Unavailable" } }),
  )

  await page.goto("/dashboard")

  const alert = page.locator('main[role="alert"]')
  const errorCode = alert.locator('[aria-hidden="true"]')
  const digits = errorCode.locator("span")
  await expect(errorCode).toBeVisible()
  await expect(digits).toHaveText(["5", "0", "3"])
  await expect(digits.first()).toHaveCSS("animation-name", "error-code-bounce")
  await expect(digits.nth(1)).toHaveCSS("animation-delay", "0.12s")
  await expect(digits.last()).toHaveCSS("animation-delay", "0.24s")
  await page.emulateMedia({ reducedMotion: "reduce" })
  await expect(digits.first()).toHaveCSS("animation-name", "none")
  await expect(
    alert.getByRole("heading", { name: "We couldn’t load your account" }),
  ).toBeVisible()
  await expect(
    alert.getByRole("button", { name: "Refresh page" }),
  ).toBeVisible()
  await expect(
    page.getByRole("main", { name: "Client dashboard", exact: true }),
  ).toHaveCount(0)
})

test("Dashboard navigation works from the mobile drawer", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await restoreSession(page, "USER")
  await page.goto("/dashboard")

  const sidebar = page.getByLabel("Primary navigation")
  await expect(sidebar).toBeHidden()
  await page.getByRole("button", { name: "Open navigation menu" }).click()
  await expect(sidebar).toHaveAttribute("data-drawer-open", "true")

  const dashboardLink = page
    .getByRole("navigation", { name: "Main menu" })
    .getByRole("link", { name: "Dashboard", exact: true })
  await expect(dashboardLink).toHaveAttribute("aria-current", "page")
  await dashboardLink.click()

  await expect(page).toHaveURL(/\/dashboard$/)
  await expect(sidebar).toHaveAttribute("data-drawer-open", "false")
  // PG-020-F001-A004-T001: retain link-close checks, then verify Escape.
  await page.getByRole("button", { name: "Open navigation menu" }).click()
  await expect(sidebar).toHaveAttribute("data-drawer-open", "true")
  await expect(
    sidebar.getByRole("button", { name: "Close navigation menu", exact: true }),
  ).toBeFocused()
  await page.keyboard.press("Escape")
  await expect(sidebar).toHaveAttribute("data-drawer-open", "false")
  await expect(
    page.getByRole("button", { name: "Open navigation menu" }),
  ).toBeFocused()
  await page.getByRole("button", { name: "Open navigation menu" }).click()
  await page
    .getByRole("button", { name: "Close navigation menu", exact: true })
    .first()
    .click({ position: { x: 380, y: 400 } })
  await expect(sidebar).toHaveAttribute("data-drawer-open", "false")
  await expect(
    page.getByRole("main", { name: "Client dashboard", exact: true }),
  ).toBeVisible()
})

test("Dashboard notifications show loading before an empty result", async ({
  page,
}) => {
  await restoreSession(page, "USER")
  let releaseNotifications: () => void = () => {}
  const notificationGate = new Promise<void>((resolve) => {
    releaseNotifications = resolve
  })
  await page.route("**/api/request-workflows/notifications", async (route) => {
    await notificationGate
    await route.fulfill({ json: { notifications: [], unreadCount: 0 } })
  })

  try {
    await page.goto("/dashboard")
    await page.getByRole("button", { name: /^Notifications/ }).click()
    await expect(
      page.getByText("Loading notifications…", { exact: true }),
    ).toBeVisible()
  } finally {
    releaseNotifications()
  }

  await expect(
    page.getByText("You're all caught up.", { exact: true }),
  ).toBeVisible()
  // PG-020-F001-A006-T001: empty feed has no actionable bulk mutation.
  await expect(
    page.getByRole("menuitem", { name: "Mark all as read", exact: true }),
  ).toHaveAttribute("data-disabled", "")
})

test("Dashboard notification errors recover and keep the source link", async ({
  page,
}) => {
  await restoreSession(page, "USER")
  let unavailable = true
  await page.route("**/api/request-workflows/notifications", (route) =>
    unavailable
      ? route.fulfill({ status: 503, json: { error: "Unavailable" } })
      : route.fulfill({
          json: {
            notifications: [
              {
                id: "notification-1",
                requestId: "request-1",
                summary: "Project is active",
                type: "PROJECT_ACTIVATED",
                entityId: "project-1",
                createdAt: "2026-11-11T00:00:00.000Z",
                readAt: "2026-11-11T00:00:00.000Z",
              },
            ],
            unreadCount: 0,
          },
        }),
  )

  await page.goto("/dashboard")
  const trigger = page.locator('button[aria-label^="Notifications"]')
  await trigger.click()
  await expect(
    page.getByText("Couldn't load notifications.", { exact: true }),
  ).toBeVisible()

  await page.keyboard.press("Escape")
  await expect(trigger).toBeVisible()
  unavailable = false
  await trigger.click()
  await expect(
    page.getByRole("menuitem", { name: /Project is active/ }),
  ).toHaveAttribute("href", "/projects/project-1")
})

test("[PG-020-F001-A006-T002] notification badge retains full accessible count", async ({
  page,
}) => {
  await restoreSession(page, "USER")
  let unreadCount = 0
  await page.route("**/api/request-workflows/notifications", (route) =>
    route.fulfill({ json: { notifications: [], unreadCount } }),
  )
  await page.goto("/dashboard")
  const trigger = page.locator('button[aria-label^="Notifications"]')
  await trigger.click()
  await expect(
    page.getByText("You're all caught up.", { exact: true }),
  ).toBeVisible()
  await expect(trigger.locator("span")).toHaveCount(0)
  for (const count of [1, 105]) {
    await page.keyboard.press("Escape")
    unreadCount = count
    await trigger.click()
    await page.keyboard.press("Escape")
    await expect(trigger).toHaveAccessibleName(`Notifications, ${count} unread`)
    await expect(trigger.locator("span")).toHaveText(
      count > 99 ? "99+" : String(count),
    )
  }
})

test("The notification and account menus share a right edge and fit the viewport", async ({
  page,
}) => {
  await restoreSession(page, "USER")
  await page.route("**/api/request-workflows/notifications", (route) =>
    route.fulfill({ json: { notifications: [], unreadCount: 0 } }),
  )
  await page.goto("/dashboard")

  const account = page.getByRole("button", { name: "Account menu" })
  const bell = page.locator('button[aria-label="Notifications"]')
  const accountMenu = page.getByRole("menu", { name: "Account menu" })
  const notificationMenu = page.getByRole("menu", { name: "Notifications" })
  for (const width of [1280, 412, 320]) {
    await page.setViewportSize({ width, height: 720 })
    await account.click()
    await expect(accountMenu).toBeVisible()
    const accountBounds = await accountMenu.boundingBox()
    if (!accountBounds) throw new Error("Account menu has no bounds")
    const accountColor = await accountMenu.evaluate(
      (menu) => getComputedStyle(menu).backgroundColor,
    )
    await page.keyboard.press("Escape")
    await expect(accountMenu).toBeHidden()

    const restingColor = await bell.evaluate(
      (button) => getComputedStyle(button).backgroundColor,
    )
    await bell.hover()
    const hoverColor = await bell.evaluate(
      (button) => getComputedStyle(button).backgroundColor,
    )
    expect(hoverColor).not.toBe(restingColor)
    await bell.click()
    await expect(notificationMenu).toBeVisible()
    await notificationMenu.getByText("Notifications", { exact: true }).hover()
    await expect(bell).toHaveCSS("background-color", hoverColor)
    await expect(notificationMenu).toHaveCSS("background-color", accountColor)
    const accountRight = accountBounds.x + accountBounds.width
    const notificationWidth = Math.min(384, accountRight - 12)
    await expect
      .poll(async () => {
        const bounds = await notificationMenu.boundingBox()
        return { x: bounds?.x, width: bounds?.width }
      })
      .toEqual({
        x: accountRight - notificationWidth,
        width: notificationWidth,
      })
    await page.keyboard.press("Escape")
    await expect(notificationMenu).toBeHidden()
    await expect(bell).toHaveCSS("background-color", restingColor)
  }
})

test("The notification scrollbar blends into the menu and shows its thumb on hover", async ({
  page,
}) => {
  await restoreSession(page, "USER")
  await page.route("**/api/auth/settings", (route) =>
    route.fulfill({
      json: {
        preferences: {
          timeZone: "Asia/Manila",
          dateFormat: "MM/DD/YYYY",
          timeFormat: "12h",
          workflowNotifications: true,
          appearance: "dark",
        },
        sessions: [],
      },
    }),
  )
  await page.route("**/api/request-workflows/notifications", (route) =>
    route.fulfill({
      json: {
        notifications: Array.from({ length: 16 }, (_, index) => ({
          id: `notice-${index}`,
          requestId: "request-1",
          summary: `Service update ${index}`,
          type: "REQUEST_ACCEPTED",
          entityId: null,
          createdAt: "2026-12-03T16:18:00.000Z",
          readAt: "2026-12-04T00:00:00.000Z",
        })),
        unreadCount: 0,
      },
    }),
  )
  await page.setViewportSize({ width: 412, height: 720 })
  await page.goto("/dashboard")
  await expect(page.locator("body")).toHaveAttribute(
    "data-portal-appearance",
    "dark",
  )
  await page.getByRole("button", { name: "Notifications", exact: true }).click()
  const menu = page.getByRole("menu", { name: "Notifications" })
  const list = menu.locator("[data-notification-scroll]")
  await expect(
    menu.getByRole("menuitem", { name: /Service update 0$/ }),
  ).toBeVisible()

  const scrollbar = () =>
    list.evaluate((element) => ({
      width: element.clientWidth,
      overflow: element.scrollHeight > element.clientHeight,
      display: getComputedStyle(element, "::-webkit-scrollbar").display,
      track: getComputedStyle(element, "::-webkit-scrollbar-track")
        .backgroundColor,
      thumb: getComputedStyle(element, "::-webkit-scrollbar-thumb")
        .backgroundColor,
    }))
  const menuColor = await menu.evaluate(
    (element) => getComputedStyle(element).backgroundColor,
  )
  const hidden = await scrollbar()
  expect(hidden).toMatchObject({
    overflow: true,
    display: "block",
    track: menuColor,
    thumb: "rgba(0, 0, 0, 0)",
  })

  await menu.getByText("Notifications", { exact: true }).hover()
  await expect
    .poll(async () => (await scrollbar()).thumb)
    .not.toBe(hidden.thumb)
  expect(await scrollbar()).toMatchObject({
    track: menuColor,
    width: hidden.width,
  })

  await list.hover()
  await page.mouse.wheel(0, 240)
  await expect
    .poll(() => list.evaluate((element) => element.scrollTop))
    .toBeGreaterThan(0)
  await page.mouse.move(0, 0)
  await expect.poll(async () => (await scrollbar()).thumb).toBe(hidden.thumb)
})

test("[PG-020-F001-A008-T002] notifications show sender photos, source and request destination", async ({
  page,
}) => {
  await restoreSession(page, "USER")
  const requestId = "request/with?reserved&characters=#"
  const senderImageUrl =
    "https://notification-fixture.supabase.co/storage/v1/object/public/service-images/avatars/jordan.svg"
  await page.route(senderImageUrl, (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="blue"/></svg>',
    }),
  )
  await page.route("**/api/request-workflows/notifications", (route) =>
    route.fulfill({
      json: {
        notifications: [
          {
            id: "encoded-notice",
            requestId,
            summary: "Public request update",
            type: "REQUEST_ACCEPTED",
            entityId: null,
            source: "Service requests",
            senderName: "Jordan Reyes",
            senderImageUrl,
            senderIsPerson: true,
            subject: "Accessibility review",
            createdAt: "2026-11-11T00:00:00.000Z",
            readAt: "2026-11-11T00:00:00.000Z",
          },
          {
            id: "quotation-notice",
            requestId,
            summary: "Quotation is ready for review",
            type: "QUOTATION_PUBLISHED",
            entityId: null,
            source: "Service requests",
            senderName: "Local Department Head",
            senderImageUrl: null,
            senderIsPerson: true,
            createdAt: "2026-11-11T00:00:00.000Z",
            readAt: "2026-11-11T00:00:00.000Z",
          },
          {
            id: "leave-notice",
            requestId: null,
            summary: "A leave request was verified",
            type: "LEAVE_VERIFIED",
            entityId: "leave-1",
            source: "Leave",
            senderName: null,
            senderIsPerson: false,
            subject: null,
            createdAt: "2026-11-10T00:00:00.000Z",
            readAt: "2026-11-10T00:00:00.000Z",
          },
        ],
        unreadCount: 0,
      },
    }),
  )
  await page.goto("/dashboard")
  await page.getByRole("button", { name: /^Notifications/ }).click()
  const requestNotice = page.getByRole("menuitem", {
    name: /Public request update/,
  })
  await expect(requestNotice).toHaveAttribute(
    "href",
    `/messages?request=${encodeURIComponent(requestId)}`,
  )
  await expect(
    requestNotice.getByText("From Jordan Reyes · Service requests", {
      exact: true,
    }),
  ).toBeVisible()
  await expect(
    requestNotice.getByText("Accessibility review", { exact: true }),
  ).toBeVisible()
  const photo = requestNotice.locator("img")
  await expect(photo).toHaveAttribute("src", senderImageUrl)
  await expect
    .poll(() =>
      photo.evaluate((element) => (element as HTMLImageElement).naturalWidth),
    )
    .toBeGreaterThan(0)
  await expect(requestNotice.locator("time")).toHaveAttribute(
    "datetime",
    "2026-11-11T00:00:00.000Z",
  )
  const quotationNotice = page.getByRole("menuitem", {
    name: /Quotation is ready for review/,
  })
  await expect(quotationNotice.getByText("LH", { exact: true })).toBeVisible()
  await expect(quotationNotice.locator("svg")).toHaveCount(0)
  const leaveNotice = page.getByRole("menuitem", {
    name: /A leave request was verified/,
  })
  await expect(leaveNotice.getByText("Leave", { exact: true })).toBeVisible()
  await expect(leaveNotice.locator("img")).toHaveCount(0)
  await expect(leaveNotice.locator("svg")).toBeVisible()
})

test("Notifications group by local day and filter unread updates with the keyboard", async ({
  page,
}) => {
  await restoreSession(page, "USER")
  await page.route("**/api/auth/settings", (route) =>
    route.fulfill({
      json: {
        preferences: {
          timeZone: "Asia/Manila",
          timeFormat: "12h",
          dateFormat: "MM/DD/YYYY",
          workflowNotifications: true,
          appearance: "dark",
        },
        sessions: [],
      },
    }),
  )
  let readAll = false
  const notices = [
    {
      id: "payment",
      requestId: "request-1",
      entityId: null,
      type: "PAYMENT_VERIFIED",
      source: "Service requests",
      subject: "Website development",
      summary: "Payment confirmed",
      createdAt: "2026-12-03T16:18:00.000Z",
      readAt: null,
    },
    {
      id: "request",
      requestId: "request-1",
      entityId: null,
      type: "COMMENCEMENT_READY",
      source: "Service requests",
      subject: "Website development",
      summary: "Ready for commencement",
      createdAt: "2026-12-03T15:42:00.000Z",
      readAt: "2026-12-03T15:45:00.000Z",
    },
  ]
  await page.route(
    /\/api\/request-workflows\/notifications(?:\?unread=true)?$/,
    (route) => {
      const unreadOnly = new URL(route.request().url()).searchParams.has(
        "unread",
      )
      const notifications = readAll
        ? notices.map((item) => ({
            ...item,
            readAt: item.readAt ?? "2026-12-04T00:00:00.000Z",
          }))
        : notices
      return route.fulfill({
        json: {
          notifications: unreadOnly
            ? notifications.filter((item) => !item.readAt)
            : notifications,
          unreadCount: readAll ? 0 : 1,
        },
      })
    },
  )
  await page.route(
    "**/api/request-workflows/notifications/read-all",
    (route) => {
      readAll = true
      return route.fulfill({ json: { ok: true } })
    },
  )

  await page.goto("/dashboard")
  await expect(page.locator("body")).toHaveAttribute(
    "data-portal-appearance",
    "dark",
  )
  await page.getByRole("button", { name: "Notifications, 1 unread" }).click()
  await expect(page.getByText("1 new", { exact: true })).toBeVisible()
  const all = page.getByRole("menuitemradio", { name: "All", exact: true })
  const unread = page.getByRole("menuitemradio", { name: /^Unread/ })
  const friday = page.getByRole("group", { name: "Fri, Dec 4" })
  const thursday = page.getByRole("group", { name: "Thu, Dec 3" })
  await expect(all).toHaveAttribute("aria-checked", "true")
  await expect(
    friday.getByRole("menuitem", { name: /Payment confirmed/ }).locator("time"),
  ).toHaveText("12:18 AM")
  await expect(
    thursday.getByRole("menuitem", { name: /Ready for commencement/ }),
  ).toBeVisible()

  const unreadResponse = page.waitForResponse(
    (response) => new URL(response.url()).searchParams.get("unread") === "true",
  )
  await unread.focus()
  await page.keyboard.press("Enter")
  await unreadResponse
  await expect(unread).toHaveAttribute("aria-checked", "true")
  await expect(friday).toBeVisible()
  await expect(thursday).toHaveCount(0)

  await page.getByRole("menuitem", { name: "Mark all as read" }).click()
  await expect(page.getByText("No unread notifications.")).toBeVisible()
  await expect(unread).toHaveText("Unread (0)")
  await expect(page.getByText("1 new", { exact: true })).toHaveCount(0)
  await all.click()
  await expect(thursday).toBeVisible()
})

test("See previous adds older notifications and can retry a failed page", async ({
  page,
}) => {
  await page.clock.install()
  await restoreSession(page, "USER")
  const recent = {
    id: "recent",
    requestId: "request-1",
    summary: "Latest service update",
    type: "REQUEST_ACCEPTED",
    entityId: null,
    createdAt: "2026-12-03T16:18:00.000Z",
    readAt: null,
  }
  const older = {
    ...recent,
    id: "older",
    summary: "Earlier service update",
    createdAt: "2026-12-03T15:42:00.000Z",
    readAt: "2026-12-03T15:45:00.000Z",
  }
  let attempts = 0
  await page.route(
    /\/api\/request-workflows\/notifications(?:\?.*)?$/,
    (route) => {
      const query = new URL(route.request().url()).searchParams
      if (query.get("cursor") === "previous-page") {
        if (++attempts === 1)
          return route.fulfill({ status: 503, json: { error: "Unavailable" } })
        return route.fulfill({
          json: {
            notifications: [recent, older],
            unreadCount: 1,
            nextCursor: null,
          },
        })
      }
      return route.fulfill({
        json: {
          notifications: [recent],
          unreadCount: 1,
          nextCursor: query.get("unread") === "true" ? null : "previous-page",
        },
      })
    },
  )

  await page.goto("/dashboard")
  await page.getByRole("button", { name: /^Notifications/ }).click()
  const latest = page.getByRole("menuitem", { name: /Latest service update/ })
  const earlier = page.getByRole("menuitem", { name: /Earlier service update/ })
  const seePrevious = page.getByRole("menuitem", { name: "See previous" })
  await expect(earlier).toHaveCount(0)
  await seePrevious.click()
  await expect(
    page.getByText("Couldn't load previous notifications. Try again."),
  ).toBeVisible()
  await expect(latest).toBeVisible()
  await seePrevious.click()
  await expect(earlier).toBeVisible()
  await expect(latest).toHaveCount(1)
  await expect(seePrevious).toHaveCount(0)

  await page.clock.fastForward(30_000)
  await expect.poll(() => attempts).toBe(3)
  await expect(earlier).toBeVisible()

  await page.getByRole("menuitemradio", { name: "Unread (1)" }).click()
  await expect(latest).toBeVisible()
  await expect(earlier).toHaveCount(0)
  await expect(seePrevious).toHaveCount(0)
})

test("[PG-020-F001-A010-T002] bulk read retries failures and disables pending work", async ({
  page,
}) => {
  await restoreSession(page, "USER")
  let unreadCount = 2
  let fail = true
  let release: () => void = () => {}
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route("**/api/request-workflows/notifications", (route) =>
    route.fulfill({ json: { notifications: [], unreadCount } }),
  )
  await page.route(
    "**/api/request-workflows/notifications/read-all",
    async (route) => {
      if (fail)
        return route.fulfill({ status: 503, json: { error: "Unavailable" } })
      await gate
      unreadCount = 0
      await route.fulfill({ json: { ok: true } })
    },
  )
  await page.goto("/dashboard")
  await page.getByRole("button", { name: /^Notifications/ }).click()
  const action = page.getByRole("menuitem", {
    name: "Mark all as read",
    exact: true,
  })
  await action.click()
  await expect(
    page.getByText("Couldn't mark all notifications as read. Try again.", {
      exact: true,
    }),
  ).toBeVisible()
  await expect(action).not.toHaveAttribute("data-disabled")
  fail = false
  await action.click()
  try {
    await expect(
      page.getByRole("menuitem", { name: /Marking as read/ }),
    ).toHaveAttribute("data-disabled", "")
  } finally {
    release()
  }
  await expect(
    page.getByText("All notifications marked as read", { exact: true }),
  ).toBeVisible()
  await expect(action).toHaveAttribute("data-disabled", "")
  await page.keyboard.press("Escape")
  await expect(
    page.getByRole("button", { name: "Notifications", exact: true }),
  ).toBeVisible()
})

test("[PG-020-F001-A009-T002] unread selection sends scoped PATCH and keeps failure retryable", async ({
  page,
}) => {
  await restoreSession(page, "USER")
  let read = false
  let fail = true
  const writes: string[] = []
  await page.route("**/api/request-conversations/request-1", (route) =>
    route.fulfill({
      status: 404,
      json: { error: "Synthetic destination outside this test" },
    }),
  )
  await page.route("**/api/request-workflows/notifications", (route) =>
    route.fulfill({
      json: {
        notifications: [
          {
            id: "notice-1",
            requestId: "request-1",
            summary: "Unread request update",
            type: "REQUEST_ACCEPTED",
            entityId: null,
            createdAt: "2026-11-11T00:00:00Z",
            readAt: read ? "2026-11-11T00:01:00Z" : null,
          },
        ],
        unreadCount: read ? 0 : 1,
      },
    }),
  )
  await page.route(
    "**/api/request-workflows/notifications/notice-1/read",
    (route) => {
      writes.push(route.request().method())
      if (fail)
        return route.fulfill({ status: 503, json: { error: "Unavailable" } })
      read = true
      return route.fulfill({ json: { ok: true } })
    },
  )
  await page.goto("/dashboard")
  await page.getByRole("button", { name: /^Notifications/ }).click()
  await page.getByRole("menuitem", { name: /Unread request update/ }).click()
  await expect(page).toHaveURL(/\/messages\?request=request-1$/)
  await expect.poll(() => writes.length).toBe(1)
  await page.goto("/dashboard")
  await expect(
    page.getByRole("button", { name: "Notifications, 1 unread", exact: true }),
  ).toBeVisible()
  fail = false
  await page.getByRole("button", { name: /^Notifications/ }).click()
  await page.getByRole("menuitem", { name: /Unread request update/ }).click()
  await expect.poll(() => read).toBe(true)
  expect(writes).toEqual(["PATCH", "PATCH"])
})

test("[PG-020-F001-A011-T002] periodic refresh guards pending work and stops on unmount", async ({
  page,
}) => {
  await page.clock.install()
  const clientA = accountFor("USER", {
    id: "client-a",
    email: "client-a@example.test",
    fullName: "Client A",
  })
  const clientB = accountFor("USER", {
    id: "client-b",
    email: "client-b@example.test",
    fullName: "Client B",
  })
  let activeAccount = clientA
  let accessToken = "test-session"
  await restoreSession(page, "USER", {
    account: clientA,
    accessToken: () => accessToken,
  })

  await page.route("**/api/auth/login", async (route) => {
    const body = route.request().postDataJSON() as { email?: string }
    expect(body.email).toBe(clientB.email)
    activeAccount = clientB
    accessToken = "client-b-session"
    await route.fulfill({
      json: {
        token: accessToken,
        refreshToken: "client-b-refresh",
        user: clientB,
        expiresIn: 900,
      },
    })
  })
  await page.route("**/api/auth/me", async (route) => {
    expect(route.request().headers().authorization).toBe(
      `Bearer ${accessToken}`,
    )
    await route.fulfill({ json: { user: activeAccount } })
  })

  const clientALateResponse: NotificationResponse = {
    notifications: [
      {
        id: "client-a-late-notice",
        requestId: "request-a",
        summary: "Client A stale notification sentinel",
        type: "PROJECT_ACTIVATED",
        entityId: "project-a",
        createdAt: "2026-11-26T00:00:00.000Z",
        readAt: null,
      },
    ],
    unreadCount: 9,
  }
  const clientBResponse: NotificationResponse = {
    notifications: [
      {
        id: "client-b-current-notice",
        requestId: "request-b",
        summary: "Client B current notification",
        type: "PROJECT_ACTIVATED",
        entityId: "project-b",
        createdAt: "2026-11-26T00:01:00.000Z",
        readAt: null,
      },
    ],
    unreadCount: 2,
  }
  let reads = 0
  let release: () => void = () => {}
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route("**/api/request-workflows/notifications", async (route) => {
    reads++
    expect(route.request().method()).toBe("GET")
    expect(route.request().headers().authorization).toBe(
      `Bearer ${accessToken}`,
    )
    if (reads === 2) {
      await gate
      try {
        await route.fulfill({ json: clientALateResponse })
      } catch {
        // The browser has already cancelled this intercepted request.
      }
      return
    }
    await route.fulfill({
      json:
        activeAccount.id === clientB.id
          ? clientBResponse
          : { notifications: [], unreadCount: 0 },
    })
  })

  await page.addInitScript(() => {
    const control: NotificationFetchControl = {
      requests: [],
      deferNextNotificationResponse: false,
    }
    ;(
      window as WindowWithNotificationFetchControl
    ).__pg020NotificationFetchControl = control
    const nativeFetch = window.fetch.bind(window)
    window.fetch = (input, init) => {
      const requestUrl = input instanceof Request ? input.url : String(input)
      if (
        new URL(requestUrl, window.location.href).pathname !==
        "/api/request-workflows/notifications"
      ) {
        return nativeFetch(input, init)
      }

      const signal =
        init?.signal ?? (input instanceof Request ? input.signal : null)
      const record: NotificationFetchRecord = {
        signalPresent: signal !== null,
        aborted: signal?.aborted ?? false,
        abortEvents: 0,
        deferredResponse: false,
        lateResponseReleased: false,
        responseBodyParsed: false,
      }
      control.requests.push(record)
      signal?.addEventListener(
        "abort",
        () => {
          record.aborted = true
          record.abortEvents++
        },
        { once: true },
      )

      const networkRequest = nativeFetch(input, init)
      if (!control.deferNextNotificationResponse) return networkRequest

      control.deferNextNotificationResponse = false
      record.deferredResponse = true
      void networkRequest.catch(() => {})
      return new Promise<Response>((resolve) => {
        control.releaseLateNotificationResponse = (payload) => {
          record.lateResponseReleased = true
          const response = new Response(JSON.stringify(payload), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          })
          const readJson = response.json.bind(response)
          Object.defineProperty(response, "json", {
            value: async () => {
              record.responseBodyParsed = true
              return readJson()
            },
          })
          resolve(response)
        }
      })
    }
  })

  try {
    await page.goto("/dashboard")
    await expect.poll(() => reads).toBe(1)
    await page.evaluate(() => {
      const control = (window as WindowWithNotificationFetchControl)
        .__pg020NotificationFetchControl
      if (!control)
        throw new Error("Notification fetch observer was not installed")
      control.deferNextNotificationResponse = true
    })
    await page.clock.fastForward(30_000)
    await expect.poll(() => reads).toBe(2)
    const pendingRequest = await page.evaluate(() => {
      const control = (window as WindowWithNotificationFetchControl)
        .__pg020NotificationFetchControl
      return control?.requests[1] ?? null
    })
    expect(pendingRequest).toMatchObject({
      signalPresent: true,
      aborted: false,
      abortEvents: 0,
      deferredResponse: true,
      lateResponseReleased: false,
    })
    await page.clock.fastForward(90_000)
    expect(reads).toBe(2)

    const abortedRequest = page.waitForEvent(
      "requestfailed",
      (request) =>
        new URL(request.url()).pathname ===
          "/api/request-workflows/notifications" && request.method() === "GET",
    )
    await page.getByRole("button", { name: "Account menu" }).click()
    await page.getByRole("menuitem", { name: "Log out", exact: true }).click()
    await expect(page).toHaveURL(/\/login$/)
    await expect(
      page.getByRole("button", { name: "Sign In", exact: true }),
    ).toBeVisible()

    const failedRequest = await abortedRequest
    expect(failedRequest.failure()?.errorText).toContain("ERR_ABORTED")
    const abortedObservation = await page.evaluate(() => {
      const control = (window as WindowWithNotificationFetchControl)
        .__pg020NotificationFetchControl
      return control?.requests[1] ?? null
    })
    expect(abortedObservation).toMatchObject({
      signalPresent: true,
      aborted: true,
      abortEvents: 1,
      deferredResponse: true,
      lateResponseReleased: false,
      responseBodyParsed: false,
    })

    release()
    await page.clock.fastForward(60_000)
    expect(reads).toBe(2)

    await page.getByLabel("Email address", { exact: true }).fill(clientB.email)
    await page
      .getByLabel("Password", { exact: true })
      .fill("SyntheticPassword123!")
    await page.getByRole("button", { name: "Sign In", exact: true }).click()
    await expect(page).toHaveURL(/\/dashboard$/)
    await expect(
      page.getByRole("button", {
        name: "Notifications, 2 unread",
        exact: true,
      }),
    ).toBeVisible()

    await page.getByRole("button", { name: /^Notifications/ }).click()
    await expect(
      page.getByRole("menuitem", { name: /Client B current notification/ }),
    ).toBeVisible()
    await page.evaluate((payload) => {
      const control = (window as WindowWithNotificationFetchControl)
        .__pg020NotificationFetchControl
      if (!control?.releaseLateNotificationResponse) {
        throw new Error("The held Client A response was not registered")
      }
      control.releaseLateNotificationResponse(payload)
    }, clientALateResponse)
    await page.evaluate(
      () => new Promise<void>((resolve) => queueMicrotask(resolve)),
    )

    const releasedObservation = await page.evaluate(() => {
      const control = (window as WindowWithNotificationFetchControl)
        .__pg020NotificationFetchControl
      return control?.requests[1] ?? null
    })
    expect(releasedObservation).toMatchObject({
      aborted: true,
      lateResponseReleased: true,
      responseBodyParsed: false,
    })
    await expect(
      page.getByRole("menuitem", { name: /Client B current notification/ }),
    ).toBeVisible()
    await expect(
      page.getByText("Client A stale notification sentinel", { exact: true }),
    ).toHaveCount(0)
    await page.keyboard.press("Escape")
    await expect(
      page.getByRole("button", {
        name: "Notifications, 2 unread",
        exact: true,
      }),
    ).toBeVisible()
  } finally {
    release()
    await page.unrouteAll({ behavior: "ignoreErrors" })
  }
})
