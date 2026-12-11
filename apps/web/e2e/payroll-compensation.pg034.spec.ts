import {
  expect,
  test,
  type Page,
  type Locator,
  type Route,
} from "@playwright/test"
import {
  accountFor,
  configureRegressionTest,
  restoreSession,
} from "./regression-support"

configureRegressionTest()

const routePath = "/module/payroll/compensation"
const api = "/api/payroll/compensation"
const department = { id: "pg034-engineering", name: "Synthetic Engineering" }
const marker = "PG034 literal <pg034-marker>Compensation</pg034-marker>"
const entry = {
  id: "version-one",
  payType: "MONTHLY",
  baseRate: "72500.10",
  currency: "PHP",
  effectiveFrom: "2026-01-01",
  effectiveTo: null,
  changeReason: "Synthetic starting revision",
  createdAt: "2026-01-01T00:00:00.000Z",
  components: [
    {
      id: "initial-component",
      type: "ALLOWANCE",
      name: "Transport",
      amount: "1250.05",
      calculationType: "FIXED",
    },
  ],
}
function row(
  index = 1,
  name = "Synthetic Employee " + String(index).padStart(2, "0"),
  configured = true,
) {
  return {
    employee: {
      id: "pg034-employee-" + index,
      employeeId: "SYN-" + index,
      fullName: name,
      employmentType: "FULL_TIME",
      status: "ACTIVE",
      department,
    },
    compensation: configured ? entry : null,
    configurationStatus: configured ? "CONFIGURED" : "NOT_CONFIGURED",
  }
}
type Row = ReturnType<typeof row>
type Handler = (
  route: Route,
  path: string,
  query: URLSearchParams,
) => Promise<boolean>

async function mock(page: Page, rows: Row[], handler?: Handler) {
  await page.route("**/api/payroll/periods/current", (route) =>
    route.fulfill({
      json: { today: "2026-05-01", candidate: null, period: null },
    }),
  )
  const hits: {
    method: string
    path: string
    query: URLSearchParams
    body: unknown
  }[] = []
  await page.route("**/api/payroll/compensation**", async (route) => {
    const request = route.request()
    const { pathname, searchParams } = new URL(request.url())
    hits.push({
      method: request.method(),
      path: pathname,
      query: searchParams,
      body: request.postDataJSON(),
    })
    if (await handler?.(route, pathname, searchParams)) return
    if (pathname.endsWith("/additional-earnings"))
      return route.fulfill({
        json: { rows: [], total: 0, page: 1, pageSize: 10 },
      })
    if (pathname === api) {
      const search = searchParams.get("search")?.toLowerCase() || ""
      const page = Number(searchParams.get("page") || "1")
      const filtered = rows.filter(
        ({ employee, compensation, configurationStatus }) =>
          (!search ||
            employee.fullName.toLowerCase().includes(search) ||
            employee.employeeId.toLowerCase().includes(search)) &&
          (!searchParams.has("departmentId") ||
            employee.department.id === searchParams.get("departmentId")) &&
          (!searchParams.has("payType") ||
            compensation?.payType === searchParams.get("payType")) &&
          (!searchParams.has("status") ||
            configurationStatus === searchParams.get("status")),
      )
      return route.fulfill({
        json: {
          rows: filtered.slice((page - 1) * 10, page * 10),
          total: filtered.length,
          page,
          pageSize: 10,
        },
      })
    }
    const found = rows.find(
      ({ employee }) =>
        pathname === api + "/" + employee.id ||
        pathname === api + "/" + employee.id + "/history",
    )
    if (found && pathname.endsWith("/history"))
      return route.fulfill({
        json: { rows: found.compensation ? [found.compensation] : [] },
      })
    if (found)
      return route.fulfill({
        json: {
          employee: { ...found.employee, startDate: "2020-01-01" },
          current: found.compensation,
          future: null,
        },
      })
    return route.fulfill({
      status: 404,
      json: { error: "Unexpected synthetic route" },
    })
  })
  return hits
}

const action = (page: Page, item: Row) =>
  page.getByRole("button", {
    name:
      (item.compensation ? "View" : "Configure") +
      " compensation for " +
      item.employee.fullName,
    exact: true,
  })
const directory = (page: Page) =>
  page.getByRole("region", { name: "Compensation directory" })
const panel = (page: Page) => page.getByRole("dialog").first()
const review = (page: Page) =>
  panel(page).getByRole("button", { name: "Review revision", exact: true })
const confirmation = (page: Page) =>
  page.getByRole("dialog", { name: "Create this compensation revision?" })
const confirm = (page: Page) =>
  confirmation(page).getByRole("button", {
    name: "Apply revision",
    exact: true,
  })
const search = (page: Page) =>
  page.getByRole("searchbox", { name: "Search employees" })

async function keyboardReach(page: Page, target: Locator) {
  for (let step = 0; step < 46; step++) {
    if (await target.evaluate((node) => node === document.activeElement)) break
    await page.keyboard.press("Tab")
  }
  await expect(target).toBeFocused()
}

async function startEdit(page: Page, item: Row) {
  await action(page, item).click()
  await panel(page).getByRole("tab", { name: "Revisions" }).click()
  await panel(page)
    .getByRole("button", {
      name: item.compensation ? "Create revision" : "Configure compensation",
      exact: true,
    })
    .click()
  await expect(
    panel(page).getByRole("heading", { name: "New compensation revision" }),
  ).toBeVisible()
}

async function choose(page: Page, label: string, value: string) {
  await page.getByRole("combobox", { name: label, exact: true }).click()
  await page.getByRole("option", { name: value, exact: true }).click()
}

async function typeDraft(page: Page, reason = "Synthetic reason") {
  await choose(page, "Rate basis", "Monthly")
  await page.getByLabel("Base rate (PHP per month)").fill("42000.10")
  await page.getByLabel("Reason for change").fill(reason)
}

async function departments(page: Page) {
  await page.route("**/api/departments", (route) =>
    route.fulfill({ json: { departments: [department] } }),
  )
}

function barrier() {
  let release!: () => void
  const waiting = new Promise<void>((resolve) => {
    release = resolve
  })
  return { waiting, release }
}

test("saved earning returns to incomplete revision fields without applying it", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  const item = row(1, "Synthetic employee", false)
  const hits = await mock(page, [item])
  await page.route("**/api/payroll/runs?**", (route) =>
    route.fulfill({
      json: {
        rows: [
          {
            id: "draft-run",
            reference: "PR-1",
            status: "DRAFT",
            period: {
              cutoffLabel: "December 1–15, 2026",
              startDate: "2026-12-01",
              isBenefitRelease: false,
            },
          },
        ],
        page: 1,
        pageSize: 10,
        total: 1,
      },
    }),
  )
  await page.route(
    "**/api/payroll/runs/draft-run/benefits/pg034-employee-1",
    (route) =>
      route.fulfill({
        json: { id: "benefit-input", reference: "TEST-BONUS-1" },
      }),
  )
  await page.goto(routePath)
  await startEdit(page, item)
  await page.getByRole("button", { name: "Add item" }).click()
  await page.getByRole("menuitem", { name: "Additional earning" }).click()
  await page.getByRole("combobox", { name: "Applicable payroll run" }).click()
  await page.getByRole("option", { name: "PR-1 · December 1–15, 2026" }).click()
  await choose(page, "Earning classification", "Fixed one-time bonus")
  await page.getByLabel("Bonus amount (PHP)").fill("1000")
  await page.getByRole("button", { name: "Save earning" }).click()
  await expect(
    panel(page).getByRole("heading", { name: "New compensation revision" }),
  ).toBeVisible()
  await expect(review(page)).toBeVisible()
  await expect(confirmation(page)).toHaveCount(0)
  expect(hits.filter(({ method }) => method === "POST")).toHaveLength(0)
})

for (const outcome of ["pending", "calculated", "stale"] as const) {
  test(`saved one-time earning returns to the unfinished revision: ${outcome}`, async ({
    page,
  }) => {
    await restoreSession(page, "ADMIN")
    const item = row(1, "Synthetic employee", false)
    let writes = 0
    const hits = await mock(page, [item], async (route, path) => {
      if (path.endsWith("/additional-earnings")) {
        await route.fulfill({
          json: {
            rows: writes
              ? [
                  {
                    id: "benefit-input",
                    reference: "TEST-BONUS-1",
                    revision: 1,
                    recordedAt: "2026-12-01T00:00:00.000Z",
                    kind: "FIXED_BONUS",
                    amount: "1000.00",
                    earningName: null,
                    run: {
                      reference: "PR-1",
                      period: { cutoffLabel: "December 1–15, 2026" },
                    },
                  },
                ]
              : [],
            total: writes ? 1 : 0,
            page: 1,
            pageSize: 10,
          },
        })
        return true
      }
      if (path.endsWith("/versions") && route.request().method() === "POST") {
        await route.fulfill({ status: 201, json: {} })
        return true
      }
      return false
    })
    await page.route(
      "**/api/payroll/compensation/pg034-employee-1/preview",
      (route) =>
        route.fulfill({
          json: {
            preview:
              outcome === "calculated"
                ? {
                    status: "CALCULATED",
                    grossAmount: "43000.00",
                    deductionsAmount: "0.00",
                    netAmount: "43000.00",
                    blocks: [],
                    warnings: [],
                    components: [
                      {
                        name: "Fixed one-time bonus",
                        amount: "1000.00",
                        status: "CALCULATED",
                        metadata: { benefitInputId: "benefit-input" },
                      },
                    ],
                  }
                : {
                    status: "BLOCKED",
                    grossAmount: null,
                    deductionsAmount: null,
                    netAmount: null,
                    blocks: [
                      {
                        code: "BENEFIT_REVIEW_REQUIRED",
                        message: "Earning requires financial review.",
                      },
                    ],
                    warnings: [],
                    components: [],
                  },
          },
        }),
    )
    await page.route("**/api/payroll/runs?**", (route) =>
      route.fulfill({
        json: {
          rows: [
            {
              id: "draft-run",
              reference: "PR-1",
              status: "DRAFT",
              period: {
                cutoffLabel: "December 1–15, 2026",
                startDate: "2026-12-01",
                isBenefitRelease: false,
              },
            },
          ],
          page: 1,
          pageSize: 10,
          total: 1,
        },
      }),
    )
    let payload: unknown
    await page.route(
      "**/api/payroll/runs/draft-run/benefits/pg034-employee-1",
      (route) => {
        if (route.request().method() === "GET") {
          return route.fulfill({
            json: {
              rows: [
                {
                  id: "benefit-input",
                  reference: "TEST-BONUS-1",
                  details: { kind: "FIXED_BONUS", amount: "1000.00" },
                },
              ],
            },
          })
        }
        writes++
        payload = route.request().postDataJSON()
        return route.fulfill({
          json: { id: "benefit-input", reference: "TEST-BONUS-1" },
        })
      },
    )
    await page.route("**/api/payroll/runs/draft-run/items?**", (route) =>
      route.fulfill({
        json: {
          rows:
            outcome === "pending"
              ? []
              : [
                  {
                    employeeId: item.employee.id,
                    status: "CALCULATED",
                    grossAmount: "2000.00",
                    components: [
                      {
                        status: "CALCULATED",
                        amount: "1000.00",
                        metadata: {
                          benefitInputId:
                            outcome === "stale" ? "old-input" : "benefit-input",
                        },
                      },
                    ],
                  },
                ],
          page: 1,
          pageSize: 10,
          total: outcome === "pending" ? 0 : 1,
          calculationId: outcome === "pending" ? null : "calculation-1",
        },
      }),
    )
    await page.goto(routePath)
    await startEdit(page, item)
    await typeDraft(page, "Preserve this draft")
    await page.getByRole("button", { name: "Add item" }).click()
    await page.getByRole("menuitem", { name: "Additional earning" }).click()
    await page.getByRole("combobox", { name: "Applicable payroll run" }).click()
    await page
      .getByRole("option", { name: "PR-1 · December 1–15, 2026" })
      .click()
    await choose(page, "Earning classification", "Fixed one-time bonus")
    await page.getByLabel("Bonus amount (PHP)").fill("1000")
    await page.getByRole("button", { name: "Save earning" }).click()
    await expect(confirmation(page)).toBeVisible()
    await expect(
      page.getByRole("button", { name: "Save earning" }),
    ).toHaveCount(0)
    expect(writes).toBe(1)
    expect(payload).toMatchObject({ kind: "FIXED_BONUS", amount: "1000.00" })
    await confirmation(page)
      .getByRole("button", { name: "Back to edit" })
      .click()
    await expect(page.getByLabel("Reason for change")).toHaveValue(
      "Preserve this draft",
    )
    await expect(page.getByLabel("Base rate (PHP per month)")).toHaveValue(
      "42,000.10",
    )
    await expect(review(page)).toBeVisible()
    await review(page).click()
    await expect(confirmation(page)).toBeVisible()
    await expect(
      confirmation(page).getByText("Recorded amount: ₱1,000.00"),
    ).toBeVisible()
    if (outcome === "calculated") {
      await expect(
        confirmation(page).getByText("Calculated preview"),
      ).toBeVisible()
      await expect(
        confirmation(page).getByText(
          "Included in the last saved payroll calculation: ₱1,000.00",
        ),
      ).toBeVisible()
    } else {
      await expect(
        confirmation(page).getByText(
          "Review required — payable totals unavailable",
        ),
      ).toBeVisible()
      await expect(
        confirmation(page).getByText(
          /Not included in the last saved calculation/,
        ),
      ).toBeVisible()
      await expect(
        confirmation(page).getByText(
          /Included in the last saved payroll calculation/,
        ),
      ).toHaveCount(0)
    }
    await expect(
      confirmation(page).getByRole("button", { name: "Apply revision" }),
    ).toBeVisible()
    expect(writes).toBe(1)
    await confirmation(page)
      .getByRole("button", { name: "Apply revision" })
      .click()
    await expect(page.getByText("Compensation revision created")).toBeVisible()
    await expect(
      panel(page).getByText("Additional earnings history"),
    ).toBeVisible()
    await expect(
      panel(page).getByText(/PR-1 · December 1–15, 2026 · Record revision 1/),
    ).toBeVisible()
    expect(hits.filter(({ method }) => method === "POST")).toHaveLength(1)
  })
}

for (const appearance of ["light", "dark"] as const) {
  test(`deduction configuration returns to revision review in ${appearance} mode`, async ({
    page,
  }, info) => {
    await restoreSession(page, "ADMIN")
    await page.route("**/api/auth/settings", (route) =>
      route.fulfill({ json: { preferences: { appearance }, sessions: [] } }),
    )
    const item = row(1, "Synthetic employee", false)
    const hits = await mock(page, [item])
    await page.route("**/api/payroll/runs?**", (route) =>
      route.fulfill({ json: { rows: [], total: 0, page: 1, pageSize: 10 } }),
    )
    await page.goto(routePath)
    await startEdit(page, item)
    await typeDraft(page)
    await page.getByRole("button", { name: "Add item" }).click()
    await page.getByRole("menuitem", { name: "Deduction", exact: true }).click()
    const deductions = panel(page).getByRole("group", {
      name: /Recurring deductions/,
    })
    await deductions.getByLabel("Deduction name").fill("Synthetic deduction")
    await deductions.getByLabel("Amount (PHP)", { exact: true }).fill("100")
    await expect(
      deductions.getByRole("button", { name: "Advanced configuration" }),
    ).toHaveAttribute("aria-expanded", "false")
    await review(page).click()
    await expect(panel(page).getByRole("alert")).toContainText(
      "authorization reference",
    )
    for (const [label, value] of [
      ["Deduction amount basis", "Monthly amount"],
      ["Deduction cutoff allocation", "Both cutoffs"],
      ["Deduction proration", "Proratable"],
      ["Deduction authorization status", "Active"],
      ["Partial collection", "Permitted"],
      ["Carry-forward permission", "Prohibited"],
    ])
      await choose(page, label, value)
    await deductions
      .getByLabel("Deduction recipient")
      .fill("Synthetic recipient")
    await deductions
      .getByLabel("Deduction legal basis")
      .fill("Synthetic agreement")
    await deductions
      .getByLabel("Employee authorization reference")
      .fill("SYN-001")
    await deductions.getByLabel("Authorization starts").fill("2026-01-01")
    await page
      .getByRole("dialog")
      .last()
      .screenshot({
        path: info.outputPath("employee-deduction-correction.png"),
        animations: "disabled",
      })
    await deductions
      .getByRole("button", { name: "Done editing configuration" })
      .click()
    await expect(review(page)).toBeVisible()
    await review(page).click()
    await expect(confirmation(page)).toBeVisible()
    await confirmation(page).screenshot({
      path: info.outputPath("employee-revision-review.png"),
      animations: "disabled",
    })
    await confirmation(page)
      .getByRole("button", { name: "Back to edit" })
      .click()
    await expect(deductions.getByLabel("Deduction name")).toHaveValue(
      "Synthetic deduction",
    )
    await expect(review(page)).toBeVisible()
    expect(hits.filter(({ method }) => method === "POST")).toHaveLength(0)
  })

  test(`recurring component entries in ${appearance} mode`, async ({
    page,
  }) => {
    await restoreSession(page, "ADMIN")
    await page.route("**/api/auth/settings", (route) =>
      route.fulfill({ json: { preferences: { appearance }, sessions: [] } }),
    )
    const item = row(1, "Synthetic employee", false)
    const hits = await mock(page, [item])
    await page.goto(routePath)
    await startEdit(page, item)
    const drawer = panel(page)
    const allowances = drawer.getByRole("group", {
      name: /Recurring allowances/,
    })
    const deductions = drawer.getByRole("group", {
      name: /Recurring deductions/,
    })
    await expect(
      allowances.getByText("No recurring allowances configured."),
    ).toBeVisible()
    await expect(
      deductions.getByText("No recurring deductions configured."),
    ).toBeVisible()
    await expect(drawer.getByLabel("Deduction name")).toHaveCount(0)
    await page.getByRole("button", { name: "Add item" }).click()
    await page.getByRole("menuitem", { name: "Allowance", exact: true }).click()
    await page.getByRole("button", { name: "Add item" }).click()
    await page.getByRole("menuitem", { name: "Allowance", exact: true }).click()
    await allowances.getByLabel("Allowance name").nth(0).fill("First allowance")
    await allowances
      .getByLabel("Allowance name")
      .nth(1)
      .fill("Second allowance")
    await allowances
      .getByRole("button", { name: "Remove First allowance" })
      .click()
    await expect(allowances.getByLabel("Allowance name")).toHaveValue(
      "Second allowance",
    )
    await page.getByRole("button", { name: "Add item" }).click()
    await page.getByRole("menuitem", { name: "Deduction", exact: true }).click()
    await page.getByRole("button", { name: "Add item" }).click()
    await page.getByRole("menuitem", { name: "Deduction", exact: true }).click()
    await deductions.getByLabel("Deduction name").nth(0).fill("First deduction")
    await deductions
      .getByLabel("Deduction name")
      .nth(1)
      .fill("Second deduction")
    await deductions
      .getByRole("button", { name: "Advanced configuration" })
      .nth(0)
      .click()
    await deductions
      .getByRole("button", { name: "Advanced configuration" })
      .nth(1)
      .click()
    await expect(
      deductions.getByRole("combobox", { name: "Deduction amount basis" }),
    ).toHaveCount(2)
    await deductions
      .getByRole("combobox", { name: "Deduction amount basis" })
      .nth(0)
      .click()
    await page.getByRole("option", { name: "Monthly amount" }).click()
    await deductions
      .getByRole("combobox", { name: "Deduction amount basis" })
      .nth(1)
      .click()
    await page.getByRole("option", { name: "Per cutoff" }).click()
    await expect(deductions.getByLabel("Amount (PHP per month)")).toBeVisible()
    await expect(deductions.getByLabel("Amount (PHP per cutoff)")).toBeVisible()
    await deductions
      .getByRole("button", { name: "Remove First deduction" })
      .click()
    await expect(deductions.getByLabel("Deduction name")).toHaveValue(
      "Second deduction",
    )
    await expect(deductions.getByLabel("Amount (PHP per cutoff)")).toBeVisible()
    await drawer.getByRole("button", { name: "Close panel" }).click()
    await page.getByRole("button", { name: "Discard changes" }).click()
    await expect(drawer).toBeHidden()
    expect(hits.filter(({ method }) => method === "POST")).toHaveLength(0)
  })

  test(`compensation revision navigation and review in ${appearance} mode`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width: 1440, height: 1050 })
    await page.clock.setFixedTime(new Date("2026-12-10T08:00:00Z"))
    await restoreSession(page, "ADMIN")
    await page.route("**/api/auth/settings", (route) =>
      route.fulfill({ json: { preferences: { appearance }, sessions: [] } }),
    )
    const item = row()
    const current = {
      ...entry,
      effectiveTo: "2026-12-14",
      components: [
        {
          ...entry.components[0],
          allowanceBasis: "MONTHLY",
          allowanceAllocation: "BOTH_CUTOFFS",
          allowanceProration: "PRORATABLE",
          allowanceLineageId: "transport",
        },
        {
          id: "deduction-one",
          type: "RECURRING_DEDUCTION",
          name: "Equipment repayment",
          amount: "200.25",
          calculationType: "FIXED",
          deductionLineageId: "equipment",
          deductionRule: {
            basis: "PER_CUTOFF",
            allocation: "FIRST_CUTOFF_ONLY",
            proration: "NON_PRORATABLE",
            recipient: "Equipment provider",
            legalBasis: "Repayment agreement",
            authorizationReference: "TEST-100",
            authorizationStatus: "AUTHORIZED",
            authorizedFrom: "2026-01-01",
            authorizedThrough: null,
            allowPartial: true,
            allowCarryForward: false,
          },
        },
      ],
    }
    const future = {
      ...current,
      id: "future",
      effectiveFrom: "2026-12-15",
      effectiveTo: null,
    }
    const historical = {
      ...entry,
      id: "old",
      effectiveFrom: "2025-01-01",
      effectiveTo: "2025-12-31",
    }
    const saved: Row["compensation"][] = []
    item.compensation = current
    const hits = await mock(page, [item], async (route, path) => {
      if (path === api + "/" + item.employee.id + "/history") {
        await route.fulfill({
          json: { rows: [...saved, future, current, historical] },
        })
      } else if (path === api + "/" + item.employee.id) {
        await route.fulfill({
          json: {
            employee: item.employee,
            current: {
              ...current,
              components: [
                ...current.components,
                {
                  ...current.components[1],
                  id: "legacy",
                  name: "Legacy deduction",
                  deductionRule: undefined,
                  deductionLineageId: undefined,
                },
              ],
            },
            future,
          },
        })
      } else if (path === api + "/" + item.employee.id + "/loans") {
        await route.fulfill({ json: { rows: [] } })
      } else if (
        path ===
        api + "/" + item.employee.id + "/benefit-installments"
      ) {
        await route.fulfill({ json: { installments: [] } })
      } else if (
        path === api + "/" + item.employee.id + "/versions" &&
        route.request().method() === "POST"
      ) {
        const revision = {
          ...future,
          ...route.request().postDataJSON(),
          id: "saved-revision",
        }
        saved.push(revision)
        await route.fulfill({ status: 201, json: { compensation: revision } })
      } else return false
      return true
    })
    const screenshot = async (name: string) => {
      await page.screenshot({
        path: info.outputPath(`${name}-${appearance}.png`),
        animations: "disabled",
        style: "nextjs-portal { display: none }",
      })
    }
    await page.goto(routePath)
    await expect(page.locator("body")).toHaveAttribute(
      "data-portal-appearance",
      appearance,
    )
    await expect(
      page.getByRole("heading", { name: "Employee Compensation" }),
    ).toBeVisible()
    await expect(
      page.getByText("Compensation Runs", { exact: true }),
    ).toHaveCount(0)
    await search(page).fill("SYN-1")
    await expect(action(page, item)).toBeVisible()
    await screenshot("compensation")
    await action(page, item).click()
    const drawer = panel(page)
    const revisions = drawer.getByRole("tab", { name: "Revisions" })
    const create = drawer.getByRole("button", { name: "Create revision" })
    await expect(
      drawer
        .getByRole("tabpanel", { name: "Overview" })
        .getByText("Equipment repayment")
        .first(),
    ).toBeVisible()
    await screenshot("overview")
    const overview = drawer.getByRole("tabpanel", { name: "Overview" })
    await expect(
      overview.getByText("Unclassified", { exact: true }),
    ).toBeVisible()
    await expect(
      overview.getByText("Monthly amount · Both cutoffs · Proratable").first(),
    ).toBeVisible()
    await expect(drawer.getByText(/No end date/)).toHaveCount(0)
    await expect(
      overview.getByRole("button", { name: "Create revision" }),
    ).toHaveCount(0)
    await revisions.click()
    for (const state of ["Current", "Scheduled", "Historical"])
      await expect(drawer.getByText(state, { exact: true })).toBeVisible()
    await expect(drawer.getByText(/Present/).first()).toBeVisible()
    await screenshot("revisions")
    await create.click()
    await expect(
      drawer.getByRole("heading", { name: "New compensation revision" }),
    ).toBeVisible()
    await screenshot("new-revision")
    await expect(
      drawer.getByText("16 December 2026", { exact: true }),
    ).toBeVisible()
    for (const [basis, unit] of [
      ["Daily", "day"],
      ["Hourly", "hour"],
      ["Monthly", "month"],
    ] as const) {
      await choose(page, "Rate basis", basis)
      await expect(
        drawer.getByLabel(`Base rate (PHP per ${unit})`),
      ).toBeVisible()
    }
    const layout = await drawer.evaluate((element) => {
      const header = element.querySelector("h2")!.getBoundingClientRect()
      const field = element
        .querySelector("#payroll-pay-type")!
        .getBoundingClientRect()
      const footer = element.querySelector("footer")!.getBoundingClientRect()
      return {
        clear: field.top > header.bottom,
        footer: footer.bottom <= innerHeight,
      }
    })
    expect(layout).toEqual({ clear: true, footer: true })
    await drawer.getByRole("button", { name: "Open calendar" }).first().click()
    const calendar = page.getByRole("dialog", { name: "Choose a date" })
    await expect(
      calendar.getByRole("button", { name: "Tuesday, December 15, 2026" }),
    ).toBeDisabled()
    await calendar
      .getByRole("button", { name: "Wednesday, December 16, 2026" })
      .click()
    await drawer.getByLabel("Allowance name").scrollIntoViewIfNeeded()
    await screenshot("allowance")
    await drawer
      .getByRole("group", { name: /Recurring deductions/ })
      .getByRole("button", { name: "Advanced configuration" })
      .click()
    await drawer.getByLabel("Deduction recipient").scrollIntoViewIfNeeded()
    await screenshot("deduction")
    await typeDraft(page, "Adjusted synthetic compensation")
    await review(page).click()
    const dialog = confirmation(page)
    await expect
      .poll(() =>
        dialog.evaluate((element) =>
          Math.round(element.getBoundingClientRect().right),
        ),
      )
      .toBe(1440)
    await expect(
      dialog.getByText(
        `${item.employee.fullName} · ${item.employee.employeeId}`,
      ),
    ).toBeVisible()
    await expect(
      dialog.getByText("16 December 2026", { exact: true }),
    ).toBeVisible()
    await expect(
      dialog.getByText("Adjusted synthetic compensation", { exact: true }),
    ).toBeVisible()
    await expect(dialog.getByText("Unchanged", { exact: true })).toHaveCount(2)
    await expect(dialog.getByText(/TEST-100/)).toBeVisible()
    await screenshot("review")
    await dialog.getByRole("button", { name: "Back to edit" }).click()
    await expect(drawer.getByLabel("Reason for change")).toHaveValue(
      "Adjusted synthetic compensation",
    )
    if (appearance === "dark") {
      await drawer.getByRole("button", { name: "Close panel" }).click()
      await page.getByRole("button", { name: "Discard changes" }).click()
      expect(hits.filter(({ method }) => method === "POST")).toHaveLength(0)
      await expect(drawer).toBeHidden()
    } else {
      await review(page).click()
      await confirm(page).click()
      await expect(
        drawer.getByText("Adjusted synthetic compensation", { exact: true }),
      ).toBeVisible()
      const writes = hits.filter(({ method }) => method === "POST")
      expect(writes).toHaveLength(1)
      expect(writes[0].body).toMatchObject({
        payType: "MONTHLY",
        baseRate: "42000.10",
        effectiveFrom: "2026-12-16",
        changeReason: "Adjusted synthetic compensation",
        components: [
          { name: "Transport", amount: "1250.05", allowanceBasis: "MONTHLY" },
          {
            name: "Equipment repayment",
            amount: "200.25",
            deductionRule: {
              authorizationReference: "TEST-100",
              basis: "PER_CUTOFF",
            },
          },
        ],
      })
      await expect(revisions).toHaveAttribute("aria-selected", "true")
      await expect(
        drawer.getByRole("tab", { name: "Employee loans" }),
      ).toHaveCount(0)
      await expect(
        drawer.getByRole("tab", { name: "Benefit installments" }),
      ).toHaveCount(0)
      await drawer.getByRole("button", { name: "Close panel" }).click()
    }
    await expect(search(page)).toHaveValue("SYN-1")
  })
}

for (const kind of [
  "missing-read",
  "inactive",
  "deleted",
  "anonymous",
] as const) {
  test(`PG-034-F001-A003-T003 admission: ${kind}`, async ({ page }) => {
    if (kind === "missing-read")
      await restoreSession(page, "ADMIN", {
        account: {
          permissions: accountFor("ADMIN").permissions.filter(
            (permission) => permission !== "payroll:read",
          ),
        },
      })
    if (kind === "inactive")
      await restoreSession(page, "ADMIN", { account: { isActive: false } })
    if (kind === "deleted")
      await restoreSession(page, "SUPERADMIN", {
        account: { accountDeletedAt: "2026-05-01T00:00:00.000Z" },
      })
    const hits = await mock(page, [row()])
    await page.goto(routePath)
    await expect(page).toHaveURL(
      (url) => url.pathname === (kind === "anonymous" ? "/login" : "/module"),
    )
    await expect(
      page.getByRole("heading", { name: "Employee Compensation", exact: true }),
    ).toHaveCount(0)
    await expect(
      page.getByRole("button", { name: "Create revision", exact: true }),
    ).toHaveCount(0)
    expect(hits).toEqual([])
  })
}

for (const kind of ["composed filters", "department recovery"] as const) {
  test(`PG-034-F003-A001-T007 ${kind}`, async ({ page }) => {
    await restoreSession(page, "ADMIN")
    let departmentReady = kind !== "department recovery"
    await page.route("**/api/departments", (route) =>
      departmentReady
        ? route.fulfill({ json: { departments: [department] } })
        : route.fulfill({
            status: 503,
            json: { error: "Synthetic picker error" },
          }),
    )
    const rows = Array.from({ length: 22 }, (_, index) =>
      row(index + 1, undefined, index % 2 === 0),
    )
    const hits = await mock(page, rows)
    await page.goto(routePath)
    await expect(action(page, rows[0]!)).toBeVisible()
    if (kind === "department recovery") {
      const warning = page
        .getByRole("alert")
        .filter({ hasText: "Couldn't load the department filter" })
      await expect(warning).toBeVisible()
      await search(page).fill("Employee 01")
      await expect(
        directory(page).getByText("Showing 1–1 of 1 employees"),
      ).toBeVisible()
      const count = hits.length
      departmentReady = true
      await warning.getByRole("button", { name: "Retry", exact: true }).click()
      await expect(warning).toHaveCount(0)
      await page
        .getByRole("combobox", { name: "Filter by department", exact: true })
        .click()
      await expect(
        page.getByRole("option", { name: department.name, exact: true }),
      ).toBeVisible()
      await page.keyboard.press("Escape")
      await expect(search(page)).toHaveValue("Employee 01")
      expect(hits).toHaveLength(count)
      return
    }
    await page.getByRole("button", { name: "Next page" }).click()
    await expect(
      directory(page).getByText("Showing 11–20 of 22 employees"),
    ).toBeVisible()
    await search(page).fill("Employee")
    await expect(
      directory(page).getByText("Showing 1–10 of 22 employees"),
    ).toBeVisible()
    await choose(page, "Filter by department", department.name)
    await choose(page, "Filter by pay type", "Monthly")
    await choose(page, "Filter by configuration status", "Configured")
    await expect(
      directory(page).getByText("Showing 1–10 of 11 employees"),
    ).toBeVisible()
    await expect
      .poll(() => Object.fromEntries(hits.at(-1)!.query))
      .toEqual({
        page: "1",
        search: "Employee",
        departmentId: department.id,
        payType: "MONTHLY",
        status: "CONFIGURED",
      })
    await search(page).fill("no matching employee")
    await expect(
      page.getByText("No compensation configurations found.", { exact: true }),
    ).toBeVisible()
    await page.getByRole("button", { name: "Clear filters" }).click()
    await expect(
      directory(page).getByText("Showing 1–10 of 22 employees"),
    ).toBeVisible()
    await expect
      .poll(() => Object.fromEntries(hits.at(-1)!.query))
      .toEqual({ page: "1" })
    await search(page).fill("no matching employee")
    await expect(
      page.getByText("No employees match your search or filters.", {
        exact: true,
      }),
    ).toBeVisible()
    rows.splice(0)
    await page.getByRole("button", { name: "Clear filters" }).click()
    await expect(
      page.getByText("No employees found.", { exact: true }),
    ).toBeVisible()
    rows.push(row(23, undefined, false))
    await page.reload()
    await expect(
      page
        .getByRole("status")
        .filter({ hasText: "No compensation configurations yet." }),
    ).toBeVisible()
  })
}

const widths = [
  ...[819, 820, 821].map((width) => ({ kind: "container", width })),
  ...[559, 560, 561].map((width) => ({ kind: "filter", width })),
  ...[639, 640, 641].map((width) => ({ kind: "panel", width })),
]

for (const { kind, width } of widths) {
  test(`PG-034-F004-A003-T012 ${kind} at ${width} CSS px`, async ({ page }) => {
    const item = row()
    await page.setViewportSize({
      width: kind === "container" ? 1440 : width,
      height: 900,
    })
    await restoreSession(page, "ADMIN")
    await departments(page)
    await mock(page, [item, row(2, undefined, false)])
    await page.goto(routePath)
    const trigger = action(page, item)
    await expect(trigger).toBeVisible()
    if (kind === "container") {
      const table = directory(page).getByRole("table", {
        name: "Employee compensation",
      })
      const measured = await table.evaluate((el, target) => {
        const owner = [
          el,
          ...(function* parents(node: Element) {
            while (node.parentElement) {
              node = node.parentElement
              yield node
            }
          })(el),
        ].find((node) => getComputedStyle(node).containerType !== "normal")
        if (!(owner instanceof HTMLElement))
          throw new Error("Expected an actual query container")
        owner.style.width = target + "px"
        owner.style.padding = "0"
        owner.style.boxSizing = "content-box"
        return owner.clientWidth
      }, width)
      expect(measured).toBe(width)
      const selected = table.getByRole("row").filter({ has: trigger })
      await expect(selected.getByRole("cell")).toHaveCount(width < 820 ? 6 : 8)
      const positions = await selected
        .getByRole("cell")
        .evaluateAll((cells) =>
          cells.map((cell) => Math.round(cell.getBoundingClientRect().top)),
        )
      expect(new Set(positions).size).toBeGreaterThan(width < 820 ? 1 : 0)
      const compactLabel = selected.getByText("Rate", { exact: true })
      if (width < 820) {
        await expect(compactLabel).toBeVisible()
      } else {
        await expect(compactLabel).toBeHidden()
        const lefts = await selected
          .getByRole("cell")
          .evaluateAll((cells) =>
            cells.map((cell) => Math.round(cell.getBoundingClientRect().left)),
          )
        const headers = await table
          .getByRole("columnheader")
          .evaluateAll((cells) =>
            cells.map((cell) => Math.round(cell.getBoundingClientRect().left)),
          )
        expect(lefts).toEqual(headers)
      }
    }
    if (kind === "filter") {
      expect(
        await page.evaluate(() => ({
          width: innerWidth,
          small: matchMedia("(width < 560px)").matches,
        })),
      ).toEqual({ width, small: width < 560 })
      const applied = await search(page).evaluate((input) => {
        const filter = input.closest('div[class~="max-[560px]:w-full"]')
        if (!filter?.parentElement)
          throw new Error("Expected the responsive filter group")
        return {
          group: Math.round(filter.getBoundingClientRect().width),
          parent: Math.round(
            filter.parentElement.getBoundingClientRect().width,
          ),
        }
      })
      if (width < 560) expect(applied.group).toBe(applied.parent)
      for (const name of [
        "Filter by department",
        "Filter by pay type",
        "Filter by configuration status",
      ]) {
        await expect(
          page.getByRole("combobox", { name, exact: true }),
        ).toBeVisible()
      }
      await expect(
        page.getByRole("combobox", { name: "Filter by department" }),
      ).toBeVisible()
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(kind === "container" ? 1440 : width)
    await keyboardReach(page, trigger)
    await page.keyboard.press("Enter")
    await expect(
      panel(page).getByRole("heading", {
        name: item.employee.fullName,
        exact: true,
      }),
    ).toBeVisible()
    if (kind === "panel") {
      await panel(page).getByRole("tab", { name: "Revisions" }).click()
      await panel(page)
        .getByRole("button", { name: "Create revision", exact: true })
        .click()
      await expect(page.getByLabel("Base rate (PHP per month)")).toBeVisible()
      const sized = await panel(page).evaluate((el) => ({
        width: Math.round(el.getBoundingClientRect().width),
        max: getComputedStyle(el).maxWidth,
        overflow: el.scrollWidth > el.clientWidth,
      }))
      expect(sized).toEqual({
        width: Math.min(width, 640),
        max: width >= 640 ? "640px" : "none",
        overflow: false,
      })
      await page.getByRole("button", { name: "Add item" }).click()
      await page
        .getByRole("menuitem", { name: "Allowance", exact: true })
        .click()
      const allowanceNames = panel(page).getByLabel("Allowance name", {
        exact: true,
      })
      await expect(allowanceNames).toHaveCount(2)
      const tracks = await allowanceNames.last().evaluate((control) => {
        const component = control.closest('div[class*="sm:grid-cols-"]')
        if (!component) throw new Error("Expected compensation component grid")
        return getComputedStyle(component).gridTemplateColumns.split(/\s+/)
          .length
      })
      expect(tracks).toBe(width >= 640 ? 3 : 1)
    }
  })
}

for (const kind of ["invalid form", "component cap"] as const) {
  test(`PG-034-F005-A003-T015 ${kind}`, async ({ page }) => {
    const item = row(1, undefined, false)
    await restoreSession(page, "ADMIN")
    const hits = await mock(page, [item])
    await page.goto(routePath)
    await startEdit(page, item)
    if (kind === "invalid form") {
      await page.getByLabel("Base rate (PHP)").fill("42000.10")
      await page.getByLabel("Reason for change").fill("Synthetic draft")
      await review(page).click()
      await expect(panel(page).getByRole("alert")).toContainText(
        "Choose a rate basis before continuing.",
      )
      await expect(confirmation(page)).toHaveCount(0)
    }
    await typeDraft(page, "")
    if (kind === "invalid form") {
      const rate = page.getByLabel("Base rate (PHP per month)")
      await rate.fill("0")
      await review(page).click()
      await expect(rate).toBeFocused()
      await expect(confirmation(page)).toHaveCount(0)
      await rate.fill("42000.10")
      const date = page.getByLabel("Effective from")
      const current = await date.inputValue()
      // The day before this employee started.
      await date.fill("2019-12-31")
      await review(page).click()
      await expect(date).toBeFocused()
      await expect(confirmation(page)).toHaveCount(0)
      await date.fill(current)
      for (const reason of ["  ", "ab"]) {
        await page.getByLabel("Reason for change").fill(reason)
        await review(page).click()
        await expect(page.getByLabel("Reason for change")).toBeFocused()
        await expect(confirmation(page)).toHaveCount(0)
      }
      await page.getByLabel("Reason for change").fill("abc")
      await page.getByRole("button", { name: "Add item" }).click()
      await page
        .getByRole("menuitem", { name: "Allowance", exact: true })
        .click()
      await page.getByLabel("Allowance name").fill(" ")
      await review(page).click()
      await expect(page.getByLabel("Allowance name")).toBeFocused()
      await expect(confirmation(page)).toHaveCount(0)
      await page.getByLabel("Allowance name").fill("Transient allowance")
      await page
        .getByRole("button", {
          name: "Remove Transient allowance",
          exact: true,
        })
        .click()
      await review(page).click()
      await expect(confirmation(page)).toBeVisible()
    } else {
      await page.getByLabel("Reason for change").fill("r".repeat(500))
      for (let index = 1; index <= 30; index++) {
        await page.getByRole("button", { name: "Add item" }).click()
        await page
          .getByRole("menuitem", { name: "Deduction", exact: true })
          .click()
        await page
          .getByLabel("Deduction name")
          .last()
          .fill("Synthetic deduction " + index)
        await page.getByLabel("Amount (PHP)", { exact: true }).last().fill("0")
      }
      await review(page).click()
      await expect(confirmation(page)).toBeVisible()
      await confirmation(page)
        .getByRole("button", { name: "Back to edit" })
        .click()
      await page.getByRole("button", { name: "Add item" }).click()
      await page
        .getByRole("menuitem", { name: "Allowance", exact: true })
        .click()
      await page.getByLabel("Allowance name").fill("Extra synthetic component")
      await page
        .getByRole("group", { name: /Recurring allowances/ })
        .getByLabel("Amount (PHP)", { exact: true })
        .fill("1")
      await review(page).click()
      await expect(panel(page).getByRole("alert")).toContainText(
        "Enter up to 30 fixed compensation components.",
      )
      await expect(confirmation(page)).toHaveCount(0)
      await page
        .getByRole("button", { name: "Remove Extra synthetic component" })
        .click()
      await expect(page.getByLabel("Deduction name")).toHaveCount(30)
    }
    expect(hits.filter(({ method }) => method === "POST")).toEqual([])
  })
}

for (const kind of ["cancel", "pending", "pre-commit error"] as const) {
  test(`PG-034-F006-A001-T016 ${kind}`, async ({ page }) => {
    const item = row()
    const hold = barrier()
    let calls = 0
    await restoreSession(page, "ADMIN")
    const hits = await mock(page, [item], async (route, path) => {
      if (path !== api + "/" + item.employee.id + "/versions") return false
      calls++
      if (kind === "pending") await hold.waiting
      if (kind === "pre-commit error" && calls === 1) {
        await route.fulfill({
          status: 409,
          json: { error: "Synthetic revision rejected" },
        })
      } else {
        item.compensation = { ...entry, id: "updated", baseRate: "42000.10" }
        await route.fulfill({
          status: 201,
          json: { compensation: item.compensation },
        })
      }
      return true
    })
    try {
      await page.goto(routePath)
      await startEdit(page, item)
      await typeDraft(page)
      await panel(page)
        .getByRole("group", { name: /Recurring allowances/ })
        .getByRole("button", { name: "Advanced configuration" })
        .click()
      await choose(page, "Amount basis", "Monthly amount")
      await choose(page, "Cutoff allocation", "Both cutoffs")
      await choose(page, "Proration", "Proratable")
      await review(page).click()
      await expect(confirmation(page)).toBeVisible()
      if (kind === "cancel") {
        const cancelConfirmation = confirmation(page).getByRole("button", {
          name: "Back to edit",
          exact: true,
        })
        await cancelConfirmation.click()
        await expect(review(page)).toBeFocused()
        await review(page).click()
        await confirmation(page).evaluate((dialog) =>
          Promise.allSettled(
            dialog.getAnimations().map((animation) => animation.finished),
          ),
        )
        await cancelConfirmation.press("Enter")
        await expect(confirmation(page)).toBeHidden()
        await expect(review(page)).toBeFocused()
        await panel(page)
          .getByRole("button", { name: "Cancel", exact: true })
          .click()
        await page.getByRole("button", { name: "Discard changes" }).click()
        await expect(
          panel(page).getByRole("heading", {
            name: item.employee.fullName,
            exact: true,
          }),
        ).toBeVisible()
        expect(calls).toBe(0)
        return
      }
      await confirm(page).click()
      if (kind === "pending") {
        await expect(
          confirmation(page).getByRole("button", { name: "Applying…" }),
        ).toBeDisabled()
        await page.keyboard.press("Enter")
        expect(calls).toBe(1)
        hold.release()
      } else {
        await expect(panel(page).getByRole("alert")).toContainText(
          "Synthetic revision rejected",
        )
        await expect(page.getByLabel("Base rate (PHP per month)")).toHaveValue(
          "42,000.10",
        )
        await expect(page.getByLabel("Reason for change")).toHaveValue(
          "Synthetic reason",
        )
        await expect(
          page.getByText("Compensation revision created", { exact: true }),
        ).toHaveCount(0)
        await review(page).click()
        await confirm(page).click()
      }
      await expect(
        page.getByText("Compensation revision created", { exact: true }),
      ).toBeVisible()
      await expect(
        panel(page).getByText("₱42,000.10", { exact: true }),
      ).toBeVisible()
      const lastWrite = hits.map(({ method }) => method).lastIndexOf("POST")
      await expect
        .poll(() => hits.slice(lastWrite + 1).map(({ path }) => path))
        .toEqual(
          expect.arrayContaining([
            api,
            api + "/" + item.employee.id,
            api + "/" + item.employee.id + "/history",
          ]),
        )
      expect(calls).toBe(kind === "pending" ? 1 : 2)
    } finally {
      hold.release()
    }
  })
}

async function race(
  page: Page,
  kind: "directory race" | "drawer race",
  event: "delivered" | "net::ERR_ABORTED",
) {
  const a = row(1, "Old synthetic")
  const b = row(2, "Current synthetic")
  a.compensation = { ...entry, changeReason: "Obsolete revision reason" }
  b.compensation = {
    ...entry,
    id: "current-revision",
    baseRate: "48000.10",
    changeReason: "Current revision reason",
  }
  const hold = barrier()
  const paths =
    kind === "directory race"
      ? [api]
      : [api + "/" + a.employee.id, api + "/" + a.employee.id + "/history"]
  const events: { path: string; event: string }[] = []
  const match = (url: URL) =>
    paths.includes(url.pathname) &&
    (kind === "drawer race" || url.searchParams.get("search") === "Old")
  if (event === "delivered") {
    await page.addInitScript(
      ({ paths, isList }) => {
        const fetchOriginal = window.fetch.bind(window)
        window.fetch = (request, options) => {
          const url = new URL(
            request instanceof Request ? request.url : String(request),
            location.origin,
          )
          if (
            url.origin === location.origin &&
            paths.includes(url.pathname) &&
            (!isList || url.searchParams.get("search") === "Old")
          ) {
            return fetchOriginal(request, {
              ...options,
              signal: new AbortController().signal,
            })
          }
          return fetchOriginal(request, options)
        }
      },
      { paths, isList: kind === "directory race" },
    )
  }
  page.on("requestfailed", (req) => {
    const url = new URL(req.url())
    if (match(url))
      events.push({
        path: url.pathname,
        event: req.failure()?.errorText || "failed",
      })
  })
  page.on("requestfinished", (req) => {
    const url = new URL(req.url())
    if (match(url)) events.push({ path: url.pathname, event: "delivered" })
  })
  await restoreSession(page, "ADMIN")
  await mock(page, [a, b], async (route, path, query) => {
    if (
      !paths.includes(path) ||
      (kind === "directory race" && query.get("search") !== "Old")
    )
      return false
    events.push({ path, event: "held" })
    await hold.waiting
    events.push({ path, event: "released" })
    const json =
      path === api
        ? { rows: [a], page: 1, pageSize: 10, total: 1 }
        : path.endsWith("/history")
          ? { rows: [a.compensation] }
          : { employee: a.employee, current: a.compensation, future: null }
    await route.fulfill({ json }).catch(() => {})
    return true
  })
  try {
    await page.goto(routePath)
    if (kind === "directory race") await search(page).fill("Old")
    else await action(page, a).click()
    for (const path of paths)
      await expect.poll(() => events).toContainEqual({ path, event: "held" })
    if (kind === "directory race") {
      await search(page).fill("Current")
      await expect(action(page, b)).toBeVisible()
    } else {
      await page.keyboard.press("Escape")
      await action(page, b).click()
      await expect(
        panel(page).getByRole("heading", {
          name: b.employee.fullName,
          exact: true,
        }),
      ).toBeVisible()
    }
    hold.release()
    for (const path of paths)
      await expect.poll(() => events).toContainEqual({ path, event })
    if (kind === "directory race") {
      await expect(action(page, a)).toHaveCount(0)
      await expect(action(page, b)).toBeVisible()
      await expect(
        directory(page).getByRole("cell").filter({ hasText: "₱48,000.10" }),
      ).toBeVisible()
      await expect(
        directory(page).getByRole("cell").filter({ hasText: "₱72,500.10" }),
      ).toHaveCount(0)
    } else {
      await expect(
        panel(page).getByRole("heading", {
          name: a.employee.fullName,
          exact: true,
        }),
      ).toHaveCount(0)
      await expect(
        panel(page).getByRole("heading", {
          name: b.employee.fullName,
          exact: true,
        }),
      ).toBeVisible()
      await expect(
        panel(page).getByText("₱48,000.10", { exact: true }),
      ).toBeVisible()
      await expect(
        panel(page).getByText("Obsolete revision reason", { exact: true }),
      ).toHaveCount(0)
      await panel(page)
        .getByRole("tab", { name: "Revisions", exact: true })
        .click()
      await expect(
        panel(page)
          .getByRole("tabpanel", { name: "Revisions" })
          .getByText("Current revision reason", { exact: true }),
      ).toBeVisible()
      await expect(
        panel(page).getByText("Obsolete revision reason", { exact: true }),
      ).toHaveCount(0)
      await panel(page)
        .getByRole("button", { name: "Create revision", exact: true })
        .click()
      await expect(
        panel(page).getByText(
          "For " + b.employee.fullName + " · " + b.employee.employeeId,
        ),
      ).toBeVisible()
    }
  } finally {
    hold.release()
    await test.info().attach("transport-" + event, {
      body: JSON.stringify(events),
      contentType: "application/json",
    })
  }
}

for (const kind of [
  "directory race",
  "drawer race",
  "directory failure",
  "paired read failure",
] as const) {
  test(`PG-034-F006-A002-T017 ${kind}`, async ({ page, browser, baseURL }) => {
    if (kind === "directory race" || kind === "drawer race") {
      const errors: unknown[] = []
      for (const outcome of ["net::ERR_ABORTED", "delivered"] as const) {
        const context = await browser.newContext({
          baseURL,
          reducedMotion: "reduce",
        })
        try {
          await race(await context.newPage(), kind, outcome)
        } catch (error) {
          errors.push(error)
        } finally {
          await context.close()
        }
      }
      if (errors.length)
        throw new AggregateError(errors, "PG-034 transport branch failed")
      return
    }
    const item = row()
    const failing =
      kind === "directory failure"
        ? api
        : api + "/" + item.employee.id + "/history"
    let recovered = false
    await restoreSession(page, "ADMIN")
    const hits = await mock(page, [item], async (route, path) => {
      if (path !== failing || recovered) return false
      await route.fulfill({
        status: 503,
        json: { error: "Synthetic read unavailable" },
      })
      return true
    })
    await page.goto(routePath)
    if (kind === "paired read failure") await action(page, item).click()
    const area = kind === "directory failure" ? directory(page) : panel(page)
    await expect(area.getByRole("alert")).toContainText(
      "Synthetic read unavailable",
    )
    if (kind === "paired read failure")
      await expect(area.getByText("₱72,500.10", { exact: true })).toHaveCount(0)
    const before = hits.length
    recovered = true
    await area.getByRole("button", { name: "Try again", exact: true }).click()
    await expect(area.getByRole("alert")).toHaveCount(0)
    const returnedRate =
      kind === "directory failure"
        ? area.getByRole("cell").filter({ hasText: "₱72,500.10" })
        : area.getByText("₱72,500.10", { exact: true })
    await expect(returnedRate).toBeVisible()
    expect(hits.slice(before).map(({ path }) => path)).toEqual(
      expect.arrayContaining(
        kind === "directory failure"
          ? [api]
          : [api + "/" + item.employee.id, failing],
      ),
    )
  })
}

test("PG-034-F006-A003-T018 literal name, history and component text", async ({
  page,
}) => {
  const item = row(1, marker)
  item.compensation = {
    ...entry,
    changeReason: marker,
    components: [{ ...entry.components[0]!, name: marker }],
  }
  await page.addInitScript(() => {
    window.addEventListener("pg034-rendered", () => {
      document.documentElement.dataset.pg034MarkerEvent = "fired"
    })
    customElements.define(
      "pg034-marker",
      class extends HTMLElement {
        connectedCallback() {
          window.dispatchEvent(new Event("pg034-rendered"))
        }
      },
    )
  })
  await restoreSession(page, "ADMIN")
  await mock(page, [item])
  await page.goto(routePath)
  await expect(directory(page).getByText(marker, { exact: true })).toBeVisible()
  await action(page, item).click()
  await expect(
    panel(page).getByRole("heading", { name: marker, exact: true }),
  ).toBeVisible()
  await panel(page).getByRole("tab", { name: "Revisions" }).click()
  const history = panel(page).getByRole("tabpanel", { name: "Revisions" })
  await expect(history.getByText(marker, { exact: true })).toHaveCount(2)
  await expect(
    history
      .getByRole("region", { name: "Recurring allowances" })
      .getByText(marker, { exact: true }),
  ).toBeVisible()
  await expect(
    history.getByText("Unclassified allowance", { exact: true }),
  ).toBeVisible()
  await expect(page.locator("pg034-marker")).toHaveCount(0)
  await expect(page.locator("html")).not.toHaveAttribute(
    "data-pg034-marker-event",
    "fired",
  )
})
