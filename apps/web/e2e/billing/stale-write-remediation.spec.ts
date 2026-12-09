import { expect, test, type Page } from "@playwright/test"
import { configureRegressionTest, restoreSession } from "../regression-support"

configureRegressionTest()

for (const appearance of ["light", "dark"] as const) {
  test(`two Admin sessions review fresh invoice and expense data after a stale write in ${appearance}`, async ({
    browser,
    page,
  }, info) => {
    const other = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    })
    const second = await other.newPage()
    await page.setViewportSize(
      appearance === "light"
        ? { width: 1440, height: 900 }
        : { width: 390, height: 844 },
    )
    let invoice = {
      id: "invoice-stale",
      invoiceNumber: "INV-STALE",
      client: { fullName: "Finance QA", email: "client@example.test" },
      request: { title: "Design", status: "IN_PROGRESS" },
      description: "Design work",
      projectId: null,
      status: "DRAFT",
      version: 0,
      issueDate: "2026-12-01",
      dueDate: "2026-12-31",
      total: "100.00",
      collected: "0.00",
      outstanding: "100.00",
      displayStatus: "DRAFT",
      payments: [],
      workflowPayment: null,
    }
    let expense = {
      id: "expense-stale",
      description: "Software license",
      category: "Software",
      amount: "30.00",
      expenseDate: "2026-12-01",
      createdBy: { fullName: "Finance QA", email: "admin@example.test" },
      receipt: { name: "receipt.pdf" },
      version: 0,
    }
    let deleted = false
    const versions: { invoice: number[]; expense: number[] } = {
      invoice: [],
      expense: [],
    }
    const setup = async (actor: Page, id: string) => {
      await restoreSession(actor, "ADMIN", { account: { id } })
      await actor.route("**/api/auth/settings", (route) =>
        route.fulfill({ json: { preferences: { appearance }, sessions: [] } }),
      )
      await actor.route("**/api/billing/invoices**", (route) => {
        const pathname = new URL(route.request().url()).pathname
        if (pathname.endsWith("/issue") || pathname.endsWith("/cancel")) {
          const { version } = route.request().postDataJSON() as {
            version: number
          }
          if (pathname.endsWith("/cancel")) versions.invoice.push(version)
          if (version !== invoice.version)
            return route.fulfill({
              status: 409,
              json: { error: "Invoice changed; refresh and retry" },
            })
          const status = pathname.endsWith("/issue") ? "ISSUED" : "CANCELLED"
          invoice = {
            ...invoice,
            status,
            displayStatus: status,
            version: version + 1,
          }
          return route.fulfill({ json: { invoice } })
        }
        if (pathname.endsWith("/collection-schedule"))
          return route.fulfill({
            json: { expectedCollectionDate: null, version: 0 },
          })
        if (pathname.endsWith("/commencement"))
          return route.fulfill({ json: { payment: null } })
        return route.fulfill({
          json: { rows: [invoice], total: 1, page: 1, pageSize: 10 },
        })
      })
      await actor.route("**/api/billing/expenses**", (route) => {
        const method = route.request().method()
        if (method === "PATCH" || method === "DELETE") {
          const body = route.request().postDataJSON() as {
            version: number
            description: string
          }
          if (method === "DELETE") versions.expense.push(body.version)
          if (body.version !== expense.version)
            return route.fulfill({
              status: 409,
              json: { error: "Expense changed; refresh and retry" },
            })
          if (method === "DELETE") {
            deleted = true
            return route.fulfill({ json: { ok: true } })
          }
          expense = {
            ...expense,
            description: body.description,
            version: expense.version + 1,
          }
          return route.fulfill({ json: { expense } })
        }
        return route.fulfill({
          json: {
            rows: deleted ? [] : [expense],
            total: deleted ? 0 : 1,
            page: 1,
            pageSize: 10,
            summary: {
              amount: deleted ? "0.00" : expense.amount,
              topCategory: expense.category,
            },
            categories: [expense.category],
          },
        })
      })
    }
    try {
      await Promise.all([setup(page, "admin-a"), setup(second, "admin-b")])
      for (const actor of [page, second]) {
        await actor.goto("/billing-finance/management/invoices")
        await actor
          .getByRole("button", { name: "View invoice INV-STALE" })
          .click()
        await actor.waitForLoadState("networkidle")
      }
      await expect(page.locator("body")).toHaveAttribute(
        "data-portal-appearance",
        appearance,
      )
      const cancel = page.getByRole("dialog", { name: "Cancel invoice?" })
      await page
        .getByRole("dialog", { name: "INV-STALE" })
        .getByRole("button", { name: "Cancel invoice" })
        .click()
      await second
        .getByRole("dialog", { name: "INV-STALE" })
        .getByRole("button", { name: "Issue invoice" })
        .click()
      await second
        .getByRole("dialog", { name: "Issue invoice?" })
        .getByRole("button", { name: "Issue invoice" })
        .click()
      await expect.poll(() => invoice.version).toBe(1)
      await expect(
        second.getByRole("dialog", { name: "INV-STALE" }),
      ).toHaveCount(0)
      await cancel.getByRole("button", { name: "Cancel invoice" }).click()
      const panel = page.getByRole("dialog", { name: "INV-STALE" })
      await expect(panel.getByRole("alert")).toContainText("Invoice changed")
      await expect(
        panel.getByRole("button", { name: "Record payment" }),
      ).toBeVisible()
      await page.waitForLoadState("networkidle")
      await page.screenshot({
        path: info.outputPath("invoice-stale-conflict.png"),
      })
      await panel.getByRole("button", { name: "Cancel invoice" }).click()
      const invoiceRefresh = page.waitForResponse(
        (response) =>
          new URL(response.url()).pathname === "/api/billing/invoices" &&
          response.request().method() === "GET",
      )
      const overviewRefresh = page.waitForResponse(
        (response) =>
          new URL(response.url()).pathname === "/api/billing/overview" &&
          response.request().method() === "GET",
      )
      await cancel.getByRole("button", { name: "Cancel invoice" }).click()
      await Promise.all([invoiceRefresh, overviewRefresh])
      await expect.poll(() => invoice.status).toBe("CANCELLED")
      await expect(panel).toHaveCount(0)
      expect(versions.invoice).toEqual([0, 1])

      for (const actor of [page, second]) {
        await actor.waitForLoadState("networkidle")
        await actor.goto("/billing-finance/reports/expenses/records")
      }
      await page
        .getByRole("button", { name: "Delete Software license" })
        .click()
      await second
        .getByRole("button", { name: "Edit Software license" })
        .click()
      await second
        .getByLabel("Description", { exact: true })
        .fill("Updated software license")
      await second.getByRole("button", { name: "Save expense" }).click()
      await expect.poll(() => expense.version).toBe(1)
      const confirm = page.getByRole("dialog", { name: "Delete expense?" })
      await confirm.getByRole("button", { name: "Delete expense" }).click()
      await expect(
        page.getByRole("alert").filter({ hasText: "Expense changed" }),
      ).toBeVisible()
      await expect(
        page.getByRole("button", { name: "View receipt.pdf" }),
      ).toBeVisible()
      await page.screenshot({
        path: info.outputPath("expense-stale-conflict.png"),
      })
      await page
        .getByRole("button", { name: "Delete Updated software license" })
        .click()
      await confirm.getByRole("button", { name: "Delete expense" }).click()
      await expect.poll(() => deleted).toBe(true)
      expect(versions.expense).toEqual([0, 1])
    } finally {
      await other.close()
    }
  })
}
