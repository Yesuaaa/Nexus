import {
  expect,
  test,
  type Locator,
  type Page,
  type Route,
} from "@playwright/test"
import {
  accountFor,
  configureRegressionTest,
  restoreSession,
} from "./regression-support"

configureRegressionTest()

const approvals = "/module/payroll/approvals"
const root = "/api/payroll"
const queue = root + "/approvals"
const time = "2026-01-01T00:00:00.000Z"
const preparer = {
  id: "preparer",
  fullName: "Synthetic Preparer",
  role: "ADMIN",
}

function fixture(label = "Synthetic January", state = "eligible") {
  const id = label === "Synthetic January" ? "pg033-january" : "pg033-february"
  const submitted = {
    id: id + "-r1",
    revision: 1,
    status:
      state === "blocked"
        ? "BLOCKED"
        : state === "review"
          ? "REVIEW_REQUIRED"
          : "COMPLETE",
    currency: "PHP",
    calculatedAt: time,
    grossTotal: "42500.00",
    deductionsTotal: "1000.00",
    netTotal: "41500.00",
    calculatedItemCount:
      state === "eligible" || state === "stale" || state === "terminal" ? 1 : 0,
    blockedItemCount: Number(state === "blocked"),
    reviewItemCount: Number(state === "review"),
    createdBy: preparer,
    approvalEvents: [
      {
        id: id + "-submit",
        action: "PAYROLL_SUBMITTED",
        actorId: preparer.id,
        actorName: preparer.fullName,
        reason: null as string | null,
        createdAt: time,
      },
    ],
  }
  const latest =
    state === "stale"
      ? { ...submitted, id: id + "-r2", revision: 2, approvalEvents: [] }
      : submitted
  const run = {
    id,
    status: state === "terminal" ? "APPROVED" : "PENDING_APPROVAL",
    calculationCount: latest.revision,
    demoSelfApprovalEnabled: false,
    createdAt: time,
    updatedAt: time,
    createdBy: preparer,
    period: {
      id: id + "-period",
      startDate: "2026-01-01",
      endDate: "2026-01-31",
      cutoffLabel: label,
      frequency: "MONTHLY",
      currency: "PHP",
    },
    latestCalculation: latest,
    calculationHistory: state === "stale" ? [latest, submitted] : [submitted],
  }
  return { run, submitted }
}

type Fixture = ReturnType<typeof fixture>
type Handler = (
  route: Route,
  path: string,
  query: URLSearchParams,
) => Promise<boolean>

function rows<T>(values: T[]) {
  return { rows: values, page: 1, pageSize: 10, total: values.length }
}

function employee(value: Fixture, employeeName: string) {
  return {
    id: value.run.id + "-item",
    employeeId: value.run.id + "-employee",
    employeeNumber: "PG033-EMP",
    employeeName,
    employmentType: "FULL_TIME",
    status: "CALCULATED",
    grossAmount: "42500.00",
    deductionsAmount: "1000.00",
    netAmount: "41500.00",
    currency: "PHP",
    calculation: value.submitted,
    compensationSnapshot: [],
    attendanceSnapshot: {},
    components: [],
    warnings: [],
    blocks: [],
    payslip: null,
  }
}

async function mockPayroll(page: Page, values: Fixture[], handler?: Handler) {
  const hits: string[] = []
  await page.route("**/api/payroll/**", async (route) => {
    const { pathname, searchParams } = new URL(route.request().url())
    hits.push(`${route.request().method()} ${pathname}`)
    if (await handler?.(route, pathname, searchParams)) return
    if (pathname === queue)
      return route.fulfill({ json: rows(values.map(({ run }) => run)) })
    const value = values.find(
      ({ run }) =>
        pathname === `${root}/runs/${run.id}` ||
        pathname === `${root}/runs/${run.id}/items`,
    )
    if (value && pathname.endsWith("/items"))
      return route.fulfill({
        json: {
          ...rows([
            employee(value, value.run.period.cutoffLabel + " Employee"),
          ]),
          calculationId: value.submitted.id,
        },
      })
    if (value) return route.fulfill({ json: value.run })
    return route.fulfill({
      status: 404,
      json: { error: "Unexpected synthetic request" },
    })
  })
  return hits
}

const view = (page: Page, value: Fixture) =>
  page.getByRole("button", {
    name: "View payroll approval for " + value.run.period.cutoffLabel,
  })
const heading = (page: Page) =>
  page.getByRole("heading", { name: "Payroll Approvals", exact: true })
const detail = (page: Page) =>
  page
    .getByRole("dialog")
    .filter({ has: page.getByRole("heading", { name: "Approval Details" }) })
const approve = (panel: Locator) =>
  panel.getByRole("button", { name: "Approve", exact: true })
const reject = (panel: Locator) =>
  panel.getByRole("button", { name: "Reject", exact: true })

for (const actor of [
  "ADMIN",
  "SUPERADMIN",
  "missing-read",
  "inactive",
  "STAFF",
  "USER",
  "anonymous",
] as const) {
  test(`PG-033-F001-A001-T001 route admission: ${actor}`, async ({ page }) => {
    const value = fixture()
    if (actor === "missing-read") {
      await restoreSession(page, "ADMIN", {
        account: {
          permissions: accountFor("ADMIN").permissions.filter(
            (permission) => permission !== "payroll:read",
          ),
        },
      })
    } else if (actor === "inactive") {
      await restoreSession(page, "ADMIN", { account: { isActive: false } })
    } else if (actor !== "anonymous") {
      await restoreSession(page, actor)
    }
    const hits = await mockPayroll(page, [value])
    await page.goto(approvals)
    if (actor === "ADMIN" || actor === "SUPERADMIN") {
      await expect(heading(page)).toBeVisible()
      await expect(
        page.getByRole("link", { name: "Approvals", exact: true }),
      ).toHaveAttribute("href", approvals)
      await expect(view(page, value)).toBeVisible()
      expect(hits).toContain("GET " + queue)
      if (actor === "SUPERADMIN") {
        await expect(page.getByText("Read only", { exact: true })).toBeVisible()
        await view(page, value).click()
        await expect(
          detail(page).getByText("Financial summary", { exact: true }),
        ).toBeVisible()
        await expect(approve(detail(page))).toHaveCount(0)
        await expect(reject(detail(page))).toHaveCount(0)
      }
    } else {
      const path =
        actor === "USER"
          ? "/dashboard"
          : actor === "anonymous"
            ? "/internal/login"
            : "/module"
      await expect(page).toHaveURL((url) => url.pathname === path)
      await expect(heading(page)).toHaveCount(0)
      await expect(view(page, value)).toHaveCount(0)
      expect(hits).toEqual([])
    }
  })
}

for (const width of [559, 560, 561, 899, 900, 901]) {
  test(`PG-033-F002-A002-T005 responsive reachability at ${width} CSS px`, async ({
    page,
  }) => {
    const value = fixture()
    await page.setViewportSize({ width, height: 900 })
    await restoreSession(page, "ADMIN")
    await mockPayroll(page, [value])
    await page.goto(approvals)
    const action = view(page, value)
    await expect(action).toBeVisible()
    const table = page
      .getByRole("region", { name: "Payroll approval queue" })
      .getByRole("table")
    const expected = width < 560 ? 3 : width < 900 ? 5 : 7
    await expect.soft(table.getByRole("columnheader")).toHaveCount(expected)
    const row = table.getByRole("row").filter({ has: action })
    const measurements = await page.evaluate(() => ({
      width: window.innerWidth,
      scroll: document.documentElement.scrollWidth,
      narrow: matchMedia("(width < 560px)").matches,
      compact: matchMedia("(width < 900px)").matches,
    }))
    expect.soft(measurements).toEqual({
      width,
      scroll: width,
      narrow: width < 560,
      compact: width < 900,
    })
    const cellLefts = (locator: Locator) =>
      locator.evaluateAll((cells) =>
        cells.map((cell) => Math.round(cell.getBoundingClientRect().left)),
      )
    expect
      .soft(await cellLefts(row.getByRole("cell")))
      .toEqual(await cellLefts(table.getByRole("columnheader")))
    for (let step = 0; step < 50; step++) {
      if (await action.evaluate((node) => node === document.activeElement))
        break
      await page.keyboard.press("Tab")
    }
    await expect(action).toBeFocused()
    await page.keyboard.press("Enter")
    await expect(
      detail(page).getByText("Financial summary", { exact: true }),
    ).toBeVisible()
  })
}

for (const state of [
  "stale",
  "blocked",
  "review",
  "zero",
  "terminal",
] as const) {
  test(`PG-033-F004-A001-T010 decision visibility: ${state}`, async ({
    page,
  }) => {
    const value = fixture(undefined, state)
    await restoreSession(page, "ADMIN")
    await mockPayroll(page, [value])
    await page.goto(approvals)
    await view(page, value).click()
    const panel = detail(page)
    await expect(
      panel.getByText("Financial summary", { exact: true }),
    ).toBeVisible()
    if (state === "stale" || state === "terminal") {
      await expect(approve(panel)).toHaveCount(0)
      await expect(reject(panel)).toHaveCount(0)
      if (state === "stale")
        await expect(
          panel.getByText(/select the submitted revision to make a decision/i),
        ).toBeVisible()
    } else {
      await expect(approve(panel)).toBeDisabled()
      await expect(reject(panel)).toBeEnabled()
    }
    await expect(
      page.getByRole("button", {
        name: /create draft|recalculate|submit payroll/i,
      }),
    ).toHaveCount(0)
  })
}

for (const failure of ["queue", "detail", "pre-commit"] as const) {
  test(`PG-033-F006-A002-T017 recovery after ${failure} failure`, async ({
    page,
  }) => {
    const value = fixture()
    const detailPath = `${root}/runs/${value.run.id}`
    let attempts = 0
    let mayRecover = false
    const failed =
      failure === "queue"
        ? queue
        : failure === "detail"
          ? detailPath
          : detailPath + "/reject"
    await restoreSession(page, "ADMIN")
    const hits = await mockPayroll(page, [value], async (route, path) => {
      if (path !== failed) return false
      attempts++
      if (mayRecover) return false
      await route.fulfill({
        status: 503,
        json: { error: "Synthetic temporary failure" },
      })
      return true
    })
    await page.goto(approvals)
    if (failure === "queue") {
      await expect(
        page
          .getByRole("alert")
          .filter({ hasText: "Synthetic temporary failure" }),
      ).toBeVisible()
      mayRecover = true
      await page.getByRole("button", { name: "Try again" }).click()
    }
    await view(page, value).click()
    if (failure === "detail") {
      await expect(
        detail(page).getByText("Synthetic temporary failure"),
      ).toBeVisible()
      mayRecover = true
      await detail(page)
        .getByRole("button", { name: /try again/i })
        .click()
    }
    await expect(
      detail(page).getByText("Financial summary", { exact: true }),
    ).toBeVisible()
    if (failure === "pre-commit") {
      await reject(detail(page)).click()
      const dialog = page.getByRole("dialog").last()
      const reason = dialog.getByRole("textbox", { name: "Rejection reason" })
      await reason.fill("Synthetic review reason")
      await reject(dialog).click()
      await expect(
        dialog.getByText("Synthetic temporary failure"),
      ).toBeVisible()
      await expect(reason).toHaveValue("Synthetic review reason")
      await expect(reject(dialog)).toBeEnabled()
      await expect(
        page.getByText("Payroll rejected", { exact: true }),
      ).toHaveCount(0)
      await dialog.getByRole("button", { name: "Cancel" }).click()
      await expect(
        detail(page)
          .getByRole("region", { name: "Approval history" })
          .getByText("Submitted", { exact: true }),
      ).toBeVisible()
      await detail(page)
        .getByRole("button", { name: "Close panel", exact: true })
        .click()
      await view(page, value).click()
      await expect(
        detail(page).getByText("Financial summary", { exact: true }),
      ).toBeVisible()
      expect(hits.filter((hit) => hit === "POST " + failed)).toHaveLength(1)
    } else expect(attempts).toBeGreaterThanOrEqual(2)
  })
}

function barrier() {
  let release!: () => void
  const promise = new Promise<void>((resolve) => {
    release = resolve
  })
  return { promise, release }
}

async function obsoleteScenario(
  page: Page,
  expected: "delivered" | "net::ERR_ABORTED",
) {
  const old = fixture()
  const current = fixture("Synthetic February")
  if (expected === "delivered") {
    await page.addInitScript(
      ({ queue, oldItems }) => {
        const original = window.fetch.bind(window)
        window.fetch = (input, init) => {
          const raw = input instanceof Request ? input.url : String(input)
          const url = new URL(raw, location.origin)
          const obsolete =
            url.origin === location.origin &&
            ((url.pathname === queue &&
              url.searchParams.get("search") === "Old") ||
              url.pathname === oldItems)
          return obsolete
            ? original(input, { ...init, signal: new AbortController().signal })
            : original(input, init)
        }
      },
      { queue, oldItems: `${root}/runs/${old.run.id}/items` },
    )
  }
  const queueBarrier = barrier()
  const itemBarrier = barrier()
  const oldRequests: { key: string; event: string }[] = []
  const keyFor = (request: { url(): string }) => {
    const url = new URL(request.url())
    if (url.pathname === queue && url.searchParams.get("search") === "Old")
      return "queue"
    if (url.pathname === `${root}/runs/${old.run.id}/items`) return "items"
    return null
  }
  page.on("requestfailed", (request) => {
    const key = keyFor(request)
    if (key)
      oldRequests.push({
        key,
        event: request.failure()?.errorText ?? "unknown failure",
      })
  })
  page.on("requestfinished", (request) => {
    const key = keyFor(request)
    if (key) oldRequests.push({ key, event: "delivered" })
  })
  await restoreSession(page, "ADMIN")
  await mockPayroll(page, [old, current], async (route, path, query) => {
    if (path === queue && query.get("search") === "Old") {
      oldRequests.push({ key: "queue", event: "held" })
      await queueBarrier.promise
      oldRequests.push({ key: "queue", event: "released" })
      await route.fulfill({ json: rows([old.run]) }).catch(() => {})
      return true
    }
    if (path === queue && query.get("search") === "Current") {
      await route.fulfill({ json: rows([current.run]) })
      return true
    }
    if (path === `${root}/runs/${current.run.id}/approve`) {
      await route.fulfill({
        status: 409,
        json: { error: "Synthetic observation only" },
      })
      return true
    }
    if (path === `${root}/runs/${old.run.id}/items`) {
      oldRequests.push({ key: "items", event: "held" })
      await itemBarrier.promise
      oldRequests.push({ key: "items", event: "released" })
      await route
        .fulfill({
          json: {
            ...rows([employee(old, "Obsolete synthetic employee")]),
            calculationId: old.submitted.id,
          },
        })
        .catch(() => {})
      return true
    }
    return false
  })
  try {
    await page.goto(approvals)
    await expect(view(page, old)).toBeVisible()
    const search = page.getByRole("searchbox", { name: "Search payroll runs" })
    await search.fill("Old")
    await expect
      .poll(() => oldRequests)
      .toContainEqual({ key: "queue", event: "held" })
    await search.fill("Current")
    await expect(view(page, old)).toHaveCount(0)
    await expect(view(page, current)).toBeVisible()
    queueBarrier.release()
    await expect
      .poll(() => oldRequests)
      .toContainEqual({ key: "queue", event: expected })
    await expect(view(page, old)).toHaveCount(0)

    await search.fill("")
    await view(page, old).click()
    await detail(page).getByRole("tab", { name: "Employees" }).click()
    await expect
      .poll(() => oldRequests)
      .toContainEqual({ key: "items", event: "held" })
    await detail(page)
      .getByRole("button", { name: "Close panel", exact: true })
      .click()
    await view(page, current).click()
    await detail(page).getByRole("tab", { name: "Employees" }).click()
    await expect(
      detail(page).getByText("Synthetic February Employee", { exact: true }),
    ).toBeVisible()
    itemBarrier.release()
    await expect
      .poll(() => oldRequests)
      .toContainEqual({ key: "items", event: expected })
    await expect(
      detail(page).getByText("Obsolete synthetic employee", { exact: true }),
    ).toHaveCount(0)
    await expect(
      detail(page).getByText("Synthetic February Employee", { exact: true }),
    ).toBeVisible()
    const employeeTable = detail(page).getByRole("table", {
      name: "Employee payroll calculations",
    })
    await expect(employeeTable.getByRole("row")).toHaveCount(2)
    await detail(page).getByRole("tab", { name: "Approval" }).click()
    await expect(
      detail(page)
        .getByRole("region", { name: "Approval history" })
        .getByText("Submitted", { exact: true }),
    ).toBeVisible()
    await expect(approve(detail(page))).toBeEnabled()
    await approve(detail(page)).click()
    const sent = page.waitForRequest(
      (request) =>
        request.method() === "POST" &&
        new URL(request.url()).pathname.startsWith(root + "/runs/"),
    )
    const confirm = page.getByRole("dialog").last()
    await approve(confirm).click()
    const request = await sent
    expect(new URL(request.url()).pathname).toBe(
      `${root}/runs/${current.run.id}/approve`,
    )
    expect(request.postDataJSON()).toEqual({
      calculationId: current.submitted.id,
      reason: "",
    })
    await expect(confirm.getByText("Synthetic observation only")).toBeVisible()
  } finally {
    queueBarrier.release()
    itemBarrier.release()
    await test.info().attach("obsolete transport observations: " + expected, {
      body: JSON.stringify(oldRequests),
      contentType: "application/json",
    })
  }
}

test("PG-033-F006-A003-T018 queues and item lists isolate obsolete work", async ({
  browser,
  baseURL,
}) => {
  const errors: unknown[] = []
  for (const expected of ["net::ERR_ABORTED", "delivered"] as const) {
    const context = await browser.newContext({
      baseURL,
      reducedMotion: "reduce",
    })
    try {
      await obsoleteScenario(await context.newPage(), expected)
    } catch (error) {
      errors.push(error)
    } finally {
      await context.close()
    }
  }
  if (errors.length)
    throw new AggregateError(errors, "Obsolete transport branch failed")
})
