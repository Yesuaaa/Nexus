import { expect, test, type Page } from "@playwright/test"
import { configureRegressionTest, restoreSession } from "./regression-support"

configureRegressionTest()
const root = "/messages/oversight"
const api = "/api/administrative-conversations"
const stamp = "2026-11-14T08:00:00Z"
const department = { id: "design", name: "Design", head: null }
const service = {
  id: "fixture-service",
  name: "Synthetic service metadata",
  kind: "service",
  status: "ACTIVE",
  businessStatus: null,
  client: { id: "client", fullName: "Fixture Client" },
  department,
  createdAt: stamp,
  updatedAt: stamp,
  startDate: null,
  lastMessageAt: null,
  linkedRecordCount: 11,
  capabilities: {
    inspectMetadata: true,
    readMessages: false,
    downloadFiles: false,
    participate: false,
    markRead: false,
  },
}
const project = {
  ...service,
  id: "fixture-project",
  name: "Synthetic project metadata",
  kind: "project",
  department: null,
  startDate: stamp,
  linkedRecordCount: 0,
}
const booking = {
  id: "booking",
  title: "Fixture linked booking",
  referenceNumber: null,
  status: "UNDER_REVIEW",
  serviceName: "Fixture service",
  createdAt: stamp,
  updatedAt: stamp,
  project: null,
}
const table = (page: Page) =>
  page.getByRole("table", { name: "Business conversations", exact: true })
const search = (page: Page) =>
  page.getByRole("searchbox", { name: "Search business conversations" })
const kind = (page: Page) =>
  page.getByRole("combobox", { name: "Conversation type" })
const inspect = (page: Page, name: string) =>
  page.getByRole("link", { name: "Inspect metadata for " + name, exact: true })

async function fixture(page: Page) {
  await restoreSession(page, "SUPERADMIN")
  await page.route("**/api/internal-conversations/contacts", (route) =>
    route.fulfill({ json: [] }),
  )
}
async function metadata(
  page: Page,
  name = service.name,
  title = booking.title,
) {
  const observed: string[] = []
  await fixture(page)
  await page.route("**" + api + "**", async (route) => {
    const url = new URL(route.request().url())
    observed.push(url.pathname + url.search)
    const row =
      url.pathname.includes("/project/") ||
      url.searchParams.get("kind") === "project"
        ? project
        : { ...service, name }
    const pageNumber = Number(url.searchParams.get("page") ?? 1)
    if (url.pathname === api) {
      const empty = url.searchParams.get("search") === "missing"
      return route.fulfill({
        json: {
          conversations: empty ? [] : [row],
          departments: [department],
          total: empty ? 0 : 1,
          page: pageNumber,
          pageSize: 10,
        },
      })
    }
    return route.fulfill({
      json: {
        conversation: row,
        linkedRecords:
          row.kind === "project"
            ? []
            : [
                {
                  ...booking,
                  title: pageNumber === 2 ? "Second linked booking" : title,
                },
              ],
        total: row.linkedRecordCount,
        page: pageNumber,
        pageSize: 10,
      },
    })
  })
  return observed
}
async function tabTo(page: Page, target: ReturnType<Page["getByRole"]>) {
  await expect(target).toBeVisible()
  for (let i = 0; i < 60; i++) {
    if (await target.evaluate((element) => element === document.activeElement))
      break
    await page.keyboard.press("Tab")
  }
  await expect(target).toBeFocused()
}

test("PG-029-F018-A001-T018 keyboard and horizontal overflow", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(90_000)
  const errors: unknown[] = []
  for (const width of [390, 1440]) {
    const page = await browser.newPage({
      baseURL,
      viewport: { width, height: 900 },
    })
    try {
      await test.step(width + " CSS px", async () => {
        const name = "Fixture " + "long ".repeat(30).trim()
        await metadata(page, name)
        await page.goto(root)
        await tabTo(page, search(page))
        await page.keyboard.type("Fixture")
        await expect(search(page)).toHaveValue("Fixture")
        await tabTo(page, kind(page))
        await page.keyboard.press("Enter")
        await expect(
          page.getByRole("option", { name: "Project conversations" }),
        ).toBeVisible()
        await page.keyboard.press("Escape")
        await expect(kind(page)).toBeFocused()
        const dept = page.getByRole("combobox", {
          name: "Conversation department",
        })
        await tabTo(page, dept)
        await page.keyboard.press("Enter")
        const option = page.getByRole("option", { name: "Design", exact: true })
        await expect(
          page.getByRole("option", { name: "All departments", exact: true }),
        ).toBeFocused()
        await page.keyboard.press("ArrowDown")
        await expect(option).toBeFocused()
        await page.keyboard.press("Enter")
        await expect(dept).toContainText("Design")
        const layout = await table(page).evaluate((element) => ({
          pageOverflow: document.documentElement.scrollWidth > innerWidth,
          tableWidth: element.scrollWidth,
          wrapperWidth: element.parentElement!.clientWidth,
          wrapperOverflow: getComputedStyle(element.parentElement!).overflowX,
        }))
        expect.soft(layout.pageOverflow).toBe(false)
        if (layout.tableWidth > layout.wrapperWidth)
          expect.soft(layout.wrapperOverflow).toMatch(/auto|scroll/)
        await tabTo(page, inspect(page, name))
        await page.keyboard.press("Enter")
        await expect(
          page.getByText(booking.title, { exact: true }),
        ).toBeVisible()
        const next = page.getByRole("button", {
          name: "Next page",
          exact: true,
        })
        await tabTo(page, next)
        await page.keyboard.press("Enter")
        await expect(
          page.getByText("Second linked booking", { exact: true }),
        ).toBeVisible()
        await tabTo(
          page,
          page.getByRole("link", { name: "Back to business conversations" }),
        )
      })
    } catch (error) {
      errors.push(error)
    } finally {
      await page.close()
    }
  }
  if (errors.length)
    throw new AggregateError(errors, "Responsive keyboard variants failed")
})

test("PG-029-F019-A001-T019 stale result and navigation", async ({ page }) => {
  await fixture(page)
  let release!: () => void
  let arrived!: () => void
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  const started = new Promise<void>((resolve) => {
    arrived = resolve
  })
  let oldUrl = ""
  await page.route("**" + api + "**", async (route) => {
    const url = new URL(route.request().url())
    const detail = url.pathname !== api
    const isProject =
      url.searchParams.get("kind") === "project" ||
      url.pathname.includes("/project/")
    if (!isProject) {
      oldUrl = url.href
      arrived()
      await held
    }
    const row = isProject ? project : service
    await route
      .fulfill({
        json: detail
          ? {
              conversation: row,
              linkedRecords: [],
              total: 0,
              page: 1,
              pageSize: 10,
            }
          : {
              conversations: [row],
              departments: [department],
              total: 1,
              page: 1,
              pageSize: 10,
            },
      })
      .catch((error: unknown) => {
        if (isProject) throw error
      })
  })
  try {
    await page.goto(root)
    await started
    const settlement = Promise.race([
      page.waitForEvent("requestfailed", {
        predicate: (req) => req.url() === oldUrl,
      }),
      page.waitForResponse((res) => res.url() === oldUrl),
    ])
    void settlement.catch(() => {})
    await kind(page).click()
    await page.getByRole("option", { name: "Project conversations" }).click()
    await expect(
      table(page).getByText(project.name, { exact: true }),
    ).toBeVisible()
    release()
    await settlement
    await expect(table(page)).toHaveAttribute("aria-busy", "false")
    await expect(
      table(page).getByText(service.name, { exact: true }),
    ).toHaveCount(0)
    await expect(table(page).getByRole("alert")).toHaveCount(0)
  } finally {
    release()
  }
  const delayed = new Promise<void>((resolve) => {
    release = resolve
  })
  const detailStarted = new Promise<void>((resolve) => {
    arrived = resolve
  })
  const first = root + "?kind=service&conversation=" + service.id
  await page.route(
    "**" + api + "/service/" + service.id + "?*",
    async (route) => {
      arrived()
      await delayed
      await route
        .fulfill({ status: 503, json: { error: "Obsolete detail error" } })
        .catch(() => {})
    },
  )
  try {
    await page.goto(first)
    await detailStarted
    const detailPath = api + "/service/" + service.id
    const settled = Promise.race([
      page
        .waitForEvent("requestfailed", {
          predicate: (req) => req.url().includes(detailPath),
        })
        .then(() => "aborted"),
      page
        .waitForResponse((res) => res.url().includes(detailPath))
        .then(() => "old response"),
    ])
    void settled.catch(() => {})
    await page.evaluate(
      (path) => history.pushState(null, "", path),
      root + "?kind=project&conversation=" + project.id,
    )
    await expect(
      page.getByRole("heading", { name: project.name, exact: true }),
    ).toBeVisible()
    release()
    await test
      .info()
      .attach("detail settlement", {
        body: await settled,
        contentType: "text/plain",
      })
    await expect(
      page.getByRole("heading", { name: project.name, exact: true }),
    ).toBeVisible()
    await expect(page.getByText("Obsolete detail error")).toHaveCount(0)
  } finally {
    release()
  }
})

test("PG-029-F020-A001-T020 literal metadata rendering", async ({ page }) => {
  const name = "<pg029-marker>synthetic name</pg029-marker>"
  const title = "<pg029-marker>synthetic reference</pg029-marker>"
  await metadata(page, name, title)
  await page.goto(root)
  await expect(table(page).getByText(name, { exact: true })).toBeVisible()
  await expect(page.locator("pg029-marker")).toHaveCount(0)
  await tabTo(page, inspect(page, name))
  await page.keyboard.press("Enter")
  await expect(page.getByText(title, { exact: true })).toBeVisible()
  await expect(page.locator("pg029-marker")).toHaveCount(0)
  await tabTo(
    page,
    page.getByRole("link", { name: "Back to business conversations" }),
  )
})

test("PG-029-F024-A001-T024 empty and nullable metadata", async ({ page }) => {
  const requests = await metadata(page)
  await page.goto(root)
  await expect(
    table(page).getByText(service.name, { exact: true }),
  ).toBeVisible()
  await search(page).fill("missing")
  await expect(
    table(page).getByText("No business conversations found.", { exact: true }),
  ).toBeVisible()
  await expect(
    table(page).getByText(service.name, { exact: true }),
  ).toHaveCount(0)
  expect(
    requests.some(
      (path) =>
        new URL(path, "http://fixture.test").searchParams.get("search") ===
        "missing",
    ),
  ).toBe(true)
  await page.goto(root + "?kind=project&conversation=" + project.id)
  await expect(
    page.getByRole("heading", { name: project.name, exact: true }),
  ).toBeVisible()
  await expect(
    page.getByText("No linked department", { exact: true }),
  ).toBeVisible()
  await expect(page.getByText("Not assigned", { exact: true })).toBeVisible()
  await expect(
    page.getByText("No shared message recorded", { exact: true }),
  ).toBeVisible()
  await expect(page.getByRole("link", { name: booking.title })).toHaveCount(0)
  expect(requests).toContain(api + "/project/" + project.id + "?page=1")
  await page
    .getByRole("link", { name: "Back to business conversations" })
    .click()
  await expect(page).toHaveURL(/\/messages\/oversight$/)
})
