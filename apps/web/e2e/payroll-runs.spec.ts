import { expect, test, type Page } from "@playwright/test"
import { configureRegressionTest, restoreSession } from "./regression-support"

configureRegressionTest()

const screenshotStyle = "nextjs-portal { display: none }"

function period(year: number, month: number) {
  const monthKey = String(month).padStart(2, "0")
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const startDate = `${year}-${monthKey}-01`
  const endDate = `${year}-${monthKey}-${String(lastDay).padStart(2, "0")}`
  return {
    id: `period-${year}-${monthKey}`,
    configurationId: "configuration-monthly",
    startDate,
    endDate,
    cutoffLabel: `${year}-${monthKey}`,
    status: "OPEN",
    frequency: "MONTHLY",
    firstCutoffDay: null,
    currency: "PHP",
    configuration: {
      id: "configuration-monthly",
      frequency: "MONTHLY",
      firstCutoffDay: null,
      currency: "PHP",
      effectiveFrom: `${year}-01-01`,
      effectiveTo: null,
    },
    createdAt: `${year}-01-01T00:00:00.000Z`,
    createdBy: { id: "admin-1", fullName: "Payroll Admin", role: "ADMIN" },
    run: null,
  }
}

function semiMonthlyPeriod(
  year: number,
  month: number,
  startDay: number,
  endDay: number,
) {
  const monthKey = String(month).padStart(2, "0")
  const dateKey = (day: number) =>
    `${year}-${monthKey}-${String(day).padStart(2, "0")}`
  return {
    ...period(year, month),
    id: `period-${year}-${monthKey}-${startDay}`,
    configurationId: "configuration-semi-monthly",
    startDate: dateKey(startDay),
    endDate: dateKey(endDay),
    cutoffLabel: `${year}-${monthKey} ${startDay}–${endDay}`,
    frequency: "SEMI_MONTHLY",
    firstCutoffDay: 15,
    configuration: {
      id: "configuration-semi-monthly",
      frequency: "SEMI_MONTHLY",
      firstCutoffDay: 15,
      currency: "PHP",
      effectiveFrom: `${year}-01-01`,
      effectiveTo: null,
    },
  }
}

function summary(revision: number, id: string) {
  return {
    id,
    revision,
    status: "BLOCKED",
    calculatedAt: `2026-12-01T10:00:0${revision}.000Z`,
    currency: "PHP",
    grossTotal: "0.00",
    deductionsTotal: "0.00",
    netTotal: "0.00",
    calculatedItemCount: 0,
    reviewItemCount: 0,
    blockedItemCount: 1,
    createdBy: { id: "admin-1", fullName: "Payroll Admin", role: "ADMIN" },
  }
}

function runFor(periodRow: ReturnType<typeof period>) {
  return {
    id: `run-${periodRow.id}`,
    status: "DRAFT",
    calculationCount: 0,
    createdAt: "2026-12-01T09:00:00.000Z",
    updatedAt: "2026-12-01T09:00:00.000Z",
    createdBy: { id: "admin-1", fullName: "Payroll Admin", role: "ADMIN" },
    period: {
      id: periodRow.id,
      configurationId: periodRow.configurationId,
      startDate: periodRow.startDate,
      endDate: periodRow.endDate,
      cutoffLabel: periodRow.cutoffLabel,
      status: "OPEN",
      frequency: "MONTHLY",
      firstCutoffDay: null,
      currency: "PHP",
    },
    latestCalculation: null as ReturnType<typeof summary> | null,
    calculationHistory: [] as ReturnType<typeof summary>[],
  }
}

function itemFor(run: ReturnType<typeof runFor>, revision: number) {
  return {
    id: `item-${run.id}-r${revision}`,
    employeeId: "employee-1",
    employeeNumber: "EMP-001",
    employeeName: "Morgan Payroll",
    employmentType: "CONTRACT",
    status: "BLOCKED",
    currency: "PHP",
    grossAmount: null,
    deductionsAmount: null,
    netAmount: null,
    compensationSnapshot: [
      {
        id: "compensation-revision-1",
        payType: "MONTHLY",
        baseRate: "25000.00",
        currency: "PHP",
        effectiveFrom: "2026-11-01",
        effectiveTo: "2026-11-15",
        components: [],
      },
      {
        id: "compensation-revision-2",
        payType: "MONTHLY",
        baseRate: "30000.00",
        currency: "PHP",
        effectiveFrom: "2026-11-16",
        effectiveTo: null,
        components: [],
      },
    ],
    attendanceSnapshot: {
      policyMissing: true,
      expectedWorkdays: [],
      workdays: [],
      overtimeAdjustments: [],
    },
    warnings: [],
    blocks: [
      {
        code: "MONTHLY_RATE_REVISION_UNSUPPORTED",
        message:
          "Monthly salary versions change inside this period; no proration rule is configured.",
        reference: "compensation-revision-2",
      },
    ],
    calculation: {
      id: `calc-${run.id}-r${revision}`,
      revision,
      status: "BLOCKED",
      calculatedAt: `2026-12-01T10:00:0${revision}.000Z`,
    },
    components: [],
  }
}

function latch() {
  let open!: () => void
  const wait = new Promise<void>((resolve) => {
    open = resolve
  })
  return { wait, open }
}

async function enableControlledObsoleteDelivery(page: Page) {
  await page.addInitScript(() => {
    const original = window.fetch.bind(window)
    window.fetch = (input, init) => {
      const url = new URL(
        input instanceof Request ? input.url : input,
        location.href,
      )
      if (
        url.pathname + url.search ===
        document.documentElement?.dataset.pg039Deliver
      )
        return original(input, { ...init, signal: null })
      return original(input, init)
    }
  })
}

async function mockPayrollRuns(page: Page, initialRun = false) {
  const periods = initialRun ? [period(2026, 11)] : []
  const runs: ReturnType<typeof runFor>[] = initialRun
    ? [runFor(periods[0]!)]
    : []
  const calculations = new Map<string, ReturnType<typeof summary>[]>()

  await page.route("**/api/payroll/**", async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const path = url.pathname

    if (path === "/api/payroll/periods" && request.method() === "POST") {
      const year = (request.postDataJSON() as { year: number }).year
      const generated = Array.from({ length: 12 }, (_, index) =>
        period(year, index + 1),
      )
      periods.splice(0, periods.length, ...generated)
      await route.fulfill({
        status: 201,
        json: { year, createdCount: 12, total: 12, rows: generated },
      })
      return
    }
    if (path === "/api/payroll/periods" && request.method() === "GET") {
      const year = Number(url.searchParams.get("year"))
      const pageNumber = Number(url.searchParams.get("page") ?? 1)
      const filtered = periods.filter((row) =>
        year ? row.startDate.startsWith(String(year)) : true,
      )
      const rows = filtered.slice((pageNumber - 1) * 10, pageNumber * 10)
      await route.fulfill({
        json: { rows, total: filtered.length, page: pageNumber, pageSize: 10 },
      })
      return
    }
    if (path === "/api/payroll/runs" && request.method() === "POST") {
      const { periodId } = request.postDataJSON() as { periodId: string }
      const selected = periods.find((row) => row.id === periodId)
      if (!selected) {
        await route.fulfill({
          status: 404,
          json: { error: "Period not found" },
        })
        return
      }
      const run = runFor(selected)
      runs.push(run)
      await route.fulfill({ status: 201, json: run })
      return
    }
    if (path === "/api/payroll/runs" && request.method() === "GET") {
      const pageNumber = Number(url.searchParams.get("page") ?? 1)
      const status = url.searchParams.get("status") ?? ""
      const frequency = url.searchParams.get("frequency") ?? ""
      const search = (url.searchParams.get("search") ?? "").toLowerCase()
      const filtered = runs.filter(
        (run) =>
          (!status || run.status === status) &&
          (!frequency || run.period.frequency === frequency) &&
          (!search || run.period.cutoffLabel.toLowerCase().includes(search)),
      )
      await route.fulfill({
        json: {
          rows: filtered.slice((pageNumber - 1) * 10, pageNumber * 10),
          total: filtered.length,
          page: pageNumber,
          pageSize: 10,
        },
      })
      return
    }
    const itemsMatch = path.match(/^\/api\/payroll\/runs\/([^/]+)\/items$/)
    if (itemsMatch && request.method() === "GET") {
      const run = runs.find(
        ({ id }) => id === decodeURIComponent(itemsMatch[1]!),
      )
      const history = run ? (calculations.get(run.id) ?? []) : []
      const calculationId =
        url.searchParams.get("calculationId") ?? history[0]?.id ?? ""
      const revision =
        history.find((value) => value.id === calculationId)?.revision ?? 1
      const pageNumber = Number(url.searchParams.get("page") ?? 1)
      const rows =
        run && history.length
          ? Array.from({ length: 11 }, (_, index) => {
              const item = itemFor(run, revision)
              return index === 0
                ? item
                : {
                    ...item,
                    id: `${item.id}-${index}`,
                    employeeName: `Test employee ${index + 1}`,
                  }
            })
          : []
      await route.fulfill({
        json: {
          rows: rows.slice((pageNumber - 1) * 10, pageNumber * 10),
          total: rows.length,
          page: pageNumber,
          pageSize: 10,
          calculationId: calculationId || null,
        },
      })
      return
    }
    const calculateMatch = path.match(
      /^\/api\/payroll\/runs\/([^/]+)\/calculate$/,
    )
    if (calculateMatch && request.method() === "POST") {
      const run = runs.find(
        ({ id }) => id === decodeURIComponent(calculateMatch[1]!),
      )
      if (!run) {
        await route.fulfill({ status: 404, json: { error: "Run not found" } })
        return
      }
      const nextRevision = run.calculationCount + 1
      const revision = summary(nextRevision, `calc-${run.id}-r${nextRevision}`)
      const prior = calculations.get(run.id) ?? []
      calculations.set(run.id, [revision, ...prior])
      run.calculationCount = nextRevision
      run.status = "CALCULATED"
      run.latestCalculation = revision
      run.calculationHistory = calculations.get(run.id) ?? []
      await route.fulfill({ json: run })
      return
    }
    const runMatch = path.match(/^\/api\/payroll\/runs\/([^/]+)$/)
    if (runMatch && request.method() === "GET") {
      const run = runs.find(({ id }) => id === decodeURIComponent(runMatch[1]!))
      await route.fulfill(
        run ? { json: run } : { status: 404, json: { error: "Run not found" } },
      )
      return
    }
    await route.fulfill({
      status: 404,
      json: { error: "Unknown Payroll run endpoint" },
    })
  })
}

test("Admin generates periods, creates a draft, and reviews blocked calculations", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  await mockPayrollRuns(page)
  // PG-039-F001-A005-T005 records only actual draft mutations.
  const draftWrites: unknown[] = []
  page.on("request", (request) => {
    if (
      new URL(request.url()).pathname === "/api/payroll/runs" &&
      request.method() === "POST"
    )
      draftWrites.push(request.postDataJSON())
  })

  await page.goto("/module/payroll")
  await page.getByRole("link", { name: "Payroll Runs" }).click()
  await expect(page).toHaveURL(/\/module\/payroll\/runs$/)
  await expect(
    page.getByRole("heading", { name: "Payroll Runs" }),
  ).toBeVisible()
  await expect(
    page.getByRole("button", { name: "Generate periods" }).first(),
  ).toBeVisible()
  await expect(
    page.getByRole("button", { name: "Create draft run" }).first(),
  ).toBeVisible()

  await page.getByRole("button", { name: "Generate periods" }).first().click()
  await page.getByLabel("Payroll calendar year").fill("2026")
  await page
    .getByRole("button", { name: "Generate periods", exact: true })
    .last()
    .click()
  await expect(page.getByText("Payroll periods added")).toBeVisible()

  await page.getByRole("button", { name: "Create draft run" }).click()
  await page.getByRole("combobox", { name: "Choose payroll period" }).click()
  await page.getByRole("option", { name: "November 2026", exact: true }).click()
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Cancel", exact: true })
    .click()
  await expect(page.getByRole("dialog")).toBeHidden()
  expect(draftWrites).toEqual([])

  let releaseDraft!: () => void
  const holdDraft = new Promise<void>((resolve) => {
    releaseDraft = resolve
  })
  let rejectDraft = true
  await page.route("**/api/payroll/runs", async (route) => {
    if (route.request().method() !== "POST" || !rejectDraft)
      return route.fallback()
    rejectDraft = false
    await holdDraft
    return route.fulfill({
      status: 409,
      json: { error: "Synthetic draft conflict" },
    })
  })
  await page.getByRole("button", { name: "Create draft run" }).click()
  await page.getByRole("combobox", { name: "Choose payroll period" }).click()
  await page.getByRole("option", { name: "November 2026", exact: true }).click()
  const draftDialog = page.getByRole("dialog")
  try {
    await draftDialog
      .getByRole("button", { name: "Create draft", exact: true })
      .click()
    await expect(
      draftDialog.getByRole("button", { name: /Creating/ }),
    ).toBeDisabled()
    await page.keyboard.press("Enter")
    expect(draftWrites).toEqual([{ periodId: "period-2026-11" }])
  } finally {
    releaseDraft()
  }
  await expect(draftDialog.getByRole("alert")).toHaveText(
    "Synthetic draft conflict",
  )
  await expect(
    draftDialog.getByRole("region", { name: "Selected period" }),
  ).toContainText("November 2026")
  await page.getByRole("button", { name: "Create draft", exact: true }).click()
  await expect(page.getByText("This run has not been calculated")).toBeVisible()
  await expect(
    page.getByRole("heading", { name: "2026-11", exact: true }),
  ).toBeVisible()
  expect(draftWrites).toEqual([
    { periodId: "period-2026-11" },
    { periodId: "period-2026-11" },
  ])
  await page.getByRole("button", { name: "Calculate draft" }).click()

  await expect(page.getByText("Blocked", { exact: true }).first()).toBeVisible()
  await page.getByRole("tab", { name: "Employees", exact: true }).click()
  await expect(page.getByText("Showing 1–10 of 11 employees")).toBeVisible()
  const employeePages = page.getByRole("navigation", {
    name: "Employee calculation pages",
  })
  await employeePages.getByRole("button", { name: "Next page" }).click()
  await expect(
    page.getByText("Test employee 11", { exact: true }),
  ).toBeVisible()
  await employeePages.getByRole("button", { name: "Previous page" }).click()
  await page
    .getByRole("button", { name: "View Morgan Payroll calculation" })
    .click()
  await expect(
    page.getByText(
      "Monthly salary versions change inside this period; no proration rule is configured.",
    ),
  ).toBeVisible()
  await page.getByRole("button", { name: "Back to employees" }).click()
  await expect(page.getByText("Showing 1–10 of 11 employees")).toBeVisible()
  await page.getByRole("tab", { name: "Summary", exact: true }).click()
  await expect(page.getByText("Known calculated amounts")).toBeVisible()
  await expect(
    page.getByText(/Review and blocked results are excluded/),
  ).toBeVisible()
  await expect(page.getByRole("button", { name: "Recalculate" })).toBeVisible()

  await page
    .getByRole("button", { name: "Recalculate payroll run", exact: true })
    .click()
  await expect(
    page.getByRole("heading", { name: "Recalculate this draft run?" }),
  ).toBeVisible()
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Recalculate" })
    .click()
  await expect(page.getByText("New calculation revision saved")).toBeVisible()
  await expect(page.getByRole("button", { name: "Revision 2" })).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(
    page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).resolves.toBe(true)
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Close", exact: true })
    .last()
    .click()
  await page.route("**/api/payroll/periods?*", async (route) => {
    const query = new URL(route.request().url()).searchParams
    if (route.request().method() !== "GET" || query.get("year") !== "2026")
      return route.fallback()
    const occupied = period(2026, 11)
    const run = runFor(occupied)
    await route.fulfill({
      json: {
        page: 1,
        pageSize: 10,
        total: 2,
        rows: [
          period(2026, 12),
          {
            ...occupied,
            run: { id: run.id, status: "CALCULATED", createdAt: run.createdAt },
          },
        ],
      },
    })
  })
  await page.getByRole("button", { name: "Create draft run" }).click()
  const available = page.getByRole("combobox", {
    name: "Choose payroll period",
  })
  await available.click()
  await expect(
    page.getByRole("option", { name: "December 2026", exact: true }),
  ).toBeVisible()
  await expect(
    page.getByRole("option", { name: "November 2026", exact: true }),
  ).toBeDisabled()
  expect(draftWrites).toEqual([
    { periodId: "period-2026-11" },
    { periodId: "period-2026-11" },
  ])
})

test("Payroll Runs shows known totals and keeps warning evidence in the employee drawer", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 1440, height: 1200 })
  await restoreSession(page, "ADMIN")
  await mockPayrollRuns(page)
  await page.route("**/api/auth/settings", (route) =>
    route.fulfill({
      json: { preferences: { appearance: "light" }, sessions: [] },
    }),
  )
  const blocked = runFor(period(2026, 11))
  const revision = summary(1, "blocked-revision")
  const zero = runFor(period(2026, 10))
  const blockedView = {
    ...blocked,
    status: "CALCULATED",
    calculationCount: 1,
    latestCalculation: revision,
    calculationHistory: [revision],
  }
  const zeroView = {
    ...zero,
    status: "CALCULATED",
    latestCalculation: {
      ...summary(1, "zero-revision"),
      status: "COMPLETE",
      calculatedItemCount: 1,
      blockedItemCount: 0,
    },
  }
  const item = itemFor(blocked, 1)
  await page.route(
    `**/api/payroll/runs/${blocked.id}/items/${item.id}`,
    (route) =>
      route.fulfill({
        json: {
          ...item,
          premiumEvidence: {
            id: "synthetic-premium",
            createdAt: "2026-12-01T00:00:00Z",
            evidence: {
              status: "CALCULATED",
              warnings: [],
              totals: {
                firstHoursAdditional: "50.00",
                overtimeEarnings: "125.00",
                nightDifferential: "10.00",
                totalAdditional: "185.00",
              },
              segments: [
                {
                  segmentId: "synthetic-segment",
                  classification: "REGULAR_HOLIDAY",
                  timeKind: "OVERTIME",
                  minutes: 60,
                  hourlyRate: "100.00",
                  multiplier: "1.25",
                  nightPercent: "10",
                  overtimeId: "approved-overtime",
                  additionalPremium: "0.00",
                  overtimeEarnings: "125.00",
                  nightDifferential: "10.00",
                },
              ],
            },
          },
        },
      }),
  )
  const warning = {
    code: "FIXED_COMPONENT_ALLOCATION_UNSUPPORTED",
    message:
      "A fixed recurring component cannot be allocated to this partial or semi-monthly period.",
  }
  await page.route("**/api/payroll/runs?*", (route) =>
    route.fulfill({
      json: { rows: [blockedView, zeroView], total: 2, page: 1, pageSize: 10 },
    }),
  )
  await page.route(`**/api/payroll/runs/${blocked.id}`, (route) =>
    route.fulfill({ json: blockedView }),
  )
  await page.route(`**/api/payroll/runs/${blocked.id}/items?*`, (route) =>
    route.fulfill({
      json: {
        rows: [
          {
            ...item,
            warnings: [
              { ...warning, reference: "meal-source" },
              { ...warning, reference: "travel-source" },
            ],
            components: ["Meal", "Travel"].map((name) => ({
              id: `line-${name}`,
              name: `${name} allowance`,
              componentType: "ALLOWANCE",
              sourceId: `${name.toLowerCase()}-source`,
              status: "UNRESOLVED",
              amount: null,
              metadata: {},
            })),
          },
        ],
        total: 1,
        page: 1,
        pageSize: 10,
        calculationId: revision.id,
      },
    }),
  )

  await page.goto("/module/payroll/runs")
  await expect(page.locator("body")).toHaveAttribute(
    "data-portal-appearance",
    "light",
  )
  await expect(
    page.getByRole("columnheader", { name: "Run status" }),
  ).toBeVisible()
  await expect(
    page.getByRole("columnheader", { name: "Calculation review" }),
  ).toBeVisible()
  const blockedRow = page.getByRole("row").filter({ hasText: "2026-11" })
  await expect(blockedRow.getByRole("cell").nth(2)).toHaveText("Calculated")
  await expect(blockedRow.getByRole("cell").nth(3)).toHaveText(
    "Blocked0 review · 1 blocked",
  )
  await expect(blockedRow.getByRole("cell").nth(4)).toHaveText("—")
  const zeroRow = page.getByRole("row").filter({ hasText: "2026-10" })
  await expect(zeroRow.getByRole("cell").nth(4)).toHaveText("₱0.00")
  await page.screenshot({
    path: info.outputPath("payroll-runs.png"),
    animations: "disabled",
    style: screenshotStyle,
  })

  await blockedRow
    .getByRole("button", { name: "View 2026-11 payroll run" })
    .click()
  const dialog = page.getByRole("dialog", { name: "November 2026" })
  await expect(
    dialog
      .getByRole("region", { name: "Known calculated amounts" })
      .getByText("—"),
  ).toHaveCount(3)
  await dialog.getByRole("tab", { name: "Employees" }).click()
  const view = dialog.getByRole("button", {
    name: "View Morgan Payroll calculation",
  })
  await expect(view).toBeVisible()
  await page.screenshot({
    path: info.outputPath("employee-list.png"),
    animations: "disabled",
    style: screenshotStyle,
  })
  await view.click()
  const breakdown = dialog.getByRole("group", {
    name: "Morgan Payroll calculation breakdown",
  })
  await expect(breakdown).toBeFocused()
  await expect(
    breakdown.getByText(
      /not included as premium earnings in this calculation/i,
    ),
  ).toBeVisible()
  await expect(
    breakdown
      .getByRole("region", { name: "Overtime and pay differential evidence" })
      .getByText("₱125.00")
      .filter({ visible: true }),
  ).toBeVisible()
  await breakdown.getByText("View evidence details").click()
  await expect(breakdown.getByText("approved-overtime")).toBeVisible()
  await expect(breakdown.getByText(/^Calculation blocked/)).toBeVisible()
  await expect(
    breakdown
      .getByRole("region", { name: "Required actions and warnings" })
      .getByText(warning.message, { exact: true }),
  ).toHaveCount(1)
  const technical = breakdown.locator("details").filter({
    has: page.getByText("Technical calculation details", { exact: true }),
  })
  await expect(
    technical.getByText(/Sources: meal-source, travel-source/),
  ).toBeHidden()
  await technical
    .getByText("Technical calculation details", { exact: true })
    .click()
  await expect(
    technical.getByText(/Sources: meal-source, travel-source/),
  ).toBeVisible()
  await expect(
    dialog.getByRole("button", { name: "Close panel" }),
  ).toBeVisible()
  await page.screenshot({
    path: info.outputPath("employee-breakdown.png"),
    animations: "disabled",
    style: screenshotStyle,
  })
  await dialog.getByRole("button", { name: "Back to employees" }).click()
  await expect(view).toBeFocused()
})

for (const appearance of ["light", "dark"] as const) {
  test(`December benefit release uses the calendar and handles validation, failure and success in ${appearance} mode`, async ({
    page,
  }, info) => {
    await page.setViewportSize({
      width: appearance === "dark" ? 390 : 1440,
      height: 900,
    })
    await page.clock.setFixedTime(new Date("2026-12-10T08:00:00Z"))
    await restoreSession(page, "ADMIN")
    await mockPayrollRuns(page, true)
    await page.route("**/api/auth/settings", (route) =>
      route.fulfill({ json: { preferences: { appearance }, sessions: [] } }),
    )
    const release = runFor({
      ...period(2026, 12),
      cutoffLabel: "December 13th month benefit release",
      endDate: "2026-12-08",
    })
    const releaseView = {
      ...release,
      period: { ...release.period, isBenefitRelease: true },
    }
    const firstRequest = latch()
    const firstResponse = latch()
    const submissions: unknown[] = []
    await page.route(
      "**/api/payroll/runs/december-benefit-release",
      async (route) => {
        expect(route.request().method()).toBe("POST")
        submissions.push(route.request().postDataJSON())
        if (submissions.length === 1) {
          firstRequest.open()
          await firstResponse.wait
          await route.fulfill({
            status: 409,
            json: {
              error: "A verified monthly schedule is required for this release",
            },
          })
        } else {
          await route.fulfill({ status: 201, json: releaseView })
        }
      },
    )
    await page.route(`**/api/payroll/runs/${release.id}`, (route) =>
      route.fulfill({ json: releaseView }),
    )

    await page.goto("/module/payroll/runs")
    await expect(page.locator("body")).toHaveAttribute(
      "data-portal-appearance",
      appearance,
    )
    const opener = page.getByRole("button", {
      name: "December benefit release",
      exact: true,
    })
    const panel = page.getByRole("dialog", {
      name: "Create December Benefit Release",
    })
    await opener.click()
    await expect(panel).toBeVisible()
    await expect(
      page.getByRole("table", { name: "Payroll runs", includeHidden: true }),
    ).toBeVisible()
    await panel.getByRole("button", { name: "Cancel" }).click()
    await expect(panel).toBeHidden()
    await expect(opener).toBeFocused()
    await opener.click()
    const date = panel.getByLabel("Verified December earnings through")
    const create = panel.getByRole("button", { name: "Create benefit release" })
    await create.click()
    await expect(date).toHaveAttribute("aria-invalid", "true")
    await date.fill("2026-12-11")
    await create.click()
    await expect(date).toHaveAttribute("aria-invalid", "true")
    expect(submissions).toHaveLength(0)
    await panel.getByRole("button", { name: "Open calendar" }).click()
    const calendar = page.getByRole("dialog", { name: "Choose a date" })
    await expect(
      calendar.getByRole("button", { name: "Friday, December 11, 2026" }),
    ).toBeDisabled()
    await page.keyboard.press("Escape")
    await expect(calendar).toBeHidden()
    await expect(panel).toBeVisible()
    await panel.getByRole("button", { name: "Open calendar" }).click()
    await calendar
      .getByRole("button", { name: "Tuesday, December 8, 2026" })
      .click()
    await expect(date).toHaveValue("2026-12-08")
    await expect(date).not.toHaveAttribute("aria-invalid", "true")
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      )
      .toBe(true)
    await page.screenshot({
      path: info.outputPath(`december-release-${appearance}.png`),
      animations: "disabled",
      style: screenshotStyle,
    })

    await create.click()
    await firstRequest.wait
    try {
      await expect(
        panel.getByRole("button", { name: "Creating…" }),
      ).toBeDisabled()
      await expect(panel.getByRole("button", { name: "Cancel" })).toBeDisabled()
      await page.keyboard.press("Escape")
      await expect(panel).toBeVisible()
      await date.evaluate((input: HTMLInputElement) => {
        input.form?.dispatchEvent(
          new SubmitEvent("submit", { bubbles: true, cancelable: true }),
        )
      })
    } finally {
      firstResponse.open()
    }
    await expect(panel.getByRole("alert")).toHaveText(
      "A verified monthly schedule is required for this release",
    )
    expect(submissions).toEqual([{ verifiedThrough: "2026-12-08" }])
    await create.click()
    await expect(panel).toBeHidden()
    await expect(
      page.getByRole("dialog", { name: "December 13th month benefit release" }),
    ).toBeVisible()
    expect(submissions).toEqual([
      { verifiedThrough: "2026-12-08" },
      { verifiedThrough: "2026-12-08" },
    ])
  })
}

test("Create Draft Run reloads and selects periods for the chosen year", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  await mockPayrollRuns(page)
  let rejectFirstDraft = true
  await page.route("**/api/payroll/runs", async (route) => {
    if (route.request().method() === "POST" && rejectFirstDraft) {
      rejectFirstDraft = false
      return route.fulfill({
        status: 409,
        json: { error: "A draft already exists for this period." },
      })
    }
    return route.fallback()
  })

  const listedYears: number[] = []
  let generatedYear = 0
  const oldYearRequests = [
    { arrived: latch(), release: latch() },
    { arrived: latch(), release: latch() },
  ]
  let heldOldYearRequests = 0
  await page.route("**/api/payroll/periods?*", async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    if (
      request.method() === "GET" &&
      url.pathname === "/api/payroll/periods" &&
      url.searchParams.get("year") === "2026" &&
      heldOldYearRequests < oldYearRequests.length
    ) {
      const requestGate = oldYearRequests[heldOldYearRequests++]!
      requestGate.arrived.open()
      await requestGate.release.wait
      await route
        .fulfill({
          json: {
            rows: [period(2026, 12)],
            total: 1,
            page: 1,
            pageSize: 10,
          },
        })
        .catch(() => {})
      return
    }
    return route.fallback()
  })
  page.on("request", (request) => {
    const url = new URL(request.url())
    if (url.pathname !== "/api/payroll/periods") return
    if (request.method() === "GET") {
      const year = Number(url.searchParams.get("year"))
      if (year) listedYears.push(year)
    } else if (request.method() === "POST") {
      generatedYear = (request.postDataJSON() as { year: number }).year
    }
  })

  await enableControlledObsoleteDelivery(page)
  await page.goto("/module/payroll/runs")
  await page.getByRole("button", { name: "Create draft run" }).click()
  const panel = page.getByRole("dialog")
  const yearInput = page.getByRole("spinbutton", {
    name: "Payroll period year",
  })
  const abortedRequest = page.waitForEvent("requestfailed", {
    predicate: (request) =>
      new URL(request.url()).searchParams.get("year") === "2026",
    timeout: 5000,
  })
  await oldYearRequests[0]!.arrived.wait
  await yearInput.fill("2027")
  await expect.poll(() => listedYears).toContain(2027)
  await expect(
    panel.getByRole("heading", { name: "No payroll periods generated" }),
  ).toBeVisible()
  expect((await abortedRequest).failure()?.errorText).toMatch(/abort/i)
  oldYearRequests[0]!.release.open()

  const obsoleteYearPath = "/api/payroll/periods?page=1&year=2026"
  await page.evaluate((path) => {
    document.documentElement.dataset.pg039Deliver = path
  }, obsoleteYearPath)
  await yearInput.fill("2026")
  await oldYearRequests[1]!.arrived.wait
  await yearInput.fill("2027")
  await expect(
    panel.getByRole("heading", { name: "No payroll periods generated" }),
  ).toBeVisible()
  const obsoleteYearResponse = page.waitForResponse((response) => {
    const url = new URL(response.url())
    return url.pathname + url.search === obsoleteYearPath
  })
  oldYearRequests[1]!.release.open()
  await (await obsoleteYearResponse).finished()
  await expect(
    panel.getByRole("heading", { name: "No payroll periods generated" }),
  ).toBeVisible()
  await expect(
    page.getByRole("option", { name: "December 2026", exact: true }),
  ).toHaveCount(0)

  await panel.getByRole("button", { name: "Generate periods for 2027" }).click()
  const generationPanel = page.getByRole("dialog")
  await expect(
    generationPanel.getByRole("heading", { name: "Generate payroll periods" }),
  ).toBeVisible()
  await expect(
    page.getByRole("spinbutton", { name: "Payroll calendar year" }),
  ).toHaveValue("2027")
  await generationPanel
    .getByRole("button", { name: "Generate periods", exact: true })
    .click()
  await expect(page.getByText("Payroll periods added")).toBeVisible()
  expect(generatedYear).toBe(2027)

  const draftPanel = page.getByRole("dialog")
  await expect(
    draftPanel.getByRole("heading", { name: "Create a Draft Run" }),
  ).toBeVisible()
  const periodSelect = draftPanel.getByRole("combobox", {
    name: "Choose payroll period",
  })
  await expect(periodSelect).toBeVisible()
  await periodSelect.click()
  await page.getByRole("option", { name: "January 2027" }).click()
  const selectedSummary = draftPanel.getByRole("region", {
    name: "Selected period",
  })
  await expect(selectedSummary).toContainText("January 2027")
  await expect(selectedSummary).toContainText("Monthly")
  await expect(selectedSummary).toContainText("Jan 1–31, 2027")
  await expect(selectedSummary).toContainText("Available")

  await yearInput.fill("2026")
  await expect(
    draftPanel.getByRole("heading", { name: "No payroll periods generated" }),
  ).toBeVisible()
  await expect(
    draftPanel.getByRole("region", { name: "Selected period" }),
  ).toHaveCount(0)
  await yearInput.fill("2027")
  await expect(periodSelect).toBeVisible()
  await expect(periodSelect).toContainText("Choose a period")
  await expect(
    draftPanel.getByRole("region", { name: "Selected period" }),
  ).toHaveCount(0)

  await periodSelect.click()
  await page.getByRole("option", { name: "January 2027" }).click()
  await expect(
    draftPanel.getByRole("button", { name: "Create draft", exact: true }),
  ).toBeEnabled()
  await draftPanel
    .getByRole("button", { name: "Create draft", exact: true })
    .click()
  await expect(draftPanel.getByRole("alert")).toContainText(
    "A draft already exists for this period.",
  )
  await expect(selectedSummary).toContainText("January 2027")
  await expect(
    draftPanel.getByRole("button", { name: "Create draft", exact: true }),
  ).toBeEnabled()
  await draftPanel
    .getByRole("button", { name: "Create draft", exact: true })
    .click()
  await expect(page.getByText("This run has not been calculated")).toBeVisible()

  // PG-039-F001-A003-T003 keeps the original year and selection assertions.
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Close", exact: true })
    .last()
    .click()
  await page.getByRole("button", { name: "Create draft run" }).click()
  await expect(yearInput).toHaveValue("2026")
  for (const boundary of ["1900", "9999"]) {
    await yearInput.fill(boundary)
    await expect.poll(() => listedYears).toContain(Number(boundary))
    await expect(
      page.getByRole("heading", { name: "No payroll periods generated" }),
    ).toBeVisible()
  }
  await yearInput.fill("2026.5")
  await expect(yearInput).toHaveValue("2026.5")
  expect(listedYears).not.toContain(2026.5)
})

test("Create Draft Run sorts semimonthly periods and supports bounded keyboard scrolling", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  await mockPayrollRuns(page)
  const periods = Array.from({ length: 12 }, (_, index) => {
    const month = index + 1
    const lastDay = new Date(Date.UTC(2027, month, 0)).getUTCDate()
    return [
      semiMonthlyPeriod(2027, month, 1, 15),
      semiMonthlyPeriod(2027, month, 16, lastDay),
    ]
  })
    .flat()
    .reverse()
  const tiedPeriods = [
    {
      ...semiMonthlyPeriod(2028, 1, 1, 15),
      id: "period-2028-tie-b",
    },
    {
      ...semiMonthlyPeriod(2028, 1, 1, 15),
      id: "period-2028-tie-a",
    },
  ]
  const requestedPages: string[] = []
  await page.route("**/api/payroll/periods**", async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const requestedYear = Number(url.searchParams.get("year"))
    if (request.method() !== "GET" || ![2027, 2028].includes(requestedYear))
      return route.fallback()
    requestedPages.push(url.search)
    const pageNumber = Number(url.searchParams.get("page"))
    const pageSize = 10
    const rowsForYear = requestedYear === 2027 ? periods : tiedPeriods
    return route.fulfill({
      json: {
        rows: rowsForYear.slice(
          (pageNumber - 1) * pageSize,
          pageNumber * pageSize,
        ),
        total: rowsForYear.length,
        page: pageNumber,
        pageSize,
      },
    })
  })
  await page.route("**/api/payroll/runs", async (route) => {
    if (route.request().method() !== "POST") return route.fallback()
    const { periodId } = route.request().postDataJSON() as {
      periodId: string
    }
    const selectedPeriod = tiedPeriods.find(({ id }) => id === periodId)
    if (!selectedPeriod) return route.fulfill({ status: 404 })
    await route.fulfill({
      status: 201,
      json: runFor(selectedPeriod),
    })
  })

  await page.goto("/module/payroll/runs")
  await page.getByRole("button", { name: "Create draft run" }).click()
  const panel = page.getByRole("dialog")
  const yearInput = page.getByRole("spinbutton", {
    name: "Payroll period year",
  })
  await yearInput.fill("2027")
  await expect(
    panel.getByRole("combobox", { name: "Choose payroll period" }),
  ).toBeVisible()
  expect(requestedPages).toEqual([
    "?page=1&year=2027",
    "?page=2&year=2027",
    "?page=3&year=2027",
  ])

  const periodSelect = panel.getByRole("combobox", {
    name: "Choose payroll period",
  })
  await page.setViewportSize({ width: 1280, height: 800 })
  const yearBounds = await yearInput.boundingBox()
  const periodBounds = await periodSelect.boundingBox()
  expect(yearBounds).not.toBeNull()
  expect(periodBounds).not.toBeNull()
  expect(Math.abs(yearBounds!.width - periodBounds!.width)).toBeLessThanOrEqual(
    1,
  )
  await page.setViewportSize({ width: 768, height: 800 })
  await expect(
    page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).resolves.toBe(true)
  const tabletYearBounds = await yearInput.boundingBox()
  const tabletPeriodBounds = await periodSelect.boundingBox()
  expect(tabletYearBounds).not.toBeNull()
  expect(tabletPeriodBounds).not.toBeNull()
  expect(
    Math.abs(tabletYearBounds!.width - tabletPeriodBounds!.width),
  ).toBeLessThanOrEqual(1)

  await page.setViewportSize({ width: 390, height: 620 })
  await expect(
    page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).resolves.toBe(true)
  await periodSelect.focus()
  await page.keyboard.press("Enter")
  const listbox = page.getByRole("listbox")
  await expect(listbox).toBeVisible()
  const options = listbox.getByRole("option")
  await expect(options).toHaveCount(24)
  await expect(options).toHaveText([
    "January 1–15, 2027",
    "January 16–31, 2027",
    "February 1–15, 2027",
    "February 16–28, 2027",
    "March 1–15, 2027",
    "March 16–31, 2027",
    "April 1–15, 2027",
    "April 16–30, 2027",
    "May 1–15, 2027",
    "May 16–31, 2027",
    "June 1–15, 2027",
    "June 16–30, 2027",
    "July 1–15, 2027",
    "July 16–31, 2027",
    "August 1–15, 2027",
    "August 16–31, 2027",
    "September 1–15, 2027",
    "September 16–30, 2027",
    "October 1–15, 2027",
    "October 16–31, 2027",
    "November 1–15, 2027",
    "November 16–30, 2027",
    "December 1–15, 2027",
    "December 16–31, 2027",
  ])
  const menuBounds = await listbox.boundingBox()
  expect(menuBounds).not.toBeNull()
  expect(menuBounds!.x).toBeGreaterThanOrEqual(0)
  expect(menuBounds!.x + menuBounds!.width).toBeLessThanOrEqual(390)
  expect(menuBounds!.y).toBeGreaterThanOrEqual(0)
  expect(menuBounds!.y + menuBounds!.height).toBeLessThanOrEqual(620)
  await expect(
    page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).resolves.toBe(true)
  const firstOptionBounds = await options.first().boundingBox()
  expect(firstOptionBounds).not.toBeNull()
  expect(firstOptionBounds!.y).toBeGreaterThanOrEqual(menuBounds!.y)
  expect(firstOptionBounds!.y + firstOptionBounds!.height).toBeLessThanOrEqual(
    menuBounds!.y + menuBounds!.height,
  )

  await page.keyboard.press("End")
  const lastOption = listbox.getByRole("option", {
    name: "December 16–31, 2027",
  })
  await expect(lastOption).toBeVisible()
  const lastOptionBounds = await lastOption.boundingBox()
  expect(lastOptionBounds).not.toBeNull()
  expect(lastOptionBounds!.y).toBeGreaterThanOrEqual(menuBounds!.y)
  expect(lastOptionBounds!.y + lastOptionBounds!.height).toBeLessThanOrEqual(
    menuBounds!.y + menuBounds!.height,
  )
  await page.keyboard.press("Enter")
  await expect(periodSelect).toBeFocused()
  const selectedSummary = panel.getByRole("region", {
    name: "Selected period",
  })
  await expect(selectedSummary).toContainText("December 16–31, 2027")
  await expect(selectedSummary).toContainText("Semi-monthly")
  await expect(selectedSummary).toContainText("Dec 16–31, 2027")

  await page.keyboard.press("Enter")
  await expect(listbox).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(listbox).toHaveCount(0)
  await expect(periodSelect).toBeFocused()

  await yearInput.fill("2028")
  await expect.poll(() => requestedPages).toContain("?page=1&year=2028")
  await periodSelect.focus()
  await page.keyboard.press("Enter")
  await expect(listbox.getByRole("option")).toHaveCount(2)
  await expect(listbox.getByRole("option")).toHaveText([
    "January 1–15, 2028",
    "January 1–15, 2028",
  ])
  await page.keyboard.press("Home")
  await page.keyboard.press("Enter")
  const tieCreateRequest = page.waitForRequest(
    (request) =>
      request.method() === "POST" &&
      new URL(request.url()).pathname === "/api/payroll/runs",
  )
  await panel.getByRole("button", { name: "Create draft", exact: true }).click()
  expect((await tieCreateRequest).postDataJSON()).toEqual({
    periodId: "period-2028-tie-a",
  })
  expect(requestedPages).toEqual([
    "?page=1&year=2027",
    "?page=2&year=2027",
    "?page=3&year=2027",
    "?page=1&year=2028",
  ])
})

test("Create Draft Run explains when all generated periods already have runs", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  await mockPayrollRuns(page)
  const usedPeriod = {
    ...period(2026, 11),
    run: {
      id: "run-period-2026-11",
      status: "DRAFT",
      createdAt: "2026-11-17T08:00:00.000Z",
      latestCalculation: null,
    },
  }
  await page.route("**/api/payroll/periods**", async (route) => {
    if (route.request().method() !== "GET") return route.fallback()
    const url = new URL(route.request().url())
    if (url.searchParams.get("year") !== "2026") return route.fallback()
    return route.fulfill({
      json: { rows: [usedPeriod], total: 1, page: 1, pageSize: 10 },
    })
  })

  await page.goto("/module/payroll/runs")
  await page.getByRole("button", { name: "Create draft run" }).click()
  const panel = page.getByRole("dialog")
  await expect(
    panel.getByRole("heading", { name: "No available periods" }),
  ).toBeVisible()
  await expect(
    panel.getByText(
      "All generated payroll periods for this year already have associated runs.",
    ),
  ).toBeVisible()
  await expect(
    panel.getByRole("button", { name: /Generate periods for/ }),
  ).toHaveCount(0)
})

test("Create Draft Run keeps actionable load and generation errors open", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  await mockPayrollRuns(page)
  let rejectPeriodLookup = true
  let availability = false
  const availablePeriod = period(2026, 11)
  // PG-039-F001-A004-T004 records both failed generation and exact retry.
  const bodies: unknown[] = []
  let releaseGeneration!: () => void
  const heldGeneration = new Promise<void>((resolve) => {
    releaseGeneration = resolve
  })
  await page.route("**/api/payroll/periods**", async (route) => {
    const request = route.request()
    if (new URL(request.url()).pathname !== "/api/payroll/periods")
      return route.fallback()
    if (request.method() === "GET") {
      if (rejectPeriodLookup)
        return route.fulfill({
          status: 503,
          json: { error: "Period lookup is temporarily unavailable." },
        })
      const rows = availability ? [availablePeriod] : []
      return route.fulfill({
        json: { rows, total: rows.length, page: 1, pageSize: 10 },
      })
    }
    if (request.method() === "POST") {
      bodies.push(request.postDataJSON())
      if (bodies.length > 1) {
        await heldGeneration
        availability = true
        return route.fulfill({
          status: 201,
          json: {
            year: 2026,
            createdCount: 0,
            total: 1,
            rows: [availablePeriod],
          },
        })
      }
      return route.fulfill({
        status: 409,
        json: { error: "No payroll schedule covers the selected year." },
      })
    }
    return route.fallback()
  })

  await page.goto("/module/payroll/runs")
  await page.getByRole("button", { name: "Create draft run" }).click()
  const panel = page.getByRole("dialog")
  await expect(panel.getByRole("alert")).toContainText(
    "Period lookup is temporarily unavailable.",
  )
  rejectPeriodLookup = false
  await panel.getByRole("button", { name: "Try again" }).click()
  await expect(
    panel.getByRole("heading", { name: "No payroll periods generated" }),
  ).toBeVisible()

  await panel.getByRole("button", { name: "Generate periods for 2026" }).click()
  const generationPanel = page.getByRole("dialog")
  await generationPanel
    .getByRole("button", { name: "Generate periods", exact: true })
    .click()
  await expect(generationPanel.getByRole("alert")).toContainText(
    "No payroll schedule covers the selected year.",
  )
  await expect(generationPanel).toBeVisible()
  await expect(
    generationPanel.getByRole("spinbutton", { name: "Payroll calendar year" }),
  ).toHaveValue("2026")
  const generate = generationPanel.getByRole("button", {
    name: "Generate periods",
    exact: true,
  })
  try {
    for (let index = 0; index < 16; index++) {
      if (await generate.evaluate((node) => node === document.activeElement))
        break
      await page.keyboard.press("Tab")
    }
    await expect(generate).toBeFocused()
    await page.keyboard.press("Enter")
    await expect.poll(() => bodies.length).toBe(2)
    await expect(
      generationPanel.getByRole("button", { name: /generating/i }),
    ).toBeDisabled()
    await page.keyboard.press("Enter")
    expect(bodies).toEqual([{ year: 2026 }, { year: 2026 }])
  } finally {
    releaseGeneration()
  }
  await expect(
    page.getByText("Periods are up to date", { exact: true }),
  ).toBeVisible()
  await expect(
    page.getByRole("heading", { name: "Create a Draft Run" }),
  ).toBeVisible()
  await expect(
    page.getByRole("spinbutton", { name: "Payroll period year" }),
  ).toHaveValue("2026")
  await page.getByRole("combobox", { name: "Choose payroll period" }).click()
  await expect(
    page.getByRole("option", { name: "November 2026", exact: true }),
  ).toBeVisible()
  expect(bodies).toEqual([{ year: 2026 }, { year: 2026 }])
})

test("Superadmin can inspect runs read-only", async ({
  page,
  browser,
  baseURL,
}) => {
  await restoreSession(page, "SUPERADMIN")
  await mockPayrollRuns(page, true)
  await page.goto("/module/payroll/runs")

  await expect(
    page.getByRole("heading", { name: "Payroll Runs" }),
  ).toBeVisible()
  await expect(page.getByText("Read only", { exact: true })).toBeVisible()
  await expect(
    page.getByRole("button", { name: "Generate periods" }),
  ).toHaveCount(0)
  await expect(
    page.getByRole("button", { name: "Create draft run" }),
  ).toHaveCount(0)
  await page.getByRole("button", { name: "View 2026-11 payroll run" }).click()
  await expect(page.getByText("This run has not been calculated")).toBeVisible()
  await expect(
    page.getByRole("button", { name: "Calculate draft" }),
  ).toHaveCount(0)
  await expect(page.getByRole("button", { name: "Recalculate" })).toHaveCount(0)

  // PG-039-F001-A001-T001 uses independent sessions for denied entry variants.
  for (const actor of [
    "ADMIN",
    "STAFF",
    "USER",
    "anonymous",
    "inactive",
    "deleted",
    "missing-read",
  ] as const) {
    const context = await browser.newContext({ baseURL })
    try {
      const candidate = await context.newPage()
      if (actor !== "anonymous") {
        const role = actor === "STAFF" || actor === "USER" ? actor : "ADMIN"
        const account =
          actor === "inactive"
            ? { isActive: false }
            : actor === "deleted"
              ? { accountDeletedAt: "2026-01-01T00:00:00.000Z" }
              : actor === "missing-read"
                ? { permissions: [] }
                : undefined
        await restoreSession(candidate, role, { account })
        await mockPayrollRuns(candidate, true)
      }
      const payrollRequests: string[] = []
      candidate.on("request", (request) => {
        if (new URL(request.url()).pathname.startsWith("/api/payroll/"))
          payrollRequests.push(request.method())
      })
      await candidate.goto("/module/payroll/runs")
      if (actor === "ADMIN") {
        await expect(
          candidate.getByRole("heading", { name: "Payroll Runs" }),
        ).toBeVisible()
        await expect(
          candidate.getByRole("button", { name: "Generate periods" }),
        ).toBeVisible()
        await expect(
          candidate.getByRole("button", { name: "Create draft run" }),
        ).toBeVisible()
      } else {
        await expect(candidate).toHaveURL(
          {
            STAFF: /\/module$/,
            USER: /\/dashboard$/,
            anonymous: /\/login$/,
            inactive: /\/module$/,
            deleted: /\/module$/,
            "missing-read": /\/module$/,
          }[actor],
        )
        await expect(
          candidate.getByRole("heading", { name: "Payroll Runs" }),
        ).toHaveCount(0)
        expect(payrollRequests).toEqual([])
      }
    } finally {
      await context.close()
    }
  }
  const revoked = await browser.newContext({ baseURL })
  try {
    const candidate = await revoked.newPage()
    await restoreSession(candidate, "ADMIN")
    await mockPayrollRuns(candidate, true)
    await candidate.goto("/module/payroll/runs")
    await expect(
      candidate.getByRole("heading", { name: "Payroll Runs" }),
    ).toBeVisible()
    for (const endpoint of ["me", "refresh"]) {
      await candidate.route("**/api/auth/" + endpoint, (route) =>
        route.fulfill({
          status: 401,
          json: { error: "Invalid or expired session" },
        }),
      )
    }
    const requests: string[] = []
    candidate.on("request", (request) => {
      if (new URL(request.url()).pathname.startsWith("/api/payroll/"))
        requests.push(request.method())
    })
    await candidate.evaluate(() =>
      window.dispatchEvent(new Event("nexus:account-updated")),
    )
    await expect(candidate).toHaveURL(/\/internal\/login$/)
    await expect(
      candidate.getByRole("heading", { name: "Payroll Runs" }),
    ).toHaveCount(0)
    expect(requests).toEqual([])
  } finally {
    await revoked.close()
  }
})

for (const role of ["STAFF", "USER"] as const)
  test(`${role} cannot enter the Payroll Runs module`, async ({ page }) => {
    await restoreSession(page, role)
    const payrollRequests: string[] = []
    page.on("request", (request) => {
      if (new URL(request.url()).pathname.startsWith("/api/payroll"))
        payrollRequests.push(request.url())
    })

    await page.goto("/module/payroll/runs")
    await expect(page).toHaveURL(role === "USER" ? /\/dashboard$/ : /\/module$/)
    await expect(
      page.getByRole("heading", { name: "Payroll Runs" }),
    ).toHaveCount(0)
    expect(payrollRequests).toEqual([])
  })

for (const scenario of [
  "reviewer",
  "rejecter",
  "preparer",
  "demo-preparer",
  "superadmin",
] as const) {
  test(`Payroll Approvals shows the submitted revision to the ${scenario}`, async ({
    page,
  }) => {
    await restoreSession(
      page,
      scenario === "superadmin" ? "SUPERADMIN" : "ADMIN",
    )
    const baseRun = runFor(period(2026, 11))
    const approvalEvents: {
      id: string
      action: string
      actorId: string
      actorName: string
      reason: string | null
      createdAt: string
    }[] = [
      {
        id: "submission-1",
        action: "PAYROLL_SUBMITTED",
        actorId: "submitter",
        actorName: "Payroll Submitter",
        reason: null,
        createdAt: "2026-12-01T08:00:00.000Z",
      },
    ]
    const submitted = {
      ...summary(1, "revision-1"),
      status: "COMPLETE",
      grossTotal: "42000.00",
      deductionsTotal: "1250.00",
      netTotal: "40750.00",
      calculatedItemCount: 1,
      blockedItemCount: 0,
      approvalEvents,
    }
    const run = {
      ...baseRun,
      demoSelfApprovalEnabled: scenario === "demo-preparer",
      createdBy: {
        ...baseRun.createdBy,
        id:
          scenario === "preparer" || scenario === "demo-preparer"
            ? "actor"
            : "admin-1",
      },
      status: "PENDING_APPROVAL",
      calculationCount: 1,
      latestCalculation: submitted,
      calculationHistory: [submitted],
    }
    // PG-033-F003-A001-T007 and PG-033-F006-A001-T016 extend the role template.
    const marker =
      "Synthetic <pg033-marker id='pg033-marker'>Payroll</pg033-marker>"
    const newer = {
      ...submitted,
      id: "revision-2",
      revision: 2,
      grossTotal: "94000.00",
      netTotal: "92750.00",
      approvalEvents: [],
    }
    if (scenario === "reviewer") {
      await page.addInitScript(() => {
        window.addEventListener("pg033-rendered", () => {
          document.documentElement.dataset.pg033MarkerEvent = "fired"
        })
        customElements.define(
          "pg033-marker",
          class extends HTMLElement {
            connectedCallback() {
              window.dispatchEvent(new Event("pg033-rendered"))
            }
          },
        )
      })
    }
    const itemQueries: URLSearchParams[] = []
    const decisions: { path: string; method: string; body: unknown }[] = []
    let releaseDecision!: () => void
    const decisionGate = new Promise<void>((resolve) => {
      releaseDecision = resolve
    })
    const observeDecision = async () => {
      try {
        await expect.poll(() => decisions.length).toBe(1)
        await expect(
          page
            .getByRole("dialog")
            .last()
            .getByRole("button", { name: "Saving…", exact: true }),
        ).toBeDisabled()
        await page.keyboard.press("Enter")
        expect(decisions).toHaveLength(1)
      } finally {
        releaseDecision()
      }
    }
    await page.route("**/api/payroll/**", async (route) => {
      const { pathname: path, searchParams } = new URL(route.request().url())
      if (path.endsWith("/items")) itemQueries.push(searchParams)
      if (path.endsWith("/approvals") || path.endsWith("/runs"))
        return route.fulfill({
          json: { rows: [run], total: 1, page: 1, pageSize: 10 },
        })
      if (path.endsWith("/items")) {
        const revision =
          searchParams.get("calculationId") === newer.id ? newer : submitted
        return route.fulfill({
          json: {
            rows: [
              {
                ...itemFor(baseRun, revision.revision),
                employeeName:
                  searchParams.get("search") === "Synthetic marker"
                    ? marker
                    : "Morgan Payroll",
                status: "CALCULATED",
                grossAmount: revision.grossTotal,
                deductionsAmount: "1250.00",
                netAmount: revision.netTotal,
                components: [
                  {
                    id: "deduction-line",
                    componentType: "DEDUCTION",
                    status: "CALCULATED",
                    sourceId: "deduction-source",
                    name: "Equipment withholding",
                    amount: "649.95",
                    metadata: {
                      deductionLineageId: "fixture-deduction",
                      scheduled: "1500.00",
                      proposedCollection: "649.95",
                      outstanding: "850.05",
                      allocation: "FIRST_CUTOFF_ONLY",
                      proration: "PRORATABLE",
                      eligibleDays: 7,
                      nominalDays: 10,
                      authorizationStatus: "AUTHORIZED",
                    },
                  },
                  {
                    id: "statutory-line",
                    componentType: "DEDUCTION",
                    status: "CALCULATED",
                    sourceId: "statutory-basis",
                    name: "SSS employee contribution",
                    amount: "500.00",
                    metadata: {
                      statutoryAgency: "SSS",
                      statutoryMonth: "2026-11-01",
                      employerShare: "1010.00",
                      monthlyEmployeeShare: "500.00",
                      monthlyEmployerShare: "1010.00",
                    },
                  },
                  {
                    id: "withholding-line",
                    componentType: "DEDUCTION",
                    status: "CALCULATED",
                    sourceId: "tax-certification",
                    name: "BIR withholding tax",
                    amount: "100.05",
                    metadata: {
                      withholdingTable: "BIR-annex-E-2026-v1",
                      taxable: "21500.00",
                      taxMethod: "PERIODIC",
                      mandatoryEmployee: "500.00",
                      annualBenefitUsed: "20000.00",
                    },
                  },
                ],
              },
            ],
            total: 1,
            page: 1,
            pageSize: 10,
            calculationId: revision.id,
          },
        })
      }
      if (path.endsWith("/approve") || path.endsWith("/reject")) {
        const action = path.endsWith("/approve")
          ? "PAYROLL_APPROVED"
          : "PAYROLL_REJECTED"
        const reason =
          action === "PAYROLL_REJECTED" ? "Payroll totals need review." : null
        expect(route.request().postDataJSON()).toMatchObject({
          calculationId: submitted.id,
          ...(reason ? { reason } : {}),
        })
        decisions.push({
          path,
          method: route.request().method(),
          body: route.request().postDataJSON(),
        })
        if (scenario === "reviewer" || scenario === "rejecter")
          await decisionGate
        run.status = action === "PAYROLL_APPROVED" ? "APPROVED" : "REJECTED"
        approvalEvents.push({
          id: "decision-1",
          action,
          actorId: "reviewer",
          actorName: "Payroll Reviewer",
          reason,
          createdAt: "2026-12-02T08:00:00.000Z",
        })
      }
      return route.fulfill({ json: run })
    })
    await page.goto("/module/payroll/runs")
    await page.getByRole("link", { name: "Approvals", exact: true }).click()
    await expect(page.getByText("Read only", { exact: true })).toHaveCount(
      scenario === "superadmin" ? 1 : 0,
    )
    await expect(
      page.getByRole("heading", { name: "Payroll Approvals" }),
    ).toBeVisible()
    await page
      .getByRole("button", {
        name: "View payroll approval for 2026-11",
      })
      .click()
    await expect(
      page.getByRole("heading", { name: "Approval Details" }),
    ).toBeVisible()
    await expect(
      page.getByText("Nov 1–30, 2026 · Monthly · Revision 1", { exact: true }),
    ).toBeVisible()
    await expect(
      page.getByRole("dialog").getByText("Submission", { exact: true }),
    ).toBeVisible()
    await expect(
      page.getByText("Financial summary", { exact: true }),
    ).toBeVisible()
    await expect(page.getByText("Net pay for approval")).toBeVisible()
    await expect(
      page
        .getByRole("region", { name: "Submission", exact: true })
        .getByText("Payroll Submitter", { exact: true }),
    ).toBeVisible()
    await expect(page.getByText("submission-1", { exact: true })).toBeVisible()
    await expect(page.getByText("₱40,750.00").first()).toBeVisible()
    await expect(page.getByText("₱42,000.00")).toBeVisible()
    await expect(page.getByText("₱1,250.00")).toBeVisible()
    await expect(
      page.getByText("Approval decision", { exact: true }),
    ).toHaveCount(0)
    const footer = page.getByRole("dialog").locator("footer")
    await expect(footer.getByRole("button", { name: "Close" })).toBeVisible()
    await page.getByRole("tab", { name: "Employees", exact: true }).click()
    await expect(page.getByText("Morgan Payroll")).toBeVisible()
    const employeeTable = page.getByRole("table", {
      name: "Employee payroll calculations",
    })
    await expect(employeeTable.getByRole("columnheader")).toHaveText([
      "Employee",
      "Gross Pay",
      "Deductions",
      "Net Pay",
      "Status",
      "Details",
    ])
    if (scenario === "reviewer") {
      const row = employeeTable
        .getByRole("row")
        .filter({ hasText: "Morgan Payroll" })
      const status = row.getByText("Calculated", { exact: true })
      await expect(status).toBeVisible()
      expect(
        await status.evaluate((badge) => badge.scrollWidth),
      ).toBeLessThanOrEqual(await status.evaluate((badge) => badge.clientWidth))
      const details = row.getByRole("button", {
        name: "View employee calculation details for Morgan Payroll",
      })
      await expect(details.locator("svg.lucide-eye")).toBeVisible()
      const viewport = page.viewportSize()!
      await page.setViewportSize({ width: 390, height: 844 })
      await expect(employeeTable.getByRole("columnheader")).toHaveCount(6)
      expect(
        await employeeTable.evaluate(
          (table) => table.scrollWidth > table.clientWidth,
        ),
      ).toBe(true)
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(390)
      expect(itemQueries.length).toBeGreaterThan(0)
      for (const query of itemQueries) {
        expect(query.get("calculationId")).toBe(submitted.id)
        expect(query.get("page")).toBe("1")
        expect(query.get("search")).toBeNull()
      }
      await details.scrollIntoViewIfNeeded()
      const scrollBefore = await employeeTable.evaluate(
        (table) => table.scrollLeft,
      )
      await details.click()
      await expect(
        page.getByRole("group", {
          name: "Morgan Payroll calculation breakdown",
        }),
      ).toContainText("₱40,750.00")
      await expect(
        page.getByText(
          /₱1,500\.00 scheduled.*₱649\.95 proposed.*₱850\.05 outstanding/,
        ),
      ).toBeVisible()
      await expect(
        page.getByText("SSS employee contribution", { exact: true }),
      ).toBeVisible()
      await expect(
        page.getByText(
          /Employer expense and agency liability ₱1,010\.00.*Monthly employee share ₱500\.00/,
        ),
      ).toBeVisible()
      await expect(
        page.getByText("BIR withholding tax", { exact: true }),
      ).toBeVisible()
      await expect(
        page.getByText(
          /Taxable compensation ₱21,500\.00.*Mandatory employee contributions ₱500\.00.*Annual benefit exemption used ₱20,000\.00/,
        ),
      ).toBeVisible()
      await page.getByRole("button", { name: "Back to employees" }).click()
      await expect
        .poll(() => employeeTable.evaluate((table) => table.scrollLeft))
        .toBe(scrollBefore)
      await page.setViewportSize(viewport)
      await expect(details).toBeFocused()
      expect(
        itemQueries.every(
          (query) => query.get("calculationId") === submitted.id,
        ),
      ).toBe(true)
      const employeeSearch = page.getByRole("searchbox", {
        name: "Search employees in this run",
      })
      const earlierCount = itemQueries.length
      await employeeSearch.fill("Synthetic marker")
      const markerButton = employeeTable.getByRole("button", {
        name: `View employee calculation details for ${marker}`,
      })
      await expect(markerButton).toBeVisible()
      expect(
        itemQueries
          .slice(earlierCount)
          .map((query) => [
            query.get("calculationId"),
            query.get("page"),
            query.get("search"),
          ]),
      ).toContainEqual([submitted.id, "1", "Synthetic marker"])
      await markerButton.click()
      await expect(
        page.getByRole("group", { name: `${marker} calculation breakdown` }),
      ).toContainText(marker)
      await expect(page.locator("#pg033-marker")).toHaveCount(0)
      await expect(page.locator("html")).not.toHaveAttribute(
        "data-pg033-marker-event",
        "fired",
      )
      await page.getByRole("button", { name: "Back to employees" }).click()
      await employeeSearch.fill("")
      await expect(row).toBeVisible()
    }
    await expect(
      page.getByRole("columnheader", { name: "Deductions" }),
    ).toBeVisible()
    await expect(page.getByText("₱42,000.00").last()).toBeVisible()
    await expect(page.getByText("₱1,250.00").last()).toBeVisible()
    await expect(page.getByText("₱40,750.00").last()).toBeVisible()
    await page.getByRole("tab", { name: "Approval", exact: true }).click()
    const history = page.getByRole("region", { name: "Approval history" })
    const submissionEntry = history.locator("dl").filter({
      has: page.getByText("Submitted", { exact: true }),
    })
    await expect(submissionEntry.getByRole("term")).toHaveText([
      "Revision",
      "Status",
      "Created by",
      "Date",
    ])
    await expect(submissionEntry.getByRole("definition")).toHaveText([
      "1",
      "Submitted",
      "Payroll Submitter",
      "Dec 1, 2026, 4:00 PM",
    ])
    const footerButtons = footer.getByRole("button")
    const approve = footer.getByRole("button", {
      name: "Approve",
      exact: true,
    })
    const reject = footer.getByRole("button", {
      name: "Reject",
      exact: true,
    })
    const expectedFooterButtons =
      scenario === "reviewer" ||
      scenario === "rejecter" ||
      scenario === "demo-preparer"
        ? ["Close", "Reject", "Approve"]
        : scenario === "preparer"
          ? ["Close", "Reject"]
          : ["Close"]
    expect(
      (await footerButtons.allTextContents()).map((label) => label.trim()),
    ).toEqual(expectedFooterButtons)
    if (scenario === "reviewer" || scenario === "demo-preparer") {
      await reject.click()
      await expect(
        page.getByRole("textbox", { name: "Rejection reason" }),
      ).toHaveAttribute("required")
      await page.getByRole("button", { name: "Cancel", exact: true }).click()
      if (scenario === "reviewer") {
        await expect(reject).toBeFocused()
        expect(decisions).toEqual([])
        await approve.click()
        await page.keyboard.press("Escape")
        await expect(approve).toBeFocused()
        expect(decisions).toEqual([])
      }
      await approve.click()
      const confirmApprove = page
        .getByRole("dialog")
        .last()
        .getByRole("button", { name: "Approve", exact: true })
      await confirmApprove.click()
      if (scenario === "reviewer") await observeDecision()
      await expect(page.getByText("Payroll approved")).toBeVisible()
      if (scenario === "reviewer") {
        expect(decisions).toEqual([
          {
            path: `/api/payroll/runs/${run.id}/approve`,
            method: "POST",
            body: { calculationId: submitted.id, reason: "" },
          },
        ])
      }
      const approvedEntry = history.locator("dl").filter({
        has: page.getByText("Approved", { exact: true }),
      })
      await expect(approvedEntry.getByText("Payroll Reviewer")).toBeVisible()
      if (scenario === "reviewer") {
        run.calculationCount = 2
        run.latestCalculation = newer
        run.calculationHistory = [newer, submitted]
        const earlier = itemQueries.length
        await page.reload()
        await page
          .getByRole("button", { name: "View payroll approval for 2026-11" })
          .click()
        await page.getByRole("tab", { name: "Employees", exact: true }).click()
        await expect(
          employeeTable.getByText("₱40,750.00", { exact: true }),
        ).toBeVisible()
        await expect(
          employeeTable.getByText("₱92,750.00", { exact: true }),
        ).toHaveCount(0)
        expect(
          itemQueries.slice(earlier).map((query) => query.get("calculationId")),
        ).toContain(submitted.id)
        expect(
          itemQueries.slice(earlier).map((query) => query.get("calculationId")),
        ).not.toContain(newer.id)
      }
    } else if (scenario === "rejecter") {
      await reject.click()
      await page
        .getByRole("textbox", { name: "Rejection reason" })
        .fill("  Payroll totals need review.  ")
      const confirmReject = page
        .getByRole("dialog")
        .last()
        .getByRole("button", { name: "Reject", exact: true })
      await confirmReject.click()
      await observeDecision()
      await expect(page.getByText("Payroll rejected")).toBeVisible()
      expect(decisions).toEqual([
        {
          path: `/api/payroll/runs/${run.id}/reject`,
          method: "POST",
          body: {
            calculationId: submitted.id,
            reason: "Payroll totals need review.",
          },
        },
      ])
      const submissionLabel = history.getByText("Submitted", {
        exact: true,
      })
      const rejectionLabel = history.getByText("Rejected", {
        exact: true,
      })
      await expect(submissionLabel).toBeVisible()
      await expect(rejectionLabel).toBeVisible()
      await expect(
        history
          .locator("dl")
          .filter({ has: page.getByText("Rejected", { exact: true }) })
          .getByText("Payroll totals need review.", { exact: true }),
      ).toBeVisible()
      expect(
        await submissionLabel.evaluate(
          (element) => element.getBoundingClientRect().top,
        ),
      ).toBeLessThan(
        await rejectionLabel.evaluate(
          (element) => element.getBoundingClientRect().top,
        ),
      )
      await expect(reject).toHaveCount(0)
    } else {
      await expect(approve).toHaveCount(0)
      if (scenario === "preparer")
        await expect(
          page.getByText(
            "The preparer and calculation author cannot approve this revision.",
          ),
        ).toBeVisible()
      else await expect(reject).toHaveCount(0)
      if (scenario === "preparer") await expect(reject).toBeVisible()
    }
  })
}

test("Payroll Approvals balances its columns and paginates filtered results", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  await page.setViewportSize({ width: 1440, height: 900 })
  const runs = Array.from({ length: 11 }, (_, index) => {
    const baseRun = runFor(period(2026, index + 1))
    const calculation = {
      ...summary(1, `approval-revision-${index + 1}`),
      status: "COMPLETE",
      grossTotal: `${(index + 1) * 10000}.00`,
      deductionsTotal: "1000.00",
      netTotal: `${(index + 1) * 9000}.00`,
      calculatedItemCount: 1,
      blockedItemCount: 0,
      approvalEvents: [
        {
          id: `submission-${index + 1}`,
          action: "PAYROLL_SUBMITTED",
          actorId: "submitter",
          actorName: "Payroll Submitter",
          reason: null,
          createdAt: "2026-12-01T08:00:00.000Z",
        },
      ],
    }
    return {
      ...baseRun,
      status: "PENDING_APPROVAL",
      calculationCount: 2,
      latestCalculation: summary(2, `newer-unsubmitted-${index + 1}`),
      calculationHistory: [
        summary(2, `newer-unsubmitted-${index + 1}`),
        calculation,
      ],
    }
  })
  const requests: {
    page: string
    search: string
    status: string
    frequency: string
  }[] = []
  let pageTwoStarted = false
  let releasePageTwo = () => {}
  const pageTwoGate = new Promise<void>((resolve) => {
    releasePageTwo = resolve
  })

  await page.route("**/api/payroll/**", async (route) => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith("/approvals")) {
      const pageNumber = Number(url.searchParams.get("page") ?? "1")
      const search = url.searchParams.get("search") ?? ""
      const status = url.searchParams.get("status") ?? ""
      const frequency = url.searchParams.get("frequency") ?? ""
      requests.push({
        page: String(pageNumber),
        search,
        status,
        frequency,
      })
      if (pageNumber === 2) {
        pageTwoStarted = true
        await pageTwoGate
      }
      const filtered = runs.filter(
        (run) =>
          (!search ||
            run.period.cutoffLabel
              .toLowerCase()
              .includes(search.toLowerCase())) &&
          (!status || run.status === status) &&
          (!frequency || run.period.frequency === frequency),
      )
      return route.fulfill({
        json: {
          rows: filtered.slice((pageNumber - 1) * 10, pageNumber * 10),
          total: filtered.length,
          page: pageNumber,
          pageSize: 10,
        },
      })
    }
    return route.fulfill({
      json: { rows: [], total: 0, page: 1, pageSize: 10 },
    })
  })

  await page.goto("/module/payroll/runs")
  await page.getByRole("link", { name: "Approvals", exact: true }).click()
  const table = page.getByRole("table", { name: "Payroll runs" })
  await expect(page.getByText("Showing 1–10 of 11 runs")).toBeVisible()
  const headerRow = table.getByRole("rowgroup").first().getByRole("row")
  const dataRow = table.getByRole("row").nth(1)
  const headers = headerRow.getByRole("columnheader")
  await expect(headers).toHaveText([
    "Payroll Period",
    "Submission",
    "Status",
    "Revisions",
    "Net Pay",
    "Employees",
    "Details",
  ])
  const headerTracks = await headerRow.evaluate(
    (element) => getComputedStyle(element).gridTemplateColumns,
  )
  const bodyTracks = await dataRow.evaluate(
    (element) => getComputedStyle(element).gridTemplateColumns,
  )
  expect(bodyTracks).toBe(headerTracks)
  const trackWidths = headerTracks
    .split(" ")
    .map((width) => Number.parseFloat(width))
  expect(trackWidths[4]).toBeGreaterThan(trackWidths[5] * 1.5)
  expect(trackWidths[4]).toBeGreaterThan(trackWidths[6])
  await expect(dataRow.getByRole("cell").nth(3)).toHaveText("1")
  await expect(dataRow.getByRole("cell").nth(4)).toHaveText("₱9,000.00")
  const approvalAction = dataRow.getByRole("button", {
    name: "View payroll approval for 2026-01",
  })
  await expect(approvalAction).toHaveAttribute("data-slot", "button")
  await expect(approvalAction.locator("svg")).toBeVisible()
  await expect(
    approvalAction.getByText("View payroll approval", { exact: true }),
  ).toBeHidden()

  await page.getByRole("button", { name: "Next page", exact: true }).click()
  await expect.poll(() => pageTwoStarted).toBe(true)
  await expect(table).toHaveAttribute("aria-busy", "true")
  await expect(
    page.getByRole("status").filter({ hasText: "Loading payroll runs…" }),
  ).toBeVisible()
  releasePageTwo()
  await expect(page.getByText("Showing 11–11 of 11 runs")).toBeVisible()
  await expect(page.getByText("2026-11", { exact: true })).toBeVisible()
  await expect(
    page.getByRole("button", { name: "Next page", exact: true }),
  ).toBeDisabled()

  await page.setViewportSize({ width: 390, height: 844 })
  const mobileHeaders = table.locator("[role='columnheader']")
  await expect(mobileHeaders.nth(1)).toBeHidden()
  await expect(mobileHeaders.nth(2)).toBeVisible()
  await expect(mobileHeaders.nth(3)).toBeHidden()
  const mobileHeaderTracks = await headerRow.evaluate(
    (element) => getComputedStyle(element).gridTemplateColumns,
  )
  const mobileBodyTracks = await table
    .getByRole("row")
    .nth(1)
    .evaluate((element) => getComputedStyle(element).gridTemplateColumns)
  expect(mobileBodyTracks).toBe(mobileHeaderTracks)

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.getByRole("combobox", { name: "Filter by run status" }).click()
  await page.getByRole("option", { name: "Pending approval" }).click()
  await page.getByRole("combobox", { name: "Filter by frequency" }).click()
  await page.getByRole("option", { name: "Monthly", exact: true }).click()
  const search = page.getByRole("searchbox", { name: "Search payroll runs" })
  await search.fill("2026-10")
  await expect
    .poll(() => requests.at(-1))
    .toMatchObject({
      page: "1",
      search: "2026-10",
      status: "PENDING_APPROVAL",
      frequency: "MONTHLY",
    })
  await expect(page.getByText("Showing 1–1 of 1 runs")).toBeVisible()
  await expect(
    page.getByRole("navigation", { name: "Payroll approval pages" }),
  ).toHaveCount(0)
})

for (const appearance of ["light", "dark"] as const) {
  test(`approved payroll payment schedule in ${appearance} mode`, async ({
    page,
  }, info) => {
    await page.setViewportSize({
      width: appearance === "dark" ? 390 : 1280,
      height: 850,
    })
    await restoreSession(page, "ADMIN")
    await mockPayrollRuns(page, true)
    await page.route("**/api/auth/settings", (route) =>
      route.fulfill({ json: { preferences: { appearance }, sessions: [] } }),
    )
    const run = runFor(period(2026, 11))
    const revision = {
      ...summary(1, "calc-for-scheduling"),
      status: "COMPLETE",
      grossTotal: "100.10",
      netTotal: "100.10",
      calculatedItemCount: 1,
      blockedItemCount: 0,
    }
    let schedule: {
      expectedPaymentDate: string | null
      version: number
    } | null = null
    const view = () => ({
      ...run,
      status: "APPROVED",
      calculationCount: 1,
      paymentScheduleOutstanding: "100.10",
      latestCalculation: { ...revision, paymentSchedule: schedule },
      calculationHistory: [{ ...revision, paymentSchedule: schedule }],
    })
    await page.route(/\/api\/payroll\/runs(?:\?.*)?$/, (route) =>
      route.fulfill({
        json: { rows: [view()], total: 1, page: 1, pageSize: 10 },
      }),
    )
    await page.route("**/api/payroll/runs/" + run.id, (route) =>
      route.fulfill({ json: view() }),
    )
    const expectedDay = (offset: number) =>
      new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(
        new Date(Date.now() + offset * 86400000),
      )
    let requests = 0
    await page.route(
      "**/api/payroll/runs/" + run.id + "/payment-schedule",
      async (route) => {
        const input = route.request().postDataJSON()
        expect(route.request().method()).toBe("PATCH")
        expect(input.calculationId).toBe(revision.id)
        expect(input.version).toBe(requests)
        schedule = {
          expectedPaymentDate: input.expectedPaymentDate,
          version: ++requests,
        }
        await route.fulfill({ json: schedule })
      },
    )
    await page.goto("/module/payroll/runs")
    await page.getByRole("button", { name: "View 2026-11 payroll run" }).click()
    const date = page.getByLabel("New expected payment date")
    await expect(date).toBeVisible()
    await expect(page.getByText("Unscheduled", { exact: true })).toBeVisible()
    await date.fill(expectedDay(2))
    await page.getByRole("button", { name: "Set payment date" }).press("Enter")
    await page.getByRole("button", { name: "Save date" }).click()
    await expect(page.getByText("Scheduled", { exact: true })).toBeVisible()
    await expect(date).toHaveValue(expectedDay(2))
    await date.fill(expectedDay(3))
    await page.getByRole("button", { name: "Reschedule" }).click()
    await page
      .getByLabel("Reason", { exact: true })
      .fill("Payroll processing window moved")
    await page.getByRole("button", { name: "Save date" }).click()
    await expect(date).toHaveValue(expectedDay(3))
    await expect(page.locator("body")).toHaveAttribute(
      "data-portal-appearance",
      appearance,
    )
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      )
      .toBe(true)
    await date.scrollIntoViewIfNeeded()
    await page.screenshot({
      path: info.outputPath("payment-schedule-" + appearance + ".png"),
    })
    await page.getByRole("button", { name: "Remove date" }).click()
    const confirmation = page.getByRole("dialog", {
      name: "Remove expected payment date?",
    })
    await confirmation
      .getByLabel("Reason", { exact: true })
      .fill("Payment date is under review")
    await confirmation.getByRole("button", { name: "Remove date" }).click()
    await expect(page.getByText("Unscheduled", { exact: true })).toBeVisible()
    await expect(date).toHaveValue("")
    expect(requests).toBe(3)
  })
}
