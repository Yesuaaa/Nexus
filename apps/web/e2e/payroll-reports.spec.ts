import { expect, test } from "@playwright/test"
import { configureRegressionTest, restoreSession } from "./regression-support"

configureRegressionTest()

test("Payroll Reports filters disbursements, preserves detail references and exports the scope", async ({
  page,
}, testInfo) => {
  await restoreSession(page, "ADMIN")
  await page.route("**/api/payroll/reports?**", (route) => {
    const params = new URL(route.request().url()).searchParams
    const kind = params.get("category")
    const payout = kind === "disbursements"
    const reconciliation = kind === "reconciliation"
    const compensation = kind === "compensation"
    const empty = params.get("search") === "missing"
    return route.fulfill({
      json: {
        columns: reconciliation
          ? [
              "Payroll period",
              "Exception",
              "Employee ID / Reference",
              "Detection",
              "Review status",
              "Last observed",
              "Recurrence",
            ]
          : compensation
            ? [
                "Payroll period",
                "Employees",
                "Base compensation",
                "Allowances",
                "Deductions",
                "Net pay",
              ]
            : payout
              ? [
                  "Payroll period",
                  "Employee ID",
                  "Expected net pay",
                  "Payout status",
                  "Confirmation type",
                  "Last attempt",
                ]
              : [
                  "Payroll period",
                  "Approved runs",
                  "Employees",
                  "Gross pay",
                  "Deductions",
                  "Net pay",
                ],
        rows: empty
          ? []
          : [
              {
                id: "row-1",
                targetId: "batch-1",
                cells: reconciliation
                  ? [
                      "November 2026",
                      "Failed payout",
                      "EMP-001",
                      "Current",
                      "Resolved",
                      "",
                      "",
                    ]
                  : compensation
                    ? [
                        "November 2026",
                        "1",
                        "110.02",
                        "0.00",
                        "10.01",
                        "100.01",
                      ]
                    : payout
                      ? [
                          "November 2026",
                          "EMP-001",
                          "100.01",
                          "Simulated confirmed",
                          "Simulated",
                          "",
                        ]
                      : [
                          "November 2026",
                          "1",
                          "1",
                          "110.02",
                          "10.01",
                          "100.01",
                        ],
              },
            ],
        total: empty ? 0 : 1,
        page: 1,
        pageSize: 10,
        metrics: payout
          ? [
              { label: "Real confirmed", value: "0" },
              { label: "Simulated confirmed", value: "1" },
              { label: "Blocked", value: "2" },
            ]
          : reconciliation
            ? [
                { label: "Current discrepancies", value: "1" },
                { label: "Resolved", value: "1" },
              ]
            : [
                { label: "Approved gross", value: "110.02", money: true },
                { label: "Deductions", value: "10.01", money: true },
                { label: "Approved net", value: "100.01", money: true },
              ],
        trend:
          payout || reconciliation
            ? []
            : [
                {
                  id: "period-1",
                  period: "November 2026",
                  gross: "110.02",
                  deductions: "10.01",
                  net: "100.01",
                },
              ],
        scope: { periods: 1, from: "2026-11-01", to: "2026-11-30" },
      },
    })
  })
  await page.route("**/api/payroll/reports/export?**", (route) => {
    const params = new URL(route.request().url()).searchParams
    expect(params.get("category")).toBe("disbursements")
    expect(params.has("page")).toBe(false)
    expect(["csv", "xlsx"]).toContain(params.get("format"))
    return route.fulfill({
      contentType: "text/csv",
      body: "Payroll period,Employee ID\r\nNovember 2026,EMP-001\r\n",
    })
  })
  const initialReport = page.waitForRequest(
    (request) => new URL(request.url()).pathname === "/api/payroll/reports",
  )
  await page.goto("/module/payroll/reports")
  await test.step("PG-038 initial scope", async () => {
    expect(
      Object.fromEntries(new URL((await initialReport).url()).searchParams),
    ).toEqual({
      category: "summary",
      periods: "6",
      through: "",
      search: "",
      status: "",
      page: "1",
    })
  })
  await expect(
    page.getByRole("heading", { name: "Payroll Summary" }),
  ).toBeVisible()
  await expect(
    page.getByRole("table", { name: "Payroll Summary" }).getByText("₱100.01"),
  ).toBeVisible()
  const cutoff = page.getByRole("button", {
    name: "Periods ending by",
    exact: true,
  })
  await cutoff.focus()
  await cutoff.press("Enter")
  const calendar = page.getByRole("dialog", { name: "Choose a date" })
  const day = calendar.locator('[data-calendar-focus="true"]')
  await expect(day).toBeFocused()
  const date = await day.getAttribute("data-date")
  expect(date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  const cutoffRequest = page.waitForRequest(
    (request) => new URL(request.url()).searchParams.get("through") === date,
  )
  await day.press("Enter")
  await cutoffRequest
  const selectedLabel = await cutoff.innerText()
  expect(selectedLabel).not.toBe("Periods ending by")
  for (const tab of [
    "Payroll Summary",
    "Compensation & Deductions",
    "Reconciliation",
  ]) {
    await page.getByRole("combobox", { name: "Report category" }).click()
    await page.getByRole("option", { name: tab, exact: true }).click()
    await expect(
      page.getByRole("table", { name: tab, exact: true }),
    ).toBeVisible()
    await expect(cutoff).toHaveText(selectedLabel)
    if (process.env.NEXUS_REPORT_SCREENSHOTS === "1")
      await page.screenshot({
        path: testInfo.outputPath(tab.replaceAll(/[^a-z]/gi, "-") + ".png"),
      })
  }
  await page.getByRole("combobox", { name: "Report category" }).click()
  await page.getByRole("option", { name: "Disbursements", exact: true }).click()
  await expect(cutoff).toHaveText(selectedLabel)
  const resetCutoff = page.waitForRequest(
    (request) => new URL(request.url()).searchParams.get("through") === "",
  )
  await page.getByRole("button", { name: "Clear cutoff date" }).click()
  await resetCutoff
  await expect(cutoff).toHaveText("Periods ending by")
  const table = page.getByRole("table", { name: "Disbursements" })
  await expect(
    table.getByText("Simulated confirmed", { exact: true }),
  ).toBeVisible()
  await table.getByRole("button", { name: /View report details/ }).click()
  await expect(
    page.getByRole("dialog").getByText("batch-1", { exact: true }),
  ).toBeVisible()
  await page.keyboard.press("Escape")
  if (process.env.NEXUS_REPORT_SCREENSHOTS === "1")
    await page.screenshot({ path: testInfo.outputPath("desktop.png") })
  const download = page.waitForEvent("download")
  const exportReport = page.getByRole("button", { name: "Export Report" })
  await expect(exportReport).toBeEnabled()
  await exportReport.focus()
  await exportReport.press("Enter")
  await expect(
    page.getByRole("menuitem", { name: /Export Excel/ }),
  ).toBeVisible()
  await page.getByRole("menuitem", { name: /Export CSV/ }).click()
  expect((await download).suggestedFilename()).toBe(
    "converyn-payroll-disbursements-latest-6.csv",
  )
  for (const width of [768, 390]) {
    await page.setViewportSize({ width, height: 844 })
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(width)
  }
  if (process.env.NEXUS_REPORT_SCREENSHOTS === "1")
    await page.screenshot({ path: testInfo.outputPath("mobile.png") })
  const excelDownload = page.waitForEvent("download")
  await exportReport.click()
  await page.getByRole("menuitem", { name: /Export Excel/ }).click()
  expect((await excelDownload).suggestedFilename()).toBe(
    "converyn-payroll-disbursements-latest-6.xlsx",
  )
  await cutoff.click()
  await expect(calendar).toBeVisible()
  const box = await calendar.boundingBox()
  expect(box!.x).toBeGreaterThanOrEqual(0)
  expect(box!.x + box!.width).toBeLessThanOrEqual(390)
  const mobileDate = await day.getAttribute("data-date")
  const mobileRequest = page.waitForRequest(
    (request) =>
      new URL(request.url()).searchParams.get("through") === mobileDate,
  )
  await day.click()
  await mobileRequest
  await expect(
    page.getByRole("button", { name: "Clear cutoff date" }),
  ).toBeVisible()
  await page.getByRole("button", { name: "Clear cutoff date" }).click()
  await expect(cutoff).toHaveText("Periods ending by")
  await page.getByRole("searchbox", { name: "Search report" }).fill("missing")
  await expect(page.getByText("No matching payroll records")).toBeVisible()
  await page.getByRole("button", { name: "Reset filters" }).click()
  await expect(table.getByText("EMP-001", { exact: true })).toBeVisible()

  await test.step("PG-038-F001-A002-T002 preserves scoped filter requests", async () => {
    for (const range of [3, 12, 6]) {
      const selected = page.waitForRequest((request) => {
        const url = new URL(request.url())
        return (
          url.pathname === "/api/payroll/reports" &&
          url.searchParams.get("periods") === String(range)
        )
      })
      await page.getByRole("combobox", { name: "Reporting range" }).click()
      await page
        .getByRole("option", {
          name: "Latest " + range + " payroll periods",
          exact: true,
        })
        .click()
      const query = new URL((await selected).url()).searchParams
      expect(Object.fromEntries(query)).toEqual({
        category: "disbursements",
        view: "dashboard",
        periods: String(range),
        through: "",
        search: "",
        status: "",
        page: "1",
      })
      await expect(table.getByText("EMP-001", { exact: true })).toBeVisible()
    }
    await page.clock.setFixedTime(new Date("2072-02-29T03:00:00Z"))
    for (
      let i = 0;
      i < 55 &&
      !(await cutoff.evaluate((node) => node === document.activeElement));
      i++
    )
      await page.keyboard.press("Tab")
    await expect(cutoff).toBeFocused()
    await page.keyboard.press("Enter")
    const leapDay = page
      .getByRole("dialog", { name: "Choose a date" })
      .locator('[data-date="2072-02-29"]')
    await expect(leapDay).toBeFocused()
    const selected = page.waitForRequest(
      (request) =>
        new URL(request.url()).searchParams.get("through") === "2072-02-29",
    )
    await page.keyboard.press("Enter")
    await selected
    const status = page.waitForRequest(
      (request) =>
        new URL(request.url()).searchParams.get("status") === "FAILED",
    )
    await page
      .getByRole("combobox", { name: "Report status", exact: true })
      .click()
    await page.getByRole("option", { name: "Failed", exact: true }).click()
    await status
    const search = page.waitForRequest(
      (request) =>
        new URL(request.url()).searchParams.get("search") === "synthetic",
    )
    await page
      .getByRole("searchbox", { name: "Search report" })
      .fill("synthetic")
    await search
    const category = page.waitForRequest((request) => {
      const params = new URL(request.url()).searchParams
      return (
        params.get("category") === "summary" &&
        params.get("through") === "2072-02-29"
      )
    })
    await page.getByRole("combobox", { name: "Report category" }).click()
    await page
      .getByRole("option", { name: "Payroll Summary", exact: true })
      .click()
    const state = new URL((await category).url()).searchParams
    expect([
      state.get("periods"),
      state.get("page"),
      state.get("status"),
      state.get("search"),
    ]).toEqual(["6", "1", "", "synthetic"])
  })
})

test("Payroll report picker renders deduction components, payout batches and recent matches", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  const fixtures = {
    compensation: {
      columns: ["Component", "Employees", "Withheld", "Share of total"],
      cells: [["Synthetic deduction", "2", "125.00", "100.0%"]],
      heading: "Deductions by component",
      table: "Compensation & Deductions",
      expected: "Synthetic deduction",
    },
    disbursements: {
      columns: [
        "Batch",
        "Payroll period",
        "Employees",
        "Amount",
        "Batch status",
      ],
      cells: [["batch-test", "2026-12", "2", "1000.00", "Draft"]],
      heading: "Payout batches",
      table: "Disbursements",
      expected: "batch-test",
    },
    reconciliation: {
      columns: [
        "Employee",
        "Payroll period",
        "Issue",
        "Expected",
        "Observed",
        "Variance",
        "Status",
      ],
      cells: [
        [
          "Synthetic employee A",
          "2026-12",
          "Failed payout",
          "1000.00",
          "1000.00",
          "",
          "Open",
        ],
        [
          "Synthetic employee B",
          "2026-12",
          "Local simulation",
          "500.00",
          "500.00",
          "0.00",
          "Matched",
        ],
      ],
      heading: "Exceptions and recent matches",
      table: "Reconciliation",
      expected: "Matched",
    },
  }
  await page.route("**/api/payroll/reports?**", (route) => {
    const params = new URL(route.request().url()).searchParams
    const fixture = fixtures[params.get("category") as keyof typeof fixtures]
    if (fixture) expect(params.get("view")).toBe("dashboard")
    return route.fulfill({
      json: {
        columns: fixture?.columns ?? [
          "Payroll period",
          "Approved runs",
          "Employees",
          "Gross pay",
          "Deductions",
          "Net pay",
        ],
        rows:
          fixture?.cells.map((cells, index) => ({
            id: String(index),
            targetId: "record-test",
            cells,
          })) ?? [],
        total: fixture?.cells.length ?? 0,
        pageSize: 10,
        page: 1,
        metrics: [],
        scope: { periods: 1, from: "2026-12-01", to: "2026-12-31" },
        chart: [{ period: "2026-12", amounts: ["125", "0", "0", "0"] }],
        chartSeries:
          fixture === fixtures.compensation ? ["Synthetic deduction"] : [],
      },
    })
  })
  await page.goto("/module/payroll/reports")
  for (const fixture of Object.values(fixtures)) {
    await page.getByRole("combobox", { name: "Report category" }).click()
    await page.getByRole("option", { name: fixture.table, exact: true }).click()
    await expect(
      page.getByRole("heading", { name: fixture.heading }),
    ).toBeVisible()
    const table = page.getByRole("table", { name: fixture.table, exact: true })
    await expect(
      table.getByText(fixture.expected, { exact: true }),
    ).toBeVisible()
    await table
      .getByRole("button", { name: /View report details/ })
      .first()
      .click()
    await expect(
      page.getByRole("dialog", { name: "Report Details" }),
    ).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(
      page.getByRole("dialog", { name: "Report Details" }),
    ).toBeHidden()
  }
})
