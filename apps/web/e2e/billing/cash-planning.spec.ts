import { expect, test } from "@playwright/test"
import { configureRegressionTest, restoreSession } from "../regression-support"

configureRegressionTest()
test.setTimeout(90_000)

const today = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Manila",
}).format(new Date())
const next30 = new Date(Date.parse(today + "T00:00:00Z") + 29 * 86400000)
  .toISOString()
  .slice(0, 10)
const route = "/billing-finance/reports/cash-planning"
const rows = [
  {
    id: "invoice-source",
    collectionBasis: "Manually scheduled",
    contractualDueDate: today,
    included: true,
    cells: [
      today,
      "INV-2026-114",
      "Avelora Retail",
      "Client invoice",
      "Inflow",
      "10250.13",
      "Due today",
    ],
  },
  {
    id: "payroll-source",
    included: false,
    cutoff: today,
    cells: [
      "",
      "PR-2026-00001",
      "Monthly payroll",
      "Approved payroll",
      "Outflow",
      "8000.20",
      "Unscheduled",
    ],
  },
]
const metrics = [
  {
    label: "Expected Collections",
    value: "10250.13",
    money: true,
    description: "Outstanding invoices by due date",
  },
  {
    label: "Scheduled Payroll Outflows",
    value: "—",
    money: false,
    description: "Payment dates unavailable",
  },
  {
    label: "Other Planned Outflows",
    value: "—",
    money: false,
    description: "Unpaid expense commitments unavailable",
  },
  {
    label: "Projected Net Cash Movement",
    value: "10250.13",
    money: true,
    description: "Partial projection based on documented dates",
  },
]

for (const appearance of ["light", "dark"] as const) {
  test(`Cash Planning displays projected activity in ${appearance} mode`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 1000 })
    await restoreSession(page, "ADMIN", {
      account: { adminPageAccess: ["billing-reports:read"] },
    })
    await page.route("**/api/auth/settings", (route) =>
      route.fulfill({ json: { preferences: { appearance }, sessions: [] } }),
    )
    let query = new URLSearchParams()
    await page.route(
      "**/api/billing/reports/cash-planning/dashboard?*",
      (route) => {
        query = new URL(route.request().url()).searchParams
        const visible =
          query.get("direction") === "Outflow" ? rows.slice(1) : rows
        return route.fulfill({
          json: {
            reporting: {
              from: query.get("from"),
              to: query.get("to"),
              asOf: today,
              effectiveFrom: today,
              effectiveTo: query.get("to"),
            },
            metrics,
            chartTitle: "Cash Flow Projection",
            breakdownTitle: "Financial obligations breakdown",
            series: ["Expected collections"],
            chart: [{ label: today, first: "10250.13", second: "0" }],
            aging: [],
            breakdown: [
              { label: "Upcoming client collections", value: "10250.13" },
              { label: "Overdue client collections", value: "950.05" },
              { label: "Unscheduled payroll obligations", value: "8000.20" },
            ],
            columns: [
              "Expected Date",
              "Reference",
              "Description",
              "Type",
              "Direction",
              "Outstanding Amount",
              "Planning Status",
            ],
            rows: visible,
            total: visible.length,
            page: 1,
            pageSize: 10,
            facets: {},
          },
        })
      },
    )
    await page.route("**/api/billing/reports/cash-planning/export?*", (route) =>
      route.fulfill({
        headers: {
          "content-disposition":
            'attachment; filename="converyn-cash-planning.csv"',
        },
        contentType: "text/csv",
        body: "Reference\nPR-2026-00001\n",
      }),
    )
    await page.goto(route)
    await expect(page.locator("body")).toHaveAttribute(
      "data-portal-appearance",
      appearance,
    )
    await expect(
      page.getByRole("link", { name: "Cash Planning", exact: true }),
    ).toHaveAttribute("aria-current", "page")
    const table = page.getByRole("table", { name: "Cash Planning report" })
    await expect(table.getByText("INV-2026-114")).toBeVisible()
    expect(query.get("from")).toBe(today)
    expect(query.get("to")).toBe(next30)
    await expect(
      page.getByText("Partial projection based on documented dates"),
    ).toBeVisible()
    await page.screenshot({
      path: `test-results/phase-5-3/cash-planning-${appearance}.png`,
      fullPage: true,
    })
    const basis = page.getByRole("button", { name: "Reporting basis" })
    await basis.focus()
    await expect(page.getByRole("tooltip")).toContainText(
      "contractual invoice due dates otherwise",
    )
    await page
      .getByRole("button", { name: "Inspect activity INV-2026-114" })
      .click()
    const invoicePanel = page.getByRole("dialog", { name: "INV-2026-114" })
    await expect(invoicePanel.getByText("Manually scheduled")).toBeVisible()
    await expect(invoicePanel.getByText("Contractual due date")).toBeVisible()
    await page.keyboard.press("Escape")
    await page.getByRole("combobox", { name: "Direction" }).click()
    await page.getByRole("option", { name: "Outflow", exact: true }).click()
    await expect(table.getByText("INV-2026-114")).toHaveCount(0)
    await page
      .getByRole("button", { name: "Inspect activity PR-2026-00001" })
      .click()
    const panel = page.getByRole("dialog", { name: "PR-2026-00001" })
    await expect(
      panel.getByRole("link", { name: "View Payroll Report" }),
    ).toBeVisible()
    await expect(
      panel.getByRole("link", { name: "Open in Payroll" }),
    ).toHaveCount(0)
    await page.keyboard.press("Escape")
    await page
      .getByRole("combobox", { name: "Sort financial activity" })
      .click()
    await page
      .getByRole("option", { name: "Outstanding amount, highest first" })
      .click()
    await expect.poll(() => query.get("sortBy")).toBe("amount")
    await page.getByRole("combobox", { name: "Reporting period" }).click()
    await page.getByRole("option", { name: "Custom Range" }).click()
    await expect(page.getByLabel("From", { exact: true })).toHaveValue(today)
    await page.getByLabel("To", { exact: true }).fill(today)
    await expect.poll(() => query.get("to")).toBe(today)
    const download = page.waitForEvent("download")
    await page.getByRole("button", { name: "Download CSV" }).click()
    expect((await download).suggestedFilename()).toBe(
      "converyn-cash-planning.csv",
    )
    await page.setViewportSize({ width: 390, height: 844 })
    await expect(table.getByText("PR-2026-00001")).toBeVisible()
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(390)
  })
}

test("Cash Planning hides the route and makes no planning API request without Reports access", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN", {
    account: { adminPageAccess: ["billing-overview:read"] },
  })
  let requested = false
  page.on("request", (request) => {
    if (request.url().includes("/api/billing/reports/cash-planning/"))
      requested = true
  })
  await page.goto(route)
  await expect(
    page.getByRole("link", { name: "Cash Planning", exact: true }),
  ).toHaveCount(0)
  await expect(
    page.getByRole("heading", { name: "Cash Planning", exact: true }),
  ).toHaveCount(0)
  expect(requested).toBe(false)
})
