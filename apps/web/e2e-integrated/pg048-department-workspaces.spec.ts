import { test, expect, type Page } from "@playwright/test"

const api = process.env.API_PROXY_TARGET
const site = process.env.PG048_ORIGIN
const metadata = "/api/departments/project-management-directory"
const directory = "/api/project-workspace/directory"
const a = "pg048-design",
  b = "pg048-marketing"
const detail =
  "/api/project-workspace/admin/departments/" + a + "/workspaces/group%3Ashared"
const url = (id: string) =>
  "/project-management/departments/" + id + "/projects?sort=name&view=all"

type Actor = { id: string; token: string; refreshToken: string }
type State = {
  domain: unknown
  links: {
    id: string
    workspaceGroupId: string | null
    acceptedDepartmentId: string
  }[]
  receipts: {
    path: string
    method: string
    actor: string | null
    status: number
    correlationId: string
  }[]
}
type List = {
  rows: {
    rowId: string
    progress: { completed: number; total: number } | null
  }[]
  total: number
}

test("PG-048-T027 actual Next rewrite reaches Express and owned PGlite", async ({
  page,
  browser,
  request,
}) => {
  test.setTimeout(120000)
  const observe = async <T>(suffix: string): Promise<T> => {
    const res = await request.get(api + "/__pg048/" + suffix, {
      headers: { "x-pg048-key": process.env.PG048_BROWSER_KEY! },
    })
    expect(res.status()).toBe(200)
    return res.json()
  }
  const root = await observe<Actor>("session/root")
  const admin = await observe<Actor>("session/admin")
  const before = await observe<State>("state")
  expect(
    before.links.map(({ id, workspaceGroupId, acceptedDepartmentId }) => [
      id,
      workspaceGroupId,
      acceptedDepartmentId,
    ]),
  ).toEqual([
    ["a1", "shared", a],
    ["a2", "shared", a],
    ["a4", "terminal", a],
    ["b1", "shared", b],
    ["shared", null, a],
  ])
  const seed = (tab: Page, actor: Actor) =>
    tab.addInitScript(
      ({ site, actor }) => {
        if (location.origin !== site) return
        sessionStorage.setItem("nexus.auth.token", actor.token)
        sessionStorage.setItem("nexus.auth.refreshToken", actor.refreshToken)
      },
      { site, actor },
    )
  await seed(page, root)
  await page.setViewportSize({ width: 1440, height: 900 })
  const browserReceipts: { path: string; correlationId: string }[] = []
  for (const [id, count, order, numerator, denominator] of [
    [
      a,
      4,
      ["group:shared", "ungrouped-project:shared", "group:terminal"],
      2,
      5,
    ],
    [b, 1, ["group:shared"], 5, 5],
  ] as const) {
    const receipt = page.waitForResponse((r) => {
      const received = new URL(r.url())
      return (
        received.pathname === directory &&
        received.searchParams.get("departmentId") === id
      )
    })
    const headerReceipt = page.waitForResponse(
      (r) => new URL(r.url()).pathname === metadata,
    )
    await page.goto(url(id))
    const res = await receipt
    expect(new URL(res.url()).origin).toBe(site)
    const header = await headerReceipt
    expect(new URL(header.url()).origin).toBe(site)
    expect(header.status()).toBe(200)
    const summary = (await header.json()) as {
      departments: { id: string; projectCount: number }[]
    }
    for (const [department, projects] of [
      [a, 4],
      [b, 1],
      ["pg048-empty", 0],
    ] as const) {
      expect(
        summary.departments.find((row) => row.id === department)?.projectCount,
      ).toBe(projects)
    }
    browserReceipts.push({
      path: directory,
      correlationId: res.headers()["x-correlation-id"],
    })
    browserReceipts.push({
      path: metadata,
      correlationId: header.headers()["x-correlation-id"],
    })
    expect(res.status()).toBe(200)
    const body = (await res.json()) as List
    expect(body.rows.map((r) => r.rowId)).toEqual(order)
    expect(body.total).toBe(order.length)
    expect(body.rows[0].progress).toEqual({
      completed: numerator,
      total: denominator,
    })
    const main = page.getByRole("main", {
      name: "Department project workspaces",
    })
    await expect(
      main.getByRole("group", { name: "Department project summary" }),
    ).toContainText(
      count + (count === 1 ? " total project" : " total projects"),
    )
    await expect(main.getByText("Alpha", { exact: true })).toBeVisible()
  }
  await page.goto(url(a))
  await page
    .getByRole("table", { name: "Department project workspaces" })
    .getByRole("button", { name: "More actions for Alpha", exact: true })
    .click()
  const drawerReceipt = page.waitForResponse(
    (r) => new URL(r.url()).pathname === detail,
  )
  await page
    .getByRole("menuitem", { name: "View details", exact: true })
    .click()
  const drawerResponse = await drawerReceipt
  browserReceipts.push({
    path: detail,
    correlationId: drawerResponse.headers()["x-correlation-id"],
  })
  expect(drawerResponse.status()).toBe(200)
  expect(new URL(drawerResponse.url()).origin).toBe(site)
  const drawer = (await drawerResponse.json()) as {
    projects: { id: string }[]
    progress: object
  }
  expect(drawer.projects.map((p) => p.id)).toEqual(["a1", "a2"])
  expect(drawer.progress).toEqual({ completed: 2, total: 5 })
  await expect(
    page
      .getByRole("dialog")
      .getByRole("heading", { name: "Alpha", exact: true }),
  ).toBeVisible()
  const context = await browser.newContext({ baseURL: site })
  try {
    const denied = await context.newPage()
    await seed(denied, admin)
    const reads: string[] = []
    denied.on("request", (r) => {
      const path = new URL(r.url()).pathname
      if ([metadata, directory, detail].includes(path)) reads.push(path)
    })
    await denied.goto(url(a))
    await expect(denied).toHaveURL(/\/module$/)
    expect(reads).toEqual([])
  } finally {
    await context.close()
  }
  for (const route of [metadata, directory + "?departmentId=" + a, detail]) {
    expect(
      (
        await request.get(api + route, {
          headers: { Authorization: "Bearer " + admin.token },
        })
      ).status(),
    ).toBe(403)
    expect((await request.get(api + route)).status()).toBe(401)
  }
  const after = await observe<State>("state")
  expect(after.links).toEqual(before.links)
  expect(after.domain).toEqual(before.domain)
  for (const { path, correlationId } of browserReceipts) {
    expect(correlationId).toMatch(/^[0-9a-f-]{36}$/)
    expect(after.receipts).toContainEqual(
      expect.objectContaining({
        path,
        correlationId,
        actor: root.id,
        method: "GET",
        status: 200,
      }),
    )
  }
  for (const path of [metadata, directory, detail]) {
    for (const [actor, status] of [
      [root.id, 200],
      [admin.id, 403],
      [null, 401],
    ] as const) {
      expect(after.receipts).toContainEqual(
        expect.objectContaining({
          path,
          method: "GET",
          actor,
          status,
          correlationId: expect.any(String),
        }),
      )
    }
  }
  console.log("PG048 scoped rewrite receipts", JSON.stringify(after.receipts))
})
