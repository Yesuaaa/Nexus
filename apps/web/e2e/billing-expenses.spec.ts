import { expect, test } from "@playwright/test"
import { configureRegressionTest, restoreSession } from "./regression-support"

configureRegressionTest()
test.use({ viewport: { width: 1920, height: 1080 } })

for (const role of ["ADMIN", "SUPERADMIN"] as const) {
  test(`${role} sees filtered expense totals and permitted actions`, async ({
    page,
  }) => {
    await restoreSession(page, role)
    await page.clock.setFixedTime(new Date("2026-11-27T08:00:00Z"))
    await page.route("**/api/billing/expenses**", (route) => {
      const query = new URL(route.request().url()).searchParams
      const filtered = query.get("category") === "Software"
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
    await page.getByRole("link", { name: "View Expense Summary" }).click()
    await expect(page).toHaveURL(/reports\/expense-summary$/)
  })
}
