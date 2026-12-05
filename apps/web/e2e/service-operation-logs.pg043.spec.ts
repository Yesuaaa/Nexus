import { expect, test, type Page, type Route } from "@playwright/test"
import type { AuditLog } from "../src/features/audit-logs/api/audit-logs-api"
import { restoreSession } from "./regression-support"

const path = "/module/service-operations/logs"
const endpoint = "**/api/service-operation-logs?**"
const fixed = new Date("2026-11-30T12:00:00Z")
const target = {
  id: "synthetic-task",
  type: "Task",
  label: "Synthetic Task",
}

function event(message: string): AuditLog {
  return {
    id: "pg043-" + message.replace(/[^a-z0-9]+/gi, "-"),
    source: "catalog",
    event: "SERVICE_STATUS_CHANGED",
    action: null,
    outcome: "SUCCESS",
    actorId: "synthetic-admin",
    actorRole: "ADMIN",
    actor: {
      id: "synthetic-admin",
      role: "ADMIN",
      name: "Synthetic Admin",
      attribution: "RECORDED",
    },
    target,
    subjectId: target.id,
    message,
    summaryDetail: null,
    changes: [{ field: "Status", before: "In progress", after: "Done" }],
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
      retentionDays: 30,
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

test("PG-043-T023 filters reset page and serialize the rolling window", async ({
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
  await expect(page.getByLabel("Filter by event")).toHaveCount(0)
  await expect(page.getByLabel("Actor account ID")).toHaveCount(0)
  expect(queries.at(-1)?.has("from")).toBe(false)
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
  await select("Filter by outcome", "Successful")
  await expect.poll(() => queries.at(-1)?.get("page")).toBe("1")
  await expect(page.getByRole("dialog")).toHaveCount(0)
  await nextPage()
  await select("Filter by area", "Service catalog")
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
  expect(queries.at(-1)?.get("outcome")).toBe("SUCCESS")
  expect(queries.at(-1)?.get("source")).toBe("catalog")
  await nextPage()
  await page.getByRole("searchbox", { name: "Search logs" }).fill("Synthetic")
  await expect.poll(() => queries.at(-1)?.get("search")).toBe("Synthetic")
  expect(queries.at(-1)?.get("page")).toBe("1")
})

test("PG-043-T025 superseded fetch aborts", async ({ page }) => {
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
          document.documentElement.dataset.pg043Abort = "observed"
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
      "data-pg043-abort",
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

test("PG-043-T026 delivered obsolete response stays obsolete", async ({
  page,
}) => {
  const started = gate()
  const release = gate()
  await page.addInitScript(() => {
    const fetcher = window.fetch.bind(window)
    window.fetch = async (input, init) => {
      if (!String(input).includes("search=old")) return fetcher(input, init)
      const result = await fetcher(input, { ...init, signal: null })
      const body = await result.clone().json()
      document.documentElement.dataset.pg043Delivered = body.events[0].message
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
      "data-pg043-delivered",
      "old",
    )
    await page.evaluate(
      () =>
        new Promise<void>((resolve) => {
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
        }),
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

test("PG-043-T024 pending failure and successful retry", async ({ page }) => {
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
    page.getByRole("table", { name: "Service Logs" }),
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
  await page.unroute(endpoint)
  await verifyRefresh(page)
})

async function verifyRefresh(page: Page) {
  const started = gate()
  const release = gate()
  let mode: "initial" | "failure" | "recovered" | "denied" = "initial"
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
    } else if (mode === "denied") {
      await route.fulfill({
        status: 403,
        json: { error: "Insufficient permissions" },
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
        response.url().includes("/api/service-operation-logs?") &&
        response.status() === 500,
    )
    release.release()
    await failed
    await expect(view(page, "initial")).toBeVisible()
    mode = "recovered"
    await page.evaluate(() => window.dispatchEvent(new Event("online")))
    await expect(view(page, "recovered")).toBeVisible()
    const visibleAgain = page.waitForResponse(
      (response) =>
        response.url().includes("/api/service-operation-logs?") &&
        response.status() === 403,
    )
    mode = "denied"
    await page.evaluate(() =>
      document.dispatchEvent(new Event("visibilitychange")),
    )
    await visibleAgain
    await expect(
      page.getByText("Insufficient permissions", { exact: true }),
    ).toBeVisible()
    await expect(view(page, "recovered")).toHaveCount(0)
  } finally {
    release.release()
  }
}

test("PG-043-T027 all keyboard actions at each viewport", async ({ page }) => {
  await open(page, (route) =>
    reply(
      route,
      "Keyboard row",
      Number(new URL(route.request().url()).searchParams.get("page")),
      26,
    ),
  )
  for (const width of [390, 767, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    await page.reload()
    const trigger = view(page, "Keyboard row")
    await expect(trigger).toBeVisible()
    for (const [label, initial, choice] of [
      ["outcome", "All outcomes", "Successful"],
      ["area", "All areas", "Service catalog"],
      ["time", "Last 30 days", "Last 7 days"],
    ]) {
      const control = page.getByRole("combobox", {
        name: new RegExp("Filter by " + label),
      })
      await control.press("Space")
      await page.keyboard.press("Home")
      await expect(
        page.getByRole("option", { name: initial, exact: true }),
      ).toBeFocused()
      await page.keyboard.press("ArrowDown")
      await expect(
        page.getByRole("option", { name: choice, exact: true }),
      ).toBeFocused()
      await page.keyboard.press("Enter")
      await expect(control).toHaveText(choice)
    }
    const next = page.getByRole("button", { name: "Next page" })
    for (let count = 0; count < 45; count++) {
      await page.keyboard.press("Tab")
      if (await next.evaluate((node) => node === document.activeElement)) break
    }
    await expect(next).toBeFocused()
    await page.keyboard.press("Enter")
    await expect(
      page.getByText("Showing 26–26 of 26 logs", { exact: true }),
    ).toBeVisible()
    for (let count = 0; count < 45; count++) {
      await page.keyboard.press("Tab")
      if (await trigger.evaluate((node) => node === document.activeElement))
        break
    }
    await expect(trigger).toBeFocused()
    await page.keyboard.press("Enter")
    await expect(page.getByRole("dialog")).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(page.getByRole("dialog")).toHaveCount(0)
    await expect(trigger).toBeFocused()
    const time = page.getByRole("combobox", { name: "Filter by time" })
    await time.press("Space")
    await expect(
      page.getByRole("option", { name: "Last 7 days", exact: true }),
    ).toBeFocused()
    await page.keyboard.press("Home")
    await expect(
      page.getByRole("option", { name: "Last 30 days", exact: true }),
    ).toBeFocused()
    await page.keyboard.press("Enter")
    await expect(time).toHaveText("Last 30 days")
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true)
  }
})

test("PG-043-T028 history renders inert literal text", async ({ page }) => {
  const marker = "<pg043-marker>Literal history</pg043-marker>"
  const actorMarker = "<pg043-marker>Literal actor</pg043-marker>"
  const targetMarker = "<pg043-marker>Literal target</pg043-marker>"
  await page.addInitScript(() => {
    window.addEventListener(
      "DOMContentLoaded",
      () => {
        document.documentElement.dataset.pg043Inert = "unchanged"
      },
      { once: true },
    )
  })
  expect((await page.request.get("/module/service-operations")).status()).toBe(
    200,
  )
  const record = event(marker)
  await open(page, (route) =>
    route.fulfill({
      json: {
        events: [
          {
            ...record,
            requestId: "synthetic request/&?",
            actor: { ...record.actor, name: actorMarker },
            target: { ...record.target, label: targetMarker },
          },
        ],
        page: 1,
        pageSize: 25,
        total: 1,
        retentionDays: 30,
        asOf: fixed.toISOString(),
      },
    }),
  )
  await expect(view(page, marker)).toBeVisible()
  await expect(page.getByText(marker, { exact: true })).toBeVisible()
  await expect(page.getByText(actorMarker, { exact: true })).toBeVisible()
  await view(page, marker).click()
  const drawer = page.getByRole("dialog")
  await expect(drawer.getByText(marker, { exact: true }).first()).toBeVisible()
  for (const literal of [actorMarker, targetMarker])
    await expect(
      drawer.getByRole("definition").filter({ hasText: literal }),
    ).toBeVisible()
  await expect(
    drawer.getByRole("link", { name: "View service request" }),
  ).toHaveAttribute(
    "href",
    "/module/service-operations?request=synthetic%20request%2F%26%3F",
  )
  await drawer.getByRole("link", { name: "View service request" }).click()
  await expect(page).toHaveURL(
    (url) =>
      url.pathname === "/module/service-operations" &&
      url.searchParams.get("request") === "synthetic request/&?",
  )
  await page.unroute(endpoint)
  await page.route(endpoint, (route) => reply(route, "No request"))
  await page.goto(path)
  await view(page, "No request").click()
  await expect(
    drawer.getByRole("link", { name: "View service request" }),
  ).toHaveCount(0)
  await expect(page.locator("pg043-marker")).toHaveCount(0)
  await expect(page.locator("html")).toHaveAttribute(
    "data-pg043-inert",
    "unchanged",
  )
})

test("PG-043-T029 leaving the route clears an open history drawer", async ({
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
        document.documentElement.dataset.pg043NavigationDelivery =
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
          document.documentElement.dataset.pg043NavigationAbort = "observed"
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
  const leaveForOverview = async () => {
    await page
      .getByRole("link", { name: "Service Operations", exact: true })
      .press("Enter")
    await expect(page).toHaveURL(/\/service-operations$/)
  }
  try {
    await page
      .getByRole("searchbox", { name: "Search logs" })
      .fill("held-navigation")
    await held.ready
    await leaveForOverview()
    await expect(page.locator("html")).toHaveAttribute(
      "data-pg043-navigation-abort",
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
    await leaveForOverview()
    lateRelease.release()
    await expect(page.locator("html")).toHaveAttribute(
      "data-pg043-navigation-delivery",
      "Late navigation response",
    )
    await page.evaluate(
      () =>
        new Promise<void>((resolve) => {
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
        }),
    )
    await expect(view(page, "Late navigation response")).toHaveCount(0)
    await expect(
      page.getByRole("heading", { name: "Service Logs", exact: true }),
    ).toHaveCount(0)
    await expect(page).toHaveURL(/\/service-operations$/)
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
