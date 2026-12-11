import { expect, test } from "@playwright/test"
import { configureRegressionTest, restoreSession } from "./regression-support"

configureRegressionTest()
test.setTimeout(120_000)

for (const currency of ["PHP", "USD"]) {
  test(`admin enters an itemized ${currency} invoice with a discount and tax`, async ({
    page,
  }) => {
    await restoreSession(page, "ADMIN")
    await page.route("**/api/billing/invoices**", async (route) => {
      if (route.request().method() === "POST") {
        const input = route.request().postDataJSON()
        expect(input.items).toEqual([
          { description: "Design", quantity: 2, unitPrice: "100.00" },
        ])
        expect(input.discount).toBe("10.00")
        expect(input.taxRate).toBe("12")
        await route.fulfill({ json: { invoice: { id: "new" } } })
      } else
        await route.fulfill({
          json: { rows: [], page: 1, pageSize: 10, total: 0 },
        })
    })
    await page.route("**/api/billing/requests**", (route) =>
      route.fulfill({
        json: {
          rows: [
            {
              id: "request-1",
              title: "Brand",
              referenceNumber: "REQ-1",
              currency,
              client: { fullName: "Client", email: "client@example.test" },
              project: null,
              workflow: null,
            },
          ],
          pageSize: 10,
          total: 1,
        },
      }),
    )
    await page.route("**/api/billing/settings", (route) =>
      route.fulfill({
        json: { configuration: { defaultTerms: "", defaultDueDays: 30 } },
      }),
    )
    await page.goto("/billing-finance/management/invoices")
    await page.getByRole("button", { name: "Create invoice" }).click()
    await page.getByRole("combobox", { name: "Service request" }).click()
    await page.getByRole("option", { name: /Client.*REQ-1/ }).click()
    await page.getByLabel("Description", { exact: true }).fill("Services")
    await page.getByLabel("Item 1 description").fill("Design")
    await page.getByLabel("Quantity", { exact: true }).fill("2")
    await page.getByLabel(`Unit price (${currency})`).fill("100")
    await page.getByLabel(`Discount (${currency})`).fill("10")
    await page.getByLabel("Tax rate (%)").fill("12")
    await expect(
      page.getByText(`Total ${currency === "PHP" ? "₱" : "USD "}212.80`, {
        exact: false,
      }),
    ).toBeVisible()
    await page.getByLabel("Issue date").fill("2026-11-01")
    await page.locator("#draft-due").fill("2026-12-01")
    const response = page.waitForResponse(
      (value) =>
        value.url().includes("/api/billing/invoices") &&
        value.request().method() === "POST",
    )
    await page.getByRole("button", { name: "Save draft" }).click()
    expect((await response).status()).toBe(200)
  })
}
