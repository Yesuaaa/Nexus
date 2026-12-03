import { expect, test, type Page, type Route } from "@playwright/test"
import type { AuditLog } from "../src/features/audit-logs/api/audit-logs-api"
import { restoreSession } from "./regression-support"

const path = "/module/people-hr/logs"
const endpoint = "**/api/people-hr-logs?**"
const fixed = new Date("2026-11-30T12:00:00Z")
const target = {
  id: "synthetic-employee",
  type: "Employee",
  label: "Synthetic Employee",
}

function event(message: string): AuditLog {
  return {
    id: message,
    operationId: message,
    source: "EMPLOYEE_MANAGEMENT",
    event: "CREATED",
    action: "Created",
    outcome: "SUCCESS",
    actorId: "synthetic-admin",
    actorRole: "ADMIN",
    actor: {
      id: "synthetic-admin",
      role: "ADMIN",
      name: "Synthetic Admin",
      attribution: "CURRENT",
    },
    target,
    subjectId: target.id,
    message,
    summaryDetail: null,
    effects: [
      {
        id: "synthetic-effect",
        action: "Created",
        target,
        changes: [{ field: "Full name" }],
        notes: [],
      },
    ],
    changes: [],
    createdAt: fixed.toISOString(),
    correlationId: null,
    endpoint: null,
    requestId: null,
    status: null,
    failureCode: null,
    failureReason: null,
  }
}

function reply(route: Route, message: string, page = 1, total = 1) {
  return route.fulfill({
    json: {
      events: [event(message)],
      total,
      page,
      pageSize: 25,
      retentionDays: null,
      asOf: fixed.toISOString(),
    },
  })
}

function gate() {
  let release!: () => void
  const ready = new Promise<void>((resolve) => {
    release = resolve
  })
  return { ready, release }
}

async function open(page: Page, handler: (route: Route) => Promise<void>) {
  await restoreSession(page, "SUPERADMIN")
  await page.route(endpoint, handler)
  await page.goto(path)
}

function view(page: Page, message: string) {
  return page.getByRole("button", { name: "View log: " + message, exact: true })
}

test("PG-041-T016 filters reset page and serialize the rolling window", async ({
  page,
}) => {
  await page.clock.setFixedTime(fixed)
  const queries: URLSearchParams[] = []
  await open(page, async (route) => {
    const query = new URL(route.request().url()).searchParams
    queries.push(query)
    const number = Number(query.get("page"))
    await reply(route, "Page " + number, number, 26)
  })
  await expect(view(page, "Page 1")).toBeVisible()
  expect(queries.at(-1)?.get("from")).toBe(
    new Date(fixed.getTime() - 720 * 3600000).toISOString(),
  )
  expect(queries.at(-1)?.has("event")).toBe(false)
  expect(queries.at(-1)?.has("source")).toBe(false)
  const nextPage = async () => {
    await page.getByRole("button", { name: /next page/i }).click()
    await expect(view(page, "Page 2")).toBeVisible()
  }
  await nextPage()
  await view(page, "Page 2").click()
  await expect(page.getByRole("dialog")).toBeVisible()
  await page.getByRole("button", { name: "Close log details" }).click()
  await expect(page.getByRole("dialog")).toHaveCount(0)
  const select = async (label: string, option: string) => {
    await page.getByLabel(label).click()
    await page.getByRole("option", { name: option, exact: true }).click()
  }
  await select("Filter by action", "Created")
  await expect.poll(() => queries.at(-1)?.get("page")).toBe("1")
  await expect(page.getByRole("dialog")).toHaveCount(0)
  await nextPage()
  await select("Filter by area", "Employee Management")
  await expect.poll(() => queries.at(-1)?.get("page")).toBe("1")
  for (const [label, hours] of [
    ["Last 24 hours", 24],
    ["Last 7 days", 168],
  ] as const) {
    await nextPage()
    await select("Filter by time", label)
    await expect.poll(() => queries.at(-1)?.get("page")).toBe("1")
    await expect
      .poll(() => queries.at(-1)?.get("from"))
      .toBe(new Date(fixed.getTime() - hours * 3600000).toISOString())
  }
  expect(queries.at(-1)?.get("event")).toBe("CREATED")
  expect(queries.at(-1)?.get("source")).toBe("EMPLOYEE_MANAGEMENT")
  await nextPage()
  await page.getByRole("searchbox", { name: "Search logs" }).fill("Synthetic")
  await expect.poll(() => queries.at(-1)?.get("search")).toBe("Synthetic")
  expect(queries.at(-1)?.get("page")).toBe("1")
})

test("PG-041-T017 pending failure and successful retry", async ({ page }) => {
  await page.clock.setFixedTime(fixed)
  const pending = gate()
  let failed = true
  const queries: string[] = []
  await open(page, async (route) => {
    queries.push(new URL(route.request().url()).search)
    if (failed) {
      await pending.ready
      await route.fulfill({
        status: 500,
        json: { error: "Synthetic history failure" },
      })
    } else await reply(route, "Recovered")
  })
  await expect(view(page, "Recovered")).toHaveCount(0)
  await expect(
    page.getByRole("table", { name: "People & HR Logs" }),
  ).toHaveAttribute("aria-busy", "true")
  pending.release()
  await expect(
    page.getByText("Synthetic history failure", { exact: true }),
  ).toBeVisible()
  failed = false
  await page.getByRole("button", { name: "Try again", exact: true }).click()
  await expect(view(page, "Recovered")).toBeVisible()
  await expect(
    page.getByText("Showing 1–1 of 1 logs", { exact: true }),
  ).toBeVisible()
  expect(queries.at(-2)).toBe(queries.at(-1))
})

test("PG-041-T018 superseded fetch aborts", async ({ page }) => {
  const started = gate()
  const release = gate()
  await page.addInitScript(() => {
    const fetcher = window.fetch.bind(window)
    window.fetch = async (input, init) => {
      const old = String(input).includes("search=old")
      try {
        return await fetcher(input, init)
      } catch (error) {
        if (
          old &&
          init?.signal?.aborted &&
          error instanceof DOMException &&
          error.name === "AbortError"
        )
          document.documentElement.dataset.pg041Abort = "observed"
        throw error
      }
    }
  })
  await open(page, async (route) => {
    const search = new URL(route.request().url()).searchParams.get("search")
    if (search === "old") {
      started.release()
      await release.ready
      await route.abort()
    } else await reply(route, search ?? "Initial")
  })
  try {
    const search = page.getByRole("searchbox", { name: "Search logs" })
    await search.fill("old")
    await started.ready
    await search.fill("new")
    await expect(view(page, "new")).toBeVisible()
    await expect(page.locator("html")).toHaveAttribute(
      "data-pg041-abort",
      "observed",
    )
    await expect(view(page, "old")).toHaveCount(0)
    await expect(
      page.getByText("Showing 1–1 of 1 logs", { exact: true }),
    ).toBeVisible()
  } finally {
    release.release()
  }
})

test("PG-041-T019 delivered obsolete response stays obsolete", async ({
  page,
}) => {
  const started = gate()
  const release = gate()
  await page.addInitScript(() => {
    const fetcher = window.fetch.bind(window)
    window.fetch = async (input, init) => {
      if (!String(input).includes("search=old")) return fetcher(input, init)
      const result = await fetcher(input, { ...init, signal: null })
      document.documentElement.dataset.pg041Delivered = String(result.status)
      return result
    }
  })
  await open(page, async (route) => {
    const search = new URL(route.request().url()).searchParams.get("search")
    if (search === "old") {
      started.release()
      await release.ready
    }
    await reply(route, search ?? "Initial", 1, search === "old" ? 26 : 1)
  })
  try {
    const search = page.getByRole("searchbox", { name: "Search logs" })
    await search.fill("old")
    await started.ready
    await search.fill("new")
    await view(page, "new").click()
    release.release()
    await expect(page.locator("html")).toHaveAttribute(
      "data-pg041-delivered",
      "200",
    )
    await expect(view(page, "new")).toBeVisible()
    await expect(view(page, "old")).toHaveCount(0)
    await expect(page.getByRole("dialog")).toBeVisible()
    await expect(
      page.getByText("Showing 1–1 of 1 logs", { exact: true }),
    ).toBeVisible()
  } finally {
    release.release()
  }
})

test("PG-041-T020 focus refresh retains settled rows after server error", async ({
  page,
}) => {
  const started = gate()
  const release = gate()
  let mode: "initial" | "failure" | "recovered" = "initial"
  let failures = 0
  await open(page, async (route) => {
    if (mode === "failure") {
      failures++
      started.release()
      await release.ready
      await route.fulfill({
        status: 500,
        json: { error: "Synthetic refresh failure" },
      })
    } else await reply(route, mode)
  })
  await expect(view(page, "initial")).toBeVisible()
  try {
    mode = "failure"
    await page.evaluate(() => window.dispatchEvent(new Event("focus")))
    await started.ready
    await page.evaluate(() => window.dispatchEvent(new Event("focus")))
    expect(failures).toBe(1)
    const failed = page.waitForResponse(
      (response) =>
        response.url().includes("/api/people-hr-logs?") &&
        response.status() === 500,
    )
    release.release()
    await failed
    await expect(view(page, "initial")).toBeVisible()
    mode = "recovered"
    await page.evaluate(() => window.dispatchEvent(new Event("online")))
    await expect(view(page, "recovered")).toBeVisible()
    const visibleAgain = page.waitForRequest((request) =>
      request.url().includes("/api/people-hr-logs?"),
    )
    await page.evaluate(() =>
      document.dispatchEvent(new Event("visibilitychange")),
    )
    await visibleAgain
  } finally {
    release.release()
  }
})

test("PG-041-T021 keyboard row action and dialog focus restoration", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 900 })
  await open(page, (route) => reply(route, "Keyboard row"))
  const trigger = view(page, "Keyboard row")
  for (const width of [390, 767, 768]) {
    if (width !== 390) {
      await page.setViewportSize({ width, height: 900 })
      await page.reload()
    }
    await expect(trigger).toBeVisible()
    for (let key = 0; key < 40; key++) {
      await page.keyboard.press("Tab")
      if (
        await trigger.evaluate((element) => document.activeElement === element)
      )
        break
    }
    await expect(trigger).toBeFocused()
    await page.keyboard.press("Enter")
    await expect(page.getByRole("dialog")).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(page.getByRole("dialog")).toHaveCount(0)
    await expect(trigger).toBeFocused()
  }
  const filter = page.getByRole("combobox", { name: /Filter by action/ })
  await filter.press("Space")
  await expect(
    page.getByRole("option", { name: "Created", exact: true }),
  ).toBeVisible()
  await page.keyboard.press("Home")
  await expect(
    page.getByRole("option", { name: "All actions", exact: true }),
  ).toBeFocused()
  await page.keyboard.press("ArrowDown")
  await expect(
    page.getByRole("option", { name: "Created", exact: true }),
  ).toBeFocused()
  await page.keyboard.press("Enter")
  await expect(filter).toHaveText("Created")
})

test("PG-041-T022 history renders inert literal text", async ({ page }) => {
  const marker = "<pg041-marker>Literal history</pg041-marker>"
  await page.addInitScript(() => {
    window.addEventListener(
      "DOMContentLoaded",
      () => {
        document.documentElement.dataset.pg041Inert = "unchanged"
      },
      { once: true },
    )
  })
  await open(page, (route) => reply(route, marker))
  await expect(view(page, marker)).toBeVisible()
  await expect(page.getByText(marker, { exact: true })).toBeVisible()
  await view(page, marker).click()
  await expect(
    page
      .getByRole("dialog")
      .getByRole("definition")
      .filter({ hasText: marker }),
  ).toBeVisible()
  await expect(page.locator("pg041-marker")).toHaveCount(0)
  await expect(page.locator("html")).toHaveAttribute(
    "data-pg041-inert",
    "unchanged",
  )
})

test("PG-041-T023 leaving the route clears an open history drawer", async ({
  page,
}) => {
  const held = gate()
  const release = gate()
  const lateStarted = gate()
  const lateRelease = gate()
  let deny = false
  await page.addInitScript(() => {
    const original = window.fetch.bind(window)
    window.fetch = async (input, init) => {
      if (String(input).includes("search=late-navigation")) {
        const response = await original(input, { ...init, signal: null })
        const body = await response.clone().json()
        document.documentElement.dataset.pg041NavigationDelivery =
          body.events[0].message
        return response
      }
      try {
        return await original(input, init)
      } catch (error) {
        if (
          String(input).includes("search=held-navigation") &&
          init?.signal?.aborted
        )
          document.documentElement.dataset.pg041NavigationAbort = "observed"
        throw error
      }
    }
  })
  await open(page, async (route) => {
    if (deny) {
      await route.fulfill({
        status: 403,
        json: { error: "Insufficient permissions" },
      })
      return
    }
    if (
      new URL(route.request().url()).searchParams.get("search") ===
      "held-navigation"
    ) {
      held.release()
      await release.ready
      await route.abort()
    } else if (
      new URL(route.request().url()).searchParams.get("search") ===
      "late-navigation"
    ) {
      lateStarted.release()
      await lateRelease.ready
      await reply(route, "Late navigation response")
    } else await reply(route, "Synthetic navigation row")
  })
  await view(page, "Synthetic navigation row").click()
  await expect(page.getByRole("dialog")).toBeVisible()
  await page.getByRole("button", { name: "Close log details" }).click()
  const leaveForEmployees = async () => {
    const group = page
      .locator("#app-sidebar")
      .getByRole("button", { name: "Employees", exact: true })
    if ((await group.getAttribute("aria-expanded")) === "false")
      await group.click()
    await page
      .getByRole("link", { name: "Employee Management", exact: true })
      .click()
    await expect(page).toHaveURL(/\/employees$/)
  }
  try {
    await page
      .getByRole("searchbox", { name: "Search logs" })
      .fill("held-navigation")
    await held.ready
    await leaveForEmployees()
    await expect(page.locator("html")).toHaveAttribute(
      "data-pg041-navigation-abort",
      "observed",
    )
    await expect(page.getByRole("dialog")).toHaveCount(0)
    await expect(view(page, "Synthetic navigation row")).toHaveCount(0)
  } finally {
    release.release()
  }
  await page.goto(path)
  await expect(view(page, "Synthetic navigation row")).toBeVisible()
  try {
    await page
      .getByRole("searchbox", { name: "Search logs" })
      .fill("late-navigation")
    await lateStarted.ready
    await leaveForEmployees()
    lateRelease.release()
    await expect(page.locator("html")).toHaveAttribute(
      "data-pg041-navigation-delivery",
      "Late navigation response",
    )
    await expect(view(page, "Late navigation response")).toHaveCount(0)
    await expect(page).toHaveURL(/\/employees$/)
  } finally {
    lateRelease.release()
  }
  await page.goto(path)
  await expect(view(page, "Synthetic navigation row")).toBeVisible()
  deny = true
  await page.evaluate(() => window.dispatchEvent(new Event("focus")))
  await expect(
    page.getByText("Insufficient permissions", { exact: true }),
  ).toBeVisible()
  await expect(view(page, "Synthetic navigation row")).toHaveCount(0)
  deny = false
  await page.getByRole("button", { name: "Try again", exact: true }).click()
  await expect(view(page, "Synthetic navigation row")).toBeVisible()
  await page.getByRole("button", { name: "Account menu" }).click()
  await page.getByRole("menuitem", { name: "Log out" }).click()
  await expect(page).toHaveURL(/\/internal\/login$/)
  await expect(page.getByRole("dialog")).toHaveCount(0)
})
