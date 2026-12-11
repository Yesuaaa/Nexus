import { expect, test } from "@playwright/test"
import { day } from "../../src/features/billing/model/format"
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
        page
          .getByRole("dialog", { name: invoice.invoiceNumber })
          .getByText(day(invoice.dueDate), { exact: true }),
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

for (const appearance of ["light", "dark"] as const) {
  test(`read-only invoice summary and PDF overlay fit five widths in ${appearance}`, async ({
    page,
  }, info) => {
    await restoreSession(page, "SUPERADMIN")
    await page.route("**/api/auth/settings", (route) =>
      route.fulfill({ json: { preferences: { appearance }, sessions: [] } }),
    )
    const long = {
      ...invoice,
      invoiceNumber: "INV-" + "81234567".repeat(8),
      client: {
        ...invoice.client,
        fullName: "Example " + "LongClientName".repeat(12),
      },
      total: "1234567890.99",
      outstanding: "0.00",
      displayStatus: "PAID",
    }
    let failure = true
    await page.route("**" + api + "**", (request) => {
      const path = new URL(request.request().url()).pathname
      if (path === api)
        return request.fulfill({
          json: { rows: [long], total: 1, page: 1, pageSize: 10 },
        })
      if (path.endsWith("/collection-schedule"))
        return request.fulfill({
          json: { expectedCollectionDate: null, version: 0 },
        })
      if (path.endsWith("/pdf"))
        return failure
          ? request.fulfill({ status: 503 })
          : request.fulfill({
              headers: {
                "content-type": "application/pdf",
                "content-disposition": 'attachment; filename="fixture.pdf"',
              },
              body: "%PDF-1.4\n%%EOF\n",
            })
      return request.fulfill({ status: 404, json: {} })
    })
    await page.setViewportSize({ width: 1440, height: 860 })
    await page.goto(route)
    const opener = page.getByRole("button", {
      name: "View invoice " + long.invoiceNumber,
    })
    await opener.click()
    const sheet = page.getByRole("dialog", {
      name: long.invoiceNumber,
      exact: true,
    })
    const previewButton = sheet.getByRole("button", { name: "Preview PDF" })
    const dialog = page.getByRole("dialog", { name: "Invoice PDF preview" })
    await expect(sheet.getByText("Paid", { exact: true })).toBeVisible()
    await expect(
      sheet.getByText("₱1,234,567,890.99", { exact: true }),
    ).toBeVisible()
    await expect(sheet.getByText("No payments recorded.")).toBeVisible()
    await expect(
      sheet.getByRole("button", { name: "Record payment" }),
    ).toHaveCount(0)
    await previewButton.click()
    await expect(
      dialog.getByText("Couldn't load the PDF preview."),
    ).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(previewButton).toBeFocused()
    failure = false

    for (const width of [1440, 1024, 768, 375, 320]) {
      await page.setViewportSize({ width, height: 860 })
      await expect
        .poll(() =>
          sheet.evaluate((node) => node.scrollWidth <= node.clientWidth + 1),
        )
        .toBe(true)
      await sheet
        .getByRole("button", { name: "Close panel", exact: true })
        .scrollIntoViewIfNeeded()
      await expect(
        sheet.getByRole("button", { name: "Close panel", exact: true }),
      ).toBeInViewport()
      if (width === 1440 || width === 375)
        await page.screenshot({ path: info.outputPath(`invoice-${width}.png`) })
      await previewButton.click()
      await expect(dialog.locator("iframe")).toHaveAttribute("src", /^blob:/)
      await expect
        .poll(() =>
          dialog.evaluate((node) => {
            const rect = node.getBoundingClientRect()
            return (
              rect.left >= 0 &&
              rect.right <= innerWidth + 1 &&
              node.scrollWidth <= node.clientWidth + 1
            )
          }),
        )
        .toBe(true)
      const download = dialog.getByRole("button", { name: "Download PDF" })
      await expect(download).toBeInViewport()
      if (width === 1440 || width === 375)
        await page.screenshot({ path: info.outputPath(`pdf-${width}.png`) })
      if (width === 320) {
        const received = page.waitForEvent("download")
        await download.click()
        expect((await received).suggestedFilename()).toBe(
          long.invoiceNumber + ".pdf",
        )
      }
      await page.keyboard.press("Escape")
      await expect(previewButton).toBeFocused()
    }
    await page.keyboard.press("Escape")
    await expect(opener).toBeFocused()
  })
}
