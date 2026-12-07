import { mkdir, writeFile } from "node:fs/promises"
import { expect, test } from "@playwright/test"

type Receipt = {
  path: string
  method: string
  status: number
  correlationId: string | undefined
  actor: string
}
type Row = Record<string, unknown>
type State = { receipts: Receipt[]; state: Record<string, Row[]> }

test("PG-054-T029 genuine workspace detail rewrite", async ({
  page,
  browser: chromium,
  request,
}, info) => {
  test.setTimeout(90_000)
  const origin = "http://127.0.0.1:31854"
  const observer = "http://127.0.0.1:31855/__pg054"
  const headers = { "x-pg054-key": process.env.PG054_BROWSER_KEY ?? "" }
  const endpoint = "/api/project-workspace/group%3Apg054-rewrite-group"
  const targetProject = "pg054-rewrite-project-a-assigned"
  const secondProject = "pg054-rewrite-project-a-unassigned"
  const patchPath =
    endpoint + "/projects/" + targetProject + "/tasks/pg054-task"
  const browser: Receipt[] = []
  const attempts: { lane: string; message: string }[] = []
  const actor = async (lane: string) => {
    const response = await request.get(observer + "/session/" + lane, {
      headers,
    })
    expect(response.status()).toBe(200)
    return (await response.json()) as {
      id: string
      token: string
      refreshToken: string
    }
  }
  const observe = async (): Promise<State> => {
    const response = await request.get(observer + "/state", { headers })
    expect(response.status()).toBe(200)
    return (await response.json()) as State
  }
  const before = await observe()
  const head = await actor("headA")
  const claimed = await actor("staffA")
  async function lane(name: string, run: () => Promise<void>) {
    await test.step(name, async () => {
      try {
        await run()
        attempts.push({ lane: name, message: "passed" })
      } catch (error) {
        attempts.push({ lane: name, message: String(error) })
        expect.soft(error, name).toBeUndefined()
      }
    })
  }
  page.on("response", (response) => {
    const url = new URL(response.url())
    if (
      url.origin === origin &&
      (url.pathname === endpoint || url.pathname === patchPath)
    ) {
      browser.push({
        path: url.pathname,
        method: response.request().method(),
        status: response.status(),
        correlationId: response.headers()["x-correlation-id"],
        actor: head.id,
      })
    }
  })
  await page.addInitScript(({ token, refreshToken }) => {
    sessionStorage.setItem("nexus.auth.token", token)
    sessionStorage.setItem("nexus.auth.refreshToken", refreshToken)
  }, head)
  await page.addInitScript(
    ({ patchPath, actorId }) => {
      const realFetch = window.fetch.bind(window)
      window.fetch = (input, init) => {
        const url = new URL(
          input instanceof Request ? input.url : input.toString(),
          location.href,
        )
        if (
          url.pathname !== patchPath ||
          init?.method !== "PATCH" ||
          typeof init.body !== "string"
        )
          return realFetch(input, init)
        const supplied = JSON.parse(init.body) as Record<string, unknown>
        return realFetch(input, {
          ...init,
          body: JSON.stringify({ ...supplied, actorId }),
        })
      }
    },
    { patchPath, actorId: claimed.id },
  )
  const route = endpoint.slice("/api".length)
  await lane("V165 ordered authorized read", async () => {
    const result = page.waitForResponse(
      (response) => new URL(response.url()).pathname === endpoint,
    )
    await page.goto(route + "?tab=work")
    const response = await result
    expect(response.status()).toBe(200)
    const detail = (await response.json()) as { workstreams: { id: string }[] }
    expect(detail.workstreams.map(({ id }) => id)).toEqual([
      targetProject,
      secondProject,
    ])
    await expect(
      page
        .getByRole("main")
        .getByRole("heading", { name: "PG-054 synthetic rewrite group" }),
    ).toBeVisible()
  })
  await lane("V165 assigned STAFF read", async () => {
    const assigned = await chromium.newPage({ baseURL: origin })
    try {
      await assigned.addInitScript(({ token, refreshToken }) => {
        sessionStorage.setItem("nexus.auth.token", token)
        sessionStorage.setItem("nexus.auth.refreshToken", refreshToken)
      }, claimed)
      const receipt = assigned.waitForResponse(
        (response) =>
          new URL(response.url()).pathname === endpoint &&
          response.request().method() === "GET",
      )
      await assigned.goto(route)
      const response = await receipt
      browser.push({
        path: endpoint,
        method: "GET",
        status: response.status(),
        correlationId: response.headers()["x-correlation-id"],
        actor: claimed.id,
      })
      expect(response.status()).toBe(200)
      const dto = (await response.json()) as { workstreams: { id: string }[] }
      expect(dto.workstreams.map(({ id }) => id)).toEqual([targetProject])
      await expect(
        assigned.getByRole("heading", {
          name: "PG-054 synthetic rewrite group",
        }),
      ).toBeVisible()
    } finally {
      await assigned.close()
    }
  })
  await lane("V166 board mutation", async () => {
    await page.getByRole("tab", { name: "Board", exact: true }).click()
    await page
      .getByRole("button", { name: "Change status for PG-054 synthetic task" })
      .click()
    const result = page.waitForResponse(
      (response) => new URL(response.url()).pathname === patchPath,
    )
    await page
      .getByRole("menuitem", { name: "In progress", exact: true })
      .click()
    const response = await result
    expect(response.request().method()).toBe("PATCH")
    expect(response.request().postDataJSON()).toEqual({
      status: "IN_PROGRESS",
      columnId: null,
      actorId: claimed.id,
    })
    expect(response.status()).toBe(200)
    await expect(
      page.getByRole("region", { name: "In progress", exact: true }),
    ).toContainText("PG-054 synthetic task")
  })
  const after = await observe()
  await lane("V167 correlation", async () => {
    expect(browser.map(({ method }) => method)).toContain("GET")
    expect(browser.map(({ method }) => method)).toContain("PATCH")
    for (const receipt of browser) {
      expect(receipt.correlationId).toMatch(/^[a-f0-9-]{36}$/)
      expect(after.receipts).toContainEqual(receipt)
    }
  })
  await lane("V168 protected persisted effects", async () => {
    const oldRow = before.state.Project.find(({ id }) => id === targetProject)!
    const current = after.state.Project.find(({ id }) => id === targetProject)!
    expect(current).toEqual({
      ...oldRow,
      updatedAt: current.updatedAt,
      workPlan: {
        phases: [
          {
            id: "pg054-phase",
            title: "Synthetic phase",
            tasks: [
              {
                id: "pg054-task",
                title: "PG-054 synthetic task",
                role: "Reviewer",
                status: "IN_PROGRESS",
              },
            ],
          },
        ],
      },
    })
    expect(current.updatedAt).not.toBe(oldRow.updatedAt)
    const newRows = (table: string) =>
      after.state[table].filter(
        (row) =>
          !before.state[table].some((existing) => existing.id === row.id),
      )
    const audits = newRows("ProjectManagementLog")
    expect(audits).toHaveLength(1)
    expect(audits[0]).toMatchObject({
      actorId: head.id,
      projectId: targetProject,
      targetId: "pg054-task",
      outcome: "SUCCESS",
      correlationId: browser.find(({ method }) => method === "PATCH")
        ?.correlationId,
    })
    const events = newRows("WorkflowEvent")
    expect(events).toHaveLength(1)
    expect(events[0]).toMatchObject({
      actorId: head.id,
      requestId: targetProject + "-request",
      entityId: targetProject,
    })
    const normalized = structuredClone(after.state)
    normalized.Project = normalized.Project.map((row) =>
      row.id === targetProject ? oldRow : row,
    )
    for (const [table, added] of [
      ["ProjectManagementLog", audits],
      ["WorkflowEvent", events],
    ] as const) {
      normalized[table] = normalized[table].filter(
        (row) => !added.some((entry) => entry.id === row.id),
      )
    }
    expect(normalized).toEqual(before.state)
  })
  for (const [name, expected, variant] of [
    ["client", 403, "V169"],
    ["headB", 404, "V170"],
  ] as const) {
    await lane(variant, async () => {
      const account = await actor(name)
      const response = await request.get(origin + endpoint, {
        headers: { authorization: "Bearer " + account.token },
      })
      const receipt = {
        actor: account.id,
        path: endpoint,
        method: "GET",
        status: response.status(),
        correlationId: response.headers()["x-correlation-id"],
      }
      browser.push(receipt)
      const persisted = await observe()
      expect(receipt.correlationId).toMatch(/^[a-f0-9-]{36}$/)
      expect(persisted.receipts).toContainEqual(receipt)
      expect(persisted.state).toEqual(after.state)
      expect(response.status()).toBe(expected)
    })
  }
  await lane("V169 independent USER frontend redirect", async () => {
    const owner = await actor("client")
    const client = await chromium.newPage({ baseURL: origin })
    const clientReads: string[] = []
    try {
      await client.addInitScript(({ token, refreshToken }) => {
        sessionStorage.setItem("nexus.auth.token", token)
        sessionStorage.setItem("nexus.auth.refreshToken", refreshToken)
      }, owner)
      client.on("request", (request) => {
        const { pathname } = new URL(request.url())
        if (pathname === endpoint) clientReads.push(pathname)
      })
      await client.goto(route)
      await expect(client).toHaveURL(/\/dashboard$/)
      expect(clientReads).toEqual([])
    } finally {
      await client.close()
    }
  })
  const final = await observe()
  await mkdir(info.outputDir, { recursive: true })
  await writeFile(
    info.outputPath("pg054-rewrite-receipts.json"),
    JSON.stringify(
      {
        attempt: process.env.PG054_ATTEMPT,
        claimedActor: claimed.id,
        revision: process.env.PG054_SOURCE_REVISION,
        browser,
        express: final.receipts,
        independent: {
          before: before.state,
          after: after.state,
          final: final.state,
        },
        attempts,
      },
      null,
      2,
    ),
  )
})
