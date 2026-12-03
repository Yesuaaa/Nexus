import { expect, test } from "@playwright/test"

type Snapshot = {
  thread: string
  project: string
  reader: string
  denied: string
  state: unknown
  receipts: { path: string; status: number; actor: string | null }[]
}
type Session = { token: string; refreshToken: string }
const api = "/api/administrative-conversations"
const root = "/messages/oversight"
const upstream = "http://127.0.0.1:5302"
function restore(session: Session) {
  sessionStorage.setItem("nexus.auth.token", session.token)
  sessionStorage.setItem("nexus.auth.refreshToken", session.refreshToken)
}
test("PG-029-F021-A001-T021 actual oversight rewrite", async ({
  page,
  browser,
  request,
  baseURL,
}) => {
  const snapshot = async () =>
    (await (await request.get(upstream + "/__pg029")).json()) as Snapshot
  const session = async (actor: string) =>
    (await (
      await request.get(upstream + "/__pg029/session/" + actor)
    ).json()) as Session
  const before = await snapshot()
  await page.addInitScript(restore, await session("reader"))
  const checked = []
  for (const [kind, id, name] of [
    ["service", before.thread, "Fixture Client · Fixture Department"],
    ["project", before.project, "Fixture Project"],
  ] as const) {
    const list = page.waitForResponse(
      (res) =>
        res.url().startsWith(baseURL + api + "?") &&
        new URL(res.url()).searchParams.get("kind") === kind,
    )
    await page.goto(root)
    if (kind === "project") {
      await page.getByRole("combobox", { name: "Conversation type" }).click()
      await page.getByRole("option", { name: "Project conversations" }).click()
    }
    expect.soft((await list).status()).toBe(200)
    const detail = page.waitForResponse((res) =>
      res.url().startsWith(baseURL + api + "/" + kind + "/" + id + "?"),
    )
    await page
      .getByRole("link", { name: "Inspect metadata for " + name, exact: true })
      .click()
    const response = await detail
    expect.soft(response.status()).toBe(200)
    const payload = (await response.json()) as {
      linkedRecords: { title: string }[]
      conversation: { id: string }
    }
    expect.soft(payload.conversation.id).toBe(id)
    expect
      .soft(payload.linkedRecords.map((row) => row.title))
      .toEqual(["Fixture Booking"])
    expect
      .soft(JSON.stringify(payload))
      .not.toMatch(/PG029-PRIVATE-SENTINEL|"body":|"messages":|"attachment":/)
    await expect
      .soft(page.getByRole("heading", { name, exact: true }))
      .toBeVisible()
    await expect
      .soft(page.getByText("Fixture Booking", { exact: true }))
      .toBeVisible()
    await expect.soft(page.getByText("PG029-PRIVATE-SENTINEL")).toHaveCount(0)
    checked.push({
      path: "GET " + api + "/" + kind + "/" + id,
      status: 200,
      actor: before.reader,
    })
  }
  const denied = await browser.newPage({ baseURL })
  try {
    await denied.addInitScript(restore, await session("denied"))
    await denied.goto("/login")
    const response = await denied.evaluate(async (endpoint) => {
      const result = await fetch(endpoint, {
        headers: {
          authorization: "Bearer " + sessionStorage.getItem("nexus.auth.token"),
        },
      })
      return { status: result.status, body: (await result.json()) as unknown }
    }, api)
    expect.soft(response.status).toBe(403)
    expect
      .soft(JSON.stringify(response.body))
      .not.toMatch(/conversation[s]?":|PG029-PRIVATE-SENTINEL/)
  } finally {
    await denied.close()
  }
  const after = await snapshot()
  expect.soft(after.state).toEqual(before.state)
  expect(after.receipts).toEqual(
    expect.arrayContaining([
      ...checked,
      { path: "GET " + api, status: 200, actor: before.reader },
      { path: "GET " + api, status: 403, actor: before.denied },
    ]),
  )
  expect(
    after.receipts.every((receipt) => receipt.path.startsWith("GET " + api)),
  ).toBe(true)
})
