import { createServer } from "node:http"
import { once } from "node:events"
import { expect, test, type Page } from "@playwright/test"
import {
  accountFor,
  configureRegressionTest,
  mockApi,
  restoreSession,
} from "../regression-support"

configureRegressionTest()

const route = "/project-workspace/overview"
const endpoint = "/api/project-workspace/overview"
const head = {
  account: {
    headOf: { id: "pg055-head-department", name: "Synthetic department" },
  },
}

function overview(label = "Synthetic group") {
  return {
    totals: {
      totalProjects: 7,
      inProgress: 2,
      completed: 1,
      onHold: 1,
      planned: 2,
      cancelled: 1,
      workspaceGroups: 1,
      projectsWithTasks: 3,
      projectsWithoutTasks: 4,
      totalTasks: 7,
      completedTasks: 3,
      outstandingTasks: 4,
      upcomingTasks: 2,
      overdueTasks: 1,
    },
    statusDistribution: [
      "PLANNED",
      "IN_PROGRESS",
      "ON_HOLD",
      "COMPLETED",
      "CANCELLED",
    ].map((status, index) => ({ status, count: [2, 2, 1, 1, 1][index] })),
    clientDistribution: [
      { id: "client-two", name: "Synthetic Client Two", projectCount: 4 },
      { id: "client-one", name: "Synthetic Client One", projectCount: 3 },
    ],
    workspaceProgress: [
      {
        identity: "group:collision",
        kind: "group",
        name: label,
        projectCount: 2,
        completedTasks: 2,
        totalTasks: 6,
      },
      {
        identity: "ungrouped-project:collision",
        kind: "ungrouped-project",
        name: "Synthetic standalone",
        projectCount: 1,
        completedTasks: 1,
        totalTasks: 1,
      },
      {
        identity: "ungrouped-project:no-plan",
        kind: "ungrouped-project",
        name: "Synthetic no plan",
        projectCount: 1,
        completedTasks: 0,
        totalTasks: 0,
      },
    ],
    upcomingDeadlines: [
      {
        id: "b",
        title: "Synthetic deadline",
        projectId: "p1",
        projectName: "Synthetic first",
        dueDate: "2026-12-10",
        status: "NOT_STARTED",
      },
    ],
    overdueTaskList: [],
  }
}

const details = (page: Page) =>
  page.getByRole("main", { name: "Project overview" })
const pendingGate = () => {
  let signal!: () => void
  const promise = new Promise<void>((resolve) => {
    signal = resolve
  })
  return { release: signal, promise }
}

test("PG-055-T015 typed drill-down and inert controls", async ({
  page,
}, info) => {
  await restoreSession(page, "STAFF", head)
  await page.route("**" + endpoint, (route) =>
    route.fulfill({ json: overview() }),
  )
  const observed: string[] = []
  await page.route("**/api/project-workspace/*collision", (route) => {
    observed.push(new URL(route.request().url()).pathname)
    return route.fulfill({
      status: 404,
      json: { error: "Synthetic handoff completed" },
    })
  })
  for (const [variant, name, encoded] of [
    ["V075", "Synthetic group", "group%3Acollision"],
    ["V076", "Synthetic standalone", "ungrouped-project%3Acollision"],
  ] as const) {
    await test.step(variant, async () => {
      await page.goto(route)
      const link = details(page).getByRole("link", { name, exact: true })
      await expect(link).toHaveAttribute(
        "href",
        "/project-workspace/" + encoded,
      )
      await link.focus()
      await expect(link).toBeFocused()
      await link.press("Enter")
      await expect(page).toHaveURL(
        new RegExp("/project-workspace/" + encoded + "$"),
      )
      await expect
        .poll(() => observed.at(-1))
        .toBe("/api/project-workspace/" + encoded)
    })
  }
  await page.goto(route)
  await expect(
    details(page).getByText("Synthetic deadline", { exact: true }),
  ).toBeVisible()
  await expect(
    details(page).getByRole("link", { name: "Synthetic no plan" }),
  ).toHaveCount(0)
  await expect(
    details(page)
      .getByRole("row", { name: /Synthetic deadline/ })
      .getByRole("link"),
  ).toHaveCount(0)
  await page.route("**" + endpoint, (route) => {
    const body = overview()
    body.totals.onHold = 0
    body.statusDistribution[2].count = 0
    return route.fulfill({ json: body })
  })
  await page.reload()
  await expect(
    details(page).getByText("Synthetic deadline", { exact: true }),
  ).toBeVisible()
  await expect(
    details(page).getByRole("link", { name: /^On Hold/ }),
  ).toHaveCount(0)
  await info.attach("V075-V079", {
    body: JSON.stringify(observed),
    contentType: "application/json",
  })
})

test("PG-055-T017 asynchronous replacement", async ({
  page,
  browser,
}, info) => {
  if (process.env.PG055_TRANSPORT === "1") {
    await restoreSession(page, "STAFF", head)
    const arrived = pendingGate()
    const disconnected = pendingGate()
    const sink = createServer((request, response) => {
      if (request.method !== "GET" || request.url !== endpoint) {
        response.writeHead(404).end()
        return
      }
      arrived.release()
      response.on("close", () => disconnected.release())
    })
    const limit = <T>(promise: Promise<T>) =>
      Promise.race([
        promise,
        new Promise<never>((_, reject) =>
          setTimeout(
            () => reject(new Error("PG-055 transport observer timed out")),
            10000,
          ),
        ),
      ])
    // Bypass the general regression route for this one request; Next performs the actual rewrite.
    await page.route("**" + endpoint, (route) => route.continue())
    sink.listen(31859, "127.0.0.1")
    try {
      await once(sink, "listening")
      const failed = page.waitForEvent("requestfailed", {
        predicate: (request) => new URL(request.url()).pathname === endpoint,
      })
      void failed.catch(() => {})
      await page.goto(route)
      await limit(arrived.promise)
      await details(page).getByRole("link", { name: "Manage projects" }).click()
      await expect(page).toHaveURL(
        (url) => url.pathname === "/project-workspace",
      )
      const request = await limit(failed)
      expect(request.failure()?.errorText).toBe("net::ERR_ABORTED")
      await limit(disconnected.promise)
      await info.attach("V087 A084", {
        body: JSON.stringify({
          browserError: request.failure()?.errorText,
          sinkClosedBeforeReply: true,
          destination: page.url(),
        }),
        contentType: "application/json",
      })
    } finally {
      sink.closeAllConnections()
      await new Promise<void>((resolve) => sink.close(() => resolve()))
    }
    return
  }

  await restoreSession(page, "STAFF", head)
  let calls = 0
  let holdNext = false
  let held = false
  const entered = pendingGate(),
    release = pendingGate()
  await page.addInitScript((endpoint) => {
    const real = window.fetch.bind(window)
    window.fetch = async (input, init) => {
      const url = new URL(
        input instanceof Request ? input.url : input.toString(),
        location.href,
      )
      if (
        url.pathname !== endpoint ||
        document.documentElement.dataset.pg055Hold !== "yes"
      )
        return real(input, init)
      delete document.documentElement.dataset.pg055Hold
      const raw = await real(input, { ...init, signal: null })
      const json = raw.json.bind(raw)
      raw.json = async () => {
        const dto = await json()
        document.documentElement.dataset.pg055OldConsumed = "true"
        return dto
      }
      return raw
    }
    const watch = new MutationObserver(() => {
      if (
        document.body?.textContent?.includes("Obsolete confidential sentinel")
      )
        document.documentElement.dataset.pg055ObsoleteRendered = "true"
    })
    watch.observe(document, {
      subtree: true,
      childList: true,
      characterData: true,
    })
  }, endpoint)
  await page.route("**" + endpoint, async (route) => {
    calls++
    if (holdNext) {
      holdNext = false
      held = true
      entered.release()
      await release.promise
      await route.fulfill({ json: overview("Obsolete confidential sentinel") })
      return
    }
    await route.fulfill({
      json: overview(
        held ? "Current synthetic group" : "Initial synthetic group",
      ),
    })
  })
  try {
    await page.goto(route)
    await expect(
      details(page).getByRole("link", { name: "Initial synthetic group" }),
    ).toBeVisible()
    holdNext = true
    await page.evaluate(() => {
      document.documentElement.dataset.pg055Hold = "yes"
      window.dispatchEvent(new Event("project-workspace-list-changed"))
    })
    await Promise.race([
      entered.promise,
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error("No held GET")), 10000),
      ),
    ])
    await expect(
      details(page).getByRole("region", {
        name: "Project overview",
        exact: true,
      }),
    ).toHaveAttribute("aria-busy", "true")
    await expect(
      details(page).getByRole("link", { name: "Initial synthetic group" }),
    ).toHaveCount(0)
    await info.attach("V062 A056 A057", {
      body: JSON.stringify({
        held: true,
        ariaBusy: true,
        priorLinkAbsent: true,
      }),
      contentType: "application/json",
    })
    await page.evaluate(() =>
      window.dispatchEvent(new Event("nexus:data-changed")),
    )
    await expect(
      details(page).getByRole("link", { name: "Current synthetic group" }),
    ).toBeVisible()
    release.release()
    await expect(page.locator("html")).toHaveAttribute(
      "data-pg055-old-consumed",
      "true",
    )
    await expect(page.locator("html")).not.toHaveAttribute(
      "data-pg055-obsolete-rendered",
      "true",
    )
    await expect(
      details(page).getByRole("link", { name: "Current synthetic group" }),
    ).toBeVisible()
    const other = await page.context().newPage()
    try {
      await other.route("**/pg055-storage-observer", (source) =>
        source.fulfill({
          contentType: "text/html",
          body: "<title>Synthetic storage writer</title>",
        }),
      )
      await other.goto(new URL("/pg055-storage-observer", page.url()).href)
      const refresh = page.waitForResponse(
        (response) => new URL(response.url()).pathname === endpoint,
      )
      await other.evaluate(() =>
        localStorage.setItem(
          "nexus.project-workspace-list-changed",
          "pg055-storage-change",
        ),
      )
      expect((await refresh).status()).toBe(200)
      await expect(
        details(page).getByRole("link", { name: "Current synthetic group" }),
      ).toBeVisible()
      const beforeUnrelated = calls
      await page.evaluate(() => {
        document.documentElement.dataset.pg055UnrelatedSeen = "no"
        window.addEventListener(
          "storage",
          (event) => {
            if (event.key === "pg055-unrelated")
              document.documentElement.dataset.pg055UnrelatedSeen = "yes"
          },
          { once: true },
        )
      })
      await other.evaluate(() =>
        localStorage.setItem("pg055-unrelated", "irrelevant"),
      )
      await expect(page.locator("html")).toHaveAttribute(
        "data-pg055-unrelated-seen",
        "yes",
      )
      await page.evaluate(
        () =>
          new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          ),
      )
      expect(calls).toBe(beforeUnrelated)
      await info.attach("V085 V086", {
        body: JSON.stringify({
          relatedStatus: 200,
          unrelatedEventDelivered: true,
          beforeUnrelated,
          afterUnrelated: calls,
        }),
        contentType: "application/json",
      })
    } finally {
      await other.close()
    }
    await info.attach("obsolete delivery evidence", {
      body: JSON.stringify({
        oldConsumed: true,
        obsoleteRendered: false,
        calls,
      }),
      contentType: "application/json",
    })
  } finally {
    release.release()
  }
  for (const [variant, event] of [
    ["V084", "project-workspace-list-changed"],
    ["V090", "nexus:data-changed"],
  ] as const) {
    await test.step(variant, async () => {
      const isolated = await browser.newPage({
        baseURL: new URL(page.url()).origin,
      })
      try {
        await restoreSession(isolated, "STAFF", head)
        let updated = false
        await isolated.route("**" + endpoint, (mock) =>
          mock.fulfill({
            json: overview(
              updated ? "Synthetic after event" : "Synthetic before event",
            ),
          }),
        )
        await isolated.goto(route)
        await expect(
          details(isolated).getByRole("link", {
            name: "Synthetic before event",
          }),
        ).toBeVisible()
        updated = true
        const receipt = isolated.waitForResponse(
          (response) => new URL(response.url()).pathname === endpoint,
        )
        await isolated.evaluate(
          (event) => window.dispatchEvent(new Event(event)),
          event,
        )
        expect((await receipt).status()).toBe(200)
        await expect(
          details(isolated).getByRole("link", {
            name: "Synthetic after event",
          }),
        ).toBeVisible()
        await expect(
          details(isolated).getByRole("link", {
            name: "Synthetic before event",
          }),
        ).toHaveCount(0)
        await info.attach(variant, {
          body: JSON.stringify({ event, status: 200, replacement: true }),
          contentType: "application/json",
        })
      } finally {
        await isolated.close()
      }
    })
  }
})

test("PG-055-T018 account teardown and reauthentication", async ({
  page,
}, info) => {
  const first = accountFor("STAFF", {
    ...head.account,
    id: "pg055-first",
    email: "pg055-first@example.test",
  })
  const second = accountFor("STAFF", {
    id: "pg055-second",
    fullName: "Synthetic Second Head",
    email: "pg055-second@example.test",
    headOf: {
      id: "pg055-other-department",
      name: "Synthetic other department",
    },
  })
  let transition = false
  let retired = false
  await mockApi(page, "STAFF", {
    account: first,
    accessToken: () => (transition ? "pg055-new-session" : "test-session"),
  })
  await page.route("**/api/auth/logout", (route) =>
    route.fulfill({ status: 204 }),
  )
  await page.route("**/api/**", async (route) => {
    const request = route.request()
    const pathname = new URL(request.url()).pathname
    if (
      !request.headers().authorization &&
      !["/api/auth/login", "/api/auth/logout"].includes(pathname)
    ) {
      return route.fulfill({
        status: 401,
        json: { error: "Synthetic session unavailable" },
      })
    }
    return route.fallback()
  })
  await page.route("**/api/auth/login", (route) => {
    const submitted = route.request().postDataJSON() as { email: string }
    expect([first.email, second.email]).toContain(submitted.email)
    transition = submitted.email === second.email
    return route.fulfill({
      json: {
        token: transition ? "pg055-new-session" : "test-session",
        refreshToken: transition ? "pg055-new-refresh" : "test-refresh",
        expiresIn: 900,
        user: transition ? second : first,
      },
    })
  })
  await page.route("**/api/auth/me", (route) =>
    transition
      ? route.fulfill({
          json: { user: retired ? { ...second, headOf: null } : second },
        })
      : route.fallback(),
  )
  await page.route("**" + endpoint, (route) => {
    expect(route.request().headers().authorization).toBe(
      transition ? "Bearer pg055-new-session" : "Bearer test-session",
    )
    return route.fulfill({
      json: overview(transition ? "Current account B" : "Previous account A"),
    })
  })
  await page.goto("/internal/login")
  await page
    .getByLabel("Email address", { exact: true })
    .fill("pg055-first@example.test")
  await page
    .getByLabel("Password", { exact: true })
    .fill("Synthetic-Password-12!")
  await page.getByRole("button", { name: "Sign In", exact: true }).click()
  await expect(page.getByRole("button", { name: "Account menu" })).toBeVisible()
  await page.goto(route)
  await expect(
    details(page).getByRole("link", { name: "Previous account A" }),
  ).toBeVisible()
  await page.getByRole("button", { name: "Account menu" }).click()
  await page.getByRole("menuitem", { name: "Log out", exact: true }).click()
  await expect(page).toHaveURL(/\/internal\/login$/)
  expect(
    await page.evaluate(() => sessionStorage.getItem("nexus.auth.token")),
  ).toBeNull()
  await expect(details(page)).toHaveCount(0)
  await page
    .getByLabel("Email address", { exact: true })
    .fill("pg055-second@example.test")
  await page
    .getByLabel("Password", { exact: true })
    .fill("Synthetic-Password-12!")
  await page.getByRole("button", { name: "Sign In", exact: true }).click()
  await expect(page.getByRole("button", { name: "Account menu" })).toBeVisible()
  await page.goto(route)
  await expect(
    details(page).getByRole("link", { name: "Current account B" }),
  ).toBeVisible()
  await expect(
    details(page).getByRole("link", { name: "Previous account A" }),
  ).toHaveCount(0)
  retired = true
  await page.evaluate(() =>
    window.dispatchEvent(new Event("nexus:account-updated")),
  )
  await expect(page).toHaveURL(/\/module$/)
  await expect(details(page)).toHaveCount(0)
  await info.attach("V091 V092 V093", {
    body: JSON.stringify({
      firstActor: first.id,
      secondActor: second.id,
      firstTokenCleared: true,
      secondProjectionVerified: true,
      revalidatedDestination: page.url(),
    }),
    contentType: "application/json",
  })
})
