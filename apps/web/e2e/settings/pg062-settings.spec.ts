import { expect, test, type Page } from "@playwright/test"
import { randomUUID } from "node:crypto"
import { restoreSession } from "../regression-support"
import { responseGate } from "../support/pg021-response-gate"

test.use({ trace: "off", screenshot: "off", video: "off" })

const initial = {
  timeZone: "Asia/Manila",
  dateFormat: "MM/DD/YYYY",
  timeFormat: "12h",
  workflowNotifications: true,
  appearance: "light",
}

const current = {
  id: "pg062-current",
  device: "Synthetic current device",
  location: null,
  createdAt: "2026-01-01T23:15:00.000Z",
  lastActiveAt: "2026-01-01T23:15:00.000Z",
  current: true,
}

async function mockSettings(page: Page) {
  await restoreSession(page, "USER")
  const state = {
    prefs: { ...initial },
    writes: [] as unknown[],
    sessions: [
      current,
      {
        ...current,
        id: "pg062-other",
        device: "Synthetic other device",
        current: false,
      },
    ],
  }
  await page.route("**/api/auth/settings", async (route) => {
    if (route.request().method() === "PATCH") {
      const patch = route.request().postDataJSON() as Partial<typeof initial>
      state.writes.push(patch)
      state.prefs = { ...state.prefs, ...patch }
      await route.fulfill({ json: state.prefs })
      return
    }
    await route.fulfill({
      json: { preferences: state.prefs, sessions: state.sessions },
    })
  })
  await page.route("**/api/auth/sessions/pg062-other", async (route) => {
    expect(route.request().method()).toBe("DELETE")
    state.sessions = [current]
    await route.fulfill({ status: 204 })
  })
  await page.goto("/settings")
  await expect(
    page
      .locator("#active-sessions")
      .getByText("Synthetic current device", { exact: true }),
  ).toBeVisible()
  return state
}

test("PG-062 T010 V096 anonymous portal admission", async ({ page }) => {
  await page.goto("/settings")
  await expect(page).toHaveURL(/\/login$/)
  await expect(
    page.getByRole("heading", { name: "Settings", exact: true }),
  ).toHaveCount(0)
})

test("PG-062 T011 supporting source-current appearance controls", async ({
  page,
}, info) => {
  info.setTimeout(85_000)
  const errors: unknown[] = []
  for (const [index, role] of (
    ["USER", "STAFF", "ADMIN", "SUPERADMIN"] as const
  ).entries()) {
    const fresh = await page.context().newPage()
    try {
      await test.step(
        `V${String(97 + index).padStart(3, "0")} ${role} supporting control`,
        async () => {
          await fresh.setViewportSize({
            width: role === "STAFF" ? 390 : 1440,
            height: 900,
          })
          await restoreSession(fresh, role)
          let appearance = "light"
          let refuseLight = false
          const writes: object[] = []
          await fresh.route("**/api/auth/settings", async (route) => {
            if (route.request().method() !== "PATCH") {
              await route.fulfill({
                json: { preferences: { ...initial, appearance }, sessions: [] },
              })
              return
            }
            const body = route.request().postDataJSON() as {
              appearance: string
            }
            writes.push(body)
            if (refuseLight) {
              await route.fulfill({
                status: 500,
                json: { error: "Synthetic appearance failure" },
              })
              return
            }
            appearance = body.appearance
            await route.fulfill({ json: { ...initial, appearance } })
          })
          await fresh.goto("/settings")
          const shell = fresh.locator("body")
          await expect(shell).toHaveAttribute("data-portal-appearance", "light")
          const dark = fresh.getByRole("button", {
            name: "Switch to dark mode",
            exact: true,
          })
          await tabTo(fresh, dark)
          await fresh.keyboard.press("Enter")
          await expect(shell).toHaveAttribute("data-portal-appearance", "dark")
          await expect(shell).toHaveCSS("color-scheme", "dark")
          await expect.poll(() => appearance).toBe("dark")
          await fresh.reload()
          await expect(shell).toHaveAttribute("data-portal-appearance", "dark")
          refuseLight = true
          const light = fresh.getByRole("button", {
            name: "Switch to light mode",
            exact: true,
          })
          await tabTo(fresh, light)
          await fresh.keyboard.press("Enter")
          await expect(shell).toHaveAttribute("data-portal-appearance", "dark")
          expect(writes).toEqual([
            { appearance: "dark" },
            { appearance: "light" },
          ])
          await expect(
            fresh.getByText("Couldn't save appearance", { exact: true }),
          ).toBeVisible()
        },
        { timeout: 18_000 },
      )
    } catch (error) {
      errors.push(new Error(role, { cause: error }))
    } finally {
      await fresh.close()
    }
  }
  if (errors.length)
    throw new AggregateError(errors, "PG-062 supporting appearance")
})

test("PG-062 T015 dirty draft, cancellation and formatted session dates", async ({
  page,
}) => {
  const state = await mockSettings(page)
  const preferences = page.getByRole("tab", {
    name: "Preferences",
    exact: true,
  })
  await preferences.click()
  const timezone = page.getByRole("combobox", { name: "Time zone" })
  const dates = page.getByRole("combobox", { name: "Date format" })
  const times = page.getByRole("combobox", { name: "Time format" })
  const save = page.getByRole("button", {
    name: "Save preferences",
    exact: true,
  })
  await expect(save).toBeDisabled()
  await timezone.selectOption("UTC")
  await expect(save).toBeEnabled()
  expect(state.writes).toEqual([])
  await page.getByRole("tab", { name: "Notifications", exact: true }).click()
  await preferences.click()
  await expect(timezone).toHaveValue("UTC")
  await page.getByRole("button", { name: "Cancel", exact: true }).click()
  await expect(timezone).toHaveValue("Asia/Manila")
  await expect(save).toBeDisabled()
  expect(state.writes).toEqual([])
  for (const [id, zone, date, time, label] of [
    ["V115", "UTC", "YYYY-MM-DD", "24h", /2026-01-01, 23:15/],
    ["V116", "Asia/Manila", "DD/MM/YYYY", "12h", /02\/01\/2026, 7:15\sAM/],
  ] as const) {
    await test.step(id, async () => {
      await timezone.selectOption(zone)
      await dates.selectOption(date)
      await times.selectOption(time)
      await save.click()
      await expect(save).toBeDisabled()
      expect(state.writes.at(-1)).toEqual({
        timeZone: zone,
        dateFormat: date,
        timeFormat: time,
        workflowNotifications: true,
      })
      await page.getByRole("tab", { name: "Security", exact: true }).click()
      await expect(
        page
          .locator("#active-sessions")
          .getByRole("listitem")
          .filter({ hasText: "Synthetic current device" })
          .getByText(label),
      ).toBeVisible()
      await preferences.click()
    })
  }
})

async function tabTo(page: Page, target: ReturnType<Page["getByRole"]>) {
  for (let step = 0; step < 36; step += 1) {
    if (await target.evaluate((node) => node === document.activeElement)) return
    await page.keyboard.press("Tab")
  }
  await expect(target).toBeFocused()
}

test("PG-062 T016 responsive geometry and reachable keyboard controls", async ({
  page,
}, info) => {
  info.setTimeout(110_000)
  const errors: unknown[] = []
  for (const [width, height] of [
    [399, 844],
    [400, 844],
    [639, 900],
    [640, 900],
    [1023, 900],
    [1024, 900],
    [390, 844],
    [1440, 900],
  ]) {
    const fresh = await page.context().newPage()
    try {
      await test.step(
        `${width}×${height}`,
        async () => {
          await fresh.setViewportSize({ width, height })
          await mockSettings(fresh)
          const security = fresh.getByRole("tab", {
            name: "Security",
            exact: true,
          })
          const main = fresh.locator("main").filter({
            has: fresh.getByRole("heading", {
              name: "Settings",
              exact: true,
            }),
          })
          const aside = main.getByRole("complementary", {
            name: "Account settings overview",
          })
          const tablist = main.getByRole("tablist", {
            name: "Settings sections",
          })
          const dims = await fresh.evaluate(() => ({
            width: innerWidth,
            scroll: document.documentElement.scrollWidth,
          }))
          const panel = await main.getByRole("tabpanel").boundingBox()
          const side = await aside.boundingBox()
          await info.attach(`${width}-layout`, {
            body: JSON.stringify({
              dims,
              panel,
              side,
              main: await main.boundingBox(),
              tablist: await tablist.boundingBox(),
            }),
            contentType: "application/json",
          })
          expect(dims.width).toBe(width)
          expect(dims.scroll).toBeLessThanOrEqual(width)
          expect(panel).not.toBeNull()
          expect(side).not.toBeNull()
          if (width < 1024) expect(side!.y).toBeGreaterThan(panel!.y)
          else expect(side!.x).toBeGreaterThan(panel!.x)
          if (width < 400) await expect(security.locator("svg")).toBeHidden()
          else await expect(security.locator("svg")).toBeVisible()
          await tabTo(fresh, security)
          await fresh.keyboard.press("ArrowRight")
          await expect(
            main.getByRole("tab", { name: "Notifications", exact: true }),
          ).toHaveAttribute("aria-selected", "true")
          const updates = main.getByRole("switch", {
            name: "Workflow updates",
          })
          await tabTo(fresh, updates)
          await fresh.keyboard.press("Space")
          await expect(updates).not.toBeChecked()
          const notifications = main.getByRole("tab", {
            name: "Notifications",
            exact: true,
          })
          await tabTo(fresh, notifications)
          await fresh.keyboard.press("ArrowRight")
          await expect(
            main.getByRole("tab", { name: "Preferences", exact: true }),
          ).toHaveAttribute("aria-selected", "true")
          await tabTo(fresh, main.getByRole("combobox", { name: "Time zone" }))
          const notifyShortcut = aside.getByRole("button", {
            name: "Shortcut: notification settings",
            exact: true,
          })
          await tabTo(fresh, notifyShortcut)
          await fresh.keyboard.press("Enter")
          await expect(main.locator("#notification-settings")).toBeFocused()
          const sessions = aside.getByRole("button", {
            name: "Shortcut: active sessions",
            exact: true,
          })
          await tabTo(fresh, sessions)
          await fresh.keyboard.press("Enter")
          await expect(main.locator("#active-sessions")).toBeFocused()
          const signout = main
            .getByRole("listitem")
            .filter({ hasText: "Synthetic other device" })
            .getByRole("button", { name: "Sign out", exact: true })
          await tabTo(fresh, signout)
          await fresh.keyboard.press("Enter")
          const dialog = fresh.getByRole("dialog", {
            name: "Sign out this session?",
          })
          await expect(dialog).toBeVisible()
          await fresh.keyboard.press("Escape")
          await expect(dialog).toHaveCount(0)
          await expect(signout).toBeFocused()
          await fresh.keyboard.press("Enter")
          await tabTo(
            fresh,
            dialog.getByRole("button", { name: "Cancel", exact: true }),
          )
          await fresh.keyboard.press("Enter")
          await expect(dialog).toHaveCount(0)
          await expect(signout).toBeFocused()
          const change = main.getByRole("button", {
            name: "Change password",
            exact: true,
          })
          await tabTo(fresh, change)
          await fresh.keyboard.press("Enter")
          const password = fresh.getByRole("dialog", {
            name: "Change password",
            exact: true,
          })
          await expect(password).toBeVisible()
          await fresh.keyboard.press("Escape")
          await expect(password).toHaveCount(0)
          await tabTo(fresh, signout)
          await fresh.keyboard.press("Enter")
          await tabTo(
            fresh,
            dialog.getByRole("button", { name: "Sign out", exact: true }),
          )
          await fresh.keyboard.press("Enter")
          await expect(dialog).toHaveCount(0)
          await expect(signout).toHaveCount(0)
          await tabTo(fresh, change)
          await expect(
            fresh.getByText("Session signed out", { exact: true }),
          ).toBeVisible()
        },
        { timeout: 12_000 },
      )
    } catch (error) {
      errors.push(new Error(`${width}×${height}`, { cause: error }))
    } finally {
      await fresh.close()
    }
  }
  if (errors.length) throw new AggregateError(errors, "PG-062 responsive lanes")
})

test("PG-062 T018 obsolete Settings replies and account replacement", async ({
  page,
  request,
}, info) => {
  info.setTimeout(120_000)
  const errors: unknown[] = []
  const lanes = [
    ["V130", 200],
    ["V131", 200],
    ["V132", 503],
    ["V133", 200],
  ] as const
  const selected = process.env.PG062_ASYNC_LANE
  if (selected !== undefined)
    expect(["V130", "account-replacement"]).toContain(selected)
  for (const [id, status] of lanes.filter(
    ([id]) =>
      !selected ||
      (selected === "account-replacement" ? id !== "V130" : id === selected),
  )) {
    const fresh = await page.context().newPage()
    const release = responseGate()
    try {
      await test.step(
        id,
        async () => {
          const account = (name: string) => ({
            id: `pg062-${name}`,
            email: `pg062-${name}@example.test`,
            fullName: `Synthetic ${name}`,
            role: "USER",
            isActive: true,
            permissions: [
              "dashboard:read",
              "profile:read",
              "profile:change-password",
            ],
            createdAt: "2026-01-01T00:00:00.000Z",
          })
          const a = account("a")
          const b = account("b")
          await fresh.addInitScript(() => {
            if (!sessionStorage.getItem("nexus.auth.token")) {
              sessionStorage.setItem("nexus.auth.token", "pg062-a")
            }
          })
          await fresh.route("**/api/**", (route) =>
            route.fulfill({ json: { notifications: [], unreadCount: 0 } }),
          )
          await fresh.route("**/api/auth/me", async (route) => {
            const bearer = route.request().headers().authorization
            await route.fulfill({
              json: { user: bearer === "Bearer pg062-b" ? b : a },
            })
          })
          await fresh.route("**/api/auth/login", async (route) => {
            const body = route.request().postDataJSON() as { email?: string }
            const actor = body.email === b.email ? b : a
            await route.fulfill({
              json: {
                user: actor,
                token: actor === b ? "pg062-b" : "pg062-a",
                refreshToken: "synthetic-refresh",
                expiresIn: 900,
              },
            })
          })
          let holding = false
          let received = false
          await fresh.route("**/api/auth/settings", async (route) => {
            const isB =
              route.request().headers().authorization === "Bearer pg062-b"
            const payload = {
              preferences: {
                ...initial,
                timeZone: isB ? "UTC" : "Asia/Manila",
              },
              sessions: [
                {
                  ...current,
                  device: isB ? "PG-062 device B" : "PG-062 device A",
                },
              ],
            }
            if (holding && !received && !isB) {
              received = true
              await release.promise
              await route.fulfill({
                status,
                headers: { "x-pg062-obsolete": id },
                json:
                  status === 200
                    ? payload
                    : { error: "Obsolete Settings error" },
              })
              return
            }
            await route.fulfill({ json: payload })
          })
          await fresh.goto("/dashboard")
          const menu = fresh.getByRole("button", {
            name: "Account menu",
            exact: true,
          })
          await expect(menu).toBeVisible()
          if (id === "V130") {
            expect(process.env.PG062_SETTINGS_UPSTREAM).toBe(
              "http://127.0.0.1:5274",
            )
            const lane = `pg062-${randomUUID()}`
            await expect(fresh.locator("body")).toHaveAttribute(
              "data-portal-appearance",
              "light",
            )
            await fresh.evaluate((identity) => {
              const original = window.fetch.bind(window)
              window.fetch = (input, options) => {
                const url = new URL(
                  input instanceof Request ? input.url : String(input),
                  location.origin,
                )
                if (
                  url.origin === location.origin &&
                  url.pathname === "/api/auth/settings"
                ) {
                  url.pathname = `/api/pg062-held-settings/${identity}`
                  return original(url, options)
                }
                return original(input, options)
              }
            }, lane)
            await fresh.route("**/api/pg062-held-settings/*", (route) =>
              route.continue(),
            )
            await menu.click()
            await fresh
              .getByRole("menuitem", { name: "Settings", exact: true })
              .click()
            const upstream = async () => {
              const response = await request.get(
                `http://127.0.0.1:5274/__pg062/receipt?lane=${lane}`,
              )
              expect(response.status()).toBe(200)
              return (await response.json()) as {
                received?: boolean
                closed?: boolean
              }
            }
            await expect
              .poll(async () => (await upstream()).received)
              .toBe(true)
            const abort = fresh
              .waitForEvent("requestfailed", {
                timeout: 7500,
                predicate: (candidate) =>
                  new URL(candidate.url()).pathname ===
                  `/api/pg062-held-settings/${lane}`,
              })
              .catch(() => null)
            await menu.click()
            await fresh
              .getByRole("menuitem", { name: "Profile", exact: true })
              .click()
            const error = (await abort)?.failure()?.errorText
            await info.attach(id, {
              body: JSON.stringify({ lane, error, upstream: await upstream() }),
              contentType: "application/json",
            })
            expect(error).toContain("ERR_ABORTED")
            return
          }
          await fresh.evaluate(() => {
            const send = window.fetch.bind(window)
            window.fetch = (input, options) => {
              const path = new URL(
                input instanceof Request ? input.url : String(input),
                location.origin,
              )
              return path.origin === location.origin &&
                path.pathname === "/api/auth/settings"
                ? send(input, { ...options, signal: null })
                : send(input, options)
            }
          })
          await menu.click()
          holding = true
          await fresh
            .getByRole("menuitem", { name: "Settings", exact: true })
            .click()
          await expect.poll(() => received).toBe(true)
          await menu.click()
          await fresh
            .getByRole("menuitem", { name: "Log out", exact: true })
            .click()
          await expect(fresh).toHaveURL(/\/login$/)
          expect(
            await fresh.evaluate(
              () => sessionStorage.getItem("nexus.auth.token") === null,
            ),
          ).toBe(true)
          await fresh.getByLabel("Email address", { exact: true }).fill(b.email)
          await fresh
            .getByLabel("Password", { exact: true })
            .fill("Synthetic-login-062!")
          await fresh
            .getByRole("button", { name: "Sign In", exact: true })
            .click()
          await expect(fresh).toHaveURL(/\/dashboard$/)
          await menu.click()
          await fresh
            .getByRole("menuitem", { name: "Settings", exact: true })
            .click()
          const region = fresh.locator("#active-sessions")
          await expect(
            region.getByText("PG-062 device B", { exact: true }),
          ).toBeVisible()
          const old = fresh.waitForResponse(
            (response) => response.headers()["x-pg062-obsolete"] === id,
            { timeout: 7000 },
          )
          release.resolve()
          expect((await old).status()).toBe(status)
          await (await old).body()
          await expect(
            region.getByText("PG-062 device B", { exact: true }),
          ).toBeVisible()
          await expect(
            region.getByText("PG-062 device A", { exact: true }),
          ).toHaveCount(0)
          await expect(
            fresh.getByText("Obsolete Settings error", { exact: true }),
          ).toHaveCount(0)
          expect(
            await fresh.evaluate(
              () => sessionStorage.getItem("nexus.auth.token") === "pg062-b",
            ),
          ).toBe(true)
          const preferences = fresh.getByRole("tab", {
            name: "Preferences",
            exact: true,
          })
          await preferences.click()
          await expect(
            fresh.getByRole("combobox", { name: "Time zone" }),
          ).toHaveValue("UTC")
          await expect(
            fresh.getByRole("combobox", { name: "Date format" }),
          ).toHaveValue("MM/DD/YYYY")
          await expect(
            fresh.getByRole("combobox", { name: "Time format" }),
          ).toHaveValue("12h")
          await fresh
            .getByRole("tab", { name: "Notifications", exact: true })
            .click()
          await expect(
            fresh.getByRole("switch", { name: "Workflow updates" }),
          ).toBeChecked()
          if (id === "V133") {
            await menu.click()
            await fresh
              .getByRole("menuitem", { name: "Log out", exact: true })
              .click()
            await fresh
              .getByLabel("Email address", { exact: true })
              .fill(a.email)
            await fresh
              .getByLabel("Password", { exact: true })
              .fill("Synthetic-login-062!")
            await fresh
              .getByRole("button", { name: "Sign In", exact: true })
              .click()
            await expect(fresh).toHaveURL(/\/dashboard$/)
            await menu.click()
            await fresh
              .getByRole("menuitem", { name: "Settings", exact: true })
              .click()
            await expect(
              region.getByText("PG-062 device A", { exact: true }),
            ).toBeVisible()
            await preferences.click()
            await expect(
              fresh.getByRole("combobox", { name: "Time zone" }),
            ).toHaveValue("Asia/Manila")
          }
        },
        { timeout: 26_000 },
      )
    } catch (error) {
      errors.push(new Error(id, { cause: error }))
    } finally {
      release.resolve()
      await fresh.close()
    }
  }
  if (errors.length)
    throw new AggregateError(errors, "PG-062 async Settings lanes")
})

test("PG-062 T017 validation, pending password and retry", async ({ page }) => {
  await mockSettings(page)
  const release = responseGate()
  let network = 0
  let exactBody = false
  const currentValue = "Synthetic-old-123!"
  const newValue = "Synthetic-new-123!"
  await page.route("**/api/auth/change-password", async (route) => {
    network += 1
    const body = route.request().postDataJSON() as Record<string, unknown>
    exactBody =
      Object.keys(body).length === 2 &&
      body.currentPassword === currentValue &&
      body.newPassword === newValue
    if (network === 1) {
      await release.promise
      await route.fulfill({
        status: 400,
        json: { error: "Synthetic credential rejected" },
      })
    } else await route.fulfill({ status: 204 })
  })
  await page
    .getByRole("button", { name: "Change password", exact: true })
    .click()
  const dialog = page.getByRole("dialog", {
    name: "Change password",
    exact: true,
  })
  const currentInput = dialog.locator("input[name=currentPassword]")
  const newInput = dialog.locator("input[name=newPassword]")
  const confirm = dialog.locator("input[name=confirmPassword]")
  try {
    await newInput.fill(newValue)
    await confirm.fill(newValue)
    await confirm.press("Enter")
    await expect(currentInput).toBeFocused()
    expect(network).toBe(0)
    await currentInput.fill(currentValue)
    await newInput.clear()
    await newInput.pressSequentially("short")
    await confirm.press("Enter")
    await expect(newInput).toBeFocused()
    expect(network).toBe(0)
    await newInput.fill(newValue)
    await confirm.clear()
    await confirm.press("Enter")
    await expect(confirm).toBeFocused()
    expect(network).toBe(0)
    await newInput.fill("weakpasswordonly")
    await confirm.fill("weakpasswordonly")
    await confirm.press("Enter")
    await expect(
      dialog.getByText("Include at least one capital letter.", { exact: true }),
    ).toBeVisible()
    expect(network).toBe(0)
    await newInput.fill(newValue)
    await confirm.fill("Synthetic-different-123!")
    await confirm.press("Enter")
    await expect(
      dialog.getByText("The new passwords do not match."),
    ).toBeVisible()
    expect(network).toBe(0)
    await confirm.fill(newValue)
    await confirm.press("Enter")
    await expect(
      dialog.getByRole("button", { name: "Updating…" }),
    ).toBeDisabled()
    await page.keyboard.press("Escape")
    await expect(dialog).toBeVisible()
    release.resolve()
    await expect(
      dialog.getByText("Synthetic credential rejected"),
    ).toBeVisible()
    expect(
      await confirm.evaluate((input: HTMLInputElement) => input.value.length),
    ).toBe(newValue.length)
    await confirm.press("Enter")
    await expect(
      page.getByRole("dialog", { name: "Password changed", exact: true }),
    ).toBeVisible()
    expect(network).toBe(2)
    expect(exactBody).toBe(true)
  } finally {
    release.resolve()
  }
})
