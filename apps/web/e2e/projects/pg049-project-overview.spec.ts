import { createServer } from "node:http"
import { once } from "node:events"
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
} from "../regression-support"

configureRegressionTest()
const path = "/project-management/overview"
const endpoint = "/api/project-management/overview"
const route = "**" + endpoint
const stamp = "2026-01-01T00:30:00.000Z"
const projectStatuses = [
  "PLANNED",
  "IN_PROGRESS",
  "ON_HOLD",
  "COMPLETED",
  "CANCELLED",
]
const totals = {
  totalProjects: 8,
  planned: 1,
  inProgress: 2,
  onHold: 1,
  completed: 2,
  cancelled: 2,
  workspaceGroups: 3,
  departmentsWithProjects: 2,
  projectsWithoutDepartment: 2,
  projectsWithTasks: 4,
  projectsWithoutTasks: 4,
  totalTasks: 8,
  completedTasks: 3,
  activeProjects: 4,
  activeProjectsWithoutLead: 3,
  activeProjectsWithoutTeam: 1,
  activeAssignments: 4,
}
const department = (
  departmentId: string | null,
  departmentName: string,
  vector: number[],
  totalTasks: number,
  completedTasks: number,
  projectsWithTasks: number,
) => {
  const [planned, inProgress, onHold, completed, cancelled] = vector
  const projectCount = vector.reduce((a, b) => a + b, 0)
  return {
    departmentId,
    departmentName,
    projectCount,
    planned,
    inProgress,
    onHold,
    completed,
    cancelled,
    totalTasks,
    completedTasks,
    projectsWithTasks,
    projectsWithoutTasks: projectCount - projectsWithTasks,
  }
}
const payload = {
  totals,
  statusDistribution: projectStatuses.map((status, i) => ({
    status,
    count: [1, 2, 1, 2, 2][i],
  })),
  departments: [
    department("design", "Design", [1, 1, 0, 1, 0], 5, 2, 2),
    department("marketing", "Marketing", [0, 1, 1, 1, 0], 3, 1, 2),
    department(null, "Unassigned department", [0, 0, 0, 0, 2], 0, 0, 0),
  ],
  topStaffAssignments: [
    {
      employeeId: "e1",
      fullName: "Synthetic Ada",
      departmentName: "Design",
      activeProjects: 2,
      leadProjects: 2,
    },
    {
      employeeId: "e2",
      fullName: "Synthetic Beth",
      departmentName: "Marketing",
      activeProjects: 1,
      leadProjects: 0,
    },
  ],
  recentlyUpdatedProjects: [
    {
      id: "one",
      identity: "group:shared",
      name: "Synthetic update one",
      status: "PLANNED",
      updatedAt: stamp,
      departmentId: "design",
      departmentName: "Design",
    },
    {
      id: "two",
      identity: "group:shared",
      name: "Synthetic update two",
      status: "CANCELLED",
      updatedAt: stamp,
      departmentId: "design",
      departmentName: "Design",
    },
  ],
}
const empty = {
  totals: Object.fromEntries(Object.keys(totals).map((key) => [key, 0])),
  statusDistribution: projectStatuses.map((status) => ({ status, count: 0 })),
  departments: [],
  topStaffAssignments: [],
  recentlyUpdatedProjects: [],
}
const main = (page: Page) =>
  page.getByRole("main", { name: "Project Overview", exact: true })
const section = (page: Page, name: string) =>
  main(page).getByRole("region", { name, exact: true })
const response = (page: Page) =>
  page.waitForResponse((r) => new URL(r.url()).pathname === endpoint)
const refresh = (page: Page) =>
  page.evaluate(() =>
    window.dispatchEvent(new Event("project-workspace-list-changed")),
  )
async function setup(page: Page) {
  await restoreSession(page, "SUPERADMIN")
  await page.route(route, (r) => r.fulfill({ json: payload }))
}
async function tabTo(page: Page, locator: Locator) {
  await expect(locator).toBeVisible({ timeout: 5000 })
  for (let i = 0; i < 60; i++) {
    if (await locator.evaluate((el) => el === document.activeElement)) return
    await page.keyboard.press("Tab")
  }
  await expect(locator).toBeFocused()
}

test("PG-049-T013 portal grants, role boundaries and established revocation", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(140000)
  const grants = [
    "modules:access-all",
    "organization:read-all",
    "departments:read",
  ]
  for (const [role, target, removed, head] of [
    ["SUPERADMIN", path, "", false],
    ["ADMIN", "/module", "", false],
    ["STAFF", "/module", "", false],
    ["STAFF", "/module", "", true],
    ["USER", "/dashboard", "", false],
    ["SUPERADMIN", "/module", grants[0], false],
    ["SUPERADMIN", "/module", grants[1], false],
    ["SUPERADMIN", path, grants[2], false],
  ] as const) {
    const context = await browser.newContext({ baseURL })
    try {
      const page = await context.newPage()
      let reads = 0
      page.on("request", (r) => {
        if (new URL(r.url()).pathname === endpoint) reads++
      })
      await restoreSession(page, role, {
        account: {
          permissions: accountFor(role).permissions.filter(
            (grant) => grant !== removed,
          ),
          ...(head ? { headOf: { id: "design", name: "Design" } } : {}),
        },
      })
      await page.route(route, (r) => r.fulfill({ json: payload }))
      await page.goto(path)
      await expect
        .soft(page)
        .toHaveURL(new RegExp(target + "$"), { timeout: 15000 })
      if (target === path) await expect.soft(main(page)).toBeVisible()
      else expect.soft(reads).toBe(0)
    } finally {
      await context.close()
    }
  }
  const context = await browser.newContext({ baseURL })
  try {
    const anonymous = await context.newPage()
    let reads = 0
    anonymous.on("request", (r) => {
      if (new URL(r.url()).pathname === endpoint) reads++
    })
    await anonymous.goto(path)
    await expect(anonymous).toHaveURL(/\/login$/)
    expect(reads).toBe(0)
    const page = await context.newPage()
    await setup(page)
    await page.goto(path)
    await expect(main(page)).toBeVisible()
    for (const auth of ["me", "refresh"])
      await page.route("**/api/auth/" + auth, (r) =>
        r.fulfill({
          status: 401,
          json: { error: "Revoked synthetic session" },
        }),
      )
    await page.evaluate(() =>
      window.dispatchEvent(new Event("nexus:account-updated")),
    )
    await expect(page).toHaveURL(/\/internal\/login$/)
    await expect(main(page)).toHaveCount(0)
  } finally {
    await context.close()
  }
})

test("PG-049-T014 exact KPI shares and weighted progress display", async ({
  page,
}) => {
  test.setTimeout(90000)
  await setup(page)
  await page.goto(path)
  await expect(
    main(page).getByText("Needs attention", { exact: true }),
  ).toBeVisible()
  const figures = main(page).locator('dl[aria-label="Project figures"]')
  for (const [label, value] of [
    ["Projects", "8"],
    ["Active", "4"],
    ["Completed", "2"],
    ["On hold", "1"],
  ]) {
    const figure = figures
      .locator("dt")
      .filter({ hasText: new RegExp("^" + label + "$") })
      .locator("..")
    await expect.soft(figure.locator("dd > span").first()).toHaveText(value)
  }
  const stats = main(page).locator('[aria-label="Project management figures"]')
  for (const [label, value] of [
    ["Workspace groups", "3"],
    ["Departments with projects", "2"],
    ["Projects without a department", "2"],
    ["Active staff assignments", "4"],
  ]) {
    const figure = stats.getByText(label, { exact: true }).locator("..")
    await expect.soft(figure.getByText(value, { exact: true })).toBeVisible()
  }
  const status = section(page, "Project status distribution")
  const table = status.getByRole("table")
  await expect(table.getByRole("row")).toHaveCount(6)
  for (const [label, count, rounded] of [
    ["Planned", 1, 13],
    ["In progress", 2, 25],
    ["On hold", 1, 13],
    ["Completed", 2, 25],
    ["Cancelled", 2, 25],
  ] as const) {
    const row = table.getByRole("row").filter({ hasText: label })
    await expect
      .soft(row.getByRole("cell", { name: String(count), exact: true }))
      .toBeVisible()
    await expect
      .soft(row.getByText(rounded + "%", { exact: true }))
      .toBeVisible()
    const chart = row.getByRole("img", {
      name: label + ": " + count + " projects",
      exact: true,
    })
    await expect.soft(chart).toBeVisible()
    expect
      .soft(
        await chart
          .locator(":scope > span")
          .evaluate((el: HTMLElement) => el.style.width),
      )
      .toBe(fractionFor(count) + "%")
  }
  const progress = section(page, "Task progress")
  await expect(progress.getByText("38%", { exact: true })).toBeVisible()
  await expect(
    progress.getByText("3 of 8 tasks complete", { exact: true }),
  ).toBeVisible()
  const meter = progress.getByRole("progressbar", {
    name: "Company-wide task completion",
  })
  await expect(meter).toHaveAttribute("aria-valuenow", "3")
  await expect(meter).toHaveAttribute("aria-valuemax", "8")
  const coverage = progress.locator('[aria-label="Project work-plan coverage"]')
  for (const [label, value] of [
    ["Projects with tasks", "4"],
    ["Projects without tasks", "4"],
    ["Tasks completed", "3"],
  ]) {
    await expect
      .soft(
        coverage
          .getByText(label, { exact: true })
          .locator("..")
          .getByText(value, { exact: true }),
      )
      .toBeVisible()
  }
  const workload = section(page, "Workload & staffing").locator(
    '[aria-label="Active workload coverage"]',
  )
  for (const [label, value] of [
    ["Active projects", "4"],
    ["Active staff assignments", "4"],
    ["Projects without a team lead", "3"],
    ["Projects without team members", "1"],
  ]) {
    await expect
      .soft(
        workload
          .getByText(label, { exact: true })
          .locator("..")
          .getByText(value, { exact: true }),
      )
      .toBeVisible()
  }
  await expect(
    coverage
      .getByText("Tasks outstanding", { exact: true })
      .locator("..")
      .getByText("5", { exact: true }),
  ).toBeVisible()
  for (const [done, tasks, label] of [
    [0, 8, "0%"],
    [8, 8, "100%"],
    [0, 0, "No valid work-plan tasks are recorded yet."],
  ] as const) {
    await page.route(route, (r) =>
      r.fulfill({
        json: {
          ...payload,
          totals: {
            ...totals,
            totalTasks: tasks,
            completedTasks: done,
            workspaceGroups: 1234,
          },
        },
      }),
    )
    await page.reload()
    await expect.soft(progress.getByText(label, { exact: true })).toBeVisible()
    await expect
      .soft(main(page).getByText("1,234", { exact: true }))
      .toBeVisible()
    if (!tasks) await expect.soft(meter).toHaveCount(0)
  }
  await page.route(route, (r) =>
    r.fulfill({ status: 500, json: { error: "Synthetic unavailable" } }),
  )
  const failed = response(page)
  await page.reload()
  expect((await failed).status()).toBe(500)
  await expect(stats.getByText("—", { exact: true })).toHaveCount(4)
})
const fractionFor = (count: number) => (count === 1 ? 12.5 : 25)

test("PG-049-T015 department counts, local denominators and encoded links", async ({
  page,
}) => {
  test.setTimeout(60000)
  await setup(page)
  await page.route(route, (r) =>
    r.fulfill({
      json: {
        ...payload,
        departments: payload.departments.map((d, i) =>
          i
            ? d
            : {
                ...d,
                departmentId: "a b",
                departmentName: "Design Department with a long synthetic name",
              },
        ),
      },
    }),
  )
  await page.goto(path)
  const comparison = main(page).getByRole("list", {
    name: "Department comparisons",
  })
  const rows = comparison.getByRole("listitem")
  await expect(rows).toHaveCount(3)
  for (const [i, percent, denominator] of [
    [0, "40%", 5],
    [1, "33%", 3],
  ] as const) {
    await expect
      .soft(rows.nth(i).getByText("3 projects", { exact: true }))
      .toBeVisible()
    await expect
      .soft(rows.nth(i).getByText(percent, { exact: true }))
      .toBeVisible()
    await expect
      .soft(rows.nth(i).getByRole("progressbar"))
      .toHaveAttribute("aria-valuemax", String(denominator))
    const status = rows.nth(i).getByRole("img")
    await expect
      .soft(status)
      .toHaveAccessibleName(
        /planned.*in progress.*on hold.*completed.*cancelled/i,
      )
    expect
      .soft(
        await status
          .locator(":scope > div")
          .evaluateAll((items) =>
            items.map((el) => (el as HTMLElement).style.flexGrow),
          ),
      )
      .toEqual(["1", "1", "1"])
  }
  await expect(rows.nth(2).getByRole("link")).toHaveCount(0)
  await expect(rows.nth(2).getByRole("progressbar")).toHaveCount(0)
  for (const [i, text] of [
    [0, "1 planned · 1 in progress · 1 completed"],
    [1, "1 in progress · 1 on hold · 1 completed"],
    [2, "2 cancelled"],
  ] as const)
    await expect
      .soft(rows.nth(i).getByText(text, { exact: true }))
      .toBeVisible()
  const link = rows.first().getByRole("link")
  await expect(link).toHaveAttribute(
    "href",
    "/project-management/departments/a%20b/projects",
  )
  await tabTo(page, link)
  await page.keyboard.press("Enter")
  await expect
    .soft(page)
    .toHaveURL(/\/departments\/a%20b\/projects$/, { timeout: 25000 })
  await page.goto(path)
  const back = main(page).getByRole("link", {
    name: "View project management",
    exact: true,
  })
  await tabTo(page, back)
  await page.keyboard.press("Enter")
  await expect.soft(page).toHaveURL(/\/project-management$/, { timeout: 25000 })
})

test("PG-049-T016 comparative staff scale, recent order and account dates", async ({
  page,
}) => {
  await setup(page)
  const staff = Array.from({ length: 7 }, (_, i) => ({
    employeeId: "e" + i,
    fullName: "Synthetic " + (i < 2 ? "Equal" : i),
    departmentName: null,
    activeProjects: i ? 1 : 2,
    leadProjects: i ? 0 : 2,
  }))
  for (const [timeZone, date, count] of [
    ["America/Los_Angeles", "12/31/2025", 6],
    ["Asia/Singapore", "01/01/2026", 7],
  ] as const) {
    await page.route(route, (r) =>
      r.fulfill({
        json: { ...payload, topStaffAssignments: staff.slice(0, count) },
      }),
    )
    await page.route("**/api/auth/settings", (r) =>
      r.fulfill({
        json: { preferences: { timeZone, timeFormat: "24h", locale: "en" } },
      }),
    )
    await page.goto(path)
    const comparison = main(page).getByRole("list", {
      name: "Staff active project assignment comparison",
    })
    await expect(comparison.getByRole("listitem")).toHaveCount(6)
    await expect(comparison.getByRole("progressbar").first()).toHaveAttribute(
      "aria-valuemax",
      "2",
    )
    await expect(comparison.getByRole("progressbar").nth(1)).toHaveAttribute(
      "aria-valuenow",
      "1",
    )
    await expect(
      comparison.getByText("Team lead on 2 projects", { exact: true }),
    ).toBeVisible()
    await expect(comparison.getByText(/Team lead on 0/)).toHaveCount(0)
    const rows = main(page)
      .getByRole("table", { name: "Recently updated projects" })
      .getByRole("row")
    await expect(
      rows.nth(1).getByText("Synthetic update one", { exact: true }),
    ).toBeVisible()
    await expect(
      rows.nth(2).getByText("Synthetic update two", { exact: true }),
    ).toBeVisible()
    await expect(
      rows.nth(2).getByText("Cancelled", { exact: true }),
    ).toBeVisible()
    await expect(
      rows.nth(1).getByText(date, { exact: true }).filter({ visible: true }),
    ).toHaveCount(1)
    await expect(
      rows.nth(1).locator('[title="Synthetic update one"]'),
    ).toHaveText("Synthetic update one")
    await expect(rows.nth(1).getByRole("link")).toHaveCount(0)
  }
})

test("PG-049-T017 initial loading, true empty, retry and failed refresh", async ({
  page,
}) => {
  await setup(page)
  let release!: () => void
  const hold = new Promise<void>((resolve) => {
    release = resolve
  })
  let mode: "fail" | "empty" | "success" = "fail"
  await page.route(route, async (r) => {
    await hold
    if (mode === "fail")
      return r.fulfill({
        status: 500,
        json: { error: "Synthetic overview failure" },
      })
    return r.fulfill({ json: mode === "empty" ? empty : payload })
  })
  await page.goto(path)
  try {
    await expect(
      main(page).getByText(/Loading department comparisons/),
    ).toHaveCount(1)
  } finally {
    release()
  }
  await expect(main(page).getByText("Synthetic overview failure")).toBeVisible()
  await expect(
    section(page, "Project status distribution").getByRole("status"),
  ).toHaveText(/Project status data unavailable/)
  const retry = main(page).getByRole("button", { name: "Try again" })
  await expect(
    section(page, "Task progress").getByRole("progressbar"),
  ).toHaveCount(0)
  for (const next of ["fail", "empty", "success", "fail"] as const) {
    mode = next
    const received = response(page)
    if (await retry.count()) await retry.click()
    else await refresh(page)
    expect((await received).status()).toBe(next === "fail" ? 500 : 200)
    if (next === "empty")
      for (const text of [
        "No project records yet.",
        "No valid work-plan tasks are recorded yet.",
        "No active project assignments yet.",
        "No projects have been updated yet.",
      ])
        await expect
          .soft(main(page).getByText(text, { exact: true }))
          .toBeVisible()
    if (next === "success")
      await expect(main(page).getByText("38%", { exact: true })).toBeVisible()
    if (next === "fail") await expect(retry).toBeVisible()
  }
  await expect(main(page).getByText("38%", { exact: true })).toBeVisible()
})

test("PG-049-T019 actual abort, positive obsolete delivery and stale rejection", async ({
  page,
}) => {
  test.setTimeout(90000)
  await setup(page)
  await page.addInitScript((endpoint) => {
    const original = window.fetch.bind(window)
    let count = 0
    let lastPhase: string | null = null
    window.fetch = (input, init) => {
      const url = new URL(
        typeof input === "string" || input instanceof URL
          ? input.toString()
          : input.url,
        location.href,
      )
      if (url.pathname !== endpoint) return original(input, init)
      const phase = sessionStorage.getItem("pg049-phase")
      if (phase !== lastPhase) {
        lastPhase = phase
        count = 0
      }
      if (phase === "abort")
        init?.signal?.addEventListener(
          "abort",
          () => {
            sessionStorage.setItem("pg049-aborted", "yes")
          },
          { once: true },
        )
      if (phase?.startsWith("deliver") && ++count === 1)
        return original(input, { ...init, signal: undefined }).then((res) => {
          const json = res.json.bind(res)
          res.json = async () => {
            const body = await json()
            sessionStorage.setItem("pg049-delivered", "yes")
            return body
          }
          return res
        })
      return original(input, init)
    }
  }, endpoint)
  await page.goto(path)
  await expect(main(page).getByText("38%", { exact: true })).toBeVisible()
  let accepted = false
  const server = createServer(() => {
    accepted = true
  })
  console.log(
    "PG049 mock HTTP preflight: task-owned ephemeral loopback; no datasource",
  )
  server.listen(0, "127.0.0.1")
  await once(server, "listening")
  const address = server.address()
  if (!address || typeof address === "string")
    throw new Error("Expected owned port")
  const hold = (r: Route) =>
    r.continue({ url: "http://127.0.0.1:" + address.port + "/held" })
  const broadcast = await page.context().newPage()
  try {
    const storageUrl = new URL("/__pg049-test-storage", page.url()).href
    await broadcast.route(storageUrl, (route) =>
      route.fulfill({
        contentType: "text/html",
        body: "<!doctype html><title>PG049 storage fixture</title>",
      }),
    )
    await broadcast.goto(storageUrl)
    await page.bringToFront()
    for (const operation of ["replace", "unmount"]) {
      try {
        accepted = false
        await page.route(route, hold, { times: 1 })
        await page.evaluate(() => {
          sessionStorage.setItem("pg049-phase", "abort")
          sessionStorage.removeItem("pg049-aborted")
        })
        await refresh(page)
        await expect.poll(() => accepted).toBe(true)
        const failed = page.waitForEvent("requestfailed", {
          predicate: (r) =>
            r.url().endsWith("/held") || r.url().endsWith(endpoint),
          timeout: 25000,
        })
        console.log("PG049 abort operation", operation)
        if (operation === "replace") {
          await page.evaluate(() =>
            window.addEventListener(
              "storage",
              (event) => {
                if (event.key === "nexus.project-workspace-list-changed")
                  sessionStorage.setItem(
                    "pg049-storage-observed",
                    event.newValue ?? "",
                  )
              },
              { once: true },
            ),
          )
          const marker = "pg049-" + Date.now()
          await broadcast.evaluate(
            (value) =>
              localStorage.setItem(
                "nexus.project-workspace-list-changed",
                value,
              ),
            marker,
          )
          await expect
            .poll(
              () =>
                page.evaluate(() =>
                  sessionStorage.getItem("pg049-storage-observed"),
                ),
              { timeout: 8000 },
            )
            .toBe(marker)
          console.log("PG049 cross-tab storage delivery observed")
        } else
          await main(page)
            .getByRole("link", { name: "View project management", exact: true })
            .click()
        await failed
        await expect
          .poll(() =>
            page.evaluate(() => sessionStorage.getItem("pg049-aborted")),
          )
          .toBe("yes")
        if (operation === "unmount") {
          await expect(main(page)).toHaveCount(0)
          await page.evaluate(() => sessionStorage.removeItem("pg049-phase"))
          await page.goto(path)
          await expect(
            main(page).getByText("38%", { exact: true }),
          ).toBeVisible()
        }
      } catch (error) {
        expect.soft(false, operation + ": " + String(error)).toBe(true)
        await page.evaluate(() => sessionStorage.removeItem("pg049-phase"))
        await page.goto(path)
        await expect(main(page).getByText("38%", { exact: true })).toBeVisible()
      }
    }
  } finally {
    await broadcast.close()
    server.closeAllConnections()
    await new Promise<void>((resolve) => server.close(() => resolve()))
  }
  let release!: () => void
  let oldReceived = false
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(
    route,
    async (r) => {
      oldReceived = true
      await gate
      await r.fulfill({ json: empty })
    },
    { times: 1 },
  )
  await page.evaluate(() => {
    sessionStorage.setItem("pg049-phase", "deliver")
  })
  try {
    await refresh(page)
    await expect.poll(() => oldReceived).toBe(true)
    const current = response(page)
    await refresh(page)
    expect((await current).status()).toBe(200)
    const obsolete = response(page)
    release()
    expect((await (await obsolete).json()).totals.totalProjects).toBe(0)
    await expect
      .poll(() =>
        page.evaluate(() => sessionStorage.getItem("pg049-delivered")),
      )
      .toBe("yes")
    await expect(main(page).getByText("38%", { exact: true })).toBeVisible()
  } finally {
    release()
  }
  let releaseError!: () => void
  let earlier = false
  const errorGate = new Promise<void>((resolve) => {
    releaseError = resolve
  })
  let currentFailure = true
  await page.route(route, (r) =>
    currentFailure
      ? r.fulfill({
          status: 500,
          json: { error: "Latest overview request failed" },
        })
      : r.fulfill({ json: payload }),
  )
  await page.route(
    route,
    async (r) => {
      earlier = true
      await errorGate
      await r.fulfill({ json: empty })
    },
    { times: 1 },
  )
  await page.evaluate(() => {
    sessionStorage.setItem("pg049-phase", "deliver-error")
    sessionStorage.removeItem("pg049-delivered")
  })
  try {
    await refresh(page)
    await expect.poll(() => earlier).toBe(true)
    await refresh(page)
    await expect(
      main(page).getByText("Latest overview request failed"),
    ).toBeVisible()
    const stale = response(page)
    releaseError()
    expect((await stale).status()).toBe(200)
    await expect
      .poll(() =>
        page.evaluate(() => sessionStorage.getItem("pg049-delivered")),
      )
      .toBe("yes")
    await expect(
      main(page).getByText("Latest overview request failed"),
    ).toBeVisible()
    currentFailure = false
    await main(page).getByRole("button", { name: "Try again" }).click()
    await expect(
      main(page).getByText("Latest overview request failed"),
    ).toHaveCount(0)
    await expect(main(page).getByText("38%", { exact: true })).toBeVisible()
  } finally {
    releaseError()
  }
  const leave = main(page).getByRole("link", {
    name: "View project management",
    exact: true,
  })
  await leave.click()
  await expect(page).toHaveURL(/\/project-management$/, { timeout: 20000 })
  await expect(main(page)).toHaveCount(0)
  await page.goto(path)
  await expect(main(page).getByText("38%", { exact: true })).toBeVisible()
  for (const auth of ["me", "refresh"])
    await page.route("**/api/auth/" + auth, (r) =>
      r.fulfill({ status: 401, json: { error: "Revoked synthetic session" } }),
    )
  await page.evaluate(() =>
    window.dispatchEvent(new Event("nexus:account-updated")),
  )
  await expect(page).toHaveURL(/\/internal\/login$/)
  await expect(main(page)).toHaveCount(0)
})

test("PG-049-T020 measured viewport, date placement and independent keyboard actions", async ({
  page,
}) => {
  test.setTimeout(240000)
  await setup(page)
  await page.route(route, (r) =>
    r.fulfill({
      json: {
        ...payload,
        departments: payload.departments.map((d, i) =>
          i === 1
            ? {
                ...d,
                departmentName:
                  "Long synthetic marketing department name for overflow measurement",
              }
            : d,
        ),
      },
    }),
  )
  for (const width of [390, 699, 700, 701, 767, 768, 1023, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto(path)
    const recent = main(page).getByRole("table", {
      name: "Recently updated projects",
    })
    const row = recent
      .getByRole("row")
      .filter({ hasText: "Synthetic update one" })
    await expect(row).toBeVisible()
    const measured = await page.evaluate(() => ({
      width: innerWidth,
      scroll: document.documentElement.scrollWidth,
    }))
    const locations = await row
      .locator(":scope > *")
      .evaluateAll((cells) =>
        cells.map(
          (cell) =>
            getComputedStyle(cell).display !== "none" &&
            cell.getBoundingClientRect().width > 0,
        ),
      )
    const inline = await row
      .getByRole("cell")
      .first()
      .locator("span")
      .last()
      .isVisible()
    const overviewColumns = await section(
      page,
      "Project status distribution",
    ).evaluate(
      (el) =>
        getComputedStyle(el.parentElement!).gridTemplateColumns.split(" ")
          .length,
    )
    const comparison = main(page)
      .getByRole("list", { name: "Department comparisons" })
      .getByRole("listitem")
    const departmentColumns = await comparison
      .first()
      .locator(":scope > div")
      .last()
      .evaluate(
        (el) => getComputedStyle(el).gridTemplateColumns.split(" ").length,
      )
    console.log(
      "PG049 measured",
      JSON.stringify({ width, ...measured, inline, dedicated: locations[2] }),
    )
    expect.soft(measured.width).toBe(width)
    expect.soft(measured.scroll).toBeLessThanOrEqual(width)
    expect.soft(inline).toBe(width < 701)
    expect.soft(locations[2]).toBe(width >= 700)
    expect.soft(overviewColumns).toBe(width >= 1024 ? 2 : 1)
    expect.soft(departmentColumns).toBe(width >= 1024 ? 2 : 1)
    await expect
      .soft(
        comparison
          .first()
          .getByRole("img", { name: /Project status mix for Design/ }),
      )
      .toBeVisible()
    await expect
      .soft(
        section(page, "Task progress").getByRole("progressbar", {
          name: "Company-wide task completion",
        }),
      )
      .toBeVisible()
    await expect.soft(main(page).getByRole("menu")).toHaveCount(0)
    await expect.soft(main(page).getByRole("dialog")).toHaveCount(0)
    for (const [label, destination] of [
      ["View project management", "/project-management"],
      ["Design", "/project-management/departments/design/projects"],
    ] as const) {
      try {
        const target = main(page).getByRole("link", {
          name: label,
          exact: true,
        })
        await tabTo(page, target)
        await page.keyboard.press("Enter")
        await expect(page).toHaveURL(new RegExp(destination + "$"), {
          timeout: 20000,
        })
      } catch (error) {
        expect.soft(false, width + " " + label + " " + String(error)).toBe(true)
      }
      await page.goto(path)
    }
    let fail = true
    const retryFixture = (r: Route) =>
      fail
        ? r.fulfill({ status: 500, json: { error: "Synthetic retry layout" } })
        : r.fallback()
    await page.route(route, retryFixture)
    await page.reload()
    try {
      const retry = main(page).getByRole("button", { name: "Try again" })
      await tabTo(page, retry)
      fail = false
      const received = response(page)
      await page.keyboard.press("Enter")
      expect((await received).status()).toBe(200)
      await expect(retry).toHaveCount(0)
    } catch (error) {
      expect.soft(false, width + " retry " + String(error)).toBe(true)
    } finally {
      await page.unroute(route, retryFixture)
    }
  }
})
