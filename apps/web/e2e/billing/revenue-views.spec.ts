import { expect, test } from "@playwright/test"
import { configureRegressionTest, restoreSession } from "../regression-support"

configureRegressionTest()
const overview = "/billing-finance/reports/revenue"
const records = overview + "/records"
const firstClientLabel = "Sample Client · first@example.test"
const secondClientLabel = "Sample Client · second@example.test"
const dashboard = {
  metrics: [
    {
      label: "Total Billed",
      value: "347000.00",
      money: true,
      description: "Issued in period",
    },
  ],
  chartTitle: "Billed vs Collected",
  breakdownTitle: "Revenue by Client",
  series: ["Billed", "Collected"],
  chart: [{ label: "2026-11", first: "347000.00", second: "105000.00" }],
  aging: [],
  columns: ["Invoice #", "Client", "Issue Date", "Billed", "Status"],
  rows: [
    {
      id: "fixture-invoice",
      cells: [
        "INV-REVENUE-001",
        "Sample Client",
        "2026-11-20",
        "247000.00",
        "ISSUED",
      ],
    },
    {
      id: "other-fixture-invoice",
      cells: [
        "INV-REVENUE-002",
        "Sample Client",
        "2026-11-22",
        "100000.00",
        "ISSUED",
      ],
    },
  ],
  breakdown: [
    { label: firstClientLabel, value: "247000.00" },
    { label: secondClientLabel, value: "100000.00" },
  ],
  total: 2,
  page: 1,
  pageSize: 10,
  facets: {
    clientId: [
      { value: "client-id", label: firstClientLabel },
      { value: "other-client-id", label: secondClientLabel },
    ],
  },
}

for (const appearance of ["light", "dark"] as const) {
  test(`Revenue views and shared mobile layout in ${appearance}`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await restoreSession(page, appearance === "light" ? "ADMIN" : "SUPERADMIN")
    await page.route("**/api/auth/settings", (route) =>
      route.fulfill({ json: { preferences: { appearance }, sessions: [] } }),
    )
    let query = new URLSearchParams()
    await page.route("**/api/billing/reports/revenue/dashboard?*", (route) => {
      query = new URL(route.request().url()).searchParams
      return route.fulfill({
        json:
          query.get("clientId") === "client-id"
            ? { ...dashboard, rows: dashboard.rows.slice(0, 1), total: 1 }
            : dashboard,
      })
    })
    await page.goto(overview + "?period=custom&from=2026-11-01&to=2026-11-30")
    await expect(
      page.getByRole("heading", { name: "Revenue Overview" }),
    ).toBeVisible()
    await expect(
      page.getByRole("region", { name: "Revenue summary" }),
    ).toContainText("₱347,000.00")
    await expect(
      page.getByText(firstClientLabel, { exact: true }),
    ).toBeVisible()
    await expect(
      page.getByText(secondClientLabel, { exact: true }),
    ).toBeVisible()
    await expect(
      page.getByRole("region", { name: "Records preview" }),
    ).toContainText("INV-REVENUE-001")
    await expect(page.locator("body")).toHaveAttribute(
      "data-portal-appearance",
      appearance,
    )
    await page.screenshot({ path: info.outputPath("overview-desktop.png") })
    await page.setViewportSize({ width: 390, height: 844 })
    await page.screenshot({ path: info.outputPath("overview-mobile.png") })
    await page.setViewportSize({ width: 1440, height: 900 })

    await page
      .getByRole("link", { name: "Revenue Records", exact: true })
      .click()
    await expect(
      page.getByRole("table", { name: "Revenue report" }),
    ).toContainText("INV-REVENUE-001")
    await expect(
      page.getByRole("region", { name: "Revenue summary" }),
    ).toHaveCount(0)
    await expect(
      page.getByRole("link", { name: "Revenue Records", exact: true }),
    ).toHaveAttribute("aria-current", "page")
    await expect(
      page.getByRole("link", { name: "Revenue Overview", exact: true }),
    ).not.toHaveAttribute("aria-current", "page")
    await expect(
      page.getByRole("link", { name: "Projects", exact: true }),
    ).toBeVisible()
    await expect.poll(() => query.get("from")).toBe("2026-11-01")
    await page.getByRole("combobox", { name: "Client" }).click()
    await page.getByRole("option", { name: firstClientLabel }).click()
    await expect(page).toHaveURL(/clientId=client-id/)
    await expect(
      page.getByRole("table", { name: "Revenue report" }),
    ).not.toContainText("INV-REVENUE-002")
    await page.reload()
    await expect(page.getByRole("combobox", { name: "Client" })).toContainText(
      "Sample Client",
    )
    await page.goBack()
    await expect(
      page.getByRole("heading", { name: "Revenue Overview" }),
    ).toBeVisible()
    await page.goForward()
    await expect(
      page.getByRole("heading", { name: "Revenue Records" }),
    ).toBeVisible()
    await expect(page.getByRole("combobox", { name: "Client" })).toContainText(
      "Sample Client",
    )
    await page.screenshot({ path: info.outputPath("records-desktop.png") })
    await page.getByRole("button", { name: "Collapse sidebar" }).click()
    await page.getByRole("button", { name: "Reports", exact: true }).click()
    await expect(
      page.getByRole("menuitem", { name: "Revenue Records" }),
    ).toHaveAttribute("aria-current", "page")
    await page.keyboard.press("Escape")
    await page.getByRole("button", { name: "Expand sidebar" }).click()

    await page.setViewportSize({ width: 390, height: 844 })
    await expect(
      page.getByRole("combobox", { name: "Sort revenue records" }),
    ).toBeVisible()
    await expect(
      page.getByRole("button", { name: "Download CSV" }),
    ).toBeVisible()
    const current = page
      .getByRole("navigation", { name: "Breadcrumb" })
      .locator('[aria-current="page"]')
    await expect(current).toHaveText("Records")
    await expect
      .poll(() =>
        current.evaluate(
          (element) => element.scrollWidth <= element.clientWidth,
        ),
      )
      .toBe(true)
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      )
      .toBe(true)
    await page.screenshot({ path: info.outputPath("records-mobile.png") })
    await page.getByRole("button", { name: "Open navigation menu" }).click()
    await expect(
      page.getByRole("link", { name: "Revenue Records", exact: true }),
    ).toBeVisible()

    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto("/billing-finance/settings/invoice-numbering")
    const numbering = page.getByRole("tab", { name: "Invoice numbering" })
    const tablist = page.getByRole("tablist", {
      name: "Billing settings sections",
    })
    await expect(numbering).toHaveAttribute("aria-selected", "true")
    await page.screenshot({ path: info.outputPath("settings-desktop.png") })
    await page.setViewportSize({ width: 320, height: 844 })
    await expect
      .poll(async () => {
        const tab = await numbering.boundingBox()
        const list = await tablist.boundingBox()
        return !!tab && !!list && tab.x + tab.width <= list.x + list.width + 1
      })
      .toBe(true)
    await page.screenshot({ path: info.outputPath("settings-mobile.png") })
    await numbering.focus()
    await page.keyboard.press("ArrowLeft")
    await expect(
      page.getByRole("tab", { name: "Payment methods" }),
    ).toHaveAttribute("aria-selected", "true")
  })
}

for (const role of ["STAFF", "USER"] as const) {
  test(`${role} cannot open Revenue Records directly`, async ({ page }) => {
    await restoreSession(page, role)
    await page.goto(records)
    await expect(page).not.toHaveURL(
      /billing-finance\/reports\/revenue\/records/,
    )
  })
}
