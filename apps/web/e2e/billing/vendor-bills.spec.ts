import { expect, test } from "@playwright/test"
import { configureRegressionTest, restoreSession } from "../regression-support"

configureRegressionTest()
const route = "/billing-finance/management/vendor-bills"
const api = "/api/billing/vendor-bills"
const today = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(
    new Date(),
  )

for (const appearance of ["light", "dark"] as const) {
  test(`Vendor Bills records and reverses a verified payment in ${appearance} mode`, async ({
    page,
  }, info) => {
    await page.setViewportSize({
      width: appearance === "light" ? 1280 : 390,
      height: 850,
    })
    await restoreSession(page, "ADMIN", {
      account: {
        adminPageAccess: [
          "billing-overview:read",
          "billing-vendor-bills:read",
          "billing-vendor-bills:create",
          "billing-vendor-bills:edit",
        ],
      },
    })
    await page.route("**/api/auth/settings", (route) =>
      route.fulfill({ json: { preferences: { appearance }, sessions: [] } }),
    )
    let saved = false
    let paymentBody: Record<string, unknown> | undefined
    let payAttempts = 0
    const bill = {
      id: "bill-browser-fixture",
      reference: "VB-BROWSER",
      vendorName: "Supply House",
      invoiceReference: "INV-001",
      description: "Project supplies",
      category: "Supplies",
      project: null,
      amount: "25000.00",
      paid: "0.00",
      outstanding: "0.00",
      billDate: today(),
      dueDate: null,
      state: "DRAFT",
      status: "Draft",
      planningStatus: null as string | null,
      version: 0,
      document: null,
      payments: [] as {
        id: string
        amount: string
        paidOn: string
        method: string
        reference: string
        evidence: string
        reversal: { reason: string } | null
      }[],
    }
    await page.route("**" + api + "**", async (request) => {
      const pathname = new URL(request.request().url()).pathname
      const method = request.request().method()
      if (pathname === api && method === "GET")
        return request.fulfill({
          json: {
            rows: saved ? [bill] : [],
            total: Number(saved),
            page: 1,
            pageSize: 10,
          },
        })
      if (pathname === api && method === "POST") {
        const input = request.request().postDataJSON()
        expect(input).toMatchObject({
          vendor: bill.vendorName,
          invoiceReference: bill.invoiceReference,
          amount: bill.amount,
          dueDate: "",
        })
        saved = true
        return request.fulfill({ status: 201, json: bill })
      }
      if (pathname.endsWith("/confirm")) {
        Object.assign(bill, {
          state: "OPEN",
          status: "Open",
          planningStatus: "Unscheduled",
          outstanding: bill.amount,
          version: 1,
        })
        return request.fulfill({ json: bill })
      }
      if (pathname.endsWith("/payments") && method === "POST") {
        const input = request.request().postDataJSON()
        payAttempts++
        if (paymentBody) {
          expect(input).toEqual(paymentBody)
          return request.fulfill({
            status: 200,
            json: { bill, paymentId: "payment-one" },
          })
        }
        paymentBody = input
        expect(input).toMatchObject({
          amount: "10000.00",
          method: "Bank transfer",
          reference: "TRANSFER-01",
          verified: true,
          evidence: { name: "payment.pdf" },
        })
        Object.assign(bill, {
          status: "Partially paid",
          paid: "10000.00",
          outstanding: "15000.00",
          version: 2,
          payments: [
            {
              id: "payment-one",
              amount: "10000.00",
              paidOn: today(),
              method: "Bank transfer",
              reference: "TRANSFER-01",
              evidence: "payment.pdf",
              reversal: null,
            },
          ],
        })
        return request.abort("timedout")
      }
      if (pathname.endsWith("/reverse")) {
        expect(request.request().postDataJSON()).toMatchObject({
          version: 2,
          reason: "Incorrect payment record",
        })
        bill.payments[0]!.reversal = { reason: "Incorrect payment record" }
        Object.assign(bill, {
          status: "Open",
          paid: "0.00",
          outstanding: "25000.00",
          version: 3,
        })
        return request.fulfill({ json: bill })
      }
      return request.fulfill({ json: [] })
    })
    await page.goto(route)
    await expect(
      page.getByRole("heading", { name: "Vendor Bills", exact: true }),
    ).toBeVisible()
    if (appearance === "light") {
      const nav = page.getByRole("complementary", {
        name: "Primary navigation",
      })
      await expect(
        nav.getByRole("button", { name: "Management", exact: true }),
      ).toHaveAttribute("aria-expanded", "true")
      await expect(
        nav.getByRole("link", { name: "Vendor Bills", exact: true }),
      ).toHaveAttribute("aria-current", "page")
    }
    await page.getByRole("button", { name: "New vendor bill" }).click()
    await page.getByLabel("Vendor", { exact: true }).fill(bill.vendorName)
    await page
      .getByLabel("Vendor invoice reference")
      .fill(bill.invoiceReference)
    await page.getByLabel("Description", { exact: true }).fill(bill.description)
    await page.getByLabel("Expense category").fill(bill.category)
    await page.getByLabel("Amount (PHP)", { exact: true }).fill(bill.amount)
    await page.getByRole("button", { name: "Save draft" }).click()
    const detail = page.getByRole("dialog", { name: bill.reference })
    await detail.getByRole("button", { name: "Confirm bill" }).click()
    await page
      .getByRole("dialog", { name: "Confirm bill" })
      .getByRole("button", { name: "Confirm bill" })
      .click()
    await detail.getByRole("button", { name: "Record payment" }).click()
    await page.getByLabel("Paid amount (PHP)").fill("10000.00")
    await page.getByLabel("Payment method").fill("Bank transfer")
    await page.getByLabel("Payment reference").fill("TRANSFER-01")
    await page.getByLabel("Supporting evidence").setInputFiles({
      name: "payment.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n%%EOF\n"),
    })
    await page.getByRole("checkbox", { name: /I verified/ }).check()
    await page
      .getByRole("button", { name: "Record payment", exact: true })
      .click()
    await expect(
      page.getByRole("button", { name: "Retry payment" }),
    ).toBeEnabled()
    await page.reload()
    await page.getByRole("button", { name: "View " + bill.reference }).click()
    await detail.getByRole("button", { name: "Record payment" }).click()
    await page.getByRole("button", { name: "Retry payment" }).click()
    await expect(detail.getByText("Partially paid")).toBeVisible()
    await expect(detail.getByText("₱15,000.00")).toBeVisible()
    await expect(page.locator("body")).toHaveAttribute(
      "data-portal-appearance",
      appearance,
    )
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      )
      .toBe(true)
    await page.screenshot({
      path: info.outputPath("vendor-bills-" + appearance + ".png"),
    })
    await detail.getByRole("button", { name: "Reverse payment" }).press("Enter")
    await page
      .getByLabel("Reason", { exact: true })
      .fill("Incorrect payment record")
    await page.getByRole("button", { name: "Reverse payment record" }).click()
    await expect(
      detail.getByText("Reversed: Incorrect payment record"),
    ).toBeVisible()
    expect(payAttempts).toBe(2)
  })
}

test("Vendor Bills is read-only for Superadmin", async ({ page }) => {
  await restoreSession(page, "SUPERADMIN")
  await page.route("**/api/billing/vendor-bills?*", (request) =>
    request.fulfill({ json: { rows: [], total: 0, page: 1, pageSize: 10 } }),
  )
  await page.goto(route)
  await expect(
    page.getByRole("heading", { name: "Vendor Bills", exact: true }),
  ).toBeVisible()
  await expect(
    page.getByRole("button", { name: "New vendor bill" }),
  ).toHaveCount(0)
})
