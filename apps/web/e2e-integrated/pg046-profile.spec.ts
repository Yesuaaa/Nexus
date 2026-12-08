import { expect, test } from "@playwright/test"

type Row = {
  id: string
  userId?: string
  fullName: string
  contactNumber: string | null
}
type State = {
  users: Row[]
  employees: Row[]
  receipts: {
    method: string
    path: string
    status: number
    actor: string | null
  }[]
}
type Actor = {
  id: string
  employeeId: string
  token: string
  refreshToken: string
}
const origin = process.env.PG046_ORIGIN
const api = process.env.API_PROXY_TARGET
const path = "/api/auth/profile"

test("PG-046-T024 real rewrite preserves owner and foreign profile boundaries", async ({
  page,
  browser,
  request,
}) => {
  test.setTimeout(120000)
  const observe = async <T>(suffix: string): Promise<T> => {
    const result = await request.get(api + "/__pg046/" + suffix, {
      headers: { "x-pg046-key": process.env.PG046_BROWSER_KEY! },
    })
    expect(result.status()).toBe(200)
    return result.json()
  }
  const owner = await observe<Actor>("session/owner")
  const foreign = await observe<Actor>("session/foreign")
  const baseline = await observe<State>("state")
  await page.addInitScript(
    ({ site, actor }) => {
      if (location.origin !== site) return
      sessionStorage.setItem("nexus.auth.token", actor.token)
      sessionStorage.setItem("nexus.auth.refreshToken", actor.refreshToken)
    },
    { site: origin, actor: owner },
  )
  await page.goto("/profile")
  await expect(
    page.getByRole("heading", { name: "Synthetic owner" }),
  ).toBeVisible({ timeout: 25000 })
  await page.getByRole("button", { name: "Edit profile", exact: true }).click()
  const dialog = page.getByRole("dialog", { name: "Edit personal details" })
  const fullName = "Zo\u00eb O'Neil"
  const contactNumber = "+09123456789"
  await dialog
    .getByRole("textbox", { name: "Full name" })
    .fill("  " + fullName + "  ")
  await dialog
    .getByRole("textbox", { name: "Contact number" })
    .fill(" " + contactNumber + " ")
  const patched = page.waitForResponse(
    (res) =>
      new URL(res.url()).pathname === path &&
      res.request().method() === "PATCH",
  )
  const refreshed = page.waitForResponse(
    (res) => new URL(res.url()).pathname === "/api/auth/me",
  )
  await dialog.getByRole("button", { name: /save/i }).click()
  const updated = await patched
  expect(updated.status()).toBe(200)
  expect((await updated.json()).user).toMatchObject({
    id: owner.id,
    fullName,
    contactNumber,
  })
  expect((await (await refreshed).json()).user.fullName).toBe(fullName)
  await expect(dialog).toHaveCount(0)
  await expect(
    page.getByRole("button", { name: "Account menu" }),
  ).toContainText(fullName)
  await expect(page.getByRole("heading", { name: fullName })).toBeVisible()
  await page.reload()
  await expect(page.getByRole("heading", { name: fullName })).toBeVisible()
  const ownData = await request.get(origin + path, {
    headers: { Authorization: "Bearer " + foreign.token },
  })
  expect(ownData.status()).toBe(200)
  expect((await ownData.json()).user.id).toBe(foreign.id)
  expect((await request.get(api + path)).status()).toBe(401)
  const unauthorized = await request.patch(api + path, {
    data: { fullName: "Synthetic denied", contactNumber: "" },
  })
  expect(unauthorized.status()).toBe(401)
  expect(await unauthorized.json()).toEqual({
    error: "Authentication required",
  })
  const context = await browser.newContext()
  try {
    const denied = await context.newPage()
    const calls: string[] = []
    denied.on("request", (req) => {
      if (new URL(req.url()).pathname === path) calls.push(req.method())
    })
    await denied.goto(origin + "/profile")
    await expect(denied).toHaveURL(/\/login$/, { timeout: 20000 })
    expect(calls).toEqual([])
  } finally {
    await context.close()
  }
  const after = await observe<State>("state")
  expect(after.users).toEqual(
    baseline.users.map((row) =>
      row.id === owner.id ? { ...row, fullName, contactNumber } : row,
    ),
  )
  expect(after.employees).toEqual(
    baseline.employees.map((row) =>
      row.id === owner.employeeId ? { ...row, fullName, contactNumber } : row,
    ),
  )
  expect(after.receipts).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        method: "PATCH",
        path,
        actor: owner.id,
        status: 200,
      }),
      expect.objectContaining({
        method: "GET",
        path: "/api/auth/me",
        actor: owner.id,
        status: 200,
      }),
      expect.objectContaining({
        method: "GET",
        path,
        actor: foreign.id,
        status: 200,
      }),
      expect.objectContaining({
        method: "GET",
        path,
        actor: null,
        status: 401,
      }),
      expect.objectContaining({
        method: "PATCH",
        path,
        actor: null,
        status: 401,
      }),
    ]),
  )
  console.log(
    "PG046 synthetic persisted state and receipts",
    JSON.stringify(after),
  )
})
