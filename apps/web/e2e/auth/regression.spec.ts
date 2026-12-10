import { expect, test } from "@playwright/test"
import type { ServiceInput } from "../../src/features/services/api/services-api"
import {
  configureRegressionTest,
  expiredAccess,
  live,
  mockApi,
  renewedTokens,
  restoreSession,
  storedTokens,
  testAccounts,
} from "../regression-support"

configureRegressionTest()

test.describe("Authentication and session regression", () => {
  test.skip(live, "Live mode uses the supplied accounts against the real API")

  test("temporary login failure shows a helpful explanation and permits a successful retry", async ({
    page,
  }) => {
    await mockApi(page, "USER")
    let attempts = 0
    await page.route("**/api/auth/login", async (route) => {
      attempts++
      if (attempts === 1) {
        await route.fulfill({
          status: 503,
          json: {
            error:
              "The database is temporarily busy or unavailable. Please try again.",
          },
        })
      } else await route.fallback()
    })
    await page.goto("/login")
    await page
      .getByLabel("Email address", { exact: true })
      .fill("retry@example.com")
    await page
      .getByLabel("Password", { exact: true })
      .fill("RegressionPassword123!")
    await page.getByRole("button", { name: "Sign In", exact: true }).click()
    await page.locator('[data-toast="error"]').hover()
    await expect(
      page.getByText("The server is having trouble. Please try again shortly."),
    ).toBeVisible()
    expect(await storedTokens(page)).toEqual([null, null])
    await expect(page.getByLabel("Email address", { exact: true })).toHaveValue(
      "retry@example.com",
    )
    await page.getByRole("button", { name: "Sign In", exact: true }).click()
    await expect(page).toHaveURL(/\/dashboard$/)
    expect(attempts).toBe(2)
    expect(await storedTokens(page)).toEqual(["test-session", "test-refresh"])
  })

  for (const role of ["SUPERADMIN", "ADMIN", "STAFF", "USER"] as const) {
    test(`${role} renews an expired access token and signs out both tokens`, async ({
      page,
    }) => {
      let token = "test-session"
      let refreshes = 0
      await restoreSession(page, role, { accessToken: () => token })
      await page.route("**/api/auth/me", async (route) => {
        if (route.request().headers().authorization === "Bearer test-session") {
          await route.fulfill({ status: 401, json: expiredAccess })
        } else {
          await route.fallback()
        }
      })
      await page.route("**/api/auth/refresh", async (route) => {
        refreshes++
        expect(route.request().method()).toBe("POST")
        expect(route.request().headers().authorization).toBeUndefined()
        expect(route.request().postDataJSON()).toEqual({
          refreshToken: "test-refresh",
        })
        token = renewedTokens.token
        await route.fulfill({ json: renewedTokens })
      })
      await page.goto("/dashboard")
      await page.getByRole("button", { name: "Open account menu" }).click()
      await expect(
        page.getByRole("menuitem", { name: "Log out", exact: true }),
      ).toBeVisible()
      expect(refreshes).toBe(1)
      expect(await storedTokens(page)).toEqual([
        renewedTokens.token,
        renewedTokens.refreshToken,
      ])
      await page.reload()
      await page.getByRole("button", { name: "Open account menu" }).click()
      await expect(
        page.getByRole("menuitem", { name: "Log out", exact: true }),
      ).toBeVisible()
      expect(refreshes).toBe(1)
      expect(
        await page.evaluate(() => [
          localStorage.getItem("nexus.auth.token"),
          localStorage.getItem("nexus.auth.refreshToken"),
        ]),
      ).toEqual([null, null])
      expect(
        (await page.context().cookies()).some((cookie) =>
          [renewedTokens.token, renewedTokens.refreshToken].includes(
            cookie.value,
          ),
        ),
      ).toBe(false)
      const logout = page.waitForRequest(
        (request) => new URL(request.url()).pathname === "/api/auth/logout",
      )
      await page.getByRole("menuitem", { name: "Log out", exact: true }).click()
      expect((await logout).headers().authorization).toBe(
        `Bearer ${renewedTokens.token}`,
      )
      await expect(page).toHaveURL(
        role === "USER" ? /\/login$/ : /\/internal\/login$/,
      )
      expect(await storedTokens(page)).toEqual([null, null])
      await page.goto("/dashboard")
      await expect(page).toHaveURL(/\/login$/)
    })
  }

  test("parallel service reads share one refresh and retry with the new bearer token", async ({
    page,
  }) => {
    let token = "test-session"
    let refreshes = 0
    const expiredPaths: string[] = []
    const retriedPaths: string[] = []
    const paths = [
      "/api/services",
      "/api/departments",
      "/api/services/pricing-templates",
    ]
    let releaseRefresh!: () => void
    const allExpired = new Promise<void>((resolve) => {
      releaseRefresh = resolve
    })
    await restoreSession(page, "ADMIN", { accessToken: () => token })
    for (const path of paths) {
      await page.route(`**${path}`, async (route) => {
        const authorization = route.request().headers().authorization
        if (authorization === "Bearer test-session") {
          expiredPaths.push(path)
          if (expiredPaths.length === paths.length) releaseRefresh()
          await route.fulfill({ status: 401, json: expiredAccess })
        } else {
          expect(authorization).toBe(`Bearer ${renewedTokens.token}`)
          retriedPaths.push(path)
          await route.fallback()
        }
      })
    }
    await page.route("**/api/auth/refresh", async (route) => {
      refreshes++
      expect(route.request().postDataJSON()).toEqual({
        refreshToken: "test-refresh",
      })
      await allExpired
      token = renewedTokens.token
      await route.fulfill({ json: renewedTokens })
    })
    await page.goto("/services")
    await expect(
      page.getByRole("rowheader", { name: "Test Service", exact: true }),
    ).toBeVisible()
    expect(refreshes).toBe(1)
    expect(expiredPaths.sort()).toEqual([...paths].sort())
    expect(retriedPaths.sort()).toEqual([...paths].sort())
    expect(await storedTokens(page)).toEqual([
      renewedTokens.token,
      renewedTokens.refreshToken,
    ])
  })

  for (const status of [401, 429, 503]) {
    test(`refresh HTTP ${status} ${status === 401 ? "clears both tokens" : "preserves the session for retry"}`, async ({
      page,
    }) => {
      let token = "test-session"
      let refreshes = 0
      await restoreSession(page, "USER", { accessToken: () => token })
      await page.route("**/api/auth/me", async (route) => {
        if (route.request().headers().authorization === "Bearer test-session")
          await route.fulfill({ status: 401, json: expiredAccess })
        else await route.fallback()
      })
      await page.route("**/api/auth/refresh", async (route) => {
        refreshes++
        expect(route.request().postDataJSON()).toEqual({
          refreshToken: "test-refresh",
        })
        if (refreshes === 1)
          await route.fulfill({
            status,
            json: { error: "Unable to refresh session" },
          })
        else {
          token = renewedTokens.token
          await route.fulfill({ json: renewedTokens })
        }
      })
      await page.goto("/login")
      if (status === 401) {
        await expect(
          page.getByRole("button", { name: "Sign In", exact: true }),
        ).toBeVisible()
        // The public form is now server-rendered, before the session check ends.
        await expect.poll(() => storedTokens(page)).toEqual([null, null])
        expect(refreshes).toBe(1)
      } else {
        await expect(page.getByRole("main").getByRole("alert")).toContainText(
          "couldn't check your session",
        )
        expect(await storedTokens(page)).toEqual([
          "test-session",
          "test-refresh",
        ])
        await page
          .getByRole("button", { name: "Try again", exact: true })
          .click()
        await expect(page).toHaveURL(/\/dashboard$/)
        expect(refreshes).toBe(2)
        expect(await storedTokens(page)).toEqual([
          renewedTokens.token,
          renewedTokens.refreshToken,
        ])
      }
    })
  }

  test("invalid access tokens clear the session without attempting refresh", async ({
    page,
  }) => {
    await restoreSession(page, "USER")
    const refreshes: string[] = []
    page.on("request", (request) => {
      if (new URL(request.url()).pathname === "/api/auth/refresh")
        refreshes.push(request.url())
    })
    await page.route("**/api/auth/me", (route) =>
      route.fulfill({
        status: 401,
        json: { error: "Invalid access token", code: "INVALID_ACCESS_TOKEN" },
      }),
    )
    await page.goto("/dashboard")
    await expect(page).toHaveURL(/\/login$/)
    await expect(
      page.getByRole("button", { name: "Sign In", exact: true }),
    ).toBeVisible()
    expect(await storedTokens(page)).toEqual([null, null])
    expect(refreshes).toEqual([])
  })

  test("a rejected renewed access token stops after one refresh", async ({
    page,
  }) => {
    await restoreSession(page, "USER")
    let refreshes = 0
    let lookups = 0
    await page.route("**/api/auth/me", async (route) => {
      lookups++
      await route.fulfill({ status: 401, json: expiredAccess })
    })
    await page.route("**/api/auth/refresh", async (route) => {
      refreshes++
      await route.fulfill({ json: renewedTokens })
    })
    await page.goto("/dashboard")
    await expect(page).toHaveURL(/\/login$/)
    await expect(
      page.getByRole("button", { name: "Sign In", exact: true }),
    ).toBeVisible()
    expect(refreshes).toBe(1)
    expect(lookups).toBe(2)
    expect(await storedTokens(page)).toEqual([null, null])
  })

  test("an expired service update retries the same payload once after refresh", async ({
    page,
  }) => {
    let token = "test-session"
    let refreshes = 0
    const updates: ServiceInput[] = []
    await restoreSession(page, "ADMIN", { accessToken: () => token })
    await page.route("**/api/services/service-1", async (route) => {
      expect(route.request().method()).toBe("PUT")
      updates.push(route.request().postDataJSON() as ServiceInput)
      if (updates.length === 1)
        await route.fulfill({ status: 401, json: expiredAccess })
      else {
        expect(route.request().headers().authorization).toBe(
          `Bearer ${renewedTokens.token}`,
        )
        await route.fallback()
      }
    })
    await page.route("**/api/auth/refresh", async (route) => {
      refreshes++
      token = renewedTokens.token
      await route.fulfill({ json: renewedTokens })
    })
    await page.goto("/services")
    await page
      .getByRole("button", {
        name: "More actions for Test Service",
        exact: true,
      })
      .click()
    await page.getByRole("menuitem", { name: "Edit", exact: true }).click()
    await page
      .getByRole("dialog")
      .getByLabel("Service Name")
      .fill("Renewed Service")
    await page
      .getByRole("dialog")
      .getByRole("navigation", { name: "Service form progress" })
      .getByRole("button", { name: "Packages" })
      .click()
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Save Changes", exact: true })
      .click()
    await expect(page.getByRole("dialog")).toHaveCount(0)
    await expect(
      page.getByRole("rowheader", { name: "Renewed Service", exact: true }),
    ).toBeVisible()
    expect(refreshes).toBe(1)
    expect(updates).toHaveLength(2)
    expect(updates[1]).toEqual(updates[0])
    expect(updates[1].name).toBe("Renewed Service")
  })

  test("persistent storage cannot restore an authenticated session", async ({
    page,
  }) => {
    const requests: string[] = []
    page.on("request", (request) => {
      if (new URL(request.url()).pathname.startsWith("/api/"))
        requests.push(request.url())
    })
    await page.addInitScript(() => {
      localStorage.setItem("nexus.auth.token", "test-session")
      localStorage.setItem("nexus.auth.refreshToken", "test-refresh")
    })
    await page.goto("/accounts")
    await expect(page).toHaveURL(/\/login$/)
    expect(requests).toEqual([])
  })

  for (const path of ["/login", "/register", "/internal/login"]) {
    test(`${path} offers email authentication without removed social providers`, async ({
      page,
    }) => {
      await mockApi(page, "USER")
      await page.goto(path)
      await expect(
        page.getByLabel(
          path === "/internal/login" ? "Email" : "Email address",
          {
            exact: true,
          },
        ),
      ).toBeVisible()
      await expect(
        page.getByRole("button", { name: /google|facebook|apple/i }),
      ).toHaveCount(0)
      await expect(
        page.getByRole("link", { name: /google|facebook|apple/i }),
      ).toHaveCount(0)
    })
  }

  test("auth pages render server HTML", async ({ request }) => {
    for (const [path, title] of [
      ["/login", "Welcome Back"],
      ["/register", "Create Account"],
      ["/internal/login", "Team Portal"],
    ]) {
      const response = await request.get(path)
      expect(response.status()).toBe(200)
      expect(await response.text()).toContain(title)
    }
  })

  test("unknown routes return 404 with animated digits", async ({ page }) => {
    await page.emulateMedia({
      colorScheme: "dark",
      reducedMotion: "no-preference",
    })
    const missing = await page.goto("/missing-page")
    expect(missing?.status()).toBe(404)
    await expect(
      page.getByRole("heading", { name: "Page not found" }),
    ).toBeVisible()
    const main = page.getByRole("main")
    await expect(main).toHaveCSS("background-color", "rgb(16, 21, 33)")
    await expect(page.getByRole("link", { name: "Go home" })).toHaveCSS(
      "background-color",
      "rgb(49, 89, 216)",
    )
    const digits = main.locator('[aria-hidden="true"] > span')
    await expect(digits).toHaveText(["4", "0", "4"])
    await expect(digits.first()).toHaveCSS(
      "animation-name",
      "error-code-bounce",
    )
    await expect(digits.nth(1)).toHaveCSS("animation-delay", "0.12s")
    await expect(digits.last()).toHaveCSS("animation-delay", "0.24s")
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" })
    await expect(digits.first()).toHaveCSS("animation-name", "none")
    await expect(main).toHaveCSS("background-color", "rgb(235, 240, 246)")
    await page.getByRole("link", { name: "Go home" }).click()
    await expect(page).toHaveURL(/\/$/)
  })

  for (const [role, path, name] of [
    ["USER", "/dashboard", "Client dashboard"],
    ["STAFF", "/module", "Workspace selector"],
  ] as const) {
    test(`404 Go home opens the ${name} for ${role}`, async ({ page }) => {
      await restoreSession(page, role)
      await page.goto("/missing-page")
      await page.getByRole("link", { name: "Go home" }).click()

      await expect(page).toHaveURL(new RegExp(`${path}$`))
      await expect(page.getByRole("main", { name, exact: true })).toBeVisible()
    })
  }

  test("404 Go home opens the public homepage after a rejected session", async ({
    page,
  }) => {
    await restoreSession(page, "USER")
    await page.route("**/api/auth/me", (route) =>
      route.fulfill({ status: 401, json: { error: "Unauthorized" } }),
    )
    await page.goto("/missing-page")
    await page.getByRole("link", { name: "Go home" }).click()

    await expect(page).toHaveURL(/\/$/)
    await expect.poll(() => storedTokens(page)).toEqual([null, null])
  })

  test("404 uses the saved portal appearance before hydration", async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "light" })
    await page.addInitScript(() => {
      sessionStorage.setItem("nexus.auth.token", "test-client")
      sessionStorage.setItem("nexus.portal.appearance", "dark")
    })
    await page.route("**/_next/static/**/*.js", (route) => route.abort())
    const missing = await page.goto("/missing-page", {
      waitUntil: "domcontentloaded",
    })
    expect(missing?.status()).toBe(404)
    await expect(page.getByRole("main")).toHaveCSS(
      "background-color",
      "rgb(16, 21, 33)",
    )
    await expect(page.locator("body")).not.toHaveAttribute(
      "data-portal-appearance",
      "dark",
    )
  })

  test("anonymous landing stays public and protected deep links redirect to login", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" })
    await page.goto("/")
    await expect(page).toHaveURL(/\/$/)
    await expect(
      page.getByRole("heading", { name: /find your next/i }),
    ).toBeVisible()

    // Pages only staff can open ask for the team portal sign-in.
    for (const [path, signIn, heading] of [
      ["/dashboard", /[^l]\/login$/, "Welcome Back"],
      ["/services", /[^l]\/login$/, "Welcome Back"],
      ["/accounts", /\/internal\/login$/, "Staff sign in"],
      ["/departments", /\/internal\/login$/, "Staff sign in"],
      ["/employees", /\/internal\/login$/, "Staff sign in"],
      ["/clients", /\/internal\/login$/, "Staff sign in"],
    ] as const) {
      await page.goto(path)
      await expect(page).toHaveURL(signIn)
      await expect(page.getByRole("heading", { name: heading })).toBeVisible()
    }
  })

  for (const role of ["STAFF", "ADMIN", "SUPERADMIN"] as const) {
    test(`${role} sign-in goes directly to the workspace selector`, async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: "reduce" })
      await mockApi(page, role)
      await page.goto("/internal/login")
      const loginPath = new URL(page.url()).pathname
      const destinations: string[] = []
      page.on("framenavigated", (frame) => {
        if (frame === page.mainFrame()) {
          const pathname = new URL(frame.url()).pathname
          if (pathname !== loginPath) destinations.push(pathname)
        }
      })

      await page
        .getByLabel("Email", { exact: true })
        .fill(testAccounts[role].email)
      await page
        .getByLabel("Password", { exact: true })
        .fill("CorrectHorse123!")
      await page.getByRole("button", { name: "Sign in", exact: true }).click()

      await expect(
        page.getByRole("main", { name: "Workspace selector" }),
      ).toBeVisible()
      expect(destinations).toEqual(["/module"])
    })
  }

  test("login preserves the session, success toast, and sign-out", async ({
    page,
  }) => {
    await mockApi(page, "ADMIN")
    await page.goto("/internal/login")
    await page
      .getByLabel("Email", { exact: true })
      .fill(testAccounts.ADMIN.email)
    await page.getByLabel("Password", { exact: true }).fill("CorrectHorse123!")
    await page.getByRole("button", { name: "Sign in", exact: true }).click()
    await expect(page).toHaveURL(/\/module$/)
    await expect(
      page.getByRole("status", { name: "Opening your account" }),
    ).toHaveCount(0)
    expect(
      await page.evaluate(() => sessionStorage.getItem("nexus.auth.token")),
    ).toBe("test-session")
    expect(
      await page.evaluate(() => localStorage.getItem("nexus.auth.token")),
    ).toBeNull()
    expect(
      (await page.context().cookies()).some(
        (cookie) => cookie.value === "test-session",
      ),
    ).toBe(false)
    await expect(page.getByText("Welcome back", { exact: true })).toBeVisible()
    expect(await storedTokens(page)).toEqual(["test-session", "test-refresh"])
    expect(
      await page.evaluate(() =>
        localStorage.getItem("nexus.auth.refreshToken"),
      ),
    ).toBeNull()
    await page
      .getByRole("button", { name: "Account menu", exact: true })
      .click()
    await page.getByRole("menuitem", { name: "Log out", exact: true }).click()
    await expect(page).toHaveURL(/\/internal\/login$/)
    expect(await storedTokens(page)).toEqual([null, null])
    expect(
      await page.evaluate(() => sessionStorage.getItem("nexus.auth.token")),
    ).toBeNull()
  })

  test("the homepage and its services link work without JavaScript", async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({
      baseURL,
      javaScriptEnabled: false,
    })
    try {
      const page = await context.newPage()
      await page.goto("/")
      await expect(
        page.getByRole("heading", { name: /find your next/i }),
      ).toBeVisible()
      await page
        .getByRole("link", { name: "Explore Services", exact: true })
        .click()
      await expect(page).toHaveURL("/explore/services")
    } finally {
      await context.close()
    }
  })

  test("module selection navigates without an expanding reveal", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" })
    await restoreSession(page, "SUPERADMIN")
    await page.route("**/api/project-management/overview", (route) =>
      route.fulfill({
        json: {
          totals: {
            totalProjects: 0,
            planned: 0,
            inProgress: 0,
            onHold: 0,
            completed: 0,
            cancelled: 0,
            workspaceGroups: 0,
            departmentsWithProjects: 0,
            projectsWithoutDepartment: 0,
            projectsWithTasks: 0,
            projectsWithoutTasks: 0,
            totalTasks: 0,
            completedTasks: 0,
            activeProjects: 0,
            activeProjectsWithoutLead: 0,
            activeProjectsWithoutTeam: 0,
            activeAssignments: 0,
          },
          statusDistribution: [],
          departments: [],
          topStaffAssignments: [],
          recentlyUpdatedProjects: [],
        },
      }),
    )
    await page.goto("/module")
    const card = page.getByRole("link", {
      name: "Open Project Management workspace",
    })
    await expect(card).toBeVisible()
    await card.click()
    await expect(page).toHaveURL(/project-management/)
    await expect(page.locator("#module-reveal-mask")).toHaveCount(0)
  })

  test("invalid login credentials show toast error and retain entered email", async ({
    page,
  }) => {
    await mockApi(page, "USER")
    await page.goto("/login")
    await page
      .getByLabel("Email address", { exact: true })
      .fill("invalid@example.com")
    await page.getByLabel("Password", { exact: true }).fill("WrongPassword123!")
    await page.getByRole("button", { name: "Sign In", exact: true }).click()

    await expect(page.getByText("Sign-in failed")).toBeVisible()
    await page.locator('[data-toast="error"]').hover()
    await expect(
      page.getByText("Email or password is incorrect. Please try again."),
    ).toBeVisible()
    // Remains on login page and preserves email
    await expect(page).toHaveURL(/\/login$/)
    await expect(page.getByLabel("Email address", { exact: true })).toHaveValue(
      "invalid@example.com",
    )
    expect(
      await page.evaluate(() => sessionStorage.getItem("nexus.auth.token")),
    ).toBeNull()
  })

  test("registration input validation prevents submission on invalid fields", async ({
    page,
  }) => {
    await page.goto("/register")

    // Fill partial / invalid fields
    await page.getByLabel("First name", { exact: true }).fill("A1")
    await page.getByLabel("Contact number", { exact: true }).fill("12345")
    await page.getByLabel("Email address", { exact: true }).fill("not-an-email")
    await page.getByLabel("Password", { exact: true }).fill("short")
    await page.getByLabel("Confirm Password", { exact: true }).fill("mismatch")

    await page
      .getByRole("button", { name: "Create Account", exact: true })
      .click()

    // Validation errors should be visible for invalid input
    await expect(
      page.getByText(
        "Use letters, spaces, periods, apostrophes or hyphens, starting with a letter.",
      ),
    ).toBeVisible()
    await expect(page).toHaveURL(/\/register$/)
  })

  test("duplicate email registration displays server conflict feedback", async ({
    page,
  }) => {
    await mockApi(page, "USER")
    await page.goto("/register")

    await page.getByLabel("First name", { exact: true }).fill("Duplicate")
    await page.getByLabel("Last name", { exact: true }).fill("Person")
    await page.getByLabel("Contact number", { exact: true }).fill("09123456789")
    await page
      .getByLabel("Email address", { exact: true })
      .fill("duplicate@example.com")
    await page.getByLabel("Password", { exact: true }).fill("CorrectHorse123!")
    await page
      .getByLabel("Confirm Password", { exact: true })
      .fill("CorrectHorse123!")

    await page
      .getByRole("button", { name: "Create Account", exact: true })
      .click()

    // Registration errors are reported through the shared notification UI.
    await page.getByRole("group", { name: "Account unavailable" }).hover()
    await expect(
      page.getByText("This email is already registered. Sign in instead."),
    ).toBeVisible()
    await expect(page).toHaveURL(/\/register$/)
    await expect(page.getByLabel("First name", { exact: true })).toHaveValue(
      "Duplicate",
    )
    await expect(page.getByLabel("Last name", { exact: true })).toHaveValue(
      "Person",
    )
    await expect(page.getByLabel("Email address", { exact: true })).toHaveValue(
      "duplicate@example.com",
    )
    await expect(
      page.getByLabel("Contact number", { exact: true }),
    ).toHaveValue("09123456789")
    await expect(
      page.getByRole("button", { name: "Create Account", exact: true }),
    ).toBeEnabled()
    expect(await storedTokens(page)).toEqual([null, null])
  })

  for (const inquiry of [false, true]) {
    test(
      inquiry
        ? "registration resumes the selected service inquiry"
        : "registration keeps the existing API contract and opens the Client dashboard",
      async ({ page }) => {
        await mockApi(page, "USER")
        await page.goto(inquiry ? "/register?service=service-1" : "/register")
        if (inquiry) {
          await expect(
            page.getByRole("link", { name: "Sign in", exact: true }),
          ).toHaveAttribute("href", "/login?service=service-1")
        }
        await page.getByLabel("First name", { exact: true }).fill("Test")
        await page.getByLabel("Last name", { exact: true }).fill("Person")
        await page
          .getByLabel("Contact number", { exact: true })
          .fill("09123456789")
        await page
          .getByLabel("Email address", { exact: true })
          .fill(testAccounts.USER.email)
        await page
          .getByLabel("Password", { exact: true })
          .fill("CorrectHorse123!")
        await page
          .getByLabel("Confirm Password", { exact: true })
          .fill("CorrectHorse123!")
        const submitted = page.waitForRequest("**/api/auth/register")
        await page
          .getByRole("button", { name: "Create Account", exact: true })
          .click()
        expect((await submitted).postDataJSON()).toEqual({
          fullName: "Test Person",
          contactNumber: "09123456789",
          email: testAccounts.USER.email,
          password: "CorrectHorse123!",
        })
        if (inquiry) {
          await expect(page).toHaveURL("/services?service=service-1")
          await expect(
            page.getByRole("heading", { name: "Test Service", exact: true }),
          ).toBeVisible()
        } else {
          await expect(page).toHaveURL("/dashboard")
        }
        await expect(page.locator('[data-role="USER"]')).toBeVisible()
        expect(await storedTokens(page)).toEqual([
          "test-session",
          "test-refresh",
        ])
        await expect(
          page.getByRole("status", { name: "Opening your account" }),
        ).toHaveCount(0)
      },
    )
  }

  test("stored Filipino language hydrates and survives auth navigation", async ({
    page,
  }) => {
    await page.addInitScript(() =>
      localStorage.setItem("exp-auth-language", "fil"),
    )
    await page.goto("/login")
    await expect(page.locator('main[lang="fil"]')).toBeVisible()
    await page.locator('a[href="/register"]').click()
    await expect(page).toHaveURL(/\/register$/)
    await expect(page.locator('main[lang="fil"]')).toBeVisible()
  })

  for (const role of ["ADMIN", "SUPERADMIN", "STAFF", "USER"] as const) {
    test(`${role} keeps their session when opening login or registration directly`, async ({
      page,
    }) => {
      await restoreSession(page, role)
      const authWrites: string[] = []
      page.on("request", (request) => {
        if (
          ["/api/auth/logout", "/api/auth/login"].includes(
            new URL(request.url()).pathname,
          )
        )
          authWrites.push(request.url())
      })
      await page.goto("/dashboard")
      for (const path of ["/login", "/register"]) {
        await page.goto(path)
        await expect(page).toHaveURL(
          role === "USER" ? /\/dashboard$/ : /\/module$/,
        )
        expect(
          await page.evaluate(() => sessionStorage.getItem("nexus.auth.token")),
        ).toBe("test-session")
        await expect(
          page.getByRole("button", { name: "Sign In", exact: true }),
        ).toHaveCount(0)
      }
      expect(authWrites).toEqual([])
    })
  }

  test("opening login with an expired token allows sign-in", async ({
    page,
  }) => {
    await page.addInitScript(() =>
      sessionStorage.setItem("nexus.auth.token", "expired"),
    )
    await page.route("**/api/auth/me", (route) =>
      route.fulfill({ status: 401, json: { error: "Unauthorized" } }),
    )
    await page.goto("/login")
    await expect(
      page.getByRole("button", { name: "Sign In", exact: true }),
    ).toBeVisible()
    expect(
      await page.evaluate(() => sessionStorage.getItem("nexus.auth.token")),
    ).toBeNull()
  })

  test("login session checks preserve the token during a server error and can retry", async ({
    page,
  }) => {
    await restoreSession(page, "ADMIN")
    let unavailable = true
    await page.route("**/api/auth/me", (route) =>
      unavailable
        ? route.fulfill({ status: 503, json: { error: "Unavailable" } })
        : route.fallback(),
    )
    await page.goto("/login")
    await expect(page.getByRole("main").getByRole("alert")).toContainText(
      "couldn't check your session",
    )
    expect(
      await page.evaluate(() => sessionStorage.getItem("nexus.auth.token")),
    ).toBe("test-session")
    await expect(
      page.getByRole("button", { name: "Sign In", exact: true }),
    ).toHaveCount(0)
    unavailable = false
    await page.getByRole("button", { name: "Try again", exact: true }).click()
    await expect(page).toHaveURL(/\/module$/)
    expect(
      await page.evaluate(() => sessionStorage.getItem("nexus.auth.token")),
    ).toBe("test-session")
  })

  test("expired sessions clear the token and return to login", async ({
    page,
  }) => {
    await page.addInitScript(() =>
      sessionStorage.setItem("nexus.auth.token", "expired"),
    )
    await page.route("**/api/auth/me", (route) =>
      route.fulfill({
        status: 401,
        json: { error: "Unauthorized" },
      }),
    )
    await page.goto("/dashboard")
    await expect(page).toHaveURL(/\/login$/)
    expect(
      await page.evaluate(() => sessionStorage.getItem("nexus.auth.token")),
    ).toBeNull()
  })
})
