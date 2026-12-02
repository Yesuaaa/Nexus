import { expect, test } from "@playwright/test"
import { expectFallback, moduleDetail } from "../e2e/support/pg031-module"

type Session = { token: string; refreshToken: string }
type Snapshot = {
  admin: string
  superadmin: string
  provider: string
  state: Record<
    "users" | "employees" | "departments" | "projects" | "requests",
    unknown
  >
  sessionActivity: unknown
  receipts: { path: string; status: number; actor: string | null }[]
}
const upstream = "http://127.0.0.1:5314"
const path = "/api/modules/administration"

test("PG-031-F007-A001-T014 real module detail rewrite and scoped state", async ({
  page,
  request,
  baseURL,
}) => {
  const snapshot = async () =>
    (await (await request.get(upstream + "/__pg031")).json()) as Snapshot
  const sessionFor = async (actor: "admin" | "superadmin") =>
    (await (
      await request.get(upstream + "/__pg031/session/" + actor)
    ).json()) as Session
  const before = await snapshot()
  const superadmin = await sessionFor("superadmin")
  const admin = await sessionFor("admin")
  await page.addInitScript((session) => {
    sessionStorage.setItem("nexus.auth.token", session.token)
    sessionStorage.setItem("nexus.auth.refreshToken", session.refreshToken)
  }, superadmin)
  const response = page
    .waitForResponse(
      (result) =>
        result.url() === baseURL + path && result.request().method() === "GET",
      { timeout: 12_000 },
    )
    .catch(() => undefined)
  await page.goto("/module/administration")
  const allowed = await response
  const denied = await request.get(path, {
    headers: { Authorization: `Bearer ${admin.token}` },
  })
  const after = await snapshot()
  for (const table of Object.keys(before.state) as (keyof Snapshot["state"])[])
    expect.soft(after.state[table], table).toEqual(before.state[table])
  await test.info().attach("module rewrite receipts and session activity", {
    body: JSON.stringify({
      provider: after.provider,
      origin: baseURL,
      upstream,
      statuses: after.receipts.map(({ path, status, actor }) => ({
        path,
        status,
        actor:
          actor === before.admin
            ? "ADMIN"
            : actor === before.superadmin
              ? "SUPERADMIN"
              : null,
      })),
      sessionActivityUnchanged:
        JSON.stringify(after.sessionActivity) ===
        JSON.stringify(before.sessionActivity),
    }),
    contentType: "application/json",
  })
  expect.soft(allowed?.status()).toBe(200)
  expect.soft(await allowed?.json()).toEqual(moduleDetail("administration"))
  expect.soft(denied.status()).toBe(403)
  expect
    .soft(await denied.json())
    .toEqual({ error: "Administrative module access is required" })
  expect.soft(after.receipts).toEqual([
    { path: "GET " + path, status: 200, actor: before.superadmin },
    { path: "GET " + path, status: 403, actor: before.admin },
  ])
  await expectFallback(page, "administration")
})
