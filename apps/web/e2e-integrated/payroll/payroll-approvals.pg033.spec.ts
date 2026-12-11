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
    panel
      .getByRole("region", { name: "Approval history" })
      .getByText("Approved", { exact: true }),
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
  await page.getByRole("button", { name: "Payroll tools" }).click()
  await page.getByRole("menuitem", { name: "Payroll remittances" }).click()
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
  await page.getByRole("button", { name: "Payroll tools" }).click()
  await page.getByRole("menuitem", { name: "Transition review" }).click()
  await page
    .getByRole("checkbox", { name: "Approved payroll settlement" })
    .check()
  await page.getByRole("combobox", { name: "Employee breakdown" }).click()
  await page
    .getByRole("option")
    .filter({ hasNotText: "Select an employee" })
    .first()
    .click()
  await page.getByLabel("Amount (PHP)").fill("100.00")
  await page.getByLabel("Payment or reversal date").fill("2026-12-01")
  await page
    .getByLabel("External reference")
    .fill("integrated-payroll-settlement")
  await page
    .getByLabel("Supporting evidence")
    .fill("Synthetic verified transfer")
  await page
    .getByLabel("Verification reason")
    .fill("Verified synthetic payment")
  await page.getByRole("checkbox", { name: /I reviewed the evidence/ }).check()
  const salaryPayment = page.waitForResponse(
    (response) =>
      response.url().endsWith("/reconciliation/verified-settlements") &&
      response.request().method() === "POST",
  )
  await page.getByRole("button", { name: "Record verified payment" }).click()
  expect((await salaryPayment).status()).toBe(201)
})

test("verifies a saved earning and recalculates it once through the real API", async ({
  page,
  request,
}) => {
  const base = "http://127.0.0.1:5334"
  const upstream = base + "/__pg033"
  const options = {
    headers: { "x-pg033-key": process.env.PG033_BROWSER_KEY ?? "" },
  }
  const fixture = await request.post(
    upstream + "/saved-earning-fixture",
    options,
  )
  expect(fixture.ok()).toBeTruthy()
  const { runId, cutoff, employeeId } = await fixture.json()
  const reviewer = (await (
    await request.get(upstream + "/session/reviewer", options)
  ).json()) as Session
  const api = base + "/api/payroll"
  const headers = { Authorization: "Bearer " + reviewer.token }
  async function post(path: string, data: object) {
    const response = await request.post(api + path, { headers, data })
    expect(response.status(), await response.text()).toBe(201)
    return response.json()
  }
  const comp = "/compensation/" + employeeId
  await post(comp + "/employment-periods", {
    startDate: "2026-01-01",
    lastEmployedDate: null,
    reason: "Verified synthetic employment",
  })
  await post(comp + "/versions", {
    payType: "MONTHLY",
    baseRate: "27400.00",
    effectiveFrom: "2026-01-01",
    changeReason: "Synthetic salary",
    currency: "PHP",
    components: [],
  })
  await post(comp + "/statutory-bases", {
    month: "2026-11-01",
    sss: "27400.00",
    philhealth: "27400.00",
    pagibig: "27400.00",
    confirmedStandardPrivateEmployee: true,
    evidenceReference: "Synthetic bases",
  })
  await post("/runs/" + runId + "/withholding-inputs/" + employeeId, {
    payDate: "2026-11-30",
    confirmed: true,
    mode: "PERIODIC",
    wageStatus: "REGULAR",
    previousEmployer: null,
    classifications: [],
    openingBenefitExemption: "0.00",
    evidenceReference: "Synthetic tax evidence",
  })
  const benefitPath = "/runs/" + runId + "/benefits/" + employeeId
  const reference = "CHROMIUM-SYNTHETIC-AWARD"
  const saved = await post(benefitPath, {
    kind: "FIXED_BONUS",
    amount: "1000.00",
    reference,
  })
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
  await page.getByText("Verify a saved earning", { exact: true }).click()
  await page.getByRole("combobox", { name: "Saved earning" }).click()
  await page
    .getByRole("option", { name: /Fixed one-time bonus.*1[0,]00/ })
    .or(page.getByRole("option", { name: /Fixed one-time bonus/ }))
    .first()
    .click()
  await page.getByRole("combobox", { name: "Tax classification" }).click()
  await page
    .getByRole("option", { name: "Taxable supplementary compensation" })
    .click()
  await page
    .getByLabel("Supporting evidence")
    .fill("Synthetic approved award memo")
  for (const agency of ["SSS", "PhilHealth", "Pag-IBIG"]) {
    await page
      .getByLabel(agency + " treatment evidence")
      .fill("Synthetic agency basis reference")
  }
  await page
    .getByRole("checkbox", { name: /all three statutory bases/ })
    .check()
  const verification = page.waitForResponse(
    (response) =>
      response.url().endsWith(benefitPath) &&
      response.request().method() === "POST",
  )
  await page.getByRole("button", { name: "Save verification evidence" }).click()
  const verified = await verification
  expect(verified.status(), await verified.text()).toBe(201)
  expect(verified.request().postDataJSON()).toMatchObject({
    verifiesInputId: saved.id,
  })
  expect(await verified.json()).toMatchObject({ reference })
  await page.getByRole("button", { name: "Back to employees" }).click()
  await page.getByRole("tab", { name: "Summary" }).click()
  await page.getByRole("button", { name: "Recalculate", exact: true }).click()
  const calculation = page.waitForResponse(
    (response) =>
      response.url().endsWith("/runs/" + runId + "/calculate") &&
      response.request().method() === "POST",
  )
  await page
    .getByRole("dialog", { name: "Recalculate this draft run?" })
    .getByRole("button", { name: "Recalculate", exact: true })
    .click()
  const calculated = await calculation
  expect(calculated.ok(), await calculated.text()).toBeTruthy()
  const history = await request.get(api + benefitPath, { headers })
  expect(history.ok()).toBeTruthy()
  expect(
    (await history.json()).rows.map(
      (row: { reference: string; revision: number }) => [
        row.reference,
        row.revision,
      ],
    ),
  ).toEqual([
    [reference, 2],
    [reference, 1],
  ])
  const snapshot = (await (await request.get(upstream, options)).json()).state
  const revisions = snapshot.calculations.filter(
    (row: { runId: string }) => row.runId === runId,
  )
  const revision = revisions.at(-1)
  expect(
    revision.status,
    JSON.stringify(
      snapshot.items.filter(
        (row: { calculationId: string }) => row.calculationId === revision.id,
      ),
    ),
  ).toBe("COMPLETE")
  const item = snapshot.items.find(
    (row: { calculationId: string }) => row.calculationId === revision.id,
  )
  const awards = snapshot.components.filter(
    (row: { itemId: string; name: string }) =>
      row.itemId === item.id && row.name === "Fixed one-time bonus",
  )
  expect(awards).toHaveLength(1)
  expect(Number(awards[0].amount)).toBe(1000)
})
test("creates a separate December benefit release through the real API", async ({
  page,
  request,
}) => {
  const now = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    dateStyle: "short",
  }).format(new Date())
  test.skip(
    !now.startsWith("2026-12"),
    "The verified tax configuration and release fixture are for December 2026",
  )
  const options = {
    headers: { "x-pg033-key": process.env.PG033_BROWSER_KEY ?? "" },
  }
  const reviewer = (await (
    await request.get("http://127.0.0.1:5334/__pg033/session/reviewer", options)
  ).json()) as Session
  await page.addInitScript((pair: Session) => {
    sessionStorage.setItem("nexus.auth.token", pair.token)
    sessionStorage.setItem("nexus.auth.refreshToken", pair.refreshToken)
  }, reviewer)
  await page.goto("/module/payroll/runs")
  await page
    .getByRole("button", { name: "December benefit release", exact: true })
    .click()
  await page.getByLabel("Verified December earnings through").fill("2026-12-01")
  const created = page.waitForResponse(
    (result) =>
      result.url().endsWith("/runs/december-benefit-release") &&
      result.request().method() === "POST",
  )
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
test("Gate 3 remaining workflows through production Chromium", async ({
  page,
  request,
}, info) => {
  test.skip(
    process.env.PG033_FINAL_GATE !== "1",
    "Uses the owned Gate 3 clock and fixture",
  )
  test.setTimeout(150_000)
  const upstream = "http://127.0.0.1:5334/__pg033"
  const options = {
    headers: { "x-pg033-key": process.env.PG033_BROWSER_KEY ?? "" },
  }
  const fixture = async (name: string) => {
    const result = await request.post(`${upstream}/${name}`, options)
    expect(result.ok()).toBeTruthy()
    return result.json()
  }
  const initial = await fixture("final-gate-fixture")
  const { employeeId, novemberId } = initial
  let { author, reviewer } = initial
  await page.goto("/login")
  const call = async (
    path: string,
    body?: object,
    status = 200,
    token = author,
    method = body ? "POST" : "GET",
  ) => {
    const result = await page.evaluate(
      async ({ path, body, token, method }) => {
        const response = await fetch(`/api${path}`, {
          method,
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: body ? JSON.stringify(body) : undefined,
        })
        return { status: response.status, body: await response.json() }
      },
      { path, body, token, method },
    )
    expect(
      result.status,
      `${method} ${path} ${JSON.stringify(result.body)}`,
    ).toBe(status)
    return result.body
  }
  const payroll = (
    path: string,
    body?: object,
    status = 200,
    token = author,
    method?: string,
  ) => call(`/payroll${path}`, body, status, token, method)
  const approve = async (run: string, net?: string) => {
    await payroll(`${run}/calculate`, {})
    const detail = await payroll(run)
    const id = detail.latestCalculation.id
    if (net && detail.latestCalculation.netTotal !== net) {
      const items = await payroll(`${run}/items`)
      expect(detail.latestCalculation.netTotal, JSON.stringify(items)).toBe(net)
    }
    await payroll(`${run}/submit`, { calculationId: id })
    await payroll(`${run}/approve`, { calculationId: id }, 403)
    await payroll(`${run}/approve`, { calculationId: id }, 200, reviewer)
    return id
  }
  const comp = `/compensation/${employeeId}`
  try {
    await payroll(
      `${comp}/employment-periods`,
      {
        startDate: "2026-11-01",
        lastEmployedDate: null,
        reason: "Synthetic verified employment",
      },
      201,
    )
    await payroll(
      `${comp}/versions`,
      {
        payType: "MONTHLY",
        baseRate: "27400.00",
        effectiveFrom: "2026-11-01",
        changeReason: "Synthetic salary",
        currency: "PHP",
        components: [],
      },
      201,
    )
    await approve(`/runs/${novemberId}`)
    const releaseId = (
      await payroll(
        "/runs/december-benefit-release",
        { verifiedThrough: "2026-12-20" },
        201,
      )
    ).id
    const release = `/runs/${releaseId}`
    const evidence = {
      kind: "THIRTEENTH_MONTH",
      taxClass: "ANNUAL_BENEFIT",
      earningYear: 2026,
      reference: "G3-RELEASE",
      evidence: "Synthetic verified annual earnings",
      sssEvidence: "Verified unchanged",
      philHealthEvidence: "Verified unchanged",
      pagIbigEvidence: "Verified unchanged",
      unchangedStatutoryBases: true,
      rankAndFile: true,
      minimumServiceVerified: true,
      externalEarnings: "317000.00",
    }
    const tax = {
      confirmed: true,
      wageStatus: "REGULAR",
      previousEmployer: null,
      openingBenefitExemption: "0.00",
      classifications: [],
      evidenceReference: "Synthetic verified withholding evidence",
    }
    await payroll(
      `${release}/benefits/${employeeId}`,
      {
        ...evidence,
        decemberEarnedThrough: "2026-12-20",
        decemberEarnedAmount: "1200.00",
        decemberEarningsReference:
          "Synthetic dated earnings through December 20",
      },
      201,
    )
    await payroll(
      `${release}/withholding-inputs/${employeeId}`,
      { ...tax, payDate: "2026-12-24", mode: "PERIODIC" },
      201,
    )
    const calculationId = await approve(release, "28800.00")
    await payroll(
      `${release}/payment-schedule`,
      { calculationId, version: 0, expectedPaymentDate: "2026-12-24" },
      200,
      author,
      "PATCH",
    )
    const itemId = (await payroll(`${release}/items`)).rows[0].id
    const payment = {
      itemId,
      amount: "500.00",
      paymentDate: "2026-12-24",
      method: "BANK_TRANSFER",
      reference: "G3-PARTIAL",
      evidence: "Synthetic transfer receipt",
      reason: "Verified synthetic transfer",
      confirmedLive: true,
    }
    const checkBalances = async (outstanding: string) => {
      expect((await payroll(release)).paymentScheduleOutstanding).toBe(
        outstanding,
      )
      const report = await call(
        "/billing/reports/payroll/dashboard?from=2026-12-01&to=2026-12-31",
      )
      expect(
        report.rows.find((row: { id: string }) => row.id === releaseId)?.payroll
          .outstanding,
      ).toBe(outstanding)
      const cash = await call(
        "/billing/reports/cash-planning/dashboard?from=2026-12-24&to=2026-12-24&direction=Outflow",
      )
      expect(
        cash.chart.find((row: { label: string }) => row.label === "2026-12-24")
          ?.second ?? "0.00",
      ).toBe(outstanding)
    }
    await checkBalances("28800.00")
    const partial = await payroll(
      `${release}/reconciliation/verified-settlements`,
      payment,
      201,
      reviewer,
    )
    await checkBalances("28300.00")
    await payroll(
      `${release}/reconciliation/verified-settlements`,
      { ...payment, reference: "G3-REVERSE", reversesId: partial.id },
      201,
      reviewer,
    )
    await checkBalances("28800.00")
    await payroll(
      `${release}/reconciliation/verified-settlements`,
      { ...payment, reference: "G3-FULL", amount: "28800.00" },
      201,
      reviewer,
    )
    await checkBalances("0.00")

    const close = await fixture("final-gate-december-close")
    ;({ author, reviewer } = close)
    const { delivery } = close
    const regular = `/runs/${close.runId}`
    await payroll(
      `${comp}/statutory-bases`,
      {
        month: "2026-12-01",
        sss: "27400.00",
        philhealth: "27400.00",
        pagibig: "27400.00",
        confirmedStandardPrivateEmployee: true,
        evidenceReference: "Synthetic December bases",
      },
      201,
    )
    await payroll(
      `${regular}/benefits/${employeeId}`,
      { ...evidence, reference: "G3-LINKED-ADJUSTMENT" },
      201,
    )
    await payroll(
      `${regular}/withholding-inputs/${employeeId}`,
      {
        ...tax,
        payDate: "2026-12-31",
        mode: "YEAR_END",
        yearEnd: {
          taxable: "280000.00",
          withheld: "0.00",
          reference: "Synthetic annual payroll register",
        },
      },
      201,
    )
    await approve(regular)
    const regularItem = (await payroll(`${regular}/items`)).rows[0].id
    const breakdown = await payroll(`${regular}/items/${regularItem}`)
    const linked = breakdown.components.find(
      (row: { name: string }) => row.name === "13th month pay",
    )
    expect(linked).toMatchObject({
      amount: "2183.33",
      metadata: { previousInstallments: "28800.00" },
    })

    const separation = await fixture("final-gate-separation")
    const person = `/compensation/${separation.employeeId}`
    const employment = await payroll(
      `${person}/employment-periods`,
      {
        startDate: "2024-01-01",
        lastEmployedDate: "2026-09-30",
        separationReason: "Synthetic resignation",
        reason: "Verified synthetic employment",
      },
      201,
    )
    await payroll(
      `${person}/versions`,
      {
        payType: "MONTHLY",
        baseRate: "30000.00",
        effectiveFrom: "2024-01-01",
        changeReason: "Synthetic salary",
        currency: "PHP",
        components: [],
      },
      201,
    )
    await approve(`/runs/${separation.prior}`)
    const final = `/runs/${separation.final}`
    await payroll(
      `${final}/final-pay/${separation.employeeId}`,
      {
        employmentPeriodId: employment.id,
        cause: "NONE",
        serviceMonths: 32,
        thirteenthMonthIneligibilityEvidence:
          "Synthetic verified ineligibility",
        evidence: "Synthetic verified resignation",
        contributionEvidence: "Synthetic verified contribution treatment",
        salaryAccountedEvidence: "Verified prior final salary",
        contractual: {
          amount: "1000",
          taxTreatment: "VERIFIED_TAXABLE",
          evidence: "Synthetic contract",
        },
      },
      201,
    )
    await payroll(
      `${final}/withholding-inputs/${separation.employeeId}`,
      {
        ...tax,
        payDate: "2026-10-15",
        mode: "TERMINATION",
        yearEnd: {
          taxable: "250000.00",
          withheld: "0.00",
          reference: "Synthetic annual payroll register",
        },
      },
      201,
    )
    await approve(final, "850.00")
    const finalItem = (await payroll(`${final}/items`)).rows[0].id
    await payroll(
      `${final}/reconciliation/verified-settlements`,
      {
        ...payment,
        itemId: finalItem,
        amount: "850.00",
        paymentDate: "2026-10-15",
        reference: "G3-FINAL-SETTLEMENT",
      },
      201,
      reviewer,
    )
    const form = `${final}/form-2316/${separation.employeeId}`
    const certificate = {
      documentReference: "G3-2316",
      evidence: "Synthetic controlled certificate and employee receipt",
    }
    await payroll(form, { ...certificate, stage: "PREPARED" }, 201)
    await payroll(form, { ...certificate, stage: "REVIEWED" }, 403)
    await payroll(form, { ...certificate, stage: "REVIEWED" }, 201, reviewer)
    await payroll(form, { ...certificate, stage: "ISSUED" }, 201, reviewer)
    const delivered = await payroll(
      form,
      {
        ...certificate,
        stage: "DELIVERED",
        lastPaymentDate: "2026-10-15",
        deliveredDate: "2026-10-15",
      },
      201,
      delivery,
    )
    expect(
      delivered.events.map((event: { stage: string }) => event.stage),
    ).toEqual(["PREPARED", "REVIEWED", "ISSUED", "DELIVERED"])
    expect(delivered.events.at(-1).evidence).toContain("Timing: same day")
  } finally {
    const response = await request.get(
      `${upstream}/final-gate-receipts`,
      options,
    )
    if (response.ok())
      await info.attach("gate3-api-receipts", {
        body: await response.text(),
        contentType: "application/json",
      })
  }
})
