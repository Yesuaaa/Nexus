import { readFile } from "node:fs/promises"
import { expect, test, type Page } from "@playwright/test"
import type { ProjectWorkspaceDetail } from "../../src/features/project-workspace/api/project-workspace-api"
import { dropBoardTask } from "./board-test-support"
import {
  accountFor,
  configureRegressionTest,
  mockApi,
  restoreSession,
} from "../regression-support"

configureRegressionTest()

const rawId = "pg054-synthetic"
const timestamp = "2026-01-10T08:00:00.000Z"
const groupPath = "/project-workspace/group%3A" + rawId
const projectPath = "/project-workspace/ungrouped-project%3A" + rawId
const head = {
  account: { headOf: { id: "pg054-department", name: "Synthetic" } },
}

function workspace(
  kind: "group" | "ungrouped-project",
  eligible = true,
): ProjectWorkspaceDetail {
  return {
    id: rawId,
    rowId: `${kind}:${rawId}`,
    kind,
    name: kind === "group" ? "Synthetic group A" : "Synthetic project B",
    structure: "SEPARATE",
    status: "IN_PROGRESS",
    client: { id: "pg054-client", fullName: "Synthetic Client" },
    updatedAt: timestamp,
    activityCount: 0,
    canCreate: false,
    canManage: eligible,
    canRename: eligible,
    activity: [],
    workstreams: [
      {
        id: "pg054-project+detail",
        requestId: "pg054-request",
        name: "Synthetic workstream",
        description: "Synthetic workstream description",
        serviceName: "Synthetic service",
        referenceNumber: "PG054-0001",
        workflowState: "ACTIVE_PROJECT",
        status: "IN_PROGRESS",
        startDate: eligible ? timestamp : null,
        createdAt: timestamp,
        updatedAt: timestamp,
        templateKey: "blank-custom",
        taskCount: 0,
        completedTaskCount: 0,
        plan: { phases: [] },
        milestones: [],
        staff: [],
        canUploadDeliverables: eligible,
        canAssign: eligible,
        isDepartmentHead: eligible,
      },
    ],
  }
}

function title(page: Page, name: string) {
  return page.getByRole("main").getByRole("heading", { name, exact: true })
}

async function observeDetails(page: Page, eligible = true) {
  const receipts: { method: string; pathname: string }[] = []
  await page.route("**/api/project-workspace/*", async (route) => {
    const { pathname } = new URL(route.request().url())
    const method = route.request().method()
    receipts.push({ method, pathname })
    if (method === "GET" && pathname === "/api" + groupPath)
      return route.fulfill({ json: workspace("group", eligible) })
    if (method === "GET" && pathname === "/api" + projectPath)
      return route.fulfill({ json: workspace("ungrouped-project", eligible) })
    return route.fallback()
  })
  return receipts
}

test("workspace Messages opens solo chats and offers both channels for teams", async ({
  page,
}) => {
  await restoreSession(page, "STAFF", head)
  const detail = workspace("group")
  const stream = detail.workstreams[0]
  const employee = {
    id: "employee-1",
    fullName: "First Staff",
    position: null,
    status: "ACTIVE",
    profileSpecialties: [],
    approvedAt: timestamp,
    isTeamLead: false,
  }
  stream.staff = [employee]
  let failClientChat = true
  await page.route("**/api" + groupPath, (route) =>
    route.fulfill({ json: detail }),
  )
  for (const [base, room] of [
    ["project-conversations", encodeURIComponent(stream.id)],
    ["internal-conversations", "staff-chat-1"],
  ]) {
    await page.route(`**/api/${base}/${room}/events`, (route) =>
      route.fulfill({
        contentType: "text/event-stream",
        body: "event: connected\ndata: {}\n\n",
      }),
    )
    await page.route(`**/api/${base}/${room}`, (route) => {
      if (base === "project-conversations" && failClientChat) {
        return route.fulfill({
          status: 503,
          json: { error: "Synthetic chat unavailable" },
        })
      }
      return route.fulfill({
        json: {
          conversation: { fullName: "Synthetic workstream" },
          messages: [],
          nextCursor: null,
          canSend: true,
        },
      })
    })
  }
  await page.goto(groupPath + "?tab=messages")
  await expect(
    page.getByRole("heading", { name: "Synthetic group A", exact: true }),
  ).toHaveCount(0)
  const clientChat = page.getByRole("region", {
    name: "Project conversation",
    exact: true,
  })
  await expect(clientChat.getByRole("alert")).toContainText(
    "Couldn't load this conversation.",
  )
  failClientChat = false
  await clientChat.getByRole("button", { name: "Try again" }).click()
  await expect(
    clientChat.getByText("No messages yet. Start the conversation below."),
  ).toBeVisible()
  await expect(
    page.getByRole("link", { name: "Client-staff chat" }),
  ).toHaveCount(0)

  stream.staff.push({ ...employee, id: "employee-2", fullName: "Second Staff" })
  stream.staffChatId = "staff-chat-1"
  await page.reload()
  const chatOptions = page.getByRole("region", { name: "Project chat options" })
  const staffOption = page.getByRole("link", {
    name: "Staff-only project chat",
  })
  const clientOption = page.getByRole("link", { name: "Client-staff chat" })
  await expect(staffOption).toBeVisible()
  await expect(clientOption).toBeVisible()
  await expect(staffOption).toHaveCSS("border-top-width", "0px")
  await expect(clientOption).toHaveCSS("border-top-width", "0px")
  await expect(staffOption).toHaveCSS("background-color", "rgba(0, 0, 0, 0)")
  await expect(clientOption).toHaveCSS("background-color", "rgba(0, 0, 0, 0)")
  const [staffBox, clientBox, mainBox, optionsBox] = await Promise.all([
    staffOption.boundingBox(),
    clientOption.boundingBox(),
    page.getByRole("main").boundingBox(),
    chatOptions.boundingBox(),
  ])
  expect(optionsBox!.width).toBeCloseTo(mainBox!.width - 2, 0)
  expect(optionsBox!.height).toBeCloseTo(mainBox!.height - 2, 0)
  expect(staffBox!.y).toBeCloseTo(clientBox!.y, 0)
  expect((staffBox!.x + clientBox!.x + clientBox!.width) / 2).toBeCloseTo(
    mainBox!.x + mainBox!.width / 2,
    0,
  )
  expect(staffBox!.y + staffBox!.height / 2).toBeCloseTo(
    mainBox!.y + mainBox!.height / 2,
    0,
  )
  await clientOption.click()
  await expect(
    page.getByRole("region", { name: "Project conversation", exact: true }),
  ).toBeVisible()
  await page.getByRole("link", { name: "Back to chat options" }).click()
  await page.getByRole("link", { name: "Staff-only project chat" }).click()
  const staffChat = page.getByRole("region", {
    name: "Internal conversation",
    exact: true,
  })
  await expect(
    staffChat.getByText("No messages yet. Start the conversation below."),
  ).toBeVisible()
  await expect(page).toHaveURL(/tab=messages.*chat=staff/)
})

test("PG-054-T021 portal roles and typed detail navigation", async ({
  browser,
  browserName,
}, info) => {
  test.setTimeout(100_000)
  expect(browserName).toBe("chromium")
  async function lane(label: string, run: (page: Page) => Promise<void>) {
    await test.step(label, async () => {
      const page = await browser.newPage({ baseURL: "http://127.0.0.1:31854" })
      try {
        await run(page)
      } catch (error) {
        expect.soft(error, label).toBeUndefined()
      } finally {
        await page.close()
      }
    })
  }
  const attach = (label: string, value: unknown) =>
    info.attach(label, {
      body: JSON.stringify(value),
      contentType: "application/json",
    })

  for (const [path, label, options] of [
    [groupPath, "Synthetic group A", head],
    [projectPath, "Synthetic project B", undefined],
  ] as const) {
    await lane("V125 " + path, async (page) => {
      await restoreSession(page, "STAFF", options)
      const receipts = await observeDetails(page, options !== undefined)
      await page.goto(path)
      await expect(title(page, label)).toBeVisible()
      await attach("V125", receipts)
      expect(receipts).toContainEqual({
        method: "GET",
        pathname: "/api" + path,
      })
    })
  }
  for (const role of ["anonymous", "ADMIN", "SUPERADMIN"] as const) {
    const id = role === "anonymous" ? "V126" : "V127"
    await lane(id + " " + role, async (page) => {
      if (role === "anonymous") await mockApi(page, "STAFF")
      else await restoreSession(page, role)
      const requests = await observeDetails(page)
      await page.goto(groupPath)
      await expect(page).toHaveURL(
        role === "anonymous" ? /\/login(?:\?|$)/ : /\/module(?:\?|$)/,
      )
      await attach(id, { role, url: page.url(), requests })
      expect(requests).toEqual([])
    })
  }
  await lane("V128 supported tab", async (page) => {
    await restoreSession(page, "STAFF", head)
    await observeDetails(page)
    await page.goto(groupPath)
    const entry = page.getByRole("main").locator('a[href$="?tab=work"]').first()
    await entry.click({ timeout: 5000 })
    await expect(page).toHaveURL(/\/group%3Apg054-synthetic\?tab=work$/)
    await expect(title(page, "Work")).toBeVisible()
    await attach("V128", { url: page.url() })
  })
  await lane("V129 canonical breadcrumb", async (page) => {
    await restoreSession(page, "STAFF", head)
    await observeDetails(page)
    await page.goto(groupPath + "?search=synthetic&page=2&tab=team")
    const breadcrumb = page
      .getByRole("navigation", { name: "Breadcrumb" })
      .getByRole("link", { name: "Project Workspace", exact: true })
    const href = await breadcrumb.getAttribute("href")
    await attach("V129", { href })
    expect(href).toBe("/project-workspace?search=synthetic&page=2")
  })
  for (const eligible of [true, false]) {
    await lane("V130 chat " + eligible, async (page) => {
      await restoreSession(page, "STAFF", head)
      await observeDetails(page, eligible)
      await page.goto(groupPath)
      await expect(title(page, "Synthetic group A")).toBeVisible()
      const chat = page
        .getByRole("main")
        .getByRole("link", { name: /Chat with client/ })
      if (eligible)
        await expect(chat).toHaveAttribute(
          "href",
          "/messages?project=pg054-project%2Bdetail&workspace=group%3Apg054-synthetic",
        )
      else await expect(chat).toHaveCount(0)
      await attach("V130", {
        eligible,
        hrefs: await chat.evaluateAll((links) =>
          links.map((link) => link.getAttribute("href")),
        ),
      })
    })
  }
  await lane("V131 unrelated tab", async (page) => {
    await restoreSession(page, "STAFF", head)
    const receipts = await observeDetails(page)
    await page.goto(projectPath + "?tab=unsupported")
    await expect(title(page, "Synthetic project B")).toBeVisible()
    await expect(
      page.getByRole("main").getByRole("link", { name: /Chat with client/ }),
    ).toBeVisible()
    expect(receipts).toContainEqual({
      method: "GET",
      pathname: "/api" + projectPath,
    })
    await attach("V131", { url: page.url(), receipts })
  })
})

function deferred() {
  let release!: () => void
  const waiting = new Promise<void>((resolve) => {
    release = resolve
  })
  return { waiting, release }
}

test("PG-054-T022 detail abort and stale-response rejection", async ({
  browser,
}, info) => {
  test.setTimeout(100_000)
  const origin = "http://127.0.0.1:31854"
  async function lane(label: string, run: (page: Page) => Promise<void>) {
    await test.step(label, async () => {
      const page = await browser.newPage({ baseURL: origin })
      try {
        await restoreSession(page, "STAFF", head)
        await run(page)
      } catch (error) {
        expect.soft(error, label).toBeUndefined()
      } finally {
        await page.close()
      }
    })
  }
  for (const positiveDelivery of [false, true]) {
    const variants = positiveDelivery ? "V133 V134" : "V132"
    await lane(variants, async (page) => {
      const oldEndpoint = "/api" + groupPath
      const destination = workspace("ungrouped-project")
      const entered = deferred()
      const releaseResponse = deferred()
      const completed = deferred()
      await observeDetails(page)
      await page.route("**/api/project-workspace/directory?*", (route) =>
        route.fulfill({
          json: {
            page: 1,
            pageSize: 10,
            total: 1,
            totalPages: 1,
            hasWorkspaces: true,
            rows: [
              {
                id: rawId,
                rowId: destination.rowId,
                kind: destination.kind,
                name: destination.name,
                clientName: destination.client?.fullName ?? null,
                statuses: ["IN_PROGRESS"],
                projectCount: 1,
                departmentNames: ["Synthetic"],
                updatedAt: timestamp,
                progress: null,
                canManage: true,
                canRename: true,
              },
            ],
          },
        }),
      )
      if (positiveDelivery) {
        await page.addInitScript((oldEndpoint) => {
          const fetchOriginal = window.fetch.bind(window)
          window.fetch = async (input, init) => {
            const url = new URL(
              input instanceof Request ? input.url : input.toString(),
              location.href,
            )
            if (url.pathname !== oldEndpoint) return fetchOriginal(input, init)
            const response = await fetchOriginal(input, {
              ...init,
              signal: null,
            })
            const readJson = response.json.bind(response)
            response.json = async () => {
              const value: unknown = await readJson()
              document.documentElement.dataset.pg054OldConsumed = "yes"
              return value
            }
            return response
          }
          const inspect = () => {
            if (document.body?.textContent?.includes("Synthetic group A")) {
              document.documentElement.dataset.pg054OldRendered = "yes"
            }
          }
          new MutationObserver(inspect).observe(document, {
            childList: true,
            subtree: true,
            characterData: true,
          })
        }, oldEndpoint)
      }
      const responseResult = positiveDelivery
        ? page.waitForResponse(
            (response) => new URL(response.url()).pathname === oldEndpoint,
            { timeout: 18_000 },
          )
        : page.waitForEvent("requestfailed", {
            predicate: (request) =>
              new URL(request.url()).pathname === oldEndpoint,
            timeout: 18_000,
          })
      // Mark the pending observer handled until control reaches its assertion.
      void responseResult.catch(() => {})
      await page.route(
        (url) => url.pathname === oldEndpoint,
        async (route) => {
          entered.release()
          try {
            await releaseResponse.waiting
            if (positiveDelivery)
              await route.fulfill({ status: 200, json: workspace("group") })
            else await route.abort().catch(() => {})
          } finally {
            completed.release()
          }
        },
      )
      try {
        await page.goto(groupPath)
        await Promise.race([
          entered.waiting,
          new Promise<void>((_, reject) =>
            setTimeout(
              () => reject(new Error("old request not observed")),
              8000,
            ),
          ),
        ])
        await page
          .getByRole("navigation", { name: "Breadcrumb" })
          .getByRole("link", { name: "Project Workspace", exact: true })
          .click({ timeout: 5000 })
        await page
          .getByRole("link", { name: destination.name, exact: true })
          .click({ timeout: 10000 })
        await expect(title(page, destination.name)).toBeVisible()
        if (positiveDelivery) {
          releaseResponse.release()
          const response = await responseResult
          expect("status" in response && response.status()).toBe(200)
          await expect(page.locator("html")).toHaveAttribute(
            "data-pg054-old-consumed",
            "yes",
          )
          await expect(page.locator("html")).not.toHaveAttribute(
            "data-pg054-old-rendered",
            "yes",
          )
          await expect(title(page, destination.name)).toBeVisible()
          await info.attach(variants, {
            body: JSON.stringify({
              deliveredStatus: 200,
              consumed: true,
              staleRendered: false,
              url: page.url(),
            }),
            contentType: "application/json",
          })
        } else {
          const request = await responseResult
          const error =
            "failure" in request ? request.failure()?.errorText : undefined
          expect(error).toBe("net::ERR_ABORTED")
          await info.attach(variants, {
            body: JSON.stringify({ error, url: page.url() }),
            contentType: "application/json",
          })
        }
      } finally {
        releaseResponse.release()
      }
      await completed.waiting
    })
  }
  await lane("V135 retry after 503", async (page) => {
    let allowSuccess = false
    const receipts = await observeDetails(page)
    await page.route(
      (url) => url.pathname === "/api" + groupPath,
      async (route) => {
        if (allowSuccess) return route.fallback()

        return route.fulfill({
          status: 503,
          json: { error: "Synthetic workspace temporarily unavailable" },
        })
      },
    )
    await page.goto(groupPath)
    const main = page.getByRole("main")
    await expect(main.getByRole("alert")).toContainText(
      "Synthetic workspace temporarily unavailable",
    )
    allowSuccess = true
    await main.getByRole("button", { name: "Try again", exact: true }).click()
    await expect(title(page, "Synthetic group A")).toBeVisible()
    await expect(main.getByRole("alert")).toHaveCount(0)
    await info.attach("V135", {
      body: JSON.stringify(receipts),
      contentType: "application/json",
    })
  })
  await lane("V137 same-resource tab", async (page) => {
    const receipts = await observeDetails(page)
    await page.goto(groupPath)
    await expect(title(page, "Synthetic group A")).toBeVisible()
    await page
      .getByRole("main")
      .getByRole("link", { name: "View work", exact: true })
      .first()
      .click()
    await expect(page).toHaveURL(/\/group%3Apg054-synthetic\?tab=work$/)
    await expect(title(page, "Synthetic group A")).toBeVisible()
    expect(receipts.length).toBeGreaterThan(0)
    expect(
      receipts.every((receipt) => receipt.pathname === "/api" + groupPath),
    ).toBe(true)
    await info.attach("V137", {
      body: JSON.stringify({ url: page.url(), receipts }),
      contentType: "application/json",
    })
  })
  await lane("V136 logout and second STAFF login", async (page) => {
    const different = accountFor("STAFF", {
      id: "pg054-second-staff",
      fullName: "Synthetic Second Staff",
      email: "pg054-second@example.test",
    })
    let signedInAgain = false
    let signedOut = false
    await mockApi(page, "STAFF", {
      account: head.account,
      accessToken: () =>
        signedInAgain ? "pg054-second-session" : "test-session",
    })
    await page.route("**/api/auth/logout", async (route) => {
      expect(route.request().method()).toBe("POST")
      signedOut = true
      await route.fulfill({ status: 204 })
    })
    const requests: { path: string; actor: string }[] = []
    await page.route("**/api/auth/login", async (route) => {
      expect(route.request().method()).toBe("POST")
      expect(route.request().postDataJSON()).toMatchObject({
        email: different.email,
      })
      signedInAgain = true
      await route.fulfill({
        json: {
          user: different,
          token: "pg054-second-session",
          refreshToken: "pg054-second-refresh",
          expiresIn: 900,
        },
      })
    })
    await page.route("**/api/auth/me", async (route) => {
      if (!signedInAgain) return route.fallback()
      expect(route.request().headers().authorization).toBe(
        "Bearer pg054-second-session",
      )
      await route.fulfill({ json: { user: different } })
    })
    await page.route(
      (url) => url.pathname === "/api" + groupPath,
      async (route) => {
        const actor = route.request().headers().authorization
        requests.push({ path: new URL(route.request().url()).pathname, actor })
        return route.fulfill({
          json: {
            ...workspace("group"),
            name: signedInAgain
              ? "Synthetic second staff DTO"
              : "Synthetic group A",
          },
        })
      },
    )
    await page.route("**/api/**", async (route) => {
      const request = route.request()
      const { pathname } = new URL(request.url())
      if (
        signedOut &&
        !request.headers().authorization &&
        !["/api/auth/login", "/api/auth/logout"].includes(pathname)
      ) {
        return route.fulfill({
          status: 401,
          json: { error: "Synthetic session signed out" },
        })
      }
      return route.fallback()
    })
    await page.goto(groupPath)
    await expect(title(page, "Synthetic group A")).toBeVisible()
    await page.getByRole("button", { name: "Account menu" }).click()
    await page.getByRole("menuitem", { name: "Log out", exact: true }).click()
    await expect(page).toHaveURL(/\/login(?:\?|$)/)
    await expect(title(page, "Synthetic group A")).toHaveCount(0)
    expect(
      await page.evaluate(() => sessionStorage.getItem("nexus.auth.token")),
    ).toBeNull()
    await page
      .getByLabel("Email address", { exact: true })
      .fill(different.email!)
    await page
      .getByLabel("Password", { exact: true })
      .fill("PG054-Synthetic-Password-12!")
    await page
      .getByRole("button", { name: "Sign In", exact: true })
      .click({ timeout: 5000 })
    await expect(
      page.getByRole("button", { name: "Account menu" }),
    ).toBeVisible()
    await page.goto(groupPath)
    await expect(title(page, "Synthetic second staff DTO")).toBeVisible()
    await expect(title(page, "Synthetic group A")).toHaveCount(0)
    expect(requests.at(-1)?.actor).toBe("Bearer pg054-second-session")
    await info.attach("V136", {
      body: JSON.stringify({ actor: different.id, oldContentCleared: true }),
      contentType: "application/json",
    })
  })
})

function boardWorkspace() {
  const detail = workspace("group")
  const active = detail.workstreams[0]
  const task = (id: string, title: string) => ({
    id,
    title,
    status: "NOT_STARTED" as const,
    employeeId: null,
    role: "Reviewer",
    dueDate: null,
  })
  active.plan = {
    phases: [
      {
        id: "phase",
        title: "Planning",
        tasks: [
          task("active", "Synthetic active task"),
          task("sibling", "Synthetic sibling"),
        ],
      },
    ],
  }
  active.taskCount = 2
  detail.workstreams.push({
    ...active,
    id: "terminal",
    name: "Synthetic terminal stream",
    status: "COMPLETED",
    taskCount: 1,
    plan: {
      phases: [
        {
          id: "terminal-phase",
          title: "Terminal planning",
          tasks: [task("done", "Synthetic terminal task")],
        },
      ],
    },
  })
  return detail
}

test("PG-054-T026 scoped Board and task recovery", async ({ page }, info) => {
  test.setTimeout(60_000)
  await restoreSession(page, "STAFF", head)
  const fixture = boardWorkspace()
  const stream = fixture.workstreams[0]
  const originalTask = stream.plan!.phases[0].tasks[0]
  const endpoint = "/api" + groupPath
  const taskPath = endpoint + "/projects/pg054-project%2Bdetail/tasks/active"
  fixture.kanbanColumns = [{ id: "review", name: "Synthetic Review" }]
  fixture.kanbanAssignments = [
    { projectId: stream.id, taskId: "sibling", columnId: "review" },
  ]
  const writes: {
    method: string
    path: string
    body: unknown
    status: number
  }[] = []
  let failure = true
  await page.route("**/api/project-workspace/**", async (route) => {
    const request = route.request()
    const { pathname } = new URL(request.url())
    if (request.method() === "GET" && pathname === endpoint)
      return route.fulfill({ json: fixture })
    if (
      request.method() === "DELETE" &&
      pathname === endpoint + "/columns/review"
    ) {
      writes.push({ method: "DELETE", path: pathname, body: null, status: 200 })
      fixture.kanbanColumns = []
      fixture.kanbanAssignments = []
      return route.fulfill({ json: fixture })
    }
    if (request.method() !== "PATCH" || pathname !== taskPath)
      return route.fallback()
    const body = request.postDataJSON() as { status: "IN_PROGRESS" }
    const status = failure ? 500 : 200
    writes.push({ method: request.method(), path: pathname, body, status })
    if (failure)
      return route.fulfill({
        status,
        json: { error: "Synthetic task save failed" },
      })
    stream.plan!.phases[0].tasks[0] = { ...originalTask, status: body.status }
    return route.fulfill({ json: fixture })
  })
  await page.goto(groupPath + "?tab=work")
  const main = page.getByRole("main")
  const board = main.getByRole("tab", { name: "Board", exact: true })
  const list = main.getByRole("tab", { name: "List", exact: true })
  const lastColumn = main.getByRole("region", {
    name: "In progress",
    exact: true,
  })
  const firstColumn = main.getByRole("region", {
    name: "Not started",
    exact: true,
  })
  await test.step("V147 mounted List and Board", async () => {
    await expect(list).toHaveAttribute("aria-selected", "true")
    await expect(
      main.getByText(stream.serviceName, { exact: true }).first(),
    ).toBeVisible()
    await board.click()
    await expect(board).toHaveAttribute("aria-selected", "true")
    await expect(firstColumn).toContainText("Synthetic active task")
  })
  await test.step("V152 filters loaded tasks", async () => {
    const search = main.getByLabel("Search tasks", { exact: true })
    await search.fill("Synthetic sibling")
    await expect(
      main.getByRole("button", { name: "View Synthetic sibling" }),
    ).toBeVisible()
    await expect(
      main.getByRole("button", { name: "View Synthetic active task" }),
    ).toHaveCount(0)
    await search.clear()
  })
  await test.step("V150 custom deletion restores default lane", async () => {
    const custom = main.getByRole("region", { name: "Synthetic Review" })
    await expect(custom).toContainText("Synthetic sibling")
    await custom
      .getByRole("button", { name: "Manage Synthetic Review" })
      .click()
    await page
      .getByRole("menuitem", { name: "Delete column", exact: true })
      .click()
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Delete column", exact: true })
      .click()
    await expect(custom).toHaveCount(0)
    await expect(firstColumn).toContainText("Synthetic sibling")
    expect(writes).toContainEqual({
      method: "DELETE",
      path: endpoint + "/columns/review",
      body: null,
      status: 200,
    })
  })
  const move = main.getByRole("button", {
    name: "View Synthetic active task",
  })
  await test.step("V151 terminal controls", async () => {
    await expect(
      main.getByRole("article").filter({ hasText: "Synthetic terminal task" }),
    ).toHaveAttribute("draggable", "false")
  })
  await test.step("V148 V149 task movement and recovery", async () => {
    await dropBoardTask(move, lastColumn)
    await expect(main.getByRole("alert")).toContainText(
      "Synthetic task save failed",
    )
    await expect(firstColumn).toContainText("Synthetic active task")
    failure = false
    await dropBoardTask(move, lastColumn)
    await expect(lastColumn).toContainText("Synthetic active task")
    expect(writes.filter(({ method }) => method === "PATCH")).toEqual([
      {
        method: "PATCH",
        path: taskPath,
        body: { status: "IN_PROGRESS", columnId: null },
        status: 500,
      },
      {
        method: "PATCH",
        path: taskPath,
        body: { status: "IN_PROGRESS", columnId: null },
        status: 200,
      },
    ])
  })
  await list.click()
  await expect(board).toHaveAttribute("aria-selected", "false")
  await expect(lastColumn).toHaveCount(0)
  await info.attach("V147 V148 V149 V151", {
    body: JSON.stringify(writes),
    contentType: "application/json",
  })
})

function syntheticDeliverable() {
  return {
    id: "pg054-delivery",
    title: "Synthetic deliverable",
    description: "Approved synthetic fixture",
    expectedFileType: "Plain text",
    deliveryStatus: "NOT_SUBMITTED" as const,
    rejectionReason: null,
    reviewedAt: null,
    sentToClientAt: null,
    workflowFileId: null,
    workflowFile: null,
    updatedAt: timestamp,
    completedAt: null,
  }
}

test("PG-054-T025 measured responsive layout and keyboard", async ({
  page,
}, info) => {
  test.setTimeout(90_000)
  await restoreSession(page, "STAFF", head)
  const fixture = boardWorkspace()
  const stream = fixture.workstreams[0]
  stream.milestones = [syntheticDeliverable()]
  fixture.workstreams[1].canUploadDeliverables = false
  stream.staff = [
    {
      id: "pg054-member",
      fullName: "Synthetic Team Member",
      position: "Reviewer",
      status: "ACTIVE",
      profileSpecialties: [],
      approvedAt: timestamp,
      isTeamLead: false,
    },
  ]
  await page.route(
    (url) => url.pathname === "/api" + groupPath,
    (route) => route.fulfill({ json: fixture }),
  )
  await page.route("**/api/request-workflows/pg054-request", (route) =>
    route.fulfill({
      json: { state: "ACTIVE_PROJECT", permissions: { manage: true } },
    }),
  )
  const main = page.getByRole("main")
  for (const [variant, tab, rowName, threshold] of [
    ["V140", "work", "Synthetic active task", 540],
    ["V141", "team", "Synthetic Team Member", 640],
    ["V142", "deliverables", "Synthetic deliverable", 730],
  ] as const) {
    await test.step(variant, async () => {
      try {
        await page.setViewportSize({ width: 1200, height: 900 })
        await page.goto(groupPath + "?tab=" + tab)
        const row = main.getByRole("row", { name: new RegExp(rowName) })
        await expect(row).toBeVisible()
        const geometry = () =>
          row.evaluate(async (element) => {
            await new Promise<void>((resolve) =>
              requestAnimationFrame(() =>
                requestAnimationFrame(() => resolve()),
              ),
            )
            let container = element.parentElement
            while (
              container &&
              getComputedStyle(container).containerType === "normal"
            )
              container = container.parentElement
            if (!container)
              throw new Error("Responsive row has no CSS query container")
            const header = container.querySelector(
              '[role="row"]:has([role="columnheader"])',
            )
            if (!header) throw new Error("Responsive table has no header row")
            const containerStyle = getComputedStyle(container)
            const horizontalInset = [
              containerStyle.borderLeftWidth,
              containerStyle.borderRightWidth,
              containerStyle.paddingLeft,
              containerStyle.paddingRight,
            ].reduce((sum, value) => sum + parseFloat(value), 0)
            return {
              width: container.clientWidth,
              headerWidth: header.parentElement!.getBoundingClientRect().width,
              headerPosition: getComputedStyle(header.parentElement!).position,
              contentWidth:
                container.getBoundingClientRect().width - horizontalInset,
              columns: getComputedStyle(element)
                .gridTemplateColumns.trim()
                .split(/\s+/).length,
              viewport: innerWidth,
            }
          })
        const observations = []
        for (const width of [threshold - 1, threshold, threshold + 1]) {
          for (let iteration = 0; iteration < 6; iteration++) {
            const measured = await geometry()
            if (measured.width === width) break
            await page.setViewportSize({
              width: measured.viewport + width - measured.width,
              height: 900,
            })
          }
          const measured = await geometry()
          observations.push(measured)
          expect.soft(measured.width, variant).toBe(width)
          const compact = measured.contentWidth < threshold
          expect.soft(measured.columns, variant).toBe(compact ? 2 : 5)
          if (compact) {
            expect.soft(measured.headerWidth, variant).toBeLessThanOrEqual(1)
            expect.soft(measured.headerPosition, variant).toBe("absolute")
          } else expect.soft(measured.headerWidth, variant).toBeGreaterThan(1)
        }
        await info.attach(variant, {
          body: JSON.stringify(observations),
          contentType: "application/json",
        })
      } catch (error) {
        expect.soft(error, variant).toBeUndefined()
      }
    })
  }
  await test.step("V143 section headers and actions", async () => {
    for (const name of [
      "Work",
      "Deliverables",
      "Notes",
      "Requests",
      "Team",
      "Activity",
    ]) {
      await page.goto(groupPath + "?tab=" + name.toLowerCase())
      await expect(
        main.getByRole("heading", { level: 1, name, exact: true }),
      ).toBeVisible()
      await expect(
        main.getByRole("button", { name: "Manage project status" }),
      ).toHaveCount(0)
      await expect(
        main.getByRole("link", { name: /Chat with client/ }),
      ).toHaveCount(0)
    }
    await page.goto(groupPath + "?tab=work")
    const header = main
      .locator("header")
      .filter({ has: page.getByRole("heading", { level: 1, name: "Work" }) })
    await expect(header.getByRole("tab", { name: "List" })).toBeVisible()
    await header.getByRole("tab", { name: "Board" }).click()
    await expect(
      header.getByRole("button", { name: "Add column" }),
    ).toBeVisible()
  })
  await test.step("V144 keyboard menu and exact opener focus", async () => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(groupPath)
    const opener = main.getByRole("button", { name: "Manage project status" })
    await opener.focus()
    await page.keyboard.press("Enter")
    const action = page.getByRole("menuitem", { name: "Put on hold" })
    await expect(action).toBeVisible()
    await expect(action).toBeEnabled()
    await page.keyboard.press("Escape")
    await expect(action).toHaveCount(0)
    await expect(opener).toBeFocused()
  })
  await test.step("V145 modal focus trap", async () => {
    await page.goto(groupPath + "?tab=work")
    await main.getByRole("tab", { name: "Board", exact: true }).click()
    const edit = main.getByRole("button", { name: "Add column", exact: true })
    await edit.focus()
    await page.keyboard.press("Enter")
    const dialog = page.getByRole("dialog")
    await expect(dialog).toBeVisible()
    for (const movement of ["Tab", "Shift+Tab", "Tab", "Shift+Tab"]) {
      await page.keyboard.press(movement)
      expect(
        await dialog.evaluate((element) =>
          element.contains(document.activeElement),
        ),
      ).toBe(true)
    }
  })
  await test.step("V146 pending row operation", async () => {
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Cancel", exact: true })
      .click()
    const entered = deferred()
    const released = deferred()
    let writes = 0
    await page.route(
      "**/api/project-workspace/*/projects/*/tasks/active",
      async (route) => {
        writes++
        entered.release()
        await released.waiting
        await route.fulfill({ json: fixture })
      },
    )
    const trigger = main.getByRole("button", {
      name: "View Synthetic active task",
    })
    const card = main.getByRole("article").filter({
      has: page.getByRole("button", { name: "View Synthetic active task" }),
    })
    const inProgress = main.getByRole("region", {
      name: "In progress",
      exact: true,
    })
    const taskBoard = main.getByRole("region", { name: "Task board" })
    try {
      await dropBoardTask(trigger, inProgress)
      await Promise.race([
        entered.waiting,
        new Promise<void>((_, reject) =>
          setTimeout(
            () => reject(new Error("Task request did not reach fixture")),
            5000,
          ),
        ),
      ])
      await expect(card).toHaveAttribute("draggable", "false")
      await expect(taskBoard).toHaveAttribute("aria-busy", "true")
      await expect(main.getByText(/Saving task status/)).toHaveCount(0)
      await dropBoardTask(trigger, inProgress)
      expect(writes).toBe(1)
    } finally {
      released.release()
    }
    await expect(card).toHaveAttribute("draggable", "true")
    await expect(taskBoard).toHaveAttribute("aria-busy", "false")
    await info.attach("V146", {
      body: JSON.stringify({ writes, disabledDuringResponse: true }),
      contentType: "application/json",
    })
  })
})

test("PG-054-T027 note review and request panels", async ({ page }, info) => {
  test.setTimeout(60_000)
  await restoreSession(page, "STAFF", head)
  const detail = workspace("group")
  const stream = detail.workstreams[0]
  stream.isDepartmentHead = true
  stream.hasTeamLead = false
  stream.canReviewRequests = true
  const author = { id: "pg054-author", fullName: "Synthetic author" }
  const note: NonNullable<typeof stream.notes>[number] = {
    id: "pg054-note",
    createdAt: timestamp,
    updatedAt: timestamp,
    createdBy: author,
    revisions: [
      {
        id: "pg054-revision",
        revision: 1,
        content: "Synthetic note under review",
        authorId: author.id,
        status: "SUBMITTED",
        submittedAt: timestamp,
        reviewedAt: null,
        feedback: null,
        escalatedAt: null,
        clientVisible: false,
        publishedAt: null,
        publishedById: null,
        publishedBy: null,
        supersededAt: null,
        supersededByRevisionId: null,
        supersededByRevision: null,
        unpublishedAt: null,
        unpublishedById: null,
        author,
        reviewedBy: null,
      },
    ],
  }
  stream.notes = [note]
  stream.changeRequests = (["CHANGE", "CANCELLATION"] as const).map((kind) => ({
    id: "pg054-" + kind.toLowerCase(),
    kind,
    details: "Synthetic " + kind + " request",
    status: "PENDING",
    responseNote: null,
    reviewedAt: null,
    createdAt: timestamp,
    requestedBy: { fullName: "Synthetic client" },
  }))
  const noteReviewPath =
    "/api" +
    groupPath +
    "/projects/pg054-project%2Bdetail/notes/pg054-note/revisions/pg054-revision/review"
  const writes: { method: string; path: string; body: unknown }[] = []
  let failed = false
  await page.route("**/api/project-workspace/**", async (route) => {
    const request = route.request()
    const { pathname } = new URL(request.url())
    if (request.method() === "GET" && pathname === "/api" + groupPath)
      return route.fulfill({ json: detail })
    if (request.method() !== "PATCH" || pathname !== noteReviewPath)
      return route.fallback()
    const body = request.postDataJSON() as { feedback: string }
    writes.push({ method: request.method(), path: pathname, body })
    if (!failed) {
      failed = true
      return route.fulfill({
        status: 400,
        json: { error: "Synthetic review rejected" },
      })
    }
    Object.assign(note.revisions[0], {
      status: "REVISION_REQUIRED",
      reviewedAt: timestamp,
      feedback: body.feedback,
      reviewedBy: author,
    })
    return route.fulfill({ json: detail })
  })
  await page.route(
    "**/api/projects/pg054-project%2Bdetail/*-requests/*",
    async (route) => {
      const request = route.request()
      const { pathname } = new URL(request.url())
      if (request.method() !== "PATCH") return route.fallback()
      const item = stream.changeRequests!.find(({ id }) =>
        pathname.endsWith("/" + id),
      )
      if (!item) return route.fallback()
      const body = request.postDataJSON() as {
        decision: "ACCEPTED"
        responseNote: string
      }
      writes.push({ method: request.method(), path: pathname, body })
      Object.assign(item, {
        status: body.decision,
        responseNote: body.responseNote,
        reviewedAt: timestamp,
      })
      return route.fulfill({ json: detail })
    },
  )
  const main = page.getByRole("main")
  const section = (name: string) =>
    page
      .getByRole("navigation", { name: "Main menu" })
      .getByRole("link", { name, exact: true })
  await page.goto(groupPath + "?tab=notes")
  const feedback = main.getByRole("textbox", { name: "Review feedback" })
  const review = main.getByRole("button", {
    name: "Request changes",
    exact: true,
  })
  await test.step("V153 V154 typed note review and recovery", async () => {
    await expect(main.getByText("Synthetic note under review")).toBeVisible()
    await feedback.fill("Synthetic changes requested")
    await expect(review).toBeEnabled()
    await review.click()
    await expect(
      page.getByText("Synthetic review rejected", { exact: true }),
    ).toBeVisible()
    await expect(feedback).toHaveValue("Synthetic changes requested")
    expect(writes[0]).toEqual({
      method: "PATCH",
      path: noteReviewPath,
      body: {
        action: "REQUEST_REVISION",
        feedback: "Synthetic changes requested",
        clientVisible: false,
      },
    })
  })
  await test.step("V155 successful selected note update", async () => {
    await review.click()
    await expect(
      main.getByText("Changes requested", { exact: true }),
    ).toBeVisible()
    await expect(
      main.getByText("Synthetic changes requested", { exact: true }),
    ).toBeVisible()
  })
  await test.step("V156 V158 typed request review and panel lifecycle", async () => {
    await section("Requests").click()
    await expect(
      main.getByRole("region", { name: "Project requests" }),
    ).toBeVisible()
    await expect(main.getByText("Synthetic note under review")).toHaveCount(0)
    for (const [kind, suffix] of [
      ["CHANGE", "change"],
      ["CANCELLATION", "cancellation"],
    ]) {
      const item = main
        .getByRole("article")
        .filter({ hasText: "Synthetic " + kind + " request" })
      await item.getByRole("button", { name: "Accept", exact: true }).click()
      const dialog = page.getByRole("dialog")
      await expect(dialog).toBeVisible()
      await dialog.getByRole("textbox").fill("Synthetic response")
      await dialog
        .getByRole("button", {
          name: kind === "CANCELLATION" ? "Approve cancellation" : /accept/i,
        })
        .click({ timeout: 5000 })
      await expect(item).toContainText("Synthetic response")
      expect(writes).toContainEqual({
        method: "PATCH",
        path:
          "/api/projects/pg054-project%2Bdetail/" +
          suffix +
          "-requests/pg054-" +
          suffix,
        body: { decision: "ACCEPTED", responseNote: "Synthetic response" },
      })
    }
  })
  await test.step("V157 restricted request and note controls", async () => {
    stream.isDepartmentHead = false
    stream.canReviewRequests = false
    note.revisions[0].status = "SUBMITTED"
    for (const item of stream.changeRequests!) item.status = "PENDING"
    await page.reload()
    await expect(
      main.getByText("Synthetic CHANGE request", { exact: true }),
    ).toBeVisible()
    await expect(
      main.getByRole("button", { name: "Accept", exact: true }),
    ).toHaveCount(0)
    await section("Notes").click()
    await expect(main.getByText("Synthetic note under review")).toBeVisible()
    await expect(feedback).toHaveCount(0)
  })
  await info.attach("note and request writes", {
    body: JSON.stringify(writes),
    contentType: "application/json",
  })
})

test("PG-054-T028 deliverable attachment UI", async ({ page }, info) => {
  test.setTimeout(65_000)
  await restoreSession(page, "STAFF", head)
  const detail = workspace("group")
  const stream = detail.workstreams[0]
  const deliverable: (typeof stream.milestones)[number] = syntheticDeliverable()
  stream.milestones = [deliverable]
  const endpoint = "/api" + groupPath
  const deliveryPath =
    endpoint + "/projects/pg054-project%2Bdetail/deliverables/pg054-delivery"
  const bytes = Buffer.from("PG-054 synthetic attachment")
  const file = {
    name: "synthetic deliverable.txt",
    mimeType: "text/plain",
    buffer: bytes,
  }
  const versionBytes = Buffer.from("PG-054 distinct historical revision")
  const versionName = "historical pg054.txt"
  deliverable.submissions = [
    {
      id: "pg054-version",
      version: 1,
      note: null,
      status: "WITHDRAWN",
      submittedAt: timestamp,
      submittedById: "pg054-author",
      submittedBy: { id: "pg054-author", fullName: "Synthetic uploader" },
      reviewedAt: null,
      feedback: null,
      escalatedAt: null,
      reviewedBy: null,
      workflowFile: {
        id: "pg054-old-file",
        name: versionName,
        mimeType: "text/plain",
        size: versionBytes.length,
        createdAt: timestamp,
      },
    },
  ]
  const versionPath = deliveryPath + "/submissions/pg054-version/attachment"
  const requests: { path: string; method: string; body: unknown }[] = []
  let reject = true
  const held = deferred()
  const release = deferred()
  await page.route("**/api/project-workspace/**", async (route) => {
    const request = route.request()
    const { pathname } = new URL(request.url())
    const method = request.method()
    if (method === "GET" && pathname === endpoint)
      return route.fulfill({ json: detail })
    if (method === "GET" && pathname === versionPath)
      return route.fulfill({ contentType: "text/plain", body: versionBytes })
    if (method !== "POST" || !pathname.startsWith(deliveryPath + "/"))
      return route.fallback()
    requests.push({ path: pathname, method, body: request.postDataJSON() })
    if (pathname === deliveryPath + "/attachment") {
      if (reject)
        return route.fulfill({
          status: 400,
          json: { error: "Synthetic attachment refused" },
        })
      held.release()
      await release.waiting
      const workflowFile = {
        id: "pg054-file",
        name: file.name,
        mimeType: file.mimeType,
        size: bytes.length,
        uploaderId: "pg054-author",
        createdAt: timestamp,
        clientVisible: false,
      }
      Object.assign(deliverable, {
        deliveryStatus: "IN_REVIEW",
        workflowFileId: workflowFile.id,
        workflowFile,
      })
      deliverable.submissions!.push({
        ...deliverable.submissions![0],
        id: "pg054-current-submission",
        version: 2,
        status: "IN_REVIEW",
        workflowFile,
      })
      return route.fulfill({ status: 201, json: detail })
    }
    if (pathname === deliveryPath + "/send") {
      Object.assign(deliverable, {
        deliveryStatus: "SENT_TO_CLIENT",
        canSendToClient: false,
        sentToClientAt: timestamp,
      })
      return route.fulfill({ json: detail })
    }
    return route.fallback()
  })
  await page.goto(groupPath + "?tab=deliverables")
  const table = page.getByRole("table", { name: "Project deliverables" })
  await expect(table.getByText("Not submitted", { exact: true })).toBeVisible()
  await page
    .getByRole("button", { name: "View details for Synthetic deliverable" })
    .click()
  const upload = page.getByRole("button", {
    name: "Upload attachment",
    exact: true,
  })
  const input = page.locator('input[type="file"]')
  await test.step("V161 version download bytes", async () => {
    const downloadPromise = page.waitForEvent("download")
    await page.getByRole("button", { name: /historical pg054\.txt/ }).click()
    const download = await downloadPromise
    expect(download.suggestedFilename()).toBe(versionName)
    expect(await readFile(await download.path())).toEqual(versionBytes)
  })
  await test.step("V160 initial upload failure", async () => {
    await upload.click()
    await input.setInputFiles(file)
    const submission = page.getByRole("dialog", { name: "Submit deliverable" })
    await submission
      .getByRole("button", { name: "Attach file", exact: true })
      .click()
    await expect(
      page.getByText("Synthetic attachment refused", { exact: true }),
    ).toBeVisible()
    await expect(
      table.getByText("Not submitted", { exact: true }),
    ).toBeVisible()
    await expect(submission.getByText(file.name, { exact: true })).toBeVisible()
    await expect(
      submission.getByRole("button", {
        name: "Attach file",
        exact: true,
      }),
    ).toBeEnabled()
  })
  await test.step("V159 V164 exact upload and held busy state", async () => {
    reject = false
    try {
      const submission = page.getByRole("dialog", {
        name: "Submit deliverable",
      })
      await submission
        .getByRole("button", { name: "Attach file", exact: true })
        .click()
      await Promise.race([
        held.waiting,
        new Promise<void>((_, reject) =>
          setTimeout(
            () => reject(new Error("Upload did not reach fixture")),
            5000,
          ),
        ),
      ])
      const pending = submission.getByRole("button", { name: "Attaching…" })
      await expect(pending).toBeDisabled()
      await pending.press("Enter")
      expect(requests).toHaveLength(2)
      for (const request of requests) {
        expect(request).toMatchObject({
          path: deliveryPath + "/attachment",
          method: "POST",
          body: {
            name: file.name,
            mimeType: file.mimeType,
            content: bytes.toString("base64"),
          },
        })
      }
    } finally {
      release.release()
    }
    await expect(table.getByText("Attached", { exact: true })).toBeVisible()
  })
  await test.step("V162 sole assignee sends the attachment directly", async () => {
    deliverable.canSendToClient = true
    await page.reload()
    await page
      .getByRole("button", { name: "Send Synthetic deliverable to client" })
      .click()
    await expect(
      table.getByText("Sent to client", { exact: true }),
    ).toBeVisible()
    expect(requests.at(-1)?.path).toBe(deliveryPath + "/send")
  })
  await test.step("V163 restricted DTO", async () => {
    stream.isDepartmentHead = false
    stream.canAssign = false
    detail.canManage = false
    Object.assign(deliverable, { deliveryStatus: "IN_REVIEW" })
    await page.reload()
    await expect(table.getByText("Attached", { exact: true })).toBeVisible()
    await expect(
      page.getByRole("button", { name: "Approve Synthetic deliverable" }),
    ).toHaveCount(0)
    await page
      .getByRole("button", { name: "View details for Synthetic deliverable" })
      .click()
    await expect(upload).toHaveCount(0)
  })
  await info.attach("attachment requests", {
    body: JSON.stringify(requests),
    contentType: "application/json",
  })
})

test("PG-054-S023-S024 independent retained-case downstream checks", async ({
  browser,
}, info) => {
  test.setTimeout(60_000)
  async function lane(name: string, run: (page: Page) => Promise<void>) {
    await test.step(name, async () => {
      const page = await browser.newPage({ baseURL: "http://127.0.0.1:31854" })
      page.setDefaultTimeout(7000)
      try {
        await restoreSession(page, "STAFF", head)
        await run(page)
      } catch (error) {
        expect.soft(error, name).toBeUndefined()
      } finally {
        await page.close()
      }
    })
  }
  await lane("V138 downstream plan payload and visible task", async (page) => {
    const fixture = boardWorkspace()
    fixture.workstreams.length = 1
    const stream = fixture.workstreams[0]
    const endpoint = "/api" + groupPath
    const planPath = endpoint + "/projects/pg054-project%2Bdetail/plan"
    const receipts: {
      expectedUpdatedAt: string
      plan: NonNullable<typeof stream.plan>
    }[] = []
    await page.route("**/api/project-workspace/**", (route) => {
      const request = route.request()
      const { pathname } = new URL(request.url())
      if (request.method() === "PUT" && pathname === planPath) {
        const payload = request.postDataJSON() as (typeof receipts)[number]
        receipts.push(payload)
        stream.plan = payload.plan
        return route.fulfill({ json: fixture })
      }
      if (request.method() === "GET" && pathname === endpoint)
        return route.fulfill({ json: fixture })
      return route.fallback()
    })
    await page.goto(groupPath)
    await page
      .getByRole("navigation", { name: "Main menu" })
      .getByRole("link", { name: "Work", exact: true })
      .click()
    const main = page.getByRole("main")
    await main
      .getByRole("button", { name: "Edit project plan", exact: true })
      .click()
    await main.getByRole("button", { name: "+ Add phase", exact: true }).click()
    await main
      .getByLabel("Phase 2 name", { exact: true })
      .fill("Quality review")
    const phase = main
      .locator("section")
      .filter({ has: page.getByLabel("Phase 2 name", { exact: true }) })
      .last()
    await phase.getByRole("button", { name: "+ Add task", exact: true }).click()
    await main
      .getByLabel("Task name", { exact: true })
      .last()
      .fill("Review the launch")
    await main.getByRole("button", { name: "Save plan", exact: true }).click()
    const saved = main.locator("details").filter({ hasText: "Quality review" })
    await saved.locator("summary").click()
    await expect(
      saved.getByRole("row").filter({ hasText: "Review the launch" }),
    ).toBeVisible()
    expect(receipts[0]?.expectedUpdatedAt).toBe(timestamp)
    expect(receipts[0]?.plan.phases[1]?.title).toBe("Quality review")
    expect(receipts[0]?.plan.phases[1]?.tasks[0]?.title).toBe(
      "Review the launch",
    )
    await info.attach("V138 downstream", {
      body: JSON.stringify(receipts),
      contentType: "application/json",
    })
  })
  await lane("V139 downstream hold and resume", async (page) => {
    const fixture = workspace("group")
    const endpoint = "/api" + groupPath
    const actions: string[] = []
    await page.setViewportSize({ width: 390, height: 844 })
    await page.route("**/api/project-workspace/**", (route) => {
      const request = route.request()
      const { pathname } = new URL(request.url())
      if (request.method() === "POST" && pathname === endpoint + "/status") {
        const { action } = request.postDataJSON() as {
          action: "ON_HOLD" | "RESUME"
        }
        actions.push(action)
        fixture.status = action === "ON_HOLD" ? "ON_HOLD" : "IN_PROGRESS"
        fixture.workstreams[0].status = fixture.status
        return route.fulfill({ json: fixture })
      }
      if (request.method() === "GET" && pathname === endpoint)
        return route.fulfill({ json: fixture })
      return route.fallback()
    })
    await page.goto(groupPath)
    const header = page
      .getByRole("main")
      .locator("header")
      .filter({
        has: page.getByRole("heading", {
          name: "Synthetic group A",
          exact: true,
        }),
      })
    const opener = header.getByRole("button", { name: "Manage project status" })
    await opener.click()
    await page
      .getByRole("menuitem", { name: "Put on hold", exact: true })
      .click()
    await expect(header.getByText("On hold", { exact: true })).toBeVisible()
    await opener.click()
    await page
      .getByRole("menuitem", { name: "Resume project", exact: true })
      .click()
    await expect(header.getByText("In progress", { exact: true })).toBeVisible()
    expect(actions).toEqual(["ON_HOLD", "RESUME"])
    const geometry = await page.evaluate(() => ({
      width: innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
    }))
    expect(geometry.scrollWidth).toBeLessThanOrEqual(geometry.width)
    await info.attach("V139 downstream", {
      body: JSON.stringify({ actions, geometry }),
      contentType: "application/json",
    })
  })
})
