import { expect, test } from "@playwright/test"

const origin = process.env.PG043_ORIGIN ?? ""
const upstream = process.env.API_PROXY_TARGET ?? ""
const key = process.env.PG043_BROWSER_KEY ?? ""
const path = "/module/service-operations/logs"
const endpoint = "/api/service-operation-logs"
const name = "Synthetic Quartz Service"
type Actor = {
  id: string
  token: string
  refreshToken: string
  serviceId: string
}
type Audit = {
  id: string
  subjectId: string
  actorId: string
  actorRole: string
  event: string
  correlationId: string
  changes: unknown
}
type State = {
  protected: { logs: Audit[]; services: { id: string; isActive: boolean }[] }
  receipts: {
    method: string
    path: string
    query: Record<string, string>
    status: number
    actor: string | null
    correlationId: string | null
  }[]
  sessions: { id: string; userId: string; lastActiveAt: string | null }[]
}

test("PG-043-T030 actual rewrite, catalog status attribution, and independent denial", async ({
  page,
  browser,
  request,
}) => {
  const observe = async <T>(path: string): Promise<T> => {
    const response = await request.get(upstream + "/__pg043/" + path, {
      headers: { "x-pg043-key": key },
    })
    expect(response.status()).toBe(200)
    return response.json()
  }
  const owner = await observe<Actor>("session/writer")
  const reader = await observe<Actor>("session/reader")
  const denied = await observe<Actor>("session/denied")
  const initial = await observe<State>("state")
  expect(initial.protected.logs).toEqual([])
  expect(initial.protected.services).toEqual([
    expect.objectContaining({ id: owner.serviceId, isActive: true }),
  ])
  const writerContext = await browser.newContext({ baseURL: origin })
  let trace: string | null
  try {
    const writerPage = await writerContext.newPage()
    await writerPage.goto("/internal/login")
    const mutation = await writerPage.evaluate(async ({ serviceId, token }) => {
      const response = await fetch(`/api/services/${serviceId}/status`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ isActive: false }),
      })
      return {
        status: response.status,
        trace: response.headers.get("X-Correlation-ID"),
      }
    }, owner)
    expect(mutation.status).toBe(200)
    trace = mutation.trace
  } finally {
    await writerContext.close()
  }
  if (!trace) throw new Error("Missing producer correlation receipt")
  expect(trace).toMatch(/^[a-f\d-]{36}$/i)
  const before = await observe<State>("state")
  expect(before.protected.services).toEqual([
    expect.objectContaining({ id: owner.serviceId, isActive: false }),
  ])
  expect(before.protected.logs).toHaveLength(1)
  const audit = before.protected.logs[0]
  expect(audit).toMatchObject({
    subjectId: owner.serviceId,
    targetLabel: name,
    outcome: "SUCCESS",
    actorId: owner.id,
    actorRole: "ADMIN",
    actorName: "Synthetic pg043-browser-writer",
    event: "SERVICE_STATUS_CHANGED",
    correlationId: trace,
    endpoint: "PATCH /api/services/:id/status",
    changes: [
      { field: "Availability", before: "Available", after: "Unavailable" },
    ],
  })
  const session = async (p: typeof page, actor: Actor) => {
    await p.addInitScript(
      ({ actor, origin }) => {
        if (location.origin !== origin) return
        sessionStorage.setItem("nexus.auth.token", actor.token)
        sessionStorage.setItem("nexus.auth.refreshToken", actor.refreshToken)
      },
      { actor, origin },
    )
  }
  await session(page, reader)
  await page.goto(path)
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
  const readTrace = response.headers()["x-correlation-id"]
  expect(readTrace).toMatch(/^[a-f\d-]{36}$/i)
  const payload = await response.json()
  expect(payload.total).toBe(1)
  expect(payload.events[0]).toMatchObject({
    id: audit.id,
    correlationId: trace,
    changes: audit.changes,
  })
  expect(JSON.stringify(payload)).not.toContain("PRIVATE-PG043")
  await page.getByRole("button", { name: /View log:/ }).click()
  const drawer = page.getByRole("dialog")
  await expect(drawer.getByText(trace, { exact: true })).toBeVisible()
  await expect(
    drawer.getByText("Available \u2192 Unavailable", { exact: true }),
  ).toBeVisible()
  const context = await browser.newContext({ baseURL: origin })
  try {
    const deniedPage = await context.newPage()
    await session(deniedPage, denied)
    const requests: string[] = []
    deniedPage.on("request", (req) => {
      if (new URL(req.url()).pathname === endpoint) requests.push(req.url())
    })
    await deniedPage.goto(path)
    await expect(deniedPage).toHaveURL(/\/module$/)
    expect(requests).toEqual([])
    const denial = await context.request.get(endpoint, {
      headers: { Authorization: "Bearer " + denied.token },
    })
    expect(denial.status()).toBe(403)
    expect(await denial.json()).toEqual({ error: "Insufficient permissions" })
  } finally {
    await context.close()
  }
  const after = await observe<State>("state")
  expect(after.protected).toEqual(before.protected)
  expect(after.sessions.map(({ id, userId }) => ({ id, userId }))).toEqual(
    before.sessions.map(({ id, userId }) => ({ id, userId })),
  )
  for (const [index, session] of after.sessions.entries()) {
    const previous = before.sessions[index].lastActiveAt
    if (previous)
      expect(Date.parse(session.lastActiveAt ?? "")).toBeGreaterThanOrEqual(
        Date.parse(previous),
      )
  }
  expect(after.receipts).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        method: "PATCH",
        path: "/api/services/" + owner.serviceId + "/status",
        actor: owner.id,
        status: 200,
        correlationId: trace,
      }),
      expect.objectContaining({
        method: "GET",
        path: endpoint,
        actor: reader.id,
        status: 200,
        correlationId: readTrace,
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
