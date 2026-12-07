import { expect, test } from "@playwright/test"
import { configureRegressionTest, restoreSession } from "../regression-support"

configureRegressionTest()
const route = "/billing-finance/management/invoices"
const api = "/api/billing/invoices"
const invoice = {
  id: "invoice-collection-browser",
  requestId: "request-browser",
  invoiceNumber: "INV-COLLECTION",
  description: "Design services",
  version: 1,
  status: "ISSUED",
  displayStatus: "PARTIALLY_PAID",
  issueDate: "2026-11-01",
  dueDate: "2026-11-15",
  client: { fullName: "Example Client", email: "qa@example.test" },
  request: { title: "Design project", status: "ACCEPTED", project: null },
  projectId: null,
  total: "50000.00",
  collected: "20000.00",
  outstanding: "30000.00",
  payments: [],
  workflowPayment: null,
}

for (const width of [1280, 390]) {
  for (const appearance of ["light", "dark"] as const) {
    test(`collection scheduling at ${width}px in ${appearance} mode`, async ({
      page,
    }, info) => {
      await page.setViewportSize({ width, height: 850 })
      await restoreSession(page, "ADMIN", {
        account: {
          adminPageAccess: ["billing-invoices:read", "billing-invoices:edit"],
        },
      })
      await page.route("**/api/auth/settings", (route) =>
        route.fulfill({ json: { preferences: { appearance }, sessions: [] } }),
      )
      await page.route("**/api/billing/invoice-clients", (route) =>
        route.fulfill({ json: [] }),
      )
      await page.route("**/api/billing/settings", (route) =>
        route.fulfill({ json: { methods: [] } }),
      )
      let version = 0
      let date: string | null = null
      await page.route("**" + api + "**", async (request) => {
        const path = new URL(request.request().url()).pathname
        if (path === api)
          return request.fulfill({
            json: { rows: [invoice], total: 1, page: 1, pageSize: 10 },
          })
        if (path.endsWith("/commencement"))
          return request.fulfill({ json: { payment: null } })
        if (path.endsWith("/collection-schedule")) {
          if (request.request().method() === "PATCH") {
            const input = request.request().postDataJSON()
            expect(input.version).toBe(version)
            version++
            date = input.expectedCollectionDate
          }
          return request.fulfill({
            json: { expectedCollectionDate: date, version },
          })
        }
        return request.fulfill({ status: 404, json: {} })
      })
      await page.goto(route)
      await page
        .getByRole("button", { name: "View invoice " + invoice.invoiceNumber })
        .click()
      const field = page.getByLabel("Expected collection date", { exact: true })
      const save = page.getByRole("button", { name: "Save date" })
      await expect(field).toBeVisible()
      await field.fill("2099-12-20")
      await save.press("Enter")
      await expect(
        page.getByText("Expected collection date saved."),
      ).toBeVisible()
      await field.fill("2099-12-21")
      await save.click()
      await expect.poll(() => date).toBe("2099-12-21")
      await expect(field).toHaveValue("2099-12-21")
      await expect(
        page.getByText(invoice.dueDate, { exact: true }),
      ).toBeVisible()
      await expect(page.locator("body")).toHaveAttribute(
        "data-portal-appearance",
        appearance,
      )
      await expect
        .poll(() =>
          page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        )
        .toBe(true)
      await field.scrollIntoViewIfNeeded()
      await page.screenshot({
        path: info.outputPath(`collection-${width}-${appearance}.png`),
      })
      await page
        .getByRole("button", { name: "Clear date", exact: true })
        .click()
      const confirm = page.getByRole("dialog", {
        name: "Clear expected collection date?",
      })
      await confirm
        .getByRole("button", { name: "Clear date", exact: true })
        .click()
      await expect(
        page.getByText("Expected collection date cleared."),
      ).toBeVisible()
      await expect(field).toHaveValue("")
      expect(date).toBeNull()
      expect(version).toBe(3)
    })
  }
}
