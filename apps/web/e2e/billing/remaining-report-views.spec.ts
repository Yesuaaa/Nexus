import { expect, test } from "@playwright/test"
import { configureRegressionTest, restoreSession } from "../regression-support"

configureRegressionTest()

const reports = [
  { kind: "collections", title: "Collections", nav: "Collections" },
  { kind: "receivables", title: "Receivables", nav: "Receivables" },
  { kind: "payroll", title: "Payroll Report", nav: "Payroll" },
] as const

const dashboard = {
  metrics: [
    {
      label: "Total",
      value: "123456789.13",
      money: true,
      description: "Reported total",
    },
  ],
  chartTitle: "Financial activity",
  breakdownTitle: "Breakdown",
  series: ["Amount", ""],
  aging: [],
  chart: [{ label: "2026-11", first: "123456789.13", second: "0" }],
  breakdown: [{ label: "Verified fixture", value: "123456789.13" }],
  columns: ["Reference", "Client", "Amount"],
  facets: { clientId: [{ value: "client-a", label: "Example Client" }] },
  pageSize: 10,
}

for (const appearance of ["light", "dark"] as const) {
  for (const { kind, title, nav } of reports) {
    test(`${nav} Overview and Records preserve report state in ${appearance}`, async ({
      page,
    }, info) => {
      await page.setViewportSize({ width: 1440, height: 900 })
      await restoreSession(
        page,
        appearance === "light" ? "ADMIN" : "SUPERADMIN",
      )
      await page.route("**/api/auth/settings", (request) =>
        request.fulfill({
          json: { preferences: { appearance }, sessions: [] },
        }),
      )
      let latest = new URLSearchParams()
      await page.route(
        `**/api/billing/reports/${kind}/dashboard?*`,
        (request) => {
          latest = new URL(request.request().url()).searchParams
          const search = latest.get("search")
          const reportPage = Number(latest.get("page") ?? 1)
          return request.fulfill({
            json: {
              ...dashboard,
              page: reportPage,
              total: search === "no-such-record" ? 0 : 11,
              rows:
                search === "no-such-record"
                  ? []
                  : Array.from(
                      { length: reportPage === 1 ? 10 : 1 },
                      (_, index) => ({
                        id: "fixture-record-" + reportPage + "-" + index,
                        cells: [
                          "REF-" + "76543210".repeat(7) + "-" + reportPage,
                          "Very Long Client Name With Several Words",
                          "123456789.13",
                        ],
                      }),
                    ),
            },
          })
        },
      )
      let exported: URLSearchParams | undefined
      await page.route(`**/api/billing/reports/${kind}/export?*`, (request) => {
        exported = new URL(request.request().url()).searchParams
        return request.fulfill({
          contentType: "text/csv",
          body: "Reference,Amount\r\nREF-1,123456789.13\r\n",
        })
      })
      const base = "/billing-finance/reports/" + kind
      const legacy = "?from=2026-11-01&to=2026-11-30"
      await page.goto(base + legacy)
      await expect(
        page.getByRole("region", { name: title + " summary" }),
      ).toContainText("₱123,456,789.13")
      const preview = page.getByRole("region", { name: "Records preview" })
      await expect(preview.getByRole("row")).toHaveCount(6)
      if (kind === "receivables") {
        await expect(
          page.getByText("All Due Dates", { exact: true }),
        ).toBeVisible()
        expect(latest.get("from")).toBe("")
        expect(latest.get("to")).toBe("")
      }
      await page.screenshot({ path: info.outputPath("overview-desktop.png") })
      await page.setViewportSize({ width: 375, height: 844 })
      await page.screenshot({ path: info.outputPath("overview-mobile.png") })
      await page.setViewportSize({ width: 1440, height: 900 })

      await expect(
        page.getByRole("link", { name: "View " + nav + " Records" }),
      ).toHaveCount(0)
      await page
        .getByRole("link", { name: nav + " Records", exact: true })
        .click()
      await expect(
        page.getByRole("heading", { name: nav + " Records" }),
      ).toBeVisible()

      await expect(
        page.getByRole("region", { name: title + " summary" }),
      ).toHaveCount(0)
      const table = page.getByRole("table", { name: title + " report" })
      await expect(table).toContainText("Very Long Client")
      await expect
        .poll(() => [latest.get("from"), latest.get("to")])
        .toEqual(["2026-11-01", "2026-11-30"])
      const search = page.getByRole("searchbox", {
        name: "Search report records",
      })
      await search.fill("client-a")
      await page.getByRole("button", { name: "Page 2" }).click()
      await expect(page).toHaveURL(/page=2/)
      await expect.poll(() => latest.get("page")).toBe("2")
      const download = page.waitForEvent("download")
      await page.getByRole("button", { name: "Download CSV" }).click()
      expect((await download).suggestedFilename()).toBe(
        "converyn-" + kind + ".csv",
      )
      expect(exported?.get("search")).toBe("client-a")
      expect(exported?.has("page")).toBe(false)
      await page.goBack()
      await expect(
        page.getByRole("heading", { name: title, exact: true }),
      ).toBeVisible()
      await page.goForward()
      await expect(search).toHaveValue("client-a")
      await page.reload()
      await expect(search).toHaveValue("client-a")
      await expect.poll(() => latest.get("page")).toBe("2")
      const active = page.getByRole("link", {
        name: nav + " Records",
        exact: true,
      })
      await expect(active).toHaveAttribute("aria-current", "page")
      await page.getByRole("button", { name: "Collapse sidebar" }).click()
      await page.getByRole("button", { name: "Reports", exact: true }).click()
      await expect(
        page.getByRole("menuitem", { name: nav + " Records", exact: true }),
      ).toHaveAttribute("aria-current", "page")
      await page.keyboard.press("Escape")
      await page.getByRole("button", { name: "Expand sidebar" }).click()
      await expect(table).toContainText("₱123,456,789.13")
      await page.screenshot({ path: info.outputPath("records-desktop.png") })
      for (const width of [320, 375, 768, 1024, 1440]) {
        await page.setViewportSize({ width, height: 844 })
        await expect(
          page.getByRole("button", { name: "Download CSV" }),
        ).toBeVisible()
        await expect
          .poll(() =>
            page.evaluate(
              () => document.documentElement.scrollWidth <= window.innerWidth,
            ),
          )
          .toBe(true)
        if (width === 375)
          await page.screenshot({ path: info.outputPath("records-mobile.png") })
      }
      await search.fill("no-such-record")
      await expect(page.getByText("No report records")).toBeVisible()
      await page
        .getByRole("link", { name: nav + " Overview", exact: true })
        .click()
      await expect(
        page.getByRole("region", { name: title + " summary" }),
      ).toBeVisible()
      if (kind === "receivables") {
        expect(latest.get("from")).toBe("")
        expect(latest.get("to")).toBe("")
      }
    })
  }
}

for (const role of ["STAFF", "USER", "ADMIN"] as const) {
  test(`${role} without Reports access cannot fetch the new Records screens`, async ({
    page,
  }) => {
    await restoreSession(
      page,
      role,
      role === "ADMIN"
        ? { account: { adminPageAccess: ["billing-overview:read"] } }
        : undefined,
    )
    const requests: string[] = []
    page.on("request", (request) => {
      if (new URL(request.url()).pathname.startsWith("/api/billing/reports/"))
        requests.push(request.url())
    })
    for (const { kind } of reports) {
      await page.goto(`/billing-finance/reports/${kind}/records`)
      await expect(page).not.toHaveURL(/\/reports\/[^/]+\/records/, {
        timeout: 15000,
      })
      await page.waitForLoadState("networkidle")
    }
    expect(requests).toEqual([])
  })
}
