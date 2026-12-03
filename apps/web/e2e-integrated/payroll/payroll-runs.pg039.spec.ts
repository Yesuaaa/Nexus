import { expect, test, type Page } from "@playwright/test"

const fixture = "http://127.0.0.1:5396/__pg039"
const headers = { "x-pg039-key": process.env.PG039_BROWSER_KEY ?? "" }
const route = "/module/payroll/runs"

type Snapshot = {
  writer: string
  reader: string
  state: {
    periods: { id: string; startDate: string; createdById: string }[]
    runs: {
      id: string
      periodId: string
      status: string
      createdById: string
    }[]
    calculations: {
      id: string
      revision: number
      runId: string
      createdById: string
    }[]
    items: {
      calculationId: string
      employeeNumberSnapshot: string
      grossAmount: string
    }[]
    events: { calculationId: string; action: string; actorId: string }[]
    compensation: unknown
    audit: { subjectId: string; actorId: string }[]
    payslips: unknown[]
    batches: unknown[]
    transfers: unknown[]
  }
  receipts: { path: string; method: string; status: number; actor: string }[]
}

async function snapshot(page: Page) {
  const response = await page.request.get(fixture, { headers })
  expect(response.status()).toBe(200)
  return (await response.json()) as Snapshot
}

async function session(page: Page, actor: "reader" | "writer") {
  const response = await page.request.get(fixture + "/session/" + actor, {
    headers,
  })
  expect(response.status()).toBe(200)
  const value = (await response.json()) as {
    token: string
    refreshToken: string
  }
  await page.addInitScript((tokens) => {
    sessionStorage.setItem("nexus.auth.token", tokens.token)
    sessionStorage.setItem("nexus.auth.refreshToken", tokens.refreshToken)
  }, value)
}

test("[PG-039-F006-A027-T027] generates, calculates and submits through the actual Next rewrite", async ({
  browser,
  page,
  baseURL,
}) => {
  const baseline = await snapshot(page)
  await session(page, "writer")
  await page.goto(route)
  await expect(
    page.getByRole("heading", { name: "Payroll Runs", exact: true }),
  ).toBeVisible()
  await page
    .getByRole("button", { name: "Generate periods", exact: true })
    .first()
    .click()
  await page.getByLabel("Payroll calendar year").fill("2026")
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Generate periods", exact: true })
    .click()
  await expect(page.getByText("Payroll periods added")).toBeVisible()
  await page
    .getByRole("button", { name: "Create draft run", exact: true })
    .click()
  await page.getByRole("combobox", { name: "Choose payroll period" }).click()
  await page.getByRole("option", { name: "November 2026", exact: true }).click()
  await page.getByRole("button", { name: "Create draft", exact: true }).click()
  await page.getByRole("button", { name: "Calculate draft" }).click()
  await page.getByRole("tab", { name: "Employees", exact: true }).click()
  await expect(
    page.getByText("Synthetic Rewrite Employee", { exact: true }),
  ).toBeVisible()
  await page.getByRole("tab", { name: "Approval", exact: true }).click()
  await page
    .getByRole("button", { name: "Submit for Approval", exact: true })
    .click()
  await page.getByRole("button", { name: "Submit", exact: true }).click()
  await expect(
    page.getByText("Pending approval", { exact: true }).first(),
  ).toBeVisible()

  const completed = await snapshot(page)
  const current = completed.state.runs[0]!
  const revision = completed.state.calculations[0]!
  const readerContext = await browser.newContext({ baseURL })
  try {
    const readerPage = await readerContext.newPage()
    await session(readerPage, "reader")
    await readerPage.goto(route)
    await expect(
      readerPage.getByText("Read only", { exact: true }),
    ).toBeVisible()
    const denial = await readerPage.evaluate(async (runId) => {
      const response = await fetch(
        "/api/payroll/runs/" + encodeURIComponent(runId) + "/calculate",
        {
          method: "POST",
          headers: {
            Authorization:
              "Bearer " + sessionStorage.getItem("nexus.auth.token"),
          },
        },
      )
      return {
        status: response.status,
        body: (await response.json()) as unknown,
      }
    }, current.id)
    const after = await snapshot(readerPage)
    expect(denial).toEqual({
      status: 403,
      body: { error: "Insufficient permissions" },
    })
    expect(after.state).toEqual(completed.state)
    expect(after.receipts).toEqual(
      expect.arrayContaining([
        {
          method: "POST",
          path: "/api/payroll/periods",
          status: 201,
          actor: completed.writer,
        },
        {
          method: "POST",
          path: "/api/payroll/runs",
          status: 201,
          actor: completed.writer,
        },
        {
          method: "POST",
          path: `/api/payroll/runs/${current.id}/calculate`,
          status: 200,
          actor: completed.writer,
        },
        {
          method: "POST",
          path: `/api/payroll/runs/${current.id}/submit`,
          status: 200,
          actor: completed.writer,
        },
        {
          method: "GET",
          path: "/api/payroll/runs",
          status: 200,
          actor: after.reader,
        },
        {
          method: "POST",
          path: `/api/payroll/runs/${current.id}/calculate`,
          status: 403,
          actor: after.reader,
        },
      ]),
    )
  } finally {
    await readerContext.close()
  }

  expect(completed.state.periods).toHaveLength(12)
  expect(
    completed.state.periods.map(({ startDate }) => startDate.slice(0, 10)),
  ).toEqual(
    Array.from(
      { length: 12 },
      (_, index) => `2026-${String(index + 1).padStart(2, "0")}-01`,
    ),
  )
  expect(completed.state.runs).toEqual([
    expect.objectContaining({
      id: current.id,
      status: "PENDING_APPROVAL",
      createdById: completed.writer,
      periodId: completed.state.periods[10]?.id,
    }),
  ])
  expect(completed.state.calculations).toEqual([
    expect.objectContaining({
      runId: current.id,
      createdById: completed.writer,
      revision: 1,
    }),
  ])
  expect(completed.state.items).toEqual([
    expect.objectContaining({
      calculationId: revision.id,
      employeeNumberSnapshot: "PG039-REWRITE-01",
      grossAmount: "25000",
    }),
  ])
  expect(completed.state.events).toEqual([
    expect.objectContaining({
      calculationId: revision.id,
      action: "PAYROLL_SUBMITTED",
      actorId: completed.writer,
    }),
  ])
  expect(
    completed.state.audit.filter(({ subjectId }) => subjectId === current.id),
  ).toHaveLength(3)
  expect(completed.state.compensation).toEqual(baseline.state.compensation)
  expect([
    completed.state.payslips,
    completed.state.batches,
    completed.state.transfers,
  ]).toEqual([[], [], []])
})
