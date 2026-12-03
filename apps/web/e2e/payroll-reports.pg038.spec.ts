import { expect, test, type Page } from "@playwright/test"
import { accountFor, restoreSession } from "./regression-support"
import { readFile } from "node:fs/promises"

const path = "/module/payroll/reports"
const reports = "**/api/payroll/reports?**"
const payoutColumns = [
  "Payroll period",
  "Employee ID",
  "Expected net pay",
  "Payout status",
  "Confirmation type",
  "Last attempt",
]
const summaries = [
  "Payroll period",
  "Approved runs",
  "Employees",
  "Gross pay",
  "Deductions",
  "Net pay",
]
const reconciliation = [
  "Payroll period",
  "Exception",
  "Employee ID / Reference",
  "Detection",
  "Review status",
  "Last observed",
  "Recurrence",
]
function fixture(params: URLSearchParams, label = "Synthetic Payroll") {
  const category = params.get("category")
  const payout = category === "disbursements"
  const exception = category === "reconciliation"
  const page = Number(params.get("page") ?? 1)
  const empty = params.get("search") === "missing"
  const reference = exception
    ? "run?synthetic=#id"
    : payout
      ? "synthetic-batch"
      : "synthetic-run"
  return {
    columns: exception ? reconciliation : payout ? payoutColumns : summaries,
    rows: empty
      ? []
      : [
          {
            id: "row-" + page,
            targetId: reference,
            cells: exception
              ? [
                  label,
                  "Failed payout",
                  "PG038",
                  "Current",
                  "Open",
                  "2071-02-01T00:00:00Z",
                  "",
                ]
              : payout
                ? [
                    label,
                    "PG038",
                    "0.10",
                    "Failed",
                    "None",
                    "2071-02-01T00:00:00Z",
                  ]
                : [label + " " + page, "1", "1", "0.10", "0.00", "0.10"],
          },
        ],
    total: empty ? 0 : 11,
    page,
    pageSize: 10,
    metrics: [{ label: payout ? "Failed" : "Approved runs", value: "1" }],
    scope: { periods: 1, from: "2071-02-01", to: "2071-02-28" },
    trend: [],
  }
}

async function mock(page: Page) {
  const calls: URLSearchParams[] = []
  await page.route(reports, (route) => {
    const params = new URL(route.request().url()).searchParams
    calls.push(params)
    return route.fulfill({ json: fixture(params) })
  })
  return calls
}

test("PG-038-F001-A001-T001 admits only eligible report readers", async ({
  browser,
  baseURL,
}) => {
  const roles = [
    { role: "ADMIN", allowed: true },
    { role: "SUPERADMIN", allowed: true },
    { role: "STAFF", dest: /\/module(?:[/?]|$)/ },
    { role: "USER", dest: /\/dashboard(?:[/?]|$)/ },
    { role: "ADMIN", inactive: true, dest: /\/module(?:[/?]|$)/ },
    { role: "ADMIN", noGrant: true, dest: /\/module(?:[/?]|$)/ },
    { role: null, dest: /\/login(?:[/?]|$)/ },
  ] as const
  for (const variant of roles) {
    const context = await browser.newContext({ baseURL })
    try {
      const page = await context.newPage()
      if (variant.role)
        await restoreSession(page, variant.role, {
          account: {
            ...("inactive" in variant ? { isActive: false } : {}),
            ...("noGrant" in variant
              ? {
                  permissions: accountFor("ADMIN").permissions.filter(
                    (value) => !value.startsWith("payroll:"),
                  ),
                }
              : {}),
          },
        })
      const calls = await mock(page)
      await page.goto(path)
      if ("dest" in variant) {
        await expect(page).toHaveURL(variant.dest)
        await expect(
          page.getByRole("heading", { name: "Payroll Reports" }),
        ).toHaveCount(0)
        expect(calls).toEqual([])
      } else {
        await expect(
          page.getByRole("heading", { name: "Payroll Reports" }),
        ).toBeVisible()
        await expect(
          page.getByRole("button", { name: "Export Report" }),
        ).toHaveCount(variant.role === "ADMIN" ? 1 : 0)
      }
    } finally {
      await context.close()
    }
  }
})

test("PG-038-F001-A003-T003 dispatches only the latest settled search and resets paging", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  const calls = await mock(page)
  await page.goto(path)
  await expect(
    page.getByText("Synthetic Payroll 1", { exact: true }),
  ).toBeVisible()
  await page.getByRole("button", { name: "Next page", exact: true }).click()
  await expect(
    page.getByText("Synthetic Payroll 2", { exact: true }),
  ).toBeVisible()
  await expect(
    page.getByText("Showing 11–11 of 11", { exact: true }),
  ).toBeVisible()
  await page.getByRole("button", { name: "Previous page", exact: true }).click()
  await expect(
    page.getByText("Synthetic Payroll 1", { exact: true }),
  ).toBeVisible()
  await page.clock.install()
  await page.clock.pauseAt(new Date(Date.now() + 1000))
  const input = page.getByRole("searchbox", { name: "Search report" })
  const before = calls.length
  await input.fill("obsolete")
  await input.fill("missing")
  await page.clock.runFor(199)
  expect(calls).toHaveLength(before)
  const dispatched = page.waitForRequest(
    (request) =>
      new URL(request.url()).searchParams.get("search") === "missing",
  )
  await page.clock.runFor(1)
  await dispatched
  await expect(page.getByText("No matching payroll records")).toBeVisible()
  expect(calls.at(-1)?.get("page")).toBe("1")
  expect(calls.some((params) => params.get("search") === "obsolete")).toBe(
    false,
  )
  await page.clock.resume()
  let release!: () => void
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  let attempts = 0
  await page.route(reports, async (route) => {
    if (++attempts === 1) {
      await held
      return route.fulfill({
        status: 503,
        json: { error: "Synthetic report unavailable" },
      })
    }
    return route.fulfill({
      json: fixture(new URL(route.request().url()).searchParams),
    })
  })
  try {
    await input.fill("retry-scope")
    await expect(
      page.getByRole("table", { name: "Payroll Summary" }),
    ).toHaveAttribute("aria-busy", "true")
    await expect.poll(() => attempts).toBe(1)
  } finally {
    release()
  }
  await expect(
    page.getByText("Synthetic report unavailable", { exact: true }),
  ).toBeVisible()
  await expect(input).toHaveValue("retry-scope")
  await page.getByRole("button", { name: "Try again", exact: true }).click()
  await expect(
    page.getByText("Synthetic Payroll 1", { exact: true }),
  ).toBeVisible()
  expect(attempts).toBe(2)
})

test("PG-038-F001-A004-T004 uses category-specific links and preserves exact row references", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  const calls: string[] = []
  page.on("request", (request) => {
    const { pathname } = new URL(request.url())
    if (pathname.startsWith("/api/payroll/")) calls.push(pathname)
  })
  await page.route(reports, (route) => {
    const report = fixture(new URL(route.request().url()).searchParams)
    const selected = report.rows[0]!
    report.rows.push({
      ...selected,
      id: "adjacent",
      targetId: "adjacent-reference",
      cells: ["Adjacent Payroll", ...selected.cells.slice(1)],
    })
    return route.fulfill({ json: report })
  })
  await page.goto(path)
  for (const [tab, label, href, reference] of [
    [
      "Payroll Summary",
      "Open Payroll Runs",
      "/module/payroll/runs",
      "synthetic-run",
    ],
    [
      "Compensation & Deductions",
      "Open Payroll Runs",
      "/module/payroll/runs",
      "synthetic-run",
    ],
    [
      "Disbursements",
      "Open Disbursements",
      "/module/payroll/disbursements",
      "synthetic-batch",
    ],
    [
      "Reconciliation",
      "Open Reconciliation",
      "/module/payroll/reconciliation?run=run%3Fsynthetic%3D%23id",
      "run?synthetic=#id",
    ],
  ]) {
    await page.getByRole("tab", { name: tab, exact: true }).click()
    const trigger = page
      .getByRole("table", { name: tab, exact: true })
      .getByRole("row")
      .filter({ hasText: "Synthetic Payroll" })
      .getByRole("button", { name: /View report details/ })
    await expect(trigger).toBeVisible()
    const count = calls.length
    await trigger.click()
    const drawer = page.getByRole("dialog", { name: "Report Details" })
    await expect(drawer.getByText(reference!, { exact: true })).toBeVisible()
    await expect(
      drawer.getByText("adjacent-reference", { exact: true }),
    ).toHaveCount(0)
    await expect(
      drawer.getByRole("link", { name: label, exact: true }),
    ).toHaveAttribute("href", href!)
    if (tab === "Disbursements" || tab === "Reconciliation")
      await expect(
        drawer.getByText("Feb 1, 2071, 8:00 AM", { exact: true }),
      ).toBeVisible()
    expect(calls).toHaveLength(count)
    await page.keyboard.press("Escape")
    await expect(trigger).toBeFocused()
  }
})

for (const width of [559, 560, 561, 639, 640, 641]) {
  test(
    "PG-038-F001-A005-T005 checks responsive reachability at " + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: 850 })
      await restoreSession(page, "ADMIN")
      await mock(page)
      await page.goto(path)
      const table = page.getByRole("table", { name: "Payroll Summary" })
      await expect(table).toBeVisible()
      expect
        .soft(await table.evaluate((element) => element.scrollWidth))
        .toBeGreaterThanOrEqual(780)
      expect
        .soft(await page.evaluate(() => document.documentElement.scrollWidth))
        .toBe(width)
      const range = page.getByRole("combobox", {
        name: "Reporting range",
        exact: true,
      })
      expect
        .soft(
          await range.evaluate((node) => node.getBoundingClientRect().height),
        )
        .toBe(width < 560 ? 44 : 34)
      const tabs = page.getByRole("tablist", {
        name: "Report categories",
        exact: true,
      })
      expect
        .soft(await tabs.evaluate((node) => getComputedStyle(node).flexWrap))
        .toBe(width < 640 ? "wrap" : "nowrap")
      for (const [name, role] of [
        ["Periods ending by", "dialog"],
        ["Export Report", "menu"],
      ] as const) {
        const trigger = page.getByRole("button", { name, exact: true })
        for (
          let i = 0;
          i < 48 &&
          !(await trigger.evaluate((node) => node === document.activeElement));
          i++
        )
          await page.keyboard.press("Tab")
        await expect(trigger).toBeFocused()
        await page.keyboard.press("Enter")
        const popup = page.getByRole(role)
        await expect(popup).toBeVisible()
        const box = await popup.boundingBox()
        expect.soft(box!.x).toBeGreaterThanOrEqual(0)
        expect.soft(box!.x + box!.width).toBeLessThanOrEqual(width)
        if (role === "menu")
          await expect(
            popup.getByRole("menuitem", { name: "Export CSV" }),
          ).toBeVisible()
        await page.keyboard.press("Escape")
        await expect(trigger).toBeFocused()
      }
      await page
        .getByRole("tab", { name: "Reconciliation", exact: true })
        .click()
      const wide = page.getByRole("table", { name: "Reconciliation" })
      await expect(wide).toBeVisible()
      expect
        .soft(await wide.evaluate((element) => element.scrollWidth))
        .toBeGreaterThanOrEqual(940)
    },
  )
}

test("PG-038-F001-A006-T006 distinguishes aborted and delivered-obsolete reports", async ({
  browser,
  baseURL,
}) => {
  const failures: unknown[] = []
  for (const deliver of [false, true]) {
    const context = await browser.newContext({ baseURL })
    let release!: () => void
    const held = new Promise<void>((resolve) => {
      release = resolve
    })
    try {
      const page = await context.newPage()
      await restoreSession(page, "ADMIN")
      if (deliver)
        await page.addInitScript(() => {
          const fetcher = window.fetch.bind(window)
          window.fetch = (input, init) =>
            fetcher(
              input,
              String(input).includes("category=summary")
                ? { ...init, signal: undefined }
                : init,
            )
        })
      await page.route(reports, async (route) => {
        const params = new URL(route.request().url()).searchParams
        const old = params.get("category") === "summary"
        if (old) await held
        try {
          await route.fulfill({
            json: fixture(params, old ? "Obsolete Payroll" : "Current Payroll"),
          })
        } catch (cause) {
          if (deliver || !old) throw cause
        }
      })
      const start = page.waitForRequest((request) =>
        request.url().includes("/api/payroll/reports?category=summary"),
      )
      await page.goto(path)
      const old = await start
      const terminal = page.waitForEvent(
        deliver ? "requestfinished" : "requestfailed",
        { predicate: (candidate) => candidate === old, timeout: 10000 },
      )
      void terminal.catch(() => {})
      await page
        .getByRole("tab", { name: "Disbursements", exact: true })
        .click()
      await expect(
        page.getByText("Current Payroll", { exact: true }),
      ).toBeVisible()
      if (deliver) release()
      await terminal
      expect(old.failure() === null).toBe(deliver)
      await expect(
        page.getByText("Obsolete Payroll 1", { exact: true }),
      ).toHaveCount(0)
      await expect(
        page.getByRole("button", { name: "Export Report" }),
      ).toBeEnabled()
      await page.route("**/api/payroll/reports/export?**", (route) =>
        route.fulfill({
          contentType: "text/csv",
          body: "Synthetic current report\r\n",
        }),
      )
      await page.getByRole("button", { name: "Export Report" }).click()
      const transfer = page.waitForRequest(
        (request) =>
          new URL(request.url()).pathname === "/api/payroll/reports/export",
      )
      const artifact = page.waitForEvent("download")
      await page
        .getByRole("menuitem", { name: "Export CSV", exact: true })
        .click()
      const query = new URL((await transfer).url()).searchParams
      expect(query.get("category")).toBe("disbursements")
      expect(query.has("page")).toBe(false)
      await (await artifact).delete()
    } catch (cause) {
      failures.push(cause)
    } finally {
      release()
      await context.close()
    }
  }
  if (failures.length)
    throw new AggregateError(failures, "Obsolete report variants")
})

test("PG-038-F001-A007-T007 suppresses repeat exports and retries without losing scope", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  await page.addInitScript(() => {
    const create = URL.createObjectURL.bind(URL)
    const revoke = URL.revokeObjectURL.bind(URL)
    const allocated = new Set<string>()
    URL.createObjectURL = (blob) => {
      const value = create(blob)
      allocated.add(value)
      return value
    }
    URL.revokeObjectURL = (value) => {
      if (allocated.delete(value)) {
        const node = document.documentElement
        node.dataset.reportRevoked = String(
          Number(node.dataset.reportRevoked ?? 0) + 1,
        )
      }
      revoke(value)
    }
  })
  await mock(page)
  const downloads: string[] = []
  const requests: URLSearchParams[] = []
  let release!: () => void
  const first = new Promise<void>((resolve) => {
    release = resolve
  })
  page.on("download", (download) =>
    downloads.push(download.suggestedFilename()),
  )
  await page.route("**/api/payroll/reports/export?**", async (route) => {
    expect(route.request().method()).toBe("GET")
    requests.push(new URL(route.request().url()).searchParams)
    if (requests.length === 1) {
      await first
      return route.fulfill({
        status: 500,
        json: { error: "Synthetic export failed" },
      })
    }
    return route.fulfill({
      contentType: "text/csv",
      body: '"Synthetic","0.10"\r\n',
    })
  })
  await page.goto(path)
  const button = page.getByRole("button", { name: "Export Report" })
  async function select(name: string) {
    await button.click()
    await page.getByRole("menuitem", { name, exact: true }).click()
  }
  try {
    await select("Export CSV")
    const pending = page.getByRole("button", { name: /Exporting/ })
    await expect(pending).toBeDisabled()
    expect(requests).toHaveLength(1)
    expect(downloads).toEqual([])
  } finally {
    release()
  }
  await expect(
    page.getByText("Synthetic export failed", { exact: true }),
  ).toBeVisible()
  expect(downloads).toEqual([])
  for (const [label, format] of [
    ["Export CSV", "csv"],
    ["Export Excel (.xlsx)", "xlsx"],
  ]) {
    const emitted = page.waitForEvent("download")
    await select(label!)
    const artifact = await emitted
    expect(artifact.suggestedFilename()).toBe(
      "converyn-payroll-summary-latest-6." + format,
    )
    expect(await readFile((await artifact.path())!, "utf8")).toBe(
      '"Synthetic","0.10"\r\n',
    )
    await artifact.delete()
    expect(Object.fromEntries(requests.at(-1)!)).toEqual({
      category: "summary",
      periods: "6",
      through: "",
      search: "",
      status: "",
      format,
    })
  }
  await page.getByRole("searchbox", { name: "Search report" }).fill("missing")
  await expect(page.getByText("No matching payroll records")).toBeVisible()
  await expect(button).toBeDisabled()
  expect(requests).toHaveLength(3)
  await expect(page.locator("html")).toHaveAttribute("data-report-revoked", "2")
})

test("PG-038-F001-A008-T008 renders synthetic markers literally", async ({
  page,
}) => {
  const marker = "<pg038-marker>literal</pg038-marker>"
  await restoreSession(page, "ADMIN")
  await page.addInitScript(() =>
    customElements.define(
      "pg038-marker",
      class extends HTMLElement {
        connectedCallback() {
          document.documentElement.dataset.pg038Executed = "true"
        }
      },
    ),
  )
  await page.route(reports, (route) =>
    route.fulfill({
      json: fixture(new URL(route.request().url()).searchParams, marker),
    }),
  )
  await page.goto(path)
  await expect(page.getByText(marker + " 1", { exact: true })).toBeVisible()
  await page.getByRole("button", { name: /View report details/ }).click()
  await expect(
    page
      .getByRole("dialog")
      .getByText(marker + " 1", { exact: true })
      .last(),
  ).toBeVisible()
  await expect(page.locator("pg038-marker")).toHaveCount(0)
  expect(
    await page.locator("html").getAttribute("data-pg038-executed"),
  ).toBeNull()
})
