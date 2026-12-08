import { once } from "node:events"
import { createServer } from "node:http"
import { expect, test, type Locator, type Page } from "@playwright/test"
import type { ClientProjectSummary } from "../../src/features/projects/api/projects-api"
import { configureRegressionTest, restoreSession } from "../regression-support"

configureRegressionTest()

const path = "/projects"
const endpoint = "/api/projects"
const route = "**/api/projects"
const stamp = "2026-03-01T00:00:00.000Z"
const widths = [390, 559, 560, 561, 767, 768, 899, 900, 901, 1120, 1280, 1440]
const main = (page: Page) => page.getByRole("main", { name: "My projects" })
const table = (page: Page) =>
  main(page).getByRole("table", { name: "My projects" })
const search = (page: Page) =>
  main(page).getByRole("searchbox", { name: "Search projects" })
const refresh = (page: Page) =>
  page.evaluate(() => window.dispatchEvent(new Event("nexus:data-changed")))
const target = (url: string) => new URL(url).pathname === endpoint

function row(
  id: string,
  options: Partial<ClientProjectSummary> = {},
): ClientProjectSummary {
  return {
    id,
    name: "Project " + id,
    description: "PRIVATE owner description",
    status: "IN_PROGRESS",
    startDate: stamp,
    updatedAt: stamp,
    request: null,
    taskCount: 0,
    completedTasks: 0,
    deliverableCount: 0,
    ...options,
  }
}
const boundary = Array.from({ length: 21 }, (_, index) =>
  row("boundary-id-" + index, {
    name:
      "Boundary Project " +
      String(index + 1).padStart(2, "0") +
      (index === 0 ? " [literal]" : ""),
    updatedAt: new Date(
      Date.parse(stamp) - Math.max(0, index - 1) * 3600_000,
    ).toISOString(),
    status: index < 11 ? "IN_PROGRESS" : "COMPLETED",
  }),
)
async function setup(page: Page, rows = boundary) {
  await restoreSession(page, "USER")
  await page.route(route, (r) => r.fulfill({ json: rows }))
}
async function choose(page: Page, name: string, label: string) {
  await main(page).getByRole("combobox", { name }).click()
  await page.getByRole("option", { name: label, exact: true }).click()
}
async function tabTo(page: Page, locator: Locator) {
  for (let i = 0; i < 110; i++) {
    if (await locator.evaluate((node) => node === document.activeElement))
      return
    await page.keyboard.press("Tab")
  }
  await expect(locator).toBeFocused()
}
async function independent(
  actions: { label: string; run: () => Promise<void> }[],
) {
  const failures: unknown[] = []
  for (const { label, run } of actions) {
    try {
      await test.step(label, run)
      console.log("PG050 lane passed:", label)
    } catch (error) {
      console.error("PG050 lane failed:", label, error)
      failures.push(error)
    }
  }
  if (failures.length)
    throw new AggregateError(failures, "Independent PG-050 lanes failed")
}

test("PG-050-T018 renders exact projects, KPIs, progress and presentation", async ({
  page,
}) => {
  await setup(page, [
    row("zero"),
    row("fraction", {
      status: "ON_HOLD",
      taskCount: 3,
      completedTasks: 2,
      deliverableCount: 1,
      request: {
        id: "r1",
        referenceNumber: "PG050-R1",
        service: { name: "Web build" },
      },
    }),
    row("exact", {
      status: "COMPLETED",
      taskCount: 3,
      completedTasks: 3,
      deliverableCount: 2,
    }),
    row("defensive/id", {
      status: "CANCELLED",
      taskCount: 4,
      completedTasks: 5,
    }),
  ])
  let timeZone = "UTC"
  await page.route("**/api/auth/settings", (request) =>
    request.fulfill({
      json: {
        preferences: { timeZone, dateFormat: "YYYY-MM-DD", timeFormat: "24h" },
        sessions: [],
      },
    }),
  )
  await page.goto(path)
  const summary = main(page).getByRole("region", { name: "Project summary" })
  const kpis = async () => {
    for (const [label, value] of [
      ["Active projects", "2"],
      ["Completed", "1"],
      ["Shared deliverables", "3"],
    ]) {
      await expect
        .soft(
          summary
            .getByRole("article")
            .filter({
              has: page.getByRole("heading", { name: label, exact: true }),
            })
            .getByText(value, { exact: true }),
        )
        .toBeVisible()
    }
  }
  await kpis()
  for (const [id, percent] of [
    ["zero", "0"],
    ["fraction", "67"],
    ["exact", "100"],
    ["defensive/id", "100"],
  ]) {
    const current = table(page)
      .getByRole("row")
      .filter({
        has: page.getByRole("link", { name: "Project " + id, exact: true }),
      })
    await expect
      .soft(
        current.getByRole("progressbar", {
          name: "Project " + id + " progress",
        }),
      )
      .toHaveAttribute("aria-valuenow", percent)
    await expect
      .soft(current.getByText(percent + "%", { exact: true }))
      .toBeVisible()
    await expect
      .soft(current.locator("time"))
      .toHaveAttribute("datetime", stamp)
    await expect.soft(current.locator("time")).toHaveText("2026-03-01")
  }
  await expect
    .soft(
      table(page)
        .getByRole("row")
        .filter({
          has: page.getByRole("link", { name: "Project zero", exact: true }),
        })
        .getByText("Project", { exact: true }),
    )
    .toBeVisible()
  await expect
    .soft(table(page).getByText("zero", { exact: true }))
    .toBeVisible()
  await expect
    .soft(table(page).getByText("1 deliverable", { exact: true }))
    .toBeVisible()
  await expect
    .soft(table(page).getByText("2 deliverables", { exact: true }))
    .toBeVisible()
  await expect.soft(table(page)).not.toContainText("PRIVATE owner description")
  await expect
    .soft(table(page).getByRole("link", { name: "View Project defensive/id" }))
    .toHaveAttribute("href", "/projects/defensive%2Fid")
  await choose(page, "Filter projects by status", "Completed")
  await expect(
    table(page).getByRole("link", { name: "Project exact", exact: true }),
  ).toBeVisible()
  await kpis()
  timeZone = "America/Los_Angeles"
  await page.reload()
  await expect(table(page).locator("time").first()).toHaveText("2026-02-28")
})

test("PG-050-T019 preserves local search, page and tie boundaries", async ({
  page,
}) => {
  const business: string[] = []
  page.on("request", (request) => {
    if (target(request.url()))
      business.push(request.method() + " " + new URL(request.url()).search)
  })
  await setup(page)
  await page.goto(path)
  const footer = main(page).getByRole("status")
  await expect(footer).toContainText("Showing 1–10 of 21")
  await main(page).getByRole("button", { name: "Page 2", exact: true }).click()
  await expect(footer).toContainText("Showing 11–20 of 21")
  await main(page).getByRole("button", { name: "Page 3", exact: true }).click()
  await expect(footer).toContainText("Showing 21–21 of 21")
  await expect(search(page)).toHaveAttribute("maxlength", "100")
  await search(page).fill("  [LITERAL]  ")
  await expect(
    main(page).getByRole("status", { name: "Loading your projects" }),
  ).toBeVisible()
  await expect(footer).toContainText("Showing 1–1 of 1")
  await search(page).fill("boundary-id-0")
  await expect(footer).toContainText("Showing 0–0 of 0")
  await search(page).fill("")
  await expect(footer).toContainText("Showing 1–10 of 21")
  await expect(
    table(page)
      .getByRole("link", { name: /^Boundary Project / })
      .first(),
  ).toHaveText("Boundary Project 01 [literal]")
  await choose(page, "Sort projects", "Least recently updated")
  await expect(footer).toContainText("Showing 1–10 of 21")
  await main(page).getByRole("button", { name: "Page 2", exact: true }).click()
  await expect(footer).toContainText("Showing 11–20 of 21")
  await expect(
    table(page)
      .getByRole("link", { name: /^Boundary Project / })
      .last(),
  ).toHaveText("Boundary Project 01 [literal]")
  await main(page).getByRole("button", { name: "Page 3", exact: true }).click()
  await expect(footer).toContainText("Showing 21–21 of 21")
  await expect(
    table(page)
      .getByRole("link", { name: /^Boundary Project / })
      .first(),
  ).toHaveText("Boundary Project 02")
  await search(page).fill("")
  await search(page).pressSequentially("x".repeat(101))
  await expect(search(page)).toHaveValue("x".repeat(100))
  const summary = main(page).getByRole("region", { name: "Project summary" })
  const metrics = async () => {
    for (const [label, count] of [
      ["Active projects", "11"],
      ["Completed", "10"],
      ["Shared deliverables", "0"],
    ]) {
      await expect(
        summary
          .getByRole("article")
          .filter({
            has: page.getByRole("heading", { name: label, exact: true }),
          })
          .getByText(count, { exact: true }),
      ).toBeVisible()
    }
  }
  await metrics()
  await choose(page, "Filter projects by status", "Active")
  await metrics()
  await expect(
    table(page).getByText("No projects match your search or filters.", {
      exact: true,
    }),
  ).toBeVisible()
  const emptyHeaders = [
    "Project",
    "Service and deliverables",
    "Progress",
    "Status",
    "Last updated",
    "Actions",
  ]
  for (const width of [1440, 1280, 768, 390]) {
    const height = width === 390 ? 844 : 900
    await page.setViewportSize({ width, height })
    await expect(
      table(page).getByText("No projects match your search or filters.", {
        exact: true,
      }),
    ).toBeVisible()
    for (const name of emptyHeaders) {
      await expect(
        table(page).getByRole("columnheader", { name, exact: true }),
      ).toBeVisible()
    }
    console.log("PG050 current filtered-empty table", width, height)
  }
  await search(page).fill("")
  await choose(page, "Filter projects by status", "All Statuses")
  for (const [size, range] of [
    [10, "1–10 of 10"],
    [11, "1–10 of 11"],
    [20, "1–10 of 20"],
  ] as const) {
    await page.route(
      route,
      (handler) => handler.fulfill({ json: boundary.slice(0, size) }),
      { times: 1 },
    )
    await refresh(page)
    await expect(footer).toContainText("Showing " + range)
  }
  await page.route(route, (handler) => handler.fulfill({ json: [] }), {
    times: 1,
  })
  await refresh(page)
  for (const width of [1440, 1280, 768, 390]) {
    const height = width === 390 ? 844 : 900
    await page.setViewportSize({ width, height })
    await expect(
      table(page).getByText(
        "No projects yet. Activated services will appear here.",
        { exact: true },
      ),
    ).toBeVisible()
    for (const name of emptyHeaders) {
      await expect(
        table(page).getByRole("columnheader", { name, exact: true }),
      ).toBeVisible()
    }
    console.log("PG050 current true-empty table", width, height)
  }
  expect(business.length).toBeGreaterThan(0)
  expect(business.every((request) => request === "GET ")).toBe(true)
})

test("PG-050-T020 observes pending, errors and reachable retries", async ({
  page,
}) => {
  await restoreSession(page, "USER")
  let respond: (() => void) | undefined
  let phase: "error" | "success" | "empty" | "transport" = "error"
  const hold = () =>
    new Promise<void>((resolve) => {
      respond = resolve
    })
  await page.route(route, async (r) => {
    const current = phase
    await hold()
    if (current === "transport") return r.abort("failed")
    await r.fulfill(
      current === "error"
        ? { status: 500, json: { error: "PG050 scoped error" } }
        : { json: current === "empty" ? [] : [row("replacement")] },
    )
  })
  const retry = main(page).getByRole("button", { name: "Try again" })
  await page.goto(path)
  try {
    await expect.poll(() => !!respond).toBe(true)
    await expect(
      main(page).getByRole("status", { name: "Loading your projects" }),
    ).toBeVisible()
    await expect(retry).toHaveCount(0)
    respond?.()
    await expect(
      main(page).getByText("PG050 scoped error", { exact: true }),
    ).toBeVisible()
    respond = undefined
    phase = "transport"
    await retry.click()
    await expect.poll(() => !!respond).toBe(true)
    await expect(retry).toHaveCount(0)
    respond?.()
    await expect(retry).toBeVisible()
    await expect(
      main(page).getByText(
        "Can't reach the server. Check your connection and try again.",
        { exact: true },
      ),
    ).toBeVisible()
    respond = undefined
    phase = "success"
    await retry.click()
    await expect.poll(() => !!respond).toBe(true)
    respond?.()
    await expect(
      table(page).getByText("Project replacement", { exact: true }),
    ).toBeVisible()
    await expect(
      main(page).getByText("PG050 scoped error", { exact: true }),
    ).toHaveCount(0)
    respond = undefined
    phase = "error"
    await refresh(page)
    await expect.poll(() => !!respond).toBe(true)
    respond?.()
    await expect(
      table(page).getByText("Project replacement", { exact: true }),
    ).toBeVisible()
    await expect(retry).toHaveCount(0)
    await expect(
      main(page)
        .getByRole("region", { name: "Project summary" })
        .getByText("Data unavailable"),
    ).toHaveCount(3)
    respond = undefined
    phase = "empty"
    await refresh(page)
    await expect.poll(() => !!respond).toBe(true)
    respond?.()
    await expect(table(page).getByText(/No projects yet/)).toBeVisible()
    respond = undefined
    phase = "error"
    await refresh(page)
    await expect.poll(() => !!respond).toBe(true)
    respond?.()
    await expect(retry).toBeVisible()
  } finally {
    respond?.()
  }
})

test("PG-050-T021 observes actual request cancellation on supersession and unmount", async ({
  page,
}) => {
  test.setTimeout(90000)
  await setup(page, [row("current")])
  await page.addInitScript(() => {
    const nativeFetch = window.fetch.bind(window)
    window.fetch = (input, init) => {
      if (
        new URL(
          input instanceof Request ? input.url : input.toString(),
          location.href,
        ).pathname === "/api/projects"
      ) {
        init?.signal?.addEventListener(
          "abort",
          () => {
            sessionStorage.setItem("pg050-abort", "yes")
          },
          { once: true },
        )
      }
      return nativeFetch(input, init)
    }
  })
  const held = createServer((request, response) => {
    if (request.url === "/replacement") {
      response.writeHead(200, { "content-type": "application/json" })
      response.end(JSON.stringify([row("replacement")]))
    }
  })
  held.listen(0, "127.0.0.1")
  await once(held, "listening")
  const address = held.address()
  if (
    !address ||
    typeof address === "string" ||
    address.address !== "127.0.0.1"
  )
    throw new Error("Expected owned HTTP listener")
  try {
    await independent(
      ["supersede", "unmount"].map((operation) => ({
        label: operation,
        run: async () => {
          await page.goto(path)
          await expect(
            table(page).getByText("Project current", { exact: true }),
          ).toBeVisible()
          await page.evaluate(() => sessionStorage.removeItem("pg050-abort"))
          const arrived = once(held, "request", {
            signal: AbortSignal.timeout(10000),
          })
          await page.route(
            route,
            (handler) =>
              handler.continue({
                url: `http://127.0.0.1:${address.port}/held`,
              }),
            { times: 1 },
          )
          await refresh(page)
          await arrived
          const failed = page.waitForEvent("requestfailed", {
            predicate: (request) =>
              target(request.url()) || request.url().endsWith("/held"),
          })
          if (operation === "supersede") {
            const receipt = once(held, "request", {
              signal: AbortSignal.timeout(10000),
            })
            await page.route(
              route,
              (handler) =>
                handler.continue({
                  url: `http://127.0.0.1:${address.port}/replacement`,
                }),
              { times: 1 },
            )
            const replacement = page.waitForResponse(
              (response) =>
                (target(response.url()) ||
                  response.url() ===
                    `http://127.0.0.1:${address.port}/replacement`) &&
                response.ok(),
              { timeout: 10000 },
            )
            await refresh(page)
            const [request] = await receipt
            expect(request.url).toBe("/replacement")
            await replacement
            await expect(
              table(page).getByText("Project replacement", { exact: true }),
            ).toBeVisible()
          } else {
            await main(page)
              .getByRole("link", { name: "New Service Request" })
              .click()
            await expect(page).toHaveURL(/\/services$/)
          }
          expect((await failed).failure()?.errorText).toMatch(/abort|cancel/i)
          await expect
            .poll(() =>
              page.evaluate(() => sessionStorage.getItem("pg050-abort")),
            )
            .toBe("yes")
        },
      })),
    )
  } finally {
    held.closeAllConnections()
    await new Promise<void>((resolve, reject) =>
      held.close((error) => (error ? reject(error) : resolve())),
    )
  }
})

test("PG-050-T022 proves obsolete delivery independently of stale rejection", async ({
  page,
}) => {
  await setup(page, [row("original")])
  await page.addInitScript(() => {
    const nativeFetch = window.fetch.bind(window)
    window.fetch = (input, init) => {
      if (
        new URL(
          input instanceof Request ? input.url : input.toString(),
          location.href,
        ).pathname !== "/api/projects" ||
        sessionStorage.getItem("pg050-observe-next") !== "yes"
      )
        return nativeFetch(input, init)
      sessionStorage.removeItem("pg050-observe-next")
      return nativeFetch(input, { ...init, signal: undefined }).then(
        (response) => {
          const json = response.json.bind(response)
          response.json = async () => {
            const body = await json()
            sessionStorage.setItem("pg050-consumed", JSON.stringify(body))
            return body
          }
          return response
        },
      )
    }
  })
  await page.goto(path)
  await expect(
    table(page).getByText("Project original", { exact: true }),
  ).toBeVisible()
  for (const reject of [false, true]) {
    let release!: () => void
    const wait = new Promise<void>((resolve) => {
      release = resolve
    })
    let seen = false
    const obsolete = "obsolete-" + String(reject)
    const current = "current-" + String(reject)
    await page.route(route, (r) =>
      r.fulfill({ json: [row(current, { deliverableCount: 2 })] }),
    )
    await page.route(
      route,
      async (r) => {
        seen = true
        await wait
        if (reject) await r.abort("failed")
        else await r.fulfill({ json: [row(obsolete, { deliverableCount: 9 })] })
      },
      { times: 1 },
    )
    await page.evaluate(() =>
      sessionStorage.setItem("pg050-observe-next", "yes"),
    )
    try {
      await refresh(page)
      await expect.poll(() => seen).toBe(true)
      await refresh(page)
      await expect(
        table(page).getByText("Project " + current, { exact: true }),
      ).toBeVisible()
      const settled = reject
        ? page.waitForEvent("requestfailed", {
            predicate: (request) => target(request.url()),
          })
        : page.waitForEvent("requestfinished", {
            predicate: (request) => target(request.url()),
          })
      release()
      await settled
      if (!reject)
        await expect
          .poll(() =>
            page.evaluate(() => sessionStorage.getItem("pg050-consumed")),
          )
          .toContain(obsolete)
      await expect(
        table(page).getByText("Project " + obsolete, { exact: true }),
      ).toHaveCount(0)
      await expect(
        table(page).getByText("Project " + current, { exact: true }),
      ).toBeVisible()
      await expect(
        table(page).getByText("2 deliverables", { exact: true }),
      ).toBeVisible()
      await expect(
        main(page)
          .getByRole("region", { name: "Project summary" })
          .getByRole("article")
          .filter({ hasText: "Shared deliverables" })
          .getByText("2", { exact: true }),
      ).toBeVisible()
    } finally {
      release()
    }
  }
})

test("PG-050-T023 tears down protected account state", async ({ page }) => {
  test.setTimeout(60000)
  let accessToken = "test-session"
  await restoreSession(page, "USER", { accessToken: () => accessToken })
  await page.route(route, (request) =>
    request.fulfill({ json: [row("owner-A")] }),
  )
  await page.goto(path)
  await expect(
    table(page).getByText("Project owner-A", { exact: true }),
  ).toBeVisible()
  await page.route("**/api/auth/logout", (request) => {
    expect(request.request().method()).toBe("POST")
    expect(request.request().headers().authorization).toBe(
      "Bearer test-session",
    )
    return request.fulfill({ status: 204 })
  })
  await page.route("**/api/**", (handler) => {
    const request = handler.request()
    if (request.headers().authorization) return handler.fallback()
    console.log(
      "PG050 cleared session request",
      request.method(),
      new URL(request.url()).pathname,
    )
    return handler.fulfill({
      status: 401,
      json: { error: "Authentication required" },
    })
  })
  const logout = page.waitForResponse(
    (response) => new URL(response.url()).pathname === "/api/auth/logout",
    { timeout: 10000 },
  )
  await page.getByRole("button", { name: "Account menu" }).click()
  await page.getByRole("menuitem", { name: "Log out" }).click()
  expect((await logout).status()).toBe(204)
  await expect(page).toHaveURL(/\/login/, { timeout: 15000 })
  await expect(page.getByText("Project owner-A", { exact: true })).toHaveCount(
    0,
  )
  await expect
    .poll(() => page.evaluate(() => sessionStorage.getItem("nexus.auth.token")))
    .toBeNull()
  let bearer: string | undefined
  await page.route(route, (request) => {
    bearer = request.request().headers().authorization
    return request.fulfill({ json: [row("owner-B")] })
  })
  const ownerB = {
    id: "pg050-owner-B",
    email: "owner-b@example.invalid",
    fullName: "Synthetic owner B",
    role: "USER",
  }
  await page.route("**/api/auth/me", (request) => {
    expect(request.request().headers().authorization).toBe(
      "Bearer pg050-owner-B",
    )
    return request.fulfill({ json: { user: ownerB } })
  })
  await page.route("**/api/auth/login", async (request) => {
    const data = request.request().postDataJSON() as { email: string }
    expect(data.email).toBe("owner-b@example.invalid")
    accessToken = "pg050-owner-B"
    await request.fulfill({
      json: {
        token: "pg050-owner-B",
        refreshToken: "pg050-refresh-B",
        user: ownerB,
        expiresIn: 900,
      },
    })
  })
  await page
    .getByLabel("Email address", { exact: true })
    .fill("owner-b@example.invalid")
  await page
    .getByLabel("Password", { exact: true })
    .fill("Synthetic-Password-2026!")
  await page.getByRole("button", { name: /sign in|log in/i }).click()
  await expect
    .poll(() => page.evaluate(() => sessionStorage.getItem("nexus.auth.token")))
    .toBe("pg050-owner-B")
  await page.goto(path)
  await expect(
    table(page).getByText("Project owner-B", { exact: true }),
  ).toBeVisible()
  await expect(
    table(page).getByText("Project owner-A", { exact: true }),
  ).toHaveCount(0)
  expect(bearer).toBe("Bearer pg050-owner-B")
  await expect
    .poll(() =>
      page.evaluate(() =>
        Object.keys(localStorage).filter((key) => /token/i.test(key)),
      ),
    )
    .toEqual([])
  await page.route("**/api/auth/me", (request) =>
    request.fulfill({
      status: 401,
      json: { error: "Invalid or expired session" },
    }),
  )
  await page.evaluate(() =>
    window.dispatchEvent(new Event("nexus:account-updated")),
  )
  await expect(page).toHaveURL(/\/login/)
  await expect(page.getByText("Project owner-B", { exact: true })).toHaveCount(
    0,
  )
})

test("PG-050-T024 opens and dismisses visible selectors by keyboard", async ({
  page,
}) => {
  test.setTimeout(210000)
  await setup(page)
  await independent(
    widths.flatMap((width) =>
      ["status", "sort"].map((kind) => ({
        label: `${width}px ${kind}`,
        run: async () => {
          await page.setViewportSize({ width, height: 900 })
          await page.goto(path)
          await tabTo(page, search(page))
          const trigger = main(page).getByRole("combobox", {
            name:
              kind === "status" ? "Filter projects by status" : "Sort projects",
          })
          await tabTo(page, trigger)
          await page.keyboard.press("Enter")
          const option = page.getByRole("option", {
            name: kind === "status" ? "Active" : "Least recently updated",
            exact: true,
          })
          await expect(option).toBeVisible()
          await page.keyboard.press("Escape")
          await expect(option).toHaveCount(0)
          await expect(trigger).toBeFocused()
          await page.keyboard.press("Enter")
          await expect(
            page.getByRole("option", {
              name:
                kind === "status" ? "All Statuses" : "Most recently updated",
              exact: true,
            }),
          ).toBeFocused()
          await page.keyboard.press("ArrowDown")
          await expect(option).toBeFocused()
          await page.keyboard.press("Enter")
          await expect(trigger).toHaveText(
            kind === "status" ? "Active" : "Least recently updated",
          )
          if (kind === "status") {
            await expect(main(page).getByRole("status")).toContainText(
              "Showing 1–10 of 11",
            )
          } else {
            await expect(
              table(page)
                .getByRole("link", { name: /^Boundary Project / })
                .first(),
            ).toHaveText("Boundary Project 21")
          }
        },
      })),
    ),
  )
})

test("PG-050-T025 measures responsive layout and keyboard operability independently", async ({
  page,
}) => {
  test.setTimeout(300000)
  await setup(page)
  const writes: string[] = []
  page.on("request", (request) => {
    if (
      /^\/api\/projects(?:\/|$)/.test(new URL(request.url()).pathname) &&
      request.method() !== "GET"
    )
      writes.push(request.method())
  })
  await page.route("**/api/projects/boundary-id-0", (request) =>
    request.fulfill({
      status: 404,
      json: { error: "Synthetic detail boundary" },
    }),
  )
  await independent(
    widths.flatMap((width) => [
      {
        label: `${width}px table geometry and title`,
        run: async () => {
          await page.setViewportSize({ width, height: 900 })
          await page.goto(path)
          const region = main(page).getByRole("region", {
            name: "My projects",
            exact: true,
          })
          const geometry = await region.evaluate((node) => ({
            viewport: innerWidth,
            body: document.body.scrollWidth,
            doc: document.documentElement.scrollWidth,
            client: node.clientWidth,
            scroll: node.scrollWidth,
            table: node.querySelector("table")?.getBoundingClientRect().width,
          }))
          console.log(JSON.stringify({ width, geometry }))
          expect.soft(geometry.viewport).toBe(width)
          expect.soft(geometry.body).toBeLessThanOrEqual(width)
          expect.soft(geometry.doc).toBeLessThanOrEqual(width)
          expect.soft(geometry.table).toBeGreaterThanOrEqual(1120)
          const columns = await main(page)
            .getByRole("region", { name: "Project summary" })
            .evaluate(
              (node) =>
                getComputedStyle(node).gridTemplateColumns.split(" ").length,
            )
          expect.soft(columns).toBe(width < 560 ? 1 : width < 900 ? 2 : 3)
          if (geometry.client < 1120)
            expect.soft(geometry.scroll).toBeGreaterThan(geometry.client)
          await tabTo(page, region)
          if (geometry.scroll > geometry.client) {
            await page.keyboard.press("ArrowRight")
            await expect
              .poll(() => region.evaluate((node) => node.scrollLeft))
              .toBeGreaterThan(0)
          }
          const title = table(page).getByRole("link", {
            name: "Boundary Project 01 [literal]",
            exact: true,
          })
          await tabTo(page, title)
          await page.keyboard.press("Enter")
          await expect(page).toHaveURL(/\/projects\/boundary-id-0$/)
        },
      },
      ...["View", "Pagination", "Service"].map((action) => ({
        label: `${width}px ${action}`,
        run: async () => {
          await page.setViewportSize({ width, height: 900 })
          await page.goto(path)
          if (action === "Pagination") {
            const target = main(page).getByRole("button", {
              name: "Page 2",
              exact: true,
            })
            await tabTo(page, target)
            await page.keyboard.press("Enter")
            await expect(main(page).getByRole("status")).toContainText(
              "Showing 11–20 of 21",
            )
            return
          }
          const target =
            action === "View"
              ? table(page).getByRole("link", {
                  name: "View Boundary Project 01 [literal]",
                  exact: true,
                })
              : main(page).getByRole("link", {
                  name: "New Service Request",
                  exact: true,
                })
          await tabTo(page, target)
          await page.keyboard.press("Enter")
          await expect(page).toHaveURL(
            action === "View" ? /\/projects\/boundary-id-0$/ : /\/services$/,
          )
        },
      })),
    ]),
  )
  expect(writes).toEqual([])
})
