import { expect, test, type Page } from "@playwright/test"
import {
  verifyPg058Metrics,
  verifyPg058Refresh,
  verifyPg058Responsive,
} from "./pg058-overview-assertions"
import type { Account } from "../../src/features/auth/model/types"
import type { BookingDetails } from "../../src/features/bookings/api/bookings-api"
import type {
  InboxOverviewAnalytics,
  InboxRequest,
} from "../../src/features/request-inbox/api/request-inbox-api"
import { defaultPreferences } from "../../src/features/settings/api/settings-api"

type RequestDetails = InboxRequest &
  BookingDetails & { acceptedAt?: string | null }
function fixture(index: number): RequestDetails {
  return {
    id: `booking-${index}`,
    referenceNumber: index === 11 ? null : `SR-INBOX-${index}`,
    title: "Website request",
    status: "SUBMITTED",
    packageName: "Business Website",
    expectedTimeline: "Launch in six weeks",
    preferredSpecialistName: "Sam Developer",
    createdAt: new Date(Date.UTC(2026, 9, 30, 8, index)).toISOString(),
    updatedAt: "2026-10-30T08:00:00Z",
    service: { id: "service-1", name: "Website Development" },
    client: {
      fullName: `Mara Client ${index}`,
      email: `client${index}@example.com`,
      contactNumber: "09123456789",
    },
    projectGoals: "Reach more customers.",
    projectRequirements: "Five accessible pages and a contact form.",
    additionalDetails: "Follow the brand guidelines.",
  }
}

function requestActions(page: Page, requestId: string) {
  return page.getByRole("button", {
    name: `More actions for request ${requestId}`,
    exact: true,
  })
}

async function chooseRequestAction(
  page: Page,
  requestId: string,
  action: "Review request" | "Go to chat" | "Delete request",
) {
  await requestActions(page, requestId).click()
  await page.getByRole("menuitem", { name: action, exact: true }).click()
}

test("inbox preview matches package search and excludes title-only search", async ({
  page,
}) => {
  const state = await mockInbox(page)
  state.requests = [fixture(1)]
  let searchGate: {
    term: string
    started: Promise<void>
    pending: Promise<void>
    release: () => void
    notifyStarted: () => void
  } | null = null
  const holdSearch = (term: string) => {
    let release!: () => void
    let notifyStarted!: () => void
    const started = new Promise<void>((resolve) => {
      notifyStarted = resolve
    })
    const pending = new Promise<void>((resolve) => {
      release = resolve
    })
    const gate = {
      term,
      started,
      pending,
      release: () => release(),
      notifyStarted,
    }
    searchGate = gate
    return gate
  }
  await page.route("**/api/request-inbox?**", async (route) => {
    const gate = searchGate
    if (
      gate &&
      new URL(route.request().url()).searchParams.get("search") === gate.term
    ) {
      gate.notifyStarted()
      await gate.pending
    }
    await route.fallback()
  })
  await page.goto("/request-inbox")
  const search = page.getByRole("searchbox", { name: "Search requests" })
  const row = page.getByRole("row", { name: /SR-INBOX-1/ })
  await expect(row).toBeVisible()

  const packageSearch = holdSearch("Business Website")
  await search.fill(packageSearch.term)
  await packageSearch.started
  await expect(row).toBeVisible()
  packageSearch.release()
  await expect(row).toBeVisible()

  const titleSearch = holdSearch("Website request")
  await search.fill(titleSearch.term)
  await titleSearch.started
  await expect(row).toHaveCount(0)
  titleSearch.release()
  await expect(
    page.getByText("No requests match this view.", { exact: true }),
  ).toBeVisible()
})

for (const width of [1440, 390]) {
  test(`clear filters resets request search and status at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 })
    const state = await mockInbox(page)
    state.requests = [fixture(1), { ...fixture(2), status: "CANCELLED" }]
    await page.goto("/request-inbox")
    const search = page.getByRole("searchbox", { name: "Search requests" })
    const status = page.getByRole("combobox", { name: "Filter requests" })
    const clearFilters = page.getByRole("button", { name: "Clear filters" })
    await expect(page.getByText("SR-INBOX-1", { exact: true })).toBeVisible()
    await expect(clearFilters).toHaveCount(0)
    await status.click()
    await page.getByRole("option", { name: "Cancelled", exact: true }).click()
    await expect(clearFilters).toBeVisible()
    await search.fill("SR-INBOX-2")
    await clearFilters.click()
    await expect(search).toHaveValue("")
    await expect(status).toHaveText("All statuses")
    await expect(clearFilters).toHaveCount(0)
    await expect(page.getByText("SR-INBOX-1", { exact: true })).toBeVisible()
    await expect(page.getByText("SR-INBOX-2", { exact: true })).toBeVisible()
  })

  test(`inbox rows refresh when a booking status changes elsewhere at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 })
    const state = await mockInbox(page)
    state.requests = [fixture(1)]
    await page.goto("/request-inbox")
    await expect(page.getByText("SR-INBOX-1", { exact: true })).toBeVisible()
    await expect(
      page.getByRole("combobox", { name: "Filter requests", exact: true }),
    ).toHaveText("All statuses")
    expect(state.queries.at(-1)).toContain("view=all")
    state.requests[0]!.status = "UNDER_REVIEW"
    state.requests[0]!.acceptedDepartmentId = "design"
    await expect(page.getByText("Under Review", { exact: true })).toBeVisible({
      timeout: 10_000,
    })
    await page
      .getByRole("combobox", { name: "Filter requests", exact: true })
      .click()
    await page
      .getByRole("option", { name: "All statuses", exact: true })
      .click()
    await expect(page.getByText("Under Review", { exact: true })).toBeVisible()
    state.requests[0]!.status = "CONCLUDED"
    await page.evaluate(() => window.dispatchEvent(new Event("focus")))
    await expect(page.getByText("Concluded", { exact: true })).toBeVisible()
    expect(state.queries.at(-1)).toContain("view=all")
  })
  test(`status filtering, sorting and exact-request chat feedback at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 })
    const state = await mockInbox(page)
    state.requests.forEach((request, index) => {
      request.service.name = index % 2 ? "Zebra service" : "Alpha service"
    })
    state.requests.push({ ...fixture(12), status: "CANCELLED" })
    await page.goto("/request-inbox")
    await chooseRequestAction(page, "booking-1", "Go to chat")
    await expect(
      page.getByText(
        "Accept this request for your department before opening its conversation.",
        { exact: true },
      ),
    ).toBeVisible()
    await expect(page).toHaveURL(/\/request-inbox$/)
    await expect(
      page.getByRole("combobox", { name: "Sort requests", exact: true }),
    ).toHaveCount(0)
    await page
      .getByRole("button", { name: "Sort by reference", exact: true })
      .click()
    await page
      .getByRole("button", {
        name: "Sort by reference, ascending",
        exact: true,
      })
      .click()
    await expect.poll(() => state.queries.at(-1)).toContain("sortDir=desc")
    await page.getByRole("button", { name: "Page 2", exact: true }).click()
    await expect.poll(() => state.queries.at(-1)).toContain("page=2")
    expect(state.queries.at(-1)).toContain("sortBy=reference")
    expect(state.queries.at(-1)).toContain("sortDir=desc")
    await page
      .getByRole("combobox", { name: "Filter requests", exact: true })
      .click()
    await page.getByRole("option", { name: "Cancelled", exact: true }).click()
    await expect(page.getByText("Showing 1–1 of 1")).toBeVisible()
    await expect(page.getByText("SR-INBOX-12", { exact: true })).toBeVisible()
    expect(state.queries.at(-1)).toContain("page=1")
    await page
      .getByRole("combobox", { name: "Filter requests", exact: true })
      .click()
    await page.getByRole("option", { name: "Concluded", exact: true }).click()
    await expect(
      page.getByText("No requests match this view.", { exact: true }),
    ).toBeVisible()
    await page
      .getByRole("combobox", { name: "Filter requests", exact: true })
      .click()
    await page
      .getByRole("option", { name: "All statuses", exact: true })
      .click()
    await expect(page.getByText("Showing 1–10 of 12")).toBeVisible()
    await page
      .getByRole("button", { name: "Sort by service", exact: true })
      .click()
    await expect.poll(() => state.queries.at(-1)).toContain("sortBy=service")
    for (const [column, label] of [
      ["service", "service"],
      ["reference", "reference"],
      ["client", "client"],
      ["status", "status"],
      ["createdAt", "date requested"],
    ] as const) {
      if (column !== "service") {
        await page
          .getByRole("button", { name: `Sort by ${label}`, exact: true })
          .click()
      }
      await expect
        .poll(() => state.queries.at(-1))
        .toContain(`sortBy=${column}`)
      await expect(
        page.getByRole("columnheader", { name: new RegExp(label, "i") }),
      ).toHaveAttribute("aria-sort", "ascending")
      await page
        .getByRole("button", {
          name: `Sort by ${label}, ascending`,
          exact: true,
        })
        .click()
      await expect(
        page.getByRole("columnheader", { name: new RegExp(label, "i") }),
      ).toHaveAttribute("aria-sort", "descending")
      await expect.poll(() => state.queries.at(-1)).toContain("sortDir=desc")
    }
    await page.getByRole("button", { name: "Page 2", exact: true }).click()
    await expect.poll(() => state.queries.at(-1)).toContain("page=2")
    await page
      .getByRole("button", {
        name: "Sort by date requested, descending",
        exact: true,
      })
      .click()
    await expect.poll(() => state.queries.at(-1)).toContain("page=1")
    await page.screenshot({
      path: `test-results/issue142-inbox-${width}.png`,
      fullPage: true,
    })
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true)
  })
}

test("chat icons open the exact accepted request and report access failures", async ({
  page,
}) => {
  const state = await mockInbox(page)
  state.requests[0]!.status = "UNDER_REVIEW"
  state.requests[0]!.acceptedDepartmentId = "design"
  state.conversationError = true
  await page.goto("/request-inbox")
  await page
    .getByRole("combobox", { name: "Filter requests", exact: true })
    .click()
  await page.getByRole("option", { name: "Under Review", exact: true }).click()
  await chooseRequestAction(page, "booking-1", "Go to chat")
  await expect(
    page.getByText("Conversation unavailable for this account.", {
      exact: true,
    }),
  ).toBeVisible()
  await expect(page).toHaveURL(/\/request-inbox$/)
  state.conversationError = false
  await chooseRequestAction(page, "booking-1", "Go to chat")
  await expect(page).toHaveURL(/\/messages\?request=booking-1$/)
})
async function mockInbox(
  page: Page,
  role: Account["role"] = "STAFF",
  isHead = true,
) {
  const state = {
    requests: Array.from({ length: 11 }, (_, index) => fixture(index + 1)),
    accepts: 0,
    mutations: [] as string[],
    mutationError: 404,
    inboxReads: 0,
    listError: false,
    detailsError: false,
    acceptError: 0,
    releaseAccept: null as (() => void) | null,
    pauseAccept: false,
    queries: [] as string[],
    conversationError: false,
    analytics: undefined as InboxOverviewAnalytics | undefined,
  }
  await page.addInitScript(() =>
    sessionStorage.setItem("nexus.auth.token", "test-session"),
  )
  await page.route("**/api/**", async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    expect(request.headers().authorization).toBe("Bearer test-session")
    if (url.pathname.startsWith("/api/request-conversations/")) {
      if (state.conversationError)
        return route.fulfill({
          status: 403,
          json: { error: "Conversation unavailable for this account." },
        })
      if (url.pathname.endsWith("/events"))
        return route.fulfill({
          contentType: "text/event-stream",
          body: "event: connected\ndata: {}\n\n",
        })
      return route.fulfill({
        json: {
          conversation: {
            department: { id: "design", name: "Design" },
            head: { id: "head-1", fullName: "Dani Head" },
          },
          canSend: true,
          messages: [],
          nextCursor: null,
        },
      })
    }
    if (url.pathname === "/api/auth/me")
      return route.fulfill({
        json: {
          user: {
            id: "head-1",
            email: "head@example.com",
            fullName: "Dani Head",
            contactNumber: null,
            role,
            isActive: true,
            permissions: ["dashboard:read", "profile:read"],
            createdAt: "2026-01-01T00:00:00Z",
            headOf: isHead ? { id: "design", name: "Design" } : null,
          } satisfies Account,
        },
      })
    if (url.pathname === "/api/request-inbox/overview") {
      const statusCounts = state.requests.reduce<Record<string, number>>(
        (counts, item) => {
          counts[item.status] = (counts[item.status] ?? 0) + 1
          return counts
        },
        {},
      )
      return route.fulfill({
        json: {
          department: { id: "design", name: "Design" },
          total: state.requests.length,
          statusCounts,
          analytics: state.analytics,
          recentRequests: [...state.requests]
            .sort((left, right) =>
              right.createdAt.localeCompare(left.createdAt),
            )
            .slice(0, 5),
        },
      })
    }
    if (url.pathname === "/api/request-inbox") {
      state.inboxReads++
      state.queries.push(url.search)
      if (state.listError)
        return route.fulfill({
          status: 503,
          json: { error: "Inbox temporarily unavailable." },
        })
      const view = url.searchParams.get("view")
      const search = (url.searchParams.get("search") ?? "").toLowerCase()
      const currentPage = Number(url.searchParams.get("page") ?? "1")
      const filtered = state.requests.filter(
        (item) =>
          (view === "all" ||
            item.status ===
              {
                pending: "SUBMITTED",
                "under-review": "UNDER_REVIEW",
                activated: "ACTIVATED",
                concluded: "CONCLUDED",
                "awaiting-information": "AWAITING_CLIENT_INFO",
                "ready-for-quotation": "READY_FOR_QUOTATION",
                closed: "CLOSED",
                cancelled: "CANCELLED",
              }[view || "pending"]) &&
          `${item.id} ${item.referenceNumber ?? ""} ${item.service.name} ${item.packageName ?? ""} ${item.client.fullName ?? ""} ${item.client.email ?? ""}`
            .toLowerCase()
            .includes(search),
      )
      const sortBy = url.searchParams.get("sortBy")
      const sign = url.searchParams.get("sortDir") === "desc" ? -1 : 1
      filtered.sort((a, b) => {
        if (
          sortBy === "reference" &&
          (!a.referenceNumber || !b.referenceNumber)
        )
          return !a.referenceNumber ? 1 : -1
        const statusOrder = [
          "SUBMITTED",
          "UNDER_REVIEW",
          "AWAITING_CLIENT_INFO",
          "READY_FOR_QUOTATION",
          "CLOSED",
          "CANCELLED",
        ]
        const value = (item: InboxRequest) => {
          switch (sortBy) {
            case "reference":
              return item.referenceNumber ?? ""
            case "service":
              return item.service.name
            case "client":
              return item.client.fullName ?? ""
            case "status":
              return String(statusOrder.indexOf(item.status))
            default:
              return item.createdAt
          }
        }
        const left = value(a)
        const right = value(b)
        return left.localeCompare(right) * sign || a.id.localeCompare(b.id)
      })
      return route.fulfill({
        json: {
          department: { id: "design", name: "Design" },
          serviceRequests: filtered.slice(
            (currentPage - 1) * 10,
            currentPage * 10,
          ),
          total: filtered.length,
          page: currentPage,
          pageSize: 10,
        },
      })
    }
    const match = url.pathname.match(
      /^\/api\/request-inbox\/(booking-\d+)(\/accept|\/decline)?$/,
    )
    if (match) {
      const item = state.requests.find((item) => item.id === match[1])!
      if (match[2] === "/decline" || request.method() === "DELETE") {
        const declining = match[2] === "/decline"
        expect(request.method()).toBe(declining ? "POST" : "DELETE")
        state.mutations.push(`${request.method()} ${url.pathname}`)
        // Successful decline/delete is covered by the API suite
        // (request-inbox.test.ts); these mocks exercise failure recovery.
        return route.fulfill({
          status: state.mutationError,
          json: { error: "Please retry." },
        })
      }
      if (match[2] === "/accept") {
        expect(request.method()).toBe("POST")
        state.accepts++
        if (state.pauseAccept)
          await new Promise<void>((resolve) => {
            state.releaseAccept = resolve
          })
        if (state.acceptError) {
          if (state.acceptError === 409) {
            item.status = "UNDER_REVIEW"
            item.acceptedDepartmentId = "other-department"
          }
          return route.fulfill({
            status: state.acceptError,
            json: {
              error:
                state.acceptError === 409
                  ? "This request is no longer awaiting acceptance. Refresh the inbox."
                  : "Could not save acceptance. Try again.",
            },
          })
        }
        item.status = "UNDER_REVIEW"
        item.acceptedDepartmentId = "design"
        return route.fulfill({ json: { serviceRequest: item } })
      }
      if (state.detailsError)
        return route.fulfill({
          status: 503,
          json: { error: "Details temporarily unavailable." },
        })
      return route.fulfill({ json: { serviceRequest: item } })
    }
    return route.fulfill({ status: 404, json: { error: "Unexpected request" } })
  })
  return state
}

test("department head sees a department-scoped request overview", async ({
  page,
}) => {
  const state = await mockInbox(page)
  state.requests[1]!.status = "UNDER_REVIEW"
  state.requests[2]!.status = "ACTIVATED"
  state.requests[3]!.status = "CONCLUDED"
  state.requests[4]!.status = "CANCELLED"
  state.requests[5]!.status = "CLOSED"
  state.requests[6]!.status = "AWAITING_CLIENT_INFO"
  await page.goto("/request-inbox/overview")

  await expect(
    page.getByRole("heading", { name: "Request Overview", exact: true }),
  ).toBeVisible()
  await expect(
    page.getByRole("link", { name: "Open inbox", exact: true }),
  ).toHaveAttribute("href", "/request-inbox")
  await expect(
    page
      .getByRole("table", { name: "Recent requests" })
      .getByText("booking-11", { exact: true }),
  ).toBeVisible()
  const queue = page.getByRole("region", { name: "Request queue" })
  await expect(queue.getByText("11", { exact: true })).toBeVisible()
  await expect(queue.getByRole("listitem")).toHaveText([
    /Awaiting action\s*5\s*45\.5%/,
    /Under review\s*1\s*9\.1%/,
    /Active\s*1\s*9\.1%/,
    /Concluded\s*1\s*9\.1%/,
    /Cancelled\s*2\s*18\.2%/,
    /Other statuses\s*1\s*9\.1%/,
  ])
  await expect(
    page.getByRole("link", { name: "Request overview", exact: true }),
  ).toHaveAttribute("aria-current", "page")
  await queue
    .getByRole("link", { name: "Awaiting action, 5 requests, 45.5% of total" })
    .click()
  await expect(
    page.getByRole("combobox", { name: "Filter requests" }),
  ).toHaveText("Pending")
  await expect
    .poll(() => state.queries.some((query) => query.includes("view=pending")))
    .toBe(true)
  await page.goto("/request-inbox/overview")
  await page
    .getByRole("link", { name: "View Website Development request" })
    .first()
    .click()
  await expect(page.getByText("Reach more customers.")).toBeVisible()
  await expect
    .poll(() =>
      state.queries.some((query) => query.includes("search=booking-11")),
    )
    .toBe(true)
  if (process.env.PG058_MODE === "mock") await verifyPg058Metrics(page)
})
for (const width of [1440, 390]) {
  test(`request overview fits at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 920 })
    const state = await mockInbox(page)
    let appearance = "light"
    await page.route("**/api/auth/settings", async (route) => {
      if (route.request().method() === "PATCH") {
        appearance = appearance === "light" ? "dark" : "light"
        return route.fulfill({ json: { appearance } })
      }
      return route.fulfill({
        json: {
          preferences: { ...defaultPreferences, appearance },
          sessions: [],
        },
      })
    })
    const daysAgo = [27, 20, 19, 12, 8, 6, 5, 2, 2, 0, 0]
    const serviceNames = [
      "Brand Identity",
      "Website Development",
      "Content Strategy",
      "Social Media Management",
    ]
    state.requests.forEach((request, index) => {
      request.createdAt = new Date(
        Date.UTC(2026, 9, 30 - daysAgo[index]!, 8, index),
      ).toISOString()
      request.service.name = serviceNames[index % serviceNames.length]!
    })
    state.requests[1]!.status = "UNDER_REVIEW"
    state.requests[2]!.status = "ACTIVATED"
    state.requests[8]!.status = "CONCLUDED"
    state.requests[9]!.status = "CANCELLED"
    for (const [index, hours] of [
      [1, 4],
      [2, 6],
      [8, 11],
    ] as const) {
      const request = state.requests[index]!
      request.acceptedAt = new Date(
        Date.parse(request.createdAt) + hours * 3_600_000,
      ).toISOString()
      request.acceptedDepartmentId = "design"
    }
    const oldest = state.requests[0]!
    state.analytics = {
      asOf: "2026-10-30T18:00:00Z",
      intake: [1, 2, 2, 6].map((count, index) => ({
        startDate: new Date(Date.UTC(2026, 9, 3 + index * 7)).toISOString(),
        endDate: new Date(Date.UTC(2026, 9, 9 + index * 7)).toISOString(),
        count,
      })),
      aging: {
        underDay: 1,
        oneToTwoDays: 1,
        threeOrMoreDays: 5,
        oldest: {
          id: oldest.id,
          referenceNumber: oldest.referenceNumber ?? null,
          createdAt: oldest.createdAt,
          service: { name: oldest.service.name },
        },
      },
      acceptance: { count: 3, medianSeconds: 21_600 },
    }
    await page.goto("/request-inbox/overview")
    await expect(
      page.getByRole("table", { name: "Recent requests" }),
    ).toBeVisible()
    const intake = page.getByRole("region", { name: "Request intake" })
    await expect(intake.getByRole("listitem")).toHaveCount(4)
    await expect(intake.getByText("11", { exact: true })).toBeVisible()
    const aging = page.getByRole("region", { name: "Waiting for acceptance" })
    await expect(
      aging.getByRole("link", { name: /Longest waiting/ }),
    ).toHaveAttribute("href", "/request-inbox?request=booking-1")
    await expect(
      page
        .getByRole("region", { name: "Time to acceptance" })
        .getByText("6h 0m"),
    ).toBeVisible()
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true)
    await page.screenshot({
      path: testInfo.outputPath(`request-overview-${width}.png`),
      fullPage: true,
    })
    if (width === 1440) {
      await page.getByRole("button", { name: "Switch to dark mode" }).click()
      await expect(page.locator("body")).toHaveAttribute(
        "data-portal-appearance",
        "dark",
      )
      await expect(
        page.getByRole("heading", { name: "Request intake" }),
      ).toHaveCSS("color", "rgb(255, 255, 255)")
      await expect(
        page
          .getByRole("table", { name: "Recent requests" })
          .getByRole("link")
          .first()
          .locator("svg"),
      ).toHaveCSS("color", "rgb(169, 192, 255)")
      await page.screenshot({
        path: testInfo.outputPath("request-overview-dark.png"),
        fullPage: true,
      })
      await page.getByRole("button", { name: "Switch to light mode" }).click()
      await aging.getByRole("link", { name: /Longest waiting/ }).click()
      await expect(page.getByText("Reach more customers.")).toBeVisible()
    }
    if (process.env.PG058_MODE === "mock")
      await verifyPg058Responsive(page, width, fixture(11))
  })
}

test("empty request overview does not imply pending work", async ({ page }) => {
  const state = await mockInbox(page)
  state.requests = []
  await page.goto("/request-inbox/overview")
  await expect(
    page.getByText("No requests are visible to your department."),
  ).toBeVisible()
  await expect(
    page.getByRole("link", { name: /^Awaiting action,/ }),
  ).toHaveCount(0)
})

test("request overview reports errors and retries", async ({ page }) => {
  await mockInbox(page)
  let failing = true
  await page.route("**/api/request-inbox/overview", (route) =>
    failing
      ? route.fulfill({ status: 503, json: { error: "Overview unavailable" } })
      : route.fallback(),
  )
  await page.goto("/request-inbox/overview")
  await expect(
    page.getByRole("alert").filter({ hasText: "Overview unavailable" }),
  ).toBeVisible()
  await expect(page.getByText("Request counts are unavailable.")).toBeVisible()
  failing = false
  await page.getByRole("button", { name: "Try again" }).click()
  await expect(
    page.getByRole("table", { name: "Recent requests" }),
  ).toBeVisible()
  if (process.env.PG058_MODE === "mock")
    await verifyPg058Refresh(page, fixture(11))
})

test.use({ reducedMotion: "reduce" })

for (const width of [1440, 390]) {
  test(`failed delete preserves the booking after cancellation and retry at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 920 })
    const state = await mockInbox(page)
    // Delete is offered only for bookings closed before any department took them.
    state.requests[0]!.status = "CANCELLED"
    await page.goto("/request-inbox")
    const review = requestActions(page, "booking-1")
    const label = "Delete request"

    await chooseRequestAction(page, "booking-1", label)
    const confirmation = page.getByRole("dialog", {
      name: "Delete this request?",
    })
    await expect(confirmation).toContainText("Website Development")
    await confirmation
      .getByRole("button", { name: "Cancel", exact: true })
      .click()
    expect(state.mutations).toEqual([])
    await chooseRequestAction(page, "booking-1", label)
    state.mutationError = 503
    const confirm = confirmation.getByRole("button", {
      name: label,
      exact: true,
    })
    await confirm.click()
    await expect.poll(() => state.mutations.length).toBe(1)
    await expect(confirm).toBeEnabled()
    expect(state.requests[0].status).toBe("CANCELLED")
    expect(state.requests).toHaveLength(11)
    state.mutationError = 404
    await confirm.click()
    await expect(confirmation).not.toBeVisible()
    expect(state.mutations).toEqual(
      Array(2).fill("DELETE /api/request-inbox/booking-1"),
    )
    expect(state.requests[0].status).toBe("CANCELLED")
    expect(state.requests).toHaveLength(11)
    await page.reload()
    await expect(page.getByText("Showing 1–10 of 11")).toBeVisible()
    await expect(review).toBeVisible()
  })
}

for (const width of [1440, 390]) {
  test(`department head reviews and accepts booked services at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 920 })
    const state = await mockInbox(page)
    await page.goto("/request-inbox")
    await expect(
      page.getByRole("heading", { name: "Request Inbox", exact: true }),
    ).toBeVisible()
    await expect(page.getByText("Showing 1–10 of 11")).toBeVisible()
    await expect(
      page.getByRole("table", { name: "Department requests" }),
    ).toBeVisible()
    await page.getByRole("button", { name: "Sort by date requested" }).click()
    await expect(page.getByText("SR-INBOX-1", { exact: true })).toBeVisible()
    if (width === 390)
      await page.getByRole("button", { name: "Open navigation menu" }).click()
    await expect(
      page.getByRole("button", { name: "Service", exact: true }),
    ).toHaveAttribute("aria-expanded", "true")
    await expect(
      page.getByRole("link", { name: "Request Inbox", exact: true }),
    ).toHaveAttribute("aria-current", "page")
    if (width === 390)
      await page
        .getByRole("complementary", { name: "Primary navigation" })
        .getByRole("button", { name: "Close navigation menu" })
        .click()
    await page.screenshot({
      path: `test-results/request-inbox-${width}.png`,
      fullPage: true,
    })
    await page.getByRole("button", { name: "Page 2", exact: true }).click()
    await expect(page.getByText("Showing 11–11 of 11")).toBeVisible()
    await expect(page.getByText("booking-11", { exact: true })).toBeVisible()
    await page
      .getByRole("searchbox", { name: "Search requests" })
      .fill("sr-inbox-2")
    await expect(page.getByText("Showing 1–1 of 1")).toBeVisible()
    await expect(page.getByText("SR-INBOX-2", { exact: true })).toHaveCount(1)
    await expect(page.getByText("SR-INBOX-2", { exact: true })).toBeVisible()
    await page
      .getByRole("searchbox", { name: "Search requests" })
      .fill("Mara Client 1")
    await expect(page.getByText("Showing 1–3 of 3")).toBeVisible()
    await chooseRequestAction(page, "booking-1", "Review request")
    const drawer = page.getByRole("dialog", { name: "Website Development" })
    await expect(
      drawer.getByRole("heading", { name: "Request information", exact: true }),
    ).toBeVisible()
    await expect(drawer.getByText("SR-INBOX-1", { exact: true })).toBeVisible()
    await expect(
      drawer.getByText("client1@example.com", { exact: true }),
    ).toBeVisible()
    await expect(
      drawer.getByText("Five accessible pages and a contact form."),
    ).toBeVisible()
    await expect(drawer.getByText("Reach more customers.")).toBeVisible()
    await page.screenshot({
      path: `test-results/request-inbox-details-${width}.png`,
      fullPage: true,
    })
    state.pauseAccept = true
    await drawer
      .getByRole("button", { name: "Accept request", exact: true })
      .click()
    await expect(
      drawer.getByRole("button", { name: "Accepting…" }),
    ).toBeDisabled()
    await expect(
      drawer.getByRole("button", { name: "Close request details" }),
    ).toBeDisabled()
    await page.keyboard.press("Escape")
    await expect(drawer).toBeVisible()
    await expect.poll(() => state.accepts).toBe(1)
    state.releaseAccept!()
    await expect(
      drawer.getByRole("link", { name: "Open request workspace", exact: true }),
    ).toBeVisible()
    await expect(drawer.getByLabel("Message", { exact: true })).toHaveCount(0)
    await expect(drawer.getByText("SR-INBOX-1", { exact: true })).toBeVisible()
    await drawer.getByRole("button", { name: "Close request details" }).click()
    await expect(drawer).not.toBeVisible()
    await expect(requestActions(page, "booking-1")).toBeVisible()
    await page.getByRole("combobox", { name: "Filter requests" }).click()
    await page
      .getByRole("option", { name: "Under Review", exact: true })
      .click()
    await expect(page.getByText("Showing 1–1 of 1")).toBeVisible()
    await chooseRequestAction(page, "booking-1", "Review request")
    await expect(drawer).toBeVisible()
    await drawer
      .getByRole("button", { name: "Go to chat", exact: true })
      .click()
    await expect(page).toHaveURL(/\/messages\?request=booking-1$/)
    await expect(
      page.getByRole("region", { name: "Request conversation" }),
    ).toBeVisible()
    await expect(page.getByRole("dialog")).toHaveCount(0)
    await page.goto("/request-inbox")
    await page
      .getByRole("searchbox", { name: "Search requests" })
      .fill("nothing matches")
    await expect(page.getByText("No requests match this view.")).toBeVisible()
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true)
  })
}

test("head can retry failures and a concurrent acceptance refreshes stale details", async ({
  page,
}) => {
  const state = await mockInbox(page)
  state.listError = true
  await page.goto("/request-inbox")
  await expect(page.getByText("Inbox temporarily unavailable.")).toBeVisible()
  state.listError = false
  await page.getByRole("button", { name: "Try again" }).click()
  state.detailsError = true
  await chooseRequestAction(page, "booking-1", "Review request")
  await expect(page.getByText("Details temporarily unavailable.")).toBeVisible()
  await expect(
    page.getByRole("button", { name: "Accept request", exact: true }),
  ).toHaveCount(0)
  state.detailsError = false
  await page.getByRole("button", { name: "Try again" }).click()
  state.acceptError = 503
  await page
    .getByRole("button", { name: "Accept request", exact: true })
    .click()
  const drawer = page.getByRole("dialog", { name: "Website Development" })
  await expect(drawer.getByRole("alert")).toHaveText(
    "Could not save acceptance. Try again.",
  )
  await expect(
    drawer.getByRole("button", { name: "Accept request", exact: true }),
  ).toBeEnabled()
  state.acceptError = 409
  await drawer
    .getByRole("button", { name: "Accept request", exact: true })
    .click()
  await expect(
    drawer.getByText(
      "Another department accepted this request. Its conversation is private to that department and the client.",
      {
        exact: true,
      },
    ),
  ).toBeVisible()
  await expect(
    drawer.getByRole("button", { name: "Accept request", exact: true }),
  ).toHaveCount(0)
  expect(state.accepts).toBe(2)
})

for (const scenario of [
  { role: "STAFF", head: false },
  { role: "ADMIN", head: true },
  { role: "SUPERADMIN", head: true },
  { role: "USER", head: true },
] as const) {
  test(`${scenario.role} with head=${scenario.head} cannot open the head-only inbox`, async ({
    page,
  }) => {
    const state = await mockInbox(page, scenario.role, scenario.head)
    await page.goto("/request-inbox")
    await expect(page).toHaveURL(
      scenario.role === "USER" ? /\/dashboard$/ : /\/module$/,
    )
    await expect(
      page.getByRole("link", { name: "Request Inbox", exact: true }),
    ).toHaveCount(0)
    expect(state.inboxReads).toBe(0)
  })
}
