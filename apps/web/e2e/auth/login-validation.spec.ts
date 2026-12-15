import { expect, test } from "@playwright/test"
import { getAuthCopy } from "../../src/features/auth/content/auth-copy"
import { mockApi, storedTokens } from "../regression-support"

test("invalid submissions shake the field again and respect reduced motion", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.goto("/login")
  const email = page.getByLabel("Email address", { exact: true })
  const field = email.locator("xpath=ancestor::*[@data-shake-target]")
  const submit = page.getByRole("button", { name: "Sign In", exact: true })
  const animationCount = () =>
    field.evaluate((element) => element.getAnimations().length)
  await submit.click()
  await expect(email).toBeFocused()
  await expect.poll(animationCount).toBeGreaterThan(0)
  await field.evaluate((element) =>
    element.getAnimations().forEach((animation) => animation.finish()),
  )
  await submit.click()
  await expect.poll(animationCount).toBeGreaterThan(0)
  await page.emulateMedia({ reducedMotion: "reduce" })
  await field.evaluate((element) =>
    element.getAnimations().forEach((animation) => animation.cancel()),
  )
  await submit.click()
  await expect(email).toBeFocused()
  expect(await animationCount()).toBe(0)
})

for (const [path, language, help] of [
  ["/login", "en", "clientReactivationHelp"],
  ["/internal/login", "fil", "workforceReactivationHelp"],
] as const) {
  test(`deactivated sign-in shows a localized toast on ${path}`, async ({
    page,
  }) => {
    await page.addInitScript((language) => {
      localStorage.setItem("exp-auth-language", language)
    }, language)
    await page.route("**/api/auth/login", (route) =>
      route.fulfill({
        status: 403,
        json: {
          error: "This account has been deactivated",
          code: "ACCOUNT_DEACTIVATED",
        },
      }),
    )
    await page.goto(path)
    await page.locator("#email").fill("deactivated@example.org")
    await page.locator("#password").fill("SyntheticPassword123!")
    const submit = page.locator('button[type="submit"]')
    await submit.click()
    const copy = getAuthCopy(language)
    const toast = page.locator('[data-toast="error"]')
    const description = toast.getByText(copy[help], { exact: true })
    const ring = toast.locator(".toast-countdown")
    await expect(toast.getByText(copy.accountDeactivated)).toBeVisible()
    await expect(toast.locator(".toast-title")).toHaveText(
      copy.accountDeactivated,
    )
    await expect(toast).toHaveAccessibleDescription(copy[help])
    await expect(description).toBeHidden()
    await expect(ring).toHaveCSS("animation-play-state", "running")
    await expect(ring).toHaveCSS("animation-duration", "12s")
    for (const width of [390, 850, 1099, 1912]) {
      await page.setViewportSize({ width, height: 940 })
      const card = await toast.boundingBox()
      const field = await page.locator("#email").boundingBox()
      const header = await page.locator("main header").boundingBox()
      if (!card || !field || !header)
        throw new Error("Missing toast, email field, or sign-in header")
      expect(
        Math.abs(card.x + card.width / 2 - field.x - field.width / 2),
      ).toBeLessThan(2)
      expect(card.x).toBeGreaterThanOrEqual(16)
      expect(card.x + card.width).toBeLessThanOrEqual(width - 16)
      expect(card.y).toBeGreaterThanOrEqual(header.y + header.height)
    }
    const measureHeader = () =>
      toast.evaluate((card) => {
        const icon = card.querySelector(".toast-icon")?.getBoundingClientRect()
        const title = card
          .querySelector(".toast-title")
          ?.getBoundingClientRect()
        const dismissIcon = card
          .querySelector(".toast-dismiss > svg")
          ?.getBoundingClientRect()
        if (!icon || !title || !dismissIcon)
          throw new Error("Missing toast content")
        return {
          iconWidth: icon.width,
          titleWidth: title.width,
          dismissIconWidth: dismissIcon.width,
          leadingGap: title.left - icon.right,
          trailingGap: dismissIcon.left - title.right,
        }
      })
    const dismissGlyph = toast.locator(".toast-dismiss > svg")
    const restingHeader = await measureHeader()
    await toast.hover()
    await expect(description).toBeVisible()
    await expect(ring).toHaveCSS("animation-play-state", "paused")
    await expect(dismissGlyph).toHaveCSS("scale", "0.92")
    const hoveredHeader = await measureHeader()
    expect(hoveredHeader.iconWidth).toBeLessThan(restingHeader.iconWidth)
    expect(hoveredHeader.titleWidth).toBeLessThan(restingHeader.titleWidth)
    expect(hoveredHeader.dismissIconWidth).toBeLessThan(
      restingHeader.dismissIconWidth,
    )
    expect(hoveredHeader.leadingGap).toBeCloseTo(restingHeader.leadingGap)
    expect(hoveredHeader.trailingGap).toBeCloseTo(restingHeader.trailingGap)
    await page.mouse.move(0, 0)
    await expect(description).toBeHidden()
    await expect(dismissGlyph).toHaveCSS("scale", "1")
    await expect(ring).toHaveCSS("animation-play-state", "running")
    const reveal = toast.locator(".toast-description-reveal")
    await toast.focus()
    await expect(description).toBeVisible()
    await expect(ring).toHaveCSS("animation-play-state", "paused")
    const cap = await toast.locator(".toast-header").boundingBox()
    const body = await reveal.boundingBox()
    if (!cap || !body) throw new Error("Missing expanded toast shape")
    expect(cap.width).toBeLessThan(body.width)
    expect(
      Math.abs(cap.x + cap.width / 2 - body.x - body.width / 2),
    ).toBeLessThan(1)
    expect(Math.abs(cap.y + cap.height - body.y)).toBeLessThan(1)
    await toast.getByRole("button", { name: copy.dismissToast }).press("Enter")
    await expect(toast).toHaveCount(0)
    await expect(submit).toBeEnabled()
    await expect(page).toHaveURL(new RegExp(`${path}$`))
    expect(await storedTokens(page)).toEqual([null, null])
  })
}

test.describe("toast on touch screens", () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  })

  test("tapping the toast reveals details", async ({ page }) => {
    await page.route("**/api/auth/login", (route) =>
      route.fulfill({
        status: 401,
        json: { error: "Invalid email or password" },
      }),
    )
    await page.goto("/login")
    await page.locator("#email").fill("user@example.org")
    await page.locator("#password").fill("SyntheticPassword123!")
    await page.locator('button[type="submit"]').tap()

    const toast = page.locator('[data-toast="error"]')
    const description = toast.locator(".toast-description")
    await expect(toast).toBeVisible()
    await expect(description).toBeHidden()
    await toast.locator(".toast-title").tap()
    await expect(description).toBeVisible()
  })
})

test("login validates both fields, preserves credentials, and prevents duplicate requests", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  let requests = 0
  let release: () => void = () => {}
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route("**/api/auth/login", async (route) => {
    requests += 1
    expect(route.request().postDataJSON()).toEqual({
      email: "User+tag@example.org",
      password: "  密碼🔒'<>  ",
    })
    await held
    await route.fulfill({
      status: 401,
      json: { error: "Invalid email or password" },
    })
  })
  await page.goto(
    "/login?next=https://example.org&email=attacker@example.com&role=SUPERADMIN",
  )
  const email = page.locator("#email")
  const password = page.locator("#password")
  const submit = page.locator('button[type="submit"]')
  await expect(page.locator("input")).toHaveCount(2)
  await expect(email).toHaveValue("")
  await expect(password).toHaveAttribute("type", "password")
  await submit.click()
  await expect(email).toBeFocused()
  await expect(email).toHaveAttribute("aria-invalid", "true")
  for (const value of ["   ", "invalid", "a@@b.com", "a b@example.com"]) {
    await email.fill(value)
    await submit.click()
    await expect(email).toHaveAttribute("aria-invalid", "true")
  }
  await email.fill("a".repeat(300))
  await expect(email).toHaveValue("a".repeat(254))
  await email.fill("User+tag@example.org")
  await submit.click()
  await expect(password).toBeFocused()
  await expect(password).toHaveAttribute("aria-invalid", "true")
  await password.fill("🔒".repeat(257))
  await submit.click()
  await expect(password).toHaveAttribute("aria-invalid", "true")
  expect(requests).toBe(0)
  await password.fill("  密碼🔒'<>  ")
  const passwordBeforeVisibilityChange = await password.inputValue()
  await page.getByRole("button", { name: "Show password", exact: true }).click()
  await expect(password).toHaveAttribute("type", "text")
  await expect(password).toHaveValue(passwordBeforeVisibilityChange)
  await page.getByRole("button", { name: "Hide password", exact: true }).click()
  await expect(password).toHaveAttribute("type", "password")
  await expect(password).toHaveValue(passwordBeforeVisibilityChange)
  await page.locator("form").evaluate((form) => {
    for (let index = 0; index < 10; index += 1)
      form.dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true }),
      )
  })
  try {
    await expect(submit).toBeDisabled()
    await expect.poll(() => requests).toBe(1)
    await expect(page.locator('[data-toast="loading"]')).toContainText(
      getAuthCopy("en").signingIn,
    )
  } finally {
    release()
  }
  await expect(submit).toBeEnabled()
  await page.locator('[data-toast="error"]').hover()
  await expect(
    page.getByText("Email or password is incorrect. Please try again.", {
      exact: true,
    }),
  ).toBeVisible()
  expect(new URL(page.url()).pathname).toBe("/login")
})

test("language selection is bounded, keyboard accessible, and localizes validation", async ({
  page,
}) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem("exp-auth-language"))
      localStorage.setItem("exp-auth-language", "invalid")
  })
  await page.goto("/login")
  const trigger = page.getByRole("button", { name: "Language: English" })
  await trigger.focus()
  await trigger.press("ArrowDown")
  await expect(page.getByRole("menuitemradio")).toHaveCount(2)
  await page.getByRole("menuitemradio", { name: "English" }).press("End")
  await page.getByRole("menuitemradio", { name: "Filipino" }).press("Enter")
  await page.locator('button[type="submit"]').click()
  await expect(page.locator("#email-error")).toHaveText(
    getAuthCopy("fil").emailRequired,
  )
  await expect(page.locator("#email")).toHaveAttribute("aria-invalid", "true")
  await page.reload()
  await expect(page.getByRole("button", { name: /Filipino/ })).toBeVisible()
})

test("login Enter submission preserves the password and ignores unsafe redirects", async ({
  page,
}) => {
  await mockApi(page, "USER")
  let release = () => {}
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  let loginRequests = 0
  let requestMatches = false
  await page.route("**/api/auth/login", async (route) => {
    loginRequests += 1
    const body = route.request().postDataJSON() as {
      email?: string
      password?: string
    }
    requestMatches =
      body.email === "keyboard-login@example.org" &&
      body.password === "  SyntheticPassword123!  "
    await held
    await route.fallback()
  })

  await page.goto("/login?next=https://example.org&role=SUPERADMIN")
  await page
    .getByLabel("Email address", { exact: true })
    .fill("keyboard-login@example.org")
  const password = page.getByLabel("Password", { exact: true })
  await password.fill("  SyntheticPassword123!  ")
  await password.press("Enter")

  const toast = page.locator("[data-toast]")
  let loadingTitleId: string | null
  try {
    await expect(toast).toHaveAttribute("data-toast", "loading")
    await expect(toast.locator(".toast-countdown")).toHaveCount(0)
    loadingTitleId = await toast.getAttribute("aria-labelledby")
  } finally {
    release()
  }
  await expect(page).toHaveURL(/\/dashboard$/)
  await expect(toast).toHaveAttribute("data-toast", "success")
  expect(await toast.getAttribute("aria-labelledby")).toBe(loadingTitleId)
  await expect(toast).toContainText(getAuthCopy("en").welcomeBackToast)
  const ring = toast.locator(".toast-countdown")
  await expect(ring).toHaveCSS("animation-play-state", "running")
  await expect(ring).toHaveCSS("animation-duration", "3s")
  await ring.evaluate((element) => {
    const [animation] = element.getAnimations()
    animation.currentTime = 2900
  })
  await expect(toast).toHaveCount(0)
  expect(loginRequests).toBe(1)
  expect(requestMatches).toBe(true)
  expect(await storedTokens(page)).toEqual(["test-session", "test-refresh"])
})

test("a network failure retains credentials and permits a successful retry", async ({
  page,
}) => {
  await mockApi(page, "USER")
  let attempts = 0
  await page.route("**/api/auth/login", async (route) => {
    attempts += 1
    if (attempts === 1) {
      await route.abort("failed")
      return
    }
    await route.fallback()
  })

  await page.goto("/login")
  const email = page.getByLabel("Email address", { exact: true })
  const password = page.getByLabel("Password", { exact: true })
  const submit = page.getByRole("button", { name: "Sign In", exact: true })
  await email.fill("network-retry@example.org")
  await password.fill("SyntheticPassword123!")
  await submit.click()

  await page.locator('[data-toast="error"]').hover()
  await expect(page.getByText(getAuthCopy("en").networkError)).toBeVisible()
  await expect(email).toHaveValue("network-retry@example.org")
  await expect(password).toHaveValue("SyntheticPassword123!")
  await expect(submit).toBeEnabled()
  expect(await storedTokens(page)).toEqual([null, null])
  await expect(page).toHaveURL(/\/login$/)

  await submit.click()
  await expect(page).toHaveURL(/\/dashboard$/)
  expect(attempts).toBe(2)
  expect(await storedTokens(page)).toEqual(["test-session", "test-refresh"])
})

test("a malformed successful login response cannot establish a session", async ({
  page,
}) => {
  await page.route("**/api/**", (route) => route.fulfill({ json: {} }))
  await page.route("**/api/auth/login", (route) =>
    route.fulfill({
      status: 200,
      json: { token: null, refreshToken: null, expiresIn: 900, user: null },
    }),
  )
  await page.route("**/api/auth/me", (route) =>
    route.fulfill({ status: 503, json: { error: "Unavailable" } }),
  )

  await page.goto("/login")
  await page
    .getByLabel("Email address", { exact: true })
    .fill("malformed-response@example.org")
  await page
    .getByLabel("Password", { exact: true })
    .fill("SyntheticPassword123!")
  await page.getByRole("button", { name: "Sign In", exact: true }).click()

  await expect(page).toHaveURL(/\/login$/)
  expect(await storedTokens(page)).toEqual([null, null])
  await page.locator('[data-toast="error"]').hover()
  await expect(
    page.getByText(getAuthCopy("en").serverError, { exact: true }),
  ).toBeVisible()
  await expect(
    page.getByRole("button", { name: "Sign In", exact: true }),
  ).toBeEnabled()
  await expect(page).toHaveURL(/\/login$/)
  expect(await storedTokens(page)).toEqual([null, null])
})
