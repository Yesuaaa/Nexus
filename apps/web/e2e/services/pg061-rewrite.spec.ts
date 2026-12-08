import { expect, test } from "@playwright/test"
import { writeFile } from "node:fs/promises"

test.use({
  trace: "off",
  screenshot: "off",
  video: "off",
  launchOptions: {
    args: [
      "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1",
      "--disable-background-networking",
    ],
  },
})

test("PG-061 T018 genuine Next.js rewrite and independent authorization", async ({
  browser,
  request,
}, info) => {
  const origin = process.env.NEXUS_E2E_BASE_URL
  const backend = process.env.API_PROXY_TARGET
  const key = process.env.PG061_REWRITE_KEY ?? ""
  expect(origin).toBe("http://127.0.0.1:51911")
  expect(backend).toBe("http://127.0.0.1:51912")
  expect(key).toMatch(/^[a-f0-9]{32}$/)
  const control = (path: string) =>
    request.get(`${backend}/__pg061/${path}`, {
      headers: { "x-pg061-key": key },
    })
  const config = await control("fixture")
  expect(config.status()).toBe(200)
  const { admin, user } = (await config.json()) as Record<
    "admin" | "user",
    { id: string; token: string }
  >
  const observations: Record<string, unknown> = {}
  const errors: unknown[] = []
  async function lane(id: string, verify: () => Promise<void>) {
    try {
      await test.step(id, verify)
    } catch (error) {
      observations[id] = {
        observations: observations[id],
        error: String(error),
      }
      errors.push(error)
    }
  }
  const adminContext = await browser.newContext({
    baseURL: origin,
    extraHTTPHeaders: { "x-pg061-lane": "V073-browser-rewrite" },
  })
  const userContext = await browser.newContext({ baseURL: origin })
  try {
    await lane("V073", async () => {
      await adminContext.addInitScript(
        (token) => sessionStorage.setItem("nexus.auth.token", token),
        admin.token,
      )
      const page = await adminContext.newPage()
      const pending = page.waitForResponse(
        (response) =>
          response.url() === `${origin}/api/services` &&
          response.request().method() === "GET",
      )
      await page.goto("/services/overview")
      const actual = await pending
      const ids = (
        (await actual.json()) as { services: { id: string }[] }
      ).services.map(({ id }) => id)
      observations.V073 = {
        actor: admin.id,
        status: actual.status(),
        path: "/api/services",
        method: "GET",
        correlation: actual.headers()["x-correlation-id"],
        receipt: actual.headers()["x-pg061-receipt"],
        ids,
      }
      expect(actual.status()).toBe(200)
      expect(ids).toEqual(["pg061-active", "pg061-inactive"])
      expect(actual.headers()["x-pg061-receipt"]).toBeTruthy()
      expect(actual.headers()["x-correlation-id"]).toBeTruthy()
      const overview = page.getByRole("main", { name: "Service overview" })
      const names = overview
        .getByRole("table", { name: "Service requirements" })
        .locator("tbody tr td:first-child > span:first-child")
      await expect(names).toHaveText([
        "Synthetic active service",
        "Synthetic inactive service",
      ])
    })
    await lane("V074", async () => {
      await userContext.addInitScript(
        (token) => sessionStorage.setItem("nexus.auth.token", token),
        user.token,
      )
      const page = await userContext.newPage()
      await page.goto("/services/overview")
      await expect(page).toHaveURL(/\/dashboard(?:\?|$)/)
      await expect(
        page.getByRole("main", { name: "Service overview" }),
      ).toHaveCount(0)
      observations.V074 = { actor: user.id, destination: page.url() }
    })
    for (const [id, actor, status] of [
      ["V075", user, 403],
      ["V076", undefined, 401],
    ] as const) {
      await lane(id, async () => {
        const response = await request.get(`${backend}/api/services`, {
          headers: {
            "x-pg061-lane": id,
            ...(actor ? { authorization: `Bearer ${actor.token}` } : {}),
          },
        })
        observations[id] = {
          status: response.status(),
          receipt: response.headers()["x-pg061-receipt"],
          body: await response.json(),
        }
        expect(response.status()).toBe(status)
        expect(await response.json()).not.toHaveProperty("services")
      })
    }
    await lane("A053", async () => {
      const actual = await control("state")
      expect(actual.status()).toBe(200)
      const state = (await actual.json()) as {
        receipts: Record<string, unknown>[]
        changed: string[]
        protectedTables: string[]
      }
      observations.independentState = state
      expect(state.protectedTables).toEqual(
        expect.arrayContaining([
          "Service",
          "ServicePackage",
          "User",
          "Session",
          "ServiceOperationLog",
        ]),
      )
      expect(state.changed).toEqual([])
      expect(state.receipts).toContainEqual(
        expect.objectContaining({
          path: "/api/services",
          method: "GET",
          status: 200,
          actor: admin.id,
          lane: "V073-browser-rewrite",
          correlation: (observations.V073 as { correlation?: string })
            .correlation,
          receipt: (observations.V073 as { receipt?: string }).receipt,
        }),
      )
    })
  } finally {
    await writeFile(
      info.outputPath("pg061-durable-rewrite-receipts.json"),
      JSON.stringify(
        {
          revision: process.env.PG061_SOURCE_REVISION,
          attempt: process.env.PG061_REWRITE_ATTEMPT,
          observations,
        },
        null,
        2,
      ),
    )
    await adminContext.close()
    await userContext.close()
  }
  if (errors.length) throw new AggregateError(errors, "PG-061 genuine rewrite")
})
