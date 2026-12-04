import { expect, test } from "@playwright/test"
import { configureRegressionTest, restoreSession } from "./regression-support"

configureRegressionTest()
test.use({ viewport: { width: 1920, height: 1080 } })

test("Admin must review the updated expense before retrying a stale deletion", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  let storedVersion = 0
  let deleted = false
  const submittedVersions: number[] = []
  await page.route("**/api/billing/expenses?**", (route) => {
    const amount = storedVersion === 0 ? "25.50" : "30.00"
    return route.fulfill({
      json: {
        page: 1,
        pageSize: 10,
        total: deleted ? 0 : 1,
        rows: deleted
          ? []
          : [
              {
                id: "expense-1",
                description:
                  storedVersion === 0
                    ? "Cloud subscription"
                    : "Updated subscription",
                amount,
                version: storedVersion,
                expenseDate: "2026-11-24T00:00:00.000Z",
                category: "Software",
                receipt: { name: "updated-receipt.pdf" },
                createdBy: {
                  fullName: "Example Admin",
                  email: "admin@example.test",
                },
              },
            ],
        summary: { amount: deleted ? "0.00" : amount, topCategory: "Software" },
        categories: ["Software"],
      },
    })
  })
  await page.route("**/api/billing/expenses/expense-1", (route) => {
    expect(route.request().method()).toBe("DELETE")
    const { version } = route.request().postDataJSON() as { version: number }
    submittedVersions.push(version)
    if (version !== storedVersion)
      return route.fulfill({
        status: 409,
        json: { error: "Expense changed; refresh and retry" },
      })
    deleted = true
    return route.fulfill({ json: { ok: true } })
  })
  await page.goto("/billing-finance/expenses")
  await page.getByRole("button", { name: "Delete Cloud subscription" }).click()
  storedVersion = 1
  const confirmation = page.getByRole("dialog", {
    name: "Delete expense?",
  })
  await confirmation
    .getByRole("button", { name: "Delete expense", exact: true })
    .click()
  await expect(
    confirmation.getByText("Expense changed; refresh and retry"),
  ).toBeVisible()
  expect(submittedVersions).toEqual([0])
  await confirmation
    .getByRole("button", { name: "Cancel", exact: true })
    .click()
  await expect(
    page.getByRole("button", { name: "View updated-receipt.pdf" }),
  ).toBeVisible()
  await expect(
    page.getByRole("region", { name: "Expense totals" }).getByText("₱30.00"),
  ).toBeVisible()
  await page
    .getByRole("button", { name: "Delete Updated subscription" })
    .click()
  await confirmation
    .getByRole("button", { name: "Delete expense", exact: true })
    .click()
  await expect(confirmation).toHaveCount(0)
  expect(submittedVersions).toEqual([0, 1])
  await expect(
    page.getByText("Updated subscription", { exact: true }),
  ).toHaveCount(0)
})

for (const role of ["ADMIN", "SUPERADMIN"] as const) {
  test(`${role} sees filtered expense totals and permitted actions`, async ({
    page,
  }) => {
    await restoreSession(page, role)
    await page.route("**/api/billing/expense-projects?**", (route) =>
      route.fulfill({ json: [{ id: "project-1", name: "Brand launch" }] }),
    )
    await page.route("**/api/billing/expenses/expense-1/receipt", (route) =>
      route.fulfill({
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
    await expect(preview.getByTitle("Receipt preview")).toHaveAttribute(
      "src",
      /^blob:/,
    )
    const download = page.waitForEvent("download")
    await preview.getByRole("button", { name: "Download receipt" }).click()
    expect((await download).suggestedFilename()).toBe("receipt.pdf")
    await page.keyboard.press("Escape")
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
    await page.getByRole("menuitemradio", { name: "Brand launch" }).click()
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
    await page.getByRole("link", { name: "View Expense Summary" }).click()
    await expect(page).toHaveURL(/reports\/expense-summary$/)
  })
}
