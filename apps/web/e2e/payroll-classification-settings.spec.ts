import { expect, test } from "@playwright/test"
import { defaultPreferences } from "../src/features/settings/api/settings-api"
import { restoreSession } from "./regression-support"

for (const appearance of ["light", "dark"] as const) {
  test(`classification settings render and save in ${appearance} mode`, async ({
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
    await page.route("**/api/payroll/settings/eligibility", (route) =>
      route.fulfill({
        json: {
          profiles: [],
          employees: [
            {
              id: "employee1",
              employeeId: "SYNTH",
              fullName: "Synthetic Employee",
            },
          ],
          assignments: [],
        },
      }),
    )
    await page.route("**/api/payroll/settings/holidays", (route) =>
      route.fulfill({ json: { revisions: [], coverage: [] } }),
    )
    let saved: unknown
    await page.route(
      "**/api/payroll/settings/eligibility/profiles",
      (route) => {
        saved = route.request().postDataJSON()
        return route.fulfill({ status: 201, json: {} })
      },
    )
    await page.goto("/module/payroll/settings/overtime-premium")
    await expect(page.locator("body")).toHaveAttribute(
      "data-portal-appearance",
      appearance,
    )
    await page.getByRole("tab", { name: "Employee eligibility" }).click()
    await expect(page.getByText("Synthetic Employee · SYNTH")).toBeVisible()
    await expect(
      page.getByText("Review required", { exact: true }),
    ).toBeVisible()
    await page.getByRole("tab", { name: "Holiday calendar" }).click()
    await expect(
      page.getByRole("region", { name: "Holiday calendar" }),
    ).toBeVisible()
    await page.getByRole("tab", { name: "Employee eligibility" }).click()
    await page.getByLabel("Profile name").fill("Synthetic profile")
    await page.getByLabel("Profile change reason").fill("Synthetic review")
    await page.getByRole("button", { name: "Create profile" }).click()
    await expect
      .poll(() => saved)
      .toMatchObject({
        name: "Synthetic profile",
        eligibility: "UNCONFIRMED",
        legallyConfirmed: false,
      })
  })
}
test("superadmin can inspect but cannot edit classification settings", async ({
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
  await page.route("**/api/payroll/settings/eligibility", (route) =>
    route.fulfill({ json: { profiles: [], employees: [], assignments: [] } }),
  )
  await page.route("**/api/payroll/settings/holidays", (route) =>
    route.fulfill({ json: { revisions: [], coverage: [] } }),
  )
  await page.goto("/module/payroll/settings/overtime-premium")
  await page.getByRole("tab", { name: "Employee eligibility" }).click()
  await expect(
    page.getByRole("region", { name: "Employee eligibility" }),
  ).toBeVisible()
  await expect(
    page.getByRole("button", { name: "Create profile" }),
  ).toHaveCount(0)
  await page.getByRole("tab", { name: "Holiday calendar" }).click()
  await expect(
    page.getByRole("region", { name: "Holiday calendar" }),
  ).toBeVisible()
  await expect(page.getByRole("button", { name: "Save holiday" })).toHaveCount(
    0,
  )
})
