import { expect, test } from "@playwright/test"
import { defaultPreferences } from "../src/features/settings/api/settings-api"
import { restoreSession } from "./regression-support"

for (const appearance of ["light", "dark"] as const) {
  test(`premium settings are available to administrators in ${appearance} mode`, async ({
    page,
  }) => {
    await restoreSession(page, "ADMIN")
    await page.route("**/api/auth/settings", (route) =>
      route.fulfill({
        json: {
          preferences: { ...defaultPreferences, appearance },
          sessions: [],
        },
      }),
    )
    await page.route("**/api/payroll/settings", (route) =>
      route.fulfill({ json: { current: null, future: null } }),
    )
    await page.route("**/api/payroll/settings/history", (route) =>
      route.fulfill({ json: { rows: [] } }),
    )
    await page.route("**/api/payroll/settings/premium-policies", (route) =>
      route.fulfill({ json: { current: null, rows: [] } }),
    )
    await page.goto("/module/payroll/settings/overtime-premium")
    await expect(page.locator("body")).toHaveAttribute(
      "data-portal-appearance",
      appearance,
    )
    await expect(
      page.getByRole("heading", { name: "Overtime and pay differentials" }),
    ).toBeVisible()
    await expect(
      page.getByRole("region", { name: "Overtime and pay differential rates" }),
    ).toBeVisible()
    await expect(
      page.getByRole("textbox", {
        name: "Ordinary working day first hours multiplier",
      }),
    ).toBeVisible()
    await expect(
      page.getByRole("button", { name: "Save draft revision" }),
    ).toBeVisible()
    await expect(page.getByText("No active premium policy.")).toBeVisible()
  })
}

test("superadmin sees premium history without editing controls", async ({
  page,
}) => {
  await restoreSession(page, "SUPERADMIN")
  await page.route("**/api/payroll/settings", (route) =>
    route.fulfill({ json: { current: null, future: null } }),
  )
  await page.route("**/api/payroll/settings/history", (route) =>
    route.fulfill({ json: { rows: [] } }),
  )
  await page.route("**/api/payroll/settings/premium-policies", (route) =>
    route.fulfill({ json: { current: null, rows: [] } }),
  )
  await page.goto("/module/payroll/settings/overtime-premium")
  await expect(page.getByText("No active premium policy.")).toBeVisible()
  await expect(
    page.getByRole("button", { name: "Save draft revision" }),
  ).toHaveCount(0)
})

test("an administrator saves a draft and confirms activation", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  await page.route("**/api/payroll/settings", (route) =>
    route.fulfill({ json: { current: null, future: null } }),
  )
  await page.route("**/api/payroll/settings/history", (route) =>
    route.fulfill({ json: { rows: [] } }),
  )
  let policy: Record<string, unknown> | null = null
  await page.route(
    "**/api/payroll/settings/premium-policies**",
    async (route) => {
      const request = route.request()
      const pathname = new URL(request.url()).pathname
      if (request.method() === "GET")
        return route.fulfill({
          json: { current: null, rows: policy ? [policy] : [] },
        })
      if (pathname.endsWith("/premium-policies")) {
        policy = {
          ...request.postDataJSON(),
          id: "synthetic-policy",
          status: "DRAFT",
          createdBy: "admin",
          createdAt: "2026-12-10T00:00:00Z",
          reviewedBy: null,
          reviewedAt: null,
          activatedBy: null,
          activatedAt: null,
        }
        return route.fulfill({ status: 201, json: policy })
      }
      if (pathname.endsWith("/review"))
        policy = {
          ...policy,
          status: "REVIEWED",
          reviewedBy: "admin",
          reviewedAt: "2026-12-10T00:00:00Z",
        }
      if (pathname.endsWith("/activate"))
        policy = {
          ...policy,
          status: "ACTIVE",
          activatedBy: "admin",
          activatedAt: "2026-12-10T00:00:00Z",
        }
      return route.fulfill({ json: policy })
    },
  )
  await page.goto("/module/payroll/settings/overtime-premium")
  await page.getByLabel("Configuration name").fill("Synthetic policy")
  await page.getByLabel("Effective date", { exact: true }).fill("2099-01-01")
  await page
    .getByLabel("Change reason", { exact: true })
    .fill("Synthetic review")
  await page.getByRole("button", { name: "Save draft revision" }).click()
  await expect(
    page.getByText("Synthetic policy", { exact: true }),
  ).toBeVisible()
  await page.getByRole("button", { name: "Review draft" }).click()
  await page.getByRole("button", { name: "Activate", exact: true }).click()
  const dialog = page.getByRole("dialog")
  await expect(dialog).toContainText("Payroll calculations remain unchanged")
  await dialog.getByRole("button", { name: "Activate policy" }).click()
  await expect(page.getByText("Scheduled", { exact: true })).toBeVisible()
})
