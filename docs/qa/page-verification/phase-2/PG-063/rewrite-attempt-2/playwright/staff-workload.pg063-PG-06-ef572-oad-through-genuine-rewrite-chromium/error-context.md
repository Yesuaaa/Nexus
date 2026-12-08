# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: staff-workload.pg063.spec.ts >> PG-063 T023 operational workload through genuine rewrite
- Location: e2e-integrated\staff-workload.pg063.spec.ts:19:1

# Error details

```
Error: response.json: Protocol error (Network.getResponseBody): No resource with given identifier found
Response body is not available for a response that was navigated away from. Read response.body() before triggering any navigation.
```

# Page snapshot

```yaml
- generic [active] [ref=f1e1]:
  - status [ref=f1e3]: Loading your account…
  - button "Open Next.js Dev Tools" [ref=f1e9] [cursor=pointer]
```

# Test source

```ts
  1   | import { mkdirSync, writeFileSync } from "node:fs"
  2   | import { resolve } from "node:path"
  3   | import { expect, test, type Response } from "@playwright/test"
  4   | 
  5   | const origin = process.env.PG063_REWRITE_ORIGIN ?? ""
  6   | const upstream = process.env.API_PROXY_TARGET ?? ""
  7   | const key = process.env.PG063_REWRITE_KEY ?? ""
  8   | const week = "2026-11-09"
  9   | type Actor = { id: string; token: string }
  10  | type Receipt = { receipt: string; correlation: string; method: string; path: string; status: number; actor: string }
  11  | type State = {
  12  |   receipts: Receipt[]
  13  |   capacities: unknown[]
  14  |   audit: unknown[]
  15  |   changedTables: string[]
  16  |   tableCount: number
  17  | }
  18  | 
  19  | test("PG-063 T023 operational workload through genuine rewrite", async ({ page, request }) => {
  20  |   test.setTimeout(100_000)
  21  |   expect(origin).toBe("http://127.0.0.1:51965")
  22  |   expect(upstream).toBe("http://127.0.0.1:51964")
  23  |   expect(key).toMatch(/^[a-f0-9]{32}$/)
  24  |   const output = process.env.PG063_REWRITE_EVIDENCE
  25  |   if (!output) throw new Error("Missing owned PG-063 evidence destination")
  26  |   async function inspect<T>(path: string): Promise<T> {
  27  |     const response = await request.get(`${upstream}/__pg063/${path}`, {
  28  |       headers: { "x-pg063-key": key },
  29  |     })
  30  |     expect(response.status()).toBe(200)
  31  |     return response.json()
  32  |   }
  33  |   const { head, ordinary, foreign, employeeId } = await inspect<{
  34  |     head: Actor; ordinary: Actor; foreign: Actor; employeeId: string
  35  |   }>("fixture")
  36  |   const baseline = await inspect<State>("state")
  37  |   expect(baseline.capacities).toEqual([])
  38  |   expect(baseline.audit).toEqual([])
  39  |   await page.addInitScript(({ expectedOrigin, token }) => {
  40  |     if (location.origin === expectedOrigin) sessionStorage.setItem("nexus.auth.token", token)
  41  |   }, { expectedOrigin: origin, token: head.token })
  42  |   await page.clock.setFixedTime(new Date(`${week}T08:00:00Z`))
  43  |   const observed: Receipt[] = []
  44  |   function wait(method: string, path: string) {
  45  |     return page.waitForResponse((response) => {
  46  |       const url = new URL(response.url())
  47  |       return url.origin === origin && url.pathname === path && response.request().method() === method
  48  |     })
  49  |   }
  50  |   function receive(response: Response, actor: string) {
  51  |     const headers = response.headers()
  52  |     expect(headers["x-pg063-receipt"]).toMatch(/^[a-f0-9-]{36}$/)
  53  |     expect(headers["x-correlation-id"]).toMatch(/^[a-f0-9-]{36}$/)
  54  |     observed.push({
  55  |       receipt: headers["x-pg063-receipt"], correlation: headers["x-correlation-id"],
  56  |       method: response.request().method(), path: new URL(response.url()).pathname,
  57  |       status: response.status(), actor,
  58  |     })
  59  |   }
  60  |   const table = page.getByRole("region", { name: "Staff workload table" })
  61  |   async function read(remount: boolean) {
  62  |     const pending = wait("GET", "/api/workload")
  63  |     if (remount) await page.reload()
  64  |     else await page.goto(`${origin}/staff-workload`)
  65  |     const response = await pending
  66  |     expect(new URL(response.url()).searchParams.get("week")).toBe(week)
  67  |     expect(response.status()).toBe(200)
> 68  |     const payload = await response.json()
      |                                    ^ Error: response.json: Protocol error (Network.getResponseBody): No resource with given identifier found
  69  |     expect(payload.staff.map((row: { id: string }) => row.id)).toEqual([employeeId])
  70  |     expect(payload.staff[0].capacity).toEqual(remount ? expect.objectContaining({ scheduledHours: 40, timeOffHours: 8 }) : null)
  71  |     receive(response, head.id)
  72  |     await expect(table.getByText("Synthetic Alice", { exact: true })).toBeVisible()
  73  |   }
  74  |   await read(false)
  75  |   await table.getByRole("button", { name: "More actions for Synthetic Alice" }).click()
  76  |   await page.getByRole("menuitem", { name: "Edit capacity", exact: true }).click()
  77  |   const dialog = page.getByRole("dialog", { name: "Edit weekly capacity" })
  78  |   await dialog.getByLabel("Scheduled hours", { exact: true }).fill("40")
  79  |   await dialog.getByLabel("Time off / holiday hours", { exact: true }).fill("8")
  80  |   const saving = wait("PUT", "/api/workload/capacity")
  81  |   await dialog.getByRole("button", { name: "Save capacity", exact: true }).click()
  82  |   const saved = await saving
  83  |   expect(saved.status()).toBe(200)
  84  |   expect(await saved.json()).toEqual({ saved: true })
  85  |   receive(saved, head.id)
  86  |   await expect(dialog).toHaveCount(0)
  87  |   await read(true)
  88  |   await expect(table).toContainText("0 / 32 hrs")
  89  |   const denialReceipts: Receipt[] = []
  90  |   for (const [actor, status] of [[ordinary, 403], [foreign, 404]] as const) {
  91  |     const response = await request.put(`${upstream}/api/workload/capacity`, {
  92  |       headers: { Authorization: `Bearer ${actor.token}` },
  93  |       data: { employeeId, week, scheduledHours: 100, timeOffHours: 0 },
  94  |     })
  95  |     expect(response.status()).toBe(status)
  96  |     const headers = response.headers()
  97  |     denialReceipts.push({ receipt: headers["x-pg063-receipt"], correlation: headers["x-correlation-id"], method: "PUT", path: "/api/workload/capacity", status, actor: actor.id })
  98  |   }
  99  |   const after = await inspect<State>("state")
  100 |   mkdirSync(output, { recursive: true })
  101 |   writeFileSync(resolve(output, "pg063-rewrite-receipts.json"), JSON.stringify({
  102 |     attempt: process.env.PG063_REWRITE_ATTEMPT, revision: process.env.PG063_SOURCE_REVISION,
  103 |     case: "T023", variants: ["V169", "V170"], employeeId, week,
  104 |     browser: observed, directDenials: denialReceipts, independent: after,
  105 |   }, null, 2), { flag: "wx" })
  106 |   for (const receipt of [...observed, ...denialReceipts]) expect(after.receipts).toContainEqual(receipt)
  107 |   expect(after.capacities).toEqual([{ employeeId, week, scheduledHours: 40, timeOffHours: 8, updatedById: head.id }])
  108 |   expect(after.audit).toEqual([{
  109 |     event: "CAPACITY_UPDATED", actorId: head.id, subjectId: employeeId, changes: [
  110 |       { field: "Week", before: null, after: week },
  111 |       { field: "Scheduled hours", before: null, after: 40 },
  112 |       { field: "Time off hours", before: null, after: 8 },
  113 |     ],
  114 |   }])
  115 |   expect(after.changedTables).toEqual(["ServiceOperationLog", "WorkloadCapacity"])
  116 |   expect(after.tableCount).toBe(baseline.tableCount)
  117 | })
  118 | 
```