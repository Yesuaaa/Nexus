import { expect, test, type Page } from "@playwright/test"
import { restoreSession } from "./regression-support"
import { defaultPreferences } from "../src/features/settings/api/settings-api"

const emptyList = { rows: [], page: 1, pageSize: 10, total: 0 }

test("disbursement navigation redirects legacy links to batches", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  await page.route("**/api/payroll/disbursements**", (route) =>
    route.fulfill({ json: emptyList }),
  )
  await page.route("**/api/payroll/runs?**", (route) =>
    route.fulfill({ json: emptyList }),
  )
  await page.goto("/module/payroll/disbursements?source=legacy")
  await expect(page).toHaveURL(/\/disbursements\/batches\?source=legacy/)
  await expect(
    page.getByRole("heading", { name: "Batches", exact: true }),
  ).toBeVisible()
  await page.getByRole("button", { name: "Disbursements", exact: true }).click()
  await expect(
    page.getByRole("link", { name: "Disbursement Payout Destinations" }),
  ).toBeVisible()
})

async function setAppearance(page: Page, appearance: "light" | "dark") {
  await page.route("**/api/auth/settings", (route) =>
    route.fulfill({
      json: {
        preferences: { ...defaultPreferences, appearance },
        sessions: [],
      },
    }),
  )
}

test("superadmin can inspect destinations without review actions", async ({
  page,
}) => {
  await restoreSession(page, "SUPERADMIN")
  await setAppearance(page, "light")
  await page.route("**/api/payroll/disbursements**", (route) => {
    if (new URL(route.request().url()).pathname.endsWith("/destinations")) {
      return route.fulfill({
        json: {
          destinations: [
            {
              id: "fixture",
              status: "PENDING",
              channel: "PH_BPI",
              masked: "•••• 0001",
              submittedBy: "owner",
              employee: {
                fullName: "Synthetic Employee",
                employeeId: "TEST-1",
              },
            },
          ],
        },
      })
    }
    return route.fulfill({ json: emptyList })
  })
  await page.goto("/module/payroll/disbursements/destinations")
  const section = page.getByRole("region", {
    name: "Payout destination review",
  })
  await section
    .getByRole("button", { name: "View destination for Synthetic Employee" })
    .click()
  const details = page.getByRole("dialog", {
    name: "Payout destination details",
  })
  await expect(details.getByText("BPI · •••• 0001")).toBeVisible()
  await expect(details.getByRole("button", { name: "Approve" })).toHaveCount(0)
  await expect(details.getByRole("button", { name: "Reject" })).toHaveCount(0)
})

for (const appearance of ["light", "dark"] as const) {
  test(`employee can submit a synthetic destination in ${appearance} mode`, async ({
    page,
  }) => {
    await restoreSession(page, "STAFF")
    await setAppearance(page, appearance)
    let status = ""
    await page.route("**/api/staff/my-payroll**", async (route) => {
      const request = route.request()
      const path = new URL(request.url()).pathname
      if (path.endsWith("/destinations") && request.method() === "POST") {
        expect(request.postDataJSON()).toEqual({ fixture: "GCASH_TEST" })
        status = "DRAFT"
        return route.fulfill({ json: { destination: { id: "fixture" } } })
      }
      if (path.endsWith("/submit")) {
        status = "PENDING"
        return route.fulfill({ json: { destination: { id: "fixture" } } })
      }
      if (path.endsWith("/destinations")) {
        return route.fulfill({
          json: {
            destinations: status
              ? [
                  {
                    id: "fixture",
                    status,
                    masked: "•••• 0001",
                    submittedBy: "owner",
                  },
                ]
              : [],
          },
        })
      }
      if (path === "/api/staff/my-payroll") {
        return route.fulfill({
          json: {
            linked: true,
            latestPayslip: null,
            recentRequests: [],
            openConcernCount: 0,
          },
        })
      }
      return route.fulfill({ json: emptyList })
    })
    await page.goto("/my-payroll")
    await expect(page.locator("body")).toHaveAttribute(
      "data-portal-appearance",
      appearance,
    )
    const section = page.getByRole("region", { name: "My payment details" })
    await expect(section).toBeVisible()
    await section.getByRole("button", { name: "Add test destination" }).click()
    await expect(section.getByText("DRAFT", { exact: true })).toBeVisible()
    await section.getByRole("button", { name: "Submit for approval" }).click()
    await expect(section.getByText("PENDING", { exact: true })).toBeVisible()
    await expect(section.getByText("GCash · •••• 0001")).toBeVisible()
  })

  test(`administrator can review a masked destination in ${appearance} mode`, async ({
    page,
  }) => {
    await restoreSession(page, "ADMIN")
    await setAppearance(page, appearance)
    let status = "PENDING"
    await page.route("**/api/payroll/disbursements**", async (route) => {
      const request = route.request()
      const path = new URL(request.url()).pathname
      if (path.endsWith("/decision")) {
        expect(request.postDataJSON()).toEqual({ action: "APPROVE" })
        status = "APPROVED"
        return route.fulfill({ json: { destination: { id: "fixture" } } })
      }
      if (path.endsWith("/destinations")) {
        return route.fulfill({
          json: {
            destinations: [
              {
                id: "fixture",
                status,
                masked: "•••• 0001",
                submittedBy: "owner",
                employee: {
                  fullName: "Synthetic Employee",
                  employeeId: "TEST-1",
                },
              },
            ],
          },
        })
      }
      return route.fulfill({ json: emptyList })
    })
    await page.route("**/api/payroll/settings/preferences", (route) =>
      route.fulfill({ json: {} }),
    )
    await page.route("**/api/payroll/runs?**", (route) =>
      route.fulfill({ json: emptyList }),
    )
    await page.goto("/module/payroll/disbursements/destinations")
    await expect(page.locator("body")).toHaveAttribute(
      "data-portal-appearance",
      appearance,
    )
    const section = page.getByRole("region", {
      name: "Payout destination review",
    })
    await expect(section.getByText("Synthetic Employee")).toBeVisible()
    await section
      .getByRole("button", { name: "View destination for Synthetic Employee" })
      .click()
    const details = page.getByRole("dialog", {
      name: "Payout destination details",
    })
    await expect(details.getByText("GCash · •••• 0001")).toBeVisible()
    await details.getByRole("button", { name: "Approve", exact: true }).click()
    await expect(details.getByText("APPROVED", { exact: true })).toBeVisible()
  })
}
