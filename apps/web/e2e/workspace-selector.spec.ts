import { expect, test, type Page } from "@playwright/test"
import {
  configureRegressionTest,
  live,
  mockApi,
  restoreSession,
  storedTokens,
  testAccounts,
} from "./regression-support"

configureRegressionTest()
test.skip(live, "Workspace selector regressions use isolated API fixtures")

test("breadcrumb Home returns to the appropriate portal landing page", async ({
  page,
}) => {
  await restoreSession(page, "SUPERADMIN")
  await page.goto("/services")
  await page
    .getByRole("navigation", { name: "Breadcrumb" })
    .getByRole("link", { name: "Home" })
    .click()
  await expect(page).toHaveURL(/\/module$/)

  await restoreSession(page, "USER")
  await page.goto("/services")
  await page
    .getByRole("navigation", { name: "Breadcrumb" })
    .getByRole("link", { name: "Home" })
    .click()
  await expect(page).toHaveURL(/\/dashboard$/)
})

async function expectLauncher(page: Page) {
  await expect(
    page.getByRole("main", { name: "Workspace selector" }),
  ).toBeVisible()
  await expect(page.locator("#app-sidebar")).toHaveCount(0)
  await expect(page.locator("[data-portal-topbar]")).toHaveCount(1)
  await expect(
    page.getByRole("navigation", { name: "Breadcrumb" }),
  ).toHaveCount(0)
  await expect(
    page.getByRole("button", { name: "Open navigation menu" }),
  ).toHaveCount(0)
  await expect(
    page.getByRole("group", { name: "Account controls" }),
  ).toBeVisible()
  await expect(
    page.getByRole("heading", { name: "Module", exact: true }),
  ).toBeVisible()
}

const scenarios = [
  {
    label: "Staff",
    role: "STAFF",
    expected: [
      ["Project Management", "/project-workspace"],
      ["Workforce Compliance", "/attendance/check-ins"],
    ],
  },
  {
    label: "department head",
    role: "STAFF",
    account: { headOf: { id: "design", name: "Design" } },
    expected: [
      ["Service Operations", "/request-inbox/overview"],
      ["Project Management", "/project-workspace"],
      ["Workforce Compliance", "/attendance/overview"],
    ],
  },
  {
    label: "Admin",
    role: "ADMIN",
    expected: [
      ["Service Operations", "/services"],
      ["People & HR", "/employees"],
      ["Workforce Compliance", "/attendance/overview"],
      ["Billing & Finance", "/billing-finance/overview"],
    ],
  },
  {
    label: "Superadmin",
    role: "SUPERADMIN",
    expected: [
      ["Service Operations", "/services"],
      ["Project Management", "/project-management/overview"],
      ["People & HR", "/employees"],
      ["Workforce Compliance", "/attendance/time-logs/overview"],
      ["Billing & Finance", "/billing-finance/overview"],
      ["Administration", "/accounts"],
    ],
  },
] as const

for (const width of [1100, 1440]) {
  test(`workspace carousel keeps five cards in view at both limits at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 })
    await page.emulateMedia({ reducedMotion: "reduce" })
    await restoreSession(page, "SUPERADMIN")
    await page.goto("/module")
    const carousel = page.locator('[aria-roledescription="carousel"]')
    const first = carousel.getByRole("link", {
      name: "Open Service Operations workspace",
      exact: true,
    })
    const last = carousel.getByRole("link", {
      name: "Open Administration workspace",
    })
    const previous = carousel.getByRole("button", { name: "Previous module" })
    const next = carousel.getByRole("button", { name: "Next module" })
    await expect(previous).toBeDisabled()
    await next.click()
    await expect(last).toBeInViewport({ ratio: 0.95 })
    await expect(next).toBeDisabled()
    await previous.click()
    await expect(first).toBeInViewport({ ratio: 0.95 })
    await expect(previous).toBeDisabled()

    // Focus distant cards, as keyboard navigation does. Native scrolling of a
    // clipped track must not compete with the carousel's own positioning.
    for (const [card, key, button, start] of [
      [last, "ArrowRight", "Next module", 1],
      [first, "ArrowLeft", "Previous module", 0],
    ] as const) {
      await card.focus()
      await expect(card).toBeFocused()
      await page.keyboard.press(key)
      await page.keyboard.press(key)
      await expect(
        carousel.getByRole("button", { name: button }),
      ).toBeDisabled()
      const cards = carousel.getByRole("link")
      await expect(cards.last()).toHaveAccessibleName(
        "Open Administration workspace",
      )
      for (let index = start; index < start + 5; index++) {
        await expect(cards.nth(index)).toBeInViewport({ ratio: 0.95 })
      }
      await expect(cards.nth(start === 0 ? 5 : 0)).not.toBeInViewport()
    }
    await first.click()
    await expect(page).toHaveURL(/\/services$/)
  })
}

for (const scenario of scenarios) {
  test(`${scenario.label} sees only authorized workspace cards`, async ({
    page,
  }) => {
    await restoreSession(page, scenario.role, {
      account: "account" in scenario ? scenario.account : undefined,
    })
    await page.goto("/dashboard")
    await expectLauncher(page)

    await expect(
      page.getByRole("heading", { name: "Module", exact: true }),
    ).toBeVisible()

    const cards = page.getByRole("link", {
      name: /^Open .+ workspace$/,
      includeHidden: true,
    })
    await expect(cards).toHaveCount(scenario.expected.length)
    await expect(page.locator('[aria-roledescription="carousel"]')).toHaveCount(
      scenario.expected.length > 5 ? 1 : 0,
    )

    for (const [title, href] of scenario.expected) {
      await expect(
        page.getByRole("link", {
          name: `Open ${title} workspace`,
          exact: true,
        }),
      ).toHaveAttribute("href", href)
    }

    await expect(
      page.getByRole("heading", { name: "Billing & Finance", exact: true }),
    ).toHaveCount(scenario.role === "STAFF" ? 0 : 1)
    await expect(page.getByText("Scheduling", { exact: true })).toHaveCount(0)
  })
}

test("Superadmin retains billing access without generic module permissions", async ({
  page,
}) => {
  await restoreSession(page, "SUPERADMIN", { account: { permissions: [] } })
  await page.goto("/dashboard")
  await expectLauncher(page)

  await expect(
    page.getByRole("link", { name: "Open Billing & Finance workspace" }),
  ).toBeVisible()
})

for (const width of [1440, 390]) {
  test(`clients have direct navigation without a workspace selector at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 })
    await restoreSession(page, "USER")
    const publicServicesResponsePromise = page.waitForResponse((response) => {
      const request = response.request()
      const url = new URL(response.url())
      return (
        url.pathname === "/api/public/services" && request.method() === "GET"
      )
    })
    await page.goto("/")
    const publicServicesResponse = await publicServicesResponsePromise
    expect(new URL(publicServicesResponse.url()).search).toBe("?q=&page=1")
    expect(publicServicesResponse.status()).toBe(200)
    expect(
      publicServicesResponse.request().headers().authorization,
    ).toBeUndefined()
    expect(new URL(page.url()).pathname).toBe("/")
    await expect(
      page.getByRole("link", { name: "Explore Services", exact: true }),
    ).toBeVisible()
    await expect(
      page.getByText("No services are available right now.", { exact: true }),
    ).toBeVisible()
    await page.goto("/dashboard")
    await expect(page).toHaveURL(/\/dashboard$/)
    await page.goto("/module")
    await expect(page).toHaveURL(/\/dashboard$/)
    await expect(
      page.getByRole("main", { name: "Client dashboard" }),
    ).toBeVisible()
    await expect(
      page.getByRole("link", { name: /^Open .+ workspace$/ }),
    ).toHaveCount(0)
    await expect(
      page.getByRole("banner", { name: "Workspace selector" }),
    ).toHaveCount(0)
    await expect(page.getByRole("heading", { name: "Module" })).toHaveCount(0)
    if (width < 768)
      await page.getByRole("button", { name: "Open navigation menu" }).click()
    const sidebar = page.getByRole("complementary", {
      name: "Primary navigation",
    })
    for (const label of [
      "Dashboard",
      "Services",
      "Booked Requests",
      "My Projects",
      "Calendar",
      "Help & Support",
    ]) {
      await expect(
        sidebar.getByRole("link", { name: label, exact: true }),
      ).toBeVisible()
    }
    await expect(
      sidebar.getByRole("link", { name: "Switch Workspace" }),
    ).toHaveCount(0)
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true)
  })
}

for (const width of [390, 768, 1440]) {
  for (const role of ["STAFF", "ADMIN", "SUPERADMIN", "USER"] as const) {
    test(`${role} login uses its correct shell at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 844 })
      await mockApi(page, role)
      const applicationReads: string[] = []
      page.on("request", (request) => {
        const path = new URL(request.url()).pathname
        if (
          /^\/api\/(request-conversations|project-conversations|internal-conversations|request-workflows)/.test(
            path,
          )
        )
          applicationReads.push(path)
      })
      await page.goto(role === "USER" ? "/login" : "/internal/login")
      await page
        .getByLabel(role === "USER" ? "Email address" : "Email", {
          exact: true,
        })
        .fill(testAccounts[role].email)
      await page
        .getByLabel("Password", { exact: true })
        .fill("CorrectHorse123!")
      await page.getByRole("button", { name: /^sign in$/i }).click()
      await expect(page).toHaveURL(
        role === "USER" ? /\/dashboard$/ : /\/module$/,
      )
      await expect(
        page.getByRole("status", { name: "Opening your account" }),
      ).toHaveCount(0)
      if (role === "USER") {
        await expect(
          page.getByRole("main", { name: "Client dashboard" }),
        ).toBeVisible()
        await expect(
          page.getByRole("main", { name: "Workspace selector" }),
        ).toHaveCount(0)
        await expect(page.locator("[data-portal-topbar]")).toHaveCount(1)
      } else {
        await expectLauncher(page)
        if (role === "ADMIN" && width !== 768)
          await page.screenshot({
            path: test.info().outputPath("module.png"),
            fullPage: true,
          })
        expect(applicationReads).toEqual([])
        await page.reload()
        await expectLauncher(page)
        const workspaceName = await page
          .getByRole("link", { name: /^Open .+ workspace$/ })
          .first()
          .getAttribute("aria-label")
        const workspace = page.getByRole("link", {
          name: workspaceName!,
          exact: true,
        })
        await workspace.focus()
        await workspace.click()
        await expect(page.locator("[data-portal-topbar]")).toBeVisible()
        if (width < 768)
          await page
            .getByRole("button", { name: "Open navigation menu" })
            .click()
        await page
          .getByRole("link", { name: "Switch Workspace", exact: true })
          .click()
        await expect(page).toHaveURL(/\/module$/)
        await expectLauncher(page)
      }
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBe(true)
      expect(await storedTokens(page)).toEqual(["test-session", "test-refresh"])
      await page
        .getByRole("button", { name: "Account menu", exact: true })
        .click()
      await page.getByRole("menuitem", { name: "Log out", exact: true }).click()
      await expect(page).toHaveURL(
        role === "USER" ? /\/login$/ : /\/internal\/login$/,
      )
      expect(await storedTokens(page)).toEqual([null, null])
    })
  }
}
