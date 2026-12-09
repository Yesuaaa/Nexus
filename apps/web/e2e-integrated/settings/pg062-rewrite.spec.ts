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

test("PG-062 T019 genuine Settings rewrite with independent state", async ({
  page,
  request,
}, info) => {
  info.setTimeout(90_000)
  page.setDefaultTimeout(7000)
  const frontend = process.env.NEXUS_E2E_BASE_URL
  const backend = process.env.API_PROXY_TARGET
  const key = process.env.PG062_REWRITE_KEY
  expect(frontend).toBe("http://127.0.0.1:51931")
  expect(backend).toBe("http://127.0.0.1:51932")
  expect(key).toMatch(/^[a-f0-9]{32}$/)
  const control = (path: string) =>
    request.get(`${backend}/__pg062/${path}`, {
      headers: { "x-pg062-key": key! },
    })
  const config = await control("fixture")
  expect(config.status()).toBe(200)
  const fixture = (await config.json()) as {
    token: string
    foreignSession: string
  }
  const chrome: {
    method: string
    path: string
    status: number
    receipt: string
    correlation: string
  }[] = []
  page.on("response", (response) => {
    if (response.url() === `${frontend}/api/auth/settings`) {
      chrome.push({
        path: "/api/auth/settings",
        method: response.request().method(),
        status: response.status(),
        receipt: response.headers()["x-pg062-receipt"],
        correlation: response.headers()["x-correlation-id"],
      })
    }
  })
  const direct: { method: string; status: number; receipt: string }[] = []
  const expected = {
    timeZone: "UTC",
    dateFormat: "YYYY-MM-DD",
    timeFormat: "24h",
    workflowNotifications: false,
  }
  let state:
    | {
        users: unknown[]
        sessionsUnchanged: boolean
        receipts: object[]
        changedTables: string[]
        protectedTableCount: number
      }
    | undefined
  try {
    const denied = await request.get(`${backend}/api/auth/settings`)
    direct.push({
      method: "GET",
      status: denied.status(),
      receipt: denied.headers()["x-pg062-receipt"],
    })
    expect(denied.status()).toBe(401)
    const foreign = await request.delete(
      `${backend}/api/auth/sessions/${fixture.foreignSession}`,
      {
        headers: { authorization: `Bearer ${fixture.token}` },
      },
    )
    direct.push({
      method: "DELETE",
      status: foreign.status(),
      receipt: foreign.headers()["x-pg062-receipt"],
    })
    expect(foreign.status()).toBe(404)
    await page.addInitScript(
      (token) => sessionStorage.setItem("nexus.auth.token", token),
      fixture.token,
    )
    await page.goto("/settings")
    const notifications = page.getByRole("tab", {
      name: "Notifications",
      exact: true,
    })
    const preferences = page.getByRole("tab", {
      name: "Preferences",
      exact: true,
    })
    await notifications.click()
    const updates = page.getByRole("switch", { name: "Workflow updates" })
    await expect(updates).toBeEnabled()
    await updates.click()
    await expect(updates).not.toBeChecked()
    await preferences.click()
    await page.getByRole("combobox", { name: "Time zone" }).selectOption("UTC")
    await page
      .getByRole("combobox", { name: "Date format" })
      .selectOption("YYYY-MM-DD")
    await page
      .getByRole("combobox", { name: "Time format" })
      .selectOption("24h")
    const pending = page.waitForResponse(
      (response) =>
        response.url() === `${frontend}/api/auth/settings` &&
        response.request().method() === "PATCH",
      { timeout: 10000 },
    )
    void pending.catch(() => undefined)
    await page
      .getByRole("button", { name: "Save preferences", exact: true })
      .click()
    const saved = await pending
    expect(saved.status()).toBe(200)
    expect(saved.request().postDataJSON()).toEqual(expected)
    expect(await saved.json()).toEqual({ ...expected, appearance: "light" })
    await page.reload()
    await preferences.click()
    await expect(page.getByRole("combobox", { name: "Time zone" })).toHaveValue(
      "UTC",
    )
    await expect(
      page.getByRole("combobox", { name: "Date format" }),
    ).toHaveValue("YYYY-MM-DD")
    await expect(
      page.getByRole("combobox", { name: "Time format" }),
    ).toHaveValue("24h")
    await notifications.click()
    await expect(updates).not.toBeChecked()
  } finally {
    const observable = await control("state")
    state = (await observable.json()) as {
      users: unknown[]
      sessionsUnchanged: boolean
      receipts: object[]
      changedTables: string[]
      protectedTableCount: number
    }
    await writeFile(
      info.outputPath("pg062-redacted-receipts.json"),
      JSON.stringify(
        {
          revision: process.env.PG062_SOURCE_REVISION,
          attempt: process.env.PG062_REWRITE_ATTEMPT,
          browser: chrome,
          direct,
          independentState: state,
        },
        null,
        2,
      ),
    )
  }
  expect(state?.users).toEqual([
    { id: "pg062-rewrite-a", settings: expected },
    { id: "pg062-rewrite-b", settings: { appearance: "dark" } },
  ])
  expect(state?.sessionsUnchanged).toBe(true)
  expect(state?.protectedTableCount).toBeGreaterThan(0)
  expect(state?.changedTables).toEqual([])
  expect(chrome.some(({ method }) => method === "PATCH")).toBe(true)
  for (const record of chrome) {
    expect(record.receipt).toBeTruthy()
    expect(state?.receipts).toContainEqual(
      expect.objectContaining({ ...record, actor: "pg062-rewrite-a" }),
    )
  }
  for (const record of direct)
    expect(state?.receipts).toContainEqual(expect.objectContaining(record))
})
