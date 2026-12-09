import { expect, test, type Page, type Route } from "@playwright/test"
import { restoreSession } from "../regression-support"
import type { Profile } from "../../src/features/profile/api/profile-api"

const widths = [390, 639, 640, 767, 768, 1023, 1024, 1279, 1280, 1440]
const details = {
  user: {
    id: "pg046-staff",
    fullName: "Synthetic Morgan",
    email: "morgan@pg046.test",
    contactNumber: "09123456789",
    role: "STAFF",
    isActive: true,
    permissions: ["profile:read", "profile:change-password"],
    createdAt: "2026-01-01T00:00:00Z",
  },
  imageUrl: null,
  bannerUrl: null,
  employee: {
    employeeId: "PG046-A",
    position: "Engineer",
    employmentType: "FULL_TIME",
    status: "ACTIVE",
    startDate: null,
    department: null,
    team: null,
  },
  specialist: {
    bio: "Synthetic bio",
    imageUrl: "",
    specialties: ["Web"],
    updatedAt: "2026-01-01T00:00:00Z",
    socialLinks: [],
    projects: [],
  },
} satisfies Profile
function held() {
  let release!: () => void
  const promise = new Promise<void>((done) => {
    release = done
  })
  return { promise, release }
}
async function open(
  page: Page,
  handle: (route: Route) => Promise<void> = (route) =>
    route.fulfill({ json: details }),
) {
  await restoreSession(page, "STAFF")
  await page.route("**/api/auth/profile", handle)
  await page.goto("/profile")
}
async function tab(page: Page, target: ReturnType<Page["getByRole"]>) {
  await expect(target).toBeVisible()
  for (let i = 0; i < 70; i++) {
    if (await target.evaluate((el) => document.activeElement === el)) {
      await expect(target).toBeFocused()
      expect(await target.evaluate((el) => el.matches(":focus-visible"))).toBe(
        true,
      )
      return
    }
    await page.keyboard.press("Tab")
  }
  await expect(target).toBeFocused()
}
const edit = (page: Page) =>
  page.getByRole("button", { name: "Edit profile", exact: true })

test("PG-046-T013 verifies portal admission and clears revoked account", async ({
  browser,
  baseURL,
  page,
}) => {
  test.setTimeout(120000)
  const anonymous = await browser.newContext({ baseURL })
  try {
    const tab = await anonymous.newPage()
    let profileCalls = 0
    await tab.route("**/api/auth/profile", (route) => {
      profileCalls++
      return route.fulfill({ json: details })
    })
    await tab.goto("/profile")
    await expect(tab).toHaveURL(/\/login$/, { timeout: 20000 })
    expect(profileCalls).toBe(0)
  } finally {
    await anonymous.close()
  }
  for (const role of ["USER", "STAFF", "ADMIN", "SUPERADMIN"] as const) {
    const context = await browser.newContext({ baseURL })
    try {
      const candidate = await context.newPage()
      await restoreSession(candidate, role)
      const profile = {
        ...details,
        user: {
          ...details.user,
          role,
          headOf:
            role === "ADMIN"
              ? { id: "pg046-dept", name: "Synthetic Department" }
              : null,
        },
        employee: role === "USER" ? null : details.employee,
        specialist: role === "STAFF" ? details.specialist : null,
      }
      await candidate.route("**/api/auth/profile", (route) =>
        route.fulfill({ json: profile }),
      )
      await candidate.goto("/profile")
      await expect(edit(candidate)).toBeEnabled()
      await expect(
        candidate.getByRole("button", {
          name: "Edit specialist profile",
          exact: true,
        }),
      ).toHaveCount(role === "STAFF" ? 1 : 0)
      if (role === "USER") {
        await candidate.route("**/api/auth/me", (route) =>
          route.fulfill({
            status: 401,
            json: { error: "Invalid or expired session" },
          }),
        )
        await candidate.evaluate(() =>
          window.dispatchEvent(new Event("nexus:account-updated")),
        )
        await expect(candidate).toHaveURL(/\/login$/)
        expect(
          await candidate.evaluate(() =>
            sessionStorage.getItem("nexus.auth.token"),
          ),
        ).toBeNull()
        await expect(edit(candidate)).toHaveCount(0)
      }
    } finally {
      await context.close()
    }
  }
  await open(page)
  await expect(edit(page)).toBeEnabled()
  await page.route("**/api/auth/me", (route) =>
    route.fulfill({
      status: 401,
      json: { error: "Invalid or expired session" },
    }),
  )
  await page.evaluate(() =>
    window.dispatchEvent(new Event("nexus:account-updated")),
  )
  await expect(page).toHaveURL(/\/internal\/login$/, { timeout: 20000 })
  await expect(page.getByText("Synthetic Morgan")).toHaveCount(0)
  expect(
    await page.evaluate(() => sessionStorage.getItem("nexus.auth.token")),
  ).toBeNull()
})

test("PG-046-T020 observes profile transport abort and obsolete response independently", async ({
  page,
}) => {
  test.setTimeout(90000)
  const first = held(),
    release = held()
  await page.addInitScript(() => {
    const fetchOriginal = window.fetch.bind(window)
    window.fetch = async (input, init) => {
      try {
        return await fetchOriginal(input, init)
      } catch (error) {
        if (
          String(input).endsWith("/api/auth/profile") &&
          init?.signal?.aborted &&
          error instanceof DOMException &&
          error.name === "AbortError"
        )
          sessionStorage.setItem("pg046-aborted", "yes")
        throw error
      }
    }
  })
  try {
    await open(page, async (route) => {
      first.release()
      await release.promise
      await route.fulfill({ json: details })
    })
    await first.promise
    await page.request.get("/settings")
    await page.getByRole("button", { name: "Account menu" }).click()
    await page.getByRole("menuitem", { name: "Settings", exact: true }).click()
    await expect(page).toHaveURL(/\/settings$/)
    await expect
      .poll(() => page.evaluate(() => sessionStorage.getItem("pg046-aborted")))
      .toBe("yes")
    await expect(edit(page)).toHaveCount(0)
  } finally {
    release.release()
  }
  const obsoleteStarted = held()
  const obsoleteRelease = held()
  await page.addInitScript(() => {
    const original = window.fetch.bind(window)
    window.fetch = async (input, init) => {
      if (
        String(input).endsWith("/api/auth/profile") &&
        sessionStorage.getItem("pg046-obsolete") === "hold"
      ) {
        sessionStorage.setItem("pg046-obsolete", "started")
        const response = await original(input, { ...init, signal: null })
        const body = await response.clone().json()
        document.documentElement.dataset.pg046ObsoleteDelivered =
          body.user.fullName
        return response
      }
      return original(input, init)
    }
  })
  await page.unroute("**/api/auth/profile")
  let reads = 0
  await page.route("**/api/auth/profile", async (route) => {
    if (++reads === 1) {
      obsoleteStarted.release()
      await obsoleteRelease.promise
      return route.fulfill({
        json: {
          ...details,
          user: { ...details.user, fullName: "Synthetic obsolete" },
        },
      })
    }
    return route.fulfill({ json: details })
  })
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("pg046-obsolete"))
      sessionStorage.setItem("pg046-obsolete", "hold")
  })
  try {
    await page.goto("/profile")
    await obsoleteStarted.promise
    await page.getByRole("button", { name: "Account menu" }).click()
    await page.getByRole("menuitem", { name: "Settings", exact: true }).click()
    await expect(page).toHaveURL(/\/settings$/)
    await page.getByRole("button", { name: /account menu/i }).click()
    await page.getByRole("menuitem", { name: "Profile", exact: true }).click()
    await expect(
      page.getByRole("heading", { name: "Synthetic Morgan" }),
    ).toBeVisible()
    obsoleteRelease.release()
    await expect(page.locator("html")).toHaveAttribute(
      "data-pg046-obsolete-delivered",
      "Synthetic obsolete",
    )
    await expect(
      page.getByRole("heading", { name: "Synthetic Morgan" }),
    ).toBeVisible()
    await expect(page.getByText("Synthetic obsolete")).toHaveCount(0)
  } finally {
    obsoleteRelease.release()
  }
  await page.unroute("**/api/auth/profile")
  let unavailable = true
  await page.route("**/api/auth/profile", (route) =>
    unavailable
      ? route.fulfill({
          status: 503,
          json: { error: "Synthetic profile unavailable" },
        })
      : route.fulfill({ json: details }),
  )
  await page.reload()
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: "Synthetic profile unavailable" }),
  ).toBeVisible()
  await expect(edit(page)).toBeDisabled()
  unavailable = false
  await page.getByRole("button", { name: "Try again", exact: true }).click()
  await expect(edit(page)).toBeEnabled()
  await expect(
    page.getByRole("heading", { name: "Synthetic Morgan" }),
  ).toBeVisible()
})

test("PG-046-T021 exercises keyboard personal editing and account refresh", async ({
  page,
}) => {
  test.setTimeout(180000)
  let saved = structuredClone(details) as Profile
  let writes = 0
  const pending = held()
  const respond = held()
  const payloads: unknown[] = []
  await open(page, async (route) => {
    if (route.request().method() === "PATCH") {
      writes++
      const body = route.request().postDataJSON() as {
        fullName: string
        contactNumber: string
      }
      payloads.push(body)
      if (writes === 1) {
        pending.release()
        await respond.promise
        return route.fulfill({
          status: 500,
          json: { error: "Synthetic save rejection" },
        })
      }
      saved = { ...saved, user: { ...saved.user, ...body } }
    }
    await route.fulfill({ json: saved })
  })
  await page.route("**/api/auth/me", (route) =>
    route.fulfill({ json: { user: saved.user } }),
  )
  const failures: string[] = []
  for (const width of widths) {
    try {
      await page.setViewportSize({ width, height: 900 })
      await page.reload()
      await tab(page, edit(page))
      await page.keyboard.press("Enter")
      const dialog = page.getByRole("dialog", { name: "Edit personal details" })
      await expect(dialog).toBeVisible()
      const field = dialog.getByRole("textbox", { name: "Full name" })
      await tab(page, field)
      await page.keyboard.press("Control+a")
      await page.keyboard.type("Synthetic cancelled")
      await page.keyboard.press("Escape")
      await expect(dialog).toHaveCount(0)
      await expect(edit(page)).toBeFocused({ timeout: 1200 })
      expect(writes).toBe(0)
      console.log("PG046 personal keyboard viewport", width)
    } catch (error) {
      failures.push(String(width) + " " + String(error))
      await page.keyboard.press("Escape")
    }
  }
  await page.reload()
  await tab(page, edit(page))
  await page.keyboard.press("Enter")
  const dialog = page.getByRole("dialog", { name: "Edit personal details" })
  await dialog
    .getByRole("textbox", { name: "Full name" })
    .fill("Synthetic updated")
  await dialog
    .getByRole("textbox", { name: "Contact number" })
    .fill("+09123456789")
  const submit = dialog.getByRole("button", { name: "Save personal details" })
  await tab(page, submit)
  await page.keyboard.press("Enter")
  try {
    await pending.promise
    await expect(dialog.getByRole("button", { name: /saving/i })).toBeDisabled()
    expect(writes).toBe(1)
  } finally {
    respond.release()
  }
  await expect(
    dialog.getByText(
      /Synthetic save rejection|Your changes could not be saved/,
    ),
  ).toBeVisible()
  await expect(dialog.getByRole("textbox", { name: "Full name" })).toHaveValue(
    "Synthetic updated",
  )
  const refreshed = page.waitForResponse(
    (response) => new URL(response.url()).pathname === "/api/auth/me",
  )
  await tab(page, submit)
  await page.keyboard.press("Enter")
  await refreshed
  await expect(dialog).toHaveCount(0)
  await expect(
    page.getByRole("heading", { name: "Synthetic updated" }),
  ).toBeVisible()
  expect(payloads).toEqual([
    { fullName: "Synthetic updated", contactNumber: "+09123456789" },
    { fullName: "Synthetic updated", contactNumber: "+09123456789" },
  ])
  await expect(
    page.getByRole("button", { name: "Account menu" }),
  ).toContainText("Synthetic updated")
  expect(failures).toEqual([])
})

test("PG-046-T022 checks keyboard specialist and image editors across responsive widths", async ({
  page,
}) => {
  test.setTimeout(210000)
  await open(page)
  const failures: string[] = []
  const pending = held()
  const release = held()
  const kinds: string[] = []
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lY4AAAAASUVORK5CYII=",
    "base64",
  )
  const avatar = "https://profile-test.supabase.co/pg046-avatar.webp"
  const banner = "https://profile-test.supabase.co/pg046-banner.png"
  await page.route("https://profile-test.supabase.co/**", (route) =>
    route.fulfill({ contentType: "image/png", body: png }),
  )
  await page.route("**/api/auth/profile/images", async (route) => {
    const { kind } = route.request().postDataJSON() as { kind: string }
    kinds.push(kind)
    if (kinds.length === 1) {
      pending.release()
      await release.promise
    }
    if (kinds.length === 2)
      return route.fulfill({
        status: 503,
        json: { error: "Synthetic banner outage" },
      })
    return route.fulfill({
      status: 201,
      json: {
        url: kind === "avatar" ? avatar : banner,
        profile: {
          ...details,
          imageUrl: avatar,
          bannerUrl: kind === "banner" ? banner : null,
        },
      },
    })
  })
  try {
    await page.setViewportSize({ width: 1440, height: 900 })
    await tab(
      page,
      page.getByRole("button", { name: "Change profile picture", exact: true }),
    )
    await page.keyboard.press("Enter")
    const dialog = page.getByRole("dialog", { name: "Profile photo & banner" })
    for (const label of ["Change profile picture", "Change cover banner"]) {
      await tab(page, dialog.getByRole("button", { name: label, exact: true }))
      const chooser = page.waitForEvent("filechooser", { timeout: 4000 })
      await page.keyboard.press("Enter")
      await (
        await chooser
      ).setFiles({ name: "synthetic.png", mimeType: "image/png", buffer: png })
    }
    const save = dialog.getByRole("button", {
      name: "Save changes",
      exact: true,
    })
    await tab(page, save)
    await page.keyboard.press("Enter")
    await pending.promise
    await page.keyboard.press("Escape")
    await expect(dialog).toBeVisible()
    const box = await dialog.boundingBox()
    expect(box?.x).toBeGreaterThan(5)
    await page.mouse.click(5, 5)
    await expect(dialog).toBeVisible()
    expect(kinds).toEqual(["avatar"])
    release.release()
    await expect(
      dialog.getByText(/Profile picture saved.*Cover banner was not saved/),
    ).toBeVisible()
    await expect(
      dialog.getByRole("img", { name: "Cover banner preview" }),
    ).toBeVisible()
    await tab(page, save)
    await page.keyboard.press("Enter")
    await expect(dialog).toHaveCount(0)
    expect(kinds).toEqual(["avatar", "banner", "banner"])
    await expect(
      page.getByRole("img", { name: /profile photo$/ }),
    ).toHaveAttribute("src", avatar)
    console.log(
      "PG046 held media retained banner draft and retried only banner",
    )
  } catch (error) {
    failures.push("held media: " + String(error))
    await page.keyboard.press("Escape")
  } finally {
    release.release()
  }
  await page.reload()
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 })
    for (const [button, title] of [
      ["Edit specialist profile", "Edit specialist profile"],
      ["Change profile picture", "Profile photo & banner"],
    ] as const) {
      try {
        const opener = page.getByRole("button", { name: button, exact: true })
        await tab(page, opener)
        await page.keyboard.press("Enter")
        const dialog = page.getByRole("dialog", { name: title })
        await expect(dialog).toBeVisible()
        const geometry = await dialog.boundingBox()
        expect(geometry).not.toBeNull()
        expect(geometry!.width).toBeLessThanOrEqual(width - 30)
        expect(await page.evaluate(() => innerWidth)).toBe(width)
        await page.keyboard.press("Tab")
        expect(
          await dialog.evaluate((el) => el.contains(document.activeElement)),
        ).toBe(true)
        if (button === "Edit specialist profile") {
          for (const [add, remove] of [
            ["Add social link", "Remove social link 1"],
            ["Add featured project", "Remove project 1"],
          ] as const) {
            await tab(
              page,
              dialog.getByRole("button", { name: add, exact: true }),
            )
            await page.keyboard.press("Enter")
            const target = dialog.getByRole("button", {
              name: remove,
              exact: true,
            })
            await tab(page, target)
            await page.keyboard.press("Enter")
            await expect(target).toHaveCount(0)
          }
        } else {
          await tab(
            page,
            dialog.getByRole("button", {
              name: "Change profile picture",
              exact: true,
            }),
          )
          const chooser = page.waitForEvent("filechooser", { timeout: 4000 })
          await page.keyboard.press("Enter")
          await (
            await chooser
          ).setFiles({
            name: "synthetic.txt",
            mimeType: "text/plain",
            buffer: Buffer.from("synthetic"),
          })
          await expect(
            dialog.getByText("Choose a JPEG, PNG, or WebP image up to 2 MB."),
          ).toBeVisible()
        }
        await page.keyboard.press("Escape")
        await expect(dialog).toHaveCount(0)
        const active = await page.evaluate(
          () => document.activeElement?.tagName,
        )
        console.log("PG046 editor dismissed", width, button, "focus", active)
        await expect(opener).toBeFocused({ timeout: 1200 })
        console.log("PG046 editor keyboard viewport", width, button)
      } catch (error) {
        failures.push(String(width) + " " + button + " " + String(error))
        console.log(
          "PG046 keyboard failure",
          width,
          button,
          String(error).split("\n")[0],
        )
        await page.keyboard.press("Escape")
      }
    }
  }
  expect(failures).toEqual([])
})

test("PG-046-T023 uses keyboard to reach Settings without profile credential request", async ({
  page,
}) => {
  test.setTimeout(90000)
  let passwordCalls = 0
  const expectedCurrent = "Synthetic-old-046!"
  const expectedNew = "Synthetic-new-046!"
  await open(page)
  await page.route("**/api/auth/change-password", (route) => {
    passwordCalls++
    const payload = route.request().postDataJSON() as Record<string, unknown>
    expect(
      payload.currentPassword === expectedCurrent &&
        payload.newPassword === expectedNew &&
        Object.keys(payload).length === 2,
    ).toBe(true)
    return route.fulfill({ status: 204 })
  })
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto("/profile")
    const security = page.getByRole("button", {
      name: "Change password",
    })
    await tab(page, security)
    await page.keyboard.press("Enter")
    await expect(page).toHaveURL(/\/settings$/, { timeout: 15000 })
    expect(passwordCalls).toBe(width === 390 ? 0 : 1)
    const settingsAction = page.getByRole("button", {
      name: "Change password",
      exact: true,
    })
    await tab(page, settingsAction)
    await page.keyboard.press("Enter")
    const dialog = page.getByRole("dialog", {
      name: "Change password",
      exact: true,
    })
    const current = dialog.getByLabel("Current password", { exact: true })
    const next = dialog.getByLabel("New password", { exact: true })
    const confirm = dialog.getByLabel("Confirm new password", { exact: true })
    for (const field of [current, next, confirm])
      await expect(field).toHaveAttribute("type", "password")
    await current.fill(expectedCurrent)
    await next.fill(expectedNew)
    await confirm.fill("Synthetic-mismatch-046!")
    const update = dialog.getByRole("button", { name: "Update password" })
    await tab(page, update)
    await page.keyboard.press("Enter")
    await expect(
      dialog.getByText("The new passwords do not match."),
    ).toBeVisible()
    expect(passwordCalls).toBe(width === 390 ? 0 : 1)
    await confirm.fill(expectedNew)
    await tab(page, update)
    await page.keyboard.press("Enter")
    await expect(dialog).toHaveCount(0)
    expect(passwordCalls).toBe(width === 390 ? 1 : 2)
  }
})
