import { expect, test, type Page } from "@playwright/test"

const path = "/project-management/overview"
const endpoint = "/api/project-management/overview"
const api = process.env.API_PROXY_TARGET
const site = process.env.PG049_ORIGIN
type Actor = { id: string; token: string; refreshToken: string }
type State = {
  domain: unknown
  links: { id: string; acceptedDepartmentId: string | null }[]
  receipts: object[]
}

test("PG-049-T021 actual Next rewrite and independent overview population", async ({
  page,
  browser,
  request,
}) => {
  test.setTimeout(120000)
  const observe = async <T>(suffix: string): Promise<T> => {
    const res = await request.get(api + "/__pg049/" + suffix, {
      headers: { "x-pg049-key": process.env.PG049_BROWSER_KEY! },
    })
    expect(res.status()).toBe(200)
    return res.json()
  }
  const root = await observe<Actor>("session/root")
  const admin = await observe<Actor>("session/admin")
  const before = await observe<State>("state")
  const empty = process.env.PG049_DATASET === "empty"
  expect(before.links.map((r) => [r.id, r.acceptedDepartmentId])).toEqual(
    empty
      ? []
      : [
          ["p1", "pg049-design"],
          ["p2", "pg049-design"],
          ["p3", "pg049-marketing"],
          ["p4", "pg049-marketing"],
          ["p5", "pg049-design"],
          ["p6", "pg049-marketing"],
          ["p7", null],
        ],
  )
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
  const received = page.waitForResponse(
    (r) => new URL(r.url()).pathname === endpoint,
  )
  await page.goto(path)
  const res = await received
  expect(res.status()).toBe(200)
  expect(new URL(res.url()).origin).toBe(site)
  const id = res.headers()["x-correlation-id"]
  expect(id).toMatch(/^[0-9a-f-]{36}$/)
  const data = await res.json()
  const populatedTotals = {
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
  expect(data.totals).toEqual(
    empty
      ? Object.fromEntries(Object.keys(populatedTotals).map((k) => [k, 0]))
      : populatedTotals,
  )
  expect(
    data.departments.map(
      (r: { departmentId: string; projectCount: number }) => [
        r.departmentId,
        r.projectCount,
      ],
    ),
  ).toEqual(
    empty
      ? []
      : [
          ["pg049-design", 3],
          ["pg049-marketing", 3],
          [null, 2],
        ],
  )
  const main = page.getByRole("main", { name: "Project Overview" })
  if (empty) {
    await expect(
      main.getByText("No project records yet.", { exact: true }),
    ).toBeVisible()
    await expect(
      main.getByText("No projects have been updated yet.", { exact: true }),
    ).toBeVisible()
  } else {
    await expect(main.getByText("38%", { exact: true })).toBeVisible()
    await expect(
      main.getByText("3 of 8 tasks complete", { exact: true }),
    ).toBeVisible()
    const target = main.getByRole("link", { name: "Design", exact: true })
    await expect(target).toHaveAttribute(
      "href",
      "/project-management/departments/pg049-design/projects",
    )
    for (let i = 0; i < 60; i++) {
      if (await target.evaluate((el) => el === document.activeElement)) break
      await page.keyboard.press("Tab")
    }
    await expect(target).toBeFocused()
    await page.keyboard.press("Enter")
    await expect
      .soft(page)
      .toHaveURL(/\/departments\/pg049-design\/projects$/, { timeout: 25000 })
  }
  const context = await browser.newContext({ baseURL: site })
  try {
    const denied = await context.newPage()
    await seed(denied, admin)
    let reads = 0
    denied.on("request", (r) => {
      if (new URL(r.url()).pathname === endpoint) reads++
    })
    await denied.goto(path)
    await expect(denied).toHaveURL(/\/module$/)
    expect(reads).toBe(0)
  } finally {
    await context.close()
  }
  expect(
    (
      await request.get(api + endpoint, {
        headers: { Authorization: "Bearer " + admin.token },
      })
    ).status(),
  ).toBe(403)
  expect((await request.get(api + endpoint)).status()).toBe(401)
  const after = await observe<State>("state")
  expect(after.links).toEqual(before.links)
  expect(after.domain).toEqual(before.domain)
  expect(after.receipts).toContainEqual(
    expect.objectContaining({
      method: "GET",
      path: endpoint,
      actor: root.id,
      status: 200,
      correlationId: id,
    }),
  )
  for (const [actor, status] of [
    [admin.id, 403],
    [null, 401],
  ] as const)
    expect(after.receipts).toContainEqual(
      expect.objectContaining({ method: "GET", path: endpoint, actor, status }),
    )
  console.log("PG049 actual rewrite receipts", JSON.stringify(after.receipts))
})
