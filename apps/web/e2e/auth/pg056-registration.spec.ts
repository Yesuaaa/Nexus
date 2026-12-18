import { expect, test, type Request } from "@playwright/test"
import {
  accountFor,
  configureRegressionTest,
  storedTokens,
} from "../regression-support"

configureRegressionTest()

test("PG-056-T017 registration checks current session and routes by role", async ({
  browser,
  baseURL,
}) => {
  const lanes = [
    ["V065", "USER", "", "/dashboard", 200],
    [
      "V066",
      "USER",
      "?service=qa-service",
      "/services?service=qa-service",
      200,
    ],
    ["V067", "STAFF", "", "/module", 200],
    ["V068", "ADMIN", "", "/module", 200],
    ["V069", "SUPERADMIN", "", "/module", 200],
    ["V070", "USER", "", "/register", 401],
    ["V071-disabled", "USER", "", "/register", 401],
    ["V071-deleted", "USER", "", "/register", 401],
    ["V072", "USER", "", "/dashboard", 503],
  ] as const
  for (const [variant, role, query, destination, firstStatus] of lanes) {
    await test.step(variant, async () => {
      const context = await browser.newContext({ baseURL })
      try {
        await context.addInitScript(() => {
          if (!sessionStorage.getItem("pg056-seeded")) {
            sessionStorage.setItem("pg056-seeded", "yes")
            sessionStorage.setItem("nexus.auth.token", "mock-pg056-access")
          }
        })
        const page = await context.newPage()
        let status: number = firstStatus
        await page.route("**/api/**", (route) => route.fulfill({ json: {} }))
        await page.route("**/api/auth/me", (route) =>
          route.fulfill({
            status,
            json:
              status === 200
                ? { user: accountFor(role) }
                : { error: "Synthetic session result" },
          }),
        )
        const checked = page.waitForResponse(
          (r) => new URL(r.url()).pathname === "/api/auth/me",
        )
        await page.goto(`/register${query}`)
        expect((await checked).status()).toBe(firstStatus)
        if (status === 503) {
          status = 200
          await page.getByRole("button", { name: "Try again" }).click()
        }
        await expect(page).toHaveURL(new URL(destination, baseURL).href)
        if (firstStatus === 401) {
          await expect(
            page.getByRole("heading", { name: "Create Account" }),
          ).toBeVisible()
          expect(await storedTokens(page)).toEqual([null, null])
        }
      } finally {
        await context.close()
      }
    })
  }
})

test("PG-056-T018 responsive and keyboard registration", async ({ page }) => {
  const widths = [
    [73, 390],
    [74, 639],
    [75, 640],
    [76, 767],
    [77, 768],
    [78, 1023],
    [79, 1024],
    [80, 1440],
    [90, 849],
    [91, 850],
    [92, 851],
  ]
  await page.route("**/api/**", (route) => route.fulfill({ json: {} }))
  for (const [id, width] of widths) {
    await test.step(`V${String(id).padStart(3, "0")} ${width}px`, async () => {
      await page.setViewportSize({ width, height: 900 })
      await page.goto("/register")
      const form = page.locator("main form")
      const rect = await form.boundingBox()
      expect(rect).not.toBeNull()
      if (!rect) throw new Error("Registration form bounds unavailable")
      expect(rect.x).toBeGreaterThanOrEqual(0)
      expect(rect.x + rect.width).toBeLessThanOrEqual(width)
      await test.info().attach(`V${id}-geometry`, {
        body: JSON.stringify({ width, rect }),
        contentType: "application/json",
      })
      const name = form.getByLabel("First name", { exact: true })
      const lastName = form.getByLabel("Last name", { exact: true })
      const email = form.getByLabel("Email address", { exact: true })
      const password = form.getByLabel("Password", { exact: true })
      const confirmation = form.getByLabel("Confirm Password", { exact: true })
      const button = form.getByRole("button", {
        name: "Create Account",
        exact: true,
      })
      for (const field of [name, lastName, email, password, confirmation])
        await expect(field).toBeVisible()
      const photo = page.getByRole("complementary", {
        name: "EXP Digital Solutions community",
        includeHidden: true,
      })
      if (width >= 850) await expect(photo).toBeVisible()
      else await expect(photo).toBeHidden()
      if (width === 390) {
        for (const [field, autocomplete] of [
          [name, "given-name"],
          [lastName, "family-name"],
          [email, "email"],
          [password, "new-password"],
          [confirmation, "new-password"],
        ] as const) {
          await expect(field).toHaveJSProperty("required", true)
          await expect(field).toHaveAttribute("autocomplete", autocomplete)
        }
      }
      await name.focus()
      await page.keyboard.press("Tab")
      await expect(lastName).toBeFocused()
      await page.keyboard.press("Tab")
      await expect(email).toBeFocused()
      await page.keyboard.press("Tab")
      await expect(password).toBeFocused()
      await page.keyboard.press("Tab")
      const toggle = form
        .getByRole("button", { name: "Show password", exact: true })
        .first()
      await expect(toggle).toBeFocused()
      await page.keyboard.press("Space")
      await expect(password).toHaveAttribute("type", "text")
      await expect(
        form.getByRole("button", { name: "Hide password", exact: true }),
      ).toBeFocused()
      await page.keyboard.press("Tab")
      await expect(confirmation).toBeFocused()
      await page.keyboard.press("Tab")
      if (width === 390) {
        const confirmationToggle = form.getByRole("button", {
          name: "Show confirm password",
          exact: true,
        })
        await expect(confirmationToggle).toBeFocused()
        await page.keyboard.press("Space")
        await expect(confirmation).toHaveAttribute("type", "text")
        await expect(
          form.getByRole("button", {
            name: "Hide confirm password",
            exact: true,
          }),
        ).toBeFocused()
        await page.keyboard.press("Space")
        await expect(confirmation).toHaveAttribute("type", "password")
      }
      await page.keyboard.press("Tab")
      await expect(form.getByRole("checkbox")).toBeFocused()
      await page.keyboard.press("Tab")
      await expect(
        form.getByRole("link", { name: "Terms of Use" }),
      ).toBeFocused()
      await page.keyboard.press("Tab")
      await expect(
        form.getByRole("link", { name: "Privacy Policy" }),
      ).toBeFocused()
      await page.keyboard.press("Tab")
      await expect(button).toBeFocused()
      await page.keyboard.press("Enter")
      await expect(name).toBeFocused()
      const describedBy = await name.getAttribute("aria-describedby")
      expect(describedBy).toBeTruthy()
      await expect(form.locator(`[id="${describedBy}"]`)).toBeVisible()
      const language = page.getByRole("button", { name: "Language: English" })
      await language.focus()
      await page.keyboard.press("Enter")
      await expect(
        page.getByRole("menuitemradio", { name: "English" }),
      ).toBeFocused()
      await page.keyboard.press("ArrowDown")
      await page.keyboard.press("Enter")
      await expect(
        page.getByRole("heading", { name: "Gumawa ng Account" }),
      ).toBeVisible()
      await page.getByRole("button", { name: "Wika: Filipino" }).click()
      await page.getByRole("menuitemradio", { name: "English" }).click()
      if (width === 390) {
        await page.getByRole("link", { name: "Sign in", exact: true }).click()
        await expect(page).toHaveURL(/\/login$/)
        await test.info().attach("V052-geometry", {
          body: JSON.stringify({
            visibleFields: 6,
            requiredFields: 6,
            passwordTypeToggle: true,
            loginHandoff: true,
          }),
          contentType: "application/json",
        })
      }
    })
  }
})

test("PG-056-T019 obsolete session and registration responses", async ({
  page,
}) => {
  await test.step("V081 obsolete session check", async () => {
    const target = "**/api/auth/me"
    let release!: () => void
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    let departed = false
    let held!: (request: Request) => void
    const heldRequest = new Promise<Request>((resolve) => {
      held = resolve
    })
    await page.route(target, async (route) => {
      if (departed) {
        await route.fulfill({
          status: 401,
          json: { error: "Synthetic cleared session" },
        })
        return
      }
      held(route.request())
      await gate
      await route.fulfill({ json: { user: accountFor("USER") } })
    })
    await page.goto("/login")
    const registrationLink = page.getByRole("link", {
      name: "Create an account",
      exact: true,
    })
    try {
      await registrationLink.evaluate(
        (link) => {
          link.addEventListener(
            "click",
            () =>
              sessionStorage.setItem("nexus.auth.token", "mock-pg056-obsolete"),
            { capture: true, once: true },
          )
        },
        undefined,
        { timeout: 5000 },
      )
    } catch {
      expect
        .soft(false, "V081 registration link unavailable from guest login")
        .toBe(true)
      await page.unroute(target)
      return
    }
    await registrationLink.click()
    const request = await Promise.race([
      heldRequest,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 5000)),
    ])
    expect
      .soft(request, "V081 registration generated an account check")
      .not.toBeNull()
    if (!request) {
      release()
      await page.unroute(target)
      return
    }
    const result = request.response()
    // Record original request outcome separately from the destination check.
    departed = true
    await page.goBack()
    await expect(page).toHaveURL(/\/login$/)
    release()
    const response = await result
    await test.info().attach("V081-transport", {
      body: JSON.stringify({
        responseStatus: response?.status() ?? null,
        failed: !!request.failure(),
      }),
      contentType: "application/json",
    })
    expect
      .soft(
        response?.status(),
        "A073 obsolete success response must be delivered",
      )
      .toBe(200)
    if (response) await response.finished()
    await expect.soft(page).toHaveURL(/\/login$/)
    await page.unroute(target)
  })
  await test.step("V082 obsolete registration POST", async () => {
    await page.evaluate(() => sessionStorage.clear())
    await page.goto("/register")
    const result = (name: string) => ({
      user: accountFor("USER"),
      token: name + "-access",
      refreshToken: name + "-refresh",
      expiresIn: 300,
    })
    let release!: () => void
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    await page.route("**/api/**", (route) => route.fulfill({ json: {} }))
    await page.route("**/api/auth/me", (route) =>
      route.fulfill({ json: { user: accountFor("USER") } }),
    )
    await page.route("**/api/auth/register", async (route) => {
      const { email } = route.request().postDataJSON() as { email: string }
      if (email === "obsolete@example.com") {
        await gate
        await route.fulfill({ status: 201, json: result("obsolete") })
      } else {
        await route.fulfill({ status: 201, json: result("current") })
      }
    })
    const form = page.locator("main form")
    const password = "Synthetic1!" + crypto.randomUUID()
    async function fill(address: string) {
      await form.getByLabel("First name", { exact: true }).fill("QA")
      await form.getByLabel("Last name", { exact: true }).fill("Session")
      await form.getByLabel("Email address", { exact: true }).fill(address)
      await form.getByLabel("Password", { exact: true }).fill(password)
      await form.getByLabel("Confirm Password", { exact: true }).fill(password)
      await form.getByRole("checkbox").check()
    }
    await fill("obsolete@example.com")
    const requested = page.waitForRequest(
      (request) => new URL(request.url()).pathname === "/api/auth/register",
    )
    await form
      .getByRole("button", { name: "Create Account", exact: true })
      .click()
    const stale = await requested
    try {
      await page.locator('a[href="/login"]').click()
      await expect(page).toHaveURL(/\/login$/)
      await page
        .getByRole("link", { name: "Create an account", exact: true })
        .click()
      await expect(page).toHaveURL(/\/register$/)
      await fill("current@example.com")
      const newerResponse = page
        .waitForResponse(
          (response) =>
            new URL(response.url()).pathname === "/api/auth/register" &&
            (response.request().postDataJSON() as { email?: string })?.email ===
              "current@example.com",
          { timeout: 5000 },
        )
        .catch(() => null)
      await form
        .getByRole("button", { name: "Create Account", exact: true })
        .click()
      expect(
        (await newerResponse)?.status(),
        "newer registration response",
      ).toBe(201)
      await expect
        .poll(
          async () =>
            (await storedTokens(page)).every((token) =>
              token?.startsWith("current-"),
            ),
          { message: "newer session stored before releasing registration" },
        )
        .toBe(true)
    } finally {
      release()
    }
    const reply = await stale.response()
    expect(reply?.status(), "A075 original POST delivered").toBe(201)
    await reply?.finished()
    expect(
      (await storedTokens(page)).every((token) =>
        token?.startsWith("current-"),
      ),
      "A076 original POST cannot overwrite newer session",
    ).toBe(true)
    await test.info().attach("V082-transport", {
      body: JSON.stringify({
        obsoleteStatus: reply?.status(),
        currentStoredBeforeRelease: true,
        currentPersistedAfterDelivery: true,
      }),
      contentType: "application/json",
    })
  })
})
