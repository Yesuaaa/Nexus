import { expect, test, type Page } from "@playwright/test"
import type {
  ProjectWorkspaceSummary,
  WorkspaceDirectoryRow,
} from "../../src/features/project-workspace/api/project-workspace-api"
import {
  configureRegressionTest,
  mockApi,
  restoreSession,
  storedTokens,
} from "../regression-support"

configureRegressionTest()

const timestamp = "2026-11-10T08:00:00.000Z"

function workspace(
  id: string,
  name: string,
  status: ProjectWorkspaceSummary["status"],
  activityCount: number,
): ProjectWorkspaceSummary {
  return {
    id,
    rowId: `group:${id}`,
    kind: "group",
    name,
    structure: "SEPARATE",
    status,
    client: { id: "client-1", fullName: "Casey Client" },
    updatedAt: timestamp,
    activityCount,
    canCreate: false,
    canManage: false,
    canRename: false,
    workstreams: [
      {
        id: `project-${id}`,
        requestId: `request-${id}`,
        name,
        description: null,
        serviceName: "Website Design",
        referenceNumber: `SR-${id}`,
        workflowState: "ACTIVE_PROJECT",
        status,
        startDate: null,
        createdAt: timestamp,
        updatedAt: timestamp,
        templateKey: null,
        taskCount: 0,
        completedTaskCount: 0,
        canUploadDeliverables: false,
        canAssign: false,
      },
    ],
  }
}

async function staffList(page: Page) {
  await restoreSession(page, "STAFF")
  await page.route("**/api/project-workspace?**", async (route) => {
    await route.fulfill({
      json: {
        canCreate: false,
        workspaces: [
          workspace(
            "pg053-active",
            "Active synthetic workspace",
            "IN_PROGRESS",
            2,
          ),
          workspace(
            "pg053-archived",
            "Archived synthetic workspace",
            "COMPLETED",
            0,
          ),
        ],
      },
    })
  })
  await page.goto("/project-workspace")
  return page.getByRole("table", { name: "Project workspaces" })
}

test("PG-053-T015 ordinary Staff portal admission", async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(90_000)
  const staffAccount = page.waitForResponse(
    (response) => new URL(response.url()).pathname === "/api/auth/me",
  )
  const list = await staffList(page)
  const ordinaryAccount = (await (await staffAccount).json()) as {
    user: { role: string; headOf?: unknown }
  }
  expect(ordinaryAccount.user.role).toBe("STAFF")
  expect(ordinaryAccount.user.headOf).toBeUndefined()
  await expect(page).toHaveURL(/\/project-workspace$/)
  await expect(
    list.getByRole("link", { name: "Active synthetic workspace", exact: true }),
  ).toBeVisible()
  for (const role of [
    "USER",
    "ADMIN",
    "SUPERADMIN",
    "anonymous",
    "head",
  ] as const) {
    await test.step(role, async () => {
      const context = await browser.newContext({ baseURL })
      try {
        const lane = await context.newPage()
        if (role === "head") await headDirectory(lane)
        else if (role !== "anonymous") await restoreSession(lane, role)
        const account =
          role === "anonymous"
            ? undefined
            : lane.waitForResponse(
                (response) =>
                  new URL(response.url()).pathname === "/api/auth/me",
              )
        const businessReads: string[] = []
        lane.on("request", (request) => {
          const pathname = new URL(request.url()).pathname
          if (
            pathname === "/api/project-workspace" ||
            pathname === "/api/project-workspace/directory"
          ) {
            businessReads.push(pathname)
          }
        })
        await lane.goto("/project-workspace", { waitUntil: "domcontentloaded" })
        if (account) {
          expect(await (await account).json()).toMatchObject({
            user:
              role === "head"
                ? { role: "STAFF", headOf: { id: "design" } }
                : { role },
          })
        }
        if (role === "head") {
          await expect(
            lane.getByRole("link", { name: "Synthetic group 1", exact: true }),
          ).toBeVisible()
          expect(businessReads).toContain("/api/project-workspace/directory")
        } else {
          const destination =
            role === "anonymous"
              ? /\/login(?:\?|$)/
              : role === "USER"
                ? /\/dashboard(?:\/|$)/
                : /\/module(?:\/|$)/
          await expect(lane).toHaveURL(destination)
          expect(businessReads).toEqual([])
        }
      } finally {
        await context.close()
      }
    })
  }
})

test("PG-053-T018 active rows omit terminal workspace groups", async ({
  page,
}) => {
  const list = await staffList(page)
  await expect(
    list.getByRole("link", { name: "Active synthetic workspace", exact: true }),
  ).toBeVisible()
  await expect(
    list.getByRole("link", {
      name: "Archived synthetic workspace",
      exact: true,
    }),
  ).toHaveCount(0)
  const states = [
    ["PLANNED", "Planned"],
    ["IN_PROGRESS", "In progress"],
    ["ON_HOLD", "On hold"],
    ["COMPLETED", "Completed"],
    ["CANCELLED", "Cancelled"],
  ] as const
  const cohort = states.map(([status, label], index) => {
    const group = workspace(
      "pg053-cohort-" + index,
      "Cohort " + label,
      status,
      0,
    )
    if (index === 0)
      group.client = { id: "pg053-cohort-client", fullName: "Distinct Client" }
    group.workstreams[0] = {
      ...group.workstreams[0],
      name: index === 0 ? "Distinct Workstream" : group.workstreams[0].name,
      serviceName: "Cohort Service " + index,
      taskCount: 3,
      completedTaskCount: 2,
    }
    return group
  })
  cohort[1].workstreams.push(
    {
      ...cohort[3].workstreams[0],
      id: "pg053-cohort-terminal",
      serviceName: "Cohort Service 5",
    },
    { ...cohort[0].workstreams[0], id: "pg053-cohort-duplicate" },
  )
  await page.unroute("**/api/project-workspace?**")
  const pageQueries: (string | null)[] = []
  await page.route(
    (url) => url.pathname === "/api/project-workspace",
    (route) => {
      pageQueries.push(new URL(route.request().url()).searchParams.get("page"))
      return route.fulfill({
        json: {
          workspaces: cohort,
          canCreate: false,
          resultsTruncated: true,
          projectCounts: {
            total: 251,
            byStatus: {
              PLANNED: 100,
              IN_PROGRESS: 50,
              ON_HOLD: 20,
              COMPLETED: 60,
              CANCELLED: 21,
            },
          },
        },
      })
    },
  )
  await page.reload()
  await expect(
    page
      .getByRole("article")
      .filter({
        has: page.getByRole("heading", { name: "Total projects", exact: true }),
      })
      .getByText("251", { exact: true }),
  ).toBeVisible()
  await expect(
    page.getByRole("img", {
      name: "Task completion in loaded projects: 14 completed of 21 total",
    }),
  ).toBeVisible()
  await expect(
    page.getByRole("img", {
      name: "Service distribution in loaded project plans: Cohort Service 0: 2; Cohort Service 1: 1; Cohort Service 5: 1; Cohort Service 2: 1; Cohort Service 3: 1; Other services: 1",
    }),
  ).toBeVisible()
  await expect(page.getByText(/first 200 assigned projects/)).toBeVisible()
  const expectRows = async (selected: readonly string[]) => {
    for (const [, label] of states) {
      await expect(
        list.getByRole("link", { name: "Cohort " + label, exact: true }),
      ).toHaveCount(selected.includes(label) ? 1 : 0)
    }
  }
  for (const [index, [, label]] of states.entries()) {
    await page
      .getByRole("button", {
        name: index < 3 ? "Active" : "Archive",
        exact: true,
      })
      .click()
    await page
      .getByRole("combobox", { name: "Filter projects by status" })
      .click()
    await page.getByRole("option", { name: label, exact: true }).click()
    await expectRows([label])
  }
  await page.getByRole("button", { name: "Active", exact: true }).click()
  const search = page.getByRole("searchbox", { name: "Search projects" })
  for (const [query, matches] of [
    ["Cohort Planned", ["Planned"]],
    ["Distinct Client", ["Planned"]],
    ["Distinct Workstream", ["Planned", "In progress"]],
    ["Cohort Service 5", ["In progress"]],
  ] as const) {
    await search.fill(query)
    await expectRows(matches)
  }
  await expect(
    page.getByRole("navigation", { name: "Workspace pages" }),
  ).toHaveCount(0)
  expect(pageQueries.length).toBeGreaterThan(0)
  expect(pageQueries.every((page) => page === null)).toBe(true)
})

test("PG-053-T021 group handoff carries typed identity", async ({ page }) => {
  test.setTimeout(70_000)
  const list = await staffList(page)
  await expect(
    list.getByRole("link", { name: "Active synthetic workspace", exact: true }),
  ).toHaveAttribute("href", "/project-workspace/group%3Apg053-active")
  const lane = await page.context().newPage()
  try {
    await restoreSession(lane, "STAFF", {
      account: { headOf: { id: "design", name: "Design" } },
    })
    const suffix = "pg053-handoff-collision"
    const variants = [
      { kind: "group", name: "Handoff group" },
      { kind: "ungrouped-project", name: "Handoff standalone" },
    ] as const
    await lane.route("**/api/project-workspace/directory?*", (route) =>
      route.fulfill({
        json: {
          page: 1,
          pageSize: 10,
          total: 2,
          totalPages: 1,
          hasWorkspaces: true,
          rows: variants.map(({ kind, name }) => ({
            id: suffix,
            rowId: kind + ":" + suffix,
            kind,
            name,
            clientName: "Synthetic client",
            statuses: ["IN_PROGRESS"],
            projectCount: 1,
            departmentNames: ["Design"],
            updatedAt: timestamp,
            progress: null,
            canManage: false,
            canRename: false,
          })),
        },
      }),
    )
    const filters = "search=Handoff&status=IN_PROGRESS&sort=name&view=all"
    for (const { kind, name } of variants) {
      const identity = kind + ":" + suffix
      await lane.route(
        (url) =>
          decodeURIComponent(url.pathname) ===
          "/api/project-workspace/" + identity,
        (route) =>
          route.fulfill({
            json: {
              ...workspace(suffix, name, "IN_PROGRESS", 0),
              kind,
              rowId: identity,
              kanbanColumns: [],
              kanbanAssignments: [],
              activity: [],
            },
          }),
      )
    }
    await lane.goto("/project-workspace?" + filters)
    for (const { kind, name } of variants) {
      const identity = kind + ":" + suffix
      const target = "/project-workspace/" + encodeURIComponent(identity)
      const link = lane.getByRole("link", { name, exact: true })
      await expect(link).toHaveAttribute("href", target + "?" + filters)
      const detail = lane.waitForResponse(
        (response) =>
          decodeURIComponent(new URL(response.url()).pathname) ===
          "/api/project-workspace/" + identity,
      )
      await link.click()
      expect((await detail).status()).toBe(200)
      await expect(
        lane.getByRole("heading", { name, exact: true }),
      ).toBeVisible()
      const back = lane
        .getByRole("navigation", { name: "Breadcrumb" })
        .getByRole("link", { name: "Project Workspace", exact: true })
      await expect(back).toHaveAttribute(
        "href",
        "/project-workspace?" + filters,
      )
      await back.click()
      await expect(lane).toHaveURL(
        (url) =>
          url.pathname === "/project-workspace" &&
          url.search.slice(1) === filters,
      )
    }
    await lane
      .getByRole("link", { name: "Project Messages", exact: true })
      .click()
    await expect(lane).toHaveURL(/\/messages\?scope=project$/)
  } finally {
    await lane.close()
  }
})

async function headDirectory(
  page: Page,
  beforeResponse?: (query: URLSearchParams) => Promise<void>,
  activeEmpty = false,
) {
  await restoreSession(page, "STAFF", {
    account: { headOf: { id: "design", name: "Design" } },
  })
  await page.route("**/api/project-workspace/directory?*", async (route) => {
    const query = new URL(route.request().url()).searchParams
    const current = Number(query.get("page") ?? 1)
    const empty =
      (activeEmpty && query.get("view") === "active") ||
      query.get("view") === "archive" ||
      Boolean(query.get("search"))
    await beforeResponse?.(query)
    return route.fulfill({
      json: {
        page: current,
        pageSize: 10,
        total: empty ? 0 : 11,
        totalPages: empty ? 0 : 2,
        hasWorkspaces: true,
        rows: empty
          ? []
          : Array.from({ length: current === 1 ? 10 : 1 }, (_, index) => {
              const suffix = index === 0 ? String(current) : "1-" + index
              return {
                rowId: "group:pg053-head-" + suffix,
                id: "pg053-head-" + suffix,
                kind: "group",
                name: "Synthetic group " + suffix,
                clientName: "Synthetic client",
                statuses: ["PLANNED"],
                projectCount: 1,
                departmentNames: ["Design"],
                updatedAt: timestamp,
                progress: null,
                canManage: true,
                canRename: true,
              }
            }),
      },
    })
  })
}

test("PG-053-T019 head pagination and search reset", async ({ page }) => {
  let releaseStatus!: () => void
  const heldStatus = new Promise<void>((resolve) => {
    releaseStatus = resolve
  })
  await headDirectory(
    page,
    async (query) => {
      if (query.get("status") === "PLANNED") await heldStatus
    },
    true,
  )
  const initial = page.waitForRequest((request) =>
    new URL(request.url()).pathname.endsWith("/directory"),
  )
  await page.goto("/project-workspace?departmentId=unsupported&view=all")
  expect(new URL((await initial).url()).searchParams.get("departmentId")).toBe(
    "",
  )
  await expect(page).toHaveURL(/\/project-workspace\?view=all$/)
  await expect(
    page.getByRole("link", { name: "Synthetic group 1", exact: true }),
  ).toBeVisible()
  await page
    .getByRole("navigation", { name: "Workspace pages" })
    .getByRole("button", { name: /page 2/i })
    .click()
  await expect(
    page.getByRole("link", { name: "Synthetic group 2", exact: true }),
  ).toBeVisible()
  const filtered = page.waitForRequest((request) => {
    const url = new URL(request.url())
    return (
      url.pathname.endsWith("/directory") &&
      url.searchParams.get("search") === "missing"
    )
  })
  await page
    .getByRole("searchbox", { name: "Search workspaces" })
    .fill("missing")
  expect(new URL((await filtered).url()).searchParams.get("page")).toBe("1")
  await expect(
    page.getByText("No workspaces match these filters", { exact: true }),
  ).toBeVisible()
  await page.getByRole("searchbox", { name: "Search workspaces" }).clear()
  const second = page.getByRole("link", {
    name: "Synthetic group 2",
    exact: true,
  })
  const pageTwo = async () => {
    await page
      .getByRole("navigation", { name: "Workspace pages" })
      .getByRole("button", { name: /page 2/i })
      .click()
    await expect(second).toBeVisible()
  }
  await pageTwo()
  const statusRequest = page.waitForRequest((request) => {
    const url = new URL(request.url())
    return (
      url.pathname.endsWith("/directory") &&
      url.searchParams.get("status") === "PLANNED"
    )
  })
  try {
    await page
      .getByRole("combobox", { name: "Filter workspaces by status" })
      .click()
    await page.getByRole("option", { name: "Planned", exact: true }).click()
    expect(new URL((await statusRequest).url()).searchParams.get("page")).toBe(
      "1",
    )
    await expect(second).toHaveCount(0)
  } finally {
    releaseStatus()
  }
  await pageTwo()
  const sortRequest = page.waitForRequest((request) => {
    const url = new URL(request.url())
    return (
      url.pathname.endsWith("/directory") &&
      url.searchParams.get("sort") === "projects"
    )
  })
  await page.getByRole("combobox", { name: "Sort workspaces" }).click()
  await page
    .getByRole("option", { name: "Most projects first", exact: true })
    .click()
  expect(new URL((await sortRequest).url()).searchParams.get("page")).toBe("1")
  await page.getByRole("button", { name: "Active", exact: true }).click()
  await expect(
    page.getByText("No active workspaces", { exact: true }),
  ).toBeVisible()
  await page.getByRole("button", { name: "Archive", exact: true }).click()
  await expect(
    page.getByText("Archive is empty", { exact: true }),
  ).toBeVisible()
  await page.unroute("**/api/project-workspace/directory?*")
  await page.route("**/api/project-workspace/directory?*", (route) =>
    route.fulfill({
      json: {
        page: 1,
        pageSize: 10,
        rows: [],
        total: 0,
        totalPages: 0,
        hasWorkspaces: false,
      },
    }),
  )
  await page.goto("/project-workspace")
  await expect(
    page.getByText("No project workspaces yet", { exact: true }),
  ).toBeVisible()
})

test("PG-053-T020 obsolete Staff sort aborts the held transport", async ({
  page,
}) => {
  test.setTimeout(80_000)
  await restoreSession(page, "STAFF")
  let release!: () => void
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route("**/api/project-workspace?**", async (route) => {
    const sort = new URL(route.request().url()).searchParams.get("sort")
    if (sort !== "most-active") await held
    await route
      .fulfill({
        json: {
          canCreate: false,
          workspaces: [
            workspace(
              "pg053-sort",
              sort === "most-active" ? "Current activity" : "Obsolete recent",
              "IN_PROGRESS",
              3,
            ),
          ],
        },
      })
      .catch((error) => {
        if (
          !/aborted|closed|disposed|invalid interception/i.test(String(error))
        )
          throw error
      })
  })
  const recent = page.waitForRequest(
    (r) => new URL(r.url()).pathname === "/api/project-workspace",
  )
  try {
    await page.goto("/project-workspace")
    const pending = await recent
    const aborted = page
      .waitForEvent("requestfailed", {
        predicate: (r) => r === pending,
        timeout: 7000,
      })
      .catch(() => null)
    await page.getByRole("combobox", { name: "Sort projects" }).click()
    await page
      .getByRole("option", { name: "Most activity", exact: true })
      .click()
    await expect(
      page.getByRole("link", { name: "Current activity", exact: true }),
    ).toBeVisible()
    expect((await aborted)?.failure()?.errorText).toMatch(/ERR_ABORTED/)
    await expect(
      page.getByRole("link", { name: "Obsolete recent", exact: true }),
    ).toHaveCount(0)
  } finally {
    release()
  }

  await test.step("independent retry after a received Staff list failure", async () => {
    const recovery = page
    const endpoint = (url: URL) => url.pathname === "/api/project-workspace"
    try {
      await recovery.unroute("**/api/project-workspace?**")
      const listReads: number[] = []
      let retryRequested = false
      await recovery.route(endpoint, async (route) => {
        const status = retryRequested ? 200 : 503
        listReads.push(status)
        await route.fulfill({
          status,
          json:
            status === 503
              ? { error: "Workspace service temporarily unavailable." }
              : {
                  canCreate: false,
                  workspaces: [
                    workspace(
                      "pg053-recovery",
                      "Recovered project",
                      "IN_PROGRESS",
                      0,
                    ),
                  ],
                },
        })
      })
      const failure = recovery.waitForResponse(
        (response) =>
          endpoint(new URL(response.url())) && response.status() === 503,
      )
      await recovery.goto("/project-workspace")
      expect(await (await failure).finished()).toBeNull()
      const retry = recovery.getByRole("button", {
        name: "Try again",
        exact: true,
      })
      await expect(retry).toBeVisible()
      retryRequested = true
      await retry.click()
      await expect(
        recovery.getByRole("link", { name: "Recovered project", exact: true }),
      ).toBeVisible()
      expect(listReads.filter((status) => status === 200)).toEqual([200])
      console.log(
        "PG-053 independent retry response statuses",
        JSON.stringify(listReads),
      )
    } finally {
      if (!recovery.isClosed()) await recovery.unroute(endpoint)
    }
  })
  await test.step("delivered obsolete payload leaves the latest rows visible", async () => {
    const lane = await page.context().newPage()
    let releaseOld!: () => void
    const heldOld = new Promise<void>((resolve) => {
      releaseOld = resolve
    })
    try {
      await restoreSession(lane, "STAFF")
      await lane.addInitScript(() => {
        const fetchNormally = window.fetch.bind(window)
        window.fetch = async (input, init) => {
          const url = new URL(
            input instanceof Request ? input.url : String(input),
            location.href,
          )
          if (
            url.pathname !== "/api/project-workspace" ||
            url.searchParams.get("sort") !== "recent"
          ) {
            return fetchNormally(input, init)
          }
          const response = await fetchNormally(input, {
            ...init,
            signal: undefined,
          })
          const readBody = response.json.bind(response)
          response.json = async () => {
            const content: unknown = await readBody()
            document.documentElement.dataset.pg053OldConsumed = "true"
            return content
          }
          return response
        }
      })
      let latestName = "Latest visible row"
      await lane.route(
        (url) => url.pathname === "/api/project-workspace",
        async (route) => {
          const obsolete =
            new URL(route.request().url()).searchParams.get("sort") === "recent"
          if (obsolete) await heldOld
          await route.fulfill({
            json: {
              canCreate: false,
              workspaces: [
                workspace(
                  "pg053-stale",
                  obsolete ? "Delivered obsolete row" : latestName,
                  "IN_PROGRESS",
                  1,
                ),
              ],
            },
          })
        },
      )
      const oldRequest = lane.waitForRequest((request) => {
        const url = new URL(request.url())
        return (
          url.pathname === "/api/project-workspace" &&
          url.searchParams.get("sort") === "recent"
        )
      })
      await lane.goto("/project-workspace")
      const old = await oldRequest
      const delivered = lane.waitForResponse(
        (response) => response.request() === old,
      )
      await lane.getByRole("combobox", { name: "Sort projects" }).click()
      await lane
        .getByRole("option", { name: "Most activity", exact: true })
        .click()
      await expect(
        lane.getByRole("link", { name: latestName, exact: true }),
      ).toBeVisible()
      releaseOld()
      expect((await delivered).status()).toBe(200)
      await expect(lane.locator("html")).toHaveAttribute(
        "data-pg053-old-consumed",
        "true",
      )
      await lane.evaluate(
        () =>
          new Promise<void>((resolve) => {
            requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
          }),
      )
      await expect(
        lane.getByRole("link", { name: latestName, exact: true }),
      ).toBeVisible()
      await expect(
        lane.getByRole("link", { name: "Delivered obsolete row", exact: true }),
      ).toHaveCount(0)
      const writer = await page.context().newPage()
      try {
        await writer.goto("/login")
        await expect(writer).toHaveURL(/\/login$/)
        await expect(
          writer.getByLabel("Email address", { exact: true }),
        ).toBeVisible()
        await lane.evaluate(() => {
          window.addEventListener("storage", (event) => {
            if (event.key === "nexus.project-workspace-list-changed") {
              document.documentElement.dataset.pg053StorageEvent = String(
                event.isTrusted,
              )
            }
          })
        })
        latestName = "Cross-tab refreshed row"
        const refreshed = lane.waitForResponse(
          (response) =>
            new URL(response.url()).pathname === "/api/project-workspace",
        )
        await writer.evaluate(() => {
          localStorage.setItem(
            "nexus.project-workspace-list-changed",
            "pg053-synthetic-change",
          )
        })
        await expect(lane.locator("html")).toHaveAttribute(
          "data-pg053-storage-event",
          "true",
        )
        expect((await refreshed).status()).toBe(200)
        await expect(
          lane.getByRole("link", { name: latestName, exact: true }),
        ).toBeVisible()
      } finally {
        await writer.close()
      }
      const oldName = latestName
      await lane
        .getByRole("button", { name: "Account menu", exact: true })
        .click()
      await lane.getByRole("menuitem", { name: "Log out", exact: true }).click()
      await expect(lane).toHaveURL(/\/internal\/login$/)
      expect(await storedTokens(lane)).toEqual([null, null])
      await expect(
        lane.getByRole("link", { name: oldName, exact: true }),
      ).toHaveCount(0)
      await mockApi(lane, "STAFF", {
        account: { id: "pg053-second-staff", fullName: "PG053 Second Staff" },
      })
      latestName = "Second account row"
      await lane.route(
        (url) => url.pathname === "/api/project-workspace",
        (route) =>
          route.fulfill({
            json: {
              canCreate: false,
              workspaces: [
                workspace("pg053-account-switch", latestName, "IN_PROGRESS", 1),
              ],
            },
          }),
      )
      await lane
        .getByLabel("Email address", { exact: true })
        .fill("pg053-second-staff@example.test")
      await lane
        .getByLabel("Password", { exact: true })
        .fill("SyntheticPG053Password!")
      await lane.getByRole("button", { name: "Sign In", exact: true }).click()
      await expect(lane).toHaveURL(/\/module$/)
      await lane.goto("/project-workspace")
      await expect(
        lane.getByRole("link", { name: latestName, exact: true }),
      ).toBeVisible()
      await expect(
        lane.getByRole("link", { name: oldName, exact: true }),
      ).toHaveCount(0)
    } finally {
      releaseOld()
      await lane.close()
    }
  })
  await test.step("Head filter cancels its obsolete directory request", async () => {
    const lane = await page.context().newPage()
    let release!: () => void
    const hold = new Promise<void>((resolve) => {
      release = resolve
    })
    try {
      await headDirectory(lane, async (query) => {
        if (!query.get("status")) await hold
      })
      const initial = lane.waitForRequest(
        (request) =>
          new URL(request.url()).pathname ===
          "/api/project-workspace/directory",
      )
      await lane.goto("/project-workspace")
      const old = await initial
      const aborted = lane.waitForEvent("requestfailed", {
        predicate: (request) => request === old,
      })
      await lane
        .getByRole("combobox", { name: "Filter workspaces by status" })
        .click()
      await lane.getByRole("option", { name: "Planned", exact: true }).click()
      await expect(
        lane.getByRole("link", { name: "Synthetic group 1", exact: true }),
      ).toBeVisible()
      expect((await aborted).failure()?.errorText).toMatch(/ERR_ABORTED/)
    } finally {
      release()
      await lane.close()
    }
  })
})

test("PG-053-T022 measured keyboard workspace row", async ({ page }) => {
  test.setTimeout(120_000)
  await headDirectory(page)
  const outcomes: {
    width: number
    documentWidth: number
    menuVisible: boolean
    actionInside: boolean
  }[] = []
  for (const width of [390, 560, 561, 767, 768, 1200, 1201, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto("/project-workspace")
    const opener = page.getByRole("button", {
      name: "More actions for Synthetic group 1",
      exact: true,
    })
    await expect(opener).toBeVisible()
    const actionInside = await opener.evaluate((button) => {
      const row = button.closest('[role="row"]')!.getBoundingClientRect()
      const action = button.getBoundingClientRect()
      return (
        action.width > 0 &&
        action.height > 0 &&
        action.left >= Math.max(0, row.left) &&
        action.right <= Math.min(window.innerWidth, row.right) &&
        action.top >= row.top &&
        action.bottom <= row.bottom
      )
    })
    expect
      .soft(actionInside, `visible action inside the row at ${width}px`)
      .toBe(true)
    for (
      let press = 0;
      press < 80 &&
      !(await opener.evaluate((el) => el === document.activeElement));
      press++
    ) {
      await page.keyboard.press("Tab")
    }
    await expect(opener).toBeFocused()
    await page.keyboard.press("Enter")
    const item = page.getByRole("menuitem", { name: "Edit project" })
    await expect
      .soft(item, `keyboard-opened Edit project at ${width}px`)
      .toBeVisible()
    const menuVisible = await item.isVisible()
    if (menuVisible) {
      await page.keyboard.press("Escape")
      await expect.soft(opener, `opener focus at ${width}px`).toBeFocused()
      await expect.soft(item, `menu dismissed at ${width}px`).toBeHidden()
      await page.keyboard.press("ArrowDown")
      await expect
        .soft(item, `action usable after dismissal at ${width}px`)
        .toBeVisible()
      await page.keyboard.press("Escape")
    }
    const documentWidth = await page.evaluate(
      () => document.documentElement.scrollWidth,
    )
    expect
      .soft(documentWidth, `document width at ${width}px`)
      .toBeLessThanOrEqual(width)
    outcomes.push({ width, documentWidth, menuVisible, actionInside })
  }
  console.log("PG-053 viewport observations", JSON.stringify(outcomes))
  await test.step("independent row geometry at the measured table boundary", async () => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto("/project-workspace")
    const table = page.getByRole("table", { name: "Project workspaces" })
    const row = table.getByRole("row").filter({
      has: page.getByRole("link", { name: "Synthetic group 1", exact: true }),
    })
    const opener = row.getByRole("button", {
      name: "More actions for Synthetic group 1",
      exact: true,
    })
    await expect(opener).toBeVisible()
    const geometry = []
    for (const target of [899, 900, 901]) {
      await page.reload()
      await expect(opener).toBeVisible()
      for (let adjustment = 0; adjustment < 5; adjustment++) {
        const actual = await table.evaluate((node) => node.clientWidth)
        if (actual === target) break
        const viewport = page.viewportSize()!
        await page.setViewportSize({
          ...viewport,
          width: viewport.width + target - actual,
        })
      }
      const measurement = await row.evaluate((element) => {
        const table = element.closest('[role="table"]')!
        const frame = element.getBoundingClientRect()
        const action = element
          .querySelector<HTMLButtonElement>(
            'button[aria-label="More actions for Synthetic group 1"]',
          )!
          .getBoundingClientRect()
        return {
          containerWidth: table.clientWidth,
          viewportWidth: window.innerWidth,
          columns:
            getComputedStyle(element).gridTemplateColumns.split(" ").length,
          actionInside:
            action.width > 0 &&
            action.height > 0 &&
            action.left >= frame.left &&
            action.right <= frame.right &&
            action.top >= frame.top &&
            action.bottom <= frame.bottom &&
            action.right <= window.innerWidth,
        }
      })
      expect
        .soft(measurement.containerWidth, "exact table container width")
        .toBe(target)
      expect
        .soft(measurement.columns, "workspace row grid columns")
        .toBe(target < 900 ? 2 : 6)
      expect
        .soft(
          measurement.actionInside,
          "visible action within the row and viewport",
        )
        .toBe(true)
      for (
        let press = 0;
        press < 60 &&
        !(await opener.evaluate((node) => node === document.activeElement));
        press++
      ) {
        await page.keyboard.press("Tab")
      }
      await expect
        .soft(opener, `keyboard focus at ${target}px container`)
        .toBeFocused()
      await page.keyboard.press("Enter")
      const action = page.getByRole("menuitem", {
        name: "Edit project",
        exact: true,
      })
      const keyboardMenu = await action
        .waitFor({ state: "visible", timeout: 5000 })
        .then(
          () => true,
          () => false,
        )
      expect
        .soft(keyboardMenu, `keyboard menu visible at ${target}px container`)
        .toBe(true)
      if (keyboardMenu) {
        await page.keyboard.press("Escape")
        await expect.soft(action).toBeHidden()
        await expect.soft(opener).toBeFocused()
        await page.keyboard.press("ArrowDown")
        await expect.soft(action).toBeVisible()
        await page.keyboard.press("Escape")
      }
      geometry.push({ target, ...measurement, keyboardMenu })
    }
    console.log("PG-053 container observations", JSON.stringify(geometry))
  })
  await test.step("archive and ordinary Staff expose only the read action", async () => {
    await page.route(
      (url) =>
        url.pathname === "/api/project-workspace/directory" &&
        url.searchParams.get("view") === "archive",
      (route) =>
        route.fulfill({
          json: {
            rows: [
              {
                id: "pg053-archived-boundary",
                rowId: "group:pg053-archived-boundary",
                kind: "group",
                name: "Archived synthetic boundary",
                clientName: "Synthetic client",
                statuses: ["CANCELLED"],
                projectCount: 1,
                departmentNames: ["Design"],
                updatedAt: timestamp,
                progress: null,
                canManage: false,
                canRename: false,
              },
            ],
            page: 1,
            pageSize: 10,
            total: 1,
            totalPages: 1,
            hasWorkspaces: true,
          },
        }),
    )
    await page.getByRole("button", { name: "Archive", exact: true }).click()
    const archived = page.getByRole("row").filter({
      has: page.getByRole("link", {
        name: "Archived synthetic boundary",
        exact: true,
      }),
    })
    await expect(
      archived.getByRole("link", {
        name: "View Archived synthetic boundary",
        exact: true,
      }),
    ).toBeVisible()
    await expect(
      archived.getByRole("button", { name: /More actions/ }),
    ).toHaveCount(0)
    const ordinary = await page.context().newPage()
    try {
      const table = await staffList(ordinary)
      const row = table.getByRole("row").filter({
        has: ordinary.getByRole("link", {
          name: "Active synthetic workspace",
          exact: true,
        }),
      })
      await expect(
        row.getByRole("link", {
          name: "View Active synthetic workspace",
          exact: true,
        }),
      ).toBeVisible()
      await expect(
        row.getByRole("button", { name: /More actions/ }),
      ).toHaveCount(0)
    } finally {
      await ordinary.close()
    }
    console.log("PG-053 archived and ordinary rows verified read-only")
  })
})

test("PG-053-T023 cancellation failure keeps the dialog actionable", async ({
  page,
}) => {
  await restoreSession(page, "STAFF", {
    account: { headOf: { id: "design", name: "Design" } },
  })
  let currentName = "Synthetic group 1"
  let cancelled = false
  const groupIdentity = "group:pg053-head-1"
  await page.route("**/api/project-workspace/directory?*", (route) =>
    route.fulfill({
      json: {
        page: 1,
        pageSize: 10,
        total: cancelled ? 1 : 2,
        totalPages: 1,
        hasWorkspaces: true,
        rows: [
          ...(cancelled ? [] : [{ id: "pg053-head-1", name: currentName }]),
          { id: "pg053-unrelated", name: "Unrelated synthetic workspace" },
        ].map(({ id, name }) => ({
          id,
          name,
          rowId: "group:" + id,
          kind: "group",
          clientName: "Synthetic client",
          statuses: ["IN_PROGRESS"],
          projectCount: 1,
          departmentNames: ["Design"],
          updatedAt: timestamp,
          progress: null,
          canManage: true,
          canRename: true,
        })),
      },
    }),
  )
  let releaseCancel!: () => void
  const holdCancel = new Promise<void>((resolve) => {
    releaseCancel = resolve
  })
  let attempts = 0
  await page.route("**/api/project-workspace/**/cancel", async (route) => {
    expect(route.request().method()).toBe("POST")
    expect(decodeURIComponent(new URL(route.request().url()).pathname)).toBe(
      "/api/project-workspace/group:pg053-head-1/cancel",
    )
    attempts++
    if (attempts === 1) await holdCancel
    else cancelled = true
    await route.fulfill(
      attempts === 1
        ? { status: 503, json: { error: "Synthetic cancellation failure" } }
        : { json: { saved: true } },
    )
  })
  await page.goto("/project-workspace")
  await page
    .getByRole("button", {
      name: "More actions for Synthetic group 1",
      exact: true,
    })
    .click()
  await page.getByRole("menuitem", { name: "Cancel project" }).click()
  const dialog = page.getByRole("dialog")
  try {
    await dialog
      .getByRole("button", { name: "Cancel project", exact: true })
      .click()
    await expect(
      dialog.getByRole("button", { name: /Cancelling/ }),
    ).toBeDisabled()
    await expect(
      dialog.getByRole("button", { name: "Keep project", exact: true }),
    ).toBeDisabled()
  } finally {
    releaseCancel()
  }
  await expect(
    dialog.getByText("Synthetic cancellation failure", { exact: true }),
  ).toBeVisible()
  await dialog
    .getByRole("button", { name: "Cancel project", exact: true })
    .click()
  await expect(dialog).toHaveCount(0)
  expect(attempts).toBe(2)
  await expect(
    page.getByRole("link", { name: "Synthetic group 1", exact: true }),
  ).toHaveCount(0)
  await expect(
    page.getByRole("link", {
      name: "Unrelated synthetic workspace",
      exact: true,
    }),
  ).toBeVisible()

  cancelled = false
  await page.reload()
  const opener = page.getByRole("button", {
    name: "More actions for Synthetic group 1",
    exact: true,
  })
  await expect(opener).toBeVisible()
  for (
    let press = 0;
    press < 40 &&
    !(await opener.evaluate((node) => node === document.activeElement));
    press++
  ) {
    await page.keyboard.press("Tab")
  }
  await expect(opener).toBeFocused()
  await page.keyboard.press("Enter")
  const edit = page.getByRole("menuitem", { name: "Edit project", exact: true })
  const keyboardMenuOpen = await edit.isVisible()
  await expect.soft(edit, "keyboard menu prerequisite").toBeVisible()
  if (keyboardMenuOpen) {
    await page.keyboard.press("ArrowDown")
    await expect.soft(edit).toBeFocused()
    await page.keyboard.press("Enter")
    await expect
      .soft(dialog.getByRole("textbox", { name: "Project name" }))
      .toBeFocused()
  } else {
    await opener.click()
    await edit.click()
  }
  await expect(dialog).toBeVisible()
  const input = dialog.getByRole("textbox", { name: "Project name" })
  await input.fill("  PG-053 renamed through dialog  ")
  let releaseRename!: () => void
  const holdRename = new Promise<void>((resolve) => {
    releaseRename = resolve
  })
  let renames = 0
  await page.route(
    (url) =>
      decodeURIComponent(url.pathname) ===
      "/api/project-workspace/" + groupIdentity,
    async (route) => {
      expect(route.request().method()).toBe("PATCH")
      expect(route.request().postDataJSON()).toEqual({
        name: "PG-053 renamed through dialog",
      })
      renames++
      if (renames === 1) {
        await holdRename
        await route.fulfill({
          status: 503,
          json: { error: "Synthetic rename failure" },
        })
      } else {
        currentName = "PG-053 renamed through dialog"
        await route.fulfill({ json: { saved: true } })
      }
    },
  )
  const save = dialog.getByRole("button", { name: "Save name", exact: true })
  try {
    await save.click()
    await expect(input).toBeDisabled()
    await expect(dialog.getByRole("button", { name: /Saving/ })).toBeDisabled()
    await expect(
      dialog.getByRole("button", { name: "Close edit project" }),
    ).toBeDisabled()
  } finally {
    releaseRename()
  }
  await expect(
    dialog.getByText("Synthetic rename failure", { exact: true }),
  ).toBeVisible()
  await expect(input).toHaveValue("  PG-053 renamed through dialog  ")
  await save.click()
  await expect(dialog).toHaveCount(0)
  await expect(
    page.getByRole("link", {
      name: "PG-053 renamed through dialog",
      exact: true,
    }),
  ).toBeVisible()
  await expect(
    page.getByRole("link", {
      name: "Unrelated synthetic workspace",
      exact: true,
    }),
  ).toBeVisible()
  expect(renames).toBe(2)
  const renamedOpener = page.getByRole("button", {
    name: "More actions for PG-053 renamed through dialog",
    exact: true,
  })
  for (const [action, title] of [
    ["Edit project", "Edit project"],
    ["Cancel project", "Cancel this project?"],
  ] as const) {
    for (
      let press = 0;
      press < 60 &&
      !(await renamedOpener.evaluate(
        (node) => node === document.activeElement,
      ));
      press++
    ) {
      await page.keyboard.press("Tab")
    }
    await expect(renamedOpener).toBeFocused()
    await page.keyboard.press("ArrowDown")
    const item = page.getByRole("menuitem", { name: action, exact: true })
    await expect(item).toBeVisible()
    for (
      let press = 0;
      press < 3 &&
      !(await item.evaluate((node) => node === document.activeElement));
      press++
    ) {
      await page.keyboard.press("ArrowDown")
    }
    await expect(item).toBeFocused()
    await page.keyboard.press("Enter")
    await expect(
      dialog.getByRole("heading", { name: title, exact: true }),
    ).toBeVisible()
    for (const key of ["Tab", "Tab", "Tab", "Tab", "Shift+Tab", "Shift+Tab"]) {
      await page.keyboard.press(key)
      expect(
        await dialog.evaluate((node) => node.contains(document.activeElement)),
      ).toBe(true)
    }
    await page.keyboard.press("Escape")
    await expect(dialog).toHaveCount(0)
  }
})

test("PG-053-T024 workspace setup transitions a virtual project into a persisted group", async ({
  page,
}) => {
  await restoreSession(page, "STAFF", {
    account: { headOf: { id: "design", name: "Design" } },
  })
  const common: Omit<
    WorkspaceDirectoryRow,
    "rowId" | "kind" | "name" | "canRename"
  > = {
    id: "project-1",
    clientName: "Client Name",
    statuses: ["PLANNED"],
    projectCount: 1,
    departmentNames: ["Design"],
    updatedAt: "2026-11-09T00:00:00Z",
    progress: null,
    canManage: true,
  }
  const virtualProject: WorkspaceDirectoryRow = {
    ...common,
    rowId: "ungrouped-project:project-1",
    kind: "ungrouped-project",
    name: "Campaign project",
    canRename: false,
  }
  const persistedGroup: WorkspaceDirectoryRow = {
    ...common,
    id: "group-1",
    rowId: "group:group-1",
    kind: "group",
    name: "Campaign project",
    canRename: true,
  }
  const directoryRequests: URLSearchParams[] = []
  const detailRequests: string[] = []
  const preloads: string[] = []
  let preloadMode: "held" | "empty" | "ready" = "held"
  let releasePreloads!: () => void
  const heldPreloads = new Promise<void>((resolve) => {
    releasePreloads = resolve
  })
  let created = false
  let createCount = 0
  let submitAttempts = 0
  await page.route("**/api/project-workspace**", async (route) => {
    const url = new URL(route.request().url())
    const path = decodeURIComponent(url.pathname)
    if (path.endsWith("/approved-bookings") || path.endsWith("/templates")) {
      preloads.push(path)
      if (preloadMode === "held") {
        await heldPreloads
        await route.abort().catch(() => undefined)
        return
      }
      if (preloadMode === "empty" && path.endsWith("/approved-bookings")) {
        return route.fulfill({ json: [] })
      }
    }
    if (path.endsWith("/directory")) {
      directoryRequests.push(url.searchParams)
      const row = created ? persistedGroup : virtualProject
      return route.fulfill({
        json: {
          rows: [row],
          page: 1,
          pageSize: 10,
          total: 1,
          totalPages: 1,
          hasWorkspaces: true,
        },
      })
    }
    if (path.endsWith("/approved-bookings"))
      return route.fulfill({
        json: [
          {
            projectId: "project-1",
            requestId: "request-1",
            name: "Campaign project",
            serviceName: "Campaign design",
            referenceNumber: "REQ-1",
            workflowState: "APPROVED",
            conversationId: null,
            client: { id: "client-1", fullName: "Client Name" },
          },
          {
            projectId: "project-2",
            requestId: "request-2",
            name: "Second campaign",
            serviceName: "Campaign review",
            referenceNumber: "REQ-2",
            workflowState: "APPROVED",
            conversationId: null,
            client: { id: "client-1", fullName: "Client Name" },
          },
        ],
      })
    if (path.endsWith("/templates"))
      return route.fulfill({
        json: [
          {
            key: "starter",
            name: "Starter plan",
            type: "Basic",
            description: "A simple first plan.",
            recommendedFor: [],
            phases: [
              { title: "Plan", tasks: [{ title: "Scope", role: "Lead" }] },
            ],
          },
          {
            key: "blank-custom",
            name: "Custom plan",
            type: "Custom",
            description: "Build a custom plan.",
            recommendedFor: [],
            phases: [],
          },
        ],
      })
    if (
      path === "/api/project-workspace" &&
      route.request().method() === "POST"
    ) {
      submitAttempts++
      expect(route.request().postDataJSON()).toEqual({
        requestIds: ["request-1"],
        structure: "SEPARATE",
        name: "",
        templateKeys: { "request-1": "starter" },
        customPlans: {},
      })
      if (submitAttempts === 1) {
        return route.fulfill({
          status: 503,
          json: { error: "Synthetic setup failure" },
        })
      }
      created = true
      createCount += 1
      return route.fulfill({
        status: 201,
        json: { workspaces: [{ id: "group-1", name: "Campaign project" }] },
      })
    }
    if (path.endsWith("/group:group-1")) {
      detailRequests.push(path)
      return route.fulfill({
        json: {
          id: "group:group-1",
          name: "Campaign project",
          status: "PLANNED",
          structure: "SEPARATE",
          client: { id: "client-1", fullName: "Client Name" },
          updatedAt: "2026-11-09T00:00:00Z",
          activityCount: 0,
          canCreate: true,
          canManage: true,
          canRename: true,
          workstreams: [],
          activity: [],
        },
      })
    }
    return route.fallback()
  })

  await page.goto("/project-workspace?search=Campaign&sort=name")
  await expect(
    page.getByRole("link", { name: "Campaign project", exact: true }),
  ).toBeVisible()
  const setup = page.getByRole("button", { name: "Set up workspace" })
  const panel = page.getByRole("dialog")
  const close = page.getByRole("button", { name: "Close workspace setup" })
  expect(preloads).toEqual([])
  const paths = [
    "/api/project-workspace/approved-bookings",
    "/api/project-workspace/templates",
  ]
  const initialRequests = paths.map((path) =>
    page.waitForRequest((request) => new URL(request.url()).pathname === path),
  )
  const abortedOnClose = new Set<string>()
  let closing = false
  page.on("requestfailed", (request) => {
    const pathname = new URL(request.url()).pathname
    if (
      closing &&
      paths.includes(pathname) &&
      request.failure()?.errorText.includes("ERR_ABORTED")
    ) {
      abortedOnClose.add(pathname)
    }
  })
  try {
    await setup.click()
    await Promise.all(initialRequests)
    closing = true
    await close.click()
    await expect(panel).toHaveCount(0)
    await expect.poll(() => [...abortedOnClose].sort()).toEqual(paths)
  } finally {
    closing = false
    releasePreloads()
  }
  preloadMode = "empty"
  await setup.click()
  await expect(
    panel.getByRole("heading", { name: "No bookings ready for setup" }),
  ).toBeVisible()
  await expect(panel.getByRole("button", { name: "Continue" })).toBeDisabled()
  await close.click()
  await expect(panel).toHaveCount(0)
  preloadMode = "ready"
  await setup.click()
  await expect(panel.getByRole("checkbox")).toHaveCount(2)
  await panel.getByRole("button", { name: "Continue" }).click()
  await expect(
    panel.getByText("Choose at least one approved booking to continue."),
  ).toBeVisible()
  await panel.getByRole("checkbox").first().check()
  await panel.getByRole("checkbox").last().check()
  await panel.getByRole("button", { name: "Continue" }).click()
  await panel
    .getByRole("button", { name: /One project, multiple services/ })
    .click()
  await panel.getByLabel("Project name").fill(" ")
  await panel.getByRole("button", { name: "Continue" }).click()
  await expect(
    panel.getByText("Enter a project name with at least 2 characters."),
  ).toBeVisible()
  await panel.getByLabel("Project name").fill("Synthetic multi-workstream")
  await panel.getByRole("button", { name: "Continue" }).click()
  await panel
    .getByRole("button", { name: /Custom plan/ })
    .first()
    .click()
  await expect(
    panel.getByRole("heading", { name: "Build your custom plan" }),
  ).toBeVisible()
  const phaseName = panel.getByRole("textbox", { name: "Phase 1 name" })
  await expect(phaseName).toHaveValue("Planning")
  await expect(
    panel.getByRole("button", { name: "Remove phase", exact: true }),
  ).toBeDisabled()
  await phaseName.clear()
  await panel.getByRole("button", { name: "Review" }).click()
  await expect(
    panel.getByText("Name every phase in the custom plan for Campaign design."),
  ).toBeVisible()
  await panel.getByRole("textbox", { name: "Phase 1 name" }).fill("Delivery")
  await panel.getByRole("button", { name: /Add task/ }).click()
  await expect(panel.getByRole("textbox", { name: "Task name" })).toBeVisible()
  await panel.getByRole("button", { name: "Review" }).click()
  await expect(
    panel.getByText("Finish or remove every blank task in Campaign design."),
  ).toBeVisible()
  await close.click()
  await expect(panel).toHaveCount(0)
  await setup.click()
  await panel.getByRole("checkbox").first().check()
  await page.getByRole("button", { name: "Continue" }).click()
  await page.getByRole("button", { name: "Continue" }).click()
  await page.getByRole("button", { name: /Starter plan/ }).click()
  await page.getByRole("button", { name: "Review" }).click()
  await page.getByRole("button", { name: "Create workspace" }).click()
  await expect(
    panel.getByText("Synthetic setup failure", { exact: true }),
  ).toBeVisible()
  await expect(
    panel.getByRole("heading", { name: "Review project setup" }),
  ).toBeVisible()
  await expect(panel.getByText("Starter plan", { exact: true })).toBeVisible()
  await page.getByRole("button", { name: "Create workspace" }).click()

  await expect(page).toHaveURL(
    /\/project-workspace\/group%3Agroup-1\?search=Campaign&sort=name/,
  )
  await expect(
    page.getByRole("heading", { name: "Campaign project", exact: true }),
  ).toBeVisible()
  expect(createCount).toBe(1)
  expect(submitAttempts).toBe(2)
  await page.waitForLoadState("networkidle")
  expect(new Set(detailRequests)).toEqual(
    new Set(["/api/project-workspace/group:group-1"]),
  )
  await page
    .getByRole("navigation", { name: "Breadcrumb" })
    .getByRole("link", { name: "Project Workspace" })
    .click()
  await expect(page).toHaveURL(/\/project-workspace\?search=Campaign&sort=name/)
  await expect(
    page.getByRole("link", { name: "Campaign project", exact: true }),
  ).toBeVisible()
  expect(directoryRequests.at(-1)?.get("search")).toBe("Campaign")
  expect(directoryRequests.at(-1)?.get("sort")).toBe("name")
  await expect(
    page.getByRole("button", { name: "More actions for Campaign project" }),
  ).toBeVisible()
  expect(persistedGroup.kind).toBe("group")
  expect(virtualProject.kind).toBe("ungrouped-project")
})
