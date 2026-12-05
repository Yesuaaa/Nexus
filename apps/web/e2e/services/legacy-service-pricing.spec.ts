import { expect, test } from "@playwright/test"
import {
  configureRegressionTest,
  live,
  restoreSession,
} from "../regression-support"
import type { Service } from "../../src/features/services/api/services-api"

configureRegressionTest()

test("legacy service pricing remains available when editing the package", async ({
  page,
}) => {
  test.skip(live, "Uses a mocked catalog")
  const timestamp = "2026-01-01T00:00:00.000Z"
  const template = {
    id: "legacy-pricing",
    name: "Previous pricing",
    pricingModel: "RECURRING" as const,
    currency: "USD",
    amount: "1500.50",
    billingInterval: "MONTHLY" as const,
    isPublic: false,
    createdAt: timestamp,
    updatedAt: timestamp,
  }
  const service: Service = {
    id: "legacy-service",
    name: "Legacy Service",
    description: "A service using legacy pricing.",
    iconKey: "sparkles",
    imageUrl: null,
    imageAltText: null,
    clientRequirements: [],
    requiresConsultation: false,
    consultationNotes: null,
    keyBenefits: [],
    isActive: true,
    pricingTemplateId: template.id,
    pricingTemplate: template,
    packages: [],
    departments: [
      { id: "dept-1", name: "Engineering", code: "ENG", color: "teal" },
    ],
    createdAt: timestamp,
    updatedAt: timestamp,
  }
  await restoreSession(page, "ADMIN", { initialServices: [service] })
  await page.goto("/services")
  await expect(
    page.getByRole("button", { name: "Pricing Templates" }),
  ).toHaveCount(0)
  await page
    .getByRole("button", { name: "More actions for Legacy Service" })
    .click()
  await page.getByRole("menuitem", { name: "Edit", exact: true }).click()
  const dialog = page.getByRole("dialog", { name: "Edit Service" })
  await dialog
    .getByRole("navigation", { name: "Service form progress" })
    .getByRole("button", { name: "Packages" })
    .click()
  await expect(dialog.getByLabel("Package Name")).toHaveValue(
    "Standard service",
  )
  await expect(dialog.getByLabel("Currency")).toHaveValue("USD")
  await expect(dialog.getByLabel("Amount (USD)")).toHaveValue("1500.50")
  const amount = dialog.getByLabel("Amount (USD)")
  const steppers = amount.locator("..").locator("button")
  await steppers.first().click()
  await expect(amount).toHaveValue("1500.51")
  await steppers.last().click()
  await expect(amount).toHaveValue("1500.5")
  await expect(dialog.getByLabel("Billing Interval")).toContainText("Monthly")
  await expect(dialog.getByLabel("Display pricing publicly")).not.toBeChecked()
  await dialog
    .getByLabel("Included feature 1 for Standard service")
    .fill("Monthly service")
  const updated = page.waitForRequest(
    (request) =>
      request.method() === "PUT" &&
      new URL(request.url()).pathname === "/api/services/legacy-service",
  )
  await dialog.getByRole("button", { name: "Save Changes" }).click()
  expect((await updated).postDataJSON()).toMatchObject({
    pricingTemplateId: null,
    packages: [
      expect.objectContaining({
        pricingModel: "RECURRING",
        currency: "USD",
        amount: 1500.5,
        billingInterval: "MONTHLY",
        isPricingPublic: false,
      }),
    ],
  })
  await expect(dialog).toHaveCount(0)
})
