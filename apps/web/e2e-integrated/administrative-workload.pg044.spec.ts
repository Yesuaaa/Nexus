import { expect, test, type Page } from "@playwright/test"

const origin = process.env.PG044_ORIGIN ?? ""
const upstream = process.env.API_PROXY_TARGET ?? ""
const key = process.env.PG044_BROWSER_KEY ?? ""
const path = "/module/service-operations/workload"
const endpoint = "/api/administrative-workload"
const week = "2026-11-09"
type Actor = {
  id: string
  token: string
  refreshToken: string
  employeeId: string
}
type Receipt = {
  actor: string
  path: string
  method: string
  status: number
  correlationId: string
  query: unknown
}
type State = {
  protected: {
    staff: { id: string; updatedAt: string }[]
    capacity: {
      employeeId: string
      scheduledHours: number
      timeOffHours: number
    }[]
    serviceHistory: unknown[]
  }
  receipts: Receipt[]
  sessions: { id: string; userId: string; lastActiveAt: string | null }[]
}

test("PG-044-T023 actual workload rewrite and independent capacity producer", async ({
  page,
  browser,
  request,
}) => {
  test.setTimeout(90000)
  async function inspect<T>(part: string): Promise<T> {
    const response = await request.get(`${upstream}/__pg044/${part}`, {
      headers: { "x-pg044-key": key },
    })
    expect(response.status()).toBe(200)
    return response.json()
  }
  const head = await inspect<Actor>("session/writer")
  const reader = await inspect<Actor>("session/reader")
  const admin = await inspect<Actor>("session/denied")
  async function session(tab: Page, actor: Actor) {
    await tab.addInitScript(
      ({ origin, actor }) => {
        if (location.origin !== origin) return
        sessionStorage.setItem("nexus.auth.token", actor.token)
        sessionStorage.setItem("nexus.auth.refreshToken", actor.refreshToken)
      },
      { origin, actor },
    )
    await tab.clock.setFixedTime(new Date("2026-11-10T12:00:00Z"))
  }
  const baseline = await inspect<State>("state")
  expect(baseline.protected.capacity).toEqual([
    expect.objectContaining({
      employeeId: head.employeeId,
      scheduledHours: 40,
      timeOffHours: 8,
    }),
  ])
  expect(baseline.protected.serviceHistory).toEqual([])
  await session(page, reader)
  async function verifyReader(
    capacity: number,
    percent: number,
    scheduled: number,
    remaining: number,
  ) {
    const result = page.waitForResponse((response) => {
      const url = new URL(response.url())
      return (
        url.origin === origin &&
        url.pathname === endpoint &&
        url.searchParams.get("week") === week
      )
    })
    await page.goto(path)
    const response = await result
    expect(response.status()).toBe(200)
    const data = await response.json()
    expect(
      data.staff.map(({ fullName }: { fullName: string }) => fullName),
    ).toEqual(["Alice", "Head"])
    expect(data.staff[0]).toMatchObject({
      id: head.employeeId,
      capacity: { scheduledHours: scheduled, timeOffHours: 8 },
      assignments: [{ weeklyHours: 36 }],
    })
    const row = page.getByRole("row").filter({ hasText: "Alice" })
    await expect(
      row.getByText(`36 / ${capacity} hrs`, { exact: true }),
    ).toBeVisible()
    await expect(row.getByText(`${percent}%`, { exact: true })).toBeVisible()
    const overview = page.getByLabel("Staff workload overview")
    await expect(
      overview.getByText(`${percent}%`, { exact: true }),
    ).toBeVisible()
    await expect(
      overview.getByText(`36h assigned / ${capacity}h capacity`, {
        exact: true,
      }),
    ).toBeVisible()
    await row.getByRole("button", { name: "More actions for Alice" }).click()
    await page.getByRole("menuitem", { name: "View workload" }).click()
    const drawer = page.getByRole("dialog")
    await expect(drawer.getByText("36 hrs/week", { exact: true })).toBeVisible()
    await expect(
      drawer
        .getByText("Remaining capacity", { exact: true })
        .locator("..")
        .getByRole("definition"),
    ).toHaveText(`${remaining} hrs`)
    await drawer.getByRole("button", { name: "Close workload details" }).click()
    return response.headers()["x-correlation-id"]
  }
  const firstTrace = await verifyReader(32, 113, 40, 0)
  expect((await inspect<State>("state")).protected).toEqual(baseline.protected)
  const headContext = await browser.newContext()
  let producer: { status: number; trace: string | null }
  try {
    const tab = await headContext.newPage()
    await tab.goto(origin + "/internal/login")
    producer = await tab.evaluate(
      async ({ head, week }) => {
        const response = await fetch("/api/workload/capacity", {
          method: "PUT",
          headers: {
            Authorization: "Bearer " + head.token,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            employeeId: head.employeeId,
            week,
            scheduledHours: 56,
            timeOffHours: 8,
          }),
        })
        return {
          status: response.status,
          trace: response.headers.get("X-Correlation-ID"),
        }
      },
      { head, week },
    )
  } finally {
    await headContext.close()
  }
  expect(producer.status).toBe(200)
  expect(producer.trace).toMatch(/^[0-9a-f-]{36}$/)
  const updated = await inspect<State>("state")
  expect(updated.protected.capacity).toEqual([
    expect.objectContaining({
      employeeId: head.employeeId,
      scheduledHours: 56,
      timeOffHours: 8,
      updatedById: head.id,
    }),
  ])
  expect(updated.protected.serviceHistory).toEqual([
    expect.objectContaining({
      actorId: head.id,
      actorRole: "STAFF",
      event: "CAPACITY_UPDATED",
      outcome: "SUCCESS",
      subjectId: head.employeeId,
      correlationId: producer.trace,
      changes: [{ field: "Scheduled hours", before: 40, after: 56 }],
    }),
  ])
  expect({
    ...updated.protected,
    staff: updated.protected.staff.map((entry) =>
      entry.id === head.employeeId
        ? {
            ...entry,
            updatedAt: baseline.protected.staff.find(
              ({ id }) => id === entry.id,
            )?.updatedAt,
          }
        : entry,
    ),
    capacity: baseline.protected.capacity,
    serviceHistory: baseline.protected.serviceHistory,
  }).toEqual(baseline.protected)
  const finalTrace = await verifyReader(48, 75, 56, 12)
  const adminContext = await browser.newContext({ baseURL: origin })
  try {
    const tab = await adminContext.newPage()
    await session(tab, admin)
    const reads: string[] = []
    tab.on("request", (req) => {
      if (new URL(req.url()).pathname === endpoint) reads.push(req.url())
    })
    await tab.goto(path)
    await expect(tab).toHaveURL(/\/module$/)
    expect(reads).toEqual([])
    const response = await adminContext.request.get(
      `${endpoint}?week=${week}`,
      {
        headers: { Authorization: "Bearer " + admin.token },
      },
    )
    expect(response.status()).toBe(403)
    expect(await response.json()).toEqual({
      error: "Organization-wide workload read access is required",
    })
  } finally {
    await adminContext.close()
  }
  const final = await inspect<State>("state")
  expect(final.protected).toEqual(updated.protected)
  expect(final.sessions.map(({ id, userId }) => ({ id, userId }))).toEqual(
    baseline.sessions.map(({ id, userId }) => ({ id, userId })),
  )
  for (const [index, record] of final.sessions.entries()) {
    const earlier = baseline.sessions[index].lastActiveAt
    if (earlier)
      expect(Date.parse(record.lastActiveAt ?? "")).toBeGreaterThanOrEqual(
        Date.parse(earlier),
      )
  }
  expect(final.receipts).toEqual(
    expect.arrayContaining([
      ...[firstTrace, finalTrace].map((trace) =>
        expect.objectContaining({
          method: "GET",
          path: endpoint,
          status: 200,
          actor: reader.id,
          correlationId: trace,
          query: { week },
        }),
      ),
      expect.objectContaining({
        method: "PUT",
        path: "/api/workload/capacity",
        status: 200,
        actor: head.id,
        correlationId: producer.trace,
      }),
      expect.objectContaining({
        method: "GET",
        path: endpoint,
        status: 403,
        actor: admin.id,
      }),
    ]),
  )
})
