import { expect, test } from "@playwright/test"
import { restoreSession } from "./regression-support"

for (const theme of ["light", "dark"] as const) {
  test(`reconciliation workspaces preserve the selected run (${theme})`, async ({
    page,
  }) => {
    await restoreSession(page, "ADMIN")
    await page.addInitScript(
      (value) =>
        document.documentElement.classList.toggle("dark", value === "dark"),
      theme,
    )
    await page.route("**/api/payroll/runs?**", (route) =>
      route.fulfill({
        json: {
          rows: [
            {
              id: "run-a",
              reference: "PR-TEST-01",
              status: "APPROVED",
              period: { cutoffLabel: "December" },
              latestCalculation: { revision: 2 },
            },
          ],
          page: 1,
          pageSize: 10,
          total: 1,
        },
      }),
    )
    const amounts = {
      approved: "100.00",
      allocated: "100.00",
      realPaid: "100.00",
      simulatedConfirmed: "0.00",
      providerConfirmed: "100.00",
      pending: "0.00",
      failed: "0.00",
      unresolved: "0.00",
      uncertain: "0.00",
      reversed: "0.00",
    }
    await page.route("**/api/payroll/runs/run-a/reconciliation?**", (route) =>
      route.fulfill({
        json: {
          period: "December",
          revision: 2,
          status: "MATCHED",
          approval: { id: "approval" },
          batch: { id: "batch", status: "PAID" },
          amounts,
          preview: {
            totalEmployees: 27,
            attentionEmployees: 1,
            currentExceptions: 1,
            employees: [],
            exceptions: [],
          },
          employees: {
            rows: [
              {
                payrollItemId: "item",
                employeeName: "Synthetic Person",
                employeeNumber: "EMP-1",
                status: "MATCHED",
                amounts,
                payoutId: "payout",
                attempt: {
                  id: "attempt",
                  source: "XENDIT_TEST",
                  outcome: "SUCCEEDED",
                  providerStatus: "SUCCEEDED",
                  providerId: "provider-1",
                  createdAt: "2026-12-01T00:00:00Z",
                },
                discrepancies: [],
              },
            ],
            total: 1,
            page: 1,
            pageSize: 10,
          },
          exceptions: { rows: [], total: 0, page: 1, pageSize: 10 },
        },
      }),
    )
    await page.route(
      "**/api/payroll/runs/run-a/reconciliation/employees/item/history",
      (route) =>
        route.fulfill({
          json: {
            payout: {
              id: "payout",
              attempt: null,
              xenditPayout: {
                providerId: "provider-1",
                status: "SUCCEEDED",
                attempts: [
                  {
                    id: "attempt",
                    providerId: "provider-1",
                    status: "SUCCEEDED",
                    amount: "100.00",
                    currency: "PHP",
                    failureCode: null,
                    createdAt: "2026-12-01T00:00:00Z",
                    providerUpdatedAt: "2026-12-01T01:00:00Z",
                    events: [
                      {
                        id: "event",
                        event: "payout.succeeded",
                        providerUpdatedAt: "2026-12-01T01:00:00Z",
                        observedAt: "2026-12-01T01:01:00Z",
                      },
                    ],
                  },
                ],
              },
            },
          },
        }),
    )
    await page.goto("/module/payroll/reconciliation?run=run-a")
    await expect(
      page.getByRole("heading", { name: "Reconciliation", exact: true }),
    ).toBeVisible({ timeout: 20000 })
    await expect(
      page.getByText("27 employees · 1 requiring attention"),
    ).toBeVisible()
    await page.getByRole("link", { name: "View Employees →" }).click()
    await expect(page).toHaveURL(/reconciliation\/employees\?run=run-a/)
    await expect(
      page.getByRole("heading", { name: "Employees", exact: true }),
    ).toBeVisible()
    await expect(page.getByLabel("Search approved periods")).toHaveCount(0)
    await page.getByRole("button", { name: "Approved payroll run" }).click()
    const periodSearch = page.waitForRequest(
      (request) =>
        request.url().includes("/api/payroll/runs?") &&
        new URL(request.url()).searchParams.get("search") === "December",
    )
    await page.getByLabel("Search approved payroll runs").fill("December")
    await periodSearch
    const referenceSearch = page.waitForRequest(
      (request) =>
        request.url().includes("/api/payroll/runs?") &&
        new URL(request.url()).searchParams.get("search") === "PR-TEST-01",
    )
    await page.getByLabel("Search approved payroll runs").fill("PR-TEST-01")
    await referenceSearch
    await page.getByLabel("Search approved payroll runs").fill("Revision 2")
    await expect(
      page.getByRole("menuitem", { name: /PR-TEST-01.*Revision 2/ }),
    ).toBeVisible()
    await page.getByRole("menuitem", { name: /PR-TEST-01.*Revision 2/ }).click()
    await expect(page).toHaveURL(/reconciliation\/employees\?run=run-a/)
    await page.getByLabel("Payout status").click()
    await page.getByRole("option", { name: "Succeeded" }).click()
    await page.getByLabel("Payout source").click()
    await page.getByRole("option", { name: "Xendit" }).click()
    await expect(page.getByLabel("Payout status")).toContainText("Succeeded")
    await expect(page.getByLabel("Payout source")).toContainText("Xendit")
    if (theme === "dark") {
      await page.setViewportSize({ width: 390, height: 844 })
      await expect(
        page.getByRole("button", { name: "Approved payroll run" }),
      ).toBeVisible()
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBe(true)
      await page.setViewportSize({ width: 1280, height: 800 })
    }
    await expect(
      page.getByRole("heading", { name: "Total Employees" }),
    ).toHaveCount(0)
    await page.getByLabel("Search employees").fill("Synthetic")
    await expect(page.getByText("Confirmed", { exact: true })).toBeVisible()
    await expect(page.getByText("Simulated Success")).toHaveCount(0)
    await page
      .getByRole("button", { name: "View reconciliation for Synthetic Person" })
      .click()
    await expect(page.getByText("provider-1").first()).toBeVisible()
    await page.getByRole("tab", { name: "Payment History" }).click()
    await expect(page.getByText("Provider webhook history")).toBeVisible()
    await page.getByRole("tab", { name: "Exceptions" }).click()
    await expect(
      page.getByText("No current reconciliation exceptions"),
    ).toBeVisible()
    await page
      .getByRole("button", { name: "Close", exact: true })
      .last()
      .click()
    await expect(page.getByLabel("Search employees")).toHaveValue("Synthetic")
    await page.getByRole("link", { name: "Reconciliation Exceptions" }).click()
    await expect(page).toHaveURL(/reconciliation\/exceptions\?run=run-a/)
    await expect(
      page.getByRole("heading", { name: "Reconciliation Exceptions" }),
    ).toBeVisible()
    await expect(page.getByLabel("Exception category")).toBeVisible()
  })
}

test("revision search finds approved runs on later pages", async ({ page }) => {
  await restoreSession(page, "ADMIN")
  await page.route("**/api/payroll/runs?**", (route) => {
    const current = Number(
      new URL(route.request().url()).searchParams.get("page") ?? "1",
    )
    return route.fulfill({
      json: {
        rows: [
          {
            id: `run-${current}`,
            reference: `PR-TEST-0${current}`,
            status: "APPROVED",
            period: { cutoffLabel: "December" },
            latestCalculation: { revision: current },
          },
        ],
        page: current,
        pageSize: 1,
        total: 2,
      },
    })
  })
  await page.goto("/module/payroll/reconciliation/employees")
  await page.getByRole("button", { name: "Approved payroll run" }).click()
  await page.getByLabel("Search approved payroll runs").fill("Revision 2")
  await expect(
    page.getByRole("menuitem", { name: /PR-TEST-02.*Revision 2/ }),
  ).toBeVisible()
  await page.getByRole("menuitem", { name: /PR-TEST-02.*Revision 2/ }).click()
  await expect(page).toHaveURL(/run=run-2/)
})
