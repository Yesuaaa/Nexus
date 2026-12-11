import { expect, test, type Locator, type Page } from "@playwright/test"
import { configureRegressionTest, restoreSession } from "./regression-support"

configureRegressionTest()

async function activateByKeyboard(page: Page, control: Locator) {
  for (let tab = 0; tab < 40; tab++) {
    if (await control.evaluate((element) => element === document.activeElement))
      break
    await page.keyboard.press("Tab")
  }
  await expect(control).toBeFocused()
  await page.keyboard.press("Enter")
}

const currentSchedule = {
  id: "pg040-current",
  frequency: "MONTHLY",
  firstCutoffDay: null,
  currency: "PHP",
  effectiveFrom: "2020-01-01",
  effectiveTo: null,
  changeReason: "Synthetic initial schedule",
  createdAt: "2020-01-01T00:00:00.000Z",
  periods: [{ startDay: 1, endDay: "LAST_DAY" }],
}

async function mockSettings(page: Page) {
  const writes: string[] = []
  const future = {
    ...currentSchedule,
    id: "pg040-future",
    effectiveFrom: "2099-01-01",
    changeReason: "Synthetic future schedule",
  }
  const closed = {
    ...currentSchedule,
    id: "pg040-closed",
    effectiveFrom: "2019-01-01",
    effectiveTo: "2019-12-31",
    changeReason: "Synthetic closed schedule",
  }
  await page.route("**/api/payroll/settings**", (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    if (request.method() !== "GET") {
      writes.push(path)
      return route.fulfill({ status: 500, json: { error: "Unexpected write" } })
    }
    if (path.endsWith("/history")) {
      return route.fulfill({
        json: { rows: [future, currentSchedule, closed] },
      })
    }
    if (path.endsWith("/settings"))
      return route.fulfill({
        json: {
          current: currentSchedule,
          future,
          capabilities: {
            simulatorEnabled: false,
            liveDisbursementsEnabled: false,
            sandboxDestinationKinds: [],
          },
        },
      })
    return route.fulfill({ status: 404, json: { error: "Unexpected read" } })
  })
  return writes
}

for (const appearance of ["light", "dark"] as const) {
  test(`Payroll settings sidebar navigates and restores pages in ${appearance} mode`, async ({
    page,
  }) => {
    await restoreSession(page, "ADMIN")
    await mockSettings(page)
    await page.route("**/api/auth/settings", (route) =>
      route.fulfill({ json: { preferences: { appearance }, sessions: [] } }),
    )
    await page.route("**/api/payroll/settings/preferences", (route) =>
      route.fulfill({
        json: {
          revision: 1,
          showCompanyLogo: true,
          showEmployeeId: true,
          requirePublicationConfirmation: true,
          requireSimulationConfirmation: true,
        },
      }),
    )
    await page.route("**/api/payroll/settings/readiness", (route) =>
      route.fulfill({ json: { capabilities: [], permissions: [] } }),
    )
    await page.route("**/api/payroll/settings/audit?**", (route) =>
      route.fulfill({ json: { rows: [], page: 1, pageSize: 10, total: 0 } }),
    )
    await page.goto("/module/payroll/settings")
    await expect(page).toHaveURL(/\/settings\/schedule$/, { timeout: 20_000 })
    await expect(page.locator("body")).toHaveAttribute(
      "data-portal-appearance",
      appearance,
    )
    const sidebar = page.getByRole("complementary", {
      name: "Primary navigation",
    })
    const settings = sidebar.getByRole("button", {
      name: "Settings",
      exact: true,
    })
    await expect(settings).toHaveAttribute("aria-expanded", "true")
    await settings.click()
    await expect(settings).toHaveAttribute("aria-expanded", "false")
    await settings.click()
    for (const [label, slug] of [
      ["Schedule", "schedule"],
      ["Payslips", "payslips"],
      ["Disbursements", "disbursements"],
      ["Readiness", "readiness"],
      ["Audit History", "audit-history"],
    ] as const) {
      const link = sidebar.getByRole("link", {
        name: "Payroll settings " + label,
      })
      await link.click()
      await expect(page).toHaveURL(new RegExp("/settings/" + slug + "$"))
      await expect(
        page.getByRole("heading", { name: label, exact: true }),
      ).toBeVisible()
      await expect(link).toHaveAttribute("aria-current", "page")
      await expect(settings).toHaveAttribute("aria-expanded", "true")
      await expect(
        page.getByRole("button", { name: "Add schedule" }),
      ).toHaveCount(slug === "schedule" ? 1 : 0)
      await expect(
        page.getByRole("navigation", { name: "Breadcrumb" }),
      ).toContainText("Settings")
      await expect(
        page.getByRole("navigation", { name: "Breadcrumb" }),
      ).toContainText(label)
    }
    await page.reload()
    await expect(
      page.getByRole("heading", { name: "Audit History", exact: true }),
    ).toBeVisible()
    await page.goBack()
    await expect(
      page.getByRole("heading", { name: "Readiness", exact: true }),
    ).toBeVisible()
    await page.goForward()
    await expect(
      page.getByRole("heading", { name: "Audit History", exact: true }),
    ).toBeVisible()
    await page.goto("/module/payroll/settings/payslips")
    await expect(
      page.getByRole("heading", { name: "Payslips", exact: true }),
    ).toBeVisible()
    await page.setViewportSize({ width: 390, height: 844 })
    await page.getByRole("button", { name: "Open navigation menu" }).click()
    await expect(settings).toHaveAttribute("aria-expanded", "true")
    await sidebar
      .getByRole("link", { name: "Payroll settings Readiness" })
      .click()
    await expect(page).toHaveURL(/\/settings\/readiness$/)
    await expect(
      page.getByRole("heading", { name: "Readiness", exact: true }),
    ).toBeVisible()
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true)
  })
}

test("[PG-040-F001-A008-T008] Audit category selects by keyboard and resets page", async ({
  browser,
  baseURL,
}) => {
  for (const role of ["ADMIN", "SUPERADMIN"] as const) {
    await test.step(role, async () => {
      const context = await browser.newContext({ baseURL })
      try {
        const page = await context.newPage()
        await restoreSession(page, role)
        const writes = await mockSettings(page)
        const queries: string[] = []
        let release: (() => void) | undefined
        const releaseHeld = () => release?.()
        let holdUnfiltered = false
        let deliverHeld = false
        await page.addInitScript(() => {
          const original = window.fetch.bind(window)
          window.fetch = (input, init) => {
            const url = new URL(
              input instanceof Request ? input.url : input,
              location.origin,
            )
            if (
              document.documentElement.dataset.pg040Late === "yes" &&
              url.pathname === "/api/payroll/settings/audit" &&
              url.search === "?page=1"
            )
              return original(input, { ...init, signal: null })
            return original(input, init)
          }
        })
        await page.route("**/api/payroll/settings/audit?**", async (route) => {
          if (route.request().method() !== "GET") return route.fallback()
          const { search, searchParams } = new URL(route.request().url())
          queries.push(search)
          const number = Number(searchParams.get("page"))
          const subject = searchParams.get("subject")
          if (holdUnfiltered && !subject && number === 1) {
            holdUnfiltered = false
            const deliver = deliverHeld
            await new Promise<void>((resolve) => {
              release = resolve
            })
            if (!deliver) return
          }
          const row = (index: number) => ({
            id: "pg040-event-" + index,
            actorName: "Synthetic audit actor " + index,
            actorRoleAtTime: "ADMIN",
            subjectType: subject ?? "PAYROLL_CONFIGURATION",
            subjectId: "synthetic-record-" + index,
            action: "VERSION_CREATED",
            activity: null,
            createdAt: "2026-01-01T12:00:00.000Z",
          })
          const rows = subject
            ? [row(99)]
            : number === 2
              ? [row(11)]
              : Array.from({ length: 10 }, (_, index) => row(index + 1))
          return route.fulfill({
            json: { page: number, pageSize: 10, total: subject ? 1 : 11, rows },
          })
        })
        await page.goto("/module/payroll/settings")
        await page
          .getByRole("link", { name: "Payroll settings Audit History" })
          .click()
        await expect(
          page.getByRole("cell", { name: /^Synthetic audit actor 10\b/ }),
        ).toBeVisible()
        const initialReads = queries.length
        expect(initialReads).toBeGreaterThan(0)
        expect(queries.every((query) => query === "?page=1")).toBe(true)
        await page
          .getByRole("button", { name: "Next page", exact: true })
          .click()
        await expect(
          page.getByRole("cell", { name: /^Synthetic audit actor 11\b/ }),
        ).toBeVisible()
        await activateByKeyboard(
          page,
          page.getByRole("combobox", { name: /^Audit category/ }),
        )
        await expect(
          page.getByRole("option", { name: "All Payroll events", exact: true }),
        ).toBeFocused()
        await page.keyboard.press("Home")
        await page.keyboard.press("ArrowDown")
        await expect(
          page.getByRole("option", { name: "Configuration", exact: true }),
        ).toBeFocused()
        await page.keyboard.press("Enter")
        await expect(
          page.getByRole("cell", { name: /^Synthetic audit actor 99\b/ }),
        ).toBeVisible()
        await expect(
          page.getByRole("cell", { name: /^Synthetic audit actor 11\b/ }),
        ).toHaveCount(0)
        expect(queries.slice(initialReads)).toEqual([
          "?page=2",
          "?page=1&subject=PAYROLL_CONFIGURATION",
        ])
        expect(writes).toEqual([])
        async function filter(position: "all" | "configuration") {
          await activateByKeyboard(
            page,
            page.getByRole("combobox", { name: /^Audit category/ }),
          )
          await expect(page.getByRole("listbox")).toBeVisible()
          await page.keyboard.press("Home")
          if (position === "configuration")
            await page.keyboard.press("ArrowDown")
          await expect(
            page.getByRole("option", {
              name: position === "all" ? "All Payroll events" : "Configuration",
              exact: true,
            }),
          ).toBeFocused()
          await page.keyboard.press("Enter")
        }
        const isUnfiltered = (url: string) => {
          const target = new URL(url)
          return (
            target.pathname === "/api/payroll/settings/audit" &&
            target.search === "?page=1"
          )
        }
        for (const ignoreAbort of [false, true]) {
          await page.evaluate((late) => {
            document.documentElement.dataset.pg040Late = late ? "yes" : "no"
          }, ignoreAbort)
          holdUnfiltered = true
          deliverHeld = ignoreAbort
          release = undefined
          const boundary = ignoreAbort
            ? page.waitForEvent("requestfinished", {
                predicate: (request) => isUnfiltered(request.url()),
              })
            : page.waitForEvent("requestfailed", {
                predicate: (request) => isUnfiltered(request.url()),
              })
          try {
            await filter("all")
            await expect.poll(() => Boolean(release)).toBe(true)
            await filter("configuration")
            await expect(
              page.getByRole("cell", { name: /^Synthetic audit actor 99\b/ }),
            ).toBeVisible()
            if (ignoreAbort) releaseHeld()
            const observed = await boundary
            if (ignoreAbort)
              expect((await observed.response())?.status()).toBe(200)
            else expect(observed.failure()?.errorText).toMatch(/abort/i)
            await expect(
              page.getByRole("cell", { name: /^Synthetic audit actor 99\b/ }),
            ).toBeVisible()
            await expect(
              page.getByRole("cell", { name: /^Synthetic audit actor 10\b/ }),
            ).toHaveCount(0)
          } finally {
            releaseHeld()
            await boundary.catch(() => undefined)
          }
        }
      } finally {
        await context.close()
      }
    })
  }
})

async function fillSchedule(page: Page, semiMonthly: boolean) {
  const editor = page.getByRole("dialog", { name: "Add payroll schedule" })
  await editor.getByRole("combobox", { name: "Payroll frequency" }).click()
  await page
    .getByRole("option", {
      name: semiMonthly ? "Semi-monthly" : "Monthly",
      exact: true,
    })
    .click()
  if (semiMonthly) {
    await editor.getByRole("combobox", { name: "First cutoff day" }).click()
    await page.getByRole("option", { name: "15", exact: true }).click()
  }
  await editor.getByLabel("Reason for change").fill("Synthetic schedule reason")
  return editor
}

test("[PG-040-F001-A002-T002] Schedule history retries and changes layout at the container threshold", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  await mockSettings(page)
  let recovering = false
  await page.route("**/api/payroll/settings/history", (route) =>
    recovering
      ? route.fallback()
      : route.fulfill({
          status: 503,
          json: { error: "History temporarily unavailable" },
        }),
  )
  await page.setViewportSize({ width: 1250, height: 900 })
  await page.goto("/module/payroll/settings")
  await expect(page.getByRole("tabpanel").getByRole("alert")).toContainText(
    "History temporarily unavailable",
  )
  recovering = true
  await page.getByRole("button", { name: "Try again", exact: true }).click()
  const history = page.getByRole("table", {
    name: "Payroll configuration history",
  })
  await expect(history).toBeVisible()
  const contentWidth = () =>
    history.evaluate((element) => {
      const style = getComputedStyle(element)
      return (
        element.getBoundingClientRect().width -
        parseFloat(style.borderLeftWidth) -
        parseFloat(style.borderRightWidth) -
        parseFloat(style.paddingLeft) -
        parseFloat(style.paddingRight)
      )
    })
  for (const width of [819, 820, 821]) {
    await test.step(String(width), async () => {
      await history.evaluate((element, target) => {
        element.style.boxSizing = "content-box"
        element.style.inlineSize = target + "px"
      }, width)
      await expect.poll(contentWidth).toBe(width)
      const row = history
        .getByRole("row")
        .filter({ hasText: "Synthetic initial schedule" })
      const tracks = await row.evaluate(
        (element) =>
          getComputedStyle(element).gridTemplateColumns.split(" ").length,
      )
      expect.soft(tracks).toBe(width < 820 ? 2 : 6)
      for (const status of ["Scheduled", "Current", "Past"])
        await expect
          .soft(history.getByText(status, { exact: true }))
          .toBeVisible()
      await expect
        .soft(row.getByRole("button", { name: /^View schedule effective/ }))
        .toBeVisible()
    })
  }
})

test("[PG-040-F001-A003-T003] Keyboard schedule confirmation and cancellation restore focus", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  const writes = await mockSettings(page)
  for (const width of [639, 640, 641]) {
    await test.step(String(width), async () => {
      await page.setViewportSize({ width, height: 900 })
      await page.goto("/module/payroll/settings")
      const opener = page.getByRole("button", {
        name: "Add schedule",
        exact: true,
      })
      await expect(opener).toBeEnabled()
      for (let tab = 0; tab < 40; tab++) {
        if (
          await opener.evaluate((element) => element === document.activeElement)
        )
          break
        await page.keyboard.press("Tab")
      }
      await expect(opener).toBeFocused()
      await page.keyboard.press("Enter")
      const editor = await fillSchedule(page, false)
      await expect(editor).toBeVisible()
      const review = editor.getByRole("button", { name: "Review schedule" })
      await activateByKeyboard(page, review)
      const confirmation = page.getByRole("dialog", {
        name: "Create this payroll schedule?",
      })
      await expect(confirmation).toBeVisible()
      await page.keyboard.press("Escape")
      await expect.soft(confirmation).toBeHidden()
      await expect.soft(editor).toBeVisible()
      await expect.soft(review).toBeFocused()
      await activateByKeyboard(
        page,
        editor.getByRole("button", { name: "Cancel", exact: true }),
      )
      await expect.soft(editor).toBeHidden()
      await expect.soft(opener).toBeFocused()
      expect.soft(writes).toEqual([])
    })
  }
})

test("[PG-040-F001-A004-T004] Schedule submit preserves the exact draft across retry", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  await mockSettings(page)
  let requestBodies: unknown[] = []
  let historyReads = 0
  let successful = false
  await page.route("**/api/payroll/settings/history", (route) => {
    historyReads++
    if (!successful) return route.fallback()
    return route.fulfill({
      json: {
        rows: [
          currentSchedule,
          {
            ...currentSchedule,
            id: "pg040-new",
            effectiveFrom: "2099-01-02",
            changeReason: "Synthetic schedule reason",
          },
        ],
      },
    })
  })
  let release: (() => void) | undefined
  await page.route("**/api/payroll/settings/versions", async (route) => {
    if (route.request().method() !== "POST") return route.fallback()
    requestBodies.push(route.request().postDataJSON())
    if (requestBodies.length === 1) {
      await new Promise<void>((resolve) => {
        release = resolve
      })
      return route.fulfill({
        status: 503,
        json: { error: "Schedule temporarily unavailable" },
      })
    }
    successful = true
    return route.fulfill({
      status: 201,
      json: { configuration: currentSchedule },
    })
  })
  for (const semiMonthly of [false, true]) {
    await test.step(semiMonthly ? "Semi-monthly" : "Monthly", async () => {
      requestBodies = []
      successful = false
      await page.goto("/module/payroll/settings")
      await page
        .getByRole("button", { name: "Add schedule", exact: true })
        .click()
      const editor = await fillSchedule(page, semiMonthly)
      const date = await editor
        .getByLabel("Schedule effective from")
        .inputValue()
      const review = editor.getByRole("button", { name: "Review schedule" })
      const confirm = page.getByRole("button", {
        name: "Create schedule",
        exact: true,
      })
      await review.click()
      const before = historyReads
      try {
        await confirm.click()
        await expect.poll(() => requestBodies.length).toBe(1)
        await expect(
          page.getByRole("button", { name: "Creating…" }),
        ).toBeDisabled()
        expect(requestBodies).toHaveLength(1)
      } finally {
        release?.()
        release = undefined
      }
      await expect(
        editor.getByText("Schedule temporarily unavailable"),
      ).toBeVisible()
      await expect(editor.getByLabel("Reason for change")).toHaveValue(
        "Synthetic schedule reason",
      )
      await expect(editor.getByLabel("Schedule effective from")).toHaveValue(
        date,
      )
      await review.click()
      await confirm.click()
      await expect(editor).toBeHidden()
      await expect.poll(() => historyReads).toBeGreaterThan(before)
      const expected = {
        frequency: semiMonthly ? "SEMI_MONTHLY" : "MONTHLY",
        firstCutoffDay: semiMonthly ? 15 : null,
        currency: "PHP",
        effectiveFrom: date,
        changeReason: "Synthetic schedule reason",
        expectedLatestId: "pg040-future",
      }
      expect(requestBodies).toEqual([expected, expected])
    })
  }
})

test("[PG-040-F001-A006-T006] Preference conflict reloads the current revision before retry", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  await mockSettings(page)
  let stored = {
    revision: 1,
    showCompanyLogo: true,
    showEmployeeId: true,
    requirePublicationConfirmation: true,
    requireSimulationConfirmation: false,
  }
  const writes: unknown[] = []
  await page.route("**/api/payroll/settings/preferences", (route) => {
    if (route.request().method() === "GET")
      return route.fulfill({ json: stored })
    if (route.request().method() !== "PUT") return route.fallback()
    writes.push(route.request().postDataJSON())
    if (writes.length === 1) {
      stored = { ...stored, revision: 2, showCompanyLogo: false }
      return route.fulfill({
        status: 409,
        json: { error: "Payroll preferences changed. Reload before saving." },
      })
    }
    stored = { ...stored, revision: 3, showEmployeeId: false }
    return route.fulfill({ json: stored })
  })
  await page.goto("/module/payroll/settings")
  await page.getByRole("link", { name: "Payroll settings Payslips" }).click()
  const employeeId = page.getByRole("switch", { name: "Show employee ID" })
  const logo = page.getByRole("switch", { name: "Show company logo" })
  const save = page.getByRole("button", { name: "Save changes" })
  await expect(employeeId).toBeChecked()
  await employeeId.click()
  await save.click()
  await expect(page.getByRole("tabpanel").getByRole("alert")).toContainText(
    "Payroll preferences changed.",
  )
  await expect(employeeId).not.toBeChecked()
  await expect.soft(save).toBeDisabled()
  expect(writes).toHaveLength(1)
  await page.getByRole("button", { name: "Discard and reload" }).click()
  await expect(employeeId).toBeChecked()
  await expect(logo).not.toBeChecked()
  await employeeId.click()
  await save.click()
  await expect(page.getByText("Payroll preferences saved")).toBeVisible()
  expect(writes).toEqual([
    {
      revision: 1,
      showCompanyLogo: true,
      showEmployeeId: false,
      requirePublicationConfirmation: true,
      requireSimulationConfirmation: false,
    },
    {
      revision: 2,
      showCompanyLogo: false,
      showEmployeeId: false,
      requirePublicationConfirmation: true,
      requireSimulationConfirmation: false,
    },
  ])
  // Scope the simulated transport to the preference GET. A separate real
  // abort is checked by the audit case; this lane requires actual delivery.
  await page.addInitScript(() => {
    const original = window.fetch.bind(window)
    window.fetch = (input, init) => {
      const url = new URL(
        input instanceof Request ? input.url : input,
        location.origin,
      )
      if (
        url.pathname === "/api/payroll/settings/preferences" &&
        (!init?.method || init.method === "GET")
      )
        return original(input, { ...init, signal: null })
      return original(input, init)
    }
  })
  let releaseOld: (() => void) | undefined
  const releaseObsolete = () => releaseOld?.()
  let holdFirst = true
  const obsolete = {
    ...stored,
    revision: 2,
    showCompanyLogo: true,
    showEmployeeId: true,
  }
  await page.route("**/api/payroll/settings/preferences", async (route) => {
    if (route.request().method() !== "GET") return route.fallback()
    if (!holdFirst) return route.fulfill({ json: stored })
    holdFirst = false
    await new Promise<void>((resolve) => {
      releaseOld = resolve
    })
    return route.fulfill({ json: obsolete })
  })
  try {
    await page.reload()
    await expect.poll(() => Boolean(releaseOld)).toBe(true)
    await page.getByRole("link", { name: "Switch Workspace" }).click()
    await expect(page).toHaveURL(/\/module$/)
    await page.goBack()
    await expect(page).toHaveURL(/\/module\/payroll\/settings\/payslips$/)
    await expect(logo).not.toBeChecked()
    const delivery = page.waitForResponse(
      async (response) =>
        new URL(response.url()).pathname ===
          "/api/payroll/settings/preferences" &&
        ((await response.json()) as { revision?: number }).revision ===
          obsolete.revision,
    )
    releaseObsolete()
    expect((await delivery).status()).toBe(200)
    await expect(logo).not.toBeChecked()
    await expect(employeeId).not.toBeChecked()
    expect(writes).toHaveLength(2)
  } finally {
    releaseObsolete()
  }
})

test("[PG-040-F001-A007-T007] Readiness retries and opens the mapped workflows", async ({
  browser,
  baseURL,
}) => {
  for (const role of ["ADMIN", "SUPERADMIN"] as const) {
    await test.step(role, async () => {
      const context = await browser.newContext({ baseURL })
      try {
        const page = await context.newPage()
        await restoreSession(page, role)
        const writes = await mockSettings(page)
        let attempts = 0
        let recovering = false
        await page.route("**/api/payroll/settings/readiness", (route) => {
          if (route.request().method() !== "GET") return route.fallback()
          attempts++
          if (!recovering)
            return route.fulfill({
              status: 503,
              json: { error: "Readiness temporarily unavailable" },
            })
          return route.fulfill({
            json: {
              capabilities: [
                {
                  id: "calculation",
                  label: "Payroll Calculation",
                  state: "NOT_CONFIGURED",
                  reason: "NO_EFFECTIVE_SCHEDULE",
                  description: "Review the schedule.",
                  target: "/module/payroll/compensation",
                },
                {
                  id: "approval",
                  label: "Payroll Approval",
                  state: "READY",
                  reason: "APPROVAL_AVAILABLE",
                  description: "Approval prerequisites still apply.",
                  target: "/module/payroll/approvals",
                },
                {
                  id: "publication",
                  label: "Payslip Publication",
                  state: "READY",
                  reason: "PUBLICATION_AVAILABLE",
                  description: "Publication requires an approved run.",
                  target: "/module/payroll/payslips",
                },
                {
                  id: "simulation",
                  label: "Disbursement Simulation",
                  state: "UNAVAILABLE",
                  reason: "SIMULATOR_DISABLED",
                  description: "Simulation is unavailable.",
                  target: "/module/payroll/disbursements",
                },
                {
                  id: "real-disbursement",
                  label: "Real Disbursement",
                  state: "UNAVAILABLE",
                  reason: "LIVE_EXECUTION_DISABLED",
                  description: "Real transfers are unavailable.",
                  target: "/module/payroll/disbursements",
                },
                {
                  id: "reconciliation",
                  label: "Reconciliation",
                  state: "READY",
                  reason: "RECONCILIATION_AVAILABLE",
                  description: "Reconciliation records are readable.",
                  target: "/module/payroll/reconciliation",
                },
              ],
              permissions: [
                { role: "ADMIN", read: true, manage: true },
                { role: "SUPERADMIN", read: true, manage: false },
                { role: "STAFF", read: false, manage: false },
                { role: "USER", read: false, manage: false },
              ],
            },
          })
        })
        await page.goto("/module/payroll/settings")
        await page
          .getByRole("link", { name: "Payroll settings Readiness" })
          .click()
        await expect(
          page.getByRole("tabpanel").getByRole("alert"),
        ).toContainText("Readiness temporarily unavailable")
        const failedAttempts = attempts
        recovering = true
        await page.getByRole("button", { name: "Retry", exact: true }).click()
        await expect(
          page.getByRole("link", { name: "Open Payroll Approval workflow" }),
        ).toHaveAttribute("href", "/module/payroll/approvals")
        for (const [label, target] of [
          ["Payslip Publication", "payslips"],
          ["Disbursement Simulation", "disbursements"],
          ["Real Disbursement", "disbursements"],
          ["Reconciliation", "reconciliation"],
        ]) {
          await expect
            .soft(
              page.getByRole("link", { name: "Open " + label + " workflow" }),
            )
            .toHaveAttribute("href", "/module/payroll/" + target)
        }
        await expect(page.getByText("Review the schedule.")).toBeVisible()
        await expect(
          page.getByRole("link", { name: "Open Payroll Calculation workflow" }),
        ).toHaveCount(0)
        await page.getByRole("button", { name: "Open Schedule" }).click()
        await expect(
          page.getByRole("heading", { name: "Schedule", exact: true }),
        ).toBeVisible()
        expect(failedAttempts).toBeGreaterThan(0)
        expect(attempts).toBe(failedAttempts + 1)
        expect(writes).toEqual([])
      } finally {
        await context.close()
      }
    })
  }
})

test("[PG-040-F001-A001-T001] Payroll Settings admission follows the portal role", async ({
  browser,
  baseURL,
}) => {
  for (const role of ["ADMIN", "SUPERADMIN", "STAFF", "USER"] as const) {
    await test.step(role, async () => {
      const context = await browser.newContext({ baseURL })
      try {
        const page = await context.newPage()
        await restoreSession(page, role)
        const reads: string[] = []
        const current = {
          id: "pg040-current",
          frequency: "MONTHLY",
          firstCutoffDay: null,
          currency: "PHP",
          effectiveFrom: "2020-01-01",
          effectiveTo: null,
          changeReason: "Synthetic initial schedule",
          createdAt: "2020-01-01T00:00:00.000Z",
          periods: [{ startDay: 1, endDay: "LAST_DAY" }],
        }
        await page.route("**/api/payroll/settings**", (route) => {
          const path = new URL(route.request().url()).pathname
          reads.push(path)
          if (path.endsWith("/history"))
            return route.fulfill({ json: { rows: [current] } })
          if (path.endsWith("/preferences"))
            return route.fulfill({
              json: {
                revision: 0,
                showCompanyLogo: true,
                showEmployeeId: true,
                requirePublicationConfirmation: true,
                requireSimulationConfirmation: false,
              },
            })
          if (path.endsWith("/settings"))
            return route.fulfill({
              json: {
                current,
                future: null,
                capabilities: {
                  simulatorEnabled: false,
                  liveDisbursementsEnabled: false,
                  sandboxDestinationKinds: [],
                },
              },
            })
          return route.fulfill({
            status: 404,
            json: { error: "Unexpected request" },
          })
        })
        await page.goto("/module/payroll/settings")
        if (role === "STAFF" || role === "USER") {
          await expect
            .soft(page)
            .toHaveURL(role === "USER" ? /\/dashboard$/ : /\/module$/)
          await expect
            .soft(page.getByRole("heading", { name: "Schedule", exact: true }))
            .toHaveCount(0)
          expect.soft(reads).toEqual([])
        } else {
          await expect
            .soft(page.getByRole("heading", { name: "Schedule", exact: true }))
            .toBeVisible()
          await expect
            .soft(page.getByRole("link", { name: "Payroll settings Schedule" }))
            .toHaveAttribute("aria-current", "page")
          await expect
            .soft(page.getByText("Synthetic initial schedule").first())
            .toBeVisible()
          await expect
            .soft(page.getByRole("button", { name: "Add schedule" }))
            .toHaveCount(role === "ADMIN" ? 1 : 0)
          expect
            .soft([...new Set(reads)].sort())
            .toEqual([
              "/api/payroll/settings",
              "/api/payroll/settings/history",
              "/api/payroll/settings/preferences",
            ])
        }
      } finally {
        await context.close()
      }
    })
  }
})
