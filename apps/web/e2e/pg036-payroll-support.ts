import { expect, type Page, type Route } from "@playwright/test"
import { restoreSession } from "./regression-support"

export const routePath = "/module/payroll/payslips"
export const payroll = "/api/payroll"
export const period = "Synthetic PG036 Period"
export const runId = "pg036-approved-run"
export const calculationId = "pg036-approved-calculation"
export const pdf = "%PDF-1.4\n%%EOF\n"
const date = "2071-01-31T08:00:00.000Z"

export const slip = {
  id: "pg036-first-slip",
  reference: "PG036-FIRST",
  employeeName: "Synthetic Payroll A",
  employeeNumber: "PG036-001",
  gross: "10.20",
  deductions: "0.10",
  net: "10.10",
  currency: "PHP",
  revision: 1,
  calculationId,
  runId,
  generatedAt: date,
  generatedBy: "actor",
  publishedAt: null as string | null,
  publishedBy: null as string | null,
  period: {
    cutoffLabel: period,
    startDate: "2071-01-01",
    endDate: "2071-01-31",
    configuration: { frequency: "MONTHLY" },
  },
  lines: [
    { name: "Base earnings", componentType: "BASE_EARNING", amount: "10.20" },
  ],
}

export function windowOf<T>(rows: T[], total = rows.length, page = 1) {
  return { rows, total, page, pageSize: 10 }
}

const calculation = {
  id: calculationId,
  revision: 1,
  status: "COMPLETE",
  calculatedAt: date,
  currency: "PHP",
  grossTotal: "20.40",
  deductionsTotal: "0.20",
  netTotal: "20.20",
  calculatedItemCount: 2,
  reviewItemCount: 0,
  blockedItemCount: 0,
  approvalEvents: [
    {
      id: "pg036-approval",
      action: "PAYROLL_APPROVED",
      actorId: "reviewer",
      actorName: "Synthetic Approver",
      reason: null,
      createdAt: date,
    },
  ],
}

export function runSummary(generated = 0, published = 0) {
  return {
    id: runId,
    status: "APPROVED",
    calculationCount: 1,
    createdAt: date,
    updatedAt: date,
    createdBy: { id: "actor", fullName: "Synthetic Admin", role: "ADMIN" },
    period: {
      ...slip.period,
      id: "pg036-period",
      status: "OPEN",
      frequency: "MONTHLY",
      currency: "PHP",
    },
    latestCalculation: {
      ...calculation,
      payslipEmployeeCount: 2,
      payslipGeneratedCount: generated,
      payslipPublishedCount: published,
      payslipStatus: published
        ? "PUBLISHED"
        : generated
          ? "GENERATED"
          : "NOT_GENERATED",
    },
    calculationHistory: [calculation],
  }
}

export function employeeItem(
  index: number,
  generated = true,
  published = false,
  generatedAt = date,
) {
  const employeeName =
    index === 1
      ? slip.employeeName
      : "Synthetic Payroll " + String(index).padStart(2, "0")
  return {
    id: "pg036-item-" + index,
    employeeId: "pg036-employee-" + index,
    employeeName,
    employeeNumber:
      index === 1
        ? slip.employeeNumber
        : "PG036-" + String(index).padStart(3, "0"),
    employmentType: "FULL_TIME",
    status: "CALCULATED",
    currency: "PHP",
    grossAmount: "10.20",
    deductionsAmount: "0.10",
    netAmount: "10.10",
    compensationSnapshot: [],
    attendanceSnapshot: {},
    warnings: [],
    blocks: [],
    components: [],
    calculation,
    payslip: generated
      ? {
          id: index === 1 ? slip.id : "pg036-slip-" + index,
          reference: slip.reference,
          generatedAt,
          generatedBy: "actor",
          publishedAt: published ? date : null,
          publishedBy: published ? "actor" : null,
        }
      : null,
    payslipStatus: published
      ? "PUBLISHED"
      : generated
        ? "GENERATED"
        : "NOT_GENERATED",
  }
}

export const views = (page: Page) =>
  page.getByRole("group", { name: "Payroll history sections" })
export const toggle = (
  page: Page,
  name: "Payslips" | "Approved Runs" | "Payroll Requests",
) => views(page).getByRole("button", { name, exact: true })
export const viewSlip = (page: Page) =>
  page.getByRole("button", {
    name:
      "View payslip for " + slip.employeeName + ", " + period + ", revision 1",
  })
export const previewFrame = (page: Page) =>
  page.getByTitle("Payslip preview for " + slip.employeeName)
export const openRun = (page: Page) =>
  page.getByRole("button", { name: "View approved run details for " + period })
export const dialog = (page: Page) =>
  page.getByRole("dialog", { name: "Payslip Details" })

type Handler = (route: Route, url: URL) => Promise<void | boolean>
export async function mockPayroll(page: Page, handler: Handler) {
  await page.route("**/api/payroll/**", async (route) => {
    const url = new URL(route.request().url())
    if (await handler(route, url)) return
    if (url.pathname === payroll || url.pathname.endsWith("/overview"))
      return route.fulfill({
        json: {
          activeConfiguration: null,
          upcomingPeriods: [],
          recentRuns: [],
        },
      })
    if (url.pathname.endsWith("/settings/preferences"))
      return route.fulfill({ json: { requirePublicationConfirmation: true } })
    if (url.pathname.endsWith("/payslips"))
      return route.fulfill({ json: windowOf([slip]) })
    if (url.pathname.endsWith("/preview"))
      return route.fulfill({ contentType: "application/pdf", body: pdf })
    if (url.pathname.endsWith("/runs"))
      return route.fulfill({ json: windowOf([runSummary()]) })
    if (url.pathname.endsWith("/runs/" + runId))
      return route.fulfill({ json: runSummary() })
    if (url.pathname.endsWith("/items"))
      return route.fulfill({
        json: {
          ...windowOf([employeeItem(1, false), employeeItem(2, false)]),
          calculationId,
        },
      })
    if (url.pathname.endsWith("/requests"))
      return route.fulfill({ json: windowOf([]) })
    return route.fulfill({
      status: 404,
      json: { error: "Unmapped synthetic payroll fixture" },
    })
  })
}

export function hold() {
  let release!: () => void
  const ready = new Promise<void>((resolve) => {
    release = resolve
  })
  return { ready, release }
}

export async function runDrawer(page: Page, setup = true) {
  if (setup) await page.goto(routePath)
  await toggle(page, "Approved Runs").click()
  await openRun(page).click()
  await expect(
    page.getByRole("heading", { name: "Payslip Details" }),
  ).toBeVisible()
}

export async function verifyPg036TabResidency(page: Page) {
  const queries: string[] = []
  let failure = true
  const pending = hold()
  let queued = false
  let nextPayload = false
  const delivery = hold()
  await page.addInitScript(() => {
    const fetcher = window.fetch.bind(window)
    window.fetch = (input, options) =>
      fetcher(
        input,
        String(input).includes("search=pg036-delivered")
          ? { ...options, signal: undefined }
          : options,
      )
  })
  await page.route("**/api/payroll/**", async (route) => {
    const url = new URL(route.request().url())
    if (
      url.pathname.endsWith("/settings/preferences") ||
      url.pathname.endsWith("/overview")
    )
      return route.fallback()
    if (!/\/(payslips|runs|requests)$/.test(url.pathname))
      return route.fallback()
    queries.push(url.pathname.split("/").at(-1)!)
    if (url.pathname.endsWith("/payslips")) {
      if (failure) {
        return route.fulfill({
          status: 500,
          json: { error: "Synthetic list failed" },
        })
      }
      if (
        url.searchParams.get("search") === "pg036-delivered" &&
        !nextPayload
      ) {
        await delivery.ready
        return route.fulfill({
          json: windowOf([{ ...slip, reference: "PG036-DELIVERED-OLD" }]),
        })
      }
      if (queued) {
        queued = false
        await pending.ready
        return route
          .fulfill({
            json: windowOf([{ ...slip, reference: "PG036-OBSOLETE" }]),
          })
          .catch(() => {})
      }
      return route.fulfill({
        json: windowOf([
          {
            ...slip,
            reference: nextPayload ? "PG036-LATEST" : "PG036-RECOVERED",
          },
        ]),
      })
    }
    return route.fulfill({ json: windowOf([]) })
  })
  await page.reload()
  await expect(page.getByText("Synthetic list failed")).toBeVisible()
  await expect(
    page.getByRole("button", { name: /^(Retry|Try again)$/i }),
  ).toHaveCount(0)
  expect([...new Set(queries)]).toEqual(["payslips"])
  const enterOnly = async (
    tab: "Approved Runs" | "Payroll Requests" | "Payslips",
    kind: string,
  ) => {
    const start = queries.length
    await toggle(page, tab).click()
    await expect.poll(() => [...new Set(queries.slice(start))]).toEqual([kind])
  }
  await enterOnly("Approved Runs", "runs")
  await enterOnly("Payroll Requests", "requests")
  failure = false
  await enterOnly("Payslips", "payslips")
  await expect(page.getByText("PG036-RECOVERED")).toBeVisible()
  const search = page
    .getByRole("searchbox", { name: "Search payslips" })
    .or(page.getByRole("textbox", { name: "Search payslips" }))
  queued = true
  const requested = page.waitForRequest((req) =>
    req.url().includes("search=stale"),
  )
  await search.fill("stale")
  const old = await requested
  const failureEvent = page.waitForEvent("requestfailed", {
    predicate: (req) => req === old,
    timeout: 5000,
  })
  try {
    await toggle(page, "Payroll Requests").click()
    await failureEvent
    nextPayload = true
    await toggle(page, "Payslips").click()
    await expect(page.getByText("PG036-LATEST")).toBeVisible()
    await expect(page.getByText("PG036-OBSOLETE")).toHaveCount(0)
  } finally {
    pending.release()
  }
  nextPayload = false
  const send = page.waitForRequest((req) =>
    req.url().includes("search=pg036-delivered"),
  )
  await search.fill("pg036-delivered")
  const stale = await send
  const finished = page.waitForEvent("requestfinished", {
    predicate: (req) => req === stale,
    timeout: 7000,
  })
  try {
    await toggle(page, "Approved Runs").click()
    nextPayload = true
    await toggle(page, "Payslips").click()
    await expect(page.getByText("PG036-LATEST")).toBeVisible()
    delivery.release()
    await finished
    await expect(page.getByText("PG036-DELIVERED-OLD")).toHaveCount(0)
  } finally {
    delivery.release()
  }
}

export async function verifyPg036RunFilters(page: Page) {
  const seen: URL[] = []
  let runReady = false
  let itemsReady = false
  const competing = runSummary(2)
  const otherId = runId + "-other"
  const items = Array.from({ length: 11 }, (_, n) =>
    employeeItem(n + 1, n !== 10),
  )
  await mockPayroll(page, async (route, url) => {
    seen.push(url)
    if (url.pathname.endsWith("/runs")) {
      await route.fulfill({
        json: windowOf([
          runSummary(1),
          {
            ...competing,
            id: otherId,
            period: {
              ...competing.period,
              cutoffLabel: "Synthetic other approved run",
            },
            latestCalculation: {
              ...competing.latestCalculation,
              id: calculationId + "-other",
            },
          },
        ]),
      })
      return true
    }
    if (url.pathname.endsWith("/runs/" + runId)) {
      if (!runReady) {
        await route.fulfill({
          status: 500,
          json: { error: "Synthetic run failed" },
        })
      } else await route.fulfill({ json: runSummary(1) })
      return true
    }
    if (url.pathname.endsWith("/items")) {
      if (!itemsReady) {
        await route.fulfill({
          status: 500,
          json: { error: "Synthetic employee load failed" },
        })
      } else {
        const pageNumber = Number(url.searchParams.get("page"))
        const search = url.searchParams.get("search") ?? ""
        const rows = search
          ? items.filter((item) => item.employeeName.includes(search))
          : items
        await route.fulfill({
          json: {
            ...windowOf(
              rows.slice((pageNumber - 1) * 10, pageNumber * 10),
              rows.length,
              pageNumber,
            ),
            calculationId,
          },
        })
      }
      return true
    }
  })
  await runDrawer(page)
  await expect(page.getByText("Synthetic run failed")).toBeVisible()
  runReady = true
  await dialog(page)
    .getByRole("button", { name: "Try again", exact: true })
    .click()
  await dialog(page).getByRole("tab", { name: "Employees" }).click()
  await expect(page.getByText("Synthetic employee load failed")).toBeVisible()
  itemsReady = true
  await dialog(page)
    .getByRole("button", { name: "Try again", exact: true })
    .click()
  await expect(
    dialog(page).getByText(slip.employeeName, { exact: true }),
  ).toBeVisible()
  expect(
    seen
      .find((url) => url.pathname.endsWith("/runs"))
      ?.searchParams.get("status"),
  ).toBe("APPROVED")
  expect(
    seen
      .filter((url) => url.pathname.endsWith("/items"))
      .every(
        (url) =>
          url.pathname === payroll + "/runs/" + runId + "/items" &&
          url.searchParams.get("calculationId") === calculationId,
      ),
  ).toBe(true)
  await dialog(page)
    .getByRole("button", { name: /Next page/i })
    .click()
  await expect(
    dialog(page).getByText("Synthetic Payroll 11", { exact: true }),
  ).toBeVisible()
  await dialog(page)
    .getByRole("button", { name: "Review payslip for Synthetic Payroll 11" })
    .click()
  await expect(
    dialog(page).getByText("Payslip not generated", { exact: true }),
  ).toBeVisible()
  await expect(
    dialog(page).getByRole("button", { name: "Download PDF" }),
  ).toBeDisabled()
  await dialog(page).getByRole("button", { name: /Back/i }).click()
  await expect(
    dialog(page).getByText("Synthetic Payroll 11", { exact: true }),
  ).toBeVisible()
  await dialog(page)
    .getByPlaceholder(/Search employee or ID/)
    .fill("11")
  await expect
    .poll(() =>
      seen.some(
        (url) =>
          url.pathname.endsWith("/items") &&
          url.searchParams.get("page") === "1" &&
          url.searchParams.get("search") === "11",
      ),
    )
    .toBe(true)
}

export async function verifyPg036PublishPreferences(page: Page) {
  for (const mode of [
    "true",
    "false",
    "unavailable",
    "pending",
    "missing",
  ] as const) {
    const posts: string[] = []
    let count = 0
    const preference = hold()
    const handler = async (route: Route, url: URL) => {
      if (url.pathname.endsWith("/settings/preferences")) {
        if (mode === "pending") await preference.ready
        await route.fulfill(
          mode === "unavailable"
            ? {
                status: 500,
                json: { error: "Synthetic preferences unavailable" },
              }
            : {
                json:
                  mode === "missing"
                    ? {}
                    : { requirePublicationConfirmation: mode !== "false" },
              },
        )
        return true
      }
      if (url.pathname.endsWith("/runs/" + runId)) {
        await route.fulfill({ json: runSummary(2, count) })
        return true
      }
      if (url.pathname.endsWith("/publish-payslips")) {
        posts.push(url.pathname)
        if (mode === "false" && posts.length === 1) {
          await route.fulfill({
            status: 409,
            json: { error: "Synthetic publish conflict" },
          })
        } else {
          count = 2
          await route.fulfill({ json: { total: 2, changed: 2 } })
        }
        return true
      }
    }
    await mockPayroll(page, handler)
    await runDrawer(page)
    const publish = dialog(page).getByRole("button", {
      name: "Publish payslips",
      exact: true,
    })
    const confirm = page.getByRole("dialog", { name: "Publish payslips?" })
    try {
      await publish.click()
      if (mode === "pending") await expect(confirm).toBeVisible()
    } finally {
      preference.release()
    }
    if (mode === "false") {
      await expect(page.getByText("Synthetic publish conflict")).toBeVisible()
      await expect(confirm).toHaveCount(0)
      await publish.click()
    } else {
      await expect(confirm).toBeVisible()
      await page.keyboard.press("Escape")
      await expect(confirm).toHaveCount(0)
      expect(posts).toEqual([])
      await publish.click()
      await confirm
        .getByRole("button", { name: "Publish", exact: true })
        .click()
    }
    await expect(
      dialog(page).getByRole("button", { name: "Payslips published" }),
    ).toBeDisabled()
    expect(posts).toEqual(
      Array.from(
        { length: mode === "false" ? 2 : 1 },
        () => payroll + "/runs/" + runId + "/publish-payslips",
      ),
    )
  }
  await restoreSession(page, "SUPERADMIN")
  await mockPayroll(page, async (route, url) => {
    if (!url.pathname.endsWith("/runs/" + runId)) return
    await route.fulfill({ json: runSummary(2, 0) })
    return true
  })
  await runDrawer(page)
  await expect(
    dialog(page).getByRole("button", {
      name: /Publish payslips|Generate payslips/,
    }),
  ).toHaveCount(0)
}
