import { expect, test } from "@playwright/test"
import { configureRegressionTest, restoreSession } from "./regression-support"

configureRegressionTest()

for (const appearance of ["light", "dark"] as const) {
  test(`Payroll overview separates latest run from reporting scope in ${appearance} mode`, async ({
    page,
  }) => {
    await restoreSession(page, "SUPERADMIN")
    await page.route("**/api/auth/settings", (route) =>
      route.fulfill({ json: { preferences: { appearance }, sessions: [] } }),
    )
    await page.route("**/api/payroll/reports?**", (route) =>
      route.fulfill({
        json: {
          metrics: [
            { label: "Deductions", value: "10.01", money: true },
            { label: "Employees represented", value: "1" },
          ],
        },
      }),
    )
    await page.route("**/api/payroll/overview?**", (route) => {
      const range = new URL(route.request().url()).searchParams.get("periods")
      const populated = range !== "3"
      const multiple = range === "12"
      return route.fulfill({
        json: {
          currentRun: {
            id: "run-1",
            reference: "PR-SYNTHETIC",
            period: "November 2026",
            periodEnd: "2026-11-30",
            status: "PENDING_APPROVAL",
            calculation: {
              status: "COMPLETE",
              gross: "110.02",
              deductions: "10.01",
              net: "100.01",
              employees: 1,
            },
          },
          scope: {
            periods: populated ? 1 : 0,
            from: populated ? "2026-11-01" : null,
            to: populated ? "2026-11-30" : null,
          },
          approvedNet: populated ? "100.01" : "0.00",
          approvedRuns: populated ? 1 : 0,
          realConfirmedPaid: "0.00",
          pendingApprovals: 1,
          currentExceptions: populated ? 1 : 0,
          trend: populated
            ? [
                ...(multiple
                  ? [
                      {
                        id: "older",
                        period: "October 2026",
                        gross: "120.02",
                        deductions: "10.01",
                        net: "110.01",
                      },
                    ]
                  : []),
                {
                  id: "period-1",
                  period: "November 2026",
                  gross: "110.02",
                  deductions: "10.01",
                  net: "100.01",
                },
              ]
            : [],
          payoutCounts: populated
            ? { SUCCEEDED: 3, PENDING: 1, FAILED: 1, BLOCKED: 2, NO_PAYMENT: 0 }
            : {},
          exceptionCounts: [],
          attention: populated
            ? [
                {
                  id: "exception-1",
                  runId: "run-1",
                  period: "November 2026",
                  category: "RECONCILIATION",
                  status: "CURRENT",
                  item: "FAILED_PAYOUT",
                },
              ]
            : [],
        },
      })
    })
    await page.goto("/module/payroll")
    const current = page.getByRole("region", { name: "Latest payroll run" })
    await expect(
      current.getByText("PR-SYNTHETIC · November 2026"),
    ).toBeVisible()
    await page.getByRole("combobox", { name: "Reporting range" }).click()
    await page
      .getByRole("option", { name: "Latest 12 payroll periods" })
      .click()
    await expect(
      page
        .getByRole("region", { name: "Payroll by period" })
        .getByText("October 2026"),
    ).toBeVisible()
    await expect(current.getByText("Awaiting review")).toBeVisible()
    await expect(current.getByText(/Preliminary calculation/)).toBeVisible()
    await expect(
      current.getByRole("link", { name: "Review approvals" }),
    ).toHaveAttribute("href", "/module/payroll/approvals")
    await expect(
      page
        .getByRole("region", { name: "Disbursement status" })
        .getByText("Simulated confirmed"),
    ).toBeVisible()
    await expect(
      page.getByRole("img", { name: "7 unique payout records" }),
    ).toBeVisible()
    await expect(
      page
        .getByRole("region", { name: "Needs attention" })
        .getByRole("link", { name: "View" }),
    ).toHaveAttribute(
      "href",
      "/module/payroll/reconciliation/exceptions?run=run-1",
    )
    await expect(
      page
        .getByRole("region", { name: "Payroll by period" })
        .getByText("Gross", { exact: true }),
    ).toBeVisible()
    await page.setViewportSize({ width: 390, height: 844 })
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(390)
    await page.getByRole("combobox", { name: "Reporting range" }).click()
    await page.getByRole("option", { name: "Latest 3 payroll periods" }).click()
    await expect(
      page.getByText("No approved payroll data in this range."),
    ).toBeVisible()
    await expect(
      current.getByText("PR-SYNTHETIC · November 2026"),
    ).toBeVisible()
  })
}
