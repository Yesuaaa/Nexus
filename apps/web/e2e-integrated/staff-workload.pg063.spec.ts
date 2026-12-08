import { mkdirSync, writeFileSync } from "node:fs"
import { resolve } from "node:path"
import { expect, test, type Response } from "@playwright/test"

const origin = process.env.PG063_REWRITE_ORIGIN ?? ""
const upstream = process.env.API_PROXY_TARGET ?? ""
const key = process.env.PG063_REWRITE_KEY ?? ""
const week = "2026-11-09"
type Actor = { id: string; token: string }
type Receipt = {
  receipt: string
  correlation: string
  method: string
  path: string
  status: number
  actor: string
}
type State = {
  receipts: Receipt[]
  capacities: unknown[]
  audit: unknown[]
  changedTables: string[]
  tableCount: number
}

test("PG-063 T023 operational workload through genuine rewrite", async ({
  page,
  request,
}) => {
  test.setTimeout(100_000)
  expect(origin).toBe("http://127.0.0.1:51965")
  expect(upstream).toBe("http://127.0.0.1:51964")
  expect(key).toMatch(/^[a-f0-9]{32}$/)
  const output = process.env.PG063_REWRITE_EVIDENCE
  if (!output) throw new Error("Missing owned PG-063 evidence destination")
  async function inspect<T>(path: string): Promise<T> {
    const response = await request.get(`${upstream}/__pg063/${path}`, {
      headers: { "x-pg063-key": key },
    })
    expect(response.status()).toBe(200)
    return response.json()
  }
  const { head, ordinary, foreign, employeeId } = await inspect<{
    head: Actor
    ordinary: Actor
    foreign: Actor
    employeeId: string
  }>("fixture")
  const baseline = await inspect<State>("state")
  expect(baseline.capacities).toEqual([])
  expect(baseline.audit).toEqual([])
  await page.addInitScript(
    ({ expectedOrigin, token }) => {
      if (location.origin === expectedOrigin)
        sessionStorage.setItem("nexus.auth.token", token)
    },
    { expectedOrigin: origin, token: head.token },
  )
  await page.clock.setFixedTime(new Date(`${week}T08:00:00Z`))
  const observed: Receipt[] = []
  function wait(method: string, path: string) {
    return page.waitForResponse((response) => {
      const url = new URL(response.url())
      return (
        url.origin === origin &&
        url.pathname === path &&
        response.request().method() === method
      )
    })
  }
  function receive(response: Response, actor: string) {
    const headers = response.headers()
    expect(headers["x-pg063-receipt"]).toMatch(/^[a-f0-9-]{36}$/)
    expect(headers["x-correlation-id"]).toMatch(/^[a-f0-9-]{36}$/)
    observed.push({
      receipt: headers["x-pg063-receipt"],
      correlation: headers["x-correlation-id"],
      method: response.request().method(),
      path: new URL(response.url()).pathname,
      status: response.status(),
      actor,
    })
  }
  const table = page.getByRole("region", { name: "Staff workload table" })
  async function read(remount: boolean) {
    const pending = wait("GET", "/api/workload").then(async (response) => ({
      response,
      payload: await response.json(),
    }))
    if (remount) await page.reload()
    else await page.goto(`${origin}/staff-workload`)
    const { response, payload } = await pending
    expect(new URL(response.url()).searchParams.get("week")).toBe(week)
    expect(response.status()).toBe(200)
    expect(payload.staff.map((row: { id: string }) => row.id)).toEqual([
      employeeId,
    ])
    expect(payload.staff[0].capacity).toEqual(
      remount
        ? expect.objectContaining({ scheduledHours: 40, timeOffHours: 8 })
        : null,
    )
    receive(response, head.id)
    await expect(
      table.getByText("Synthetic Alice", { exact: true }),
    ).toBeVisible()
  }
  await read(false)
  await table
    .getByRole("button", { name: "More actions for Synthetic Alice" })
    .click()
  await page
    .getByRole("menuitem", { name: "Edit capacity", exact: true })
    .click()
  const dialog = page.getByRole("dialog", { name: "Edit weekly capacity" })
  await dialog.getByLabel("Scheduled hours", { exact: true }).fill("40")
  await dialog.getByLabel("Time off / holiday hours", { exact: true }).fill("8")
  const saving = wait("PUT", "/api/workload/capacity")
  const refreshed = wait("GET", "/api/workload").then((response) =>
    response.finished(),
  )
  await dialog
    .getByRole("button", { name: "Save capacity", exact: true })
    .click()
  const saved = await saving
  expect(saved.status()).toBe(200)
  expect(await saved.json()).toEqual({ saved: true })
  receive(saved, head.id)
  await expect(dialog).toHaveCount(0)
  await refreshed
  await read(true)
  await expect(table).toContainText("0 / 32 hrs")
  const denialReceipts: Receipt[] = []
  for (const [actor, status] of [
    [ordinary, 403],
    [foreign, 404],
  ] as const) {
    const response = await request.put(`${upstream}/api/workload/capacity`, {
      headers: { Authorization: `Bearer ${actor.token}` },
      data: { employeeId, week, scheduledHours: 100, timeOffHours: 0 },
    })
    expect(response.status()).toBe(status)
    const headers = response.headers()
    denialReceipts.push({
      receipt: headers["x-pg063-receipt"],
      correlation: headers["x-correlation-id"],
      method: "PUT",
      path: "/api/workload/capacity",
      status,
      actor: actor.id,
    })
  }
  const after = await inspect<State>("state")
  mkdirSync(output, { recursive: true })
  writeFileSync(
    resolve(output, "pg063-rewrite-receipts.json"),
    JSON.stringify(
      {
        attempt: process.env.PG063_REWRITE_ATTEMPT,
        revision: process.env.PG063_SOURCE_REVISION,
        case: "T023",
        variants: ["V169", "V170"],
        employeeId,
        week,
        browser: observed,
        directDenials: denialReceipts,
        independent: after,
      },
      null,
      2,
    ),
    { flag: "wx" },
  )
  for (const receipt of [...observed, ...denialReceipts])
    expect(after.receipts).toContainEqual(receipt)
  expect(after.capacities).toEqual([
    {
      employeeId,
      week,
      scheduledHours: 40,
      timeOffHours: 8,
      updatedById: head.id,
    },
  ])
  expect(after.audit).toEqual([
    {
      event: "CAPACITY_UPDATED",
      actorId: head.id,
      subjectId: employeeId,
      changes: [
        { field: "Week", before: null, after: week },
        { field: "Scheduled hours", before: null, after: 40 },
        { field: "Time off hours", before: null, after: 8 },
      ],
    },
  ])
  expect(after.changedTables).toEqual([
    "ServiceOperationLog",
    "WorkloadCapacity",
  ])
  expect(after.tableCount).toBe(baseline.tableCount)
})
