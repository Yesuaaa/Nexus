import { expect, test, type Page } from "@playwright/test"
import { once } from "node:events"
import { createServer } from "node:http"
import { accountFor, restoreSession } from "../regression-support"

const path = "/request-inbox/overview"
const readPath = "**/api/request-inbox/overview"
const department = { id: "pg058-a", name: "Design QA" }
const createdAt = "2026-11-12T00:30:00.000Z"
const baseRow = {
  id: "m01",
  referenceNumber: null,
  title: "Synthetic overview request",
  status: "SUBMITTED",
  acceptedDepartmentId: null,
  acceptedAt: null,
  packageName: null,
  expectedTimeline: "",
  preferredSpecialistName: null,
  createdAt,
  updatedAt: createdAt,
  service: { id: "pg058-service", name: "Synthetic Design" },
  client: {
    fullName: "Synthetic client",
    email: "synthetic@example.test",
    contactNumber: null,
  },
  projectGoals: "Exact synthetic detail",
}
const rows = [
  baseRow,
  {
    ...baseRow,
    id: "m02",
    referenceNumber: "123456789012345",
    service: { id: "pg058-two", name: "Synthetic Two" },
  },
  {
    ...baseRow,
    id: "m03",
    referenceNumber: "1234567890123456",
    status: "UNDER_REVIEW",
    service: { id: "pg058-three", name: "Synthetic Three" },
  },
  {
    ...baseRow,
    id: "m04",
    status: "ACTIVATED",
    service: { id: "pg058-four", name: "Synthetic Four" },
  },
  {
    ...baseRow,
    id: "m05",
    status: "CONCLUDED",
    service: { id: "pg058-five", name: "Synthetic Five" },
  },
]
const overview = {
  department,
  total: 10,
  statusCounts: {
    SUBMITTED: 3,
    UNDER_REVIEW: 1,
    ACTIVATED: 1,
    CONCLUDED: 1,
    AWAITING_CLIENT_INFO: 1,
    READY_FOR_QUOTATION: 1,
    CLOSED: 1,
    CANCELLED: 1,
  },
  recentRequests: rows,
}

async function head(page: Page) {
  await restoreSession(page, "STAFF", { account: { headOf: department } })
  await page.route(readPath, (route) => route.fulfill({ json: overview }))
}

const overviewMain = (page: Page) =>
  page.getByRole("main", { name: "Request overview" })

test("PG-058-T001 portal admission", async ({ browser }) => {
  const lanes = [
    ["V001", "STAFF", true, path],
    ["V002", "STAFF", false, "/module"],
    ["V003", "USER", false, "/dashboard"],
    ["V004", "ADMIN", true, "/module"],
    ["V005", "SUPERADMIN", true, "/module"],
    ["V006", null, false, "/login"],
  ] as const
  for (const [variant, role, headOf, finalPath] of lanes) {
    await test.step(variant, async () => {
      const page = await browser.newPage()
      try {
        if (role)
          await restoreSession(page, role, {
            account: { headOf: headOf ? department : null },
          })
        let reads = 0
        await page.route(readPath, (route) => {
          ++reads
          return route.fulfill({ json: overview })
        })
        await page.goto(path)
        await expect.soft(page).toHaveURL((url) => url.pathname === finalPath)
        if (variant === "V001")
          await expect.soft(overviewMain(page)).toBeVisible()
        else expect.soft(reads).toBe(0)
      } finally {
        await page.context().close()
      }
    })
  }
  await test.step("V089 A005", async () => {
    const page = await browser.newPage()
    try {
      await head(page)
      let changed = false
      await page.route("**/api/auth/me", (route) =>
        route.fulfill({
          json: {
            user: accountFor("STAFF", { headOf: changed ? null : department }),
          },
        }),
      )
      await page.goto(path)
      await expect(overviewMain(page)).toBeVisible()
      changed = true
      const laterReads: string[] = []
      page.on("request", (request) => {
        if (new URL(request.url()).pathname === "/api/request-inbox/overview")
          laterReads.push(request.url())
      })
      await page.evaluate(() =>
        window.dispatchEvent(new Event("nexus:account-updated")),
      )
      await expect(page).toHaveURL(/\/module$/)
      await expect(overviewMain(page)).toHaveCount(0)
      expect(laterReads).toEqual([])
    } finally {
      await page.context().close()
    }
  })
})

test("PG-058-T011 exact recent row and date projection", async ({
  browser,
}) => {
  for (const [zone, day] of [
    ["UTC", "2026-11-12"],
    ["America/Los_Angeles", "2026-11-11"],
  ]) {
    await test.step(`V042–V045 ${zone}`, async () => {
      const page = await browser.newPage()
      try {
        await head(page)
        await page.route("**/api/auth/settings", (route) =>
          route.fulfill({
            json: {
              sessions: [],
              preferences: {
                timeZone: zone,
                dateFormat: "YYYY-MM-DD",
                timeFormat: "24h",
                appearance: "light",
                workflowNotifications: true,
              },
            },
          }),
        )
        await page.goto(path)
        const table = overviewMain(page).getByRole("table", {
          name: "Recent requests",
        })
        const recent = table
          .getByRole("row")
          .filter({ has: page.getByRole("cell") })
        await expect(recent).toHaveCount(5)
        await expect(
          recent
            .getByRole("cell")
            .and(table.locator("td:first-child"))
            .locator("div:first-child"),
        ).toHaveText(rows.map(({ service }) => service.name))
        await expect(recent.nth(0)).toContainText("m01")
        await expect(recent.nth(1)).toContainText("123456789012345")
        await expect(recent.nth(2)).toContainText("123456789012…")
        for (const [index, label] of [
          "Pending",
          "Pending",
          "Under Review",
          "Activated",
          "Concluded",
        ].entries()) {
          await expect(
            recent.nth(index).getByText(label, { exact: true }),
          ).toBeVisible()
        }
        await expect(recent.first().locator("time")).toHaveAttribute(
          "datetime",
          createdAt,
        )
        await expect(recent.first().locator("time")).toHaveText(day)
        await expect(
          overviewMain(page).getByText("Showing 5 of 10 requests"),
        ).toBeVisible()
      } finally {
        await page.context().close()
      }
    })
  }
})

test("PG-058-T012 named links activate with keyboard", async ({ page }) => {
  await head(page)
  await page.route("**/api/request-inbox?*", (route) =>
    route.fulfill({
      json: {
        department,
        serviceRequests: [baseRow],
        total: 1,
        page: 1,
        pageSize: 10,
      },
    }),
  )
  await page.route("**/api/request-inbox/m01", (route) =>
    route.fulfill({ json: { serviceRequest: baseRow } }),
  )
  for (const [variant, name, query, filter] of [
    ["V046", "View pending requests", "?view=pending", "Pending"],
    [
      "V047",
      "View requests under review",
      "?view=under-review",
      "Under Review",
    ],
    ["V048", "View active requests", "?view=activated", "Activated"],
    ["V049", "View all requests", "", ""],
    ["V050", "Open inbox", "", ""],
    ["V051", "Review pending requests", "?view=pending", "Pending"],
    ["V052", "View all requests", "", ""],
    ["V053", "View Synthetic Design request", "?request=m01", ""],
  ]) {
    await test.step(variant, async () => {
      await page.goto(path)
      const links = overviewMain(page).getByRole("link", { name, exact: true })
      const link = variant === "V052" ? links.last() : links.first()
      await expect(link).toBeVisible()
      await expect(link).toHaveAttribute("href", `/request-inbox${query}`)
      for (let index = 0; index < 100; index++) {
        await page.keyboard.press("Tab")
        if (await link.evaluate((node) => node === document.activeElement))
          break
      }
      await expect(link).toBeFocused()
      const destination = page.waitForRequest(
        (request) => new URL(request.url()).pathname === "/api/request-inbox",
      )
      await page.keyboard.press("Enter")
      await expect(page).toHaveURL(
        (url) => url.pathname === "/request-inbox" && url.search === query,
      )
      const submitted = new URL((await destination).url()).searchParams
      const expected = new URLSearchParams(query)
      expect(submitted.get("view") ?? "all").toBe(expected.get("view") ?? "all")
      if (variant === "V053") expect(submitted.get("search")).toBe("m01")
      else await expect(page.getByText("Exact synthetic detail")).toHaveCount(0)
      if (filter)
        await expect(
          page.getByRole("combobox", { name: "Filter requests" }),
        ).toHaveText(filter)
      if (variant === "V053")
        await expect(page.getByText("Exact synthetic detail")).toBeVisible()
    })
  }
})

test("PG-058-T015 delivered obsolete overview cannot replace a newer response", async ({
  page,
}) => {
  // This case runs three independent browser lanes on a cold Next dev server.
  test.setTimeout(60_000)
  await head(page)
  await page.addInitScript(() => {
    const original = window.fetch.bind(window)
    let first = true
    window.fetch = async (input, init) => {
      const href =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.href
            : input.url
      if (
        new URL(href, location.href).pathname !==
          "/api/request-inbox/overview" ||
        !first
      )
        return original(input, init)
      first = false
      const response = original(input, {
        ...init,
        signal: undefined,
        headers: { ...init?.headers, "x-pg058-obsolete": "1" },
      })
      const result = await response
      await result.clone().json()
      document.documentElement.dataset.pg058Delivered = "true"
      return result
    }
  })
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  let held = false
  await page.route(readPath, async (route) => {
    if (route.request().headers()["x-pg058-obsolete"]) {
      held = true
      await gate
      await route.fulfill({ json: overview })
    } else {
      await route.fulfill({
        json: {
          department: { id: "new", name: "Current QA" },
          total: 0,
          statusCounts: {},
          recentRequests: [],
        },
      })
    }
  })
  try {
    await page.goto(path)
    await expect.poll(() => held).toBe(true)
    await page.evaluate(() =>
      window.dispatchEvent(new Event("nexus:data-changed")),
    )
    await expect(
      overviewMain(page).getByText("Current QA Department"),
    ).toBeVisible()
    release()
    await expect(page.locator("html")).toHaveAttribute(
      "data-pg058-delivered",
      "true",
    )
    await expect(
      overviewMain(page).getByText("Current QA Department"),
    ).toBeVisible()
    await expect(
      overviewMain(page).getByText("Design QA Department"),
    ).toHaveCount(0)
  } finally {
    release()
  }
  await test.step("V069 and V071 A068 A071 transport abort and teardown", async () => {
    const transport = await page.context().newPage()
    let started = false
    const endpoint = createServer((request, response) => {
      if (request.url !== "/api/request-inbox/overview") {
        response.writeHead(404).end()
      } else if (!started) {
        started = true
      } else {
        response.writeHead(200, { "Content-Type": "application/json" }).end(
          JSON.stringify({
            ...overview,
            department: { id: "current", name: "Fresh transport QA" },
          }),
        )
      }
    })
    endpoint.listen(31876, "127.0.0.1")
    await once(endpoint, "listening")
    try {
      const cdp = await transport.context().newCDPSession(transport)
      await cdp.send("Network.enable")
      const ids = new Set<string>()
      const failures: {
        requestId: string
        canceled?: boolean
        errorText: string
      }[] = []
      cdp.on("Network.requestWillBeSent", (event) => {
        if (
          new URL(event.request.url).pathname === "/api/request-inbox/overview"
        )
          ids.add(event.requestId)
      })
      cdp.on("Network.loadingFailed", (event) => {
        if (ids.has(event.requestId)) failures.push(event)
      })
      await head(transport)
      await transport.route(readPath, (route) => route.continue())
      await transport.goto(path)
      await expect.poll(() => started).toBe(true)
      await transport.evaluate(() =>
        window.dispatchEvent(new Event("nexus:data-changed")),
      )
      await expect(
        overviewMain(transport).getByText("Fresh transport QA Department"),
      ).toBeVisible()
      await expect
        .configure({ soft: true })
        .poll(() =>
          failures.some(
            ({ canceled, errorText }) =>
              canceled || /abort|cancel/i.test(errorText),
          ),
        )
        .toBe(true)
      console.log(
        JSON.stringify({ variant: "V069", requests: [...ids], failures }),
      )
      await transport.goto("/module", { waitUntil: "domcontentloaded" })
      await expect(overviewMain(transport)).toHaveCount(0)
      console.log(JSON.stringify({ variant: "V071", overviewUnmounted: true }))
    } finally {
      await transport.close()
      endpoint.closeAllConnections()
      await new Promise<void>((resolve) => endpoint.close(() => resolve()))
    }
  })
  await test.step("V072 A071 A072 replacement actor does not inherit overview", async () => {
    const context = await page
      .context()
      .browser()!
      .newContext({ baseURL: new URL(page.url()).origin })
    try {
      const exchanged = await context.newPage()
      await head(exchanged)
      // Requests already in flight during sign-out may have no token.
      // Keep this isolated account exchange lane independent of the shared
      // fixture's fixed authenticated-session assertion.
      await exchanged.route("**/api/**", (route) =>
        route.fulfill({
          status: 503,
          json: { error: "Synthetic ancillary service unavailable" },
        }),
      )
      let replacement = false
      await exchanged.route("**/api/auth/me", (route) =>
        !route.request().headers().authorization
          ? route.fulfill({
              status: 401,
              json: { error: "Authentication required" },
            })
          : route.fulfill({
              json: {
                user: accountFor("STAFF", {
                  id: replacement ? "new-head" : "initial-head",
                  headOf: department,
                }),
              },
            }),
      )
      await exchanged.route(readPath, (route) =>
        route.fulfill({
          json: replacement
            ? {
                department: { id: "b", name: "Replacement QA" },
                total: 0,
                statusCounts: {},
                recentRequests: [],
              }
            : overview,
        }),
      )
      await exchanged.goto(path)
      await expect(
        overviewMain(exchanged).getByText("Design QA Department"),
      ).toBeVisible()
      await exchanged.route("**/api/auth/logout", (route) =>
        route.fulfill({ status: 204 }),
      )
      await exchanged.getByRole("button", { name: "Account menu" }).click()
      await exchanged.getByRole("menuitem", { name: "Log out" }).click()
      await expect(exchanged).toHaveURL(/\/internal\/login$/)
      await expect(overviewMain(exchanged)).toHaveCount(0)
      replacement = true
      await exchanged.evaluate(() =>
        sessionStorage.setItem("nexus.auth.token", "pg058-replacement-session"),
      )
      await exchanged.goto(path)
      await expect(
        overviewMain(exchanged).getByText("Replacement QA Department"),
      ).toBeVisible()
      await expect(
        overviewMain(exchanged).getByText("Design QA Department"),
      ).toHaveCount(0)
      await expect(overviewMain(exchanged).getByRole("table")).toHaveCount(0)
    } finally {
      await context.close()
    }
  })
})
