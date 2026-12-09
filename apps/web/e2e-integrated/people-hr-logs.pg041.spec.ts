import { expect, test } from "@playwright/test"

const upstream = process.env.API_PROXY_TARGET ?? ""
const key = process.env.PG041_BROWSER_KEY ?? ""
const origin = process.env.PG041_ORIGIN ?? ""
const endpoint = "/api/people-hr-logs"
const route = "/module/people-hr/logs"
const name = "Synthetic Quartz Employee"

type Actor = {
  id: string
  token: string
  refreshToken: string
  departmentId: string
}
type Effect = {
  id: string
  operationId: string
  actorAccountId: string
  actorRoleAtTime: string
  action: string
  origin: string
}
type State = {
  receipts: {
    method: string
    path: string
    query: Record<string, string>
    status: number
    actor: string | null
  }[]
  protected: { accounts: Effect[]; workforce: Effect[] }
  sessions: { id: string; userId: string; lastActiveAt: string | null }[]
}

test("PG-041-T024 real rewrite, producer, drawer and independent denial", async ({
  page,
  browser,
  request,
}) => {
  const observation = async <T>(path: string): Promise<T> => {
    const response = await request.get(upstream + "/__pg041/" + path, {
      headers: { "x-pg041-key": key },
    })
    expect(response.status()).toBe(200)
    return response.json()
  }
  const producer = await observation<Actor>("session/writer")
  const reader = await observation<Actor>("session/reader")
  const denied = await observation<Actor>("session/denied")
  const created = await request.post(upstream + "/api/employees", {
    headers: { Authorization: "Bearer " + producer.token },
    data: {
      employeeId: "EXP-PG041-EMP",
      fullName: name,
      email: "pg041-employee@example.test",
      password: "Synthetic!041Password",
      contactNumber: "09123456789",
      position: "Synthetic Position",
      startDate: "2025-01-01",
      employmentType: "FULL_TIME",
      status: "ACTIVE",
      departmentId: producer.departmentId,
      teamId: null,
    },
  })
  expect(created.status(), await created.text()).toBe(201)
  const before = await observation<State>("state")
  const effects = [...before.protected.accounts, ...before.protected.workforce]
  expect(effects.map((effect) => effect.action).sort()).toEqual([
    "ASSIGNMENT_CHANGED",
    "CREATED",
    "CREATED",
  ])
  const operation = effects[0].operationId
  for (const effect of effects)
    expect(effect).toMatchObject({
      operationId: operation,
      actorAccountId: producer.id,
      actorRoleAtTime: "ADMIN",
      origin: "EMPLOYEE_MANAGEMENT",
    })
  const session = async (context: typeof page, actor: Actor) => {
    await context.addInitScript(
      ({ actor, origin }) => {
        if (location.origin !== origin) return
        sessionStorage.setItem("nexus.auth.token", actor.token)
        sessionStorage.setItem("nexus.auth.refreshToken", actor.refreshToken)
      },
      { actor, origin },
    )
  }
  await session(page, reader)
  await page.goto(route)
  const observed = page.waitForResponse((response) => {
    const url = new URL(response.url())
    return (
      url.origin === origin &&
      url.pathname === endpoint &&
      url.searchParams.get("search") === name
    )
  })
  await page.getByRole("searchbox", { name: "Search logs" }).fill(name)
  const response = await observed
  expect(response.status()).toBe(200)
  const data = await response.json()
  expect(data.total).toBe(1)
  expect(data.events[0].operationId).toBe(operation)
  expect(
    data.events[0].effects.map((effect: { id: string }) => effect.id).sort(),
  ).toEqual(effects.map((effect) => effect.id).sort())
  await page.getByRole("button", { name: /View log:/ }).click()
  const drawer = page.getByRole("dialog")
  await expect(drawer.getByText(operation, { exact: true })).toBeVisible()
  for (const label of ["Staff login", "Employee", "Department"])
    await expect(
      drawer.getByRole("heading", { name: label, exact: true }),
    ).toBeVisible()
  const deniedContext = await browser.newContext({ baseURL: origin })
  try {
    const deniedPage = await deniedContext.newPage()
    await session(deniedPage, denied)
    const calls: string[] = []
    deniedPage.on("request", (event) => {
      if (new URL(event.url()).pathname === endpoint) calls.push(event.url())
    })
    await deniedPage.goto(route)
    await expect(deniedPage).toHaveURL(/\/module$/)
    expect(calls).toEqual([])
    const rejection = await deniedContext.request.get(endpoint, {
      headers: { Authorization: "Bearer " + denied.token },
    })
    expect(rejection.status()).toBe(403)
    expect(await rejection.json()).toEqual({
      error: "Insufficient permissions",
    })
  } finally {
    await deniedContext.close()
  }
  const after = await observation<State>("state")
  expect(after.protected).toEqual(before.protected)
  expect(after.sessions.map(({ id, userId }) => ({ id, userId }))).toEqual(
    before.sessions.map(({ id, userId }) => ({ id, userId })),
  )
  expect(after.receipts).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        method: "GET",
        path: endpoint,
        actor: reader.id,
        status: 200,
        query: expect.objectContaining({ search: name }),
      }),
      expect.objectContaining({
        method: "GET",
        path: endpoint,
        actor: denied.id,
        status: 403,
      }),
    ]),
  )
})
