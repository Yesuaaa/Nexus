import { expect, test, type Page } from "@playwright/test"
const directory = "/api/payroll/disbursements"
const period = "PG035-Synthetic-Period"
type Receipt = {
  path: string
  method: string
  actor: string
  status: number
  body: unknown
}
type State = {
  runs: unknown[]
  calculations: unknown[]
  approvals: unknown[]
  obligations: unknown[]
  payslips: unknown[]
  observations: unknown[]
  batches: {
    id: string
    calculationId: string
    createdBy: string
    status: string
  }[]
  items: {
    id: string
    batchId: string
    payrollItemId: string
    amount: string
  }[]
  destinations: {
    itemId: string
    kind: string
    createdBy: string
    lastFour: string
  }[]
  attempts: {
    itemId: string
    idempotencyKey: string
    outcome: string
    createdBy: string
  }[]
  audit: {
    actorAccountId: string
    subjectId: string
    changes: { activity: string; batchId: string; calculationId: string }
  }[]
}
type Snapshot = {
  admin: string
  reader: string
  runId: string
  calculationId: string
  obligations: { id: string; employeeNameSnapshot: string; netAmount: string }[]
  receipts: Receipt[]
  state: State
}
type Session = { token: string; refreshToken: string }

async function write(
  page: Page,
  origin: string,
  path: string,
  action: () => Promise<void>,
) {
  const response = page.waitForResponse(
    (r) => r.request().method() === "POST" && r.url() === origin + path,
  )
  await action()
  return response
}

test("PG-035-F007-A002-T027 actual disbursement rewrite and isolated persistence", async ({
  page,
  request,
  baseURL,
}, info) => {
  expect(baseURL).toBe("http://127.0.0.1:5345")
  const origin = baseURL!
  const key = process.env.PG035_BROWSER_KEY ?? ""
  expect(key).toMatch(/^[a-f0-9]{32}$/)
  const fixture = "http://127.0.0.1:5346/__pg035"
  const inspection = { headers: { "x-pg035-key": key } }
  const snap = async () =>
    (await (await request.get(fixture, inspection)).json()) as Snapshot
  const session = async (role: string) =>
    (await (
      await request.get(fixture + "/session/" + role, inspection)
    ).json()) as Session
  const before = await snap()
  const denied = await request.post(directory, {
    headers: { authorization: "Bearer " + (await session("reader")).token },
    data: { runId: before.runId },
  })
  const deniedState = await snap()
  expect.soft(denied.status()).toBe(403)
  expect.soft(await denied.json()).toEqual({
    error: "Insufficient permissions",
    location: expect.stringMatching(
      /^apps\/api\/src\/features\/auth\/auth\.middleware\.js:\d+:\d+$/,
    ),
  })
  expect.soft(deniedState.state).toEqual(before.state)
  await page.addInitScript(
    (value: Session) => {
      sessionStorage.setItem("nexus.auth.token", value.token)
      sessionStorage.setItem("nexus.auth.refreshToken", value.refreshToken)
    },
    await session("admin"),
  )
  const browserResponses: string[] = []
  page.on("response", (r) => {
    const u = new URL(r.url())
    if (
      u.origin === origin &&
      (u.pathname.startsWith(directory) ||
        u.pathname.endsWith("/reconciliation"))
    )
      browserResponses.push(r.request().method() + " " + u.pathname)
  })
  await page.goto("/module/payroll/disbursements")
  await page.getByRole("button", { name: "Prepare batch", exact: true }).click()
  const prepare = page.getByRole("dialog", {
    name: "Prepare Disbursement Batch",
  })
  await prepare.getByRole("combobox", { name: "Approved payroll run" }).click()
  await page.getByRole("option", { name: period, exact: true }).click()
  const created = await write(page, origin, directory, () =>
    prepare.getByRole("button", { name: "Prepare batch", exact: true }).click(),
  )
  expect.soft(created.status()).toBe(200)
  expect.soft(created.request().postDataJSON()).toEqual({ runId: before.runId })
  const batch = (await created.json()) as {
    id: string
    totalNet: string
    proposedAmount: string
  }
  expect.soft([batch.totalNet, batch.proposedAmount]).toEqual(["18.05", "0.00"])
  const afterPrepare = await snap()
  const item = afterPrepare.state.items.find(
    (row) => row.payrollItemId === before.obligations[0]!.id,
  )!
  const detail = directory + "/" + batch.id
  const payout = detail + "/items/" + item.id
  const assertion = page.waitForResponse(
    (r) =>
      r.request().method() === "GET" && new URL(r.url()).pathname === detail,
  )
  await page
    .getByRole("button", {
      name: "View disbursement batch " + period,
      exact: true,
    })
    .click()
  const detailResponse = await assertion
  const shape = (await detailResponse.json()) as {
    simulatorEnabled: boolean
    provider: { enabled: boolean }
  }
  expect
    .soft([shape.simulatorEnabled, shape.provider.enabled])
    .toEqual([true, false])
  const panel = page.getByRole("dialog", { name: "Disbursement Details" })
  await panel.getByRole("tab", { name: "Employee payouts" }).click()
  const actions = panel.getByRole("button", {
    name: "Actions for Synthetic First Payee",
  })
  await actions.click()
  await page
    .getByRole("menuitem", { name: "Configure test destination" })
    .click()
  const destination = await write(page, origin, payout + "/destination", () =>
    page
      .getByRole("dialog", { name: "Configure test destination" })
      .getByRole("button", { name: "Save destination" })
      .click(),
  )
  expect
    .soft([destination.status(), destination.request().postDataJSON()])
    .toEqual([200, { kind: "TEST_BANK" }])
  await expect(panel.getByText(/Test bank •••• \d{4}/)).toBeVisible()
  await actions.click()
  const simulation = await write(
    page,
    origin,
    payout + "/simulate",
    async () => {
      await page.getByRole("menuitem", { name: "Simulate success" }).click()
      const confirmation = page.getByRole("dialog", {
        name: "Record sandbox simulation?",
      })
      await confirmation
        .getByRole("button", { name: "Record simulation" })
        .click()
    },
  )
  const payload = simulation.request().postDataJSON() as {
    outcome: string
    idempotencyKey: string
  }
  expect.soft(simulation.status()).toBe(200)
  expect.soft(payload).toEqual({
    outcome: "SUCCEEDED",
    idempotencyKey: expect.stringMatching(/^[\da-f-]{36}$/i),
  })
  await expect(
    page.getByText("Simulation recorded", { exact: true }),
  ).toBeVisible()
  const after = await snap()
  expect.soft(after.state.batches).toEqual([
    expect.objectContaining({
      id: batch.id,
      calculationId: before.calculationId,
      createdBy: before.admin,
      status: "DRAFT",
    }),
  ])
  expect
    .soft(
      after.state.items
        .map(({ batchId, payrollItemId, amount }) => [
          batchId,
          payrollItemId,
          Number(amount),
        ])
        .sort(),
    )
    .toEqual(
      before.obligations
        .map(({ id, netAmount }) => [batch.id, id, Number(netAmount)])
        .sort(),
    )
  expect.soft(after.state.destinations).toEqual([
    expect.objectContaining({
      itemId: item.id,
      kind: "TEST_BANK",
      createdBy: before.admin,
      lastFour: expect.stringMatching(/^\d{4}$/),
    }),
  ])
  expect.soft(after.state.attempts).toEqual([
    expect.objectContaining({
      itemId: item.id,
      ...payload,
      createdBy: before.admin,
    }),
  ])
  expect
    .soft(
      after.state.audit
        .map(({ actorAccountId, subjectId, changes }) => [
          actorAccountId,
          subjectId,
          changes,
        ])
        .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
    )
    .toEqual(
      [
        "DISBURSEMENT_PREPARED",
        "DISBURSEMENT_SIMULATED",
        "DISBURSEMENT_TEST_DESTINATION",
      ].map((activity) => [
        before.admin,
        before.runId,
        { activity, calculationId: before.calculationId, batchId: batch.id },
      ]),
    )
  for (const key of [
    "runs",
    "calculations",
    "approvals",
    "obligations",
    "payslips",
    "observations",
  ] as const)
    expect.soft(after.state[key]).toEqual(before.state[key])
  const reconciliation = "/api/payroll/runs/" + before.runId + "/reconciliation"
  const response = page.waitForResponse(
    (r) =>
      r.request().method() === "GET" &&
      new URL(r.url()).pathname === reconciliation,
  )
  await page.goto(
    "/module/payroll/reconciliation?run=" + encodeURIComponent(before.runId),
  )
  await expect(
    page.getByRole("heading", { name: "Reconciliation", exact: true }),
  ).toBeVisible()
  const totals = await response
  expect.soft(totals.status()).toBe(200)
  expect
    .soft((await totals.json()).amounts)
    .toMatchObject({ realPaid: "0.00", simulatedConfirmed: "18.05" })
  const actual = (await snap()).receipts
  for (const [path, method, actor, status, body] of [
    [directory, "POST", before.reader, 403, { runId: before.runId }],
    [directory, "GET", before.admin, 200, null],
    [detail, "GET", before.admin, 200, null],
    [directory, "POST", before.admin, 200, { runId: before.runId }],
    [payout + "/destination", "POST", before.admin, 200, { kind: "TEST_BANK" }],
    [payout + "/simulate", "POST", before.admin, 200, payload],
    [reconciliation, "GET", before.admin, 200, null],
  ] as const)
    expect.soft(actual).toContainEqual({ path, method, actor, status, body })
  for (const entry of [
    "GET " + directory,
    "GET " + detail,
    "POST " + directory,
    "POST " + payout + "/destination",
    "POST " + payout + "/simulate",
    "GET " + reconciliation,
  ])
    expect.soft(browserResponses).toContain(entry)
  await info.attach("PG-035 redacted receipt boundaries", {
    body: JSON.stringify(
      actual.map(({ path, method, actor, status }) => ({
        path,
        method,
        actor,
        status,
      })),
    ),
    contentType: "application/json",
  })
})
