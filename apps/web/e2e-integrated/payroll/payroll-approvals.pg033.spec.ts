import { expect, test } from "@playwright/test"

type Session = { token: string; refreshToken: string }
type Run = { id: string; status: string; updatedAt: string }
type Event = {
  calculationId: string
  action: string
  actorId: string
  reason: string | null
}
type Audit = {
  subjectId: string
  action: string
  actorAccountId: string
  actorRoleAtTime: string
  changes: unknown
}
type Snapshot = {
  plan: { id: string; revision: { id: string }; cutoff: string }
  reviewer: string
  reader: string
  receipts: {
    path: string
    actor: string | null
    query: string
    revision: string | null
    status: number
  }[]
  state: {
    runs: Run[]
    events: Event[]
    audit: Audit[]
    calculations: unknown
    items: unknown
    components: unknown
    payslips: unknown
    batches: unknown
    transfers: unknown
  }
}

test("PG-033-F007-A002-T020 real rewrite and scoped approval", async ({
  page,
  request,
  baseURL,
}, info) => {
  const upstream = "http://127.0.0.1:5334/__pg033"
  const key = process.env.PG033_BROWSER_KEY ?? ""
  expect(key).toMatch(/^[a-f0-9]{32}$/)
  const options = { headers: { "x-pg033-key": key } }
  const snapshot = async () =>
    (await (await request.get(upstream, options)).json()) as Snapshot
  const session = async (role: "reviewer" | "reader") =>
    (await (
      await request.get(upstream + "/session/" + role, options)
    ).json()) as Session
  const before = await snapshot()
  const { id, revision, cutoff } = before.plan
  const runPath = "/api/payroll/runs/" + id
  const reviewer = await session("reviewer")
  await page.addInitScript((pair: Session) => {
    sessionStorage.setItem("nexus.auth.token", pair.token)
    sessionStorage.setItem("nexus.auth.refreshToken", pair.refreshToken)
  }, reviewer)

  const queue = page.waitForResponse(
    (response) => new URL(response.url()).pathname === "/api/payroll/approvals",
    { timeout: 15_000 },
  )
  await page.goto("/module/payroll/approvals")
  expect((await queue).status()).toBe(200)
  const detailResult = page.waitForResponse(
    (response) => response.url() === baseURL + runPath,
  )
  const itemResult = page.waitForResponse(
    (response) => new URL(response.url()).pathname === runPath + "/items",
  )
  await page
    .getByRole("button", { name: "View payroll approval for " + cutoff })
    .click()
  expect((await detailResult).status()).toBe(200)
  const panel = page
    .getByRole("dialog")
    .filter({ has: page.getByRole("heading", { name: "Approval Details" }) })
  await expect(
    panel.getByText("₱41,500.00", { exact: true }).first(),
  ).toBeVisible()
  await panel.getByRole("tab", { name: "Employees" }).click()
  expect((await itemResult).status()).toBe(200)
  await expect(panel.getByText("PG033-EMP-001", { exact: true })).toBeVisible()
  const denied = await request.post(runPath + "/approve", {
    headers: { authorization: "Bearer " + (await session("reader")).token },
    data: { calculationId: revision.id },
  })
  const afterDenial = await snapshot()
  expect.soft(denied.status()).toBe(403)
  expect
    .soft(await denied.json())
    .toEqual({ error: "Insufficient permissions" })
  expect.soft(afterDenial.state).toEqual(before.state)

  await panel.getByRole("tab", { name: "Approval" }).click()
  await panel.getByRole("button", { name: "Approve", exact: true }).click()
  const decision = page.waitForResponse(
    (response) =>
      response.url() === baseURL + runPath + "/approve" &&
      response.request().method() === "POST",
  )
  await page
    .getByRole("dialog")
    .last()
    .getByRole("button", { name: "Approve", exact: true })
    .click()
  const response = await decision
  const after = await snapshot()
  await info.attach("owned Express receipts and projections", {
    body: JSON.stringify({
      origin: baseURL,
      receipts: after.receipts,
      provider: "owned PGlite",
    }),
    contentType: "application/json",
  })
  expect.soft(response.status()).toBe(200)
  expect.soft(await response.json()).toMatchObject({
    id,
    status: "APPROVED",
    latestCalculation: { id: revision.id, netTotal: "41500.00" },
  })
  expect.soft(after.receipts).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        path: "GET /api/payroll/approvals",
        actor: before.reviewer,
        status: 200,
      }),
      expect.objectContaining({
        path: "GET " + runPath,
        actor: before.reviewer,
        status: 200,
      }),
      expect.objectContaining({
        path: "GET " + runPath + "/items",
        actor: before.reviewer,
        status: 200,
        query: expect.stringContaining("calculationId=" + revision.id),
      }),
      expect.objectContaining({
        path: "POST " + runPath + "/approve",
        actor: before.reader,
        status: 403,
      }),
      expect.objectContaining({
        path: "POST " + runPath + "/approve",
        actor: before.reviewer,
        status: 200,
        revision: revision.id,
      }),
    ]),
  )
  expect
    .soft(after.state.runs.find((row) => row.id === id)?.status)
    .toBe("APPROVED")
  expect
    .soft(after.state.runs.filter((row) => row.id !== id))
    .toEqual(before.state.runs.filter((row) => row.id !== id))
  const newEvents = after.state.events.filter(
    ({ action }) => action === "PAYROLL_APPROVED",
  )
  expect.soft(newEvents).toHaveLength(1)
  expect.soft(newEvents[0]).toMatchObject({
    calculationId: revision.id,
    actorId: before.reviewer,
    reason: null,
  })
  expect.soft(after.state.audit).toEqual([
    expect.objectContaining({
      subjectId: id,
      actorAccountId: before.reviewer,
      actorRoleAtTime: "ADMIN",
      action: "PAYROLL_APPROVED",
      changes: { calculationId: revision.id },
    }),
  ])
  for (const field of [
    "calculations",
    "items",
    "components",
    "payslips",
    "batches",
    "transfers",
  ] as const)
    expect.soft(after.state[field]).toEqual(before.state[field])
  await expect(
    page.getByText("Payroll approved", { exact: true }),
  ).toBeVisible()
  await expect(
    panel.getByText("Revision 1 Approved", { exact: true }),
  ).toBeVisible()
})

test("records and reverses a verified agency remittance through the real backend", async ({
  page,
  request,
}) => {
  const upstream = "http://127.0.0.1:5334/__pg033"
  const options = {
    headers: { "x-pg033-key": process.env.PG033_BROWSER_KEY ?? "" },
  }
  const seeded = await request.post(upstream + "/remittance-fixture", options)
  expect(seeded.ok()).toBeTruthy()
  const { runId, obligationId } = await seeded.json()
  const reviewer = (await (
    await request.get(upstream + "/session/reviewer", options)
  ).json()) as Session
  await page.addInitScript((pair: Session) => {
    sessionStorage.setItem("nexus.auth.token", pair.token)
    sessionStorage.setItem("nexus.auth.refreshToken", pair.refreshToken)
  }, reviewer)
  await page.goto("/module/payroll/reconciliation?run=" + runId)
  await page.getByRole("button", { name: "Open payroll remittances" }).click()
  await page.getByRole("combobox", { name: "Remittance obligation" }).click()
  await page.getByRole("option", { name: "SSS", exact: true }).click()
  await expect(
    page.getByText("₱4,155.00", { exact: true }).first(),
  ).toBeVisible()

  const submit = async (button: string, reference: string) => {
    await page.getByLabel("Evidence date").fill("2026-12-01")
    await page.getByLabel("Evidence reference").fill(reference)
    await page.getByLabel("Supporting evidence").fill("Synthetic SSS receipt")
    await page
      .getByLabel("Verification reason")
      .fill("Verified synthetic transaction")
    await page
      .getByRole("checkbox", {
        name: "I verified this evidence against the actual transaction.",
      })
      .check()
    const [response] = await Promise.all([
      page.waitForResponse(
        (response) =>
          response.url().endsWith("/reconciliation/remittances") &&
          response.request().method() === "POST",
      ),
      page.getByRole("button", { name: button, exact: true }).click(),
    ])
    expect(response.ok()).toBeTruthy()
    expect(response.request().postDataJSON()).toMatchObject({
      obligationId,
      reference,
    })
    return response.json()
  }

  await page.getByRole("button", { name: "Record agency remittance" }).click()
  await page.getByLabel("Evidence amount").fill("1000")
  const recorded = await submit("Record evidence", "integrated-sss-remittance")
  await expect(page.getByText("₱3,155.00", { exact: true })).toBeVisible()
  await page
    .getByRole("button", { name: "Reverse remittance", exact: true })
    .click()
  await submit("Confirm reversal", "integrated-sss-reversal")
  await expect(
    page.getByText(/Reversal.*integrated-sss-reversal/),
  ).toBeVisible()
  await expect(
    page.getByText("₱4,155.00", { exact: true }).first(),
  ).toBeVisible()
  expect(recorded.id).toBeTruthy()
  await page.goto("/module/payroll/reconciliation?run=" + runId)
  await page.getByRole("button", { name: "Open transition review" }).click()
  await page.getByRole("checkbox", { name: "Approved payroll settlement" }).check()
  await page.getByRole("combobox", { name: "Employee breakdown" }).click()
  await page.getByRole("option").filter({ hasNotText: "Select an employee" }).first().click()
  await page.getByLabel("Amount (PHP)").fill("100.00")
  await page.getByLabel("Payment or reversal date").fill("2026-12-01")
  await page.getByLabel("External reference").fill("integrated-payroll-settlement")
  await page.getByLabel("Supporting evidence").fill("Synthetic verified transfer")
  await page.getByLabel("Verification reason").fill("Verified synthetic payment")
  await page.getByRole("checkbox", { name: /I reviewed the evidence/ }).check()
  const salaryPayment = page.waitForResponse((response) =>
    response.url().endsWith("/reconciliation/verified-settlements") &&
    response.request().method() === "POST",
  )
  await page.getByRole("button", { name: "Record verified payment" }).click()
  expect((await salaryPayment).status()).toBe(201)
})

test("records fixed bonus evidence from a production Payroll Run", async ({
  page,
  request,
}) => {
  const upstream = "http://127.0.0.1:5334/__pg033"
  const options = {
    headers: { "x-pg033-key": process.env.PG033_BROWSER_KEY ?? "" },
  }
  const fixture = await request.post(upstream + "/benefit-fixture", options)
  expect(fixture.ok()).toBeTruthy()
  const { runId, cutoff } = await fixture.json()
  const reviewer = (await (
    await request.get(upstream + "/session/reviewer", options)
  ).json()) as Session
  await page.addInitScript((pair: Session) => {
    sessionStorage.setItem("nexus.auth.token", pair.token)
    sessionStorage.setItem("nexus.auth.refreshToken", pair.refreshToken)
  }, reviewer)
  await page.goto("/module/payroll/runs")
  await page.getByRole("button", { name: `View ${cutoff} payroll run` }).click()
  await page.getByRole("tab", { name: "Employees" }).click()
  await page
    .getByRole("button", { name: /^View .* calculation$/ })
    .first()
    .click()
  await page.getByRole("button", { name: "Record benefit evidence" }).click()
  await page.getByRole("combobox", { name: "Earning classification" }).click()
  await page.getByRole("option", { name: "Fixed one-time bonus" }).click()
  await page
    .getByLabel("Installment or award reference")
    .fill("CHROMIUM-SYNTHETIC-AWARD")
  await page.getByLabel("Bonus amount (PHP)").fill("1000")
  await page
    .getByLabel("Supporting evidence")
    .fill("Synthetic approved Christmas bonus memo")
  for (const agency of ["SSS", "PhilHealth", "Pag-IBIG"]) {
    await page
      .getByLabel(agency + " treatment evidence")
      .fill("Synthetic agency basis reference")
  }
  const response = page.waitForResponse(
    (result) =>
      result.url().includes(`/runs/${runId}/benefits/`) &&
      result.request().method() === "POST",
  )
  await page.getByRole("button", { name: "Save evidence" }).click()
  expect((await response).status()).toBe(201)
  await expect(
    page.getByRole("status").filter({ hasText: "Evidence recorded" }),
  ).toBeVisible()
})

test("creates a separate December benefit release through the real API", async ({ page, request }) => {
  const now = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila", dateStyle: "short" }).format(new Date())
  test.skip(!now.startsWith("2026-12"), "The verified tax configuration and release fixture are for December 2026")
  const options = { headers: { "x-pg033-key": process.env.PG033_BROWSER_KEY ?? "" } }
  const reviewer = await (await request.get("http://127.0.0.1:5334/__pg033/session/reviewer", options)).json() as Session
  await page.addInitScript((pair: Session) => {
    sessionStorage.setItem("nexus.auth.token", pair.token)
    sessionStorage.setItem("nexus.auth.refreshToken", pair.refreshToken)
  }, reviewer)
  await page.goto("/module/payroll/runs")
  await page.getByRole("button", { name: "December benefit release", exact: true }).click()
  await page.getByLabel("Verified December earnings through").fill("2026-12-01")
  const created = page.waitForResponse((result) => result.url().endsWith("/runs/december-benefit-release") && result.request().method() === "POST")
  await page.getByRole("button", { name: "Create benefit release" }).click()
  const result = await created
  expect(result.status()).toBe(201)
  expect((await result.json()).period.isBenefitRelease).toBe(true)
  await page.getByRole("tab", { name: "Employees" }).click()
  await expect(page.getByLabel("Find an employee")).toBeVisible()
})

test("records verified separation evidence in regular Payroll Runs", async ({
  page,
  request,
}) => {
  const upstream = "http://127.0.0.1:5334/__pg033"
  const options = {
    headers: { "x-pg033-key": process.env.PG033_BROWSER_KEY ?? "" },
  }
  const fixture = await request.post(upstream + "/final-pay-fixture", options)
  expect(fixture.ok()).toBeTruthy()
  const { runId, cutoff } = await fixture.json()
  const reviewer = (await (
    await request.get(upstream + "/session/reviewer", options)
  ).json()) as Session
  await page.addInitScript((pair: Session) => {
    sessionStorage.setItem("nexus.auth.token", pair.token)
    sessionStorage.setItem("nexus.auth.refreshToken", pair.refreshToken)
  }, reviewer)
  await page.goto("/module/payroll/runs")
  await page.getByRole("button", { name: `View ${cutoff} payroll run` }).click()
  await page.getByRole("tab", { name: "Employees" }).click()
  await page
    .getByRole("button", { name: /^View .* calculation$/ })
    .first()
    .click()
  await page.getByRole("button", { name: "Record final pay evidence" }).click()
  await page
    .getByRole("combobox", { name: "Verified separation period" })
    .click()
  await page.getByRole("option").first().click()
  await page.getByLabel("Verified complete service months").fill("12")
  await page
    .getByLabel("Separation and service evidence")
    .fill("Verified synthetic resignation")
  await page
    .getByLabel("SSS, PhilHealth and Pag-IBIG treatment evidence")
    .fill("Synthetic certified contribution bases")
  await page
    .getByLabel(/13th month ineligibility evidence/)
    .fill("Reviewer verified this fixture is not eligible for 13th month pay.")
  const response = page.waitForResponse(
    (result) =>
      result.url().includes(`/runs/${runId}/final-pay/`) &&
      result.request().method() === "POST",
  )
  await page.getByRole("button", { name: "Save final pay evidence" }).click()
  expect((await response).status()).toBe(201)
  await expect(
    page.getByRole("status").filter({ hasText: /Final pay evidence saved/ }),
  ).toBeVisible()
})
