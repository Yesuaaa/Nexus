import {
  verifyPg059Admission,
  verifyPg059Refresh,
} from "./pg059-history-support"
import { expect, test, type Page } from "@playwright/test"
import type { ServiceRequestSummary } from "../../src/features/services/api/client-services-api"
import { defaultPreferences } from "../../src/features/settings/api/settings-api"
import { regressionAppearance } from "../regression-support"

const timestamp = "2026-10-30T04:00:00.000Z"
function request(index: number): ServiceRequestSummary {
  return {
    id: `request-${index}`,
    referenceNumber: `SR-20261030-${index}`,
    title: `Website redesign ${index}`,
    status: index % 2 ? "SUBMITTED" : "CONCLUDED",
    description: "A new accessible website",
    service: { id: "web", name: "Web Development" },
    package: null,
    packageName: "Growth package",
    preferredSpecialist: {
      id: "alex",
      fullName: "Alex Santos",
      position: "Developer",
    },
    preferredSpecialistName: "Alex Santos",
    projectGoals: "Reach more customers",
    projectRequirements: "Accessible website with a booking form",
    expectedTimeline: "Within six weeks",
    additionalDetails: "Follow our brand guidelines",
    pricingModel: "FIXED",
    quotedPrice: "25000",
    currency: "PHP",
    billingInterval: null,
    createdAt: timestamp,
    updatedAt: timestamp,
  }
}
async function session(page: Page, role = "USER") {
  await page.route("**/api/**", (route) =>
    route.fulfill({
      status: 404,
      json: { error: "Endpoint not used by this test" },
    }),
  )
  await page.route("**/api/request-conversations/**", (route) => {
    if (new URL(route.request().url()).pathname.endsWith("/events"))
      return route.fulfill({
        contentType: "text/event-stream",
        body: "event: connected\ndata: {}\n\n",
      })
    return route.fulfill({
      json: {
        conversation: null,
        canSend: false,
        messages: [],
        nextCursor: null,
      },
    })
  })
  await page.addInitScript(() =>
    sessionStorage.setItem("nexus.auth.token", "test-client"),
  )
  await page.route("**/api/auth/settings", (route) =>
    route.fulfill({
      json: {
        preferences: {
          ...defaultPreferences,
          appearance: regressionAppearance,
        },
      },
    }),
  )
  await page.route("**/api/auth/me", (route) =>
    route.fulfill({
      json: {
        user: {
          id: "client-a",
          email: "client@example.com",
          fullName: "Client A",
          role,
          isActive: true,
          permissions: ["dashboard:read", "profile:read"],
          createdAt: timestamp,
        },
      },
    }),
  )
}

for (const width of [1440, 390]) {
  test(`client request history, filters, pagination and details at ${width}px`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 900 })
    await page.emulateMedia({ reducedMotion: "reduce" })
    await session(page)
    const records = Array.from({ length: 12 }, (_, i) => request(i + 1))
    const calls: string[] = []
    await page.route("**/api/client/service-requests?*", (route) => {
      const url = new URL(route.request().url())
      calls.push(url.search)
      let rows = records.filter(
        (row) =>
          !url.searchParams.get("status") ||
          row.status === url.searchParams.get("status"),
      )
      const search = url.searchParams.get("search") || ""
      rows = rows.filter((row) =>
        row.title.toLowerCase().includes(search.toLowerCase()),
      )
      if (url.searchParams.get("sortOrder") === "asc")
        rows = [...rows].reverse()
      const pageNumber = Number(url.searchParams.get("page"))
      return route.fulfill({
        json: {
          requests: rows.slice((pageNumber - 1) * 10, pageNumber * 10),
          total: rows.length,
          page: pageNumber,
          pageSize: 10,
          summary: {
            total: 12,
            pending: 6,
            inProgress: 0,
            completed: 6,
            cancelled: 0,
          },
        },
      })
    })
    await page.goto("/service-requests")
    await expect(page.locator("body")).toHaveAttribute(
      "data-portal-appearance",
      regressionAppearance,
    )
    await expect(
      page.getByRole("heading", { name: "Booked Requests", exact: true }),
    ).toBeVisible()
    await expect(page.getByText("Showing 1–10 of 12")).toBeVisible()
    const overview = page.getByRole("region", { name: "Your request overview" })
    const breakdown = overview.getByLabel("Open requests by status")
    const blocks = breakdown.locator("> div")
    await expect(blocks).toContainText(["50%", "0%", "0%"])
    await expect(overview.getByText("Concluded · 6 requests")).toBeVisible()
    await page.getByRole("button", { name: "Next page", exact: true }).click()
    await expect(page.getByText("Showing 11–12 of 12")).toBeVisible()
    await page
      .getByRole("combobox", { name: "Filter by request status" })
      .click()
    await page.getByRole("option", { name: "Pending", exact: true }).click()
    await expect(page.getByText("Showing 1–6 of 6")).toBeVisible()
    await page
      .getByRole("searchbox", { name: "Search service requests" })
      .fill("redesign 11")
    await expect(page.getByText("Showing 1–1 of 1")).toBeVisible()
    await expect(blocks).toContainText(["50%", "0%", "0%"])
    await page
      .getByRole("button", {
        name: "More actions for Web Development",
        exact: true,
      })
      .filter({ visible: true })
      .click()
    await page.getByRole("menuitem", { name: "View request" }).click()
    const dialog = page.getByRole("dialog")
    await expect(dialog).toContainText("Reach more customers")
    await expect(dialog).toContainText("Alex Santos")
    await expect(dialog).toContainText(
      "Department Manager makes the final assignment",
    )
    await expect(dialog).toContainText("25,000.00")
    await page.screenshot({
      path: testInfo.outputPath(`request-details-${width}.png`),
    })
    await dialog.getByRole("button", { name: "Close", exact: true }).click()
    await expect(dialog).toHaveCount(0)
    await page
      .getByRole("button", { name: "Clear filters", exact: true })
      .click()
    await page.getByRole("combobox", { name: "Sort service requests" }).click()
    await page
      .getByRole("option", { name: "Oldest first", exact: true })
      .click()
    await expect.poll(() => calls.at(-1)).toContain("sortOrder=asc")
    await expect(
      page
        .getByRole("row")
        .or(page.getByRole("listitem"))
        .filter({ hasText: "SR-20261030-12" })
        .getByRole("button", {
          name: "More actions for Web Development",
          exact: true,
        }),
    ).toBeVisible()
    await page.screenshot({
      path: testInfo.outputPath(`request-history-${width}.png`),
    })
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true)
    await page
      .getByRole("searchbox", { name: "Search service requests" })
      .fill("unmatched")
    await expect(
      page
        .getByText("No service requests match your search or filters.", {
          exact: true,
        })
        .filter({ visible: true }),
    ).toBeVisible()
    await expect(
      page.getByRole("link", { name: "New Service Request", exact: true }),
    ).toHaveAttribute("href", "/services")
  })
}

test("request history retries errors and shows the first-request empty state", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await session(page)
  let unavailable = true
  await page.route("**/api/client/service-requests?*", (route) => {
    return unavailable
      ? route.fulfill({
          status: 503,
          json: { error: "Requests temporarily unavailable" },
        })
      : route.fulfill({
          json: {
            requests: [],
            total: 0,
            page: 1,
            pageSize: 10,
            summary: {
              total: 0,
              pending: 0,
              inProgress: 0,
              completed: 0,
              cancelled: 0,
            },
          },
        })
  })
  await page.goto("/service-requests")
  const table = page.getByRole("table", { name: "Your service requests" })
  const failure = table.getByRole("alert")
  await expect(failure).toContainText("Requests temporarily unavailable")
  await expect(failure.locator("..")).toHaveCSS("min-height", "150px")
  const overview = page.getByRole("region", { name: "Your request overview" })
  const breakdown = overview.getByLabel("Open requests by status")
  await expect(overview.getByText("Request data unavailable")).toBeVisible()
  await expect(breakdown).toHaveCount(0)
  unavailable = false
  await page.getByRole("button", { name: "Try again", exact: true }).click()
  const emptyRow = table.getByRole("row").filter({
    hasText: "No service requests yet. Browse services to get started.",
  })
  await expect(
    table.getByText(
      "No service requests yet. Browse services to get started.",
      { exact: true },
    ),
  ).toBeVisible()
  await expect(emptyRow.getByRole("cell").locator("> div")).toHaveCSS(
    "min-height",
    "170px",
  )
  await expect(
    page.getByText("Showing 0–0 of 0", { exact: true }),
  ).toBeVisible()
  await expect(breakdown.locator("> div")).toContainText(["0%", "0%", "0%"])
  await expect(overview.getByText("Concluded · 0 requests")).toBeVisible()
  await expect(
    table.getByRole("columnheader", {
      name: "Service and package",
      exact: true,
    }),
  ).toBeVisible()
  await expect(
    page.getByRole("link", { name: "New Service Request", exact: true }),
  ).toHaveAttribute("href", "/services")
})

test("history renders the manager lifecycle statuses", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await session(page)
  const statuses = [
    "SUBMITTED",
    "UNDER_REVIEW",
    "UNDER_REVIEW",
    "ACTIVATED",
    "ACTIVATED",
    "ACTIVATED",
    "CANCELLED",
    "CONCLUDED",
  ] as const
  await page.route("**/api/client/service-requests?*", (route) =>
    route.fulfill({
      json: {
        requests: statuses.map((status, index) => ({
          ...request(index + 1),
          status,
        })),
        total: statuses.length,
        page: 1,
        pageSize: 10,
        summary: {
          total: 8,
          pending: 1,
          inProgress: 5,
          underConsultation: 2,
          activated: 3,
          completed: 1,
          cancelled: 1,
        },
      },
    }),
  )
  await page.goto("/dashboard")
  await page.getByRole("link", { name: "Booked Requests", exact: true }).click()
  await expect(
    page.getByRole("heading", { name: "Booked Requests", exact: true }),
  ).toBeVisible()
  const overview = page.getByRole("region", { name: "Your request overview" })
  const blocks = overview.getByLabel("Open requests by status").locator("> div")
  await expect(blocks).toContainText(["13%", "25%", "38%"])
  await expect(
    overview.getByText("Under Consultation", { exact: true }),
  ).toBeVisible()
  await expect(overview.getByText("Activated", { exact: true })).toBeVisible()
  const [pendingWidth, consultationWidth, activatedWidth] =
    await blocks.evaluateAll((items) =>
      items.map((item) => item.getBoundingClientRect().width),
    )
  expect(consultationWidth / pendingWidth).toBeCloseTo(2, 2)
  expect(activatedWidth / pendingWidth).toBeCloseTo(3, 2)
  await expect(overview.getByText("Concluded · 1 request")).toBeVisible()
  await expect(overview.getByText("Cancelled · 1 request")).toBeVisible()
  const table = page.getByRole("table")
  for (const label of [
    "Pending",
    "Under Consultation",
    "Activated",
    "Cancelled",
    "Concluded",
  ])
    await expect(table.getByText(label, { exact: true }).first()).toBeVisible()
})

for (const role of ["ADMIN", "STAFF", "SUPERADMIN"]) {
  test(`${role} cannot open client service requests or fetch their data`, async ({
    page,
  }) => {
    await session(page, role)
    const calls: string[] = []
    page.on("request", (request) => {
      if (request.url().includes("/api/client/")) calls.push(request.url())
    })
    await page.goto("/service-requests")
    await expect(page).toHaveURL(/\/module$/)
    await expect(
      page.getByRole("link", { name: "Booked Requests", exact: true }),
    ).toHaveCount(0)
    expect(calls).toEqual([])
    if (process.env.PG059_MODE === "mock" && role === "STAFF") {
      const added = await page
        .context()
        .browser()!
        .newContext({
          baseURL: new URL(page.url()).origin,
        })
      try {
        await verifyPg059Admission(await added.newPage())
      } finally {
        await added.close()
      }
    }
  })
}

test("request history refreshes explicitly and keeps details status aligned without polling", async ({
  page,
}) => {
  await session(page)
  let current = request(1)
  let reads = 0
  await page.route("**/api/client/service-requests?*", (route) => {
    reads++
    return route.fulfill({
      json: {
        requests: [current],
        total: 1,
        page: 1,
        pageSize: 10,
        summary: {
          total: 1,
          pending: current.status === "SUBMITTED" ? 1 : 0,
          inProgress: current.status === "UNDER_REVIEW" ? 1 : 0,
          completed: 0,
          cancelled: 0,
        },
      },
    })
  })
  await page.goto("/service-requests")
  await expect(page.getByText("Showing 1–1 of 1")).toBeVisible()
  const initialReads = reads
  await page.waitForTimeout(6_000)
  expect(reads).toBe(initialReads)
  current = { ...current, status: "UNDER_REVIEW" }
  await page
    .getByRole("button", {
      name: "More actions for Web Development",
      exact: true,
    })
    .filter({ visible: true })
    .click()
  await page.getByRole("menuitem", { name: "View request" }).click()
  await expect(page.getByRole("dialog")).toContainText("Under Consultation")
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Close", exact: true })
    .click()
  await expect(page.getByRole("dialog")).toHaveCount(0)
  await expect(
    page
      .getByRole("region", { name: "Request history" })
      .getByText("Under Consultation", { exact: true })
      .filter({ visible: true }),
  ).toBeVisible()
  await expect(page.getByRole("dialog")).toHaveCount(0)
  current = { ...current, status: "CONCLUDED" }
  await page.evaluate(() => window.dispatchEvent(new Event("online")))
  await expect(
    page
      .getByText("Concluded", { exact: true })
      .filter({ visible: true })
      .last(),
  ).toBeVisible()
  if (process.env.PG059_MODE === "mock") await verifyPg059Refresh(page)
})

test("cached dark appearance styles the account loader before hydration", async ({
  page,
}) => {
  await page.addInitScript(() => {
    sessionStorage.setItem("nexus.auth.token", "test-client")
    sessionStorage.setItem("nexus.portal.appearance", "dark")
  })
  await page.route("**/_next/static/**/*.js", (route) => route.abort())
  await page.goto("/service-requests", { waitUntil: "domcontentloaded" })
  const loader = page.locator('main[role="status"]')
  await expect(loader).toBeVisible()
  await expect(loader).toHaveText("Loading")
  await expect(loader).toHaveCSS("background-color", "rgb(16, 21, 33)")
})

test("appearance toggle shows unavailable cursor while saving and reload keeps dark loading screen", async ({
  page,
}) => {
  await session(page)
  let savedAppearance: "light" | "dark" = "light"
  let releasePatch: (() => void) | null = null
  let delayMe = false
  let releaseMe: (() => void) | null = null
  await page.route("**/api/client/service-requests?*", (route) =>
    route.fulfill({
      json: {
        requests: [],
        total: 0,
        page: 1,
        pageSize: 10,
        summary: {
          total: 0,
          pending: 0,
          inProgress: 0,
          completed: 0,
          cancelled: 0,
        },
      },
    }),
  )
  await page.route("**/api/auth/settings", async (route) => {
    if (route.request().method() === "PATCH") {
      const body = route.request().postDataJSON() as {
        appearance: "light" | "dark"
      }
      await new Promise<void>((resolve) => {
        releasePatch = resolve
      })
      savedAppearance = body.appearance
      return route.fulfill({ json: { appearance: savedAppearance } })
    }
    return route.fulfill({
      json: {
        preferences: { ...defaultPreferences, appearance: savedAppearance },
      },
    })
  })
  await page.route("**/api/auth/me", async (route) => {
    if (delayMe) {
      await new Promise<void>((resolve) => {
        releaseMe = resolve
      })
    }
    return route.fulfill({
      json: {
        user: {
          id: "client-a",
          email: "client@example.com",
          fullName: "Client A",
          role: "USER",
          isActive: true,
          permissions: ["dashboard:read", "profile:read"],
          createdAt: timestamp,
        },
      },
    })
  })

  await page.goto("/service-requests")
  const toggleDark = page.getByRole("button", {
    name: "Switch to dark mode",
    exact: true,
  })
  await expect(toggleDark).toBeEnabled()
  await toggleDark.click()

  const toggleLight = page.getByRole("button", {
    name: "Switch to light mode",
    exact: true,
  })
  await expect(toggleLight).toBeDisabled()
  await expect
    .poll(() =>
      toggleLight.evaluate((button) => getComputedStyle(button).cursor),
    )
    .toBe("not-allowed")
  releasePatch?.()
  await expect(toggleLight).toBeEnabled()

  delayMe = true
  const reloadPromise = page.reload()
  const loadingStatus = page.locator('main[role="status"]')
  await expect(loadingStatus).toBeVisible()
  await expect(loadingStatus).toHaveText("Loading")
  await expect(page.locator("body")).toHaveAttribute(
    "data-portal-appearance",
    "dark",
  )
  await expect(loadingStatus).toHaveCSS("background-color", "rgb(16, 21, 33)")
  releaseMe?.()
  await reloadPromise
  await expect(page.locator("body")).toHaveAttribute(
    "data-portal-appearance",
    "dark",
  )
})
