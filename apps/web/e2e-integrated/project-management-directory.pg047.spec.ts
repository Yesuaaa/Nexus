import { test, expect, type Page } from "@playwright/test"
const api = process.env.API_PROXY_TARGET
const site = process.env.PG047_ORIGIN
const path = "/api/departments/project-management-directory"
type Actor = { id: string; token: string; refreshToken: string }
type Observed = {
  domain: {
    projects: { id: string; requestId: string }[]
    requests: { id: string; acceptedDepartmentId: string | null }[]
  }
  receipts: object[]
}

test("PG-047-T022 actual rewrite verifies read-only directory scope", async ({
  page,
  browser,
  request,
}) => {
  test.setTimeout(120000)
  const observe = async <T>(suffix: string): Promise<T> => {
    const response = await request.get(api + "/__pg047/" + suffix, {
      headers: { "x-pg047-key": process.env.PG047_BROWSER_KEY! },
    })
    expect(response.status()).toBe(200)
    return response.json()
  }
  const root = await observe<Actor>("session/root"),
    admin = await observe<Actor>("session/admin")
  const before = await observe<Observed>("state")
  const counts: Record<string, number> = {}
  for (const project of before.domain.projects) {
    const request = before.domain.requests.find(
      (row) => row.id === project.requestId,
    )
    if (request?.acceptedDepartmentId)
      counts[request.acceptedDepartmentId] =
        (counts[request.acceptedDepartmentId] ?? 0) + 1
  }
  expect(counts).toEqual({ "pg047-design": 4, "pg047-marketing": 2 })
  const person = async (tab: Page, actor: Actor) =>
    tab.addInitScript(
      ({ site, actor }) => {
        if (location.origin !== site) return
        sessionStorage.setItem("nexus.auth.token", actor.token)
        sessionStorage.setItem("nexus.auth.refreshToken", actor.refreshToken)
      },
      { site, actor },
    )
  await person(page, root)
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/project-management")
  const table = page.getByRole("table", {
    name: "Project Management departments",
  })
  for (const [name, count] of [
    ["Design", "4"],
    ["Marketing", "2"],
    ["Ops", "0"],
  ]) {
    const trigger = table.getByRole("button", {
      name: "Actions for " + name,
      exact: true,
    })
    await expect(trigger).toBeVisible({ timeout: 25000 })
    const target = table.getByRole("row").filter({
      has: page.getByRole("button", {
        name: "Actions for " + name,
        exact: true,
      }),
    })
    await expect(target.getByRole("cell").nth(2)).toHaveText(count, {
      useInnerText: true,
    })
  }
  await table
    .getByRole("button", { name: "Actions for Design", exact: true })
    .click()
  await page
    .getByRole("menuitem", { name: "View Department Details", exact: true })
    .click()
  const panel = page.getByRole("dialog")
  await expect(
    panel.getByRole("heading", { name: "Design", exact: true }),
  ).toBeVisible()
  await expect(panel.getByText("4", { exact: true })).toBeVisible()
  await expect(panel.getByText("Twin Member", { exact: true })).toHaveCount(2)
  await expect(panel.getByText("Private Foreign Marker")).toHaveCount(0)
  const context = await browser.newContext()
  try {
    const denied = await context.newPage()
    await person(denied, admin)
    const reads: string[] = []
    denied.on("request", (event) => {
      if (new URL(event.url()).pathname.startsWith(path))
        reads.push(event.method())
    })
    await denied.goto(site + "/project-management")
    await expect(denied).toHaveURL(/\/module$/, { timeout: 20000 })
    expect(reads).toEqual([])
  } finally {
    await context.close()
  }
  for (const suffix of ["", "/pg047-design"]) {
    expect(
      (
        await request.get(api + path + suffix, {
          headers: { Authorization: "Bearer " + admin.token },
        })
      ).status(),
    ).toBe(403)
    expect((await request.get(api + path + suffix)).status()).toBe(401)
  }
  const after = await observe<Observed>("state")
  expect(after.domain).toEqual(before.domain)
  for (const suffix of ["", "/pg047-design"]) {
    for (const [actor, status] of [
      [root.id, 200],
      [admin.id, 403],
      [null, 401],
    ] as const)
      expect(after.receipts).toContainEqual(
        expect.objectContaining({
          path: path + suffix,
          method: "GET",
          actor,
          status,
        }),
      )
  }
  console.log(
    "PG047 verified counts and receipts",
    JSON.stringify({ counts, receipts: after.receipts }),
  )
})
