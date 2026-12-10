import { expect, test } from "@playwright/test"
import { configureRegressionTest, mockApi } from "../regression-support"

configureRegressionTest()

test("[PG-001-F001-A001-T002] an empty session token follows the anonymous branch", async ({
  page,
}) => {
  await page.addInitScript(() => sessionStorage.setItem("nexus.auth.token", ""))
  await page.goto("/login")

  await expect(page).toHaveURL(/\/login$/)
  await expect(
    page.getByRole("heading", { name: "Welcome Back" }),
  ).toBeVisible()
})

test("[PG-001-F001-A001-T003] localStorage-only credentials do not open the portal", async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem("nexus.auth.token", "test-session")
    localStorage.setItem("nexus.auth.refreshToken", "test-refresh")
  })
  await page.goto("/login")

  await expect(page).toHaveURL(/\/login$/)
  await expect(
    page.getByRole("heading", { name: "Welcome Back" }),
  ).toBeVisible()
  expect(
    await page.evaluate(() => sessionStorage.getItem("nexus.auth.token")),
  ).toBeNull()
})

test("[PG-001-F001-A002-T004] a USER session goes from sign-in to the dashboard", async ({
  page,
}) => {
  await mockApi(page, "USER")
  await page.addInitScript(() =>
    sessionStorage.setItem("nexus.auth.token", "test-session"),
  )
  await page.goto("/login")

  await expect(page).toHaveURL(/\/dashboard$/)
  await expect
    .poll(() => page.evaluate(() => sessionStorage.getItem("nexus.auth.token")))
    .toBe("test-session")
})

for (const role of ["STAFF", "ADMIN", "SUPERADMIN"] as const) {
  test(`[PG-001-F001-A002-T005] a ${role} session goes from sign-in to the workspace selector`, async ({
    page,
  }) => {
    await mockApi(page, role)
    await page.addInitScript(() =>
      sessionStorage.setItem("nexus.auth.token", "test-session"),
    )
    await page.goto("/login")

    await expect(page).toHaveURL(/\/module$/)
    await expect(
      page.getByRole("main", { name: "Workspace selector" }),
    ).toBeVisible()
  })
}

test("[PG-001-F001-A002-T006] a rejected token is cleared and leaves sign-in open", async ({
  page,
}) => {
  await page.route("**/api/auth/me", (route) =>
    route.fulfill({ status: 401, json: { error: "Unauthorized" } }),
  )
  await page.addInitScript(() =>
    sessionStorage.setItem("nexus.auth.token", "invalid-session"),
  )
  await page.goto("/login")

  await expect(page).toHaveURL(/\/login$/)
  await expect
    .poll(() => page.evaluate(() => sessionStorage.getItem("nexus.auth.token")))
    .toBeNull()
})

test("[PG-001-F001-A002-T007] account service failure is shown in the portal without clearing the token", async ({
  page,
}) => {
  await mockApi(page, "USER")
  await page.route("**/api/auth/me", (route) =>
    route.fulfill({ status: 503, json: { error: "Unavailable" } }),
  )
  await page.addInitScript(() =>
    sessionStorage.setItem("nexus.auth.token", "test-session"),
  )
  await page.goto("/dashboard")

  await expect(page).toHaveURL(/\/dashboard$/)
  await expect(page.locator('main[role="alert"]')).toContainText(
    /couldn.t load your account/i,
  )
  await expect
    .poll(() => page.evaluate(() => sessionStorage.getItem("nexus.auth.token")))
    .toBe("test-session")
})

test("[PG-001-F001-A002-T009] expired access refreshes before opening the dashboard", async ({
  page,
}) => {
  let refreshes = 0
  let token = "expired"
  await mockApi(page, "USER", { accessToken: () => token })
  await page.route("**/api/auth/me", async (route) => {
    if (route.request().headers().authorization === "Bearer expired") {
      await route.fulfill({
        status: 401,
        json: { error: "Expired", code: "ACCESS_TOKEN_EXPIRED" },
      })
      return
    }
    await route.fallback()
  })
  await page.route("**/api/auth/refresh", async (route) => {
    refreshes++
    expect(route.request().method()).toBe("POST")
    expect(route.request().headers().authorization).toBeUndefined()
    expect(route.request().postDataJSON()).toEqual({
      refreshToken: "original-refresh",
    })
    token = "fresh"
    await route.fulfill({
      json: {
        token: "fresh",
        refreshToken: "rotated-refresh",
        expiresIn: 900,
      },
    })
  })
  await page.addInitScript(() => {
    // Runs on every document, so it must not undo the refreshed session.
    if (sessionStorage.getItem("nexus.auth.token")) return
    sessionStorage.setItem("nexus.auth.token", "expired")
    sessionStorage.setItem("nexus.auth.refreshToken", "original-refresh")
  })
  await page.goto("/login")

  await expect(page).toHaveURL(/\/dashboard$/)
  await expect.poll(() => refreshes).toBe(1)
  await expect
    .poll(() =>
      page.evaluate(() => [
        sessionStorage.getItem("nexus.auth.token"),
        sessionStorage.getItem("nexus.auth.refreshToken"),
      ]),
    )
    .toEqual(["fresh", "rotated-refresh"])
})

for (const signedIn of [false, true]) {
  test(`[PG-001-F001-A003-T008] the home page stays public when ${signedIn ? "signed in" : "signed out"}`, async ({
    page,
  }) => {
    if (signedIn) {
      await mockApi(page, "USER")
      await page.addInitScript(() =>
        sessionStorage.setItem("nexus.auth.token", "test-session"),
      )
    }
    await page.goto("/")

    await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
    await expect(page.locator("#contact")).toBeAttached()
    await expect(page).toHaveURL(/:\d+\/$/)
  })
}
