import { test, expect, type Page, type Route } from "@playwright/test"
import { restoreSession } from "./regression-support"

const path = "/project-management"
const api = "/api/departments/project-management-directory"
const pattern = "**" + api + "**"
const company = [
  "modules:access-all",
  "organization:read-all",
  "departments:read",
]
const widths = [390, 559, 560, 561, 767, 768, 769, 1049, 1050, 1051, 1440]
const row = (
  id: string,
  name: string,
  memberCount = 0,
  projectCount = 0,
  head: string | null = null,
) => ({
  id,
  name,
  code: id.toUpperCase(),
  color: "#253f72",
  description: null,
  memberCount,
  projectCount,
  headId: head ? "head" : null,
  head: head
    ? {
        id: "head",
        fullName: head,
        email: "head-" + id + "@pg047.test",
        role: "STAFF",
      }
    : null,
  createdAt: "2026-01-01",
  updatedAt: "2026-01-01",
  teamCount: 0,
  serviceCount: 0,
})
const alpha = row("alpha", "Alpha 2", 2, 4, "Zeta"),
  beta = row("beta", "alpha 10", 2, 4, "Alpha"),
  bravo = row("bravo", "Bravo", 0, 2)
const data = [alpha, beta, bravo]
const detail = (id: string) => ({
  ...data.find((r) => r.id === id)!,
  description: "Synthetic department " + id,
  head:
    id === "alpha"
      ? { id: "head", fullName: "Zeta", role: "STAFF", position: "Lead" }
      : null,
  members:
    id === "alpha"
      ? [
          {
            id: "head-emp",
            userId: "head",
            fullName: "Zeta",
            position: "Lead",
            user: { id: "head", fullName: "Zeta", role: "STAFF" },
          },
          {
            id: "person",
            userId: null,
            fullName: "Synthetic Member",
            position: "Designer",
            user: null,
          },
        ]
      : [],
})
const table = (page: Page) =>
  page.getByRole("table", { name: "Project Management departments" })
const search = (page: Page) =>
  page.getByRole("searchbox", { name: "Search departments" })
const trigger = (page: Page, name: string) =>
  table(page).getByRole("button", { name: "Actions for " + name, exact: true })
const dialog = (page: Page) => page.getByRole("dialog")
function gate() {
  let release!: () => void
  const ready = new Promise<void>((done) => {
    release = done
  })
  return { ready, release }
}
const reply = (route: Route, departments = data) =>
  route.fulfill({ json: { departments } })
async function open(
  page: Page,
  handler: (route: Route) => Promise<void> = (route) => {
    const last = new URL(route.request().url()).pathname.slice(api.length + 1)
    return last
      ? route.fulfill({ json: { department: detail(last) } })
      : reply(route)
  },
  suffix = "",
) {
  await restoreSession(page, "SUPERADMIN")
  await page.route(pattern, handler)
  await page.goto(path + suffix)
}
async function show(page: Page, name = "Alpha 2") {
  await trigger(page, name).click()
  await page
    .getByRole("menuitem", { name: "View Department Details", exact: true })
    .click()
}
async function tab(page: Page, target: ReturnType<Page["locator"]>) {
  await expect(target).toBeVisible({ timeout: 3000 })
  for (let i = 0; i < 65; i++) {
    if (await target.evaluate((el) => el === document.activeElement)) {
      expect(await target.evaluate((el) => el.matches(":focus-visible"))).toBe(
        true,
      )
      return
    }
    await page.keyboard.press("Tab")
  }
  await expect(target).toBeFocused({ timeout: 1000 })
}

test("PG-047-T014 independently denies roles and missing frontend company grants", async ({
  browser,
  baseURL,
  page,
}) => {
  test.setTimeout(120000)
  for (const [role, missing] of [
    ["ANON", null],
    ["USER", null],
    ["STAFF", null],
    ["ADMIN", null],
    ...company.map((grant) => ["SUPERADMIN", grant] as const),
  ] as const) {
    const ctx = await browser.newContext({ baseURL })
    try {
      const tab = await ctx.newPage()
      if (role !== "ANON") await restoreSession(tab, role)
      if (missing)
        await tab.route("**/api/auth/me", (route) =>
          route.fulfill({
            json: {
              user: {
                id: "pg047-root",
                fullName: "Synthetic Root",
                email: "root@pg047.test",
                role: "SUPERADMIN",
                isActive: true,
                permissions: company.filter((grant) => grant !== missing),
              },
            },
          }),
        )
      let calls = 0
      await tab.route(pattern, (route) => {
        calls++
        return reply(route)
      })
      await tab.goto(path)
      await expect(tab).toHaveURL(
        role === "ANON"
          ? /\/login$/
          : role === "USER"
            ? /\/dashboard$/
            : /\/module$/,
        { timeout: 20000 },
      )
      expect(calls).toBe(0)
    } finally {
      await ctx.close()
    }
  }
  await open(page)
  await expect(trigger(page, "Alpha 2")).toBeVisible()
  await page.route("**/api/auth/me", (route) =>
    route.fulfill({
      status: 401,
      json: { error: "Invalid or expired session" },
    }),
  )
  await page.evaluate(() =>
    window.dispatchEvent(new Event("nexus:account-updated")),
  )
  await expect(page).toHaveURL(/\/internal\/login$/, { timeout: 20000 })
  await expect(table(page)).toHaveCount(0)
})

test("PG-047-T015 restores canonical local search and does not refetch on edits", async ({
  page,
}) => {
  let reads = 0
  await open(
    page,
    (route) => {
      reads++
      return reply(route, [...data, row("literal", "Design [literal]")])
    },
    "?search=+ALPHA+&sort=name&page=01&layout=grid",
  )
  await expect(page).toHaveURL(/\?search=ALPHA$/)
  await expect(trigger(page, "Alpha 2")).toBeVisible()
  await page.reload()
  await expect(search(page)).toHaveValue("ALPHA")
  await expect(trigger(page, "Alpha 2")).toBeVisible()
  const baseline = reads
  for (const [input, selected] of [
    ["alpha", "Alpha 2"],
    ["BRAVO", "Bravo"],
    ["Zeta", "Alpha 2"],
    ["head-beta@PG047.test", "alpha 10"],
    ["[literal]", "Design [literal]"],
  ]) {
    await search(page).fill("obsolete")
    await search(page).fill(input)
    await expect(trigger(page, selected)).toBeVisible()
    await expect
      .poll(() => new URL(page.url()).searchParams.get("search"))
      .toBe(input)
  }
  await search(page).fill("unmatched")
  await expect(table(page).getByText(/No results for/)).toBeVisible()
  expect(reads).toBe(baseline)
})

test("PG-047-T016 verifies exact sort orders and ten-row local window", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const census = Array.from({ length: 11 }, (_, index) =>
    row("d" + index, "Dept " + String(index + 1).padStart(2, "0")),
  )
  let reads = 0
  let rows = data
  await open(page, (route) => {
    reads++
    return reply(route, rows)
  })
  async function ordered(names: string[]) {
    await expect(
      table(page).getByRole("button", { name: /^Actions for / }),
    ).toHaveCount(names.length)
    expect(
      await table(page)
        .getByRole("button", { name: /^Actions for / })
        .evaluateAll((items) =>
          items.map((el) => el.getAttribute("aria-label")),
        ),
    ).toEqual(names.map((name) => "Actions for " + name))
  }
  await expect(trigger(page, "Alpha 2")).toBeVisible()
  const initial = reads
  await ordered(["Alpha 2", "alpha 10", "Bravo"])
  for (const [heading, first, second] of [
    [
      "Sort by Department",
      ["Bravo", "alpha 10", "Alpha 2"],
      ["Alpha 2", "alpha 10", "Bravo"],
    ],
    [
      "Sort by Department Head",
      ["alpha 10", "Bravo", "Alpha 2"],
      ["Alpha 2", "Bravo", "alpha 10"],
    ],
    [
      "Sort by Members",
      ["Alpha 2", "alpha 10", "Bravo"],
      ["Bravo", "Alpha 2", "alpha 10"],
    ],
    [
      "No. of Projects, including archived projects",
      ["Alpha 2", "alpha 10", "Bravo"],
      ["Bravo", "Alpha 2", "alpha 10"],
    ],
  ] as const) {
    const control = table(page).getByRole("button", {
      name: heading,
      exact: true,
    })
    for (const expected of [first, second]) {
      const url = page.url()
      await control.click()
      await expect.poll(() => page.url()).not.toBe(url)
      await ordered([...expected])
    }
  }
  expect(reads).toBe(initial)
  rows = census
  await page.goto(path + "?page=100000")
  await expect(page).toHaveURL(/\?page=2$/)
  await expect(trigger(page, "Dept 11")).toBeVisible()
  await ordered(["Dept 11"])
  await page.getByRole("button", { name: "Previous page" }).click()
  await ordered(census.slice(0, 10).map((r) => r.name))
  const pages = page.getByRole("navigation", { name: "Department pages" })
  await expect(
    page.getByRole("status").filter({
      hasText: "Showing 1" + String.fromCodePoint(8211) + "10 of 11",
    }),
  ).toBeVisible()
  const finalReads = reads
  await pages.getByRole("button", { name: "Next page" }).click()
  await ordered(["Dept 11"])
  await expect(
    page.getByRole("status").filter({
      hasText: "Showing 11" + String.fromCodePoint(8211) + "11 of 11",
    }),
  ).toBeVisible()
  await table(page)
    .getByRole("button", { name: "Sort by Department", exact: true })
    .click()
  await ordered(
    census
      .slice(1)
      .reverse()
      .map((row) => row.name),
  )
  expect(new URL(page.url()).searchParams.get("page")).toBeNull()
  await pages.getByRole("button", { name: "Next page" }).click()
  await ordered(["Dept 01"])
  await search(page).fill("Dept 11")
  await ordered(["Dept 11"])
  expect(new URL(page.url()).searchParams.get("page")).toBeNull()
  expect(reads).toBe(finalReads)
})

test("PG-047-T017 independently observes list loading and retry", async ({
  page,
}) => {
  const entered = gate(),
    release = gate()
  let mode: "held" | "empty" | "data" | "denied" = "held"
  let calls = 0
  const literal = "<img src=x data-pg047-unsafe>"
  try {
    await open(
      page,
      async (route) => {
        calls++
        if (mode === "held") {
          entered.release()
          await release.ready
          return route.fulfill({ status: 503, json: { error: literal } })
        }
        if (mode === "denied")
          return route.fulfill({
            status: 403,
            json: { error: "Synthetic directory denial" },
          })
        return reply(route, mode === "data" ? data : [])
      },
      "?page=100000",
    )
    await entered.ready
    await expect(table(page)).toHaveAttribute("aria-busy", "true")
    release.release()
    await expect(table(page).getByText(literal, { exact: true })).toBeVisible()
    await expect(page.locator("[data-pg047-unsafe]")).toHaveCount(0)
    await expect(page).toHaveURL(/page=100000$/)
    mode = "empty"
    const before = calls
    await table(page)
      .getByRole("button", { name: /try again|retry/i })
      .click()
    await expect(
      table(page).getByText("No departments created yet."),
    ).toBeVisible()
    expect(calls).toBe(before + 1)
    mode = "data"
    await page.reload()
    await expect(trigger(page, "Alpha 2")).toBeVisible()
    mode = "denied"
    await page.reload()
    await expect(
      table(page).getByText("Synthetic directory denial", { exact: true }),
    ).toBeVisible()
    await expect(trigger(page, "Alpha 2")).toHaveCount(0)
    await expect(
      page.getByRole("navigation", { name: "Department pages" }),
    ).toHaveCount(0)
  } finally {
    release.release()
  }
})

test("PG-047-T018 scopes drawer identity and retries failures independently", async ({
  page,
}) => {
  let status = 200
  const calls: string[] = []
  await page.setViewportSize({ width: 1440, height: 900 })
  await open(
    page,
    (route) => {
      const id = new URL(route.request().url()).pathname.slice(api.length + 1)
      if (!id) return reply(route)
      calls.push(id)
      return status === 200
        ? route.fulfill({ json: { department: detail(id) } })
        : route.fulfill({
            status,
            json: { error: "Synthetic department error " + status },
          })
    },
    "?sort=projects",
  )
  await show(page)
  await expect(
    dialog(page).getByRole("heading", { name: "Alpha 2", exact: true }),
  ).toBeVisible()
  await expect(
    dialog(page).getByText("Synthetic Member", { exact: true }),
  ).toBeVisible()
  await expect(dialog(page).getByText("Zeta", { exact: true })).toHaveCount(1)
  await dialog(page).getByRole("button", { name: "Done" }).click()
  await expect(dialog(page)).toHaveCount(0)
  for (const failure of [404, 403, 500]) {
    status = failure
    await show(page, "Bravo")
    await expect(
      dialog(page).getByText("Synthetic department error " + failure),
    ).toBeVisible()
    status = 200
    await dialog(page)
      .getByRole("button", { name: /try again|retry/i })
      .click()
    await expect(
      dialog(page).getByText("Unassigned", { exact: true }),
    ).toBeVisible()
    await dialog(page)
      .getByRole("button", { name: "Close department details" })
      .click()
    await expect(dialog(page)).toHaveCount(0)
  }
  expect(calls[0]).toBe("alpha")
  const firstBravo = calls.indexOf("bravo")
  expect(firstBravo).toBeGreaterThanOrEqual(1)
  expect(calls.slice(0, firstBravo).every((id) => id === "alpha")).toBe(true)
  expect(calls.slice(firstBravo).every((id) => id === "bravo")).toBe(true)
  expect(calls.slice(firstBravo).length).toBeGreaterThanOrEqual(6)
  await expect(page).toHaveURL(/sort=projects$/)
})

test("PG-047-T019 observes cancellation and positively delivered obsolete detail separately", async ({
  page,
}) => {
  test.setTimeout(65000)
  const started = gate(),
    release = gate()
  let phase = "abort"
  await page.addInitScript(() => {
    const original = window.fetch.bind(window)
    window.fetch = async (input, init) => {
      const target = String(input)
      if (
        target.endsWith("directory/alpha") &&
        sessionStorage.getItem("pg047-late") === "yes"
      ) {
        const res = await original(input, { ...init, signal: null })
        const body = await res.clone().json()
        document.documentElement.dataset.pg047Delivered = body.department.name
        return res
      }
      try {
        return await original(input, init)
      } catch (error) {
        if (
          (target.endsWith("directory/alpha") ||
            target.endsWith("project-management-directory")) &&
          init?.signal?.aborted &&
          error instanceof DOMException &&
          error.name === "AbortError"
        )
          if (target.endsWith("directory/alpha"))
            document.documentElement.dataset.pg047Aborted = "true"
          else sessionStorage.setItem("pg047-list-aborted", "yes")
        throw error
      }
    }
  })
  const obsolete = gate(),
    old = gate()
  await open(page, async (route) => {
    const id = new URL(route.request().url()).pathname.slice(api.length + 1)
    if (!id) return reply(route)
    if (id === "alpha") {
      if (phase === "denied")
        return route.fulfill({
          status: 403,
          json: { error: "Synthetic detail denial" },
        })
      if (phase === "abort") {
        started.release()
        await release.ready
      } else {
        old.release()
        await obsolete.ready
      }
    }
    return route.fulfill({ json: { department: detail(id) } })
  })
  try {
    await show(page)
    await started.ready
    await expect(dialog(page).getByRole("status")).toHaveText(
      /Loading department details/,
    )
    await dialog(page)
      .getByRole("button", { name: "Close department details" })
      .click()
    await expect(dialog(page)).toHaveCount(0)
    await expect(page.locator("html")).toHaveAttribute(
      "data-pg047-aborted",
      "true",
    )
    release.release()
    phase = "late"
    await page.evaluate(() => sessionStorage.setItem("pg047-late", "yes"))
    await show(page)
    await old.ready
    await dialog(page)
      .getByRole("button", { name: "Close department details" })
      .click()
    await expect(dialog(page)).toHaveCount(0)
    await show(page, "Bravo")
    await expect(
      dialog(page).getByRole("heading", { name: "Bravo" }),
    ).toBeVisible()
    obsolete.release()
    await expect(page.locator("html")).toHaveAttribute(
      "data-pg047-delivered",
      "Alpha 2",
    )
    await expect(
      dialog(page).getByRole("heading", { name: "Bravo" }),
    ).toBeVisible()
    await expect(dialog(page).getByText("Synthetic Member")).toHaveCount(0)
    await dialog(page)
      .getByRole("button", { name: "Close department details" })
      .click()
    await expect(dialog(page)).toHaveCount(0)
    phase = "denied"
    await page.evaluate(() => sessionStorage.removeItem("pg047-late"))
    await show(page)
    await expect(
      dialog(page).getByText("Synthetic detail denial", { exact: true }),
    ).toBeVisible()
    await expect(
      dialog(page).getByText("Synthetic Member", { exact: true }),
    ).toHaveCount(0)
    await expect(
      dialog(page).getByRole("heading", { name: "Bravo", exact: true }),
    ).toHaveCount(0)
    await dialog(page)
      .getByRole("button", { name: "Close department details" })
      .click()
    await expect(dialog(page)).toHaveCount(0)
  } finally {
    release.release()
    obsolete.release()
  }
  const listStarted = gate(),
    listRelease = gate()
  await page.unroute(pattern)
  await page.route(pattern, async (route) => {
    if (new URL(route.request().url()).pathname === api) {
      listStarted.release()
      await listRelease.ready
    }
    return reply(route)
  })
  try {
    await page.goto(path)
    await listStarted.ready
    await page.request.get("/settings")
    await page.getByRole("button", { name: "Account menu" }).click()
    await page.getByRole("menuitem", { name: "Settings", exact: true }).click()
    await expect(page).toHaveURL(/\/settings$/)
    await expect
      .poll(() =>
        page.evaluate(() => sessionStorage.getItem("pg047-list-aborted")),
      )
      .toBe("yes")
    await expect(table(page)).toHaveCount(0)
  } finally {
    listRelease.release()
  }
})

async function size(page: Page, dimension: number, container: boolean) {
  await page.setViewportSize({
    width: container ? 1150 : dimension,
    height: 900,
  })
  const measure = () =>
    table(page).evaluate((el) => {
      let node: HTMLElement | null = el
      while (node && getComputedStyle(node).containerType === "normal")
        node = node.parentElement
      if (!node) throw new Error("Missing table query container")
      const css = getComputedStyle(node)
      return (
        node.clientWidth -
        parseFloat(css.paddingLeft) -
        parseFloat(css.paddingRight)
      )
    })
  if (container) {
    for (let i = 0; i < 5; i++) {
      const diff = dimension - (await measure())
      if (!diff) break
      await page.setViewportSize({
        width: page.viewportSize()!.width + diff,
        height: 900,
      })
    }
    expect(await measure()).toBe(dimension)
  }
  console.log(
    "PG047 size",
    JSON.stringify({
      dimension,
      container,
      actualViewport: await page.evaluate(() => innerWidth),
      table: await measure(),
    }),
  )
}
const variants = [
  ...widths.map((w) => [w, false] as const),
  ...([819, 820, 821] as const).map((w) => [w, true] as const),
]

test("PG-047-T020 proves keyboard menu visibility and exact row actions", async ({
  page,
}) => {
  test.setTimeout(220000)
  await open(page)
  await page.route("**/api/project-workspace/directory?**", (route) =>
    route.fulfill({ json: { rows: [], total: 0, page: 1, pageSize: 10 } }),
  )
  const errors: string[] = []
  for (const [width, container] of variants) {
    await size(page, width, container)
    await tab(page, search(page))
    const sort = table(page).getByRole("button", {
      name: "Sort by Department",
      exact: true,
    })
    if (
      await sort.evaluate((el) => {
        const rect = el.getBoundingClientRect()
        return rect.width > 1 && rect.height > 1 && rect.right > 0
      })
    )
      await tab(page, sort)
    for (const label of ["View Department Details", "View Workspaces"]) {
      try {
        const source = trigger(page, "Alpha 2")
        await tab(page, source)
        await page.keyboard.press("ArrowDown")
        const item = page.getByRole("menuitem", { name: label, exact: true })
        await expect(item).toBeVisible({ timeout: 1200 })
        await page.keyboard.press("Home")
        if (label === "View Department Details")
          await page.keyboard.press("ArrowDown")
        await expect(item).toBeFocused()
        await page.keyboard.press("Enter")
        if (label === "View Department Details") {
          await expect(
            dialog(page).getByRole("heading", { name: "Alpha 2" }),
          ).toBeVisible()
          await page.keyboard.press("Escape")
          await expect(dialog(page)).toHaveCount(0)
          await expect(source).toBeFocused({ timeout: 1200 })
        } else {
          await expect(page).toHaveURL(
            /\/project-management\/departments\/alpha\/projects$/,
          )
          await page.goBack()
          await expect(source).toBeVisible()
        }
        console.log("PG047 keyboard action completed", width, container, label)
      } catch (error) {
        const observed = await page.evaluate(() => ({
          focus: document.activeElement?.tagName,
          menus: [...document.querySelectorAll('[role="menu"]')].map((el) => ({
            visibility: getComputedStyle(el).visibility,
            box: el.getBoundingClientRect().toJSON(),
          })),
        }))
        console.log(
          "PG047 keyboard result",
          width,
          container,
          label,
          JSON.stringify(observed),
        )
        errors.push(
          width + " " + container + " " + label + ": " + String(error),
        )
        await page.keyboard.press("Escape")
      }
    }
  }
  expect(errors).toEqual([])
})

test("PG-047-T021 independently verifies named drawer keyboard dismissal and return", async ({
  page,
}) => {
  test.setTimeout(220000)
  await open(page)
  const errors: string[] = []
  for (const [width, container] of variants) {
    await size(page, width, container)
    for (const action of ["Done", "Close department details", "Escape"]) {
      try {
        await show(page)
        await expect(
          dialog(page).getByRole("heading", { name: "Alpha 2" }),
        ).toBeVisible()
        await page.keyboard.press("Tab")
        expect(
          await dialog(page).evaluate((el) =>
            el.contains(document.activeElement),
          ),
        ).toBe(true)
        if (action === "Escape") await page.keyboard.press("Escape")
        else {
          await tab(
            page,
            dialog(page).getByRole("button", { name: action, exact: true }),
          )
          expect(
            await dialog(page).evaluate((el) =>
              el.contains(document.activeElement),
            ),
          ).toBe(true)
          await page.keyboard.press("Enter")
        }
        await expect(dialog(page)).toHaveCount(0)
        try {
          await expect(trigger(page, "Alpha 2")).toBeFocused({ timeout: 900 })
        } finally {
          await tab(page, search(page))
        }
        console.log("PG047 drawer action completed", width, container, action)
      } catch (error) {
        console.log(
          "PG047 drawer result",
          width,
          container,
          action,
          await page.evaluate(() => document.activeElement?.tagName),
        )
        errors.push(
          width + " " + container + " " + action + ": " + String(error),
        )
        await page.keyboard.press("Escape")
      }
    }
  }
  expect(errors).toEqual([])
})
