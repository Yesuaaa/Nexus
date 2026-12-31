import { expect, test, type Page } from "@playwright/test"
import { configureRegressionTest, restoreSession } from "./regression-support"

configureRegressionTest()

const runsPath = "/module/payroll/runs"
const listPath = "/api/payroll/runs"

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
      const controlledPath = document.documentElement?.dataset.pg039Deliver
      if (
        controlledPath &&
        (url.pathname + url.search === controlledPath ||
          url.pathname === controlledPath)
      )
        return original(input, { ...init, signal: null })
      return original(input, init)
    }
  })
}

const runs = Array.from({ length: 11 }, (_, index) => {
  const month = String(index + 1).padStart(2, "0")
  return {
    id: `pg039-run-${month}`,
    status: "DRAFT",
    calculationCount: 0,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    createdBy: { id: "admin-1", fullName: "Synthetic Preparer", role: "ADMIN" },
    period: {
      id: `pg039-period-${month}`,
      cutoffLabel: `Synthetic cutoff ${month}`,
      startDate: `2026-${month}-01`,
      endDate: `2026-${month}-28`,
      frequency: "MONTHLY",
      currency: "PHP",
      status: "OPEN",
    },
    latestCalculation: null,
    calculationHistory: [],
  }
})

async function mockRunList(page: Page) {
  const queries: string[] = []
  let fail = false
  await page.route("**/api/payroll/runs?*", async (route) => {
    const url = new URL(route.request().url())
    if (url.pathname !== listPath || route.request().method() !== "GET")
      return route.fallback()
    queries.push(url.search)
    if (fail) {
      fail = false
      return route.fulfill({
        status: 503,
        json: { error: "Synthetic load failure" },
      })
    }
    const pageNumber = Number(url.searchParams.get("page"))
    const search = url.searchParams.get("search")?.toLowerCase() ?? ""
    const status = url.searchParams.get("status")
    const frequency = url.searchParams.get("frequency")
    const matching = runs.filter(
      (run) =>
        run.period.cutoffLabel.toLowerCase().includes(search) &&
        (!status || status === run.status) &&
        (!frequency || frequency === run.period.frequency),
    )
    return route.fulfill({
      json: {
        rows: matching.slice((pageNumber - 1) * 10, pageNumber * 10),
        total: matching.length,
        page: pageNumber,
        pageSize: 10,
      },
    })
  })
  await page.route("**/api/payroll/runs/pg039-run-01", (route) =>
    route.fulfill({ json: runs[0] }),
  )
  await page.route("**/api/payroll/runs/pg039-run-01/items?*", (route) =>
    route.fulfill({
      json: { rows: [], total: 0, page: 1, pageSize: 10, calculationId: null },
    }),
  )
  return {
    queries,
    failNext: () => {
      fail = true
    },
  }
}

test("[PG-039-F001-A002-T002] debounces and paginates settled run queries", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  const fixture = await mockRunList(page)
  await enableControlledObsoleteDelivery(page)
  await page.clock.install()
  await page.goto(runsPath)
  const opener = (month: string) =>
    page.getByRole("button", {
      name: `View Synthetic cutoff ${month} payroll run`,
    })
  const pages = page.getByRole("navigation", { name: "Payroll run pages" })
  await expect(opener("01")).toBeVisible()
  expect([...new Set(fixture.queries)]).toEqual(["?page=1"])

  await page.clock.pauseAt(new Date(Date.now() + 5000))
  const search = page.getByRole("searchbox", { name: "Search payroll runs" })
  const beforeSearch = fixture.queries.length
  await search.fill("  cutoff 11  ")
  await expect(search).toHaveValue("  cutoff 11  ")
  await page.clock.runFor(199)
  expect(fixture.queries).toHaveLength(beforeSearch)
  const dispatched = page.waitForRequest((req) =>
    req.url().endsWith("/api/payroll/runs?page=1&search=cutoff+11"),
  )
  await page.clock.runFor(1)
  await dispatched
  await page.clock.resume()
  await expect(opener("11")).toBeVisible()
  await expect(opener("01")).toHaveCount(0)

  fixture.failNext()
  await search.fill("No matching synthetic cutoff")
  await expect(
    page.getByRole("region", { name: "Payroll run list" }).getByRole("alert"),
  ).toHaveText("Synthetic load failure")
  await page.getByRole("button", { name: "Try again" }).click()
  await expect(
    page.getByText("No payroll runs match your search or filters."),
  ).toBeVisible()
  expect(fixture.queries.slice(-2)).toEqual([
    "?page=1&search=No+matching+synthetic+cutoff",
    "?page=1&search=No+matching+synthetic+cutoff",
  ])
  await page.getByRole("button", { name: "Clear filters" }).click()
  await expect(opener("01")).toBeVisible()
  await page.getByRole("combobox", { name: "Filter by run status" }).click()
  await page.getByRole("option", { name: "Draft", exact: true }).click()
  await expect(opener("01")).toBeVisible()
  expect(fixture.queries.at(-1)).toBe("?page=1&status=DRAFT")
  await page.getByRole("combobox", { name: "Filter by frequency" }).click()
  await page.getByRole("option", { name: "Monthly", exact: true }).click()
  await expect(opener("01")).toBeVisible()
  expect(fixture.queries.at(-1)).toBe("?page=1&status=DRAFT&frequency=MONTHLY")

  const oldQuery =
    "/api/payroll/runs?page=1&search=old&status=DRAFT&frequency=MONTHLY"
  await page.evaluate((path) => {
    document.documentElement.dataset.pg039Deliver = path
  }, oldQuery)
  const entered = latch()
  const release = latch()
  await page.route(
    (url) => url.pathname + url.search === oldQuery,
    async (route) => {
      entered.open()
      await release.wait
      await route.fulfill({
        json: { rows: [runs[0]], total: 1, page: 1, pageSize: 10 },
      })
    },
    { times: 1 },
  )
  try {
    await search.fill("old")
    await entered.wait
    await search.fill("cutoff 11")
    await expect(opener("11")).toBeVisible()
    const delivered = page.waitForResponse((response) =>
      response.url().endsWith(oldQuery),
    )
    release.open()
    await (await delivered).finished()
    await expect(opener("11")).toBeVisible()
    await expect(opener("01")).toHaveCount(0)
  } finally {
    release.open()
  }
  await page.getByRole("button", { name: "Clear filters" }).click()
  await expect(opener("01")).toBeVisible()
  await expect(pages).toBeVisible()
  await pages.getByRole("button", { name: "Next page" }).click()
  await expect(opener("11")).toBeVisible()
  await pages.getByRole("button", { name: "Previous page" }).click()
  await expect(opener("01")).toBeVisible()
  expect(fixture.queries.slice(-2)).toEqual(["?page=2", "?page=1"])
  await pages.getByRole("button", { name: "Next page" }).click()
  await expect(opener("11")).toBeVisible()
  await page.getByRole("combobox", { name: "Filter by run status" }).click()
  await page.getByRole("option", { name: "Draft", exact: true }).click()
  await expect(opener("01")).toBeVisible()
  expect(fixture.queries.at(-1)).toBe("?page=1&status=DRAFT")
  await pages.getByRole("button", { name: "Next page" }).click()
  await expect(opener("11")).toBeVisible()
  await page.getByRole("combobox", { name: "Filter by frequency" }).click()
  await page.getByRole("option", { name: "Monthly", exact: true }).click()
  await expect(opener("01")).toBeVisible()
  expect(fixture.queries.at(-1)).toBe("?page=1&status=DRAFT&frequency=MONTHLY")
})

const responsiveVariants = [
  { container: 479, columns: 2 },
  { container: 480, columns: 5 },
  { container: 481, columns: 5 },
  { container: 759, columns: 5 },
  { container: 760, columns: 7 },
  { container: 761, columns: 7 },
  { viewport: 559, margin: "-20px" },
  { viewport: 560, margin: "-24px" },
  { viewport: 561, margin: "-24px" },
]

for (const variant of responsiveVariants) {
  const label =
    variant.container === undefined
      ? `viewport ${variant.viewport}`
      : `container ${variant.container}`
  test(`[PG-039-F001-A007-T007] measures run grid and drawer at ${label} CSS px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: variant.viewport ?? 1280, height: 900 })
    await restoreSession(page, "ADMIN")
    await mockRunList(page)
    await page.goto(runsPath)
    const region = page.getByRole("region", { name: "Payroll run list" })
    const opener = region.getByRole("button", {
      name: "View Synthetic cutoff 01 payroll run",
    })
    await expect(opener).toBeVisible()
    if (variant.container !== undefined) {
      const width = variant.container
      const table = region.getByRole("table", { name: "Payroll runs" })
      await table.evaluate((element, value) => {
        element.style.boxSizing = "content-box"
        element.style.width = `${value}px`
      }, width)
      const row = region.getByRole("row").filter({
        has: page.getByRole("button", {
          name: "View Synthetic cutoff 01 payroll run",
        }),
      })
      const layout = await row.evaluate((element) => {
        const table = element.closest('[role="table"]')!
        return {
          width: Number.parseFloat(getComputedStyle(table).width),
          columns:
            getComputedStyle(element).gridTemplateColumns.split(" ").length,
          overflow: document.documentElement.scrollWidth > innerWidth,
        }
      })
      expect
        .soft(layout)
        .toEqual({ width, columns: variant.columns, overflow: false })
    }
    for (let index = 0; index < 80; index++) {
      if (await opener.evaluate((node) => node === document.activeElement))
        break
      await page.keyboard.press("Tab")
    }
    await expect(opener).toBeFocused()
    await page.keyboard.press("Enter")
    const drawer = page.getByRole("dialog")
    await expect(drawer).toBeVisible()
    if (variant.viewport !== undefined) {
      const tablist = drawer.getByRole("tablist")
      expect
        .soft(
          await tablist.evaluate((node) => ({
            width: window.innerWidth,
            margin: getComputedStyle(node).marginLeft,
          })),
        )
        .toEqual({ width: variant.viewport, margin: variant.margin })
    }
    await page.keyboard.press("Escape")
    await expect(drawer).toBeHidden()
    await expect(opener).toBeFocused()
  })
}

const firstRun = runs[0]!
const secondRun = runs[1]!
const literalMarker = "<pg039-marker>Synthetic employee</pg039-marker>"

function revision(number: number) {
  return {
    id: "pg039-revision-" + number,
    revision: number,
    status: "COMPLETE",
    calculatedAt: "2026-02-01T00:00:00.000Z",
    currency: "PHP",
    grossTotal: "25000.00",
    deductionsTotal: "0.00",
    netTotal: "25000.00",
    calculatedItemCount: 1,
    reviewItemCount: 0,
    blockedItemCount: 0,
    createdBy: firstRun.createdBy,
    approvalEvents: [],
  }
}

function runDetail(
  history: ReturnType<typeof revision>[],
  status = "CALCULATED",
) {
  return {
    ...firstRun,
    status,
    calculationCount: history.length,
    latestCalculation: history[0] ?? null,
    calculationHistory: history,
  }
}

type Mutation = { method: string; body: unknown }

async function mockDetails(
  page: Page,
  options: { draft?: boolean; marker?: boolean } = {},
) {
  const first = revision(1)
  const second = revision(2)
  let detail = options.draft
    ? runDetail([], "DRAFT")
    : runDetail([second, first])
  const writes = { calculate: [] as Mutation[], submit: [] as Mutation[] }
  const itemReads: string[] = []
  const { queries } = await mockRunList(page)
  await page.route(
    /\/api\/payroll\/runs\/pg039-run-[0-9]+(?:[/?]|$)/,
    async (route) => {
      const request = route.request()
      const url = new URL(request.url())
      const endpoint = url.pathname.slice(listPath.length + 1)
      if (request.method() === "GET" && endpoint === firstRun.id)
        return route.fulfill({ json: detail })
      if (request.method() === "GET" && endpoint === secondRun.id)
        return route.fulfill({ json: secondRun })
      if (request.method() === "GET" && endpoint === secondRun.id + "/items")
        return route.fulfill({
          json: {
            rows: [],
            page: 1,
            pageSize: 10,
            total: 0,
            calculationId: null,
          },
        })
      const selected =
        url.searchParams.get("calculationId") || detail.latestCalculation?.id
      const employeeName = options.marker
        ? literalMarker
        : "Synthetic " + selected
      const item = {
        id: "pg039-employee-item",
        employeeId: "pg039-employee-id",
        employeeNumber: "PG039-EMP-01",
        employeeName,
        employmentType: "FULL_TIME",
        status: "CALCULATED",
        currency: "PHP",
        grossAmount: null,
        deductionsAmount: null,
        netAmount: null,
        compensationSnapshot: [],
        attendanceSnapshot: {
          policyMissing: false,
          expectedWorkdays: [],
          workdays: [],
          overtimeAdjustments: [],
        },
        warnings: [],
        blocks: [],
        calculation: selected === first.id ? first : second,
        components: [
          {
            id: "pg039-base",
            name: options.marker ? literalMarker : "Synthetic base pay",
            componentType: "BASE_PAY",
            status: "CALCULATED",
            amount: "25000.00",
            metadata: null,
          },
        ],
        payslip: null,
        payslipStatus: "NOT_GENERATED",
      }
      const nullItem = {
        ...item,
        id: "pg039-null-revision-item",
        employeeName: "Synthetic null revision 1",
        grossAmount: null,
        deductionsAmount: null,
        netAmount: null,
        components: [],
      }
      if (request.method() === "GET" && endpoint === firstRun.id + "/items") {
        itemReads.push(url.search)
        const rows =
          selected === first.id ? [item, nullItem] : selected ? [item] : []
        const search = url.searchParams.get("search")?.toLowerCase() ?? ""
        const filtered = rows.filter(({ employeeName }) =>
          employeeName.toLowerCase().includes(search),
        )
        const page = Number(url.searchParams.get("page") ?? 1)
        const pageSize = 10
        return route.fulfill({
          json: {
            rows: filtered.slice((page - 1) * pageSize, page * pageSize),
            page,
            pageSize,
            total: filtered.length,
            calculationId: selected ?? null,
          },
        })
      }
      if (
        request.method() === "GET" &&
        endpoint === firstRun.id + "/items/" + item.id
      )
        return route.fulfill({ json: item })
      if (
        request.method() === "GET" &&
        endpoint === firstRun.id + "/items/" + nullItem.id
      )
        return route.fulfill({ json: nullItem })
      if (
        request.method() === "POST" &&
        endpoint.startsWith(firstRun.id + "/")
      ) {
        const action = endpoint.split("/")[1]
        if (action === "calculate" || action === "submit") {
          const attempts = writes[action]
          attempts.push({
            method: request.method(),
            body: request.postDataJSON() as unknown,
          })
          if (attempts.length === 1 && !options.draft)
            return route.fulfill({
              status: 409,
              json: { error: "Synthetic revision conflict" },
            })
          if (action === "calculate") {
            const next = revision(detail.calculationCount + 1)
            detail = runDetail([next, ...detail.calculationHistory])
          } else detail = { ...detail, status: "PENDING_APPROVAL" }
          return route.fulfill({ json: detail })
        }
      }
      return route.fallback()
    },
  )
  return {
    writes,
    queries,
    itemReads,
    setDetail: (value: ReturnType<typeof runDetail>) => {
      detail = value
    },
  }
}

async function openRun(page: Page, ordinal = "01") {
  await page
    .getByRole("button", {
      name: `View Synthetic cutoff ${ordinal} payroll run`,
    })
    .click()
}

test("[PG-039-F001-A006-T006] selects explicit revisions and opens the matching item", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  const { itemReads, writes } = await mockDetails(page)
  await page.goto(runsPath)
  await openRun(page)
  await page.getByRole("tab", { name: "Employees", exact: true }).click()
  await expect(
    page.getByText("Synthetic pg039-revision-2", { exact: true }),
  ).toBeVisible()
  await page.getByRole("tab", { name: "Summary", exact: true }).click()
  await page.getByRole("button", { name: "Revision 1", exact: true }).click()
  await page.getByRole("tab", { name: "Employees", exact: true }).click()
  const opener = page.getByRole("button", {
    name: "View Synthetic pg039-revision-1 calculation",
  })
  await expect(opener).toBeVisible()
  expect(
    itemReads.some(
      (search) =>
        new URLSearchParams(search).get("calculationId") === "pg039-revision-1",
    ),
  ).toBe(true)
  const search = page.getByRole("searchbox", {
    name: "Search employees in this run",
  })
  await search.fill("no matching synthetic employee")
  await expect(
    page.getByText("No employee results in this calculation revision."),
  ).toBeVisible()
  expect(new URLSearchParams(itemReads.at(-1)).get("search")).toBe(
    "no matching synthetic employee",
  )
  await search.fill("")
  await expect(opener).toBeVisible()
  const nullItemOpener = page.getByRole("button", {
    name: "View Synthetic null revision 1 calculation",
  })
  await expect(nullItemOpener).toBeVisible()
  const nullRow = page.getByRole("row").filter({ has: nullItemOpener })
  await expect(nullRow.getByText("—", { exact: true })).toHaveCount(2)
  await nullItemOpener.click()
  await expect(
    page.getByText("No calculation lines were produced.", { exact: true }),
  ).toBeVisible()
  await page.getByRole("button", { name: "Back to employees" }).click()
  await expect(opener).toBeVisible()
  expect(new URLSearchParams(itemReads.at(-1)).get("search") ?? "").toBe("")
  expect(new URLSearchParams(itemReads.at(-1)).get("page") ?? "1").toBe("1")
  expect(new URLSearchParams(itemReads.at(-1)).get("calculationId")).toBe(
    "pg039-revision-1",
  )
  await opener.click()
  await expect(
    page.getByText("Synthetic base pay", { exact: true }),
  ).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(
    page.getByRole("dialog", { name: "Synthetic cutoff 01" }),
  ).toBeVisible()
  expect(writes).toEqual({ calculate: [], submit: [] })
  await expect(opener).toBeFocused()
})

test("[PG-039-F001-A008-T008] preserves revision on failure and recalculates the selected run on retry", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  const { writes, setDetail } = await mockDetails(page)
  await enableControlledObsoleteDelivery(page)
  await page.goto(runsPath)
  await openRun(page)
  const recalculate = page.getByRole("button", {
    name: "Recalculate",
    exact: true,
  })
  await recalculate.click()
  const confirmation = page.getByRole("dialog", {
    name: "Recalculate this draft run?",
  })
  await expect(confirmation).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(confirmation).toBeHidden()
  expect(writes.calculate).toEqual([])
  await recalculate.click()
  await confirmation.getByRole("button", { name: "Recalculate" }).click()
  await expect(confirmation.getByRole("alert")).toHaveText(
    "Synthetic revision conflict",
  )
  await expect(
    page.getByRole("button", {
      name: "Revision 2",
      exact: true,
      includeHidden: true,
    }),
  ).toBeVisible()
  await confirmation.getByRole("button", { name: "Recalculate" }).click()
  await expect(page.getByText("New calculation revision saved")).toBeVisible()
  await expect(
    page.getByRole("button", { name: "Revision 3", exact: true }),
  ).toBeVisible()
  expect(writes.calculate).toEqual([
    { method: "POST", body: null },
    { method: "POST", body: null },
  ])
  await page.getByRole("button", { name: "Revision 1", exact: true }).click()
  await page.getByRole("tab", { name: "Employees", exact: true }).click()
  await expect(
    page.getByText("Synthetic pg039-revision-1", { exact: true }),
  ).toBeVisible()

  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Close", exact: true })
    .last()
    .click()
  setDetail(runDetail([], "DRAFT"))
  const held = latch()
  const arrived = latch()
  const draftWrites: Mutation[] = []
  await page.route(
    `**/api/payroll/runs/${firstRun.id}/calculate`,
    async (route) => {
      const request = route.request()
      draftWrites.push({
        method: request.method(),
        body: request.postDataJSON(),
      })
      arrived.open()
      await held.wait
      const calculated = runDetail([revision(1)])
      setDetail(calculated)
      await route.fulfill({ json: calculated })
    },
  )
  try {
    await openRun(page)
    await page
      .getByRole("button", { name: "Calculate draft", exact: true })
      .click()
    await arrived.wait
    await expect(
      page.getByRole("button", { name: /Calculating/ }),
    ).toBeDisabled()
    await page.keyboard.press("Enter")
    expect(draftWrites).toEqual([{ method: "POST", body: null }])
  } finally {
    held.open()
  }
  await expect(page.getByText("New calculation revision saved")).toBeVisible()

  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Close", exact: true })
    .last()
    .click()
  setDetail(runDetail([], "DRAFT"))
  const calculatePath = `/api/payroll/runs/${firstRun.id}/calculate`
  await page.evaluate((path) => {
    document.documentElement.dataset.pg039Deliver = path
  }, calculatePath)
  const calculateEntered = latch()
  const calculateRelease = latch()
  await page.route(
    `**${calculatePath}`,
    async (route) => {
      writes.calculate.push({
        method: route.request().method(),
        body: route.request().postDataJSON() as unknown,
      })
      calculateEntered.open()
      await calculateRelease.wait
      await route.fulfill({ json: runDetail([revision(1)], "CALCULATED") })
    },
    { times: 1 },
  )
  try {
    await openRun(page)
    await page.getByRole("button", { name: "Calculate draft" }).click()
    await calculateEntered.wait
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Close", exact: true })
      .last()
      .click()
    await openRun(page, "02")
    await expect(
      page.getByText("This run has not been calculated"),
    ).toBeVisible()
    const delivered = page.waitForResponse((response) =>
      response.url().endsWith(calculatePath),
    )
    calculateRelease.open()
    await (await delivered).finished()
    await expect(
      page.getByRole("heading", { name: "Synthetic cutoff 02" }),
    ).toBeVisible()
    await expect(page.getByRole("button", { name: "Revision 1" })).toHaveCount(
      0,
    )
  } finally {
    calculateRelease.open()
  }
  expect(writes.calculate.at(-1)).toEqual({ method: "POST", body: null })
})

test("[PG-039-F001-A009-T009] renders literal snapshot text and keeps the latest run selected", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  const { writes, itemReads } = await mockDetails(page, { marker: true })
  await enableControlledObsoleteDelivery(page)
  await page.addInitScript(() => {
    customElements.define(
      "pg039-marker",
      class extends HTMLElement {
        connectedCallback() {
          document.documentElement.dataset.pg039ElementConnected = "true"
        }
      },
    )
  })
  await page.goto(runsPath)
  await openRun(page)
  await page.getByRole("tab", { name: "Employees", exact: true }).click()
  await expect(page.getByText(literalMarker, { exact: true })).toBeVisible()
  expect(await page.locator("pg039-marker").count()).toBe(0)
  expect(
    await page.locator("html").getAttribute("data-pg039-element-connected"),
  ).toBeNull()
  await page
    .getByRole("button", { name: `View ${literalMarker} calculation` })
    .click()
  const breakdown = page.getByRole("group", {
    name: literalMarker + " calculation breakdown",
  })
  await expect(
    breakdown.getByText(literalMarker, { exact: true }).first(),
  ).toBeVisible()
  expect(await page.locator("pg039-marker").count()).toBe(0)
  await page.getByRole("button", { name: "Back to employees" }).click()
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Close", exact: true })
    .last()
    .click()
  await openRun(page, "02")
  await expect(page.getByText("This run has not been calculated")).toBeVisible()
  await expect(page.getByText(literalMarker, { exact: true })).toHaveCount(0)

  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Close", exact: true })
    .last()
    .click()
  const release = latch()
  const entered = latch()
  await page.route(
    `**/api/payroll/runs/${firstRun.id}`,
    async (route) => {
      entered.open()
      await release.wait
      await route.fulfill({ json: runDetail([revision(1)]) }).catch(() => {})
    },
    { times: 1 },
  )
  const failed = page
    .waitForEvent("requestfailed", {
      predicate: (request) => request.url().endsWith("/" + firstRun.id),
      timeout: 5000,
    })
    .then(
      (request) => request.failure()?.errorText ?? null,
      () => null,
    )
  try {
    await openRun(page)
    await entered.wait
    await page.keyboard.press("Escape")
    await expect(page.getByRole("dialog")).toBeHidden()
    await openRun(page, "02")
    await expect(
      page.getByText("This run has not been calculated"),
    ).toBeVisible()
    expect(await failed).toMatch(/abort/i)
  } finally {
    release.open()
  }
  await expect(
    page.getByRole("heading", { name: "Synthetic cutoff 02" }),
  ).toBeVisible()

  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Close", exact: true })
    .last()
    .click()
  const itemPath = `/api/payroll/runs/${firstRun.id}/items`
  const itemAbortEntered = latch()
  const itemAbortRelease = latch()
  await page.route(
    (url) => url.pathname === itemPath,
    async (route) => {
      itemAbortEntered.open()
      await itemAbortRelease.wait
      await route.fulfill({
        json: {
          rows: [],
          page: 1,
          pageSize: 10,
          total: 0,
          calculationId: null,
        },
      })
    },
    { times: 1 },
  )
  const itemAbort = page
    .waitForEvent("requestfailed", {
      predicate: (request) => new URL(request.url()).pathname === itemPath,
      timeout: 5000,
    })
    .then(
      (request) => request.failure()?.errorText ?? null,
      () => null,
    )
  try {
    await openRun(page)
    await page.getByRole("tab", { name: "Employees", exact: true }).click()
    await itemAbortEntered.wait
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Close", exact: true })
      .last()
      .click()
    await openRun(page, "02")
    await expect(
      page.getByRole("heading", { name: "Synthetic cutoff 02" }),
    ).toBeVisible()
    expect(await itemAbort).toMatch(/abort/i)
  } finally {
    itemAbortRelease.open()
  }

  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Close", exact: true })
    .last()
    .click()
  const obsoleteItemsPath = `/api/payroll/runs/${firstRun.id}/items`
  await page.evaluate((path) => {
    document.documentElement.dataset.pg039Deliver = path
  }, obsoleteItemsPath)
  const obsoleteItemsEntered = latch()
  const obsoleteItemsRelease = latch()
  await page.route(
    (url) => url.pathname === obsoleteItemsPath,
    async (route) => {
      obsoleteItemsEntered.open()
      await obsoleteItemsRelease.wait
      await route.fulfill({
        json: {
          rows: [
            {
              id: "pg039-obsolete-item",
              employeeId: "pg039-obsolete-employee",
              employeeNumber: "PG039-OLD",
              employeeName: "Obsolete old-run employee",
              employmentType: "FULL_TIME",
              status: "CALCULATED",
              currency: "PHP",
              grossAmount: "1.00",
              deductionsAmount: "0.00",
              netAmount: "1.00",
              compensationSnapshot: [],
              attendanceSnapshot: {
                policyMissing: false,
                expectedWorkdays: [],
                workdays: [],
                overtimeAdjustments: [],
              },
              warnings: [],
              blocks: [],
              calculation: revision(2),
              components: [],
              payslip: null,
              payslipStatus: "NOT_GENERATED",
            },
          ],
          page: 1,
          pageSize: 10,
          total: 1,
          calculationId: "pg039-revision-2",
        },
      })
    },
    { times: 1 },
  )
  try {
    await openRun(page)
    await page.getByRole("tab", { name: "Employees", exact: true }).click()
    await obsoleteItemsEntered.wait
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Close", exact: true })
      .last()
      .click()
    await openRun(page, "02")
    await expect(
      page.getByRole("heading", { name: "Synthetic cutoff 02" }),
    ).toBeVisible()
    const delivered = page.waitForResponse((response) => {
      const url = new URL(response.url())
      return url.pathname === obsoleteItemsPath
    })
    obsoleteItemsRelease.open()
    await (await delivered).finished()
    await expect(
      page.getByRole("heading", { name: "Synthetic cutoff 02" }),
    ).toBeVisible()
    await expect(
      page.getByText("Obsolete old-run employee", { exact: true }),
    ).toHaveCount(0)
  } finally {
    obsoleteItemsRelease.open()
  }
  expect(itemReads.length).toBeGreaterThan(0)

  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Close", exact: true })
    .last()
    .click()

  const oldPath = "/api/payroll/runs/" + firstRun.id
  await page.evaluate((path) => {
    document.documentElement.dataset.pg039Deliver = path
  }, oldPath)
  const obsoleteEntered = latch()
  const obsoleteRelease = latch()
  await page.route(
    (url) => url.pathname === oldPath,
    async (route) => {
      obsoleteEntered.open()
      await obsoleteRelease.wait
      await route.fulfill({ json: runDetail([revision(1)]) })
    },
    { times: 1 },
  )
  try {
    await openRun(page)
    await obsoleteEntered.wait
    await page.keyboard.press("Escape")
    await expect(page.getByRole("dialog")).toBeHidden()
    await openRun(page, "02")
    await expect(
      page.getByText("This run has not been calculated"),
    ).toBeVisible()
    const delivered = page.waitForResponse((response) =>
      response.url().endsWith(oldPath),
    )
    obsoleteRelease.open()
    await (await delivered).finished()
    await expect(
      page.getByRole("heading", { name: "Synthetic cutoff 02" }),
    ).toBeVisible()
    await expect(page.getByRole("button", { name: "Revision 1" })).toHaveCount(
      0,
    )
  } finally {
    obsoleteRelease.open()
  }
  expect(writes).toEqual({ calculate: [], submit: [] })
})

test("[PG-039-F001-A010-T010] submits the current revision with exact retry payload and no decision controls", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  const { writes, setDetail } = await mockDetails(page)
  await page.goto(runsPath)
  await openRun(page)
  await page.getByRole("button", { name: "Revision 1", exact: true }).click()
  await page.getByRole("tab", { name: "Approval", exact: true }).click()
  const submit = page.getByRole("button", {
    name: "Submit for Approval",
    exact: true,
  })
  await expect(
    page.getByText("Select the current revision to submit it.", {
      exact: true,
    }),
  ).toBeVisible()
  await expect(submit).toHaveCount(0)
  expect(writes.submit).toEqual([])
  await page.getByRole("tab", { name: "Summary", exact: true }).click()
  await page.getByRole("button", { name: "Revision 2", exact: true }).click()
  await page.getByRole("tab", { name: "Approval", exact: true }).click()
  await submit.click()
  const confirmation = page.getByRole("dialog", {
    name: "Submit payroll for approval?",
  })
  await expect(confirmation).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(confirmation).toBeHidden()
  expect(writes.submit).toEqual([])
  await submit.click()
  await confirmation
    .getByRole("button", { name: "Submit", exact: true })
    .click()
  await expect(
    confirmation.getByText("Synthetic revision conflict", { exact: true }),
  ).toBeVisible()
  await confirmation
    .getByRole("button", { name: "Submit", exact: true })
    .click()
  await expect(
    page.getByText("Pending approval", { exact: true }).first(),
  ).toBeVisible()
  expect(writes.submit).toEqual(
    Array.from({ length: 2 }, () => ({
      method: "POST",
      body: { calculationId: "pg039-revision-2", reason: "" },
    })),
  )
  await expect(
    page.getByRole("button", { name: "Approve", exact: true }),
  ).toHaveCount(0)
  await expect(
    page.getByRole("button", { name: "Reject", exact: true }),
  ).toHaveCount(0)
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Close", exact: true })
    .last()
    .click()
  setDetail(
    runDetail([
      {
        ...revision(2),
        status: "BLOCKED",
        calculatedItemCount: 0,
        blockedItemCount: 1,
      },
    ]),
  )
  await openRun(page)
  await page.getByRole("tab", { name: "Approval", exact: true }).click()
  await expect(
    page.getByText(
      "Resolve all employee calculation issues before submitting.",
      { exact: true },
    ),
  ).toBeVisible()
  await expect(submit).toHaveCount(0)
  expect(writes.submit).toHaveLength(2)
})

test("period freeze requires a reason and a fresh revision before submission", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  const { setDetail } = await mockDetails(page)
  let freezeChangedAt = "2026-02-02T00:00:00.000Z"
  let periodStatus = "OPEN"
  let history = [revision(2), revision(1)]
  const mutations: string[] = []
  const update = (status = "CALCULATED") => {
    const detail = {
      ...runDetail(history, status),
      period: { ...firstRun.period, status: periodStatus, freezeChangedAt },
    }
    setDetail(detail)
    return detail
  }
  await page.route(
    "**/api/payroll/periods/pg039-period-01/*",
    async (route) => {
      const action = new URL(route.request().url()).pathname.split("/").at(-1)
      expect(route.request().method()).toBe("POST")
      expect(route.request().postDataJSON()).toEqual({
        reason: "Synthetic cutoff review",
      })
      mutations.push(action ?? "")
      periodStatus = action === "freeze" ? "FROZEN" : "OPEN"
      freezeChangedAt = "2026-02-03T00:00:00.000Z"
      return route.fulfill({ json: update().period })
    },
  )
  await page.route(
    "**/api/payroll/runs/pg039-run-01/calculate",
    async (route) => {
      expect(route.request().method()).toBe("POST")
      history = [
        { ...revision(3), calculatedAt: "2026-02-04T00:00:00.000Z" },
        ...history,
      ]
      mutations.push("calculate")
      return route.fulfill({ json: update() })
    },
  )
  await page.route("**/api/payroll/runs/pg039-run-01/submit", async (route) => {
    expect(route.request().postDataJSON()).toEqual({
      calculationId: "pg039-revision-3",
      reason: "",
    })
    mutations.push("submit")
    return route.fulfill({ json: update("PENDING_APPROVAL") })
  })
  await page.goto(runsPath)
  await openRun(page)
  const change = async (action: "Freeze" | "Reopen") => {
    await page
      .getByRole("button", { name: action + " period", exact: true })
      .click()
    const modal = page.getByRole("dialog", {
      name: action + " payroll period?",
    })
    const confirm = modal.getByRole("button", {
      name: action + " period",
      exact: true,
    })
    await expect(confirm).toBeDisabled()
    await modal.getByLabel("Reason").fill("Synthetic cutoff review")
    await confirm.click()
  }
  await change("Freeze")
  await expect(
    page.getByText("Recalculate the run before submission.", { exact: true }),
  ).toBeVisible()
  await page.getByRole("tab", { name: "Approval", exact: true }).click()
  await expect(
    page.getByRole("button", { name: "Submit for Approval" }),
  ).toHaveCount(0)
  await page.getByRole("tab", { name: "Summary", exact: true }).click()
  await change("Reopen")
  await expect(
    page.getByText(
      "Freeze the period again and recalculate before submission.",
      { exact: true },
    ),
  ).toBeVisible()
  await change("Freeze")
  await expect(
    page.getByText("Recalculate the run before submission.", { exact: true }),
  ).toBeVisible()
  await page
    .getByRole("button", { name: "Recalculate payroll run", exact: true })
    .click()
  await page
    .getByRole("dialog", { name: "Recalculate this draft run?" })
    .getByRole("button", { name: "Recalculate", exact: true })
    .click()
  await expect(
    page.getByText("Recalculate the run before submission.", { exact: true }),
  ).toHaveCount(0)
  await page.getByRole("tab", { name: "Approval", exact: true }).click()
  await page.getByRole("button", { name: "Submit for Approval" }).click()
  await page
    .getByRole("dialog", { name: "Submit payroll for approval?" })
    .getByRole("button", { name: "Submit", exact: true })
    .click()
  await expect
    .poll(() => mutations)
    .toEqual(["freeze", "reopen", "freeze", "calculate", "submit"])
})
