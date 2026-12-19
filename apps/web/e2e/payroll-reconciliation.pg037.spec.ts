import { expect, test, type Page } from "@playwright/test"
import { accountFor, restoreSession } from "./regression-support"

const path = "/module/payroll/reconciliation"
const heading = "Employees"
const windowOf = <T>(rows: T[], page = 1, total = rows.length) => ({
  rows,
  page,
  total,
  pageSize: 10,
})

const syntheticAmounts = {
  approved: "0.10",
  allocated: "0.10",
  simulatedConfirmed: "0.00",
  realPaid: "0.00",
  pending: "0.00",
  failed: "0.10",
  unresolved: "0.10",
}
const syntheticException = {
  category: "FAILED_PAYOUT",
  subjectId: "obligation",
  payrollItemId: "obligation",
  employeeName: "Synthetic Reviewer",
  expected: "0.20",
  observed: "0.10",
  difference: "-0.10",
  observation: "CURRENT",
  lifecycle: "OPEN",
  version: 0,
  firstDetectedAt: "2071-02-01T00:00:00Z",
  lastObservedAt: "2071-02-01T00:00:00Z",
  batchId: "synthetic-batch",
  payoutId: "synthetic-payout",
  attemptId: "synthetic-attempt",
}
const syntheticEmployee = {
  payrollItemId: "obligation",
  employeeName: "Synthetic Reviewer",
  employeeNumber: "RECON-001",
  status: "EXCEPTION",
  amounts: syntheticAmounts,
  payoutId: "synthetic-payout",
  attempt: {
    id: "synthetic-attempt",
    outcome: "FAILED",
    createdAt: "2071-02-01T00:00:00Z",
  },
  discrepancies: [syntheticException],
}
const summary = (
  period: string,
  employees = windowOf([syntheticEmployee]),
  exceptions = windowOf([syntheticException]),
) => ({
  period,
  revision: 1,
  status: "EXCEPTION",
  approval: { id: "synthetic-approval" },
  batch: { id: "synthetic-batch", status: "BLOCKED" },
  amounts: syntheticAmounts,
  employees,
  exceptions,
})

async function mockPicker(page: Page) {
  await page.route("**/api/payroll/runs?**", (route) =>
    route.fulfill({
      json: windowOf(
        ["A", "B"].map((key) => ({
          id: "run-" + key,
          status: "APPROVED",
          period: { cutoffLabel: "Synthetic period " + key },
          latestCalculation: { revision: 1 },
        })),
      ),
    }),
  )
}

test("PG-037-F001-A004-T004 keeps employee and exception windows independent", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  await mockPicker(page)
  const requests: URL[] = []
  let releaseCategory!: () => void
  const heldCategory = new Promise<void>((resolve) => {
    releaseCategory = resolve
  })
  let categoryAttempts = 0
  await page.route(
    "**/api/payroll/runs/run-A/reconciliation?**",
    async (route) => {
      const url = new URL(route.request().url())
      requests.push(url)
      const ep = Number(url.searchParams.get("page"))
      const xp = Number(url.searchParams.get("exceptionPage"))
      const empty = url.searchParams.get("search") === "absent"
      const employees = empty
        ? []
        : [{ ...syntheticEmployee, employeeName: "Employee page " + ep }]
      const category = url.searchParams.get("category") === "FAILED_PAYOUT"
      if (category && ++categoryAttempts === 1) {
        await heldCategory
        return route.fulfill({
          status: 500,
          json: { error: "Synthetic table load failed" },
        })
      }
      const exceptions = category
        ? []
        : [{ ...syntheticException, employeeName: "Exception page " + xp }]
      return route.fulfill({
        json: summary(
          "Synthetic A",
          windowOf(employees, ep, empty ? 0 : 11),
          windowOf(exceptions, xp, category ? 0 : 11),
        ),
      })
    },
  )
  await page.goto(path + "/employees?run=run-A")
  await expect(page.getByText("Employee page 1", { exact: true })).toBeVisible()
  const employeeNext = page
    .getByRole("navigation", { name: "Employee records pages" })
    .getByRole("button", { name: "Next page" })
  await employeeNext.click()
  await expect(page.getByText("Employee page 2", { exact: true })).toBeVisible()
  await page.clock.install()
  await page.clock.pauseAt(new Date(Date.now() + 1000))
  const input = page.getByRole("searchbox", { name: "Search employees" })
  await input.fill("older")
  await input.fill("absent")
  const before = requests.length
  await page.clock.runFor(199)
  expect(requests).toHaveLength(before)
  const settled = page.waitForRequest(
    (request) => new URL(request.url()).searchParams.get("search") === "absent",
  )
  await page.clock.runFor(1)
  await settled
  await expect(
    page.getByText("No matching employees", { exact: true }),
  ).toBeVisible()
  expect(requests.at(-1)?.searchParams.get("page")).toBe("1")
  expect(
    requests.some((url) => url.searchParams.get("search") === "older"),
  ).toBe(false)
  await input.fill("")
  await page.clock.runFor(200)
  await page.getByRole("combobox", { name: "Payout status" }).click()
  await page.getByRole("option", { name: "Failed", exact: true }).click()
  await expect
    .poll(() => requests.at(-1)?.searchParams.get("payoutStatus"))
    .toBe("FAILED")
  await page.getByRole("link", { name: "Reconciliation Exceptions" }).click()
  await expect(page).toHaveURL(/exceptions\?run=run-A/)
  const exceptionNext = page
    .getByRole("navigation", { name: "Exceptions pages" })
    .getByRole("button", { name: "Next page" })
  await exceptionNext.click()
  await expect(
    page.getByText("Exception page 2", { exact: true }),
  ).toBeVisible()
  await page.getByRole("combobox", { name: "Observation state" }).click()
  await page.getByRole("option", { name: "Historical", exact: true }).click()
  await expect
    .poll(() => requests.at(-1)?.searchParams.get("observation"))
    .toBe("HISTORICAL")
  expect(requests.at(-1)?.searchParams.get("exceptionPage")).toBe("1")
  try {
    await page.getByRole("combobox", { name: "Exception category" }).click()
    await page
      .getByRole("option", { name: "Failed payout", exact: true })
      .click()
    await expect.poll(() => categoryAttempts).toBe(1)
    await expect(
      page.getByRole("table", { name: "Exceptions", exact: true }),
    ).toHaveAttribute("aria-busy", "true")
  } finally {
    releaseCategory()
  }
  await expect(
    page.getByText("Synthetic table load failed", { exact: true }),
  ).toBeVisible()
  await page.getByRole("button", { name: "Try again", exact: true }).click()
  await expect(
    page.getByText("No matching exceptions", { exact: true }),
  ).toBeVisible()
  expect(categoryAttempts).toBe(2)
})

for (const width of [559, 560, 561]) {
  test(
    "PG-037-F001-A005-T005 checks keyboard and exact viewport at " + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: 850 })
      await restoreSession(page, "ADMIN")
      await mockPicker(page)
      await page.route("**/api/payroll/runs/run-A/reconciliation?**", (route) =>
        route.fulfill({ json: summary("Synthetic A") }),
      )
      await page.route(
        "**/api/payroll/runs/run-A/reconciliation/exceptions/**",
        (route) => route.fulfill({ json: { decisions: [] } }),
      )
      await page.goto(path + "/exceptions?run=run-A")
      const opener = page.getByRole("button", {
        name: "View Failed Payout for Synthetic Reviewer",
      })
      await expect(opener).toBeVisible()
      expect
        .soft(
          await page.evaluate(() => [
            innerWidth,
            document.documentElement.scrollWidth,
          ]),
        )
        .toEqual([width, width])
      for (const title of ["Exceptions"]) {
        const table = page.getByRole("table", { name: title, exact: true })
        const scroll = await table.evaluate((node) => node.scrollWidth)
        expect
          .soft(scroll)
          .toBeGreaterThanOrEqual(title === "Exceptions" ? 800 : 700)
      }
      const observation = page.getByRole("combobox", {
        name: "Observation state",
      })
      expect
        .soft(
          await observation.evaluate(
            (node) => node.getBoundingClientRect().height,
          ),
        )
        .toBe(width < 560 ? 44 : 34)
      for (
        let i = 0;
        i < 45 &&
        !(await opener.evaluate((node) => document.activeElement === node));
        i++
      )
        await page.keyboard.press("Tab")
      await expect(opener).toBeFocused()
      await page.keyboard.press("Enter")
      const details = page.getByRole("dialog", { name: "Exception Details" })
      await expect(details).toBeVisible()
      await expect(details.getByText(/−.*0\.10/)).toBeVisible()
      await expect(
        details.getByText("Feb 1, 2071, 8:00 AM", { exact: true }).first(),
      ).toBeVisible()
      const investigation = details.getByRole("tab", { name: "Investigation" })
      await investigation.focus()
      await page.keyboard.press("Enter")
      const action = details.getByRole("button", { name: "Start Review" })
      await expect(action).toBeEnabled()
      for (
        let i = 0;
        i < 20 &&
        !(await action.evaluate((node) => document.activeElement === node));
        i++
      )
        await page.keyboard.press("Tab")
      await expect(action).toBeFocused()
      await page.keyboard.press("Enter")
      const review = page.getByRole("dialog", { name: "Start Review" })
      await expect(
        review.getByRole("textbox", { name: "Reason" }),
      ).toBeFocused()
      await page.keyboard.press("Escape")
      await expect(action).toBeFocused()
      await page.keyboard.press("Escape")
      await expect(opener).toBeFocused()
      await page.goto(path + "/employees?run=run-A")
      const employeeTable = page.getByRole("table", {
        name: "Employee records",
        exact: true,
      })
      await expect(employeeTable).toBeVisible()
      expect(
        await employeeTable.evaluate((node) => node.scrollWidth),
      ).toBeGreaterThanOrEqual(700)
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width)
    },
  )
}

test("PG-037-F001-A006-T006 renders reason literally with read-only controls", async ({
  page,
}) => {
  await restoreSession(page, "SUPERADMIN")
  await mockPicker(page)
  const literal =
    '<pg037-marker onclick="void 0">synthetic evidence</pg037-marker>'
  await page.addInitScript(() => {
    customElements.define(
      "pg037-marker",
      class extends HTMLElement {
        connectedCallback() {
          document.documentElement.dataset.pg037Marker = "executed"
        }
      },
    )
  })
  await page.route("**/api/payroll/runs/run-A/reconciliation?**", (route) =>
    route.fulfill({ json: summary("Synthetic A") }),
  )
  await page.route(
    "**/api/payroll/runs/run-A/reconciliation/exceptions/**",
    (route) =>
      route.fulfill({
        json: {
          decisions: [
            {
              id: "synthetic-decision",
              action: "START_REVIEW",
              actorId: "synthetic-actor",
              previous: "OPEN",
              next: "UNDER_REVIEW",
              reason: literal,
              createdAt: "2071-02-01T00:00:00Z",
            },
          ],
        },
      }),
  )
  await page.goto(path + "/exceptions?run=run-A")
  await page
    .getByRole("button", { name: "View Failed Payout for Synthetic Reviewer" })
    .click()
  const drawer = page.getByRole("dialog", { name: "Exception Details" })
  await drawer.getByRole("tab", { name: "Investigation" }).click()
  await expect(drawer.getByText(literal, { exact: true })).toBeVisible()
  await expect(page.locator("pg037-marker")).toHaveCount(0)
  expect(
    await page.locator("html").getAttribute("data-pg037-marker"),
  ).toBeNull()
  expect(
    await page.getByRole("button", { name: "Record observations" }).count(),
  ).toBe(0)
  await expect(
    drawer.getByRole("button", { name: /^(Start Review|Resolve|Dismiss)$/ }),
  ).toHaveCount(0)
  const writer = await page.context().newPage()
  try {
    await restoreSession(writer, "ADMIN")
    await mockPicker(writer)
    await writer.route("**/api/payroll/runs/*/reconciliation?**", (route) => {
      const recurring = new URL(route.request().url()).pathname.includes(
        "/run-B/",
      )
      return route.fulfill({
        json: summary(
          "Synthetic A",
          undefined,
          windowOf([{ ...syntheticException, version: null, recurring }]),
        ),
      })
    })
    for (const [run, copy] of [
      ["run-A", "Record observations to review the latest evidence."],
      [
        "run-B",
        "This discrepancy has recurred. Record observations to start a new review cycle.",
      ],
    ]) {
      await writer.goto(path + "/exceptions?run=" + run)
      await writer
        .getByRole("button", {
          name: "View Failed Payout for Synthetic Reviewer",
        })
        .click()
      const investigation = writer.getByRole("dialog", {
        name: "Exception Details",
      })
      await investigation.getByRole("tab", { name: "Investigation" }).click()
      await expect(
        investigation.getByText(copy!, { exact: true }),
      ).toBeVisible()
      await expect(
        investigation.getByRole("button", { name: "Start Review" }),
      ).toHaveCount(0)
    }
  } finally {
    await writer.close()
  }
})

test("PG-037-F001-A007-T007 discards obsolete runs after actual abort or delivered response", async ({
  browser,
  baseURL,
}) => {
  const failures: unknown[] = []
  for (const deliver of [false, true]) {
    await test
      .step(deliver ? "delivered obsolete" : "actual abort", async () => {
        const context = await browser.newContext({ baseURL })
        const page = await context.newPage()
        let release!: () => void
        const barrier = new Promise<void>((resolve) => {
          release = resolve
        })
        try {
          await restoreSession(page, "ADMIN")
          await mockPicker(page)
          if (deliver) {
            await page.addInitScript(() => {
              const nativeFetch = window.fetch.bind(window)
              window.fetch = (input, init) =>
                nativeFetch(
                  input,
                  /\/runs\/run-A\/reconciliation(?:\?|\/exceptions\/)/.test(
                    String(input),
                  )
                    ? { ...init, signal: undefined }
                    : init,
                )
            })
          } else {
            await page.addInitScript(() => {
              const nativeFetch = window.fetch.bind(window)
              window.fetch = (input, init) => {
                const request = nativeFetch(input, init)
                if (
                  !/\/runs\/run-A\/reconciliation\/exceptions\//.test(
                    String(input),
                  )
                )
                  return request
                return request.catch((error: unknown) => {
                  document.documentElement.dataset.historyRejection =
                    error instanceof Error ? error.name : "unknown"
                  throw error
                })
              }
            })
          }
          await page.route(
            "**/api/payroll/runs/run-A/reconciliation?**",
            async (route) => {
              await barrier
              try {
                await route.fulfill({ json: summary("Obsolete period") })
              } catch (error) {
                if (deliver) throw error
              }
            },
          )
          await page.route(
            "**/api/payroll/runs/run-B/reconciliation?**",
            (route) =>
              route.fulfill({
                json: summary(
                  "Current period",
                  windowOf([
                    { ...syntheticEmployee, employeeName: "Current employee" },
                  ]),
                ),
              }),
          )
          const expectingOld = page.waitForRequest((request) =>
            request.url().includes("/runs/run-A/reconciliation?"),
          )
          await page.goto(path + "?run=run-A")
          const old = await expectingOld
          const ended = deliver
            ? page.waitForEvent("requestfinished", {
                predicate: (request) => request === old,
              })
            : page.waitForEvent("requestfailed", {
                predicate: (request) => request === old,
              })
          await page
            .getByRole("button", { name: "Approved payroll run" })
            .click()
          await page
            .getByRole("menuitem", { name: "Synthetic period B · Revision 1" })
            .click()
          await expect(
            page.getByText("Current employee", { exact: true }),
          ).toBeVisible()
          if (deliver) release()
          await ended
          expect(old.failure() === null).toBe(deliver)
          await expect(
            page.getByText("Current employee", { exact: true }),
          ).toBeVisible()
          await expect(
            page.getByText(syntheticEmployee.employeeName, { exact: true }),
          ).toHaveCount(0)
          await page.unroute("**/api/payroll/runs/run-A/reconciliation?**")
          await page.route(
            "**/api/payroll/runs/run-A/reconciliation?**",
            (route) => route.fulfill({ json: summary("Restored period") }),
          )
          let releaseHistory!: () => void
          const heldHistory = new Promise<void>((resolve) => {
            releaseHistory = resolve
          })
          const historyBody = (reason: string) => ({
            decisions: [
              {
                id: reason,
                action: "START_REVIEW",
                actorId: "synthetic-admin",
                previous: "OPEN",
                next: "UNDER_REVIEW",
                reason,
                createdAt: "2071-02-01T00:00:00Z",
              },
            ],
          })
          await page.route(
            "**/api/payroll/runs/run-A/reconciliation/exceptions/**",
            async (route) => {
              await heldHistory
              try {
                await route.fulfill({
                  json: historyBody("Obsolete history reason"),
                })
              } catch (cause) {
                if (deliver) throw cause
              }
            },
          )
          await page.route(
            "**/api/payroll/runs/run-B/reconciliation/exceptions/**",
            (route) =>
              route.fulfill({ json: historyBody("Current history reason") }),
          )
          const choose = async (key: string) => {
            await page
              .getByRole("button", { name: "Approved payroll run" })
              .click()
            await page
              .getByRole("menuitem", {
                name: "Synthetic period " + key + " · Revision 1",
              })
              .click()
          }
          const details = page.getByRole("button", {
            name: "View Failed payout for Synthetic Reviewer",
            exact: true,
          })
          try {
            await page.goto(path + "/exceptions?run=run-A")
            await expect(details).toBeVisible()
            const starts = page.waitForRequest(
              (request) =>
                request.url().includes("run-A/reconciliation/exceptions/"),
              { timeout: 8000 },
            )
            await details.click()
            await page.getByRole("tab", { name: "Investigation" }).click()
            const history = await starts
            const settles = deliver
              ? page.waitForEvent("requestfinished", {
                  predicate: (request) => request === history,
                  timeout: 15000,
                })
              : null
            void settles?.catch(() => {})
            await page.keyboard.press("Escape")
            await expect(
              page.getByRole("dialog", { name: "Exception Details" }),
            ).toHaveCount(0)
            if (!deliver) {
              releaseHistory()
              await expect
                .poll(() =>
                  page.locator("html").getAttribute("data-history-rejection"),
                )
                .toBe("AbortError")
            }
            let currentRequests = 0
            await page.route(
              "**/api/payroll/runs/run-B/reconciliation?**",
              (route) => {
                if (++currentRequests === 1)
                  return route.fulfill({
                    status: 500,
                    json: { error: "Synthetic current summary failure" },
                  })
                return route.fulfill({
                  json: summary("Recovered current period"),
                })
              },
            )
            await choose("B")
            await expect(
              page.getByText("Synthetic current summary failure", {
                exact: true,
              }),
            ).toBeVisible()
            await page
              .getByRole("button", { name: "Try again", exact: true })
              .click()
            await details.click()
            await page.getByRole("tab", { name: "Investigation" }).click()
            await expect(
              page.getByText("Current history reason", { exact: true }),
            ).toBeVisible()
            if (deliver) {
              releaseHistory()
              await settles
              expect(history.failure()).toBeNull()
            }
            await expect(
              page.getByText("Current history reason", { exact: true }),
            ).toBeVisible()
            await expect(
              page.getByText("Obsolete history reason", { exact: true }),
            ).toHaveCount(0)
            expect(currentRequests).toBe(2)
          } finally {
            releaseHistory()
          }
        } finally {
          release()
          await context.close()
        }
      })
      .catch((cause: unknown) => failures.push(cause))
  }
  if (failures.length)
    throw new AggregateError(failures, "Obsolete read variants")
})

test("PG-037-F001-A001-T001 scopes portal entry to eligible readers", async ({
  browser,
  baseURL,
}) => {
  const cases = [
    { role: "ADMIN", allowed: true },
    { role: "SUPERADMIN", allowed: true },
    { role: "STAFF", destination: /\/module(?:[/?]|$)/ },
    { role: "USER", destination: /\/dashboard(?:[/?]|$)/ },
    { role: "ADMIN", inactive: true, destination: /\/module(?:[/?]|$)/ },
    { role: "ADMIN", grantless: true, destination: /\/module(?:[/?]|$)/ },
    { role: null, destination: /\/login(?:[/?]|$)/ },
  ] as const
  for (const scenario of cases) {
    await test.step(JSON.stringify(scenario), async () => {
      const context = await browser.newContext({ baseURL })
      try {
        const page = await context.newPage()
        const payrollRequests: string[] = []
        page.on("request", (request) => {
          const pathname = new URL(request.url()).pathname
          if (pathname.startsWith("/api/payroll/"))
            payrollRequests.push(pathname)
        })
        if (scenario.role) {
          await restoreSession(page, scenario.role, {
            account: {
              ...("inactive" in scenario ? { isActive: false } : {}),
              ...("grantless" in scenario
                ? {
                    permissions: accountFor("ADMIN").permissions.filter(
                      (permission) => !permission.startsWith("payroll:"),
                    ),
                  }
                : {}),
            },
          })
        }
        await page.route("**/api/payroll/runs?**", (route) =>
          route.fulfill({ json: windowOf([]) }),
        )
        await page.goto(path)
        const title = page.getByRole("heading", { name: heading, exact: true })
        if ("allowed" in scenario) {
          await expect(title).toBeVisible()
          await expect(
            page.getByRole("button", { name: "Reconciliation", exact: true }),
          ).toBeVisible()
          await page
            .getByRole("button", { name: "Approved payroll run" })
            .click()
          await expect(
            page.getByText("No approved payroll runs", { exact: true }),
          ).toBeVisible()
        } else {
          await expect(page).toHaveURL(scenario.destination)
          await expect(title).toHaveCount(0)
          expect(payrollRequests).toEqual([])
        }
      } finally {
        await context.close()
      }
    })
  }
})

test("PG-037-F001-A002-T002 selects and recovers the exact approved run", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  const queries: URL[] = []
  const requested: string[] = []
  const summaryQueries: URL[] = []
  const approved = {
    id: "run-selected",
    status: "APPROVED",
    latestCalculation: { revision: 3 },
    period: { cutoffLabel: "Synthetic October" },
  }
  const supplement = {
    ...approved,
    id: "run-supplement",
    period: { cutoffLabel: "Synthetic October Supplement" },
  }
  let unavailable = true
  await page.route("**/api/payroll/runs?**", (route) => {
    const url = new URL(route.request().url())
    queries.push(url)
    const selected = url.searchParams.get("search") === "October"
    return route.fulfill({
      json: windowOf(
        selected
          ? [
              approved,
              supplement,
              {
                ...approved,
                id: "run-draft",
                status: "DRAFT",
                period: { cutoffLabel: "Wrong run" },
              },
            ]
          : [approved],
        Number(url.searchParams.get("page") || 1),
        selected ? 3 : 11,
      ),
    })
  })
  await page.route("**/api/payroll/runs/*/reconciliation?**", (route) => {
    const url = new URL(route.request().url())
    summaryQueries.push(url)
    const { pathname } = url
    requested.push(pathname)
    if (pathname.includes("/run-supplement/"))
      return route.fulfill({ json: summary("Synthetic October Supplement") })
    if (!pathname.includes("/run-selected/") || unavailable)
      return route.fulfill({
        status: 404,
        json: { error: "Payroll run not found" },
      })
    const amounts = Object.fromEntries(
      [
        "approved",
        "allocated",
        "simulatedConfirmed",
        "realPaid",
        "pending",
        "failed",
        "unresolved",
      ].map((key) => [key, "0.00"]),
    )
    return route.fulfill({
      json: {
        period: "Synthetic October",
        revision: 3,
        status: "NOT_STARTED",
        approval: { id: "synthetic-approval" },
        batch: null,
        amounts,
        employees: windowOf(
          [syntheticEmployee],
          Number(url.searchParams.get("page")),
          11,
        ),
        exceptions: windowOf(
          [syntheticException],
          Number(url.searchParams.get("exceptionPage")),
          11,
        ),
      },
    })
  })
  await page.goto(path)
  await expect(
    page.getByRole("heading", { name: heading, exact: true }),
  ).toBeVisible()
  await page.getByRole("button", { name: "Approved payroll run" }).click()
  const pager = page.getByRole("navigation", { name: "Approved run options" })
  await pager.getByRole("button", { name: "Next page" }).click()
  await expect.poll(() => queries.at(-1)?.searchParams.get("page")).toBe("2")
  await page
    .getByRole("searchbox", { name: "Search approved payroll runs" })
    .fill("October")
  await expect
    .poll(() => queries.at(-1)?.searchParams.get("search"))
    .toBe("October")
  expect(queries.at(-1)?.searchParams.get("page")).toBe("1")
  expect(
    queries.every((url) => url.searchParams.get("status") === "APPROVED"),
  ).toBe(true)
  expect(requested).toEqual([])
  await expect(page.getByRole("menuitem", { name: /Wrong run/ })).toHaveCount(0)
  await page
    .getByRole("menuitem", { name: "Synthetic October · Revision 3" })
    .click()
  await expect(page).toHaveURL(/run=run-selected/)
  await expect(
    page.getByText("Payroll run not found", { exact: true }),
  ).toBeVisible()
  unavailable = false
  await page.getByRole("button", { name: "Try again", exact: true }).click()
  await expect(
    page.getByText("Synthetic Reviewer", { exact: true }),
  ).toBeVisible()
  for (const label of ["Employee records pages", "Exceptions pages"]) {
    if (label === "Exceptions pages")
      await page
        .getByRole("link", { name: "Reconciliation Exceptions" })
        .click()
    await page
      .getByRole("navigation", { name: label })
      .getByRole("button", { name: "Next page" })
      .click()
    await expect
      .poll(() =>
        summaryQueries
          .at(-1)
          ?.searchParams.get(
            label.startsWith("Employee") ? "page" : "exceptionPage",
          ),
      )
      .toBe("2")
  }
  await page.getByRole("button", { name: "Approved payroll run" }).click()
  await page
    .getByRole("searchbox", { name: "Search approved payroll runs" })
    .fill("October")
  await expect
    .poll(() => queries.at(-1)?.searchParams.get("search"))
    .toBe("October")
  await page
    .getByRole("menuitem", {
      name: /Synthetic October Supplement · Revision 3$/,
    })
    .click()
  await expect(page).toHaveURL(/run=run-supplement/)
  await expect
    .poll(
      () =>
        summaryQueries.filter((query) =>
          query.pathname.includes("/run-supplement/"),
        ).length,
    )
    .toBe(1)
  const changed = summaryQueries.at(-1)!.searchParams
  expect([changed.get("page"), changed.get("exceptionPage")]).toEqual([
    "1",
    "1",
  ])
  await page.goto(path + "?run=run-missing")
  await expect(
    page.getByText("Payroll run not found", { exact: true }),
  ).toBeVisible()
  expect(requested).toContain("/api/payroll/runs/run-missing/reconciliation")
})
