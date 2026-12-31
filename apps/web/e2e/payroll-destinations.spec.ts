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
    name: "Payout destination management",
  })
  await section
    .getByRole("button", { name: "View destination for Synthetic Employee" })
    .click()
  const details = page.getByRole("dialog", {
    name: "Payout destination details",
  })
  await expect(details.getByText("BPI", { exact: true })).toBeVisible()
  await expect(details.getByText("•••• 0001", { exact: true })).toBeVisible()
  await expect(details.getByRole("button", { name: "Approve" })).toHaveCount(0)
  await expect(details.getByRole("button", { name: "Reject" })).toHaveCount(0)
})

test("destination directory filters employees, status and payout method", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  await page.route("**/api/payroll/disbursements**", (route) =>
    route.fulfill({
      json: {
        destinations: [
          {
            id: "one",
            status: "PENDING",
            channel: "PH_GCASH",
            masked: "9876543210",
            submittedBy: "owner",
            updatedAt: "2026-12-01T12:00:00Z",
            employee: { fullName: "Synthetic One", employeeId: "EMP-001" },
          },
          {
            id: "two",
            status: "APPROVED",
            channel: "PH_BPI",
            masked: "•••• 0001",
            submittedBy: "owner",
            updatedAt: "2026-12-02T12:00:00Z",
            employee: { fullName: "Synthetic Two", employeeId: "EMP-002" },
          },
        ],
      },
    }),
  )
  await page.goto("/module/payroll/disbursements/destinations")
  const table = page.getByRole("table", { name: "Payout destinations" })
  await expect(table.getByText("Synthetic One")).toBeVisible()
  await expect(table.getByText("Synthetic Two")).toBeVisible()
  await expect(table.getByText("•••• 3210")).toBeVisible()
  await expect(table.getByText("9876543210")).toHaveCount(0)
  await page.getByRole("combobox", { name: "Payout method" }).click()
  await page.getByRole("option", { name: "Bank transfer" }).click()
  await expect(table.getByText("Synthetic Two")).toBeVisible()
  await expect(table.getByText("Synthetic One")).toHaveCount(0)
  await page.getByLabel("Search employees").fill("EMP-001")
  await expect(page.getByText("No matching destinations")).toBeVisible()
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
        expect(request.postDataJSON()).toEqual({
          fixture: "GCASH_TEST",
          testReference: "4826",
          holderName: "Test Employee",
        })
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
            testRegistrationAvailable: true,
            destinations: status
              ? [
                  {
                    id: "fixture",
                    status,
                    channel: "PH_GCASH",
                    masked: "•••• 4826",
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
    await page.getByRole("button", { name: "My payment destination" }).click()
    const section = page.getByRole("dialog", { name: "My payment destination" })
    await expect(section).toBeVisible()
    await section.getByRole("button", { name: "Add test destination" }).click()
    const drawer = page.getByRole("dialog", { name: "Add test destination" })
    await drawer
      .getByLabel("Fictional account holder (begin with Test)")
      .fill("Test Employee")
    await drawer.getByLabel("Four-digit fictional test reference").fill("4826")
    await drawer.getByRole("button", { name: "Save test destination" }).click()
    await expect(section.getByText("DRAFT", { exact: true })).toBeVisible()
    await section.getByRole("button", { name: "Submit for approval" }).click()
    await expect(section.getByText("PENDING", { exact: true })).toBeVisible()
    await expect(section.getByText("•••• 4826", { exact: true })).toBeVisible()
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
                channel: "PH_GCASH",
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
      name: "Payout destination management",
    })
    await expect(section.getByText("Synthetic Employee")).toBeVisible()
    await section
      .getByRole("button", { name: "View destination for Synthetic Employee" })
      .click()
    const details = page.getByRole("dialog", {
      name: "Payout destination details",
    })
    await expect(details.getByText("GCash", { exact: true })).toBeVisible()
    await expect(details.getByText("•••• 0001", { exact: true })).toBeVisible()
    await details.getByRole("button", { name: "Approve", exact: true }).click()
    await expect(details.getByText("Approved", { exact: true })).toBeVisible()
  })
}
