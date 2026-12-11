import { expect, test } from "@playwright/test"
import {
  defaultPreferences,
  type Settings,
} from "../../src/features/settings/api/settings-api"
import { accountFor, mockApi, restoreSession } from "../regression-support"
for (const role of ["USER", "STAFF", "ADMIN", "SUPERADMIN"] as const) {
  test(
    role + " settings persist and sessions can be revoked",
    async ({ page }, testInfo) => {
      await page.setViewportSize({ width: 1440, height: 1000 })
      const state: Settings = {
        preferences: {
          timeZone: "Asia/Manila",
          dateFormat: "MM/DD/YYYY",
          timeFormat: "12h",
          workflowNotifications: true,
        },
        sessions: [
          {
            id: "current",
            device: "Windows · Edge",
            location: "Quezon City, Philippines",
            createdAt: "2026-11-01T12:00:00Z",
            lastActiveAt: "2026-11-02T08:15:00Z",
            current: true,
          },
          {
            id: "other",
            device: "iPhone · Safari",
            location: null,
            createdAt: "2026-10-30T12:00:00Z",
            lastActiveAt: "2026-11-01T08:00:00Z",
            current: false,
          },
        ],
      }
      await page.addInitScript(() =>
        sessionStorage.setItem("nexus.auth.token", "settings-test"),
      )
      let changedPassword = false
      let finishPassword: (() => void) | undefined
      await page.route("**/api/**", async (route) => {
        const request = route.request(),
          path = new URL(request.url()).pathname
        if (path === "/api/auth/me")
          return route.fulfill({
            json: {
              user: {
                id: "settings-user",
                email: "alex@example.com",
                fullName: "Alex Rivera",
                role,
                isActive: true,
                permissions: [
                  "dashboard:read",
                  "profile:read",
                  "profile:change-password",
                ],
                createdAt: "2026-01-01T00:00:00Z",
              },
            },
          })
        if (path === "/api/auth/settings") {
          if (request.method() === "PATCH") {
            state.preferences = request.postDataJSON()
            return route.fulfill({ json: state.preferences })
          }
          return route.fulfill({ json: state })
        }
        if (path === "/api/auth/sessions/other") {
          state.sessions = state.sessions.filter((session) => session.current)
          return route.fulfill({ status: 204 })
        }
        if (path === "/api/auth/sessions/revoke-others") {
          state.sessions = state.sessions.filter((session) => session.current)
          return route.fulfill({ status: 204 })
        }
        if (path === "/api/auth/change-password") {
          changedPassword = true
          await new Promise<void>((resolve) => {
            finishPassword = resolve
          })
          return route.fulfill({ status: 204 })
        }
        return route.fulfill({ json: { notifications: [], unreadCount: 0 } })
      })
      await page.goto("/settings")
      await expect(
        page.getByRole("heading", { name: "Settings", exact: true }),
      ).toBeVisible()
      await expect(
        page.getByText("Windows · Edge", { exact: true }).first(),
      ).toBeVisible()
      await expect(
        page.getByText("Quezon City, Philippines · Approximate location", {
          exact: true,
        }),
      ).toBeVisible()
      await expect(
        page.getByText("Location unavailable", { exact: true }),
      ).toBeVisible()
      const topbar = await page.getByRole("banner").boundingBox()
      const settingsMain = await page.getByRole("main").boundingBox()
      expect(topbar).not.toBeNull()
      expect(settingsMain).not.toBeNull()
      expect(
        settingsMain!.y - (topbar!.y + topbar!.height),
      ).toBeGreaterThanOrEqual(12)
      await page.screenshot({
        path: testInfo.outputPath("settings-sessions-location.png"),
        fullPage: true,
      })
      await expect(
        page.getByRole("tab", { name: "General", exact: true }),
      ).toHaveCount(0)
      await page
        .getByRole("button", {
          name: "Shortcut: notification settings",
          exact: true,
        })
        .click()
      await expect(
        page.getByRole("tab", { name: "Notifications", exact: true }),
      ).toHaveAttribute("aria-selected", "true")
      await page
        .getByRole("button", { name: "Shortcut: active sessions", exact: true })
        .click()
      await expect(
        page.getByRole("tab", { name: "Security", exact: true }),
      ).toHaveAttribute("aria-selected", "true")
      await page
        .getByRole("button", { name: "Shortcut: change password", exact: true })
        .click()
      await expect(
        page.getByRole("dialog", { name: "Change password", exact: true }),
      ).toBeVisible()
      await page.keyboard.press("Escape")
      await page.getByRole("button", { name: "Account menu" }).click()
      const items = await page.getByRole("menuitem").allTextContents()
      expect(items).toEqual(
        role === "USER"
          ? ["Profile", "Billing Logs", "Settings", "Log out"]
          : ["Profile", "Settings", "Log out"],
      )
      const billing = page.getByRole("menuitem", {
        name: "Billing Logs",
        exact: true,
      })
      if (role === "USER")
        await expect(billing).toHaveAttribute("href", "/billing-logs")
      else await expect(billing).toHaveCount(0)
      await page.keyboard.press("Escape")
      await page.getByRole("button", { name: "Sign out", exact: true }).click()
      await expect(page.getByRole("dialog")).toBeVisible()
      await expect(
        page.getByText("iPhone · Safari", { exact: true }),
      ).toHaveCount(2)
      await page
        .getByRole("dialog")
        .getByRole("button", { name: "Sign out", exact: true })
        .click()
      await expect(
        page.getByText("iPhone · Safari", { exact: true }),
      ).toHaveCount(0)
      await expect(
        page.getByText("Current session", { exact: true }),
      ).toBeVisible()
      await page
        .getByRole("tab", { name: "Notifications", exact: true })
        .click()
      await page.getByRole("switch", { name: "Workflow updates" }).uncheck()
      await page.getByRole("button", { name: "Save notifications" }).click()
      await expect
        .poll(() => state.preferences.workflowNotifications)
        .toBe(false)
      await page.screenshot({
        path: testInfo.outputPath("settings-notifications-desktop.png"),
        fullPage: true,
      })
      await page.getByRole("tab", { name: "Preferences", exact: true }).click()
      await page
        .getByRole("combobox", { name: "Time zone", exact: true })
        .selectOption("UTC")
      await page
        .getByRole("combobox", { name: "Date format", exact: true })
        .selectOption("YYYY-MM-DD")
      await page
        .getByRole("combobox", { name: "Time format", exact: true })
        .selectOption("24h")
      await page
        .getByRole("button", { name: "Save preferences", exact: true })
        .click()
      await expect.poll(() => state.preferences.timeZone).toBe("UTC")
      await expect(
        page.getByRole("heading", { name: "Time preview", exact: true }),
      ).toBeVisible()
      await page.screenshot({
        path: testInfo.outputPath("settings-preferences-desktop.png"),
        fullPage: true,
      })
      await page.reload()
      await page.getByRole("tab", { name: "Preferences", exact: true }).click()
      await expect(
        page.getByRole("combobox", { name: "Time zone", exact: true }),
      ).toHaveValue("UTC")
      await page.getByRole("tab", { name: "Security", exact: true }).click()
      await expect(
        page.getByText("Last active 2026-11-02, 08:15", { exact: true }),
      ).toBeVisible()
      await page.screenshot({
        path: testInfo.outputPath("settings-desktop.png"),
        fullPage: true,
      })
      await page.setViewportSize({ width: 390, height: 844 })
      await expect
        .poll(
          async () =>
            (
              await page
                .getByRole("heading", { name: "Settings", exact: true })
                .boundingBox()
            )?.x ?? 999,
        )
        .toBeLessThan(50)
      await page.screenshot({
        path: testInfo.outputPath("settings-mobile.png"),
        fullPage: true,
      })
      const mobileMain = await page.getByRole("main").boundingBox()
      expect(mobileMain?.x).toBeLessThan(20)
      expect(mobileMain?.width).toBeGreaterThanOrEqual(350)
      const mobileTopbar = await page.getByRole("banner").boundingBox()
      expect(
        mobileMain!.y - (mobileTopbar!.y + mobileTopbar!.height),
      ).toBeGreaterThanOrEqual(12)
      await page
        .getByRole("tab", { name: "Notifications", exact: true })
        .click()
      await expect(
        page.getByRole("heading", {
          name: "In-app notifications",
          exact: true,
        }),
      ).toBeVisible()
      await page.screenshot({
        path: testInfo.outputPath("settings-mobile-notifications.png"),
        fullPage: true,
      })
      await page.getByRole("tab", { name: "Preferences", exact: true }).click()
      await expect(
        page.getByRole("heading", { name: "Date and time", exact: true }),
      ).toBeVisible()
      await page.screenshot({
        path: testInfo.outputPath("settings-mobile-preferences.png"),
        fullPage: true,
      })
      await page.getByRole("tab", { name: "Security", exact: true }).click()
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBe(true)
      await page
        .getByRole("button", { name: "Change password", exact: true })
        .click()
      await page
        .getByLabel("Current password", { exact: true })
        .fill("old-password-value")
      await page
        .getByLabel("New password", { exact: true })
        .fill("New-password-value1")
      await page
        .getByLabel("Confirm new password", { exact: true })
        .fill("different-password")
      await page
        .getByRole("button", { name: "Update password", exact: true })
        .click()
      await expect(
        page
          .getByRole("alert")
          .filter({ hasText: "The new passwords do not match." }),
      ).toBeVisible()
      expect(changedPassword).toBe(false)
      await page
        .getByLabel("Confirm new password", { exact: true })
        .fill("New-password-value1")
      await page
        .getByRole("button", { name: "Update password", exact: true })
        .click()
      await expect.poll(() => changedPassword).toBe(true)
      await page.keyboard.press("Escape")
      await expect(
        page.getByRole("dialog", { name: "Change password", exact: true }),
      ).toBeVisible()
      finishPassword?.()
      await expect(
        page.getByRole("dialog", { name: "Password changed", exact: true }),
      ).toContainText("Do you want to log out of all devices?")
      await page.getByRole("button", { name: "No", exact: true }).click()
      await expect(page.getByRole("dialog")).toHaveCount(0)
      await expect(page).toHaveURL(/\/settings/)
      expect(changedPassword).toBe(true)
      expect(
        await page.evaluate(() => sessionStorage.getItem("nexus.auth.token")),
      ).toBe("settings-test")
    },
  )
}

for (const role of ["USER", "STAFF", "ADMIN", "SUPERADMIN"] as const) {
  test(
    role + " portal appearance persists and rolls back a failed save",
    async ({ page }) => {
      await restoreSession(page, role)
      await page.emulateMedia({ colorScheme: "dark" })
      await page.setViewportSize({
        width: role === "STAFF" ? 390 : 1440,
        height: 900,
      })
      let appearance: "light" | "dark" | undefined
      let rejectSave = false
      await page.route("**/api/auth/settings", async (route) => {
        if (route.request().method() === "PATCH") {
          const body = route.request().postDataJSON()
          expect(body).toEqual({ appearance: rejectSave ? "light" : "dark" })
          if (rejectSave)
            return route.fulfill({
              status: 500,
              json: { error: "Save failed" },
            })
          appearance = body.appearance
          return route.fulfill({ json: { appearance } })
        }
        return route.fulfill({
          json: {
            preferences: { ...defaultPreferences, appearance },
            sessions: [],
          },
        })
      })
      const shell = page.locator("body")
      const menu = page.getByRole("button", { name: "Account menu" })
      await page.goto(role === "USER" ? "/settings" : "/module")
      await expect(shell).toHaveAttribute("data-portal-appearance", "light")
      await menu.click()
      await expect(
        page.getByRole("menuitemradio", { name: "Light Mode" }),
      ).toBeChecked()
      await page.getByRole("menuitemradio", { name: "Dark Mode" }).click()
      await expect(shell).toHaveAttribute("data-portal-appearance", "dark")
      await expect(shell).toHaveCSS("color-scheme", "dark")
      await expect.poll(() => appearance).toBe("dark")
      await page.reload()
      await expect(shell).toHaveAttribute("data-portal-appearance", "dark")
      if (role === "USER") {
        await expect(
          page.locator("#app-sidebar img[alt='Converyn']"),
        ).toHaveAttribute("src", "/auth/converyn-logo-w-text-white.svg")
      }
      if (role !== "USER") {
        await menu.click()
        await page.getByRole("menuitem", { name: "Settings" }).click()
        await expect(page).toHaveURL("/settings")
        await expect(shell).toHaveAttribute("data-portal-appearance", "dark")
      }
      rejectSave = true
      await menu.click()
      await expect(
        page.getByRole("menuitemradio", { name: "Dark Mode" }),
      ).toBeChecked()
      await page.getByRole("menuitemradio", { name: "Light Mode" }).click()
      await expect(page.getByText("Couldn’t save appearance")).toBeVisible()
      await expect(shell).toHaveAttribute("data-portal-appearance", "dark")
      await page.goto("/")
      await expect(shell).not.toHaveAttribute("data-portal-appearance")
      await expect(shell).toHaveCSS("color-scheme", "light")
    },
  )
}

test("a portal document applies cached appearance before hydration", async ({
  page,
}) => {
  await page.route("**/_next/static/**/*.js", (route) => route.abort())
  await page.addInitScript(() => {
    sessionStorage.setItem("nexus.auth.token", "test-session")
    sessionStorage.setItem("nexus.portal.appearance", "dark")
  })

  await page.goto("/dashboard")
  await expect(page.locator("body")).toHaveAttribute(
    "data-portal-appearance",
    "dark",
  )
})

test("signing in renders the portal without the React script warning", async ({
  page,
}) => {
  await mockApi(page, "USER")
  await page.route("**/api/auth/settings", (route) =>
    route.fulfill({
      json: {
        preferences: { ...defaultPreferences, appearance: "dark" },
        sessions: [],
      },
    }),
  )
  const scriptWarnings: string[] = []
  page.on("console", (message) => {
    if (message.text().includes("Encountered a script tag while rendering")) {
      scriptWarnings.push(message.text())
    }
  })

  await page.goto("/login")
  await page
    .getByLabel("Email address", { exact: true })
    .fill(accountFor("USER").email)
  await page
    .getByLabel("Password", { exact: true })
    .fill("RegressionPassword123!")
  await page.getByRole("button", { name: "Sign In", exact: true }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
  await expect(page.locator("body")).toHaveAttribute(
    "data-portal-appearance",
    "dark",
  )
  expect(scriptWarnings).toEqual([])
})

test("switching accounts loads the next account appearance", async ({
  page,
}) => {
  let token = "test-session"
  await restoreSession(page, "USER", { accessToken: () => token })
  const secondAccount = accountFor("USER", {
    id: "second-client",
    email: "second-client@example.com",
  })
  await page.route("**/api/auth/me", (route) =>
    route.request().headers().authorization === "Bearer second-session"
      ? route.fulfill({ json: { user: secondAccount } })
      : route.fallback(),
  )
  await page.route("**/api/auth/settings", (route) =>
    route.fulfill({
      json: {
        preferences: {
          ...defaultPreferences,
          appearance:
            route.request().headers().authorization === "Bearer second-session"
              ? "light"
              : "dark",
        },
        sessions: [],
      },
    }),
  )
  await page.route("**/api/auth/login", (route) => {
    expect(route.request().postDataJSON().email).toBe(secondAccount.email)
    token = "second-session"
    return route.fulfill({
      json: {
        token: "second-session",
        refreshToken: "second-refresh",
        user: secondAccount,
        expiresIn: 900,
      },
    })
  })
  const shell = page.locator("body")
  await page.goto("/dashboard")
  await expect(shell).toHaveAttribute("data-portal-appearance", "dark")
  await page.getByRole("button", { name: "Account menu" }).click()
  await page.getByRole("menuitem", { name: "Log out", exact: true }).click()
  await expect(page).toHaveURL(/\/login$/)
  await expect(shell).not.toHaveAttribute("data-portal-appearance")
  await page
    .getByLabel("Email address", { exact: true })
    .fill(secondAccount.email)
  await page
    .getByLabel("Password", { exact: true })
    .fill("RegressionPassword123!")
  await page.getByRole("button", { name: "Sign In", exact: true }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
  await expect(shell).toHaveAttribute("data-portal-appearance", "light")
  await page.reload()
  await expect(shell).toHaveAttribute("data-portal-appearance", "light")
})

for (const appearance of ["light", "dark"] as const) {
  test(
    "shared overlays and controls render in " + appearance,
    async ({ page }, testInfo) => {
      await restoreSession(page, "USER")
      await page.route("**/api/auth/settings", (route) =>
        route.fulfill({
          json: {
            preferences: { ...defaultPreferences, appearance },
            sessions: [],
          },
        }),
      )
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto("/settings")
      const surface =
        appearance === "dark" ? "rgb(32, 42, 59)" : "rgb(243, 247, 249)"
      const menu = page.getByRole("button", { name: "Account menu" })
      await menu.click()
      await expect(page.getByRole("menu")).toHaveCSS(
        "background-color",
        surface,
      )
      await expect(
        page.getByRole("menuitemradio", {
          name: appearance === "dark" ? "Dark Mode" : "Light Mode",
        }),
      ).toBeChecked()
      await page.keyboard.press("Escape")
      await expect(menu).toBeFocused()

      const changePassword = page.getByRole("button", {
        name: "Change password",
        exact: true,
      })
      await changePassword.click()
      const dialog = page.getByRole("dialog", { name: "Change password" })
      await expect(dialog).toHaveCSS("background-color", surface)
      const input = dialog.getByLabel("Current password", { exact: true })
      await input.focus()
      await expect(input).toBeFocused()
      await expect(input).toHaveCSS(
        "border-color",
        appearance === "dark" ? "rgb(131, 162, 255)" : "rgb(41, 74, 155)",
      )
      await page.screenshot({
        path: testInfo.outputPath("settings-dialog-desktop.png"),
      })
      await page.setViewportSize({ width: 390, height: 844 })
      await expect
        .poll(async () => {
          const box = await dialog.boundingBox()
          return Boolean(box && box.x >= 0 && box.x + box.width <= 390)
        })
        .toBe(true)
      await page.screenshot({
        path: testInfo.outputPath("settings-dialog-mobile.png"),
      })
      await page.keyboard.press("Escape")
      await expect(dialog).toBeHidden()

      await page.getByRole("tab", { name: "Notifications" }).click()
      const toggle = page.getByRole("switch", { name: "Workflow updates" })
      await expect(toggle).toBeChecked()
      await toggle.uncheck()
      await expect(toggle).not.toBeChecked()
    },
  )
}
