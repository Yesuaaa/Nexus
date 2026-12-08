import { writeFile } from "node:fs/promises"
import { expect, test } from "@playwright/test"

type Receipt = {
  path: string
  method: string
  status: number
  actor: string
  correlationId: string
}
test("PG-058-T016 genuine request overview rewrite", async ({
  browser,
  request,
  baseURL,
}, testInfo) => {
  const key = process.env.PG058_KEY ?? ""
  expect(key).toMatch(/^[a-f0-9]{32}$/)
  const api = "http://127.0.0.1:31875"
  const fixture = async (path: string) => {
    const res = await request.get(`${api}/__pg058/${path}`, {
      headers: { "x-pg058-key": key },
    })
    expect(res.status()).toBe(200)
    return res.json()
  }
  const observations: unknown[] = []
  try {
    for (const [lane, variant] of [
      ["headA", "V073"],
      ["headB", "V074"],
      ["staff", "V075"],
    ] as const) {
      await test.step(variant, async () => {
        const seed = (await fixture(`session/${lane}`)) as {
          actor: string
          token: string
          prefix: string
        }
        const context = await browser.newContext({ baseURL })
        try {
          await context.addInitScript(
            (token) => sessionStorage.setItem("nexus.auth.token", token),
            seed.token,
          )
          const page = await context.newPage()
          const browserReceipts: Receipt[] = []
          page.on("response", async (response) => {
            const url = new URL(response.url())
            if (url.pathname.startsWith("/api/request-inbox")) {
              browserReceipts.push({
                path: url.pathname,
                method: response.request().method(),
                status: response.status(),
                actor: seed.actor,
                correlationId:
                  (await response.headerValue("x-correlation-id")) ?? "",
              })
            }
          })
          const before = (await fixture("state")) as {
            changed: string[]
            receipts: Receipt[]
            tableCount: number
          }
          if (lane === "staff") {
            await page.goto("/request-inbox/overview")
            await expect(page).toHaveURL(/\/module$/)
            expect(browserReceipts).toEqual([])
            expect(
              ((await fixture("state")) as typeof before).receipts,
            ).toEqual(before.receipts)
            const denied = await request.get(
              `${api}/api/request-inbox/overview`,
              { headers: { authorization: `Bearer ${seed.token}` } },
            )
            expect(denied.status()).toBe(403)
            expect(await denied.json()).not.toHaveProperty("department")
          } else {
            const upcoming = page.waitForResponse(
              (res) =>
                new URL(res.url()).pathname === "/api/request-inbox/overview",
            )
            await page.goto("/request-inbox/overview")
            const res = await upcoming
            expect(new URL(res.url()).origin).toBe(new URL(baseURL!).origin)
            expect(res.status()).toBe(200)
            const dto = (await res.json()) as {
              total: number
              recentRequests: { id: string; service: { name: string } }[]
            }
            const ids = (
              lane === "headA"
                ? ["m01", "m02", "m03", "m04", "m05"]
                : ["f01", "f02", "m01"]
            ).map((id) => `${seed.prefix}-${id}`)
            expect(dto.recentRequests.map(({ id }) => id)).toEqual(ids)
            expect(dto.total).toBe(lane === "headA" ? 10 : 3)
            const table = page.getByRole("table", { name: "Recent requests" })
            const rowLinks = table.getByRole("link")
            await expect(rowLinks).toHaveCount(ids.length)
            for (const [index, id] of ids.entries()) {
              await expect(rowLinks.nth(index)).toHaveAttribute(
                "href",
                `/request-inbox?request=${encodeURIComponent(id)}`,
              )
            }
            const metrics = page.getByRole("region", {
              name: "Department request figures",
            })
            const values =
              lane === "headA" ? ["3", "1", "1", "10"] : ["2", "1", "0", "3"]
            for (const [index, name] of [
              "View pending requests",
              "View requests under review",
              "View active requests",
              "View all requests",
            ].entries()) {
              await expect(
                metrics
                  .getByRole("link", { name, exact: true })
                  .getByText(values[index], { exact: true }),
              ).toBeVisible()
            }
            await expect(
              page.getByText(`Showing ${ids.length} of ${dto.total} requests`),
            ).toBeVisible()
            if (lane === "headA") {
              await expect(
                page
                  .getByText("Other statuses", { exact: true })
                  .locator("xpath=.."),
              ).toHaveText(/Other statuses\s*5\s*50\.0%/)
              await expect(
                page
                  .getByRole("link", {
                    name: "View pending requests",
                    exact: true,
                  })
                  .getByText("3", { exact: true }),
              ).toBeVisible()
              const detail = page.waitForResponse(
                (result) =>
                  new URL(result.url()).pathname ===
                  `/api/request-inbox/${ids[0]}`,
              )
              await page
                .getByRole("table", { name: "Recent requests" })
                .locator(
                  `a[href="/request-inbox?request=${encodeURIComponent(ids[0])}"]`,
                )
                .click()
              const response = await detail
              expect(response.status()).toBe(200)
              expect(await response.json()).toHaveProperty(
                "serviceRequest.id",
                ids[0],
              )
            }
          }
          const state = (await fixture("state")) as typeof before
          observations.push({ variant, lane, browserReceipts, state })
          expect(state.changed).toEqual([])
          for (const receipt of browserReceipts) {
            expect(receipt.correlationId.length).toBeGreaterThan(0)
            expect(state.receipts).toContainEqual(receipt)
          }
        } finally {
          await context.close()
        }
      })
    }
  } finally {
    await writeFile(
      testInfo.outputPath("pg058-rewrite-receipts.json"),
      JSON.stringify(observations, null, 2),
    )
  }
})
