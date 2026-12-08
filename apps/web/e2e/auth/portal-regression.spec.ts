import { expect, test } from "@playwright/test"
import {
  configureRegressionTest,
  accountFor,
  live,
  restoreSession,
  storedTokens,
} from "../regression-support"

configureRegressionTest()
test.skip(live, "Portal regressions use isolated API fixtures")

for (const role of ["SUPERADMIN", "ADMIN", "STAFF", "USER"] as const) {
  test(`${role} opens settings without losing its session and cannot open head-only workload`, async ({
    page,
  }) => {
    await restoreSession(page, role)
    await page.goto("/settings")
    await expect(
      page.getByRole("heading", { name: "Settings", exact: true }),
    ).toBeVisible()
    await expect(
      page.getByRole("tab", { name: "Security", exact: true }),
    ).toBeVisible()
    await page.reload()
    await expect(
      page.getByRole("heading", { name: "Settings", exact: true }),
    ).toBeVisible()
    expect(await storedTokens(page)).toEqual(["test-session", "test-refresh"])

    const workloadRequests: string[] = []
    page.on("request", (request) => {
      if (new URL(request.url()).pathname === "/api/workload")
        workloadRequests.push(request.url())
    })
    await page.goto("/staff-workload")
    await expect(page).toHaveURL(role === "USER" ? /\/dashboard$/ : /\/module$/)
    expect(workloadRequests).toEqual([])
    await expect(
      page.getByRole("link", { name: "Workflow Approvals", exact: true }),
    ).toHaveCount(0)
    await test.step("PG-063 T001 A003 denied navigation entry", async () => {
      await page.goto("/module/project-management")
      await expect(page.locator('a[href="/staff-workload"]')).toHaveCount(0)
    })
  })
}

test("department head opens workload with a Monday query and retains access after reload", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-11-07T08:00:00Z"))
  await restoreSession(page, "STAFF", {
    account: { headOf: { id: "design", name: "Design" } },
  })
  let reads = 0
  await page.route("**/api/workload?*", async (route) => {
    expect(route.request().headers().authorization).toBe("Bearer test-session")
    expect(new URL(route.request().url()).searchParams.get("week")).toBe(
      "2026-11-02",
    )
    reads++
    await route.fulfill({
      json: {
        department: { id: "design", name: "Design" },
        week: "2026-11-02",
        projects: [],
        staff: [],
      },
    })
  })
  await page.goto("/staff-workload")
  await expect(
    page.getByRole("heading", { name: "Staff Workload", exact: true }),
  ).toBeVisible()
  await expect.poll(() => reads).toBeGreaterThan(0)
  await page.reload()
  await expect(
    page.getByRole("heading", { name: "Staff Workload", exact: true }),
  ).toBeVisible()
  await expect.poll(() => reads).toBeGreaterThan(1)
  expect(await storedTokens(page)).toEqual(["test-session", "test-refresh"])
  await test.step("PG-063 V007 A003 admitted navigation entry", async () => {
    await expect(
      page.getByRole("link", { name: "Staff Workload", exact: true }),
    ).toHaveAttribute("href", "/staff-workload")
  })
  await test.step("PG-063 V001 A001–A003 anonymous lane", async () => {
    const tab = await page.context().newPage()
    try {
      const workload: string[] = []
      tab.on("request", (request) => {
        if (new URL(request.url()).pathname === "/api/workload")
          workload.push(request.url())
      })
      await tab.route("**/api/**", (route) =>
        route.fulfill({
          status: 401,
          json: { error: "Authentication required" },
        }),
      )
      await tab.goto("/staff-workload")
      await expect(tab).toHaveURL(/\/login(?:\?|$)/)
      expect(workload).toEqual([])
      await expect(tab.locator('a[href="/staff-workload"]')).toHaveCount(0)
    } finally {
      await tab.close()
    }
  })
  await test.step("PG-063 V004 A001–A003 former head on fresh portal read", async () => {
    const tab = await page.context().newPage()
    try {
      await restoreSession(tab, "STAFF", {
        account: { headOf: { id: "design", name: "Design" } },
      })
      await tab.route("**/api/workload?*", (route) =>
        route.fulfill({
          json: {
            department: { id: "design", name: "Design" },
            week: new URL(route.request().url()).searchParams.get("week"),
            staff: [],
            projects: [],
          },
        }),
      )
      await tab.goto("/staff-workload")
      await expect(
        tab.getByRole("heading", { name: "Staff Workload", exact: true }),
      ).toBeVisible()
      const workload: string[] = []
      tab.on("request", (request) => {
        if (new URL(request.url()).pathname === "/api/workload")
          workload.push(request.url())
      })
      await tab.route("**/api/auth/me", (route) =>
        route.fulfill({
          json: { user: { ...accountFor("STAFF"), headOf: null } },
        }),
      )
      await tab.reload()
      await expect(tab).toHaveURL(/\/module$/)
      expect(workload).toEqual([])
      await tab.goto("/module/project-management")
      await expect(tab.locator('a[href="/staff-workload"]')).toHaveCount(0)
    } finally {
      await tab.close()
    }
  })
})
