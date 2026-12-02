import { expect, test, type Page } from "@playwright/test"
import { configureRegressionTest, restoreSession } from "./regression-support"
import {
  deferred,
  detailPath,
  emptyProjects,
  expectFallback,
  moduleDetail,
  observeReads,
  workspace,
} from "./support/pg031-module"

configureRegressionTest()

async function stubDetail(page: Page, id: Parameters<typeof moduleDetail>[0]) {
  await page.route("**" + detailPath(id), (route) =>
    route.fulfill({ json: moduleDetail(id) }),
  )
}

test("PG-031-F004-A001-T007 Project Management dynamic dispatch", async ({
  page,
}) => {
  await restoreSession(page, "SUPERADMIN")
  const reads = observeReads(page)
  await stubDetail(page, "project-management")
  await page.route("**/api/administrative-projects?*", (route) =>
    route.fulfill({ json: emptyProjects }),
  )
  await page.goto("/module/project-management")
  const main = workspace(page)
  await expect
    .soft(
      main.getByRole("heading", { name: "Project Management", exact: true }),
    )
    .toBeVisible()
  await expect
    .soft(
      main.getByText(moduleDetail("project-management").module.description, {
        exact: true,
      }),
    )
    .toBeVisible()
  await expect
    .soft(main.getByPlaceholder("Search projects or clients"))
    .toBeVisible()
  await expect
    .poll(() => reads)
    .toEqual(
      expect.arrayContaining([
        detailPath("project-management"),
        "/api/administrative-projects",
      ]),
    )
  // The approved design names the canonical overview endpoint. Preserve that
  // assertion separately from the actual dynamic component's list request.
  expect(reads).toContain("/api/project-management/overview")
})

test("PG-031-F004-A002-T008 Service Operations dynamic dispatch", async ({
  page,
}) => {
  await restoreSession(page, "SUPERADMIN")
  const reads = observeReads(page)
  await stubDetail(page, "service-operations")
  await page.route("**/api/administrative-requests?*", (route) =>
    route.fulfill({
      json: {
        serviceRequests: [],
        departments: [],
        total: 0,
        page: 1,
        pageSize: 20,
      },
    }),
  )
  await page.goto("/module/service-operations")
  const main = workspace(page)
  await expect(
    main.getByRole("heading", { name: "Request Overview", exact: true }),
  ).toBeVisible()
  await expect(
    main.getByText("Review organization-wide service requests.", {
      exact: true,
    }),
  ).toBeVisible()
  await expect(main.getByPlaceholder("Search service requests")).toBeVisible()
  await expect
    .poll(() => reads)
    .toEqual(
      expect.arrayContaining([
        detailPath("service-operations"),
        "/api/administrative-requests",
      ]),
    )
})

for (const [id, role] of [
  ["people-hr", "SUPERADMIN"],
  ["attendance-monitoring", "SUPERADMIN"],
  ["administration", "SUPERADMIN"],
  ["billing-finance", "ADMIN"],
] as const) {
  test(`PG-031-F004-A004-T010 ${id} fallback as ${role}`, async ({ page }) => {
    await restoreSession(page, role)
    const reads = observeReads(page)
    await stubDetail(page, id)
    await page.goto(`/module/${id}`)
    try {
      await expectFallback(page, id)
    } finally {
      const shellReads = new Set([
        "/api/auth/me",
        "/api/auth/settings",
        "/api/request-conversations",
        "/api/internal-conversations",
        "/api/request-workflows/notifications",
      ])
      expect
        .soft(reads.filter((path) => !shellReads.has(path)))
        .toEqual([detailPath(id)])
    }
  })
}

test("PG-031-F005-A002-T012 previous module response cannot replace destination", async ({
  page,
}) => {
  await restoreSession(page, "SUPERADMIN")
  await stubDetail(page, "administration")
  const pending = deferred()
  const started = deferred()
  const settled = deferred()
  const oldPath = detailPath("people-hr")
  const transport = {
    failed: null as string | null,
    response: null as number | null,
    released: false,
    fulfilled: false,
  }
  page.on("requestfailed", (request) => {
    if (new URL(request.url()).pathname === oldPath)
      transport.failed = request.failure()?.errorText ?? "unknown"
  })
  page.on("response", (response) => {
    if (new URL(response.url()).pathname === oldPath)
      transport.response = response.status()
  })
  await page.route("**" + oldPath, async (route) => {
    started.release()
    await pending.promise
    try {
      await route.fulfill({ json: moduleDetail("people-hr") })
      transport.fulfilled = true
    } catch (error) {
      if (!transport.failed) throw error
    } finally {
      settled.release()
    }
  })
  try {
    await page.goto("/module/people-hr")
    await started.promise
    await expect(workspace(page).getByRole("status")).toHaveText(
      "Opening workspace…",
    )
    await page.goto("/module/administration")
    await expectFallback(page, "administration")
    transport.released = true
    pending.release()
    await settled.promise
    await expect(page).toHaveURL(/\/module\/administration$/)
    await expectFallback(page, "administration")
    await expect(
      workspace(page).getByRole("heading", {
        name: "People & HR",
        exact: true,
      }),
    ).toHaveCount(0)
  } finally {
    pending.release()
    await test.info().attach("PG-031 transport", {
      body: JSON.stringify(transport),
      contentType: "application/json",
    })
  }
})

for (const width of [761, 762, 763, 767, 768, 769, 1523, 1524, 1525]) {
  test(`PG-031-F006-A001-T013 administration at ${width} CSS pixels`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 })
    await restoreSession(page, "SUPERADMIN")
    await stubDetail(page, "administration")
    await page.goto("/module/administration")
    await expect.soft(workspace(page)).toBeVisible()
    await expect
      .soft(
        workspace(page).getByRole("heading", {
          name: "Administration",
          exact: true,
        }),
      )
      .toBeVisible()
    const geometry = await workspace(page).evaluate((main) => ({
      width: innerWidth,
      padding: parseFloat(getComputedStyle(main).paddingLeft),
      overflow: document.documentElement.scrollWidth > innerWidth,
    }))
    expect.soft(geometry.width).toBe(width)
    expect
      .soft(
        Math.abs(geometry.padding - Math.max(16, Math.min(width * 0.021, 32))),
      )
      .toBeLessThanOrEqual(0.05)
    expect.soft(geometry.overflow).toBe(false)
    const sidebar = page.getByRole("complementary", {
      name: "Primary navigation",
    })
    const drawer = page.getByRole("button", { name: "Open navigation menu" })
    if (width < 768) {
      await expect.soft(sidebar).toBeHidden()
      await expect(drawer).toBeVisible()
      for (
        let tab = 0;
        tab < 20 &&
        !(await drawer.evaluate((button) => button === document.activeElement));
        tab++
      )
        await page.keyboard.press("Tab")
      await expect(drawer).toBeFocused()
      await page.keyboard.press("Enter")
      await expect(sidebar).toBeVisible()
    } else {
      await expect.soft(sidebar).toBeVisible()
      await expect(drawer).toBeHidden()
    }
  })
}
