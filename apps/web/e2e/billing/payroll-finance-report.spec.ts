import { expect, test } from "@playwright/test"
import { configureRegressionTest, restoreSession } from "../regression-support"

configureRegressionTest()
test.setTimeout(90_000)

const today = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Manila",
}).format(new Date())
const historicalAsOf = new Date(
  new Date(today + "T00:00:00Z").getTime() - 86400000,
)
  .toISOString()
  .slice(0, 10)
const metrics = (asOf: string) => [
  {
    label: "Approved Payroll",
    value: "995200.00",
    description: "Approved net pay by cutoff",
    money: true,
  },
  {
    label: "Confirmed Payouts",
    value: "0.00",
    description: "No confirmed live payouts",
    money: true,
  },
  {
    label: "Outstanding Payroll",
    value: "995200.00",
    description:
      "Unpaid approved payroll as of " +
      new Intl.DateTimeFormat("en-PH", {
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
      }).format(new Date(asOf || today)),
    money: true,
  },
  {
    label: "Payouts Needing Attention",
    value: "1",
    description: "Distinct obligations with current discrepancies",
    money: false,
  },
]

for (const appearance of ["light", "dark"] as const) {
  test(`Finance payroll reporting in ${appearance} mode`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1080 })
    await restoreSession(page, "ADMIN", {
      account: {
        adminPageAccess: ["billing-overview:read", "billing-reports:read"],
      },
    })
    await page.route("**/api/auth/settings", (route) =>
      route.fulfill({ json: { preferences: { appearance }, sessions: [] } }),
    )
    const seen: URL[] = []
    await page.route("**/api/billing/overview/payroll-summary?*", (route) => {
      const url = new URL(route.request().url())
      seen.push(url)
      return route.fulfill({
        json: {
          metrics: metrics(url.searchParams.get("asOf") ?? ""),
          total: 1,
          hasConfirmedPayouts: false,
        },
      })
    })
    await page.route("**/api/billing/reports/payroll/dashboard?*", (route) => {
      const url = new URL(route.request().url())
      seen.push(url)
      const reporting = Object.fromEntries(url.searchParams)
      const cutoff = reporting.to || today
      return route.fulfill({
        json: {
          reporting,
          metrics: metrics(reporting.asOf),
          chartTitle: "Payroll trends",
          breakdownTitle: "Current reconciliation discrepancies",
          series: ["Approved by cutoff", "Confirmed by settlement"],
          aging: [],
          columns: [
            "Payroll Reference",
            "Cutoff Date",
            "Employees",
            "Approved Net Pay",
            "Confirmed Through As-of",
            "Outstanding",
            "Payout Status",
          ],
          rows: [
            {
              id: "example-october-run",
              cells: [
                "PR-2026-00001",
                cutoff,
                "24",
                "995200.00",
                "0.00",
                "995200.00",
                "Needs attention",
              ],
              payroll: {
                revision: 2,
                revisionId: "example-approved-revision",
                cutoffLabel: "Sample payroll cutoff",
                cutoffFrom: cutoff.slice(0, 7) + "-01",
                batchId: "example-batch",
                paymentReferences: [],
                discrepancies: 1,
                simulated: { succeeded: 2, pending: 1, failed: 0 },
                simulatedAmount: "1500.00",
              },
            },
          ],
          chart: [
            { label: cutoff.slice(0, 7), first: "995200.00", second: "0.00" },
          ],
          breakdown: [{ label: "missing payout record", value: "1" }],
          total: 11,
          page: Number(reporting.page),
          pageSize: 10,
        },
      })
    })
    await page.route("**/api/billing/reports/payroll/export?*", (route) => {
      seen.push(new URL(route.request().url()))
      return route.fulfill({
        contentType: "text/csv",
        headers: {
          "Content-Disposition": 'attachment; filename="converyn-payroll.csv"',
        },
        body: '"Payroll Reference","Approved Net Pay"\n"PR-2026-00001","995200.00"',
      })
    })
    await page.goto("/billing-finance/overview")
    await expect(page.locator("body")).toHaveAttribute(
      "data-portal-appearance",
      appearance,
    )
    await expect(
      page.getByRole("heading", { name: "Monthly Payroll" }),
    ).toBeVisible()
    await expect(page.getByText("No confirmed live payouts")).toBeVisible()
    await page.screenshot({
      path: `test-results/phase-5-2/finance-overview-${appearance}.png`,
      fullPage: true,
    })
    await page.getByRole("link", { name: "View payroll report" }).click()
    await expect(
      page.getByRole("heading", { name: "Payroll Report" }),
    ).toBeVisible()
    await expect(
      page.getByRole("link", { name: "Payroll Overview", exact: true }),
    ).toHaveAttribute("aria-current", "page")
    await expect(page.getByText("No confirmed live payouts")).toBeVisible()
    for (const field of ["from", "to", "asOf"])
      expect(seen[1]?.searchParams.get(field)).toBe(
        seen[0]?.searchParams.get(field),
      )
    expect(seen[0]?.searchParams.get("from")).toBe(today.slice(0, 7) + "-01")
    expect(seen[0]?.searchParams.get("asOf")).toBe(today)
    await page.screenshot({
      path: `test-results/phase-5-2/payroll-report-${appearance}.png`,
      fullPage: true,
    })
    await expect(
      page.getByRole("link", { name: "View Payroll Reconciliation" }),
    ).toHaveCount(0)
    await page
      .getByRole("link", { name: "Payroll Records", exact: true })
      .click()
    await page.getByRole("button", { name: /Inspect payroll run/ }).click()
    await expect(
      page.getByRole("dialog", { name: "Payroll run" }),
    ).toBeVisible()
    await expect(page.getByText("₱1,500.00", { exact: true })).toBeVisible()
    await expect(
      page.getByRole("link", { name: "Open in Payroll" }),
    ).toHaveCount(0)
    await page.keyboard.press("Escape")
    await expect(page.getByRole("dialog", { name: "Payroll run" })).toHaveCount(
      0,
    )
    await expect(page.getByLabel("Outstanding as of")).toHaveCount(0)
    await expect(page.getByLabel("From", { exact: true })).toHaveCount(0)
    await page.getByRole("combobox", { name: "Reporting period" }).click()
    await page.getByRole("option", { name: "Custom Range" }).click()
    await page.getByLabel("From", { exact: true }).fill("2026-10-01")
    await page.getByLabel("To", { exact: true }).fill("2026-10-31")
    const basis = page.getByRole("button", { name: "Reporting basis" })
    await basis.focus()
    await page.keyboard.press("Enter")
    await page.getByLabel("Outstanding as of").fill(historicalAsOf)
    await expect
      .poll(() =>
        ["from", "to", "asOf"].map((key) => seen.at(-1)?.searchParams.get(key)),
      )
      .toEqual(["2026-10-01", "2026-10-31", historicalAsOf])
    await page.getByRole("button", { name: "Reset to today" }).click()
    await expect.poll(() => seen.at(-1)?.searchParams.get("asOf")).toBe("")
    await page.keyboard.press("Escape")
    await page.getByRole("combobox", { name: "Reporting period" }).click()
    await page.getByRole("option", { name: "Choose Month" }).click()
    await page.getByLabel("Month", { exact: true }).fill("2026-11")
    await page.getByLabel("Month", { exact: true }).blur()
    await expect(page.getByLabel("Month", { exact: true })).toHaveValue(
      "2026-11",
    )
    await expect
      .poll(() =>
        ["from", "to"].map((key) => seen.at(-1)?.searchParams.get(key)),
      )
      .toEqual(["2026-11-01", "2026-11-30"])
    await page.getByRole("combobox", { name: "Payout status" }).click()
    await page.getByRole("option", { name: "Needs attention" }).click()
    await expect
      .poll(() => seen.at(-1)?.searchParams.get("status"))
      .toBe("Needs attention")
    const approvedHeader = page.getByRole("columnheader", {
      name: "Approved Net Pay",
    })
    await expect(approvedHeader.getByRole("button")).toHaveCount(0)
    await page.getByRole("combobox", { name: "Sort payroll records" }).click()
    await page
      .getByRole("option", { name: "Approved net pay, highest first" })
      .click()
    await expect
      .poll(() => seen.at(-1)?.searchParams.get("sortBy"))
      .toBe("approved")
    await expect(approvedHeader).toHaveAttribute("aria-sort", "descending")
    await page
      .getByRole("searchbox", { name: "Search report records" })
      .fill("october")
    await expect
      .poll(() => seen.at(-1)?.searchParams.get("search"))
      .toBe("october")
    await page.getByRole("button", { name: "Next page" }).click()
    await expect.poll(() => seen.at(-1)?.searchParams.get("page")).toBe("2")
    const download = page.waitForEvent("download")
    await page.getByRole("button", { name: "Download CSV" }).click()
    expect((await download).suggestedFilename()).toBe("converyn-payroll.csv")
    expect(seen.at(-1)?.searchParams.get("search")).toBe("october")
    expect(seen.at(-1)?.searchParams.has("page")).toBe(false)
    await page.setViewportSize({ width: 390, height: 844 })
    await expect(
      page.getByRole("heading", { name: "Payroll Records" }),
    ).toBeVisible()
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(390)
  })
}

test("Finance payroll reporting denies an admin with only Overview access", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN", {
    account: { adminPageAccess: ["billing-overview:read"] },
  })
  const payrollRequests: string[] = []
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname
    if (
      path.startsWith("/api/billing/reports/payroll") ||
      path === "/api/billing/overview/payroll-summary"
    )
      payrollRequests.push(path)
  })
  await page.goto("/billing-finance/overview")
  await expect(
    page.getByRole("heading", { name: "Monthly Expenses" }),
  ).toBeVisible()
  await expect(
    page.getByRole("heading", { name: "Monthly Payroll" }),
  ).toHaveCount(0)
  await page.waitForLoadState("networkidle")
  await page.goto("/billing-finance/reports/payroll")
  await expect(page).not.toHaveURL(/\/reports\/payroll$/)
  expect(payrollRequests).toEqual([])
})

for (const grant of [
  "billing-expenses:read",
  "billing-reports:read",
] as const) {
  test(`Nested Expenses respects ${grant}`, async ({ page }) => {
    const requested: URL[] = []
    await restoreSession(page, "ADMIN", {
      account: { adminPageAccess: [grant] },
    })
    page.on("request", (request) => requested.push(new URL(request.url())))
    await page.goto(
      "/billing-finance/reports/expense-summary?from=2026-10-01&to=2026-10-31&category=Hosting",
    )
    const tab = grant === "billing-reports:read" ? "Overview" : "Records"
    const other = tab === "Overview" ? "Records" : "Overview"
    await expect(page).toHaveURL(
      new RegExp("/reports/expenses/" + tab.toLowerCase() + "\\?"),
    )
    await expect(
      page.getByRole("heading", {
        name: "Expense " + tab,
        exact: true,
        level: 1,
      }),
    ).toBeVisible()
    const sidebar = page.getByRole("complementary", {
      name: "Primary navigation",
    })
    await expect(
      sidebar.getByRole("button", { name: "Expenses", exact: true }),
    ).toHaveAttribute("aria-expanded", "true")
    await expect(
      sidebar.getByRole("link", {
        name: "Expense " + tab,
        exact: true,
      }),
    ).toHaveAttribute("aria-current", "page")
    await expect(
      sidebar.getByRole("link", {
        name: "Expense " + other,
        exact: true,
        includeHidden: true,
      }),
    ).toHaveCount(0)
    const summary = "/api/billing/reports/expense-summary/dashboard"
    if (grant === "billing-reports:read") {
      await expect
        .poll(() =>
          requested
            .find((url) => url.pathname === summary)
            ?.searchParams.get("from"),
        )
        .toBe("2026-10-01")
      expect(
        requested
          .find((url) => url.pathname === summary)
          ?.searchParams.get("category"),
      ).toBe("Hosting")
      await expect(
        page.getByRole("button", { name: "Record expense" }),
      ).toHaveCount(0)
      expect(
        requested.some((url) => url.pathname === "/api/billing/expenses"),
      ).toBe(false)
    } else {
      await expect
        .poll(() =>
          requested.some((url) => url.pathname === "/api/billing/expenses"),
        )
        .toBe(true)
      await expect(
        page.getByRole("link", { name: "View Expense Summary" }),
      ).toHaveCount(0)
      expect(requested.some((url) => url.pathname === summary)).toBe(false)
    }
  })
}

test("Monthly Payroll shows the shared empty state only without payroll activity", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN", {
    account: {
      adminPageAccess: ["billing-overview:read", "billing-reports:read"],
    },
  })
  let total = 0
  let hasConfirmedPayouts = false
  await page.route("**/api/billing/overview/payroll-summary?*", (route) =>
    route.fulfill({
      json: {
        total,
        hasConfirmedPayouts,
        metrics: metrics(today).map((metric) => ({ ...metric, value: "0" })),
      },
    }),
  )
  const empty = page.getByRole("heading", {
    name: "No payroll activity this month",
  })
  await page.goto("/billing-finance/overview")
  await expect(empty).toBeVisible()
  await page.waitForLoadState("networkidle")
  total = 1
  await page.reload()
  await expect(
    page.getByText("Approved Payroll", { exact: true }),
  ).toBeVisible()
  await expect(empty).toHaveCount(0)
  await page.waitForLoadState("networkidle")
  total = 0
  hasConfirmedPayouts = true
  await page.reload()
  await expect(
    page.getByText("Confirmed Payouts", { exact: true }),
  ).toBeVisible()
  await expect(empty).toHaveCount(0)
})

test("Finance links authorized users to existing Payroll Reconciliation", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN", {
    account: {
      adminPageAccess: ["billing-reports:read", "payroll-reconciliation:read"],
      permissions: ["billing:read", "payroll:read"],
    },
  })
  await page.goto("/billing-finance/reports/payroll")
  await page.route("**/api/payroll/runs?*", (route) =>
    route.fulfill({ json: { rows: [], total: 0, page: 1, pageSize: 10 } }),
  )
  await expect(
    page.getByRole("link", { name: "View Payroll Reconciliation" }),
  ).toBeVisible()
  await page.screenshot({
    path: "test-results/phase-5-2/payroll-reconciliation-action.png",
    fullPage: true,
  })
  await page.getByRole("link", { name: "View Payroll Reconciliation" }).click()
  await expect(page).toHaveURL(/\/module\/payroll\/reconciliation$/)
  await expect(
    page.getByRole("navigation", { name: "Breadcrumb" }),
  ).toContainText("Reconciliation")
  await page.goBack()
  await expect(
    page.getByRole("heading", { name: "Payroll Report", exact: true }),
  ).toBeVisible()
})
