import { expect, test } from "@playwright/test"
import { configureRegressionTest, restoreSession } from "./regression-support"

configureRegressionTest()
test.use({ viewport: { width: 1920, height: 1080 } })

test("Admin previews and saves billing settings and manages payment labels", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  let configuration = {
    defaultTerms: "Payment is due within 30 days.",
    defaultDueDays: 30,
    invoicePrefix: "INV",
    version: 1,
  }
  let methods: { id: string; label: string }[] = []
  await page.route("**/api/billing/settings", async (route) => {
    if (route.request().method() === "PATCH") {
      configuration = {
        ...route.request().postDataJSON(),
        version: configuration.version + 1,
      }
    }
    await route.fulfill({ json: { configuration, methods } })
  })
  await page.route("**/api/billing/payment-methods**", async (route) => {
    if (route.request().method() === "POST") {
      methods = [
        { id: "method-1", label: route.request().postDataJSON().label },
      ]
    } else {
      methods = []
    }
    await route.fulfill({ json: {} })
  })
  await page.goto("/billing-finance/settings/billing-configuration")
  await expect(page.getByText("Net 30", { exact: true })).toBeVisible()
  const dueDate = page.getByRole("definition").last()
  await expect(dueDate).not.toBeEmpty()
  const previousDueDate = await dueDate.textContent()
  await page.getByLabel("Default due period (days)").fill("0")
  await expect(page.getByText("Due on receipt", { exact: true })).toBeVisible()
  await expect(dueDate).not.toHaveText(previousDueDate!)
  await page.getByRole("button", { name: "Save settings" }).click()
  await expect.poll(() => configuration.defaultDueDays).toBe(0)
  await expect(
    page.getByRole("button", { name: "Save settings" }),
  ).toBeEnabled()

  await page.waitForLoadState("networkidle")
  await page.goto("/billing-finance/settings/invoice-numbering")
  await expect(page.getByText("INV-000001", { exact: true })).toBeVisible()
  await page.getByLabel("Invoice prefix").fill("con")
  await expect(page.getByText("CON-000001", { exact: true })).toBeVisible()
  await page.getByRole("button", { name: "Save numbering" }).click()
  await expect.poll(() => configuration.invoicePrefix).toBe("CON")
  await expect(
    page.getByRole("button", { name: "Save numbering" }),
  ).toBeEnabled()

  await page.waitForLoadState("networkidle")
  await page.goto("/billing-finance/settings/payment-methods")
  await expect(page.getByText("No payment methods configured")).toBeVisible()
  await page.getByRole("button", { name: "Add payment method" }).click()
  await page.getByLabel("Payment method label").fill("Bank Transfer")
  await page.getByRole("button", { name: "Add method", exact: true }).click()
  await page.getByRole("button", { name: "Remove Bank Transfer" }).click()
  await page.getByRole("button", { name: "Remove", exact: true }).click()
  await expect(page.getByText("No payment methods configured")).toBeVisible()
})

test("Superadmin settings remain read-only at desktop and mobile widths", async ({
  page,
}) => {
  await restoreSession(page, "SUPERADMIN")
  await page.route("**/api/billing/settings", (route) =>
    route.fulfill({
      json: {
        configuration: {
          defaultTerms: "",
          defaultDueDays: 30,
          invoicePrefix: "LONGINVOICEPREFIX123",
          version: 1,
        },
        methods: [{ id: "method-1", label: "Bank Transfer" }],
      },
    }),
  )
  for (const path of [
    "billing-configuration",
    "invoice-numbering",
    "payment-methods",
  ]) {
    await page.setViewportSize({ width: 1920, height: 1080 })
    await page.goto(`/billing-finance/settings/${path}`)
    await expect(page.getByText("Read-only access.")).toBeVisible()
    if (path === "billing-configuration") {
      await expect(page.getByText("No default terms configured")).toBeVisible()
      await expect(page.getByText("30 days", { exact: true })).toBeVisible()
    }
    if (path === "invoice-numbering") {
      await expect(
        page.getByText("LONGINVOICEPREFIX123", { exact: true }),
      ).toBeVisible()
    }
    await expect(page.locator("main").locator("input, textarea")).toHaveCount(0)
    await expect(
      page.getByRole("button", {
        name: /save settings|add payment method|remove bank transfer/i,
      }),
    ).toHaveCount(0)
    await page.setViewportSize({ width: 390, height: 844 })
    await expect(page.getByText("Read-only access.")).toBeVisible()
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(390)
  }
})
