import { expect, test } from "@playwright/test"
type Session = { token: string; refreshToken: string }
type Snapshot = {
  admin: string
  client: string
  state: unknown
  sessionActivity: unknown
  receipts: { path: string; status: number; actor: string | null }[]
}
const upstream = "http://127.0.0.1:5304"

test("PG-030-F020-A001-T020 actual selector account bootstrap", async ({
  browser,
  request,
  baseURL,
}) => {
  const snapshot = async () =>
    (await (await request.get(upstream + "/__pg030")).json()) as Snapshot
  const before = await snapshot()
  for (const role of ["admin", "client"] as const) {
    await test.step(role, async () => {
      const page = await browser.newPage({ baseURL })
      try {
        const response = await request.get(
          upstream + "/__pg030/session/" + role,
        )
        expect(response.ok()).toBe(true)
        await page.addInitScript(
          (session: Session) => {
            sessionStorage.setItem("nexus.auth.token", session.token)
            sessionStorage.setItem(
              "nexus.auth.refreshToken",
              session.refreshToken,
            )
          },
          (await response.json()) as Session,
        )
        const me = page.waitForResponse(
          (result) =>
            result.url() === baseURL + "/api/auth/me" &&
            result.request().method() === "GET",
        )
        await page.goto("/module")
        const account = await me
        const body = (await account.json()) as {
          user: { id: string; role: string }
        }
        expect.soft(account.status()).toBe(200)
        expect.soft(body.user.id).toBe(before[role])
        expect
          .soft(body.user.role)
          .toBe(role === "admin" ? "SUPERADMIN" : "USER")
        const selector = page.getByRole("main", { name: "Workspace selector" })
        if (role === "admin") {
          await expect.soft(page).toHaveURL(/\/module$/)
          await expect.soft(selector.getByRole("link")).toHaveCount(6)
          const links = await selector
            .getByRole("link")
            .evaluateAll((rows) =>
              rows.map((row) => [
                row.getAttribute("aria-label"),
                row.getAttribute("href"),
              ]),
            )
          expect.soft(links).toEqual([
            ["Open Service Operations workspace", "/services"],
            [
              "Open Project Management workspace",
              "/project-management/overview",
            ],
            ["Open People & HR workspace", "/employees"],
            [
              "Open Workforce Compliance workspace",
              "/attendance/time-logs/overview",
            ],
            ["Open Administration workspace", "/accounts"],
            ["Open Billing & Finance workspace", "/billing-finance/overview"],
          ])
        } else {
          await expect.soft(page).toHaveURL(/\/dashboard$/)
          await expect.soft(selector).toHaveCount(0)
        }
      } finally {
        await page.close()
      }
    })
  }
  const after = await snapshot()
  expect.soft(after.state).toEqual(before.state)
  await test.info().attach("session activity bookkeeping", {
    body: JSON.stringify({
      unchanged:
        JSON.stringify(after.sessionActivity) ===
        JSON.stringify(before.sessionActivity),
    }),
    contentType: "application/json",
  })
  expect(after.receipts).toEqual(
    expect.arrayContaining([
      { path: "GET /api/auth/me", status: 200, actor: before.admin },
      { path: "GET /api/auth/me", status: 200, actor: before.client },
    ]),
  )
  expect(
    after.receipts.filter((row) => row.path.startsWith("GET /api/modules")),
  ).toEqual([])
})
