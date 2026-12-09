import { writeFile } from "node:fs/promises"
import { expect, test } from "@playwright/test"

type Receipt = {
  path: string
  method: string
  status: number
  actor: string
  correlationId: string
}
type State = {
  changed: string[]
  tableCount: number
  receipts: Receipt[]
  before: { id: string; status: string; updatedAt: string }[]
  after: { id: string; status: string; updatedAt: string }[]
  logs: Record<string, unknown>[]
}

test("PG-059-T026 genuine owner history rewrite and cancellation", async ({
  browser,
  request,
  baseURL,
}, testInfo) => {
  test.setTimeout(60_000)
  const key = process.env.PG059_KEY ?? ""
  expect(key).toMatch(/^[a-f0-9]{32}$/)
  const endpoint = "http://127.0.0.1:31885"
  const api = "/api/client/service-requests"
  async function fixture(path: string) {
    const result = await request.get(`${endpoint}/__pg059/${path}`, {
      headers: { "x-pg059-key": key },
    })
    expect(result.status()).toBe(200)
    return result.json()
  }
  const observed: unknown[] = []
  try {
    for (const [variant, lane] of [
      ["V075", "headA"],
      ["V076", "headB"],
      ["V077", "admin"],
    ] as const) {
      await test.step(variant, async () => {
        const seed = (await fixture(`session/${lane}`)) as {
          actor: string
          token: string
          prefix: string
        }
        const before = (await fixture("state")) as State
        const ownId = `${seed.prefix}-r01`
        const context = await browser.newContext({ baseURL })
        try {
          await context.addInitScript(
            (token) => sessionStorage.setItem("nexus.auth.token", token),
            seed.token,
          )
          const page = await context.newPage()
          const receipts: Receipt[] = []
          page.on("response", async (res) => {
            const { pathname } = new URL(res.url())
            if (!pathname.startsWith(api)) return
            receipts.push({
              path: pathname,
              method: res.request().method(),
              status: res.status(),
              actor: seed.actor,
              correlationId: (await res.headerValue("x-correlation-id")) ?? "",
            })
          })
          if (lane === "admin") {
            await page.goto("/service-requests")
            await expect(page).toHaveURL(/\/module$/)
            expect(receipts).toEqual([])
            expect(((await fixture("state")) as State).receipts).toEqual(
              before.receipts,
            )
            const denied = await request.get(endpoint + api, {
              headers: { authorization: `Bearer ${seed.token}` },
            })
            expect(denied.status()).toBe(403)
          } else {
            const next = page.waitForResponse(
              (res) => new URL(res.url()).pathname === api,
            )
            await page.goto("/service-requests")
            const response = await next
            expect(new URL(response.url()).origin).toBe(
              new URL(baseURL!).origin,
            )
            expect(response.status()).toBe(200)
            const dto = (await response.json()) as {
              total: number
              summary: {
                total: number
                pending: number
                inProgress: number
                completed: number
                cancelled: number
              }
              requests: { id: string }[]
            }
            const metrics = page.getByRole("region", {
              name: "Your request overview",
            })
            const exactMetrics = async (values: number[]) => {
              for (const [i, label] of [
                "Total Requests",
                "Pending",
                "In Progress",
                "Concluded",
              ].entries()) {
                const card = metrics.getByRole("article").filter({
                  has: page.getByRole("heading", {
                    name: label,
                    exact: true,
                  }),
                })
                await expect(
                  card.getByText(String(values[i]), { exact: true }),
                ).toBeVisible()
              }
            }
            const references = page
              .getByRole("table", { name: "Your service requests" })
              .locator("tbody tr td:nth-child(2)")
            if (lane === "headA") {
              expect(dto.total).toBe(12)
              expect(dto.summary).toEqual({
                total: 12,
                pending: 3,
                inProgress: 4,
                completed: 2,
                cancelled: 3,
              })
              expect(dto.requests.map(({ id }) => id)).toEqual(
                [
                  "r12",
                  "r11",
                  "r10",
                  "r09",
                  "r08",
                  "r07",
                  "r06",
                  "r05",
                  "r04",
                  "r03",
                ].map((id) => `${seed.prefix}-${id}`),
              )
              await expect(page.getByText("Showing 1–10 of 12")).toBeVisible()
              await expect(references).toHaveText(
                [
                  "r12",
                  "r11",
                  "r10",
                  "r09",
                  "r08",
                  "r07",
                  "r06",
                  "r05",
                  "r04",
                  "r03",
                ].map((id) => `${seed.prefix}-ref-${id}`),
              )
              await exactMetrics([12, 3, 4, 2])
              await page
                .getByRole("button", { name: "Next page", exact: true })
                .click()
              const target = page
                .getByRole("row")
                .filter({ hasText: `${seed.prefix}-ref-r01` })
              await target.getByRole("button", { name: /More actions/ }).click()
              await page
                .getByRole("menuitem", { name: "Cancel request", exact: true })
                .click()
              const cancellation = page.waitForResponse(
                (res) =>
                  new URL(res.url()).pathname === `${api}/${ownId}/cancel`,
              )
              await page
                .getByRole("dialog")
                .getByRole("button", { name: "Cancel request", exact: true })
                .click()
              const cancelled = await cancellation
              expect(cancelled.status()).toBe(200)
              expect(await cancelled.json()).toEqual({ success: true })
              await expect(target).toContainText("Cancelled")
              await exactMetrics([12, 2, 4, 2])
            } else {
              expect(dto.total).toBe(2)
              expect(dto.summary).toEqual({
                total: 2,
                pending: 1,
                inProgress: 0,
                completed: 1,
                cancelled: 0,
              })
              expect(dto.requests.map(({ id }) => id)).toEqual([
                `${seed.prefix}-b02`,
                `${seed.prefix}-b01`,
              ])
              await expect(page.getByText("Showing 1–2 of 2")).toBeVisible()
              await expect(references).toHaveText([
                `${seed.prefix}-b02`,
                `${seed.prefix}-b01`,
              ])
              await exactMetrics([2, 1, 0, 1])
              await expect(
                page.getByText(`${seed.prefix}-ref-r01`, { exact: true }),
              ).toHaveCount(0)
              const foreign = await request.post(
                `${endpoint}${api}/${ownId}/cancel`,
                { headers: { authorization: `Bearer ${seed.token}` } },
              )
              expect(foreign.status()).toBe(409)
              const chat = await request.get(
                `${endpoint}/api/request-conversations/${seed.prefix}-r02`,
                { headers: { authorization: `Bearer ${seed.token}` } },
              )
              expect(chat.status()).toBe(404)
            }
          }
          const state = (await fixture("state")) as State
          observed.push({ variant, lane, receipts, state })
          if (lane === "headA") {
            expect(state.changed).toEqual([
              "ServiceOperationLog",
              "ServiceRequest",
            ])
            const initial = state.before.find(({ id }) => id === ownId)
            const updated = state.after.find(({ id }) => id === ownId)
            expect(initial?.status).toBe("SUBMITTED")
            expect(updated?.updatedAt).not.toBe(initial?.updatedAt)
            expect(updated).toEqual({
              ...initial,
              status: "CANCELLED",
              updatedAt: updated?.updatedAt,
            })
            expect(state.after.filter(({ id }) => id !== ownId)).toEqual(
              state.before.filter(({ id }) => id !== ownId),
            )
            expect(state.logs).toHaveLength(1)
            expect(state.logs[0]).toMatchObject({
              actorId: seed.actor,
              requestId: ownId,
              event: "REQUEST_CANCELLED",
              outcome: "SUCCESS",
            })
          } else {
            expect(state.after).toEqual(before.after)
            expect(state.logs).toEqual(before.logs)
            expect(state.changed).toEqual(before.changed)
          }
          for (const receipt of receipts) {
            expect(receipt.correlationId).not.toBe("")
            expect(state.receipts).toContainEqual(receipt)
          }
        } finally {
          await context.close()
        }
      })
    }
  } finally {
    await writeFile(
      testInfo.outputPath("pg059-rewrite-receipts.json"),
      JSON.stringify(observed, null, 2),
    )
  }
})
