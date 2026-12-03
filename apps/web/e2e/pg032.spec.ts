import { expect, test } from "@playwright/test"
import {
  accountFor,
  configureRegressionTest,
  restoreSession,
} from "./regression-support"
import { Permissions } from "../src/features/auth/model/permissions"
import {
  barrier,
  detail,
  exact,
  expectFresh,
  logApi,
  logHeading,
  logRoute,
  result,
  row,
  watchLogs,
  windowA,
  windowB,
} from "./support/pg032-logs"

configureRegressionTest()

for (const scenario of [
  { label: "authorized Superadmin", role: "SUPERADMIN", allowed: true },
  {
    label: "without module grant",
    role: "SUPERADMIN",
    omit: Permissions.MODULES_ACCESS_ALL,
  },
  {
    label: "without organization grant",
    role: "SUPERADMIN",
    omit: Permissions.ORGANIZATION_READ_ALL,
  },
  { label: "Admin", role: "ADMIN" },
  { label: "Staff", role: "STAFF" },
  { label: "User", role: "USER" },
  { label: "anonymous", role: null },
] as const) {
  test(`PG-032-F001-A001-T001 ${scenario.label}`, async ({ page }) => {
    if (scenario.role)
      await restoreSession(
        page,
        scenario.role,
        "omit" in scenario
          ? {
              account: {
                permissions: accountFor(scenario.role).permissions.filter(
                  (grant) => grant !== scenario.omit,
                ),
              },
            }
          : undefined,
      )
    const { reads, writes } = watchLogs(page)
    await page.route("**" + logApi + "?*", (route) =>
      route.fulfill({ json: result(["Authorized log sentinel"]) }),
    )
    if ("allowed" in scenario) {
      await page.route("**/api/attendance/departments", (route) =>
        route.fulfill({ json: { departments: [] } }),
      )
      await page.route("**/api/attendance/overview?*", (route) =>
        route.fulfill({
          json: {
            asOf: "2026-11-14T08:00:00Z",
            scope: "ORGANIZATION",
            employees: 0,
            recordedDays: 0,
            workedHours: 0,
            requiredHours: 0,
            completeDays: 0,
            activeSessions: 0,
            excessDays: 0,
            pendingCorrections: 0,
            overnightReviews: 0,
            statusBreakdown: {},
            checkIns: {
              employees: 0,
              total: 0,
              closed: 0,
              working: 0,
              onBreak: 0,
              recentActivity: [],
            },
          },
        }),
      )
      await page.goto("/attendance/time-logs/overview")
      const tools = page.getByRole("group", {
        name: "System Tool",
        exact: true,
      })
      await tools
        .getByRole("link", { name: "Workforce Logs", exact: true })
        .click()
      await expect(page).toHaveURL(logRoute)
      await expect(logHeading(page)).toBeVisible()
      await expect(
        page.getByRole("region", { name: "Workforce Logs history" }),
      ).toBeVisible()
      await expect(exact(page, "Authorized log sentinel")).toBeVisible()
      expect(reads.map(String)).toEqual(["page=1"])
    } else {
      await page.goto(logRoute)
      await expect(page).toHaveURL(
        scenario.role === "USER"
          ? "/dashboard"
          : scenario.role
            ? "/module"
            : /\/(internal\/)?login$/,
      )
      await expect(logHeading(page)).toHaveCount(0)
      expect(reads).toEqual([])
    }
    expect(writes).toEqual([])
  })
}

for (const variant of ["empty", "503", "409"] as const) {
  test(`PG-032-F013-A001-T013 ${variant} recovery`, async ({ page }) => {
    await restoreSession(page, "SUPERADMIN")
    const { reads, writes } = watchLogs(page)
    let failed = false
    await page.route("**" + logApi + "?*", (route) => {
      const query = new URL(route.request().url()).searchParams
      if (variant === "empty") return route.fulfill({ json: result([]) })
      if (!failed && (variant === "503" || query.get("page") === "2")) {
        failed = true
        return route.fulfill({
          status: Number(variant),
          json: {
            error:
              variant === "503"
                ? "Synthetic unavailable"
                : "This log window is no longer available. Refresh logs to start again.",
          },
        })
      }
      return route.fulfill({
        json: failed
          ? result(["New window marker"], windowB)
          : result(["Old window marker"], windowA, 1, 26),
      })
    })
    await page.goto(logRoute)
    if (variant === "empty") {
      await expect(
        exact(page, "No logs match your search and filters."),
      ).toBeVisible()
    } else {
      if (variant === "409") {
        await expect(exact(page, "Old window marker")).toBeVisible()
        await detail(page, "Old window marker").click()
        await expect(page.getByRole("dialog")).toBeVisible()
        await page.keyboard.press("Escape")
        await page
          .getByRole("button", { name: "Next page", exact: true })
          .click()
        await expect.poll(() => reads.at(-1)?.get("snapshot")).toBe(windowA)
      }
      const error =
        variant === "503"
          ? "Synthetic unavailable"
          : "This log window is no longer available. Refresh logs to start again."
      await expect(exact(page, error)).toBeVisible()
      await expect(page.getByRole("dialog")).toHaveCount(0)
      const before = reads.length
      await page.getByRole("button", { name: "Try again", exact: true }).click()
      await expect(exact(page, "New window marker")).toBeVisible()
      await expect(exact(page, error)).toHaveCount(0)
      await expectFresh(reads)
      expect(reads.length).toBe(before + 1)
    }
    await expect(exact(page, "Old window marker")).toHaveCount(0)
    await expect(page.getByRole("dialog")).toHaveCount(0)
    expect(writes).toEqual([])
  })
}

test("PG-032-F014-A001-T014 settled window survives obsolete request", async ({
  page,
}, info) => {
  await restoreSession(page, "SUPERADMIN")
  const { reads, writes } = watchLogs(page)
  const started = barrier(),
    pending = barrier(),
    settled = barrier()
  const evidence = {
    started: false,
    released: false,
    fulfilled: false,
    failure: null as string | null,
    response: null as number | null,
  }
  const old = (url: string) =>
    new URL(url).searchParams.get("search") === "Old query"
  page.on("requestfailed", (request) => {
    if (old(request.url()))
      evidence.failure = request.failure()?.errorText ?? "unknown"
  })
  page.on("response", (response) => {
    if (old(response.url())) evidence.response = response.status()
  })
  await page.route("**" + logApi + "?*", async (route) => {
    const query = new URL(route.request().url()).searchParams
    if (old(route.request().url())) {
      evidence.started = true
      started.release()
      await pending.promise
      try {
        await route.fulfill({ json: result(["Old query obsolete marker"]) })
        evidence.fulfilled = true
      } catch (error) {
        if (!evidence.failure) throw error
      } finally {
        settled.release()
      }
    } else if (query.has("search")) {
      const number = Number(query.get("page"))
      const messages =
        number === 1
          ? [
              "Current query head",
              ...Array.from(
                { length: 24 },
                (_, i) => `Current query row ${i + 2}`,
              ),
            ]
          : ["Current query tail"]
      await route.fulfill({ json: result(messages, windowB, number, 26) })
    } else await route.fulfill({ json: result(["Initial marker"]) })
  })
  try {
    await page.goto(logRoute)
    await expect(exact(page, "Initial marker")).toBeVisible()
    const search = page.getByRole("searchbox", { name: "Search logs" })
    await search.fill("Old query")
    await started.promise
    await search.fill("Current query")
    await expect(exact(page, "Current query head")).toBeVisible()
    evidence.released = true
    pending.release()
    await settled.promise
    await expect(exact(page, "Old query obsolete marker")).toHaveCount(0)
    await expect(exact(page, "Current query head")).toBeVisible()
    await expect(exact(page, "Showing 1–25 of 26 logs")).toBeVisible()
    await detail(page, "Current query head").click()
    await expect(page.getByRole("dialog")).toHaveAccessibleDescription(
      "Current query head",
    )
    await page.keyboard.press("Escape")
    await page.getByRole("button", { name: "Next page", exact: true }).click()
    await expect(exact(page, "Current query tail")).toBeVisible()
    expect(reads.at(-1)?.get("snapshot")).toBe(windowB)
    expect(writes).toEqual([])
  } finally {
    pending.release()
    await info.attach("pg032 transport", {
      body: JSON.stringify(evidence),
      contentType: "application/json",
    })
  }
})

test("PG-032-F016-A001-T016 literal synthetic strings in row and drawer", async ({
  page,
}) => {
  const marker =
    '<pg032-marker data-pg032="literal">Synthetic marker</pg032-marker>'
  const displayed = row(marker, marker)
  await page.addInitScript(() => {
    document.addEventListener("pg032-marker", () => {
      document.documentElement.dataset.pg032MarkerEvent = "observed"
    })
  })
  await restoreSession(page, "SUPERADMIN")
  await page.route("**" + logApi + "?*", (route) =>
    route.fulfill({
      json: {
        ...result([]),
        total: 1,
        events: [
          {
            ...displayed,
            effects: [
              {
                id: "effect",
                action: "Created",
                target: displayed.target,
                changes: [
                  { field: "Fixture value", before: null, after: marker },
                ],
                notes: [],
              },
            ],
          },
        ],
      },
    }),
  )
  await page.goto(logRoute)
  await expect(
    page.getByRole("table").getByText(marker, { exact: true }),
  ).toHaveCount(2)
  await detail(page, marker).click()
  const dialog = page.getByRole("dialog")
  await expect(dialog.getByText(marker, { exact: true }).first()).toBeVisible()
  await expect(dialog.getByText(marker, { exact: true }).last()).toBeVisible()
  await expect(
    page.locator("pg032-marker, [data-pg032='literal']"),
  ).toHaveCount(0)
  expect(
    await page.locator("html").getAttribute("data-pg032-marker-event"),
  ).toBeNull()
  await page.keyboard.press("Escape")
  await expect(dialog).toHaveCount(0)
})
