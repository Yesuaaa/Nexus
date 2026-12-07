import { expect, test, type Page, type Route } from "@playwright/test"
import { createServer } from "node:http"
import { once } from "node:events"
import {
  accountFor,
  configureRegressionTest,
  restoreSession,
} from "../regression-support"

configureRegressionTest()
const routeFor = (id: string) =>
  "/project-management/departments/" + id + "/projects"
const metadata = "**/api/departments/project-management-directory"
const list = "**/api/project-workspace/directory?**"
const drawer = "**/api/project-workspace/admin/departments/*/workspaces/*"
const table = (page: Page) =>
  page.getByRole("table", { name: "Department project workspaces" })
const trigger = (page: Page) =>
  table(page).getByRole("button", {
    name: "More actions for Alpha",
    exact: true,
  })
const dialog = (page: Page) => page.getByRole("dialog")
const stamp = "2026-01-15T00:00:00.000Z"
const longProjectName =
  "Synthetic design project with a long project name that wraps within the workspace details"
function row(name: string, id = "shared") {
  return {
    rowId: "group:" + id,
    id,
    kind: "group",
    name,
    clientName: "Synthetic Client",
    departmentNames: [name === "Beta" ? "Marketing" : "Design"],
    statuses: ["PLANNED"],
    projectCount: 1,
    progress: { completed: 1, total: 2 },
    updatedAt: stamp,
    canManage: false,
    canRename: false,
  }
}
function result(
  query: URLSearchParams,
  names: string[] = [query.get("departmentId") === "b" ? "Beta" : "Alpha"],
  total = names.length,
  hasWorkspaces = true,
) {
  return {
    rows: names.map((name, index) =>
      row(name, index ? "extra-" + index : "shared"),
    ),
    page: Number(query.get("page") ?? 1),
    total,
    pageSize: 10,
    totalPages: Math.ceil(total / 10),
    hasWorkspaces,
  }
}
const department = (id: string) => ({
  id,
  name: id === "a" ? "Design" : "Marketing",
  memberCount: 1,
  projectCount: 1,
  head: null,
  color: "blue",
  code: id.toUpperCase(),
  description: null,
  headId: null,
  teamCount: 0,
  serviceCount: 0,
  createdAt: stamp,
  updatedAt: stamp,
})
const detail = (name = "Alpha") => ({
  id: "shared",
  identity: "group:shared",
  kind: "group",
  name,
  structure: "MULTI_WORKSTREAM",
  department: department(name === "Beta" ? "b" : "a"),
  clients: [],
  statuses: ["PLANNED"],
  projectCount: 1,
  unplannedProjectCount: 0,
  progress: { completed: 1, total: 2 },
  teamMembers: [],
  projects: [
    {
      id: "long-project",
      name: longProjectName,
      description:
        "A synthetic long description used to observe layout and keyboard traversal in the selected department workspace.",
      status: "PLANNED",
      client: { id: "client", fullName: "Synthetic Client" },
      department: { id: "a", name: "Design" },
      workspace: { id: "shared", name },
      leads: [],
      team: [],
      startDate: null,
      taskDueDates: [],
      tasks: { total: 2, completed: 1, incomplete: 1 },
      progress: { completed: 1, total: 2 },
    },
  ],
  activity: [],
})
const params = (request: Route) => new URL(request.request().url()).searchParams
async function setup(page: Page) {
  await restoreSession(page, "SUPERADMIN")
  await page.route(metadata, (r) =>
    r.fulfill({ json: { departments: [department("a"), department("b")] } }),
  )
  await page.route(list, (r) => r.fulfill({ json: result(params(r)) }))
  await page.route(drawer, (r) => r.fulfill({ json: detail() }))
}
async function open(page: Page, name = "Alpha") {
  await table(page)
    .getByRole("button", { name: "More actions for " + name, exact: true })
    .click()
  await page
    .getByRole("menuitem", { name: "View details", exact: true })
    .click()
}
async function marketing(page: Page) {
  await page.getByRole("link", { name: "Management", exact: true }).click()
  await page
    .getByRole("button", { name: "Actions for Marketing", exact: true })
    .click()
  await page
    .getByRole("menuitem", { name: "View Workspaces", exact: true })
    .click()
}
async function tabTo(
  page: Page,
  target: ReturnType<typeof trigger>,
  key = "Tab",
  limit = 60,
) {
  await expect(target).toBeVisible({ timeout: 5000 })
  for (let i = 0; i < limit; i++) {
    if (await target.evaluate((el) => el === document.activeElement)) return
    await page.keyboard.press(key)
  }
  await expect(target).toBeFocused()
}

test("PG-048-T018 independent frontend admission", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(120000)
  for (const [role, target] of [
    ["USER", "/dashboard"],
    ["STAFF", "/module"],
    ["ADMIN", "/module"],
    ["SUPERADMIN", "/projects"],
  ] as const) {
    const context = await browser.newContext({ baseURL })
    try {
      const page = await context.newPage()
      const reads: string[] = []
      page.on("request", (r) => {
        if (
          /\/api\/(project-workspace\/directory|departments\/project-management-directory)/.test(
            r.url(),
          )
        )
          reads.push(r.url())
      })
      if (role === "SUPERADMIN") await setup(page)
      else await restoreSession(page, role)
      await page.goto(routeFor("a"))
      await expect
        .soft(page)
        .toHaveURL(new RegExp(target + "$"), { timeout: 12000 })
      if (role !== "SUPERADMIN") expect.soft(reads).toEqual([])
    } finally {
      await context.close()
    }
  }
  for (const grant of [
    "modules:access-all",
    "organization:read-all",
    "departments:read",
  ]) {
    const context = await browser.newContext({ baseURL })
    try {
      const page = await context.newPage()
      await restoreSession(page, "SUPERADMIN", {
        account: {
          permissions: accountFor("SUPERADMIN").permissions.filter(
            (permission) => permission !== grant,
          ),
        },
      })
      await page.goto(routeFor("a"))
      await expect.soft(page).toHaveURL(/\/module$/, { timeout: 10000 })
    } finally {
      await context.close()
    }
  }
  const head = await browser.newContext({ baseURL })
  try {
    const page = await head.newPage()
    const reads: string[] = []
    page.on("request", (request) => {
      const path = new URL(request.url()).pathname
      if (
        path === "/api/project-workspace/directory" ||
        path === "/api/departments/project-management-directory"
      )
        reads.push(path)
    })
    await restoreSession(page, "STAFF", {
      account: { departmentId: "a", headOf: { id: "a", name: "Design" } },
    })
    await page.goto(routeFor("a"))
    await expect.soft(page).toHaveURL(/\/module$/)
    expect.soft(reads).toEqual([])
  } finally {
    await head.close()
  }
  const anonymous = await browser.newContext({ baseURL })
  try {
    const page = await anonymous.newPage()
    await page.goto(routeFor("a"))
    await expect.soft(page).toHaveURL(/\/login(?:\?|$)/)
  } finally {
    await anonymous.close()
  }
  const expired = await browser.newContext({ baseURL })
  try {
    const page = await expired.newPage()
    await setup(page)
    await page.goto(routeFor("a"))
    await expect(trigger(page)).toBeVisible()
    await page.route("**/api/auth/me", (r) =>
      r.fulfill({ status: 401, json: { error: "Invalid or expired session" } }),
    )
    await page.route("**/api/auth/refresh", (r) =>
      r.fulfill({ status: 401, json: { error: "Invalid or expired session" } }),
    )
    await page.evaluate(() =>
      window.dispatchEvent(new Event("nexus:account-updated")),
    )
    await expect.soft(page).toHaveURL(/\/internal\/login(?:\?|$)/)
  } finally {
    await expired.close()
  }
})

test("PG-048-T019 canonical path scope", async ({ page }) => {
  await setup(page)
  const pending = page.waitForRequest((r) =>
    r.url().includes("/api/project-workspace/directory?"),
  )
  await page.goto(routeFor("%61") + "?departmentId=b&sort=most-active")
  expect(new URL((await pending).url()).searchParams.get("departmentId")).toBe(
    "a",
  )
  await expect(page).not.toHaveURL(/[?&](departmentId|sort)=/)
  await expect(table(page).getByText("Alpha", { exact: true })).toBeVisible()
  await page.goto(routeFor("unknown"))
  await expect(
    page.getByText("Department not found.", { exact: true }),
  ).toBeVisible()
  await page.goto("/project-management/departments/projects")
  await expect(table(page)).toHaveCount(0)
})

test("PG-048-T020 controlled search, filter, view, sort and paging", async ({
  page,
}) => {
  await setup(page)
  const seen: URLSearchParams[] = []
  await page.route(list, (r) => {
    seen.push(params(r))
    return r.fulfill({ json: result(params(r), ["Alpha"], 12) })
  })
  await page.goto(routeFor("a") + "?page=2")
  await page
    .getByRole("searchbox", { name: "Search workspaces" })
    .fill("  Alpha  ")
  await expect
    .poll(() =>
      seen.some((q) => q.get("search") === "Alpha" && q.get("page") === "1"),
    )
    .toBe(true)
  const main = page.getByRole("main", { name: "Department project workspaces" })
  const secondPage = main
    .getByRole("navigation", { name: "Workspace pages" })
    .getByRole("button", { name: "Page 2", exact: true })
  await secondPage.click()
  await expect(page).toHaveURL(/page=2/)
  await main
    .getByRole("combobox", { name: "Filter workspaces by status" })
    .click()
  await page.getByRole("option", { name: "Planned", exact: true }).click()
  await expect
    .poll(() =>
      seen.some((q) => q.get("status") === "PLANNED" && q.get("page") === "1"),
    )
    .toBe(true)
  await secondPage.click()
  await expect(page).toHaveURL(/page=2/)
  await main.getByRole("button", { name: "All", exact: true }).click()
  await expect
    .poll(() =>
      seen.some(
        (q) =>
          q.get("view") === "all" && !q.get("status") && q.get("page") === "1",
      ),
    )
    .toBe(true)
  await secondPage.click()
  await expect(page).toHaveURL(/page=2/)
  await main.getByRole("combobox", { name: "Sort workspaces" }).click()
  await page
    .getByRole("option", { name: "Most projects first", exact: true })
    .click()
  await expect
    .poll(() =>
      seen.some((q) => q.get("sort") === "projects" && q.get("page") === "1"),
    )
    .toBe(true)
  await main
    .getByRole("navigation", { name: "Workspace pages" })
    .getByRole("button", { name: "Page 2", exact: true })
    .click()
  await expect
    .poll(() =>
      seen.some((q) => q.get("sort") === "projects" && q.get("page") === "2"),
    )
    .toBe(true)
  await expect(
    main.getByRole("button", { name: /create|edit|cancel/i }),
  ).toHaveCount(0)
  await trigger(page).click()
  await expect(
    page.getByRole("menuitem", { name: "View details", exact: true }),
  ).toBeVisible()
})

test("PG-048-T021 independent list, metadata and empty recovery lanes", async ({
  page,
}) => {
  test.setTimeout(90000)
  await setup(page)
  let fail = true
  let releaseLoading!: () => void
  const loadingGate = new Promise<void>((resolve) => {
    releaseLoading = resolve
  })
  await page.route(list, async (r) => {
    await loadingGate
    return fail
      ? r.fulfill({ status: 500, json: { error: "Synthetic list failure" } })
      : r.fulfill({ json: result(params(r), ["Alpha"], 12) })
  })
  try {
    await page.goto(routeFor("a"))
    await expect(table(page)).toHaveAttribute("aria-busy", "true")
  } finally {
    releaseLoading()
  }
  await expect(page.getByText("Synthetic list failure")).toBeVisible()
  fail = false
  const listRetry = page.waitForResponse((r) => {
    const url = new URL(r.url())
    return (
      url.pathname === "/api/project-workspace/directory" &&
      url.searchParams.get("departmentId") === "a" &&
      r.status() === 200
    )
  })
  await page.getByRole("button", { name: "Try again", exact: true }).click()
  await listRetry
  await expect(trigger(page)).toBeVisible()
  const clamped = page.waitForResponse((r) => {
    const url = new URL(r.url())
    return (
      url.pathname === "/api/project-workspace/directory" &&
      url.searchParams.get("page") === "2"
    )
  })
  await page.goto(routeFor("a") + "?page=3")
  await expect(page).toHaveURL(/page=2/)
  await clamped
  await expect(trigger(page)).toBeVisible()
  let metadataFailure = true
  await page.route(metadata, (r) =>
    metadataFailure
      ? r.fulfill({
          status: 500,
          json: { error: "Synthetic metadata failure" },
        })
      : r.fulfill({
          json: { departments: [department("a"), department("b")] },
        }),
  )
  await page.reload()
  await expect(page.getByText("Synthetic metadata failure")).toBeVisible()
  metadataFailure = false
  const metadataRetry = page.waitForResponse(
    (r) =>
      new URL(r.url()).pathname ===
        "/api/departments/project-management-directory" && r.status() === 200,
  )
  await page.getByRole("button", { name: "Retry department list" }).click()
  await metadataRetry
  await expect(
    page.getByText("Design Department", { exact: true }),
  ).toBeVisible()
  for (const [query, hasWorkspaces, message] of [
    ["", false, "No project workspaces yet"],
    ["?view=archive", true, "Archive is empty"],
    ["?search=missing", true, "No workspaces match these filters"],
  ] as const) {
    const empty = (r: Route) =>
      r.fulfill({ json: result(params(r), [], 0, hasWorkspaces) })
    await page.route(list, empty)
    await page.goto(routeFor("a") + query)
    await expect.soft(page.getByText(message, { exact: true })).toBeVisible()
    await page.unroute(list, empty)
  }
  await page.route(list, (r) =>
    r.fulfill({ json: result(params(r), [], 0, false) }),
  )
  await page.goto(routeFor("a") + "?page=3")
  await expect(page).not.toHaveURL(/page=/)
})

test("PG-048-T022 test-only obsolete fetch settlement is independent of transport cancellation", async ({
  page,
}) => {
  test.setTimeout(90000)
  await setup(page)
  await page.addInitScript(() => {
    const realFetch = window.fetch.bind(window)
    window.fetch = (input, init) => {
      const inputUrl =
        typeof input === "string" || input instanceof URL
          ? input.toString()
          : input.url
      const url = new URL(inputUrl, location.href)
      if (url.pathname.endsWith("/directory")) {
        if (url.searchParams.get("search")?.startsWith("abort")) {
          init?.signal?.addEventListener(
            "abort",
            () =>
              document.documentElement.setAttribute(
                "data-pg048-aborted",
                "true",
              ),
            { once: true },
          )
        }
        if (
          ["deliver", "deliver-department"].includes(
            url.searchParams.get("search") ?? "",
          )
        ) {
          return realFetch(input, { ...init, signal: undefined }).then(
            (response) => {
              const readJson = response.json.bind(response)
              response.json = async () => {
                const body = await readJson()
                document.documentElement.setAttribute(
                  "data-pg048-delivered",
                  "true",
                )
                return body
              }
              return response
            },
          )
        }
      }
      return realFetch(input, init)
    }
  })
  for (const old of ["abort", "deliver", "abort-department"]) {
    const abort = old.startsWith("abort")
    let release!: () => void
    const hold = new Promise<void>((resolve) => {
      release = resolve
    })
    let accepted = false
    const server = createServer((_req, res) => {
      accepted = true
      void hold.then(() => {
        if (!res.destroyed) res.end()
      })
    })
    if (abort) {
      console.log(
        "PG048 mock abort preflight: own ephemeral 127.0.0.1 HTTP fixture; no datasource",
      )
      server.listen(0, "127.0.0.1")
      await once(server, "listening")
    }
    await page.route(list, async (r) => {
      if (params(r).get("search") !== old) return r.fallback()
      if (abort) {
        const address = server.address()
        if (!address || typeof address === "string")
          throw new Error("Missing owned abort fixture address")
        await r.continue({ url: "http://127.0.0.1:" + address.port + "/held" })
        return
      }
      await hold
      await r.fulfill({ json: result(params(r), ["Obsolete marker"]) })
    })
    try {
      await page.goto(routeFor("a"))
      const field = page.getByRole("searchbox", { name: "Search workspaces" })
      const matches = (raw: string) => {
        const url = new URL(raw)
        return (
          url.pathname === "/api/project-workspace/directory" &&
          url.searchParams.get("search") === old
        )
      }
      const requested = page.waitForRequest((r) => matches(r.url()), {
        timeout: 8000,
      })
      await field.fill(old)
      await requested
      if (abort) await expect.poll(() => accepted).toBe(true)
      const completion = abort
        ? page.waitForEvent("requestfailed", {
            predicate: (r) => matches(r.url()) || r.url().endsWith("/held"),
            timeout: 5000,
          })
        : page.waitForResponse((r) => matches(r.url()), {
            timeout: 12000,
          })
      if (old === "abort-department") {
        await marketing(page)
        await expect(
          table(page).getByText("Beta", { exact: true }),
        ).toBeVisible()
      } else {
        const current = page.waitForResponse((r) => {
          const url = new URL(r.url())
          return (
            url.pathname === "/api/project-workspace/directory" &&
            url.searchParams.get("search") === "current"
          )
        })
        await field.fill("current")
        await current
        await expect(
          table(page).getByText("Alpha", { exact: true }),
        ).toBeVisible()
      }
      if (old === "deliver") release()
      const event = await completion
      if ("body" in event) {
        expect((await event.body()).toString()).toContain("Obsolete marker")
        await expect(page.locator("html")).toHaveAttribute(
          "data-pg048-delivered",
          "true",
        )
      } else
        await expect(page.locator("html")).toHaveAttribute(
          "data-pg048-aborted",
          "true",
        )
      await expect(
        table(page).getByText("Obsolete marker", { exact: true }),
      ).toHaveCount(0)
    } catch (error) {
      expect.soft(false, old + " lane: " + String(error)).toBe(true)
    } finally {
      release()
      if (server.listening) {
        server.closeAllConnections()
        await new Promise<void>((resolve) => {
          server.close(() => resolve())
        })
      }
    }
  }
  let releaseA!: () => void
  const heldA = new Promise<void>((resolve) => {
    releaseA = resolve
  })
  let rejectB = true
  await page.route(list, async (route) => {
    const query = params(route)
    if (query.get("search") === "deliver-department") {
      await heldA
      return route.fulfill({ json: result(query, ["Obsolete department A"]) })
    }
    if (query.get("departmentId") === "b" && rejectB) {
      return route.fulfill({
        status: 500,
        json: { error: "Synthetic B failure" },
      })
    }
    return route.fallback()
  })
  try {
    const oldA = (raw: string) => {
      const url = new URL(raw)
      return (
        url.pathname === "/api/project-workspace/directory" &&
        url.searchParams.get("search") === "deliver-department"
      )
    }
    const requested = page.waitForRequest((r) => oldA(r.url()))
    await page.goto(routeFor("a") + "?search=deliver-department")
    await requested
    await marketing(page)
    await expect(page.getByText("Synthetic B failure")).toBeVisible()
    rejectB = false
    await page.getByRole("button", { name: "Try again", exact: true }).click()
    await expect(table(page).getByText("Beta", { exact: true })).toBeVisible()
    const delivery = page.waitForResponse((r) => oldA(r.url()))
    releaseA()
    expect((await (await delivery).body()).toString()).toContain(
      "Obsolete department A",
    )
    await expect(page.locator("html")).toHaveAttribute(
      "data-pg048-delivered",
      "true",
    )
    await expect(table(page).getByText("Obsolete department A")).toHaveCount(0)
    await expect(table(page).getByText("Beta", { exact: true })).toBeVisible()
    await expect(
      page.getByText("Marketing Department", { exact: true }),
    ).toBeVisible()
  } finally {
    releaseA()
  }
  await page.goto(routeFor("a"))
  await expect(table(page).getByText("Alpha", { exact: true })).toBeVisible()
  let releaseRevoked!: () => void
  const heldRevoked = new Promise<void>((resolve) => {
    releaseRevoked = resolve
  })
  await page.route(list, async (r) => {
    if (params(r).get("departmentId") !== "b") return r.fallback()
    await heldRevoked
    await r
      .fulfill({ status: 401, json: { error: "Synthetic session revoked" } })
      .catch(() => {})
  })
  try {
    const initiated = page.waitForRequest((r) => {
      const url = new URL(r.url())
      return (
        url.pathname === "/api/project-workspace/directory" &&
        url.searchParams.get("departmentId") === "b"
      )
    })
    await marketing(page)
    await initiated
    console.log(
      "PG048 interim C003 characterization",
      JSON.stringify({
        alphaVisible: await table(page)
          .getByText("Alpha", { exact: true })
          .isVisible(),
        betaVisible: await table(page)
          .getByText("Beta", { exact: true })
          .isVisible(),
        marketingHeaderVisible: await page
          .getByText("Marketing Department", { exact: true })
          .isVisible(),
      }),
    )
    for (const endpoint of ["me", "refresh"])
      await page.route("**/api/auth/" + endpoint, (r) =>
        r.fulfill({
          status: 401,
          json: { error: "Synthetic session revoked" },
        }),
      )
    await page.evaluate(() =>
      window.dispatchEvent(new Event("nexus:account-updated")),
    )
    await expect(page).toHaveURL(/\/internal\/login(?:\?|$)/)
    await expect(table(page)).toHaveCount(0)
  } finally {
    releaseRevoked()
  }
})

test("PG-048-T023 drawer error retry and summary reopen", async ({ page }) => {
  test.setTimeout(90000)
  await setup(page)
  let fail = true
  await page.route(drawer, (r) =>
    fail
      ? r.fulfill({ status: 500, json: { error: "Synthetic drawer failure" } })
      : r.fulfill({ json: detail() }),
  )
  await page.goto(routeFor("a"))
  await open(page)
  await expect(dialog(page).getByText("Synthetic drawer failure")).toBeVisible()
  fail = false
  await dialog(page)
    .getByRole("button", { name: /try again|retry/i })
    .click()
  await expect(
    dialog(page).getByRole("heading", { name: "Alpha", exact: true }),
  ).toBeVisible()
  await dialog(page)
    .getByRole("button", { name: "Close project workspace details" })
    .click()
  await expect(dialog(page)).toHaveCount(0)
  await open(page)
  await expect(
    dialog(page).getByText("Workspace summary", { exact: true }),
  ).toBeVisible()
  await dialog(page)
    .getByRole("button", { name: "Close project workspace details" })
    .click()
  await expect(dialog(page)).toHaveCount(0)
  await page.addInitScript(() => {
    const original = window.fetch.bind(window)
    window.fetch = (input, init) => {
      const value =
        typeof input === "string" || input instanceof URL
          ? input.toString()
          : input.url
      if (value.includes("/admin/departments/a/workspaces/"))
        init?.signal?.addEventListener(
          "abort",
          () =>
            document.documentElement.setAttribute(
              "data-drawer-aborted",
              "true",
            ),
          { once: true },
        )
      return original(input, init)
    }
  })
  let connected = false
  const socket = createServer(() => {
    connected = true
  })
  console.log(
    "PG048 drawer transport preflight: owned ephemeral 127.0.0.1 HTTP fixture",
  )
  socket.listen(0, "127.0.0.1")
  await once(socket, "listening")
  const abortFixture = async (r: Route) => {
    if (!r.request().url().endsWith("group%3Ashared")) return r.fallback()
    const address = socket.address()
    if (!address || typeof address === "string")
      throw new Error("Missing owned drawer abort fixture")
    await r.continue({
      url: "http://127.0.0.1:" + address.port + "/held-drawer",
    })
  }
  const identityRows = (r: Route) =>
    r.fulfill({
      json: result(params(r), ["Alpha", "Abort alternate workspace"]),
    })
  const alternateDetail = (r: Route) =>
    r.request().url().endsWith("group%3Aextra-1")
      ? r.fulfill({
          json: {
            ...detail("Abort alternate workspace"),
            identity: "group:extra-1",
          },
        })
      : r.fallback()
  try {
    await page.route(list, identityRows)
    await page.route(drawer, abortFixture)
    await page.route(drawer, alternateDetail)
    for (const current of ["Abort alternate workspace", "Marketing"]) {
      connected = false
      await page.goto(routeFor("a"))
      await open(page)
      await expect.poll(() => connected).toBe(true)
      const cancelled = page.waitForEvent("requestfailed", {
        predicate: (request) =>
          request.url().includes("/departments/a/workspaces/") ||
          request.url().endsWith("/held-drawer"),
        timeout: 5000,
      })
      await dialog(page)
        .getByRole("button", { name: "Close project workspace details" })
        .click()
      await cancelled
      await expect(page.locator("html")).toHaveAttribute(
        "data-drawer-aborted",
        "true",
      )
      if (current === "Marketing") {
        await page.unroute(list, identityRows)
        await marketing(page)
        await expect(
          table(page).getByText("Beta", { exact: true }),
        ).toBeVisible()
      } else {
        await open(page, current)
        await expect(
          dialog(page).getByRole("heading", { name: current, exact: true }),
        ).toBeVisible()
      }
      console.log("PG048 drawer observed transport abort", current)
    }
  } catch (error) {
    expect.soft(false, "Drawer abort lane: " + String(error)).toBe(true)
  } finally {
    await page.unroute(list, identityRows)
    await page.unroute(drawer, alternateDetail)
    await page.unroute(drawer, abortFixture)
    socket.closeAllConnections()
    await new Promise<void>((resolve) => {
      socket.close(() => resolve())
    })
  }
  await page.addInitScript(() => {
    const nativeFetch = window.fetch.bind(window)
    window.fetch = (input, init) => {
      const value =
        typeof input === "string" || input instanceof URL
          ? input.toString()
          : input.url
      if (value.includes("/admin/departments/a/workspaces/")) {
        return nativeFetch(input, { ...init, signal: undefined }).then(
          (response) => {
            const read = response.json.bind(response)
            response.json = async () => {
              const value = await read()
              document.documentElement.setAttribute(
                "data-drawer-delivered",
                "true",
              )
              return value
            }
            return response
          },
        )
      }
      return nativeFetch(input, init)
    }
  })
  let release!: () => void
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  let failB = true
  await page.route(drawer, async (r) => {
    const isOld = r.request().url().includes("/departments/a/")
    if (isOld) await held
    else if (failB)
      return r.fulfill({
        status: 500,
        json: { error: "Synthetic B drawer failure" },
      })
    await r.fulfill({ json: detail(isOld ? "Obsolete drawer" : "Beta") })
  })
  await page.goto(routeFor("a"))
  const pending = page.waitForRequest((r) =>
    r.url().includes("/departments/a/workspaces/"),
  )
  await open(page)
  await pending
  try {
    // Close the existing detail first, then use Next's Management link and
    // department row action to preserve the current browser document.
    await dialog(page)
      .getByRole("button", { name: "Close project workspace details" })
      .click()
    await marketing(page)
    await expect(table(page).getByText("Beta", { exact: true })).toBeVisible()
    await open(page, "Beta")
    await expect(
      dialog(page).getByText("Synthetic B drawer failure"),
    ).toBeVisible()
    failB = false
    await dialog(page)
      .getByRole("button", { name: /try again|retry/i })
      .click()
    await expect(
      dialog(page).getByRole("heading", { name: "Beta", exact: true }),
    ).toBeVisible()
    const response = page.waitForResponse((r) =>
      r.url().includes("/departments/a/workspaces/"),
    )
    release()
    expect((await (await response).body()).toString()).toContain(
      "Obsolete drawer",
    )
    await expect(page.locator("html")).toHaveAttribute(
      "data-drawer-delivered",
      "true",
    )
    await expect(
      dialog(page).getByRole("heading", { name: "Beta", exact: true }),
    ).toBeVisible()
    await expect(dialog(page).getByText("Obsolete drawer")).toHaveCount(0)
  } finally {
    release()
  }
  await page.route(list, (r) =>
    r.fulfill({ json: result(params(r), ["Alpha", "Second workspace"]) }),
  )
  let releaseIdentity!: () => void
  const heldIdentity = new Promise<void>((resolve) => {
    releaseIdentity = resolve
  })
  await page.route(drawer, async (r) => {
    const identity = decodeURIComponent(
      new URL(r.request().url()).pathname.split("/").at(-1) ?? "",
    )
    if (identity === "group:shared") {
      await heldIdentity
      return r.fulfill({ json: detail("Obsolete identity") })
    }
    return r.fulfill({
      json: {
        ...detail("Second workspace"),
        id: "extra-1",
        identity: "group:extra-1",
      },
    })
  })
  try {
    await page.goto(routeFor("a"))
    await open(page)
    await dialog(page)
      .getByRole("button", { name: "Close project workspace details" })
      .click()
    await open(page, "Second workspace")
    await expect(
      dialog(page).getByRole("heading", {
        name: "Second workspace",
        exact: true,
      }),
    ).toBeVisible()
    const obsolete = page.waitForResponse((r) =>
      r.url().includes("/departments/a/workspaces/group%3Ashared"),
    )
    releaseIdentity()
    expect((await (await obsolete).body()).toString()).toContain(
      "Obsolete identity",
    )
    await expect(page.locator("html")).toHaveAttribute(
      "data-drawer-delivered",
      "true",
    )
    await expect(
      dialog(page).getByRole("heading", {
        name: "Second workspace",
        exact: true,
      }),
    ).toBeVisible()
    await expect(dialog(page).getByText("Obsolete identity")).toHaveCount(0)
  } finally {
    releaseIdentity()
  }
})

test("PG-048-T024 scoped cross-tab refresh", async ({ page, context }) => {
  await setup(page)
  const requested: string[] = []
  const writes: string[] = []
  page.on("request", (r) => {
    if (
      new URL(r.url()).pathname.startsWith("/api/project-workspace") &&
      r.method() !== "GET"
    )
      writes.push(r.method())
  })
  await page.route(list, (r) => {
    requested.push(params(r).get("departmentId") ?? "")
    return r.fallback()
  })
  await page.goto(routeFor("a"))
  await expect(trigger(page)).toBeVisible()
  const baseline = requested.length
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        window.dispatchEvent(new Event("project-workspace-list-changed"))
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      }),
  )
  expect(requested).toHaveLength(baseline)
  const tab = await context.newPage()
  try {
    await tab.goto(new URL("/login", page.url()).href)
    const read = page.waitForRequest((r) =>
      r.url().includes("/api/project-workspace/directory?"),
    )
    await tab.evaluate(() =>
      localStorage.setItem("nexus.project-workspace-list-changed", "pg048"),
    )
    expect(new URL((await read).url()).searchParams.get("departmentId")).toBe(
      "a",
    )
    await expect.poll(() => requested.length).toBe(baseline + 1)
    expect(writes).toEqual([])
  } finally {
    await tab.close()
  }
})

const layouts = [390, 559, 560, 561, 767, 768, 1440]
  .map((viewport) => ({ viewport, container: 0 }))
  .concat([899, 900, 901].map((container) => ({ viewport: 1440, container })))

async function measure(page: Page, layout: (typeof layouts)[number]) {
  await page.setViewportSize({ width: layout.viewport, height: 900 })
  const bounds = await table(page).evaluate((el, width) => {
    let container: HTMLElement | null = el
    while (
      container &&
      !getComputedStyle(container).containerType.includes("size")
    )
      container = container.parentElement
    if (!container)
      throw new Error("Workspace table container could not be measured")
    if (width) {
      container.style.boxSizing = "content-box"
      container.style.width = width + "px"
    }
    const styles = getComputedStyle(container)
    return {
      viewport: innerWidth,
      container:
        container.clientWidth -
        parseFloat(styles.paddingLeft) -
        parseFloat(styles.paddingRight),
    }
  }, layout.container)
  expect.soft(bounds.viewport).toBe(layout.viewport)
  if (layout.container) expect.soft(bounds.container).toBe(layout.container)
  console.log("PG048 layout", JSON.stringify(bounds))
}

test("PG-048-T025 visible keyboard row menu at all measured layouts", async ({
  page,
}) => {
  test.setTimeout(240000)
  await setup(page)
  for (const layout of layouts) {
    for (const gesture of ["Enter", "Space", "ArrowDown", "Escape"]) {
      await page.goto(routeFor("a"))
      await expect(trigger(page)).toBeVisible()
      await measure(page, layout)
      await tabTo(page, trigger(page))
      await page.keyboard.press(gesture === "Escape" ? "Enter" : gesture)
      const menu = page.getByRole("menu", { name: "Actions for Alpha" })
      const item = menu.getByRole("menuitem", { name: "View details" })
      try {
        await expect(menu).toBeVisible({ timeout: 750 })
        await expect(item).toBeVisible({ timeout: 750 })
      } catch {
        const mounted = await page
          .locator('[role="menu"][aria-label="Actions for Alpha"]')
          .evaluateAll((elements) =>
            elements.map((element) => {
              const style = getComputedStyle(element)
              const { x, y, width, height } = element.getBoundingClientRect()
              return {
                display: style.display,
                visibility: style.visibility,
                opacity: style.opacity,
                x,
                y,
                width,
                height,
              }
            }),
          )
        console.log(
          "PG048 keyboard blocked",
          JSON.stringify({
            layout,
            gesture,
            mounted,
            expanded: await trigger(page).getAttribute("aria-expanded"),
          }),
        )
        expect
          .soft(
            false,
            JSON.stringify({
              layout,
              gesture,
              missing: "visible menu; dependent activation unreached",
            }),
          )
          .toBe(true)
        continue
      }
      const rect = await menu.boundingBox()
      expect
        .soft(
          !!rect &&
            rect.x >= 0 &&
            rect.y >= 0 &&
            rect.x + rect.width <= layout.viewport &&
            rect.y + rect.height <= 900,
        )
        .toBe(true)
      if (gesture === "Escape") {
        await page.keyboard.press("Escape")
        await expect.soft(menu).toHaveCount(0)
        await expect.soft(trigger(page)).toBeFocused()
      } else {
        await page.keyboard.press("ArrowDown")
        await expect.soft(item).toBeFocused({ timeout: 750 })
        await page.keyboard.press("Enter")
        await expect.soft(dialog(page)).toBeVisible({ timeout: 1500 })
      }
    }
  }
})

test("PG-048-T026 independent drawer and post-dismissal keyboard lane", async ({
  page,
}) => {
  test.setTimeout(240000)
  await setup(page)
  await page.route(list, (r) =>
    r.fulfill({ json: result(params(r), ["Alpha"], 12) }),
  )
  for (const layout of layouts) {
    try {
      await page.goto(routeFor("a"))
      await expect(trigger(page)).toBeVisible()
      await measure(page, layout)
      for (const gesture of ["Escape", "Close"]) {
        console.log(
          "PG048 independent dialog",
          JSON.stringify({ layout, gesture }),
        )
        await open(page)
        await expect(dialog(page)).toBeVisible()
        for (const key of ["Tab", "Shift+Tab"]) {
          await page.keyboard.press(key)
          expect
            .soft(
              await dialog(page).evaluate((el) =>
                el.contains(document.activeElement),
              ),
            )
            .toBe(true)
        }
        if (gesture === "Escape") await page.keyboard.press("Escape")
        else {
          await tabTo(
            page,
            dialog(page).getByRole("button", {
              name: "Close project workspace details",
            }),
          )
          await page.keyboard.press("Enter")
        }
        await expect.soft(dialog(page)).toHaveCount(0)
        await expect.soft(trigger(page)).toBeFocused()
      }
      console.log("PG048 post-dismissal toolbar", JSON.stringify(layout))
      const search = page.getByRole("searchbox", { name: "Search workspaces" })
      await tabTo(page, search)
      await page.keyboard.type("Alpha")
      await expect.soft(search).toHaveValue("Alpha")
      for (const [name, option, query] of [
        ["Filter workspaces by status", "Planned", "status=PLANNED"],
        ["Sort workspaces", "Most projects first", "sort=projects"],
      ] as const) {
        const combobox = page.getByRole("combobox", { name })
        await tabTo(page, combobox)
        await page.keyboard.press("Enter")
        await expect.soft(page.getByRole("listbox")).toBeVisible()
        const target = page.getByRole("option", { name: option, exact: true })
        await expect(target).toBeVisible({ timeout: 5000 })
        for (let i = 0; i < 8; i++) {
          if (
            await target.evaluate(
              (element) => element === document.activeElement,
            )
          )
            break
          await page.keyboard.press("ArrowDown")
        }
        await page.keyboard.press("Enter")
        await expect.soft(page).toHaveURL(new RegExp(query))
      }
      const all = page.getByRole("button", { name: "All", exact: true })
      await tabTo(page, all)
      await page.keyboard.press("Enter")
      await expect.soft(page).toHaveURL(/view=all/)
      const nextPage = page.getByRole("button", {
        name: "Next page",
        exact: true,
      })
      await tabTo(page, nextPage)
      await page.keyboard.press("Enter")
      await expect.soft(page).toHaveURL(/page=2/)
    } catch (error) {
      expect
        .soft(false, JSON.stringify(layout) + ": " + String(error))
        .toBe(true)
    }
    try {
      console.log("PG048 independent project opener", JSON.stringify(layout))
      await page.goto(routeFor("a"))
      await expect(trigger(page)).toBeVisible()
      await measure(page, layout)
      await open(page)
      await expect(dialog(page)).toBeVisible()
      const projectButton = dialog(page).getByRole("button", {
        name: new RegExp("^" + longProjectName),
      })
      await tabTo(page, projectButton)
      await page.keyboard.press("Enter")
      const projectView = dialog(page).getByRole("region", {
        name: longProjectName,
      })
      await expect
        .soft(projectView.getByRole("heading", { name: longProjectName }))
        .toBeVisible()
      await expect
        .soft(projectView.getByText(/synthetic long description/i))
        .toBeVisible()
      await tabTo(
        page,
        dialog(page).getByRole("button", {
          name: "Back to workspace summary",
        }),
        "Shift+Tab",
        12,
      )
      await page.keyboard.press("Enter")
      await expect.soft(projectButton).toBeFocused()
    } catch (error) {
      expect
        .soft(
          false,
          "Project opener " + JSON.stringify(layout) + ": " + String(error),
        )
        .toBe(true)
    }
  }
})
