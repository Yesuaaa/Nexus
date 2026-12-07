import { expect, test } from "@playwright/test"
import { detail, exact, logApi, logRoute } from "../e2e/support/pg032-logs"

type Session = { token: string; refreshToken: string }
type Snapshot = {
  superadmin: string
  admin: string
  timestamp: string
  history: unknown
  users: unknown
  activity: unknown
  receipts: {
    path: string
    status: number
    actor: string | null
    query: string
  }[]
}
const upstream = "http://127.0.0.1:5324"
const message = "Started an attendance session."

test("PG-032-F017-A001-T017 real Workforce Logs rewrite and scoped state", async ({
  page,
  request,
  baseURL,
}, info) => {
  const snapshot = async () =>
    (await (await request.get(upstream + "/__pg032")).json()) as Snapshot
  async function session(role: "superadmin" | "admin") {
    const response = await request.get(upstream + "/__pg032/session/" + role)
    return (await response.json()) as Session
  }
  const before = await snapshot()
  await page.addInitScript(
    (pair: Session) => {
      sessionStorage.setItem("nexus.auth.token", pair.token)
      sessionStorage.setItem("nexus.auth.refreshToken", pair.refreshToken)
    },
    await session("superadmin"),
  )
  const response = page
    .waitForResponse((entry) => entry.url() === baseURL + logApi + "?page=1", {
      timeout: 12_000,
    })
    .catch(() => undefined)
  await page.goto(logRoute)
  const allowed = await response
  const denied = await request.get(logApi + "?page=1", {
    headers: { authorization: `Bearer ${(await session("admin")).token}` },
  })
  const after = await snapshot()
  expect.soft(after.history).toEqual(before.history)
  expect.soft(after.users).toEqual(before.users)
  expect.soft(after.receipts).toEqual([
    {
      path: "GET " + logApi,
      status: 200,
      query: "page=1",
      actor: before.superadmin,
    },
    {
      path: "GET " + logApi,
      status: 403,
      query: "page=1",
      actor: before.admin,
    },
  ])
  await info.attach("pg032 rewrite scope", {
    body: JSON.stringify({
      origin: baseURL,
      upstream,
      statuses: after.receipts.map(({ status }) => status),
      activityUnchanged:
        JSON.stringify(after.activity) === JSON.stringify(before.activity),
    }),
    contentType: "application/json",
  })
  expect.soft(allowed?.status()).toBe(200)
  const target = {
    type: "Attendance session",
    id: "session-pg032-rewrite",
    label: null,
  }
  expect.soft(await allowed?.json()).toEqual({
    events: [
      {
        id: "attendance:pg032-rewrite",
        correlationId: null,
        actorId: before.superadmin,
        actorRole: "SUPERADMIN",
        actor: {
          id: before.superadmin,
          name: "Synthetic Log Reader",
          role: "SUPERADMIN",
          attribution: "CURRENT",
        },
        source: "time-logs",
        event: "CREATED",
        action: "Created",
        outcome: "SUCCESS",
        subjectId: target.id,
        target,
        message,
        summaryDetail: null,
        effects: [
          {
            id: "pg032-rewrite",
            action: "Created",
            target,
            changes: [
              { field: "Start time", before: null, after: before.timestamp },
            ],
            notes: [],
          },
        ],
        changes: [],
        createdAt: before.timestamp,
        endpoint: null,
        requestId: null,
        status: null,
        failureCode: null,
        failureReason: null,
      },
    ],
    total: 1,
    page: 1,
    pageSize: 25,
    retentionDays: null,
    snapshot: expect.any(String),
    asOf: expect.any(String),
  })
  expect.soft(denied.status()).toBe(403)
  const deniedBody = (await denied.json()) as Record<string, unknown>
  expect.soft(Object.keys(deniedBody)).toEqual(["error"])
  expect.soft(deniedBody.error).toEqual(expect.any(String))
  await expect(exact(page, message)).toBeVisible()
  await detail(page, message).click()
  await expect(
    page.getByRole("dialog").getByText("Start time", { exact: true }),
  ).toBeVisible()
})
