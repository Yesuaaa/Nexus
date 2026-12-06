import { createHash } from "node:crypto"
import { readFile } from "node:fs/promises"
import { expect, test, type Page } from "@playwright/test"

const origin = process.env.PG045_ORIGIN ?? ""
const upstream = process.env.API_PROXY_TARGET ?? ""
const key = process.env.PG045_BROWSER_KEY ?? ""
const self = "/api/staff/my-payroll"
type Actor = {
  id: string
  token: string
  refreshToken: string
  employeeId: string
  slipId: string
  runId: string
}
type State = {
  protected: unknown
  domain: {
    slips: {
      id: string
      sha256: string
      publishedAt: string | null
      publishedBy: string | null
    }[]
    concerns: { id: string; employeeId: string; payslipId: string | null }[]
    messages: { requestId: string; actorId: string; body: string }[]
    audit: { subjectId: string; actorAccountId: string; changes: unknown }[]
  }
  receipts: {
    method: string
    path: string
    status: number
    actor: string | null
    correlationId: string | null
  }[]
}

test("PG-045-T026 actual owner rewrite, publication, binary download and linked concern", async ({
  page,
  browser,
  request,
}) => {
  test.setTimeout(120000)
  async function observe<T>(path: string): Promise<T> {
    const response = await request.get(upstream + "/__pg045/" + path, {
      headers: { "x-pg045-key": key },
    })
    expect(response.status()).toBe(200)
    return response.json()
  }
  const writer = await observe<Actor>("session/writer")
  const owner = await observe<Actor>("session/reader")
  const foreign = await observe<Actor>("session/denied")
  async function session(tab: Page, actor: Actor) {
    await tab.addInitScript(
      ({ origin, actor }) => {
        if (location.origin !== origin) return
        sessionStorage.setItem("nexus.auth.token", actor.token)
        sessionStorage.setItem("nexus.auth.refreshToken", actor.refreshToken)
      },
      { origin, actor },
    )
  }
  const baseline = await observe<State>("state")
  expect(baseline.domain.slips).toHaveLength(1)
  expect(baseline.domain.slips[0].publishedAt).toBeNull()
  await session(page, owner)
  await page.goto("/my-payroll")
  await expect(
    page.getByText("No payslips available.", { exact: true }),
  ).toBeVisible()
  const publishPath = `/api/payroll/runs/${writer.runId}/publish-payslips`
  const published = await request.post(origin + publishPath, {
    headers: { Authorization: "Bearer " + writer.token },
  })
  expect(published.status()).toBe(200)
  expect(await published.json()).toEqual({ total: 1, changed: 1 })
  const snapshot = await observe<State>("state")
  expect(snapshot.domain.slips[0]).toMatchObject({
    id: owner.slipId,
    publishedBy: writer.id,
  })
  expect(snapshot.domain.slips[0].publishedAt).toBeTruthy()
  await page.reload()
  await expect(
    page.getByRole("main").getByText("₱1,040.00", { exact: true }),
  ).toBeVisible({ timeout: 20000 })
  await page.goto("/my-payroll/payslips")
  const payslips = page.getByRole("table", { name: "My payslips" })
  await expect(
    payslips.getByRole("cell", { name: "₱1,040.00", exact: true }),
  ).toBeVisible()
  await payslips.getByRole("button", { name: "View", exact: true }).click()
  const detail = page.getByRole("dialog", { name: "Payslip details" })
  const paySummary = detail.getByRole("region", { name: "Pay summary" })
  await expect(paySummary).toContainText("₱1,050.50")
  await expect(paySummary).toContainText("₱10.50")
  await expect(paySummary).toContainText("₱1,040.00")
  const downloaded = page.waitForEvent("download")
  await detail.getByRole("button", { name: "Download PDF" }).click()
  const file = await downloaded
  const filePath = await file.path()
  if (!filePath) throw new Error("Synthetic download missing")
  const bytes = await readFile(filePath)
  const hash = createHash("sha256").update(bytes).digest("hex")
  expect(hash).toBe(snapshot.domain.slips[0].sha256)
  const pdf = bytes.toString("latin1")
  expect(pdf).toMatch(/^%PDF-1\.4/)
  expect(pdf).toMatch(/\/ActualText <FEFF20B1>/)
  const operands = [...pdf.matchAll(/\(([^()\r\n]*)\) Tj/g)].map(
    (entry) => entry[1],
  )
  for (const value of [
    "Frozen synthetic worker",
    "1,050.50",
    "10.50",
    "1,040.00",
  ])
    expect(operands).toContain(value)
  await detail
    .getByRole("button", { name: "Raise a concern about this payslip" })
    .click()
  const form = page.getByRole("dialog")
  await form.getByRole("combobox", { name: /concern type/i }).click()
  await page.getByRole("option", { name: "Payslip correction" }).click()
  const description = "Synthetic linked concern PG045"
  await form
    .getByRole("textbox", { name: "Describe your concern" })
    .fill(description)
  const submitted = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === self + "/requests" &&
      response.request().method() === "POST",
  )
  await form.getByRole("button", { name: /submit concern/i }).click()
  const response = await submitted
  expect(response.status()).toBe(201)
  const created = await response.json()
  const beforeDenial = await observe<State>("state")
  expect(beforeDenial.protected).toEqual(snapshot.protected)
  expect(beforeDenial.domain.concerns).toEqual([
    expect.objectContaining({
      id: created.id,
      employeeId: owner.employeeId,
      payslipId: owner.slipId,
    }),
  ])
  expect(beforeDenial.domain.messages).toEqual([
    expect.objectContaining({
      requestId: created.id,
      actorId: owner.id,
      body: description,
    }),
  ])
  expect(beforeDenial.domain.audit).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        subjectId: created.id,
        actorAccountId: owner.id,
        changes: { activity: "REQUEST_CREATED" },
      }),
    ]),
  )
  for (const [actor, status] of [
    [foreign, 404],
    [writer, 403],
  ] as const) {
    const forbidden = await request.get(
      origin + self + "/payslips/" + owner.slipId + "/download",
      {
        headers: { Authorization: "Bearer " + actor.token },
      },
    )
    expect(forbidden.status()).toBe(status)
    expect(await forbidden.json()).toEqual({
      error: status === 404 ? "Payslip not found" : "Insufficient permissions",
    })
  }
  expect((await request.get(origin + "/module")).status()).toBe(200)
  const context = await browser.newContext()
  try {
    const adminPage = await context.newPage()
    await session(adminPage, writer)
    const calls: string[] = []
    adminPage.on("request", (call) => {
      if (new URL(call.url()).pathname.startsWith(self)) calls.push(call.url())
    })
    await adminPage.goto(origin + "/my-payroll")
    await expect(adminPage).toHaveURL(/\/module$/, { timeout: 20000 })
    expect(calls).toEqual([])
  } finally {
    await context.close()
  }
  const final = await observe<State>("state")
  expect(final.domain).toEqual(beforeDenial.domain)
  expect(final.receipts).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        method: "POST",
        path: publishPath,
        actor: writer.id,
        status: 200,
      }),
      expect.objectContaining({
        method: "GET",
        path: self,
        actor: owner.id,
        status: 200,
      }),
      expect.objectContaining({
        method: "GET",
        path: self + "/payslips/" + owner.slipId + "/download",
        actor: owner.id,
        status: 200,
      }),
      expect.objectContaining({
        method: "GET",
        path: self + "/payslips",
        actor: owner.id,
        status: 200,
      }),
      expect.objectContaining({
        method: "POST",
        path: self + "/requests",
        actor: owner.id,
        status: 201,
      }),
      expect.objectContaining({
        method: "GET",
        path: self + "/payslips/" + owner.slipId + "/download",
        actor: foreign.id,
        status: 404,
      }),
      expect.objectContaining({
        method: "GET",
        path: self + "/payslips/" + owner.slipId + "/download",
        actor: writer.id,
        status: 403,
      }),
    ]),
  )
  console.log(
    "PG045 actual rewrite " +
      JSON.stringify({
        payroll: { gross: "1050.50", deductions: "10.50", net: "1040.00" },
        pdf: {
          bytes: bytes.length,
          sha256: hash,
          storedSha256: snapshot.domain.slips[0].sha256,
        },
        publication: { id: owner.slipId, actor: writer.id, changed: 1 },
        concern: {
          id: created.id,
          actor: owner.id,
          employeeId: owner.employeeId,
          payslipId: owner.slipId,
        },
        receipts: final.receipts,
      }),
  )
})
