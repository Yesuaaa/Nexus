import { expect, test } from "@playwright/test"
import {
  configureRegressionTest,
  regressionAppearance,
  restoreSession,
} from "../regression-support"

configureRegressionTest()
test.setTimeout(90_000)

const title = "Project Financial Performance"
const sidebarLabel = "Projects"
const root = "/billing-finance/reports/revenue"
const path = root + "/project-financial-performance"
const api = "**/api/billing/reports/project-financial-performance"
const rows = [
  {
    id: "harbor",
    reference: "REQ-HARBOR",
    cells: [
      "Brand Launch",
      "Harbor & Co.",
      "3",
      "180000.00",
      "3",
      "55000.00",
      "USD 30000.00",
    ],
  },
  {
    id: "cedar",
    reference: "REQ-CEDAR",
    cells: ["Brand Launch", "Cedar Home", "1", "90000.00", "1", "2000.00", ""],
  },
  {
    id: "solstice",
    reference: "REQ-SOLSTICE",
    cells: [
      "Venue Campaign",
      "Solstice Events",
      "0",
      "0.00",
      "1",
      "18000.00",
      "",
    ],
  },
  {
    id: "atlas",
    reference: "REQ-ATLAS",
    cells: [
      "Commerce Refresh",
      "Atlas Commerce",
      "1",
      "40000.00",
      "1",
      "55000.00",
      "",
    ],
  },
]
const money = (label: string, value: string, description: string) => ({
  label,
  value,
  money: true,
  description,
})
const dashboard = {
  columns: [
    "Project",
    "Client",
    "Issued Invoices",
    "Project Revenue",
    "Recorded Expenses",
    "Tagged Expense Amount",
    "Revenue in Other Currencies",
  ],
  metrics: [
    money("Project Revenue", "310000.00", "4 of 6 issued invoices attributed"),
    money(
      "Project-Tagged Expenses",
      "130000.00",
      "6 of 9 expense records tagged",
    ),
    {
      label: "Revenue Attribution",
      value: "89.34%",
      money: false,
      description: "Share of issued revenue by amount",
    },
    {
      label: "Expense Attribution",
      value: "87.84%",
      money: false,
      description: "Share of recorded expenses by amount",
    },
  ],
  coverage: {
    invalidRevenue: "0.00",
    invalidInvoiceCount: 0,
    totalRevenue: "347000.00",
    totalExpenses: "148000.00",
  },
  chartTitle: "Revenue and tagged expenses by project",
  breakdownTitle: "Financial attribution coverage",
  series: ["Project revenue", "Project-tagged expenses"],
  breakdown: [
    { label: "Attributed revenue", value: "310000.00" },
    { label: "Unattributed revenue", value: "37000.00" },
    { label: "Project-tagged expenses", value: "130000.00" },
    { label: "Unallocated expenses", value: "18000.00" },
  ],
  aging: [],
  pageSize: 10,
  page: 1,
  facets: { clientId: [{ value: "harbor-client", label: "Harbor & Co." }] },
}

for (const appearance of ["light", "dark"] as const) {
  test(`Project Financial Performance in ${appearance} mode`, async ({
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
    let failure = false
    await page.route(api + "/dashboard?*", (route) => {
      query = new URL(route.request().url()).searchParams
      if (failure)
        return route.fulfill({
          status: 500,
          json: { error: "Project report unavailable" },
        })
      const term = query.get("search")
      const matched = rows.filter(
        ({ cells }) =>
          (!term ||
            cells.join(" ").toLowerCase().includes(term.toLowerCase())) &&
          (!query.get("clientId") || cells[1] === "Harbor & Co."),
      )
      return route.fulfill({
        json: {
          ...dashboard,
          rows: matched,
          total: matched.length,
          chart: matched.map(({ cells }) => ({
            label: cells[0] + " · " + cells[1],
            first: cells[3],
            second: cells[5],
          })),
        },
      })
    })
    await page.route(api + "/projects/harbor?*", (route) =>
      route.fulfill({
        json: {
          name: rows[0].cells[0],
          client: rows[0].cells[1],
          reference: rows[0].reference,
          cells: rows[0].cells,
          workspaceIdentity: "group:harbor-workspace",
          foreignRevenue: [{ currency: "USD", amount: "30000.00" }],
          invoices: [
            {
              id: "invoice-harbor",
              reference: "INV-000002",
              date: "2026-11-01",
              amount: "120000.00",
            },
            {
              id: "invoice-harbor-usd",
              reference: "INV-USD",
              date: "2026-11-05",
              currency: "USD",
              amount: "30000.00",
            },
          ],
          expenses: [
            {
              id: "expense-harbor",
              reference: "QA-EXP",
              date: "2026-11-03",
              amount: "35000.00",
            },
          ],
        },
      }),
    )
    await page.route(api + "/export?*", (route) =>
      route.fulfill({
        contentType: "text/csv",
        headers: {
          "content-disposition":
            'attachment; filename="converyn-project-financial-performance.csv"',
        },
        body: "Project ID,Revenue\nharbor,180000.00\n",
      }),
    )
    await page.goto(root)
    await expect(
      page.getByRole("button", { name: "Revenue", exact: true }),
    ).toHaveAttribute("aria-expanded", "true")
    await page
      .getByRole("complementary", { name: "Primary navigation" })
      .getByRole("link", { name: sidebarLabel, exact: true })
      .click()
    await expect(page).toHaveURL(path)
    await expect(
      page
        .getByRole("complementary", { name: "Primary navigation" })
        .getByRole("link", { name: sidebarLabel, exact: true }),
    ).toHaveAttribute("aria-current", "page")
    await expect(
      page.getByRole("link", { name: "Revenue Overview", exact: true }),
    ).not.toHaveAttribute("aria-current", "page")
    await expect(
      page.getByRole("navigation", { name: "Breadcrumb" }),
    ).toContainText("Revenue")
    await expect(page.locator("body")).toHaveAttribute(
      "data-portal-appearance",
      appearance,
    )
    const table = page.getByRole("table", { name: title + " report" })
    await expect(
      table.getByRole("cell", { name: "Brand Launch", exact: true }),
    ).toHaveCount(2)
    await expect(
      table.getByRole("cell", { name: "USD 30000.00", exact: true }),
    ).toBeVisible()
    await expect(
      table.getByRole("cell", { name: "Venue Campaign", exact: true }),
    ).toBeVisible()
    await expect(
      page.getByRole("region", { name: title + " summary" }),
    ).toContainText("89.34%")
    await page.screenshot({
      path: `test-results/${process.env.PLAYWRIGHT_CHANNEL === "msedge" ? "phase-5-5-4/edge" : process.env.NEXUS_PROJECT_FINANCIAL_QA === "1" ? "phase-5-5-4" : "phase-5-5-3"}/project-financial-performance-${appearance}.png`,
      fullPage: true,
    })
    await page.goBack()
    await expect(page).toHaveURL(root)
    await page.goForward()
    await expect(page).toHaveURL(path)
    await page.getByRole("button", { name: "Reporting basis" }).focus()
    await expect(page.getByRole("tooltip")).toContainText("Labor and overhead")
    await page.getByRole("combobox", { name: "Reporting period" }).click()
    await page.getByRole("option", { name: "All Time" }).click()
    await expect.poll(() => query.get("from")).toBe("")
    await page.getByRole("combobox", { name: "Client" }).click()
    await page
      .getByRole("option", { name: "Harbor & Co.", exact: true })
      .click()
    await expect(
      table.getByRole("cell", { name: "Brand Launch", exact: true }),
    ).toHaveCount(1)
    await page.getByRole("combobox", { name: "Sort project records" }).click()
    await page
      .getByRole("option", { name: "Project revenue, highest first" })
      .click()
    await expect.poll(() => query.get("sortBy")).toBe("revenue")
    await page
      .getByRole("button", {
        name: "Inspect project Brand Launch · Harbor & Co.",
      })
      .click()
    const panel = page.getByRole("dialog", { name: "Brand Launch" })
    await expect(panel.getByText("INV-000002", { exact: true })).toBeVisible()
    await expect(panel.getByText("USD 30,000.00", { exact: true })).toHaveCount(
      2,
    )
    await expect(panel.getByRole("button", { name: "INV-000002" })).toHaveCount(
      0,
    )
    await expect(
      panel.getByRole("link", { name: "View Expense Records" }),
    ).toHaveCount(0)
    await page.keyboard.press("Escape")
    const download = page.waitForEvent("download")
    await page.getByRole("button", { name: "Download CSV" }).click()
    expect((await download).suggestedFilename()).toBe(
      "converyn-project-financial-performance.csv",
    )
    await page.setViewportSize({ width: 390, height: 844 })
    await expect(
      table.getByRole("cell", { name: "Brand Launch", exact: true }),
    ).toBeVisible()
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(390)
    await page
      .getByRole("searchbox", { name: "Search report records" })
      .fill("no match")
    await expect(
      page.getByText("No report records", { exact: true }),
    ).toBeVisible()
    failure = true
    await page
      .getByRole("searchbox", { name: "Search report records" })
      .fill("failure")
    await expect(
      page.getByText("Project report unavailable", { exact: true }),
    ).toBeVisible()
    failure = false
    await page.getByRole("button", { name: "Try again" }).click()
    await expect(
      page.getByText("No report records", { exact: true }),
    ).toBeVisible()
  })
}

test("Project Financial Performance requires Reports access", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN", {
    account: { adminPageAccess: ["billing-overview:read"] },
  })
  let requests = 0
  page.on("request", (request) => {
    if (
      request
        .url()
        .includes("/api/billing/reports/project-financial-performance")
    )
      requests++
  })
  await page.goto(path)
  await expect(
    page.getByRole("heading", { name: title, exact: true }),
  ).toHaveCount(0)
  await expect(
    page
      .getByRole("complementary", { name: "Primary navigation" })
      .getByRole("link", { name: sidebarLabel, exact: true }),
  ).toHaveCount(0)
  expect(requests).toBe(0)
})

test("project report period presets use Manila and retain active filters", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2025-12-31T16:15:00Z"))
  await restoreSession(page, "ADMIN", {
    account: { adminPageAccess: ["billing-reports:read"] },
  })
  let query = new URLSearchParams()
  let release: () => void = () => undefined
  const hold = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(api + "/dashboard?*", async (route) => {
    query = new URL(route.request().url()).searchParams
    await hold
    await route.fulfill({
      json: {
        ...dashboard,
        rows,
        total: rows.length,
        chart: [
          { label: "Brand Launch", first: "180000.00", second: "55000.00" },
        ],
      },
    })
  })
  await page.goto(path)
  await expect(
    page.getByRole("combobox", { name: "Reporting period" }),
  ).toBeVisible()
  await expect(
    page.getByRole("table", { name: title + " report" }),
  ).toHaveCount(0)
  await expect
    .poll(() => [query.get("from"), query.get("to")])
    .toEqual(["2026-01-01", "2026-01-01"])
  release()
  await expect(
    page.getByRole("table", { name: title + " report" }),
  ).toBeVisible()
  await page
    .getByRole("searchbox", { name: "Search report records" })
    .fill("Brand Launch")
  await page.getByRole("combobox", { name: "Client" }).click()
  await page.getByRole("option", { name: "Harbor & Co.", exact: true }).click()
  for (const [label, from, to] of [
    ["Last Month", "2025-12-01", "2025-12-31"],
    ["This Year", "2026-01-01", "2026-01-01"],
    ["All Time", "", ""],
  ]) {
    await page.getByRole("combobox", { name: "Reporting period" }).click()
    await page.getByRole("option", { name: label, exact: true }).click()
    await expect
      .poll(() => [
        query.get("from"),
        query.get("to"),
        query.get("search"),
        query.get("clientId"),
        query.get("page"),
      ])
      .toEqual([from, to, "Brand Launch", "harbor-client", "1"])
  }
  await page.getByRole("combobox", { name: "Reporting period" }).click()
  await page.getByRole("option", { name: "Custom Range", exact: true }).click()
  await page.getByLabel("From", { exact: true }).fill("2025-12-30")
  await page.getByLabel("To", { exact: true }).fill("2026-01-02")
  await expect
    .poll(() => [query.get("from"), query.get("to")])
    .toEqual(["2025-12-30", "2026-01-02"])
  await page.getByLabel("From", { exact: true }).fill("2026-01-03")
  await expect(
    page.getByText("Choose a start and end date in chronological order."),
  ).toBeVisible()
  await expect(page.getByRole("button", { name: "Download CSV" })).toHaveCount(
    0,
  )
})

test("collapsed Reports opens the project report and exposes Overview menu labels", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN", {
    account: { adminPageAccess: ["billing-reports:read"] },
  })
  await page.goto(root)
  const sidebar = page.getByRole("complementary", {
    name: "Primary navigation",
  })
  await sidebar.getByRole("button", { name: "Collapse sidebar" }).click()
  await sidebar
    .getByRole("button", { name: "Reports", exact: true })
    .press("Enter")
  const menu = page.getByRole("menu")
  const expenseOverview = menu.getByRole("menuitem", {
    name: "Expense Overview",
    exact: true,
  })
  const revenueOverview = menu.getByRole("menuitem", {
    name: "Revenue Overview",
    exact: true,
  })
  await expect(expenseOverview).toBeVisible()
  await expect(revenueOverview).toBeVisible()
  await expect(expenseOverview).toHaveText("Expense Overview")
  await expect(revenueOverview).toHaveText("Revenue Overview")
  if (process.env.NEXUS_PROJECT_FINANCIAL_REMEDIATION === "1") {
    await page.screenshot({
      path: `test-results/phase-5-5-4-remediation/collapsed-reports-${regressionAppearance}.png`,
      fullPage: true,
    })
  }
  await menu.getByRole("menuitem", { name: sidebarLabel, exact: true }).click()
  await expect(page).toHaveURL(path)
})
