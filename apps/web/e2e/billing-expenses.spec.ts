import { expect, test } from "@playwright/test"
import { configureRegressionTest, restoreSession } from "./regression-support"

configureRegressionTest()
test.use({ viewport: { width: 1920, height: 1080 } })

for (const role of ["ADMIN", "SUPERADMIN"] as const) {
  test(`${role} sees filtered expense totals and permitted actions`, async ({
    page,
  }, info) => {
    await restoreSession(page, role)
    const appearance = role === "ADMIN" ? "light" : "dark"
    await page.route("**/api/auth/settings", (route) =>
      route.fulfill({ json: { preferences: { appearance }, sessions: [] } }),
    )
    await page.route(
      "**/api/billing/reports/expense-summary/dashboard?*",
      (route) =>
        route.fulfill({
          json: {
            total: 1,
            page: 1,
            pageSize: 10,
            facets: {},
            metrics: [
              { label: "Total Expenses", value: "12500.00", money: true },
              { label: "Expense Count", value: "1", money: false },
              { label: "Average Expense", value: "12500.00", money: true },
            ],
            chartTitle: "Expenses over time",
            breakdownTitle: "Expenses by category",
            series: ["Expenses", ""],
            aging: [],
            chart: [{ label: "2026-11", first: "12500.00", second: "0.00" }],
            breakdown: [{ label: "Software", value: "12500.00" }],
            columns: ["Expense", "Category", "Expense Date", "Amount"],
            rows: [
              {
                id: "expense-1",
                cells: [
                  "Cloud subscription",
                  "Software",
                  "2026-11-24",
                  "12500.00",
                ],
              },
            ],
          },
        }),
    )
    await page.route("**/api/billing/expense-projects?**", (route) =>
      route.fulfill({
        json: [
          {
            id: "project-1",
            name: "Brand launch",
            label: "Brand launch · Harbor & Co. · REQ-001",
          },
          {
            id: "project-2",
            name: "Brand launch",
            label: "Brand launch · Cedar Home · REQ-002",
          },
        ],
      }),
    )
    let receiptUnavailable = role === "ADMIN"
    await page.route("**/api/billing/expenses/expense-1/receipt", (route) =>
      receiptUnavailable
        ? route.fulfill({ status: 503 })
        : route.fulfill({
            contentType: "application/pdf",
            body: "%PDF-1.4\n%%EOF\n",
          }),
    )
    await page.clock.setFixedTime(new Date("2026-11-27T08:00:00Z"))
    let currentProject = ""
    await page.route("**/api/billing/expenses?**", (route) => {
      const query = new URL(route.request().url()).searchParams
      currentProject = query.get("projectId") ?? ""
      const filtered =
        query.get("category") === "Software" ||
        query.get("projectId") === "project-1"
      const pageNumber = Number(query.get("page"))
      return route.fulfill({
        json: {
          page: pageNumber,
          pageSize: 10,
          rows: [
            {
              id: "expense-1",
              description:
                pageNumber > 1
                  ? "Second-page subscription"
                  : "Cloud subscription",
              category: "Software",
              amount: "1200.00",
              expenseDate: "2026-11-24T00:00:00.000Z",
              project: { id: "project-1", name: "Brand launch" },
              receipt: { name: "receipt.pdf" },
              createdBy: {
                fullName: "Gabriel Tan",
                email: "admin@example.test",
              },
            },
          ],
          total: filtered ? 1 : 11,
          summary: {
            amount: filtered ? "1200.00" : "14850.25",
            topCategory: "Software",
          },
          categories: ["Production", "Software"],
        },
      })
    })
    await page.goto("/billing-finance/expenses")
    const table = page.getByRole("table", { name: "Expenses" })
    const totals = page.getByRole("region", { name: "Expense totals" })
    await expect(totals.getByText("₱14,850.25")).toBeVisible()
    await expect(table.getByText("Project: Brand launch")).toBeVisible()
    await page.getByRole("button", { name: "View receipt.pdf" }).click()
    const preview = page.getByRole("dialog", { name: "Expense receipt" })
    if (receiptUnavailable) {
      await expect(preview.getByRole("alert")).toBeVisible()
      receiptUnavailable = false
      await preview.getByRole("button", { name: "Try again" }).click()
    }
    await expect(preview.getByTitle("Receipt preview")).toHaveAttribute(
      "src",
      /^blob:/,
    )
    const previewUrl = await preview
      .getByTitle("Receipt preview")
      .getAttribute("src")
    const download = page.waitForEvent("download", {
      predicate: (item) => item.url() !== previewUrl,
    })
    await preview.getByRole("button", { name: "Download receipt" }).click()
    expect((await download).suggestedFilename()).toBe("receipt.pdf")
    await page.setViewportSize({ width: 375, height: 850 })
    await expect(
      preview.getByRole("button", { name: "Download receipt" }),
    ).toBeInViewport()
    await page.screenshot({
      path: info.outputPath("expense-receipt-mobile.png"),
    })
    await page.keyboard.press("Escape")
    await expect(
      page.getByRole("button", { name: "View receipt.pdf" }),
    ).toBeFocused()
    await page.setViewportSize({ width: 1920, height: 1080 })
    await expect(table.getByText("₱1,200.00")).toBeVisible()
    await expect(table.getByText("Nov 24, 2026")).toBeVisible()
    await expect(
      table.getByRole("columnheader", { name: "Actions" }),
    ).toHaveCount(role === "ADMIN" ? 1 : 0)
    await expect(page.getByRole("button", { name: "Add Expense" })).toHaveCount(
      role === "ADMIN" ? 1 : 0,
    )
    await page.getByRole("button", { name: "Page 2", exact: true }).click()
    await expect(table.getByText("Second-page subscription")).toBeVisible()
    await expect(totals.getByText("₱14,850.25")).toBeVisible()
    await expect(page.getByRole("searchbox")).toHaveCount(1)
    const projectPicker = page.getByRole("button", {
      name: "Filter expenses by project",
    })
    await expect(projectPicker).toContainText("All projects")
    await projectPicker.press("Enter")
    const projectSearch = page.getByRole("searchbox", {
      name: "Search projects",
    })
    await expect(projectSearch).toBeFocused()
    const lookup = page.waitForRequest((request) => {
      const url = new URL(request.url())
      return (
        url.pathname.endsWith("/expense-projects") &&
        url.searchParams.get("search") === "Brand"
      )
    })
    await projectSearch.fill("Brand")
    await lookup
    expect(currentProject).toBe("")
    await expect(
      page.getByRole("menuitemradio", { name: /Cedar Home/ }),
    ).toBeVisible()
    await page.getByRole("menuitemradio", { name: /Harbor & Co\./ }).click()
    await expect(projectPicker).toContainText("Brand launch")
    await expect(page.getByRole("searchbox")).toHaveCount(1)
    await expect(table.getByText("Cloud subscription")).toBeVisible()
    await page.getByRole("button", { name: "Clear filters" }).click()
    await page.getByRole("combobox", { name: "Expense category" }).click()
    await page.getByRole("option", { name: "Software", exact: true }).click()
    await expect(totals.getByText("₱1,200.00")).toBeVisible()
    await expect(table.getByText("Cloud subscription")).toBeVisible()
    await page.getByRole("button", { name: "Clear filters" }).click()
    await expect(totals.getByText("₱14,850.25")).toBeVisible()
    await page.getByRole("button", { name: "From date" }).click()
    const request = page.waitForRequest(
      (request) =>
        new URL(request.url()).searchParams.get("from") === "2026-11-24",
    )
    await page.locator('button[data-date="2026-11-24"]').click()
    await request
    await page.getByRole("button", { name: "To date" }).click()
    await page.locator('button[data-date="2026-11-23"]').click()
    await expect(
      page.getByText("Choose an end date on or after the start date."),
    ).toBeVisible()
    await page.getByRole("button", { name: "Clear filters" }).click()
    await page.setViewportSize({ width: 390, height: 844 })
    await expect(table.getByText("Cloud subscription")).toBeVisible()
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(390)
    await page.setViewportSize({ width: 1440, height: 960 })
    const sidebar = page.getByRole("complementary", {
      name: "Primary navigation",
    })
    await page.screenshot({
      path: `test-results/phase-5-2/expense-records-${appearance}.png`,
      fullPage: true,
    })
    const expenses = sidebar.getByRole("button", {
      name: "Expenses",
      exact: true,
    })
    await expenses.focus()
    await page.keyboard.press("Enter")
    await expect(expenses).toHaveAttribute("aria-expanded", "false")
    await page.keyboard.press("Enter")
    await expect(expenses).toHaveAttribute("aria-expanded", "true")
    await sidebar
      .getByRole("link", { name: "Expense Overview", exact: true })
      .click()
    await expect(page).toHaveURL(/reports\/expenses\/overview$/)
    await expect(
      page.getByRole("region", { name: "Expense Overview summary" }),
    ).toBeVisible()
    await page.screenshot({
      path: `test-results/phase-5-2/expense-overview-${appearance}.png`,
      fullPage: true,
    })
    await expect(
      sidebar.getByRole("link", { name: "Expense Overview", exact: true }),
    ).toHaveAttribute("aria-current", "page")
    await expect(
      sidebar.getByRole("link", { name: "Expense Records", exact: true }),
    ).not.toHaveAttribute("aria-current", "page")
    await expect(
      page.getByRole("navigation", { name: "Breadcrumb" }),
    ).toContainText("Expenses")
    await page.goBack()
    await expect(
      page.getByRole("heading", {
        name: "Expense Records",
        exact: true,
        level: 1,
      }),
    ).toBeVisible()
    await page.goForward()
    await expect(
      page.getByRole("heading", { name: "Expense Overview", exact: true }),
    ).toBeVisible()
  })
}
