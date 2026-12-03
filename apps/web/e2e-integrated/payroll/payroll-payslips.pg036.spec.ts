import { createHash } from "node:crypto"
import {
  expect,
  test,
  type APIRequestContext,
  type Page,
} from "@playwright/test"

type Receipt = {
  path: string
  method: string
  status: number
  actor: string
  hasBody: boolean
}
type Slip = {
  id: string
  itemId: string
  reference: string
  generatedAt: string
  generatedBy: string
  publishedAt: string | null
  publishedBy: string | null
  sha256: string
}
type Snapshot = {
  run: string
  revision: string
  items: string[]
  writer: string
  reader: string
  receipts: Receipt[]
  state: {
    slips: Slip[]
    upstream: unknown
    concerns: unknown
    messages: unknown
    audit: {
      subjectId: string
      actorAccountId: string
      changes: { activity: string; calculationId: string }
    }[]
  }
}
const assets = "/api/payroll"
const fixture = "http://127.0.0.1:5366/__pg036"
const route = "/module/payroll/payslips"
const headers = { "x-pg036-key": process.env.PG036_BROWSER_KEY ?? "" }
async function position(request: APIRequestContext) {
  const response = await request.get(fixture, { headers })
  expect(response.status()).toBe(200)
  return (await response.json()) as Snapshot
}
async function session(page: Page, actor: "writer" | "reader") {
  const response = await page.request.get(fixture + "/session/" + actor, {
    headers,
  })
  expect(response.status()).toBe(200)
  const session = (await response.json()) as {
    token: string
    refreshToken: string
  }
  await page.addInitScript((value) => {
    sessionStorage.setItem("nexus.auth.token", value.token)
    sessionStorage.setItem("nexus.auth.refreshToken", value.refreshToken)
  }, session)
  return session.token
}

function readThroughBrowser(
  page: Page,
  token: string,
  path: string,
  method = "GET",
) {
  return page.evaluate(
    async ({ path, token, method }) => {
      const response = await fetch(path, {
        method,
        headers: { Authorization: "Bearer " + token },
      })
      const type = response.headers.get("content-type")
      return {
        status: response.status,
        type,
        disposition: response.headers.get("content-disposition"),
        cache: response.headers.get("cache-control"),
        nosniff: response.headers.get("x-content-type-options"),
        value:
          type === "application/pdf"
            ? Array.from(new Uint8Array(await response.arrayBuffer()))
            : ((await response.json()) as unknown),
      }
    },
    { token, path, method },
  )
}

test("PG-036-F008-A001-T033 reaches Express through actual Next rewrite for document lifecycle and denial", async ({
  page,
  browser,
}) => {
  const entry = await position(page.request)
  const auth = await session(page, "writer")
  await page.goto(route)
  await expect(
    page.getByRole("heading", { name: "Payslips & Payroll History" }),
  ).toBeVisible()
  const tabs = page.getByRole("group", { name: "Payroll history sections" })
  await expect(
    page.getByText("No payslips available.", { exact: true }),
  ).toBeVisible()
  await tabs.getByRole("button", { name: "Approved Runs" }).click()
  await page
    .getByRole("button", {
      name: "View approved run details for PG036 Rewrite Window",
    })
    .click()
  const detail = page.getByRole("dialog", { name: "Payslip Details" })
  await detail.getByRole("tab", { name: "Employees" }).click()
  await expect(
    detail.getByText("Synthetic Jo Payroll", { exact: true }),
  ).toBeVisible()
  await expect(
    detail.getByText("Synthetic Lee Payroll", { exact: true }),
  ).toBeVisible()
  await detail
    .getByRole("button", { name: "Generate payslips", exact: true })
    .click()
  const generatedResponse = page.waitForResponse(
    (r) =>
      r.url().endsWith("/generate-payslips") && r.request().method() === "POST",
  )
  await page
    .getByRole("dialog", { name: "Generate payslips?" })
    .getByRole("button", { name: "Generate", exact: true })
    .click()
  const generated = await generatedResponse
  const afterGenerate = await position(page.request)
  const first = afterGenerate.state.slips.find(
    (slip) => slip.itemId === entry.items[0],
  )!
  const generateBody: unknown = await generated.json()
  expect(generated.status()).toBe(200)
  expect(generateBody).toEqual({ total: 2, changed: 2 })
  expect(afterGenerate.state.slips).toHaveLength(2)
  expect(afterGenerate.state.slips.map((s) => s.itemId).sort()).toEqual(
    entry.items.slice().sort(),
  )
  expect(
    afterGenerate.state.slips.every(
      (s) =>
        s.generatedBy === entry.writer &&
        s.publishedAt === null &&
        Number.isFinite(Date.parse(s.generatedAt)),
    ),
  ).toBe(true)
  await detail
    .getByRole("button", { name: "Review payslip for Synthetic Jo Payroll" })
    .click()
  await expect(
    page.getByTitle("Payslip preview for Synthetic Jo Payroll"),
  ).toHaveAttribute("src", /^blob:/)
  const regenerationResponse = page.waitForResponse(
    (r) => r.url().endsWith("/regenerate") && r.request().method() === "POST",
  )
  await detail.getByRole("button", { name: "Regenerate PDF" }).click()
  const regeneratedTransport = await regenerationResponse
  const afterRegen = await position(page.request)
  const regenerated = afterRegen.state.slips.find((s) => s.id === first.id)!
  expect(regeneratedTransport.status()).toBe(200)
  expect(await regeneratedTransport.json()).toEqual({
    id: regenerated.id,
    reference: regenerated.reference,
    generatedAt: regenerated.generatedAt,
  })
  expect([
    regenerated.id,
    regenerated.reference,
    regenerated.itemId,
    regenerated.generatedBy,
  ]).toEqual([first.id, first.reference, first.itemId, entry.writer])
  expect(Date.parse(regenerated.generatedAt)).toBeGreaterThanOrEqual(
    Date.parse(first.generatedAt),
  )
  expect(afterRegen.state.slips.find((s) => s.id !== first.id)).toEqual(
    afterGenerate.state.slips.find((s) => s.id !== first.id),
  )

  const reader = await browser.newContext()
  try {
    const readerPage = await reader.newPage()
    const readOnly = await session(readerPage, "reader")
    await readerPage.goto(process.env.PG036_NEXT_ORIGIN + route)
    await expect(
      readerPage.getByText("Read only", { exact: true }),
    ).toBeVisible()
    const beforeDenial = await position(page.request)
    const denied = await readThroughBrowser(
      readerPage,
      readOnly,
      assets + "/payslips/" + first.id + "/regenerate",
      "POST",
    )
    expect((await position(page.request)).state).toEqual(beforeDenial.state)
    expect([denied.status, denied.value]).toEqual([
      403,
      { error: "Insufficient permissions" },
    ])
  } finally {
    await reader.close()
  }

  await detail.getByRole("button", { name: /Back/i }).click()
  await detail
    .getByRole("button", { name: "Publish payslips", exact: true })
    .click()
  const publication = page.waitForResponse(
    (r) =>
      r.url().endsWith("/publish-payslips") && r.request().method() === "POST",
  )
  await page
    .getByRole("dialog", { name: "Publish payslips?" })
    .getByRole("button", { name: "Publish", exact: true })
    .click()
  const published = await publication
  const last = await position(page.request)
  expect(published.status()).toBe(200)
  expect(await published.json()).toEqual({ total: 2, changed: 2 })
  expect(last.state.upstream).toEqual(entry.state.upstream)
  expect(last.state.concerns).toEqual(entry.state.concerns)
  expect(last.state.messages).toEqual(entry.state.messages)
  expect(
    last.state.slips.every(
      (s) =>
        s.publishedBy === entry.writer &&
        s.publishedAt &&
        Number.isFinite(Date.parse(s.publishedAt)),
    ),
  ).toBe(true)
  const immutable = ({
    id,
    itemId,
    reference,
    generatedAt,
    generatedBy,
    sha256,
  }: Slip) => ({ id, itemId, reference, generatedAt, generatedBy, sha256 })
  expect(last.state.slips.map(immutable)).toEqual(
    afterRegen.state.slips.map(immutable),
  )
  expect(
    last.state.audit
      .filter((a) => a.subjectId === entry.run)
      .map((a) => [
        a.actorAccountId,
        a.changes.activity,
        a.changes.calculationId,
      ])
      .sort(),
  ).toEqual(
    ["GENERATED", "PUBLISHED", "REGENERATED"].map((activity) => [
      entry.writer,
      activity,
      entry.revision,
    ]),
  )

  const deliveryPath = assets + "/payslips/" + first.id
  const deliveries = []
  for (const suffix of ["/preview", "/download"])
    deliveries.push(await readThroughBrowser(page, auth, deliveryPath + suffix))
  const finished = await position(page.request)
  expect(finished.state).toEqual(last.state)
  for (const [i, result] of deliveries.entries()) {
    const bytes = Buffer.from(result.value as number[])
    expect(bytes.subarray(0, 5).toString()).toBe("%PDF-")
    expect(createHash("sha256").update(bytes).digest("hex")).toBe(
      regenerated.sha256,
    )
    expect([result.status, result.type, result.cache, result.nosniff]).toEqual([
      200,
      "application/pdf",
      "private, no-store",
      "nosniff",
    ])
    expect(result.disposition).toMatch(
      i === 0 ? /^inline; filename=/ : /^attachment; filename=/,
    )
    expect(result.disposition).toContain(first.reference + ".pdf")
  }
  const seen = finished.receipts
  for (const path of [
    assets + "/payslips",
    assets + "/runs",
    assets + "/runs/" + entry.run + "/items",
    deliveryPath + "/preview",
    deliveryPath + "/download",
  ]) {
    expect(seen).toContainEqual({
      path,
      method: "GET",
      status: 200,
      actor: entry.writer,
      hasBody: false,
    })
  }
  for (const path of [
    assets + "/runs/" + entry.run + "/generate-payslips",
    deliveryPath + "/regenerate",
    assets + "/runs/" + entry.run + "/publish-payslips",
  ]) {
    expect(seen).toContainEqual({
      path,
      method: "POST",
      status: 200,
      actor: entry.writer,
      hasBody: false,
    })
  }
  expect(seen).toContainEqual({
    path: deliveryPath + "/regenerate",
    method: "POST",
    status: 403,
    actor: entry.reader,
    hasBody: false,
  })
})
