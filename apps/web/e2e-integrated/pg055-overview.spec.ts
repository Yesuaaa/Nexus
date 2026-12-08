import { mkdir, writeFile } from "node:fs/promises"
import { expect, test } from "@playwright/test"

const origin = "http://127.0.0.1:31857"
const observer = "http://127.0.0.1:31858/__pg055"
const route = "/project-workspace/overview"
const api = "/api/project-workspace/overview"

test("PG-055-T020 genuine departmental overview rewrite", async ({
  browser,
  request,
}, info) => {
  test.setTimeout(110_000)
  const headers = { "x-pg055-key": process.env.PG055_BROWSER_KEY ?? "" }
  const state = async () => {
    const response = await request.get(observer + "/state", { headers })
    expect(response.status()).toBe(200)
    return (await response.json()) as { state: unknown; receipts: unknown[] }
  }
  const actor = async (name: string) => {
    const response = await request.get(observer + "/session/" + name, {
      headers,
    })
    expect(response.status()).toBe(200)
    return (await response.json()) as {
      id: string
      token: string
      refreshToken: string
    }
  }
  const before = await state()
  const browserReceipts: unknown[] = []
  const attempts: { variant: string; result: string }[] = []
  async function lane(variant: string, action: () => Promise<void>) {
    await test.step(variant, async () => {
      try {
        await action()
        attempts.push({ variant, result: "verified" })
      } catch (error) {
        attempts.push({ variant, result: String(error) })
        expect.soft(error, variant).toBeUndefined()
      }
    })
  }
  for (const [name, variant, expected] of [
    ["headA", "V101", 7],
    ["headB", "V102", 1],
    ["empty", "V103", 0],
  ] as const) {
    await lane(variant, async () => {
      const session = await actor(name)
      const page = await browser.newPage({ baseURL: origin })
      try {
        await page.addInitScript(({ token, refreshToken }) => {
          sessionStorage.setItem("nexus.auth.token", token)
          sessionStorage.setItem("nexus.auth.refreshToken", refreshToken)
        }, session)
        const pending = page.waitForResponse(
          (response) => response.url() === origin + api,
          { timeout: 45000 },
        )
        void pending.catch(() => {})
        await page.goto(route)
        const response = await pending
        const body = await response.json()
        browserReceipts.push({
          actor: session.id,
          path: api,
          method: response.request().method(),
          status: response.status(),
          correlationId: response.headers()["x-correlation-id"],
          body,
        })
        expect(response.status()).toBe(200)
        expect(body.totals.totalProjects).toBe(expected)
        await expect(
          page.getByRole("heading", { name: "Project Overview", exact: true }),
        ).toBeVisible()
        if (name === "headA") {
          expect(body.totals).toEqual({
            totalProjects: 7,
            inProgress: 2,
            completed: 1,
            onHold: 1,
            planned: 2,
            cancelled: 1,
            workspaceGroups: 1,
            projectsWithTasks: 3,
            projectsWithoutTasks: 4,
            totalTasks: 7,
            completedTasks: 3,
            outstandingTasks: 4,
            upcomingTasks: 2,
            overdueTasks: 1,
          })
          expect(
            body.upcomingDeadlines.map(({ id }: { id: string }) => id),
          ).toEqual(["b", "c"])
          expect(
            body.overdueTaskList.map(({ id }: { id: string }) => id),
          ).toEqual(["a"])
          await expect(
            page.getByText("3 / 7 tasks · 43%", { exact: true }),
          ).toBeVisible()
          const main = page.getByRole("main", { name: "Project overview" })
          const operations = main.locator(
            'dl[aria-label="Department project operations"]',
          )
          for (const [label, value] of [
            ["Workspace groups", "1"],
            ["Projects with tasks", "3"],
            ["Unplanned projects", "4"],
            ["Outstanding tasks", "4"],
          ]) {
            const item = operations
              .locator(":scope > div")
              .filter({ has: page.getByText(label, { exact: true }) })
            await expect(item.locator("dt")).toHaveText(label)
            await expect(item.locator("dt + dd")).toHaveText(value)
          }
          await expect(
            main
              .getByRole("region", { name: "Project status distribution" })
              .getByRole("img", {
                name: /Planned 2.*In progress 2.*On hold 1.*Completed 1.*Cancelled 1/i,
              }),
          ).toBeVisible()
          const clients = main.getByRole("region", {
            name: "Projects by client",
          })
          await expect(
            clients.getByRole("progressbar", {
              name: "Synthetic Client Two: 4 projects",
            }),
          ).toHaveAttribute("aria-valuemax", "7")
          await expect(
            clients.getByRole("progressbar", {
              name: "Synthetic Client One: 3 projects",
            }),
          ).toHaveAttribute("aria-valuenow", "3")
          await expect(
            main
              .getByRole("region", { name: "Upcoming task deadlines" })
              .getByRole("row", { name: /^b Synthetic project 1/ }),
          ).toBeVisible()
          await expect(
            main
              .getByRole("region", { name: "Overdue tasks", exact: true })
              .getByRole("row", { name: /^a Synthetic project 1/ }),
          ).toBeVisible()
          await expect(
            main.getByText("Synthetic foreign project", { exact: true }),
          ).toHaveCount(0)
        } else if (name === "headB") {
          expect(body.totals.totalTasks).toBe(1)
          expect(
            body.overdueTaskList.map(({ id }: { id: string }) => id),
          ).toEqual(["foreign-overdue"])
          await expect(
            page.getByText("0 / 1 tasks · 0%", { exact: true }),
          ).toBeVisible()
        } else {
          expect(Object.values(body.totals).every((value) => value === 0)).toBe(
            true,
          )
          expect(
            body.statusDistribution.map(
              ({ count }: { count: number }) => count,
            ),
          ).toEqual([0, 0, 0, 0, 0])
          expect(body.clientDistribution).toEqual([])
          expect(body.workspaceProgress).toEqual([])
          expect(body.upcomingDeadlines).toEqual([])
          expect(body.overdueTaskList).toEqual([])
          await expect(
            page
              .getByText("No department projects yet.", { exact: true })
              .first(),
          ).toBeVisible()
        }
      } finally {
        await page.close()
      }
    })
  }
  for (const name of ["staffA", "client", "admin", "superadmin", "anonymous"]) {
    await lane("V104/V105 " + name, async () => {
      const session = name === "anonymous" ? undefined : await actor(name)
      const response = await request.get(origin + api, {
        headers: session ? { authorization: "Bearer " + session.token } : {},
      })
      const body = await response.json()
      browserReceipts.push({
        actor: session?.id,
        path: api,
        method: "GET",
        status: response.status(),
        correlationId: response.headers()["x-correlation-id"],
        body,
      })
      expect(response.status()).toBe(session ? 403 : 401)
      expect(body).not.toHaveProperty("totals")
    })
  }
  for (const [name, destination] of [
    ["staffA", "/module"],
    ["client", "/dashboard"],
    ["admin", "/module"],
    ["superadmin", "/module"],
    ["anonymous", "/login"],
  ] as const) {
    await lane("V106." + name, async () => {
      const page = await browser.newPage({ baseURL: origin })
      const businessReads: string[] = []
      page.on("request", (request) => {
        if (new URL(request.url()).pathname === api)
          businessReads.push(request.url())
      })
      try {
        if (name !== "anonymous") {
          const session = await actor(name)
          await page.addInitScript(({ token, refreshToken }) => {
            sessionStorage.setItem("nexus.auth.token", token)
            sessionStorage.setItem("nexus.auth.refreshToken", refreshToken)
          }, session)
        }
        await page.goto(route)
        await expect(page).toHaveURL((url) => url.pathname === destination)
        await expect(
          page.getByRole("main", { name: "Project overview" }),
        ).toHaveCount(0)
        expect(businessReads).toEqual([])
      } finally {
        await page.close()
      }
    })
  }
  const after = await state()
  await mkdir(info.outputDir, { recursive: true })
  await writeFile(
    info.outputPath("pg055-rewrite-receipts.json"),
    JSON.stringify(
      {
        revision: process.env.PG055_SOURCE_REVISION,
        schemaSha256: process.env.PG055_SCHEMA_SHA256,
        attempt: process.env.PG055_ATTEMPT,
        browser: browserReceipts,
        express: after.receipts,
        before: before.state,
        after: after.state,
        attempts,
      },
      null,
      2,
    ),
  )
  expect(after.state).toEqual(before.state)
  for (const receipt of browserReceipts as Record<string, unknown>[]) {
    const metadata = Object.fromEntries(
      Object.entries(receipt).filter(([key]) => key !== "body"),
    )
    expect(metadata.correlationId).toMatch(/^[a-f0-9-]{36}$/)
    expect(after.receipts).toContainEqual(metadata)
  }
})
