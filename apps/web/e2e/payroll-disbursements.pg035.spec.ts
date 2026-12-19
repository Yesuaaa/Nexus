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
const path = "/module/payroll/disbursements/batches"
const api = "/api/payroll/disbursements"
const marker = "Synthetic <pg035-marker>literal payment label</pg035-marker>"
const first = {
  id: "batch-one",
  period: "Synthetic period one",
  runId: "run-one",
  frequency: "MONTHLY",
  revision: 3,
  status: "DRAFT",
  employeeCount: 1,
  blockedCount: 1,
  totalNet: "18.05",
  proposedAmount: "0.00",
  createdAt: "2070-01-01T00:00:00Z",
}
type Batch = typeof first
const second: Batch = {
  ...first,
  id: "batch-two",
  period: "Synthetic period two",
  runId: "run-two",
}
const item = {
  id: "payout-one",
  employeeId: "employee-one",
  employeeNumberSnapshot: "EMP-01",
  employeeEmail: "employee@example.test",
  employeeNameSnapshot: "Synthetic Employee",
  approvedNet: "18.05",
  amount: "18.05",
  status: "BLOCKED",
  reason: "Synthetic test destination",
  destination: null as { kind: string; masked: string } | null,
  attempt: null as { outcome: string } | null,
}
const pageOf = <T>(rows: T[], page = 1, pageSize = 10) => ({
  rows: rows.slice((page - 1) * pageSize, page * pageSize),
  page,
  pageSize,
  total: rows.length,
})
function detail(batch: Batch, state = item, history: unknown[] = []) {
  return {
    ...batch,
    items: [state],
    itemsPage: pageOf([state]),
    simulatorEnabled: true,
    history,
    provider: { enabled: false },
  }
}
const event = (
  id: string,
  activity: string,
  createdAt = "2070-01-01T15:59:00Z",
  actorName = "Synthetic Writer",
) => ({
  id,
  changes: { activity },
  createdAt,
  actorAccountId: "synthetic-writer",
  actorName,
})
type Hit = {
  method: string
  path: string
  query: URLSearchParams
  body: unknown
}
type Override = (route: Route, hit: Hit) => Promise<boolean>
async function mocks(
  page: Page,
  batches: Batch[],
  override?: Override,
  preferences: boolean | "error" = true,
) {
  const hits: Hit[] = []
  await page.route("**/api/payroll/settings/preferences", (route) =>
    preferences === "error"
      ? route.fulfill({
          status: 500,
          json: { error: "Synthetic preferences failure" },
        })
      : route.fulfill({ json: { requireSimulationConfirmation: preferences } }),
  )
  await page.route("**/api/payroll/runs?**", (route) =>
    route.fulfill({ json: pageOf([]) }),
  )
  await page.route("**/api/payroll/disbursements**", async (route) => {
    const request = route.request()
    const parsed = new URL(request.url())
    const hit = {
      method: request.method(),
      path: parsed.pathname,
      query: parsed.searchParams,
      body: request.headers()["content-type"]?.includes("text/csv")
        ? request.postData()
        : request.postDataJSON(),
    }
    hits.push(hit)
    if (await override?.(route, hit)) return
    if (hit.path === api && hit.method === "GET") {
      const search = (hit.query.get("search") ?? "").toLowerCase()
      const status = hit.query.get("status")
      const selected = batches.filter(
        (batch) =>
          batch.period.toLowerCase().includes(search) &&
          (!status || batch.status === status),
      )
      return route.fulfill({
        json: pageOf(selected, Number(hit.query.get("page") ?? "1")),
      })
    }
    const batch = batches.find(({ id }) => hit.path === api + "/" + id)
    if (batch && hit.method === "GET")
      return route.fulfill({ json: detail(batch) })
    return route.fulfill({
      status: 404,
      json: { error: "Unexpected synthetic request" },
    })
  })
  return hits
}
const button = (page: Page, batch: Batch) =>
  page.getByRole("button", {
    name: "View disbursement batch " + batch.period,
    exact: true,
  })
const panel = (page: Page) =>
  page.getByRole("dialog", { name: "Disbursement Details", exact: true })
const tab = (page: Page, name: string) =>
  panel(page).getByRole("tab", { name, exact: true })
const search = (page: Page) =>
  page.getByRole("searchbox", { name: "Search batches" })
const writes = (hits: Hit[]) => hits.filter(({ method }) => method === "POST")
async function choose(scope: Page | Locator, label: string, value: string) {
  await scope.getByRole("combobox", { name: label, exact: true }).click()
  const page = "page" in scope ? scope.page() : scope
  await page.getByRole("option", { name: value, exact: true }).click()
}
function barrier() {
  let release!: () => void
  const waiting = new Promise<void>((resolve) => {
    release = resolve
  })
  return { waiting, release }
}
async function keyboardReach(page: Page, target: Locator) {
  for (let n = 0; n < 80; n++) {
    if (await target.evaluate((element) => document.activeElement === element))
      break
    await page.keyboard.press("Tab")
  }
  await expect(target).toBeFocused()
}
async function payouts(page: Page, batch = first) {
  await button(page, batch).click()
  await tab(page, "Employee payouts").click()
}
function action(page: Page, name = item.employeeNameSnapshot) {
  return panel(page).getByRole("button", {
    name: "Actions for " + name,
    exact: true,
  })
}
async function menu(page: Page, name: string) {
  await action(page).click()
  await page.getByRole("menuitem", { name, exact: true }).click()
}
const simDialog = (page: Page) =>
  page.getByRole("dialog", { name: "Record sandbox simulation?" })
const destDialog = (page: Page) =>
  page.getByRole("dialog", { name: "Configure local simulator destination" })
const confirm = (dialog: Locator, name: string) =>
  dialog.getByRole("button", { name, exact: true })

test("bank response upload previews before writing import history", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  const exportPath = `${api}/${first.id}/bank-batches/prepared-one/exports/export-one`
  const checksum = "a".repeat(64)
  const csv = "bank_reference;amount\ntxn-01;18.05\n"
  let imported = false
  let matchesExport = false
  const summary = {
    total: 1,
    matched: 1,
    invalid: 0,
    duplicates: 0,
    unmatched: 0,
    statuses: { SUCCESS: 1 },
  }
  await mocks(page, [first], async (route, hit) => {
    if (hit.path === `${api}/${first.id}/bank-batches`) {
      await route.fulfill({
        json: [
          {
            id: "prepared-one",
            preparedAt: first.createdAt,
            _count: { instructions: 1 },
            exports: [
              {
                id: "export-one",
                fileName: "outbound.csv",
                size: 8,
                checksum,
                instructionCount: 1,
                total: "18.05",
                currency: "PHP",
                createdAt: first.createdAt,
                createdBy: "fixture",
                version: {
                  id: "export-format",
                  profileId: "profile-one",
                  version: 1,
                  name: "CSV",
                  institution: "Synthetic",
                },
              },
            ],
          },
        ],
      })
      return true
    }
    if (hit.path === api + "/bank-formats/profile-one/response-formats") {
      await route.fulfill({ json: [{ id: "response-version", version: 1 }] })
      return true
    }
    const record = {
      id: "import-one",
      fileName: "bank-response.csv",
      createdAt: first.createdAt,
      checksum,
      summary,
      format: { version: 1 },
    }
    if (hit.path === exportPath + "/responses" && hit.method === "GET") {
      await route.fulfill({ json: imported ? [record] : [] })
      return true
    }
    if (hit.path === exportPath + "/responses/preview") {
      expect(hit.body).toBe(csv)
      expect(imported).toBe(false)
      await route.fulfill({
        json: {
          checksum,
          summary: matchesExport
            ? summary
            : { ...summary, matched: 0, invalid: 1 },
          alreadyImported: false,
          rows: [
            {
              rowNumber: 2,
              amount: "18.05",
              currency: "PHP",
              match: matchesExport ? "EXACT_MATCH" : "INVALID_REFERENCE",
              classification: "SUCCESS",
              issue: matchesExport
                ? null
                : "No verified instruction reference in this export",
            },
          ],
        },
      })
      return true
    }
    if (hit.path === exportPath + "/responses") {
      expect(route.request().headers()["x-bank-response-checksum"]).toBe(
        checksum,
      )
      imported = true
      await route.fulfill({ status: 201, json: { replay: false, record } })
      return true
    }
    return false
  })
  await page.goto(path)
  await button(page, first).click()
  await tab(page, "Bank files").click()
  await page.getByRole("button", { name: "Import Bank Response" }).click()
  const dialog = page.getByRole("dialog", { name: "Import Bank Response" })
  await expect(dialog.getByText("outbound.csv", { exact: true })).toBeVisible()
  const footer = dialog.locator("footer")
  await choose(dialog, "Response format version", "Version 1")
  await dialog.getByLabel("Bank response CSV").setInputFiles({
    name: "bank-response.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(csv),
  })
  await confirm(footer, "Validate and preview").click()
  await expect(
    dialog.getByText(
      "Check that this response belongs to the payment file shown above.",
    ),
  ).toBeVisible()
  matchesExport = true
  await confirm(footer, "Validate and preview").click()
  await expect(dialog.getByText(/1 rows.*1 matched/)).toBeVisible()
  const row = dialog.getByRole("listitem").filter({ hasText: "Row 2" })
  await expect(row.getByText("Success", { exact: true })).toBeVisible()
  await expect(row.getByText("Exact match", { exact: true })).toBeVisible()
  expect(imported).toBe(false)
  await confirm(footer, "Confirm import").click()
  await expect(
    dialog.getByRole("heading", { name: "Response imported" }),
  ).toBeVisible()
  await expect(dialog.getByLabel("Bank response CSV")).toHaveCount(0)
  await dialog.getByText("Import details", { exact: true }).click()
  await expect(dialog.getByText("import-one", { exact: true })).toBeVisible()
  await confirm(footer, "Done").click()
  await page.getByRole("button", { name: "Import Bank Response" }).click()
  await expect(
    dialog.getByRole("heading", { name: "Response imported" }),
  ).toBeVisible()
  await confirm(footer, "Import another response").click()
  await expect(confirm(footer, "Validate and preview")).toBeDisabled()
  await expect(dialog.getByRole("button", { name: "Choose CSV" })).toBeVisible()
  await confirm(footer, "Back").click()
  await expect(
    dialog.getByRole("heading", { name: "Response imported" }),
  ).toBeVisible()
})

test("bank batch checklist prepares multiple selected payouts in one request", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  const batch = { ...first, status: "BLOCKED", employeeCount: 3 }
  const batchesPath = `${api}/${batch.id}/bank-batches`
  const candidates = [
    {
      payoutItemId: "payout-alex",
      employeeName: "Alex Rivera",
      available: "18.05",
      destinations: [{ id: "alex-bank", channel: "PH_BPI", masked: "0001" }],
    },
    {
      payoutItemId: "payout-jamie",
      employeeName: "Jamie Navarro",
      available: "25.00",
      destinations: [
        { id: "jamie-first-bank", channel: "PH_BPI", masked: "0002" },
        { id: "jamie-second-bank", channel: "PH_BPI", masked: "0003" },
      ],
    },
    {
      payoutItemId: "payout-robin",
      employeeName: "Robin Santos",
      available: "32.00",
      destinations: [{ id: "robin-bank", channel: "PH_BPI", masked: "0004" }],
    },
  ]
  const prepared = {
    id: "prepared-multiple",
    preparedAt: batch.createdAt,
    _count: { instructions: 2 },
    exports: [],
  }
  let saved = false
  const hits = await mocks(page, [batch], async (route, hit) => {
    if (hit.path === `${api}/${batch.id}/bank-batch-candidates`) {
      await route.fulfill({ json: candidates })
      return true
    }
    if (hit.path !== batchesPath) return false
    if (hit.method === "POST") {
      saved = true
      await route.fulfill({ status: 201, json: prepared })
    } else {
      await route.fulfill({ json: saved ? [prepared] : [] })
    }
    return true
  })

  await page.goto(path)
  await choose(page, "Batch status", "All statuses")
  await button(page, batch).click()
  await tab(page, "Bank files").click()
  await confirm(panel(page), "Prepare bank transfer batch").click()
  const dialog = page.getByRole("dialog", {
    name: "Prepare bank transfer batch",
  })
  await confirm(dialog, "Select all").click()
  await expect(dialog.getByText("3 selected")).toBeVisible()
  await confirm(dialog, "Clear selection").click()
  await dialog.getByRole("checkbox", { name: "Select Alex Rivera" }).check()
  await dialog.getByRole("checkbox", { name: "Select Jamie Navarro" }).check()
  await expect(dialog.getByRole("spinbutton")).toHaveCount(0)
  await page.setViewportSize({ width: 375, height: 812 })
  await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "dark" })
  await confirm(dialog, "Review payouts").click()
  await expect(
    dialog.getByRole("heading", { name: /Review payouts/ }),
  ).toBeFocused()
  await expect(dialog.getByText("Robin Santos", { exact: true })).toHaveCount(0)
  expect(
    await dialog.evaluate(
      (element) => element.scrollWidth <= element.clientWidth,
    ),
  ).toBe(true)
  await expect(confirm(dialog, "Prepare batch")).toBeDisabled()
  await choose(
    dialog.getByRole("listitem").filter({ hasText: "Jamie Navarro" }),
    "Approved bank destination",
    "PH_BPI 0003",
  )
  await dialog
    .getByRole("spinbutton", { name: "Amount (PHP) for Alex Rivera" })
    .fill("10.05")
  await expect(dialog.getByText(/2 selected.*35\.05/)).toBeVisible()
  await page.setViewportSize({ width: 812, height: 375 })
  await confirm(dialog, "Back").click()
  await expect(
    dialog.getByRole("checkbox", { name: "Select Alex Rivera" }),
  ).toBeChecked()
  await confirm(dialog, "Review payouts").click()
  await expect(
    dialog.getByRole("spinbutton", { name: "Amount (PHP) for Alex Rivera" }),
  ).toHaveValue("10.05")
  await confirm(dialog, "Prepare batch").click()

  await expect(panel(page).getByText("2 instructions")).toBeVisible()
  expect(writes(hits)).toMatchObject([
    {
      path: batchesPath,
      body: {
        requestId: expect.any(String),
        items: [
          {
            payoutItemId: "payout-alex",
            destinationId: "alex-bank",
            expectedAvailable: "18.05",
            amount: "10.05",
          },
          {
            payoutItemId: "payout-jamie",
            destinationId: "jamie-second-bank",
            expectedAvailable: "25.00",
            amount: "25.00",
          },
        ],
      },
    },
  ])
})

test("bank files validate, generate and download through the disbursement drawer", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  const prepared = "prepared-one"
  const version = {
    id: "version-one",
    institution: "Synthetic Bank",
    name: "Payroll CSV",
    currency: "PHP",
    version: 1,
    active: true,
  }
  const file = {
    id: "export-one",
    fileName: "synthetic_payroll.csv",
    size: 8,
    checksum: "a".repeat(64),
    instructionCount: 1,
    total: "18.05",
    currency: "PHP",
    createdAt: first.createdAt,
    createdBy: "fixture-admin",
    version,
  }
  const batchesPath = `${api}/${first.id}/bank-batches`
  const exportsPath = `${batchesPath}/${prepared}/exports`
  let generated = false
  const hits = await mocks(page, [first], async (route, hit) => {
    if (hit.path === batchesPath) {
      await route.fulfill({
        json: [
          {
            id: prepared,
            preparedAt: first.createdAt,
            _count: { instructions: 1 },
            exports: generated ? [file] : [],
          },
        ],
      })
      return true
    }
    if (hit.path === api + "/bank-formats") {
      await route.fulfill({
        json: [{ id: "profile-one", retiredAt: null, versions: [version] }],
      })
      return true
    }
    if (hit.path === exportsPath + "/preview") {
      await route.fulfill({
        json: {
          ...version,
          count: 1,
          exports: 0,
          total: "18.05",
          valid: true,
          columns: ["Account", "Amount"],
          results: [
            { id: "row-one", cells: ["•••• 0001", "18.05"], issues: [] },
          ],
        },
      })
      return true
    }
    if (hit.path === exportsPath) {
      generated = true
      expect(hit.body).toMatchObject({
        versionId: version.id,
        confirmReexport: false,
      })
      await route.fulfill({ status: 201, json: file })
      return true
    }
    if (hit.path === `${exportsPath}/${file.id}/download`) {
      await route.fulfill({ contentType: "text/csv", body: "fixture\n" })
      return true
    }
    return false
  })
  await page.goto(path)
  await button(page, first).click()
  await tab(page, "Bank files").click()
  await page.getByRole("button", { name: "Prepare Payment File" }).click()
  const dialog = page.getByRole("dialog", { name: "Prepare Payment File" })
  await choose(
    dialog,
    "Active bank format",
    "Synthetic Bank · Payroll CSV · PHP · CSV · v1",
  )
  await confirm(dialog, "Validate and preview").click()
  await expect(dialog.getByText("•••• 0001")).toBeVisible()
  await confirm(dialog, "Generate CSV").click()
  await expect(dialog.getByText("CSV generated")).toBeVisible()
  const downloading = page.waitForEvent("download")
  await confirm(dialog, "Download CSV").click()
  expect((await downloading).suggestedFilename()).toBe(file.fileName)
  await confirm(dialog, "View export history").click()
  await panel(page).getByText("Export details", { exact: true }).click()
  await expect(panel(page).getByText(file.fileName)).toBeVisible()
  expect(writes(hits).map((hit) => hit.path)).toEqual([
    exportsPath + "/preview",
    exportsPath,
  ])
})

test("bank format directory is read-only for Superadmin", async ({ page }) => {
  await restoreSession(page, "SUPERADMIN")
  await page.route("**/api/payroll/disbursements/bank-formats", (route) =>
    route.fulfill({
      json: [
        {
          id: "profile-one",
          retiredAt: null,
          versions: [
            {
              id: "version-one",
              institution: "Synthetic Bank",
              name: "Payroll CSV",
              currency: "PHP",
              version: 1,
              active: false,
              createdAt: first.createdAt,
              createdBy: "fixture-admin",
              configuration: {
                columns: [{ header: "Amount", field: "amount" }],
              },
            },
          ],
        },
      ],
    }),
  )
  await page.goto("/module/payroll/disbursements/bank-formats")
  await expect(
    page.getByRole("heading", { name: "Bank Formats", exact: true }),
  ).toBeVisible()
  await page
    .getByRole("button", { name: "View versions for Payroll CSV" })
    .click()
  const formatPanel = page.getByRole("dialog", { name: "Payroll CSV" })
  await expect(
    formatPanel.getByRole("heading", { name: "Version 1" }),
  ).toBeVisible()
  await expect(formatPanel.getByText("Draft", { exact: true })).toBeVisible()
  await expect(
    page.getByRole("button", { name: /new bank format|activate|retire/i }),
  ).toHaveCount(0)
})

for (const role of ["ADMIN", "SUPERADMIN"] as const) {
  test(
    "PG-035-F001-A001-T001 portal admission " + role,
    async ({ page, request }) => {
      expect((await request.get(path, { timeout: 40000 })).status()).toBe(200)
      await restoreSession(page, role)
      const hits = await mocks(page, [])
      await page.route("**/api/payroll/overview?**", (route) =>
        route.fulfill({
          json: {
            scope: { periods: 0, from: null, to: null },
            approvedNet: "0.00",
            approvedRuns: 0,
            realConfirmedPaid: "0.00",
            pendingApprovals: 0,
            currentExceptions: 0,
            trend: [],
            payoutCounts: {},
            exceptionCounts: [],
            attention: [],
          },
        }),
      )
      await page.route("**/api/payroll/reports?**", (route) =>
        route.fulfill({ json: { metrics: [] } }),
      )
      await page.goto("/module/payroll")
      await page
        .getByRole("button", { name: "Disbursements", exact: true })
        .click()
      const nav = page.getByRole("link", { name: "Disbursement Batches" })
      await expect(nav).toHaveAttribute("href", path)
      await nav.click()
      await expect(page).toHaveURL(new RegExp(path + "$"))
      await expect(
        page.getByRole("main", { name: "Disbursements" }),
      ).toBeVisible()
      await expect(
        page.getByRole("heading", { name: "Batches", exact: true }),
      ).toBeVisible()
      await expect.poll(() => hits.some(({ path }) => path === api)).toBe(true)
      await page.goto(path)
      const prepare = page.getByRole("button", {
        name: "Prepare batch",
        exact: true,
      })
      if (role === "ADMIN") await expect(prepare).toBeVisible()
      else {
        await expect(page.getByText("Read only", { exact: true })).toBeVisible()
        await expect(prepare).toHaveCount(0)
      }
      await expect(page).toHaveURL(new RegExp(path + "$"))
    },
  )
}

for (const [scenario, destination] of [
  ["STAFF", "/module"],
  ["USER", "/dashboard"],
  ["signed out", "/login"],
  ["missing read", "/module"],
  ["inactive DTO", "/module"],
] as const) {
  test(
    "PG-035-F001-A002-T002 forbidden portal " + scenario,
    async ({ page }) => {
      if (scenario === "STAFF" || scenario === "USER")
        await restoreSession(page, scenario)
      if (scenario === "missing read")
        await restoreSession(page, "ADMIN", {
          account: {
            permissions: accountFor("ADMIN").permissions.filter(
              (permission) => permission !== "payroll:read",
            ),
          },
        })
      if (scenario === "inactive DTO")
        await restoreSession(page, "ADMIN", { account: { isActive: false } })
      const registered: string[] = []
      page.on("request", (request) => {
        const p = new URL(request.url()).pathname
        if (
          p.startsWith(api) ||
          p === "/api/payroll/settings/preferences" ||
          p === "/api/payroll/runs"
        )
          registered.push(p)
      })
      await mocks(page, [first])
      await page.goto(path)
      await expect(page).toHaveURL(new RegExp(destination + "(?:[?].*)?$"))
      await expect(
        page.getByRole("main", { name: "Disbursements" }),
      ).toHaveCount(0)
      await expect(button(page, first)).toHaveCount(0)
      expect(registered).toEqual([])
    },
  )
}

test("PG-035-F002-A005-T008 batch offsets and filter resets", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  const batches = Array.from({ length: 21 }, (_, i) => ({
    ...first,
    id: "batch-" + i,
    period: "Synthetic period " + String(i + 1).padStart(2, "0"),
    status: i === 20 ? "BLOCKED" : "DRAFT",
  }))
  const hits = await mocks(page, batches)
  await page.goto(path)
  const nav = page.getByRole("navigation", { name: "Batch pages" })
  const next = nav.getByRole("button", { name: "Next page" })
  const previous = nav.getByRole("button", { name: "Previous page" })
  await expect(button(page, batches[0]!)).toBeVisible()
  await expect(previous).toBeDisabled()
  await next.click()
  await expect(
    page.getByText("Showing 11–20 of 21", { exact: true }),
  ).toBeVisible()
  await expect(button(page, batches[10]!)).toBeVisible()
  await next.click()
  await expect(
    page.getByText("Showing 21–21 of 21", { exact: true }),
  ).toBeVisible()
  await expect(next).toBeDisabled()
  await previous.click()
  await expect(button(page, batches[10]!)).toBeVisible()
  await choose(page, "Batch status", "Blocked")
  await expect(button(page, batches[20]!)).toBeVisible()
  expect([
    hits.at(-1)?.query.get("page"),
    hits.at(-1)?.query.get("status"),
  ]).toEqual(["1", "BLOCKED"])
  await choose(page, "Batch status", "All statuses")
  await next.click()
  await expect(button(page, batches[10]!)).toBeVisible()
  await search(page).fill("period 01")
  await expect(button(page, batches[0]!)).toBeVisible()
  expect([
    hits.at(-1)?.query.get("page"),
    hits.at(-1)?.query.get("search"),
  ]).toEqual(["1", "period 01"])
  await search(page).clear()
  await expect(
    page.getByText("Showing 1–10 of 21", { exact: true }),
  ).toBeVisible()
  expect(hits.at(-1)?.query.get("search")).toBe("")
})

test("PG-035-F003-A004-T012 keyboard drawer and Manila activity", async ({
  page,
}) => {
  await page.addInitScript(() => {
    customElements.define(
      "pg035-marker",
      class extends HTMLElement {
        connectedCallback() {
          Reflect.set(window, "pg035MarkerExecuted", true)
        }
      },
    )
  })
  await restoreSession(page, "ADMIN")
  const entries = [
    event("event-before", "DISBURSEMENT_PREPARED"),
    event(
      "event-after",
      "DISBURSEMENT_VALIDATED",
      "2070-01-01T16:00:00Z",
      marker,
    ),
  ]
  await mocks(page, [first, second], async (route, hit) => {
    if (hit.path !== api + "/" + second.id) return false
    await route.fulfill({
      json: detail(second, { ...item, employeeNameSnapshot: marker }, entries),
    })
    return true
  })
  await page.goto(path)
  await keyboardReach(page, button(page, second))
  await page.keyboard.press("Enter")
  await expect(panel(page)).toBeVisible()
  await keyboardReach(page, tab(page, "Payroll source"))
  await page.keyboard.press("ArrowRight")
  await expect(tab(page, "Employee payouts")).toHaveAttribute(
    "aria-selected",
    "true",
  )
  await expect(panel(page).getByText(marker, { exact: true })).toBeVisible()
  await page.keyboard.press("ArrowRight")
  await expect(tab(page, "Activity history")).toHaveAttribute(
    "aria-selected",
    "true",
  )
  await expect(
    panel(page).getByRole("list", {
      name: "January 1, 2070 disbursement activity",
    }),
  ).toContainText("Disbursement prepared")
  await expect(
    panel(page).getByRole("list", {
      name: "January 1, 2070 disbursement activity",
    }),
  ).toContainText("Synthetic Writer")
  await expect(
    panel(page).getByRole("list", {
      name: "January 2, 2070 disbursement activity",
    }),
  ).toContainText("Disbursement validated")
  await expect(
    panel(page).getByRole("list", {
      name: "January 2, 2070 disbursement activity",
    }),
  ).toContainText(marker)
  await expect(
    panel(page).getByText("Event event-after", { exact: true }),
  ).toBeVisible()
  await expect(panel(page).locator("pg035-marker")).toHaveCount(0)
  expect(
    await page.evaluate(() => Reflect.get(window, "pg035MarkerExecuted")),
  ).toBeUndefined()
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press("Tab")
    expect(
      await panel(page).evaluate((node) =>
        node.contains(document.activeElement),
      ),
    ).toBe(true)
  }
  await page.keyboard.press("Escape")
  await expect(panel(page)).toBeHidden()
  await expect(button(page, second)).toBeFocused()
  await button(page, first).click()
  await tab(page, "Activity history").click()
  await expect(
    panel(page).getByText("No activity recorded for this batch.", {
      exact: true,
    }),
  ).toBeVisible()
})

for (const mode of [
  "list abort",
  "list late",
  "drawer abort",
  "drawer late",
  "drawer failure",
] as const) {
  test("PG-035-F003-A005-T013 " + mode, async ({ page }) => {
    await restoreSession(page, "ADMIN")
    const oldPath = mode.startsWith("list") ? api : api + "/" + first.id
    const old = (url: URL) =>
      url.pathname === oldPath &&
      (!mode.startsWith("list") || url.searchParams.get("search") === "one")
    if (mode.endsWith("late"))
      await page.addInitScript(
        ({ oldPath, list }) => {
          const original = window.fetch.bind(window)
          window.fetch = (request, options) => {
            const url = new URL(
              request instanceof Request ? request.url : String(request),
              location.origin,
            )
            if (
              url.origin === location.origin &&
              url.pathname === oldPath &&
              (!list || url.searchParams.get("search") === "one")
            )
              return original(request, {
                ...options,
                signal: new AbortController().signal,
              })
            return original(request, options)
          }
        },
        { oldPath, list: mode.startsWith("list") },
      )
    const hold = barrier()
    const events: string[] = []
    page.on("requestfailed", (request) => {
      if (old(new URL(request.url())))
        events.push(request.failure()?.errorText ?? "failed")
    })
    page.on("requestfinished", (request) => {
      if (old(new URL(request.url()))) events.push("delivered")
    })
    let failed = false
    const hits = await mocks(page, [first, second], async (route, hit) => {
      if (hit.path === api + "/" + second.id) {
        if (mode === "drawer failure" && !failed) {
          failed = true
          await route.fulfill({
            status: 500,
            json: { error: "Synthetic drawer failure" },
          })
        } else
          await route.fulfill({
            json: detail(
              second,
              { ...item, employeeNameSnapshot: "Current synthetic item" },
              [event("current", "DISBURSEMENT_PREPARED")],
            ),
          })
        return true
      }
      if (!old(new URL(route.request().url())) || mode === "drawer failure")
        return false
      events.push("held")
      await hold.waiting
      events.push("released")
      await route
        .fulfill({
          json: mode.startsWith("list")
            ? pageOf([first])
            : detail(first, {
                ...item,
                employeeNameSnapshot: "Obsolete synthetic item",
              }),
        })
        .catch(() => {})
      return true
    })
    try {
      await page.goto(path)
      if (mode === "drawer failure") {
        await button(page, second).click()
        await expect(panel(page).getByRole("alert")).toContainText(
          "Synthetic drawer failure",
        )
        await expect(
          panel(page).getByText(first.period, { exact: true }),
        ).toHaveCount(0)
        await confirm(panel(page), "Close panel").click()
        await button(page, second).click()
      } else {
        if (mode.startsWith("list")) await search(page).fill("one")
        else await button(page, first).click()
        await expect.poll(() => events).toContain("held")
        if (mode.startsWith("list")) await search(page).fill("two")
        else {
          await page.keyboard.press("Escape")
          await button(page, second).click()
        }
      }
      if (mode.startsWith("list")) {
        await expect(button(page, second)).toBeVisible()
        await expect(search(page)).toHaveValue("two")
        await expect(
          page.getByText("Showing 1–1 of 1", { exact: true }),
        ).toBeVisible()
      } else {
        await expect(
          panel(page).getByText(second.runId, { exact: true }),
        ).toBeVisible()
      }
      if (mode.endsWith("abort"))
        await expect.poll(() => events).toContain("net::ERR_ABORTED")
      hold.release()
      if (mode !== "drawer failure")
        await expect.poll(() => events).toContain("released")
      if (mode.endsWith("late"))
        await expect.poll(() => events).toContain("delivered")
      if (mode.startsWith("list")) {
        await expect(button(page, first)).toHaveCount(0)
        await expect(button(page, second)).toBeVisible()
      } else {
        await tab(page, "Employee payouts").click()
        await expect(action(page, "Current synthetic item")).toBeVisible()
        await expect(action(page, "Obsolete synthetic item")).toHaveCount(0)
        await tab(page, "Activity history").click()
        await expect(
          panel(page).getByText("Event current", { exact: true }),
        ).toBeVisible()
      }
      expect(writes(hits)).toEqual([])
    } finally {
      hold.release()
    }
  })
}

for (const [section, widths] of [
  ["batch", [819, 820, 821]],
  ["payout", [459, 460, 461]],
] as const)
  for (const width of widths) {
    test(
      "PG-035-F003-A006-T014 " + section + " container " + width,
      async ({ page }) => {
        await page.setViewportSize({ width: 1440, height: 900 })
        await restoreSession(page, "ADMIN")
        await mocks(page, [first], async (route, hit) => {
          if (hit.path !== api + "/" + first.id) return false
          await route.fulfill({ json: detail({ ...first, status: "BLOCKED" }) })
          return true
        })
        await page.goto(path)
        if (section === "payout") await payouts(page)
        const surface = page.getByRole("table", {
          name:
            section === "batch" ? "Disbursement batches" : "Employee payouts",
          exact: true,
        })
        const target = section === "batch" ? button(page, first) : action(page)
        await expect(target).toBeVisible()
        const handle = await surface.elementHandle()
        const entry = await handle.evaluate((node, value) => {
          const el = node as HTMLElement
          const old = el.getAttribute("style")
          el.style.boxSizing = "content-box"
          el.style.width = value + "px"
          el.style.maxWidth = "none"
          return old
        }, width)
        try {
          const measured = await surface.evaluate((node) => {
            const css = getComputedStyle(node)
            return {
              width: parseFloat(css.width),
              overflow: node.scrollWidth - node.clientWidth,
              container: css.containerType,
            }
          })
          expect(measured.width).toBe(width)
          expect(measured.container).toContain("inline-size")
          const cells = await target.evaluate((node) => {
            const row = node.closest("[role=row]")
            if (!row) throw new Error("Missing payout row")
            return getComputedStyle(row)
              .gridTemplateColumns.split(" ")
              .map(parseFloat)
          })
          expect(measured.overflow).toBeLessThanOrEqual(1)
          if (section === "batch") {
            expect(cells).toHaveLength(width < 820 ? 2 : 7)
            const header = surface.getByRole("columnheader", {
              name: "Payroll period",
            })
            const position = await header.evaluate(
              (node) =>
                getComputedStyle(node.closest("[role=rowgroup]")!).position,
            )
            expect(position === "absolute").toBe(width < 820)
          } else {
            expect(cells).toHaveLength(5)
            expect(cells.slice(1)).toEqual(
              width < 460 ? [76, 82, 68, 32] : [88, 104, 74, 36],
            )
          }
          await keyboardReach(page, target)
          await page.keyboard.press("Enter")
          if (section === "batch") await expect(panel(page)).toBeVisible()
          else {
            await page.keyboard.press("ArrowDown")
            const option = page.getByRole("menuitem", {
              name: "Configure test destination",
              exact: true,
            })
            try {
              await expect(option).toBeVisible()
            } catch (error) {
              const diagnostics = await page.evaluate(() => {
                const action = document.querySelector(
                  '[aria-label="Actions for Synthetic Employee"]',
                )
                return {
                  expanded: action?.getAttribute("aria-expanded"),
                  activeRole: document.activeElement?.getAttribute("role"),
                  menus: [...document.querySelectorAll('[role="menu"]')].map(
                    (menu) => ({
                      hidden: Boolean(menu.closest('[aria-hidden="true"]')),
                      visibility: getComputedStyle(menu).visibility,
                      state: menu.getAttribute("data-state"),
                    }),
                  ),
                }
              })
              await test.info().attach("Payout menu exposure", {
                body: JSON.stringify(diagnostics),
                contentType: "application/json",
              })
              console.log(
                "PG-035 payout menu " +
                  width +
                  " " +
                  JSON.stringify(diagnostics),
              )
              throw error
            }
          }
        } finally {
          await handle.evaluate(
            (node, old) =>
              old === null
                ? node.removeAttribute("style")
                : node.setAttribute("style", old),
            entry,
          )
        }
      },
    )
  }

for (const mode of ["validate", "cancel"] as const) {
  test(
    "PG-035-F004-A003-T017 " + mode + " batch workflow",
    async ({ page }) => {
      await restoreSession(page, "ADMIN")
      const batch = { ...first }
      const hold = barrier()
      const activity: unknown[] = []
      let attempts = 0
      const hits = await mocks(page, [batch, second], async (route, hit) => {
        if (hit.path === api + "/" + batch.id && hit.method === "GET") {
          await route.fulfill({ json: detail(batch, item, activity) })
          return true
        }
        if (hit.path !== api + "/" + batch.id + "/" + mode) return false
        attempts++
        if (mode === "cancel" && attempts === 1) {
          await hold.waiting
          await route.fulfill({
            status: 409,
            json: { error: "Synthetic cancellation failure" },
          })
        } else {
          batch.status = mode === "cancel" ? "CANCELLED" : "BLOCKED"
          activity.push(
            event(
              "last",
              mode === "cancel"
                ? "DISBURSEMENT_CANCELLED"
                : "DISBURSEMENT_VALIDATED",
            ),
          )
          await route.fulfill({ json: batch })
        }
        return true
      })
      try {
        await page.goto(path)
        await button(page, batch).click()
        const launch = confirm(
          panel(page),
          mode === "validate" ? "Validate batch" : "Cancel batch",
        )
        await launch.click()
        if (mode === "cancel") {
          const dialog = page.getByRole("dialog", {
            name: "Cancel batch?",
            exact: true,
          })
          await expect(
            dialog.getByText(
              "This closes the batch and preserves its audit history.",
            ),
          ).toBeVisible()
          await expect(confirm(dialog, "Keep batch")).toBeFocused()
          await confirm(dialog, "Keep batch").click()
          await expect(dialog).toBeHidden()
          await launch.click()
          await page.keyboard.press("Escape")
          await expect(dialog).toBeHidden()
          expect(writes(hits)).toEqual([])
          await launch.click()
          await confirm(dialog, "Cancel batch").click()
          await expect(confirm(dialog, "Cancelling…")).toBeDisabled()
          await page.keyboard.press("Enter")
          expect(writes(hits)).toHaveLength(1)
          hold.release()
          await expect(dialog.getByRole("alert")).toContainText(
            "Synthetic cancellation failure",
          )
          await confirm(dialog, "Cancel batch").click()
          await expect(dialog).toBeHidden()
        }
        await expect(confirm(panel(page), "Validate batch")).toHaveCount(0)
        if (mode === "cancel")
          await expect(confirm(panel(page), "Cancel batch")).toHaveCount(0)
        else
          await expect(
            panel(page).getByText("Validated", { exact: true }).first(),
          ).toBeVisible()
        await tab(page, "Activity history").click()
        await expect(
          panel(page).getByText("Event last", { exact: true }),
        ).toBeVisible()
        expect(writes(hits).map(({ path, body }) => [path, body])).toEqual(
          Array.from({ length: mode === "cancel" ? 2 : 1 }, () => [
            api + "/" + batch.id + "/" + mode,
            null,
          ]),
        )
      } finally {
        hold.release()
      }
    },
  )
}

test("PG-035-F005-A003-T021 configure destination by keyboard and retry", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  let saved = { ...item }
  const hold = barrier()
  let attempts = 0
  const hits = await mocks(page, [first], async (route, hit) => {
    if (hit.path === api + "/" + first.id) {
      await route.fulfill({ json: detail(first, saved) })
      return true
    }
    if (!hit.path.endsWith("/destination")) return false
    attempts++
    if (attempts === 1) {
      await hold.waiting
      await route.fulfill({
        status: 409,
        json: { error: "Synthetic destination failure" },
      })
    } else {
      saved = {
        ...saved,
        destination: { kind: "TEST_EWALLET", masked: "•••• 0172" },
      }
      await route.fulfill({ json: first })
    }
    return true
  })
  try {
    await page.goto(path)
    await payouts(page)
    await keyboardReach(page, action(page))
    await page.keyboard.press("Enter")
    await page.keyboard.press("ArrowDown")
    await page.keyboard.press("Enter")
    const dialog = destDialog(page)
    await expect(
      dialog.getByText(item.employeeNameSnapshot, { exact: true }),
    ).toBeVisible()
    await expect(
      dialog.getByRole("combobox", { name: "Test destination type" }),
    ).toHaveText("Test bank")
    await choose(dialog, "Test destination type", "Test e-wallet")
    await confirm(dialog, "Cancel").click()
    await expect(dialog).toBeHidden()
    expect(writes(hits)).toEqual([])
    await expect.soft(action(page)).toBeFocused()
    await menu(page, "Configure test destination")
    await expect(
      dialog.getByRole("combobox", { name: "Test destination type" }),
    ).toHaveText("Test bank")
    await choose(dialog, "Test destination type", "Test e-wallet")
    await dialog
      .getByLabel("Fictional holder name (begin with Test)")
      .fill("Test Employee")
    await dialog.getByLabel("Four fictional display digits").fill("1234")
    await confirm(dialog, "Save destination").click()
    await expect(confirm(dialog, "Saving…")).toBeDisabled()
    hold.release()
    await expect(dialog.getByRole("alert")).toContainText(
      "Synthetic destination failure",
    )
    await expect(
      page.getByText("Test destination configured", { exact: true }),
    ).toHaveCount(0)
    await confirm(dialog, "Save destination").click()
    await expect(dialog).toBeHidden()
    await expect(
      panel(page).getByText("Test ewallet •••• 0172", { exact: true }),
    ).toBeVisible()
    expect(writes(hits).map(({ path, body }) => [path, body])).toEqual(
      Array.from({ length: 2 }, () => [
        api + "/" + first.id + "/items/" + item.id + "/destination",
        {
          kind: "TEST_EWALLET",
          institutionName: "GCash",
          holderName: "Test Employee",
          testReference: "1234",
          currency: "PHP",
        },
      ]),
    )
  } finally {
    hold.release()
  }
})

test("explicit Xendit test batch submission shows worker progress", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  const batch = { ...first, status: "BLOCKED" as const }
  let submitted = false
  const hits = await mocks(page, [batch], async (route, hit) => {
    if (hit.path === api + "/" + batch.id + "/submit") {
      submitted = true
      await route.fulfill({
        status: 202,
        json: { id: batch.id, submittedAt: "2026-12-12T00:00:00Z" },
      })
      return true
    }
    if (hit.path === api + "/" + batch.id) {
      await route.fulfill({
        json: {
          ...detail(batch),
          xenditSandboxEnabled: true,
          ...(submitted && {
            submittedAt: "2026-12-12T00:00:00Z",
            processing: {
              status: "PROCESSING",
              succeeded: 0,
              failed: 0,
              pending: 1,
            },
          }),
        },
      })
      return true
    }
    return false
  })
  await page.goto(path)
  await payouts(page, batch)
  await expect(
    panel(page).getByRole("button", { name: "Close", exact: true }),
  ).toHaveCount(0)
  await expect(
    panel(page).getByRole("button", { name: "Close panel", exact: true }),
  ).toBeVisible()
  await panel(page).getByRole("button", { name: "Submit test payouts" }).click()
  const confirmation = page.getByRole("dialog", {
    name: "Submit batch to Xendit Test Mode?",
  })
  await expect(confirmation).toBeVisible()
  expect(writes(hits)).toEqual([])
  await confirmation
    .getByRole("button", { name: "Submit test payouts" })
    .click()
  await expect(
    panel(page).getByText(
      "Xendit Test Mode · 0 successful · 0 failed or reversed · 1 pending",
    ),
  ).toBeVisible()
  expect(
    writes(hits).filter((hit) => hit.path.endsWith("/submit")),
  ).toHaveLength(1)
})

for (const [pref, label, outcome] of [
  [true, "success", "SUCCEEDED"],
  [false, "failure", "FAILED"],
  ["error", "pending", "PENDING"],
] as const) {
  test(
    "PG-035-F006-A001-T023 simulation preference " + pref,
    async ({ page, browser }) => {
      await restoreSession(page, "ADMIN")
      let shown = {
        ...item,
        destination: { kind: "TEST_BANK", masked: "•••• 0071" },
      }
      const hold = barrier()
      let posted = 0
      const hits = await mocks(
        page,
        [first],
        async (route, hit) => {
          if (hit.path === api + "/" + first.id) {
            await route.fulfill({ json: detail(first, shown) })
            return true
          }
          if (hit.path === api + "/" + first.id + "/items/" + item.id) {
            await route.fulfill({
              json: {
                batch: first,
                item: {
                  ...shown,
                  amount: shown.approvedNet,
                  attempt: shown.attempt && {
                    ...shown.attempt,
                    id: "saved-simulation",
                    createdAt: "2026-12-12T00:00:00Z",
                  },
                },
              },
            })
            return true
          }
          if (!hit.path.endsWith("/simulate")) return false
          posted++
          if (pref === true && posted === 1) {
            await hold.waiting
            await route.fulfill({
              status: 409,
              json: { error: "Synthetic precommit simulation failure" },
            })
          } else {
            shown = { ...shown, attempt: { outcome }, status: outcome }
            await route.fulfill({ json: first })
          }
          return true
        },
        pref,
      )
      try {
        await page.goto(path)
        await payouts(page)
        await menu(page, "Simulate " + label)
        const dialog = simDialog(page)
        if (pref !== false) {
          await expect(
            dialog.getByText(item.employeeNameSnapshot, { exact: true }),
          ).toBeVisible()
          if (pref === true) {
            await confirm(dialog, "Cancel").click()
            await expect(dialog).toBeHidden()
            expect(writes(hits)).toEqual([])
            await menu(page, "Simulate " + label)
          }
          await confirm(dialog, "Record simulation").click()
          if (pref === true) {
            await expect(confirm(dialog, "Recording…")).toBeDisabled()
            await page.keyboard.press("Enter")
            expect(writes(hits)).toHaveLength(1)
            hold.release()
            await expect(dialog.getByRole("alert")).toContainText(
              "Synthetic precommit simulation failure",
            )
            await expect(page).toHaveURL(path)
            await confirm(dialog, "Record simulation").click()
          }
        }
        const detailsPath = path + "/" + first.id + "/items/" + item.id
        const payoutPanel = page.getByRole("dialog", { name: "Payout Details" })
        await expect(payoutPanel).toBeVisible()
        await expect(page).toHaveURL(path)
        await expect(
          page.getByRole("heading", { name: "Payout Details" }),
        ).toBeVisible()
        await expect(
          page.getByText("Simulated " + label, { exact: true }),
        ).toBeVisible()
        if (pref === true) {
          const fresh = await browser.newContext({
            baseURL: new URL(page.url()).origin,
          })
          try {
            const direct = await fresh.newPage()
            await restoreSession(direct, "ADMIN")
            const directHits = await mocks(
              direct,
              [first],
              async (route, hit) => {
                if (hit.path !== api + "/" + first.id + "/items/" + item.id)
                  return false
                await route.fulfill({
                  json: {
                    batch: first,
                    item: {
                      ...shown,
                      attempt: {
                        outcome,
                        id: "saved-simulation",
                        createdAt: "2026-12-12T00:00:00Z",
                      },
                    },
                  },
                })
                return true
              },
            )
            await direct.goto(detailsPath)
            await expect(direct).toHaveURL(
              `${path}?batch=${first.id}&payout=${item.id}`,
            )
            await expect(
              direct
                .getByRole("dialog", { name: "Payout Details" })
                .getByText("saved-simulation", { exact: true }),
            ).toBeVisible()
            expect(writes(directHits)).toEqual([])
          } finally {
            await fresh.close()
          }
        }
        await expect(
          page.getByText("saved-simulation", { exact: true }),
        ).toBeVisible()
        await expect(dialog).toBeHidden()
        await payoutPanel.getByRole("button", { name: "Close panel" }).click()
        await expect(payoutPanel).toBeHidden()
        await expect(tab(page, "Employee payouts")).toHaveAttribute(
          "aria-selected",
          "true",
        )
        const batchUrl = page.url()
        await menu(page, "View payout details")
        await expect(payoutPanel).toBeVisible()
        await expect(page).toHaveURL(batchUrl)
        await expect(
          payoutPanel.getByText("Simulated " + label, { exact: true }),
        ).toBeVisible()
        expect(writes(hits)).toHaveLength(pref === true ? 2 : 1)
        const body = writes(hits)[0]?.body as {
          outcome: string
          idempotencyKey: string
        }
        expect(body).toEqual({
          outcome,
          idempotencyKey: expect.stringMatching(
            /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i,
          ),
        })
        for (const hit of writes(hits)) {
          expect(hit.path).toBe(
            api + "/" + first.id + "/items/" + item.id + "/simulate",
          )
          expect(hit.body).toEqual(body)
        }
      } finally {
        hold.release()
      }
    },
  )
}
