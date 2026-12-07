import { expect, test } from "@playwright/test"

type Actor = { id: string; token: string; refreshToken: string }
type Receipt = {
  actor: string | null
  status: number
  path: string
  method: string
  correlationId: string
}
type Observation = {
  links: {
    id: string
    clientId: string
    status: string
    requestId: string | null
    startDate: string | null
  }[]
  domain: unknown
  sessions: {
    id: string
    userId: string
    lastActiveAt: string
    expiresAt: string
  }[]
  receipts: Receipt[]
}
type Row = {
  id: string
  name: string
  completedTasks: number
  taskCount: number
  deliverableCount: number
  memberCount: number
}

const endpoint = "/api/projects"
const api = process.env.API_PROXY_TARGET
const site = process.env.PG050_ORIGIN

test("PG-050-T026 verifies actual Next rewrite and independent owner state", async ({
  browser,
  request,
}) => {
  test.setTimeout(360000)
  const observe = async <T>(path: string): Promise<T> => {
    const response = await request.get(api + "/__pg050/" + path, {
      headers: { "x-pg050-key": process.env.PG050_BROWSER_KEY! },
    })
    expect(response.status()).toBe(200)
    return response.json()
  }
  const before = await observe<Observation>("state")
  expect(
    before.links.map(({ id, clientId, requestId }) => [
      id,
      clientId,
      requestId,
    ]),
  ).toEqual([
    ["p1", "pg036-pg050-a", null],
    ["p2", "pg036-pg050-a", "r2"],
    ["p3", "pg036-pg050-a", null],
    ["p4", "pg036-pg050-a", null],
    ["p5", "pg036-pg050-a", null],
    ["p6", "pg036-pg050-a", "r6"],
    ["p7", "pg036-pg050-a", "r7"],
    ["p8", "pg036-pg050-a", null],
    ["p9", "pg036-pg050-b", "r9"],
  ])
  const correlations: Receipt[] = []
  const failures: unknown[] = []
  for (const width of [
    390, 559, 560, 561, 767, 768, 899, 900, 901, 1120, 1280, 1440,
  ]) {
    for (const [lane, expected, status] of [
      ["a", ["p6", "p5", "p4", "p3", "p2", "p1"], 200],
      ["b", ["p9"], 200],
      ["empty", [], 200],
      ["staff", [], 403],
      ["admin", [], 403],
      ["anonymous", [], 401],
    ] as const) {
      const context = await browser.newContext({
        baseURL: site,
        viewport: { width, height: 900 },
      })
      try {
        await test.step(`${width}px ${lane}`, async () => {
          const actor =
            lane === "anonymous"
              ? null
              : await observe<Actor>("session/" + lane)
          const page = await context.newPage()
          if (actor)
            await page.addInitScript(
              ({ site, actor }) => {
                if (location.origin !== site) return
                sessionStorage.setItem("nexus.auth.token", actor.token)
                sessionStorage.setItem(
                  "nexus.auth.refreshToken",
                  actor.refreshToken,
                )
              },
              { site, actor },
            )
          const main = page.getByRole("main", { name: "My projects" })
          const business = (url: string) => new URL(url).pathname === endpoint
          if (lane === "admin" || lane === "anonymous") {
            const requests: string[] = []
            page.on("request", (entry) => {
              if (business(entry.url())) requests.push(entry.url())
            })
            await page.goto("/projects")
            expect(await page.evaluate(() => innerWidth)).toBe(width)
            await expect(page).toHaveURL(
              lane === "admin" ? /\/module$/ : /\/login(?:\?.*)?$/,
            )
            expect(requests).toEqual([])
            const direct = await request.get(api + endpoint, {
              headers: actor ? { authorization: "Bearer " + actor.token } : {},
            })
            expect(direct.status()).toBe(status)
            correlations.push({
              actor: actor?.id ?? null,
              status,
              path: endpoint,
              method: "GET",
              correlationId: direct.headers()["x-correlation-id"],
            })
            return
          }
          const response = page.waitForResponse((entry) =>
            business(entry.url()),
          )
          await page.goto("/projects")
          expect(await page.evaluate(() => innerWidth)).toBe(width)
          const received = await response
          expect(received.status()).toBe(status)
          expect(new URL(received.url()).origin).toBe(site)
          expect(received.request().method()).toBe("GET")
          const correlationId = received.headers()["x-correlation-id"]
          expect(correlationId).toMatch(/^[0-9a-f-]{36}$/)
          correlations.push({
            actor: actor?.id ?? null,
            status,
            path: endpoint,
            method: "GET",
            correlationId,
          })
          if (lane === "staff") {
            await expect(page).toHaveURL(/\/projects$/)
            await expect(
              main.getByText("Client project access required", { exact: true }),
            ).toBeVisible()
            return
          }
          const rows = (await received.json()) as Row[]
          expect(rows.map(({ id }) => id)).toEqual(expected)
          if (lane === "a") {
            expect(
              rows.map(
                ({
                  id,
                  taskCount,
                  completedTasks,
                  deliverableCount,
                  memberCount,
                }) => [
                  id,
                  taskCount,
                  completedTasks,
                  deliverableCount,
                  memberCount,
                ],
              ),
            ).toEqual([
              ["p6", 0, 0, 0, 2],
              ["p5", 0, 0, 0, 0],
              ["p4", 0, 0, 0, 0],
              ["p3", 0, 0, 0, 0],
              ["p2", 4, 2, 1, 4],
              ["p1", 0, 0, 0, 0],
            ])
          }
          const table = main.getByRole("table", { name: "My projects" })
          if (lane === "empty")
            await expect(table.getByText(/No projects yet/)).toBeVisible()
          else
            await expect(
              table
                .getByRole("link")
                .filter({ hasText: /Synthetic project|Foreign confidential/ }),
            ).toHaveText(rows.map(({ name }) => name))
          if (lane === "a") {
            const selected = table.getByRole("link", {
              name: "Synthetic project p2",
              exact: true,
            })
            await expect(selected).toHaveAttribute("href", "/projects/p2")
            const detail = page.waitForResponse(
              (entry) => new URL(entry.url()).pathname === endpoint + "/p2",
              { timeout: 30000 },
            )
            await selected.click()
            await expect(page).toHaveURL(/\/projects\/p2$/, { timeout: 30000 })
            const detailResponse = await detail
            expect(detailResponse.status()).toBe(200)
            correlations.push({
              actor: actor?.id ?? null,
              status: 200,
              path: endpoint + "/p2",
              method: "GET",
              correlationId: detailResponse.headers()["x-correlation-id"],
            })
            await expect(
              page.getByRole("heading", {
                name: "Synthetic project p2",
                exact: true,
              }),
            ).toBeVisible()
          }
        })
        console.log("PG050 actual rewrite lane passed", width, lane)
      } catch (error) {
        console.error("PG050 actual rewrite lane failure:", width, lane, error)
        failures.push(error)
      } finally {
        await context.close()
      }
    }
  }
  const after = await observe<Observation>("state")
  for (const receipt of correlations)
    expect(after.receipts).toContainEqual(receipt)
  expect(after.domain).toEqual(before.domain)
  expect(after.links).toEqual(before.links)
  const withoutActivity = ({
    lastActiveAt,
    ...row
  }: Observation["sessions"][number]) => {
    expect(lastActiveAt).toBeTruthy()
    return row
  }
  expect(after.sessions.map(withoutActivity)).toEqual(
    before.sessions.map(withoutActivity),
  )
  console.log(
    JSON.stringify({
      actualReceipts: after.receipts,
      links: after.links,
      protectedStateUnchanged: true,
    }),
  )
  if (failures.length)
    throw new AggregateError(
      failures,
      "Independent actual rewrite lanes failed",
    )
})
