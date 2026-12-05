import { expect, test } from "@playwright/test"

type Actor = { id: string; token: string; refreshToken: string }
type Receipt = {
  path: string
  method: string
  status: number
  actor: string | null
  correlationId: string
}
type Project = {
  id: string
  name: string
  description: string | null
  updatedAt: string
}
type Observation = {
  domain: {
    projects: Project[]
    projectAudit: {
      event: string
      actorId: string
      projectId: string
      correlationId: string
    }[]
    [key: string]: unknown
  }
  sessions: { id: string; userId: string; lastActiveAt: string }[]
  receipts: Receipt[]
}
const site = process.env.PG051_ORIGIN
const api = process.env.API_PROXY_TARGET
const endpoint = "/api/projects/p2"

test("PG-051-T026 verifies actual detail rewrite and persisted owner brief", async ({
  browser,
  request,
}) => {
  test.setTimeout(180000)
  const observe = async <T>(path: string): Promise<T> => {
    const response = await request.get(api + "/__pg051/" + path, {
      headers: { "x-pg051-key": process.env.PG051_BROWSER_KEY! },
    })
    expect(response.status()).toBe(200)
    return response.json()
  }
  const before = await observe<Observation>("state")
  const matched: Receipt[] = []
  const errors: unknown[] = []
  for (const [lane, expected] of [
    ["b", 404],
    ["staff", 200],
    ["head", 200],
    ["member", 404],
    ["otherHead", 404],
    ["admin", 404],
    ["anonymous", 401],
    ["a", 200],
  ] as const) {
    const context = await browser.newContext({ baseURL: site })
    try {
      const actor =
        lane === "anonymous" ? null : await observe<Actor>("session/" + lane)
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
      if (lane === "anonymous" || lane === "admin") {
        const hits: string[] = []
        page.on("request", (r) => {
          if (new URL(r.url()).pathname === endpoint) hits.push(r.url())
        })
        await page.goto("/projects/p2")
        await expect(page).toHaveURL(
          lane === "admin" ? /\/module$/ : /\/login(?:\?.*)?$/,
        )
        expect(hits).toEqual([])
        const response = await request.get(api + endpoint, {
          headers: actor ? { authorization: "Bearer " + actor.token } : {},
        })
        expect(response.status()).toBe(expected)
        matched.push({
          path: endpoint,
          method: "GET",
          status: expected,
          actor: actor?.id ?? null,
          correlationId: response.headers()["x-correlation-id"],
        })
        continue
      }
      const response = page.waitForResponse(
        (r) => new URL(r.url()).pathname === endpoint,
      )
      await page.goto("/projects/p2")
      const reply = await response
      expect(reply.status()).toBe(expected)
      expect(new URL(reply.url()).origin).toBe(site)
      expect(reply.request().method()).toBe("GET")
      matched.push({
        path: endpoint,
        method: "GET",
        status: expected,
        actor: actor!.id,
        correlationId: reply.headers()["x-correlation-id"],
      })
      if (expected === 404) {
        await expect(
          page.getByText("Project not found", { exact: true }),
        ).toBeVisible()
        await expect(
          page.getByRole("heading", { name: "Synthetic project p2" }),
        ).toHaveCount(0)
        if (lane === "b") {
          await page.goto("/projects/p9")
          await expect(
            page.getByRole("heading", {
              name: "Foreign confidential p9",
              exact: true,
            }),
          ).toBeVisible()
        }
        continue
      }
      const body = await reply.json()
      expect(body.id).toBe("p2")
      expect(body.canReviewChanges).toBe(lane === "head")
      expect(body.milestones.map((x: { id: string }) => x.id)).toEqual(
        lane === "a" ? [] : ["m1", "m2", "m3", "m4", "m5"],
      )
      expect(body.notes.map((x: { id: string }) => x.id)).toEqual(
        lane === "a" ? ["n2", "n1"] : [],
      )
      expect(body.deliverables.map((x: { id: string }) => x.id)).toEqual(
        lane === "a" ? ["m1", "m5"] : [],
      )
      expect(body.changeRequests.map((x: { id: string }) => x.id)).toEqual(
        lane === "a" || lane === "head" ? ["pg051-ca"] : [],
      )
      await expect(
        page.getByRole("heading", {
          name: "Synthetic project p2",
          exact: true,
        }),
      ).toBeVisible()
      if (lane === "a") {
        await page
          .getByRole("button", { name: "Edit brief", exact: true })
          .click()
        const dialog = page.getByRole("dialog", { name: "Edit project brief" })
        await dialog.getByLabel("Project name").fill("PG051 Revised Brief")
        await dialog
          .getByRole("textbox", { name: /^Project brief/ })
          .fill("Synthetic private outline")
        const write = page.waitForResponse(
          (r) => new URL(r.url()).pathname === endpoint + "/brief",
        )
        await dialog
          .getByRole("button", { name: "Save brief", exact: true })
          .click()
        const result = await write
        expect(result.status()).toBe(200)
        expect(result.request().method()).toBe("PATCH")
        expect(result.request().postDataJSON()).toEqual({
          name: "PG051 Revised Brief",
          description: "Synthetic private outline",
        })
        matched.push({
          path: endpoint + "/brief",
          method: "PATCH",
          status: 200,
          actor: actor!.id,
          correlationId: result.headers()["x-correlation-id"],
        })
        await expect(
          page.getByRole("heading", {
            name: "PG051 Revised Brief",
            exact: true,
          }),
        ).toBeVisible()
        await page.goto("/projects/p2?tab=deliverables")
        await expect(
          page.getByRole("link", {
            name: "View Synthetic milestone m1",
            exact: true,
          }),
        ).toHaveAttribute("href", "/projects/p2/deliverables/m1")
      }
      console.log("PG051 rewrite lane passed", lane)
    } catch (e) {
      console.error("PG051 rewrite lane failed", lane, e)
      errors.push(e)
    } finally {
      await context.close()
    }
  }
  const after = await observe<Observation>("state")
  for (const receipt of matched) {
    expect(receipt.correlationId).toMatch(/^[a-f0-9-]{36}$/)
    expect(after.receipts).toContainEqual(receipt)
  }
  const { projects, projectAudit, ...unchanged } = after.domain
  const { projects: prior, projectAudit: oldAudit, ...original } = before.domain
  expect(projects.filter((x) => x.id !== "p2")).toEqual(
    prior.filter((x) => x.id !== "p2"),
  )
  expect(projects.find((x) => x.id === "p2")).toMatchObject({
    name: "PG051 Revised Brief",
    description: "Synthetic private outline",
  })
  expect(unchanged).toEqual(original)
  const writeReceipt = matched.find((x) => x.method === "PATCH")
  expect(projectAudit).toHaveLength(oldAudit.length + 1)
  expect(projectAudit).toContainEqual(
    expect.objectContaining({
      event: "CLIENT_BRIEF_UPDATED",
      projectId: "p2",
      actorId: writeReceipt?.actor,
      correlationId: writeReceipt?.correlationId,
    }),
  )
  expect(after.sessions.map((x) => [x.id, x.userId])).toEqual(
    before.sessions.map((x) => [x.id, x.userId]),
  )
  console.log(
    JSON.stringify({
      receipts: after.receipts,
      owner: projects.find((x) => x.id === "p2"),
      unchanged: true,
    }),
  )
  if (errors.length)
    throw new AggregateError(errors, "Independent PG-051 rewrite lanes failed")
})
