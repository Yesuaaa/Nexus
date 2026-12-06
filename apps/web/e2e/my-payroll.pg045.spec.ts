import {
  expect,
  test,
  type Page,
  type Route,
  type Locator,
} from "@playwright/test"
import { restoreSession } from "./regression-support"
import { defaultPreferences } from "../src/features/settings/api/settings-api"

const prefix = "/api/staff/my-payroll"
const api = "**/api/staff/my-payroll**"
const at = "2026-11-30T10:00:00Z"
const slip = {
  id: "synthetic-slip-one",
  reference: "SYNTHETIC-SLIP",
  employeeName: "Synthetic owner",
  employeeNumber: "SYN-045",
  currency: "PHP",
  gross: "1050.50",
  deductions: "10.50",
  net: "1040.00",
  revision: 1,
  calculationId: "synthetic-calc",
  runId: "synthetic-run",
  generatedAt: at,
  publishedAt: at,
  generatedBy: "PRIVATE-MOCK-ACTOR",
  publishedBy: "PRIVATE-MOCK-ACTOR",
  period: {
    cutoffLabel: "Synthetic November",
    startDate: at,
    endDate: at,
    configuration: { frequency: "MONTHLY" },
  },
  lines: [
    { name: "Base", componentType: "BASE_EARNING", amount: "1000.25" },
    { name: "Withholding tax", componentType: "DEDUCTION", amount: "10.50" },
  ],
}
function concern(id: string, body = "Synthetic concern " + id) {
  return {
    id,
    type: "PAYSLIP_CORRECTION",
    status: "OPEN",
    createdAt: at,
    updatedAt: at,
    resolvedAt: null,
    withdrawnAt: null,
    withdrawnBy: null,
    needsFinancialCorrection: false,
    employee: { fullName: "Synthetic owner", employeeId: "SYN-045" },
    payslip: { id: slip.id, reference: slip.reference },
    messages: [{ id: id + "-original", isAdmin: false, body, createdAt: at }],
    activity: [],
  }
}
const qs = (route: Route) => new URL(route.request().url()).searchParams
const suffix = (route: Route) =>
  new URL(route.request().url()).pathname.slice(prefix.length)
function list<T>(route: Route, rows: T[], total = rows.length) {
  return route.fulfill({
    json: {
      rows,
      total,
      page: Number(qs(route).get("page") ?? 1),
      pageSize: 10,
    },
  })
}
async function defaults(route: Route) {
  const path = suffix(route)
  if (!path)
    return route.fulfill({
      json: {
        linked: true,
        latestPayslip: slip,
        recentRequests: [],
        openConcernCount: 1,
      },
    })
  if (path === "/payslips") return list(route, [slip])
  if (path === "/requests") return list(route, [concern("open")])
  if (path.startsWith("/requests/"))
    return route.fulfill({ json: concern(path.split("/").at(-1)!) })
  if (path.endsWith("/download"))
    return route.fulfill({
      contentType: "application/pdf",
      body: "%PDF-1.4\n% Synthetic only\n",
    })
  return route.fulfill({ status: 404, json: { error: "Unknown fixture path" } })
}
async function open(page: Page, handle = defaults) {
  await restoreSession(page, "STAFF")
  await page.route(api, handle)
  await page.goto("/my-payroll")
}
const concerns = (page: Page) =>
  page.getByRole("table", { name: "Payroll Concerns" })
const payslips = (page: Page) =>
  page.getByRole("table", { name: "My payslips" })
const search = (page: Page) =>
  page.getByRole("searchbox", { name: "Search payroll concerns" })

for (const appearance of ["light", "dark"] as const) {
  test(`My Payroll payslip table alignment in ${appearance} mode`, async ({
    page,
  }) => {
    const longReference = `PS-${"1234567890".repeat(9)}`
    await page.setViewportSize({ width: 1440, height: 900 })
    await restoreSession(page, "STAFF")
    await page.route("**/api/auth/settings", (route) =>
      route.fulfill({
        json: {
          preferences: { ...defaultPreferences, appearance },
          sessions: [],
        },
      }),
    )
    await page.route(api, (route) => {
      if (!suffix(route)) {
        return route.fulfill({
          json: {
            linked: true,
            latestPayslip: {
              ...slip,
              period: { ...slip.period, cutoffLabel: "2026-11" },
              ...(appearance === "dark"
                ? {
                    gross: slip.net,
                    deductions: "0.00",
                    lines: [slip.lines[0]],
                  }
                : {}),
            },
            recentRequests: [
              {
                ...concern("recent"),
                status: appearance === "light" ? "IN_REVIEW" : "OPEN",
              },
            ],
            openConcernCount: 1,
          },
        })
      }
      if (suffix(route) !== "/payslips") return defaults(route)
      return list(
        route,
        [
          qs(route).get("page") === "2"
            ? { ...slip, reference: longReference }
            : slip,
        ],
        11,
      )
    })

    const pageHeader = page.locator("header").filter({
      has: page.locator("#my-payroll-heading"),
    })
    const layoutStyles = (element: Locator) =>
      element.evaluate((node) => {
        const style = getComputedStyle(node)
        return [
          style.paddingInlineStart,
          style.paddingBlockEnd,
          style.borderBottomColor,
          style.borderBottomWidth,
        ]
      })
    const headerRow = (table: Locator) => table.getByRole("row").first()
    await page.goto("/my-payroll")
    await expect(page.locator("body")).toHaveAttribute(
      "data-portal-appearance",
      appearance,
    )
    await expect(pageHeader).toContainText(
      "See your latest net pay, payroll period, and open concerns.",
    )
    await expect(pageHeader.getByRole("heading", { level: 1 })).toHaveText(
      "My Payroll Overview",
    )
    const statement = page.getByRole("region", { name: "November 2026" })
    await expect(
      statement.locator("p").filter({ hasText: /^₱1,040\.00$/ }),
    ).toBeVisible()
    await expect(
      statement.getByText("Published Nov 30, 2026", { exact: true }),
    ).toBeVisible()
    await expect(statement.getByText("Base", { exact: true })).toHaveCSS(
      "font-size",
      "14px",
    )
    await expect(statement.getByText("Gross pay", { exact: true })).toHaveCSS(
      "font-weight",
      "700",
    )
    const meter = statement.getByRole("img", {
      name: /take-home pay and deductions/i,
    })
    if (appearance === "dark") {
      await expect(meter).toHaveCount(0)
      await expect(
        statement.getByText("No deductions this period"),
      ).toBeVisible()
      await expect(
        statement.getByText("None this period", { exact: true }),
      ).toBeVisible()
      await expect(
        statement.getByText("Total deductions", { exact: true }),
      ).toHaveCount(0)
    } else {
      await expect(meter).toBeVisible()
      await expect(statement.getByText("Withholding tax")).toBeVisible()
    }
    for (const name of ["View payslip", "Download PDF"]) {
      const button = statement.getByRole("button", { name, exact: true })
      await expect(button.locator("svg")).toHaveCSS("width", "16px")
      await expect(button).toHaveCSS("column-gap", "8px")
    }
    await expect(
      statement.getByRole("button", { name: "Raise a concern" }),
    ).toHaveCount(0)
    const concernActions = page.getByRole("region", {
      name: "Payroll concern actions",
    })
    await expect(
      concernActions.getByText("1 open payroll concern", { exact: true }),
    ).toBeVisible()
    await expect(
      concernActions.getByText("In review", { exact: true }),
    ).toHaveCount(appearance === "light" ? 1 : 0)
    await expect(
      concernActions.getByRole("button", { name: "Raise a concern" }),
    ).toBeVisible()
    const statusLink = concernActions.getByRole("link", { name: "View status" })
    await expect(statusLink).toHaveAttribute("href", "/my-payroll/concerns")
    await expect(statusLink).toHaveCSS("border-top-width", "0px")
    const headerStyles = await layoutStyles(pageHeader)
    await page.goto("/my-payroll/concerns")
    await expect(pageHeader.getByRole("heading", { level: 1 })).toHaveText(
      "Payroll Concerns",
    )
    await expect(pageHeader).toContainText(
      "Raise a payroll concern and track replies from Payroll.",
    )
    expect(await layoutStyles(pageHeader)).toEqual(headerStyles)
    await expect(
      concerns(page).getByRole("cell", { name: "Open", exact: true }),
    ).toBeVisible()
    const concernHeading = headerRow(concerns(page))
    const concernRow = concerns(page).getByRole("row").last()
    await expect(concernHeading).toHaveCSS("column-gap", "20px")
    await expect(concernRow).toHaveCSS("align-items", "center")
    await expect(
      concernHeading.getByRole("columnheader", { name: "Date created" }),
    ).toHaveCSS("text-align", "center")
    const concernView = concerns(page).getByRole("button", {
      name: "View payroll concern open",
    })
    const concernMenu = concerns(page).getByRole("button", {
      name: "Actions for payroll concern open",
    })
    await expect(concernView.locator("svg.lucide-eye")).toBeVisible()
    const [concernViewBox, concernMenuBox, concernActionsHeader] =
      await Promise.all([
        concernView.boundingBox(),
        concernMenu.boundingBox(),
        concernHeading
          .getByRole("columnheader", { name: "Actions" })
          .boundingBox(),
      ])
    if (!concernViewBox || !concernMenuBox || !concernActionsHeader)
      throw new Error("Expected visible concern actions")
    expect(concernViewBox.y).toBe(concernMenuBox.y)
    expect(
      (concernViewBox.x + concernMenuBox.x + concernMenuBox.width) / 2,
    ).toBeCloseTo(concernActionsHeader.x + concernActionsHeader.width / 2, 0)
    const headerHeight = await concernHeading.evaluate(
      (node) => node.getBoundingClientRect().height,
    )
    const headerBackground = await concernHeading.evaluate(
      (node) => getComputedStyle(node).backgroundColor,
    )
    const concernPadding = await layoutStyles(concernRow)
    const rowHeight = await concernRow.evaluate(
      (node) => node.getBoundingClientRect().height,
    )
    const tableWidth = await concerns(page).evaluate(
      (node) => node.getBoundingClientRect().width,
    )

    await page.goto("/my-payroll/payslips")
    await expect(pageHeader.getByRole("heading", { level: 1 })).toHaveText(
      "My Payslips",
    )
    await expect(pageHeader).toContainText(
      "View your published payslips and download them as PDFs.",
    )
    await expect(page.locator("body")).toHaveAttribute(
      "data-portal-appearance",
      appearance,
    )
    const table = payslips(page)
    await expect(table.getByRole("columnheader")).toHaveText([
      "Payroll period",
      "Reference",
      "Net pay",
      "Publication",
      "Actions",
    ])
    const amount = table.getByRole("cell", { name: "₱1,040.00", exact: true })
    await expect(amount).toHaveCSS("text-align", "right")
    await expect(headerRow(table)).toHaveCSS("column-gap", "20px")
    await expect(table.getByRole("row").last()).toHaveCSS(
      "align-items",
      "center",
    )
    await expect(
      table.getByRole("columnheader", { name: "Publication" }),
    ).toHaveCSS("text-align", "center")
    expect(await layoutStyles(pageHeader)).toEqual(headerStyles)
    await expect(headerRow(table)).toHaveCSS(
      "background-color",
      headerBackground,
    )
    expect(
      await headerRow(table).evaluate(
        (node) => node.getBoundingClientRect().height,
      ),
    ).toBe(headerHeight)
    expect(
      await table
        .getByRole("row")
        .last()
        .evaluate((node) => node.getBoundingClientRect().height),
    ).toBe(rowHeight)
    expect(await layoutStyles(table.getByRole("row").last())).toEqual(
      concernPadding,
    )
    expect(
      await table.evaluate((node) => node.getBoundingClientRect().width),
    ).toBe(tableWidth)

    const view = table.getByRole("button", { name: "View", exact: true })
    const download = table.getByRole("button", {
      name: "Download PDF",
      exact: true,
    })
    await expect(view.locator("svg.lucide-eye")).toBeVisible()
    await expect(download.locator("svg.lucide-download")).toBeVisible()
    const actionHeader = table.getByRole("columnheader", { name: "Actions" })
    const [viewBox, downloadBox, headerBox, rowBox] = await Promise.all([
      view.boundingBox(),
      download.boundingBox(),
      actionHeader.boundingBox(),
      table.getByRole("row").last().boundingBox(),
    ])
    if (!viewBox || !downloadBox || !headerBox || !rowBox) {
      throw new Error("Expected visible payslip action buttons and column")
    }
    expect(viewBox.width).toBe(viewBox.height)
    expect(downloadBox.width).toBe(viewBox.width)
    expect(
      Math.abs(viewBox.y + viewBox.height / 2 - (rowBox.y + rowBox.height / 2)),
    ).toBeLessThanOrEqual(1)
    expect(downloadBox.y).toBe(viewBox.y)
    expect((viewBox.x + downloadBox.x + downloadBox.width) / 2).toBeCloseTo(
      headerBox.x + headerBox.width / 2,
      0,
    )
    const height = await view.evaluate((node) => getComputedStyle(node).height)
    await expect(download).toHaveCSS("height", height)
    await expect(download).toHaveCSS(
      "border-top-color",
      await view.evaluate((node) => getComputedStyle(node).borderTopColor),
    )
    await view.click()
    const panel = page.getByRole("dialog", { name: "Payslip details" })
    await expect(panel).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(panel).toHaveCount(0)
    await expect(view).toBeFocused()
    const [file, response] = await Promise.all([
      page.waitForEvent("download", { timeout: 10_000 }),
      page.waitForResponse(
        (entry) =>
          new URL(entry.url()).pathname ===
          `${prefix}/payslips/${slip.id}/download`,
        { timeout: 10_000 },
      ),
      download.click(),
    ])
    expect(response.ok()).toBe(true)
    expect(file.suggestedFilename()).toBe(`${slip.reference}.pdf`)

    const pagination = page.getByRole("navigation", { name: "Payslip pages" })
    await pagination.getByRole("button", { name: "Next page" }).click()
    await expect(
      pagination.getByRole("button", { name: "Page 2" }),
    ).toHaveAttribute("aria-current", "page")
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 })
      const reference = table.getByRole("cell", { name: longReference })
      await expect(reference).toBeVisible()
      if (width === 390) {
        await expect
          .poll(() => reference.evaluate((node) => node.clientWidth))
          .toBeGreaterThan(120)
      }
      await expect
        .poll(
          () =>
            reference.evaluate((node) => node.scrollWidth - node.clientWidth),
          { message: `Reference remains within its cell at ${width}px` },
        )
        .toBeLessThanOrEqual(0)
      await expect
        .poll(
          () =>
            page.evaluate(
              () => document.documentElement.scrollWidth - innerWidth,
            ),
          { message: `Page does not scroll horizontally at ${width}px` },
        )
        .toBeLessThanOrEqual(0)
    }
  })
}

const payrollTab = (page: Page, name: string) =>
  page.locator("#app-sidebar").getByRole("link", {
    name: `My Payroll ${name}`,
    exact: true,
  })
async function openPayrollSection(page: Page, name: string) {
  const drawer = page.getByRole("button", { name: "Open navigation menu" })
  if (await drawer.isVisible()) await drawer.click()
  const expand = page.getByRole("button", { name: "Expand sidebar" })
  if (await expand.isVisible()) await expand.click()
  const group = page
    .locator("#app-sidebar")
    .getByRole("button", { name: "My Payroll", exact: true })
  await expect(group).toBeVisible()
  if ((await group.getAttribute("aria-expanded")) === "false")
    await group.click()
  await payrollTab(page, name).click()
}
const action = (page: Page, id: string) =>
  page.getByRole("button", { name: "Actions for payroll concern " + id })
const viewConcern = (page: Page, id: string) =>
  page.getByRole("button", { name: "View payroll concern " + id, exact: true })
async function pick(
  page: Page,
  name: string,
  choice: string,
  scope: Page | Locator = page,
) {
  await scope.getByRole("combobox", { name, exact: true }).click()
  await page.getByRole("option", { name: choice, exact: true }).click()
}
async function openConcern(page: Page, id: string) {
  await viewConcern(page, id).click()
  return page.getByRole("dialog", { name: "Concern details" })
}
function latch() {
  let release!: () => void
  const ready = new Promise<void>((resolve) => {
    release = resolve
  })
  return { ready, release }
}

test("Admin can open all personal payroll views in Workforce Compliance", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  await page.route(api, defaults)
  await page.goto("/my-payroll")
  await expect(
    page.getByRole("heading", { name: "My Payroll Overview" }),
  ).toBeVisible()
  await openPayrollSection(page, "History")
  await expect(page).toHaveURL(/\/my-payroll\/payslips$/)
  await expect(payslips(page)).toBeVisible()
  await openPayrollSection(page, "Concerns")
  await expect(page).toHaveURL(/\/my-payroll\/concerns$/)
  await expect(concerns(page)).toBeVisible()
  await openPayrollSection(page, "Overview")
  await expect(page).toHaveURL(/\/my-payroll$/)
})

test("PG-045-T021 staff route admission and linked, empty and independent denied states", async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(120000)
  for (const role of ["USER", "SUPERADMIN", "ANONYMOUS"] as const) {
    const context = await browser.newContext({ baseURL })
    try {
      const candidate = await context.newPage()
      if (role !== "ANONYMOUS") await restoreSession(candidate, role)
      let calls = 0
      await candidate.route(api, (route) => {
        calls++
        return defaults(route)
      })
      await candidate.goto("/my-payroll")
      await expect(candidate).toHaveURL(
        role === "ANONYMOUS"
          ? /\/login$/
          : role === "USER"
            ? /\/dashboard$/
            : /\/module$/,
      )
      expect(calls).toBe(0)
    } finally {
      await context.close()
    }
  }
  const hostileError = '<img src=x data-test="pg045-error-markup">'
  let mode:
    "unlinked" | "empty" | "settled" | "slips" | "summary" | "concerns" =
    "unlinked"
  await open(page, (route) => {
    const path = suffix(route)
    if (
      (mode === "slips" && path === "/payslips") ||
      (mode === "summary" && !path) ||
      (mode === "concerns" && path === "/requests")
    ) {
      return route.fulfill({
        status: 403,
        json: {
          error:
            mode === "concerns" ? hostileError : "Synthetic payroll denied",
        },
      })
    }
    if (mode === "unlinked" || mode === "empty") {
      if (!path)
        return route.fulfill({
          json: {
            linked: mode === "empty",
            latestPayslip: null,
            recentRequests: [],
            openConcernCount: 0,
          },
        })
      return list(route, [])
    }
    return defaults(route)
  })
  await expect(
    page.getByText("Your account has no linked employee record."),
  ).toBeVisible()
  await expect(
    page.getByRole("button", { name: "Raise a concern" }),
  ).toHaveCount(0)
  mode = "empty"
  await page.reload()
  await expect(page.getByText("No payslips available.")).toBeVisible()
  await openPayrollSection(page, "Concerns")
  await expect(page).toHaveURL(/\/my-payroll\/concerns$/)
  await expect(
    page.getByRole("button", { name: "Raise a concern" }),
  ).toBeVisible()
  await page.goBack()
  await expect(payrollTab(page, "Overview")).toHaveAttribute(
    "aria-current",
    "page",
  )
  mode = "summary"
  await page.reload()
  await expect(
    page.getByText("Synthetic payroll denied", { exact: true }),
  ).toBeVisible()
  await openPayrollSection(page, "History")
  await expect(page).toHaveURL(/\/my-payroll\/payslips$/)
  await expect(payrollTab(page, "History")).toHaveAttribute(
    "aria-current",
    "page",
  )
  await expect(
    payslips(page).getByRole("cell", { name: /^(?:Net pay )?₱1,040\.00$/ }),
  ).toBeVisible()
  mode = "slips"
  await page.reload()
  await expect(
    payslips(page).getByText("Synthetic payroll denied", { exact: true }),
  ).toBeVisible()
  await expect(
    payslips(page).getByRole("cell", { name: /^(?:Net pay )?₱1,040\.00$/ }),
  ).toHaveCount(0)
  mode = "settled"
  await payslips(page)
    .getByRole("button", { name: /retry|try again/i })
    .click()
  await expect(
    payslips(page).getByRole("cell", { name: /^(?:Net pay )?₱1,040\.00$/ }),
  ).toBeVisible()
  mode = "concerns"
  await openPayrollSection(page, "Concerns")
  await expect(page).toHaveURL(/\/my-payroll\/concerns$/)
  await page.reload()
  await expect(
    concerns(page).getByText(hostileError, { exact: true }),
  ).toBeVisible()
  await expect(page.locator('[data-test="pg045-error-markup"]')).toHaveCount(0)
  mode = "settled"
  await concerns(page)
    .getByRole("button", { name: /retry|try again/i })
    .click()
  await expect(action(page, "open")).toBeVisible()
  await expect(page.getByText(hostileError, { exact: true })).toHaveCount(0)
  await openPayrollSection(page, "History")
  await payslips(page)
    .getByRole("button", { name: "View", exact: true })
    .click()
  const details = page.getByRole("dialog", { name: "Payslip details" })
  await expect(details).toBeVisible()
  await expect(
    details.getByRole("region", { name: "Pay summary" }),
  ).toContainText("₱1,040.00")
  await expect(
    details.locator("footer").getByRole("button", { name: "Download PDF" }),
  ).toBeVisible()
  await expect(page.getByText("PRIVATE-MOCK-ACTOR")).toHaveCount(0)
  await page.keyboard.press("Escape")
  await expect(details).toHaveCount(0)
  await expect(
    page.getByRole("button", { name: /publish|approve|release payment/i }),
  ).toHaveCount(0)
})

test("PG-045-T022 separates concern filtering and related-slip page recovery", async ({
  page,
}) => {
  const requests: string[] = []
  let failRelated: number | null = null
  let failRequests = false
  let pickerEmpty = false
  let held = false
  const firstPickerPage = latch()
  const releasePickerPage = latch()
  await open(page, async (route) => {
    const path = suffix(route)
    const q = qs(route)
    requests.push(path + "?" + q.toString())
    if (path === "/requests") {
      if (failRequests)
        return route.fulfill({
          status: 500,
          json: { error: "Synthetic concern list unavailable" },
        })
      return list(route, [concern("page-" + q.get("page"))], 11)
    }
    if (path === "/payslips") {
      if (pickerEmpty) return list(route, [])
      if (held && q.get("page") === "1") {
        firstPickerPage.release()
        await releasePickerPage.ready
      }
      if (Number(q.get("page")) === failRelated)
        return route.fulfill({
          status: 500,
          json: {
            error: "Synthetic picker page " + failRelated + " unavailable",
          },
        })
      return list(
        route,
        [
          q.get("page") === "2"
            ? { ...slip, id: "second", reference: "SECOND-SLIP" }
            : slip,
        ],
        11,
      )
    }
    return defaults(route)
  })
  await openPayrollSection(page, "Concerns")
  const nav = page.getByRole("navigation", { name: "Payroll concern pages" })
  await nav.getByRole("button", { name: "Next page" }).click()
  await expect(action(page, "page-2")).toBeVisible()
  await search(page).fill("Synthetic")
  await expect
    .poll(() =>
      requests.some(
        (value) =>
          value.includes("/requests?page=1") &&
          value.includes("search=Synthetic"),
      ),
    )
    .toBe(true)
  await pick(page, "Concern status", "Open")
  await pick(page, "Concern type", "Payslip correction")
  await expect
    .poll(() =>
      requests.some((value) =>
        value.includes("status=OPEN&type=PAYSLIP_CORRECTION"),
      ),
    )
    .toBe(true)
  failRequests = true
  await search(page).fill("Trigger list recovery")
  await expect(
    concerns(page).getByText("Synthetic concern list unavailable", {
      exact: true,
    }),
  ).toBeVisible()
  const observedBeforeRetry = requests.length
  failRequests = false
  await concerns(page)
    .getByRole("button", { name: /retry|try again/i })
    .click()
  await expect(action(page, "page-1")).toBeVisible()
  await expect(
    page.getByRole("button", { name: "Clear filters", exact: true }),
  ).toBeVisible()
  expect(requests.slice(observedBeforeRetry).length).toBeGreaterThan(0)
  expect(
    requests
      .slice(observedBeforeRetry)
      .every((entry) => entry.startsWith("/requests?")),
  ).toBe(true)
  await page.getByRole("button", { name: "Clear filters", exact: true }).click()
  await expect(search(page)).toHaveValue("")
  await expect(
    page.getByRole("combobox", { name: "Concern status" }),
  ).toContainText("All statuses")
  await expect(
    page.getByRole("combobox", { name: "Concern type" }),
  ).toContainText("All types")
  await expect(action(page, "page-1")).toBeVisible()
  failRelated = 1
  await page.getByRole("button", { name: "Raise a concern" }).click()
  const pickerForm = page.getByRole("dialog", { name: "Raise a concern" })
  const beforeNonApplicable = requests.length
  await pick(page, "Concern type", "Missing payslip")
  await expect(
    pickerForm.getByRole("combobox", { name: "Concern type" }),
  ).toHaveText("Missing payslip")
  await expect(
    pickerForm.getByText("Related payslip", { exact: true }),
  ).toHaveCount(0)
  expect(
    requests
      .slice(beforeNonApplicable)
      .every((entry) => !entry.startsWith("/payslips?")),
  ).toBe(true)
  held = true
  try {
    await pick(page, "Concern type", "Payslip correction")
    await firstPickerPage.ready
    await expect(
      pickerForm.getByText(/Loading your published payslips/),
    ).toBeVisible()
  } finally {
    held = false
    releasePickerPage.release()
  }
  await expect(
    page.getByText("Synthetic picker page 1 unavailable", { exact: true }),
  ).toBeVisible()
  await page.getByRole("button", { name: "Cancel", exact: true }).click()
  failRelated = 2
  await page.getByRole("button", { name: "Raise a concern" }).click()
  await pick(page, "Concern type", "Payslip correction")
  await expect(
    page.getByText("Synthetic picker page 2 unavailable", { exact: true }),
  ).toBeVisible()
  await page.getByRole("button", { name: "Cancel", exact: true }).click()
  failRelated = null
  await page.getByRole("button", { name: "Raise a concern" }).click()
  await pick(page, "Concern type", "Payslip correction")
  await page.getByRole("combobox", { name: "Related payslip" }).click()
  await expect(
    page.getByRole("option", { name: /SYNTHETIC-SLIP/ }),
  ).toBeVisible()
  await expect(page.getByRole("option", { name: /SECOND-SLIP/ })).toBeVisible()
  await expect(page.getByRole("option")).toHaveText([
    "No related payslip",
    "Synthetic November \u2014 SYNTHETIC-SLIP",
    "Synthetic November \u2014 SECOND-SLIP",
  ])
  await page.keyboard.press("Escape")
  await pickerForm.getByRole("button", { name: "Cancel", exact: true }).click()
  await openPayrollSection(page, "History")
  await expect(
    payslips(page).getByRole("cell", { name: /SYNTHETIC-SLIP/ }),
  ).toBeVisible()
  const beforeSlipPage = requests.length
  await page
    .getByRole("navigation", { name: "Payslip pages" })
    .getByRole("button", { name: "Next page" })
    .click()
  await expect(
    payslips(page).getByRole("cell", { name: /^(?:Reference )?SECOND-SLIP$/ }),
  ).toBeVisible()
  expect(requests.slice(beforeSlipPage)).toEqual([
    "/payslips?page=2&search=&status=",
  ])
  await openPayrollSection(page, "Concerns")
  await expect(action(page, "page-1")).toBeVisible()
  pickerEmpty = true
  await page.getByRole("button", { name: "Raise a concern" }).click()
  await pick(page, "Concern type", "Payslip correction")
  await expect(
    pickerForm.getByRole("heading", { name: "No published payslips" }),
  ).toBeVisible()
  await expect(
    pickerForm.getByRole("combobox", { name: "Related payslip" }),
  ).toHaveCount(0)
})

test("PG-045-T023 observes actual cancellation and positive obsolete delivery separately", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const started = latch(),
    release = latch(),
    obsolete = latch(),
    oldStarted = latch(),
    navigationStarted = latch(),
    navigationRelease = latch(),
    detailStarted = latch(),
    detailRelease = latch()
  let holdDetail = false
  await page.addInitScript(() => {
    const real = window.fetch.bind(window)
    window.fetch = async (input, init) => {
      const url = String(input)
      if (url.includes("search=obsolete")) {
        const response = await real(input, { ...init, signal: null })
        const body = await response.clone().json()
        document.documentElement.dataset.pg045Delivered = body.rows[0].id
        return response
      }
      try {
        return await real(input, init)
      } catch (error) {
        if (
          init?.signal?.aborted &&
          error instanceof DOMException &&
          error.name === "AbortError"
        ) {
          if (url.includes("search=abort"))
            document.documentElement.dataset.pg045Aborted = "yes"
          if (url.endsWith("/requests/newer"))
            document.documentElement.dataset.pg045DetailAborted = "yes"
          if (url.includes("search=navigation"))
            sessionStorage.setItem("pg045-navigation-aborted", "yes")
        }
        throw error
      }
    }
  })
  await open(page, async (route) => {
    if (suffix(route) === "/requests/newer" && holdDetail) {
      detailStarted.release()
      await detailRelease.ready
    }
    if (suffix(route) !== "/requests") return defaults(route)
    const q = qs(route).get("search")
    if (q === "abort") {
      started.release()
      await release.ready
    }
    if (q === "navigation") {
      navigationStarted.release()
      await navigationRelease.ready
    }
    if (q === "obsolete") {
      oldStarted.release()
      await obsolete.ready
    }
    return list(route, [concern(q || "initial")])
  })
  await openPayrollSection(page, "Concerns")
  try {
    await search(page).fill("abort")
    await started.ready
    await search(page).fill("current")
    await expect(action(page, "current")).toBeVisible()
    await expect(page.locator("html")).toHaveAttribute(
      "data-pg045-aborted",
      "yes",
    )
    release.release()
    await search(page).fill("obsolete")
    await oldStarted.ready
    await search(page).fill("newer")
    await expect(action(page, "newer")).toBeVisible()
    obsolete.release()
    await expect(page.locator("html")).toHaveAttribute(
      "data-pg045-delivered",
      "obsolete",
    )
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    )
    await expect(action(page, "obsolete")).toHaveCount(0)
    await expect(action(page, "newer")).toBeVisible()
    const drawer = await openConcern(page, "newer")
    await expect(
      drawer.getByText("Synthetic concern newer", { exact: true }),
    ).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(drawer).toHaveCount(0)
    holdDetail = true
    const pendingDrawer = await openConcern(page, "newer")
    await detailStarted.ready
    await page.keyboard.press("Escape")
    await expect(pendingDrawer).toHaveCount(0)
    await expect(page.locator("html")).toHaveAttribute(
      "data-pg045-detail-aborted",
      "yes",
    )
    detailRelease.release()
    await search(page).fill("navigation")
    await navigationStarted.ready
    await page.getByRole("link", { name: "Switch Workspace" }).click()
    await expect(page).toHaveURL(/\/module$/)
    await expect
      .poll(() =>
        page.evaluate(() => sessionStorage.getItem("pg045-navigation-aborted")),
      )
      .toBe("yes")
    await expect(action(page, "newer")).toHaveCount(0)
  } finally {
    release.release()
    obsolete.release()
    navigationRelease.release()
    detailRelease.release()
  }
})

test("PG-045-T024 keeps valid drafts on failure, retries once and refreshes concern state", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const hold = latch(),
    started = latch()
  let attempted = 0
  let created = false
  let descriptionText = "Synthetic valid description"
  const attempts = { PATCH: 0, DELETE: 0 }
  const mutations: { method: string; body: unknown }[] = []
  const id = "newly-created"
  let acknowledgement: "lost" | "malformed" | undefined
  const observedAcknowledgements: string[] = []
  const bodies: unknown[] = []
  await open(page, async (route) => {
    if (suffix(route) === "/requests" && route.request().method() === "POST") {
      attempted++
      bodies.push(route.request().postDataJSON())
      if (acknowledgement === "lost") {
        observedAcknowledgements.push("mock commit before connection failure")
        return route.abort("failed")
      }
      if (acknowledgement === "malformed") {
        observedAcknowledgements.push("201 with invalid JSON")
        return route.fulfill({
          status: 201,
          contentType: "application/json",
          body: "{",
        })
      }
      if (attempted === 1) {
        started.release()
        await hold.ready
        return route.fulfill({
          status: 500,
          json: { error: "Known mock concern failure" },
        })
      }
      created = true
      return route.fulfill({ status: 201, json: concern("newly-created") })
    }
    if (suffix(route) === "/requests/" + id) {
      const method = route.request().method()
      if (method === "GET")
        return route.fulfill({ json: concern(id, descriptionText) })
      if (method === "PATCH" || method === "DELETE") {
        const body = route.request().postDataJSON()
        mutations.push({ method, body })
        if (++attempts[method] === 1)
          return route.fulfill({
            status: 500,
            json: { error: "Known " + method + " rejection" },
          })
        if (method === "PATCH") descriptionText = "Edited synthetic concern"
        else created = false
        return route.fulfill({ json: concern(id, descriptionText) })
      }
    }
    if (suffix(route) === "/requests" && attempted >= 2)
      return list(route, created ? [concern(id, descriptionText)] : [])
    if (!suffix(route) && attempted >= 2)
      return route.fulfill({
        json: {
          linked: true,
          latestPayslip: slip,
          openConcernCount: created ? 2 : 1,
          recentRequests: [],
        },
      })
    return defaults(route)
  })
  await page.goto("/my-payroll/concerns")
  await page.getByRole("button", { name: "Raise a concern" }).click()
  const form = page.getByRole("dialog", { name: "Raise a concern" })
  await pick(page, "Concern type", "Payslip correction", form)
  const submit = form.getByRole("button", { name: "Submit concern" })
  await expect(submit).toBeDisabled()
  const description = form.getByRole("textbox", {
    name: "Describe your concern",
  })
  await description.fill("Synthetic valid description")
  try {
    await submit.click()
    await started.ready
    await expect(
      form.getByRole("button", { name: /submitting/i }),
    ).toBeDisabled()
    expect(attempted).toBe(1)
    hold.release()
    await expect(
      form.getByText("Known mock concern failure", { exact: true }),
    ).toBeVisible()
    await expect(description).toHaveValue("Synthetic valid description")
    await submit.click()
    await expect(form).toHaveCount(0)
    await expect(action(page, "newly-created")).toBeVisible()
    expect(bodies).toEqual(
      Array(2).fill({
        type: "PAYSLIP_CORRECTION",
        description: "Synthetic valid description",
      }),
    )
    await openPayrollSection(page, "Overview")
    await expect(
      page.getByText("2 open payroll concerns", { exact: true }),
    ).toBeVisible()
    await openPayrollSection(page, "Concerns")
    await action(page, id).click()
    await page.getByRole("menuitem", { name: "Edit concern" }).click()
    const edit = page.getByRole("dialog", { name: "Edit concern" })
    const editDescription = edit.getByLabel("Describe your concern")
    await editDescription.fill("Edited synthetic concern")
    const save = edit.getByRole("button", { name: "Save changes" })
    await save.click()
    await expect(
      edit.getByText("Known PATCH rejection", { exact: true }),
    ).toBeVisible()
    await expect(editDescription).toHaveValue("Edited synthetic concern")
    await save.click()
    await expect(edit).toHaveCount(0)
    const detail = page.getByRole("dialog", { name: "Concern details" })
    await expect(
      detail.getByText("Edited synthetic concern", { exact: true }),
    ).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(detail).toHaveCount(0)
    await action(page, id).click()
    await page.getByRole("menuitem", { name: "Delete concern" }).click()
    const confirm = page.getByRole("dialog", { name: "Delete concern?" })
    const remove = confirm.getByRole("button", { name: "Delete concern" })
    await remove.click()
    await expect(
      confirm.getByText("Known DELETE rejection", { exact: true }),
    ).toBeVisible()
    await remove.click()
    await expect(confirm).toHaveCount(0)
    await expect(viewConcern(page, id)).toHaveCount(0)
    await openPayrollSection(page, "Overview")
    await expect(
      page.getByText("1 open payroll concern", { exact: true }),
    ).toBeVisible()
    await page.goto("/my-payroll/concerns")
    const patch = {
      method: "PATCH",
      body: {
        type: "PAYSLIP_CORRECTION",
        description: "Edited synthetic concern",
        payslipId: slip.id,
      },
    }
    const withdraw = { method: "DELETE", body: null }
    expect(mutations).toEqual([patch, patch, withdraw, withdraw])
    for (const kind of ["lost", "malformed"] as const) {
      acknowledgement = kind
      await page.getByRole("button", { name: "Raise a concern" }).click()
      await pick(page, "Concern type", "Payslip correction", form)
      const retained = "Synthetic " + kind + " acknowledgement"
      await description.fill(retained)
      const receipt =
        kind === "lost"
          ? page.waitForEvent("requestfailed", (event) =>
              event.url().endsWith(prefix + "/requests"),
            )
          : page.waitForResponse(
              (event) =>
                event.url().endsWith(prefix + "/requests") &&
                event.request().method() === "POST",
            )
      await submit.click()
      const response = await receipt
      if ("status" in response) expect(response.status()).toBe(201)
      else expect(response.failure()?.errorText).toBeTruthy()
      await expect(submit).toBeEnabled()
      await expect(description).toHaveValue(retained)
      await form.getByRole("button", { name: "Cancel", exact: true }).click()
    }
    expect(observedAcknowledgements).toEqual([
      "mock commit before connection failure",
      "201 with invalid JSON",
    ])
    expect(attempted).toBe(4)
  } finally {
    hold.release()
  }
})

const widths = [390, 449, 450, 451, 559, 560, 561, 766, 767, 768, 769, 1440]
test("PG-045-T025 keyboard actions across viewport and measured table-container breakpoints", async ({
  page,
}) => {
  test.setTimeout(480000)
  await open(page, (route) => {
    if (suffix(route) === "/payslips") return list(route, [slip], 11)
    if (suffix(route) === "/requests")
      return list(route, [concern("keyboard")], 11)
    return defaults(route)
  })
  const sizes = widths.map((width) => ({
    label: `viewport ${width}`,
    width,
    container: undefined as number | undefined,
  }))
  await page.setViewportSize({ width: 1440, height: 900 })
  await openPayrollSection(page, "History")
  const measure = () =>
    payslips(page).evaluate((table) => {
      let container: HTMLElement | null = table
      while (
        container &&
        getComputedStyle(container).containerType === "normal"
      )
        container = container.parentElement
      if (!container) throw new Error("Missing table query container")
      const style = getComputedStyle(container)
      return (
        container.clientWidth -
        parseFloat(style.paddingLeft) -
        parseFloat(style.paddingRight)
      )
    })
  const desktopContainer = await measure()
  for (const container of [899, 900, 901])
    sizes.push({
      label: `container ${container}`,
      width: 1440 - desktopContainer + container,
      container,
    })
  const failures: string[] = []
  for (const size of sizes) {
    const failuresBefore = failures.length
    try {
      await test.step(size.label, async () => {
        await page.setViewportSize({ width: size.width, height: 900 })
        await page.goto("/my-payroll/payslips")
        await expect(
          payslips(page).getByRole("cell", { name: /SYNTHETIC-SLIP/ }),
        ).toBeVisible()
        if (size.container !== undefined) {
          for (let adjustment = 0; adjustment < 5; adjustment++) {
            const delta = size.container - (await measure())
            if (delta === 0) break
            await page.setViewportSize({
              width: (page.viewportSize()?.width ?? size.width) + delta,
              height: 900,
            })
          }
          expect(await measure()).toBe(size.container)
        }
        const tableWidth = await measure()
        const actualViewport = await page.evaluate(() => innerWidth)
        console.log(
          `PG045 ${size.label} viewport=${actualViewport} table=${tableWidth}`,
        )
        const tab = async (target: Locator) => {
          await expect(target).toBeVisible()
          for (let i = 0; i < 70; i++) {
            if (await target.evaluate((el) => el === document.activeElement)) {
              expect(
                await target.evaluate((el) => el.matches(":focus-visible")),
              ).toBe(true)
              return
            }
            await page.keyboard.press("Tab")
          }
          await expect(target).toBeFocused()
        }
        const keyboardLane = async (
          label: string,
          verify: () => Promise<void>,
        ) => {
          try {
            await verify()
          } catch (failure) {
            const message = `${size.label} ${label}: ${String(failure)}`
            failures.push(message)
            console.log(message)
            await page.keyboard.press("Escape")
          }
        }
        await keyboardLane(
          "payslip keyboard navigation and download",
          async () => {
            const next = page
              .getByRole("navigation", { name: /payslip pages/i })
              .getByRole("button", { name: "Next page" })
            await tab(next)
            await page.keyboard.press("Enter")
            const previous = page
              .getByRole("navigation", { name: /payslip pages/i })
              .getByRole("button", { name: "Previous page" })
            await tab(previous)
            await page.keyboard.press("Enter")
            const view = payslips(page).getByRole("button", {
              name: "View",
              exact: true,
            })
            await tab(view)
            await page.keyboard.press("Enter")
            const slipDialog = page.getByRole("dialog", {
              name: "Payslip details",
            })
            const download = slipDialog.getByRole("button", {
              name: "Download PDF",
            })
            await tab(download)
            const file = page.waitForEvent("download", { timeout: 3500 })
            await page.keyboard.press("Enter")
            expect((await file).suggestedFilename()).toContain("SYNTHETIC-SLIP")
            await page.keyboard.press("Escape")
            await expect(slipDialog).toHaveCount(0)
            await expect(view).toBeFocused()
          },
        )
        await openPayrollSection(page, "Concerns")
        await keyboardLane("concern filters and pagination", async () => {
          await tab(search(page))
          await page.keyboard.type("Synthetic")
          await expect(action(page, "keyboard")).toBeVisible()
          for (const name of ["Concern status", "Concern type"]) {
            const filter = page.getByRole("combobox", { name, exact: true })
            await tab(filter)
            await page.keyboard.press("Space")
            const options = page.getByRole("option")
            await expect(options.first()).toBeVisible()
            await page.keyboard.press("Home")
            await expect(options.first()).toBeFocused()
            await page.keyboard.press("ArrowDown")
            await expect(options.nth(1)).toBeFocused()
            await page.keyboard.press("Enter")
          }
          const concernNext = page
            .getByRole("navigation", { name: "Payroll concern pages" })
            .getByRole("button", { name: "Next page" })
          await tab(concernNext)
          await page.keyboard.press("Enter")
        })
        await keyboardLane("View concern", async () => {
          const view = viewConcern(page, "keyboard")
          await tab(view)
          await page.keyboard.press("Enter")
          const dialog = page.getByRole("dialog", { name: "Concern details" })
          await expect(dialog).toBeVisible()
          await page.keyboard.press("Escape")
          await expect(dialog).toHaveCount(0)
          await expect(view).toBeFocused()
        })
        for (const [label, title] of [
          ["Edit concern", "Edit concern"],
          ["Delete concern", "Delete concern?"],
        ]) {
          await keyboardLane(label, async () => {
            const trigger = action(page, "keyboard")
            await tab(trigger)
            await page.keyboard.press("ArrowDown")
            const menuItem = page.getByRole("menuitem", {
              name: label,
              exact: true,
            })
            const visibility = async () => {
              const states = await page.evaluate(() => {
                const button = document.querySelector(
                  '[aria-label="Actions for payroll concern keyboard"]',
                )
                return {
                  expanded: button?.getAttribute("aria-expanded"),
                  menus: [...document.querySelectorAll('[role="menu"]')].map(
                    (node) => {
                      const bounds = node.getBoundingClientRect()
                      return {
                        visibility: getComputedStyle(node).visibility,
                        width: bounds.width,
                        height: bounds.height,
                        x: bounds.x,
                        y: bounds.y,
                      }
                    },
                  ),
                }
              })
              console.log(
                `PG045 ${size.label} ${label} menu ${JSON.stringify(states)}`,
              )
            }
            try {
              await expect(menuItem).toBeVisible({ timeout: 1200 })
            } catch (failure) {
              await visibility()
              throw failure
            }
            await page.keyboard.press("Home")
            await expect(
              page.getByRole("menuitem", { name: "Edit concern", exact: true }),
            ).toBeFocused()
            if (label === "Delete concern")
              await page.keyboard.press("ArrowDown")
            await expect(menuItem).toBeFocused()
            await page.keyboard.press("Enter")
            const dialog = page.getByRole("dialog", {
              name: title,
              exact: true,
            })
            await expect(dialog).toBeVisible()
            await page.keyboard.press("Escape")
            await expect(dialog).toHaveCount(0)
            await expect(trigger).toBeFocused()
          })
        }
        await tab(search(page))
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true)
      })
      if (failures.length === failuresBefore)
        console.log(`PG045 ${size.label} all keyboard steps completed`)
    } catch (error) {
      failures.push(`${size.label} setup or final toolbar: ${String(error)}`)
      console.log(failures.at(-1))
    }
  }
  expect(failures).toEqual([])
})
