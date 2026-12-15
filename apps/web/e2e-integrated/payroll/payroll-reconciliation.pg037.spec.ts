import { expect, test, type Page } from "@playwright/test"

const fixture = "http://127.0.0.1:5376/__pg037"
const headers = { "x-pg037-key": process.env.PG037_BROWSER_KEY ?? "" }

async function authenticate(page: Page, role: "writer" | "reader") {
  const response = await page.request.get(fixture + "/session/" + role, {
    headers,
  })
  expect(response.status()).toBe(200)
  const credentials = (await response.json()) as {
    token: string
    refreshToken: string
  }
  await page.addInitScript((value) => {
    sessionStorage.setItem("nexus.auth.token", value.token)
    sessionStorage.setItem("nexus.auth.refreshToken", value.refreshToken)
  }, credentials)
  return credentials.token
}

async function state(page: Page) {
  const response = await page.request.get(fixture, { headers })
  expect(response.status()).toBe(200)
  return (await response.json()) as {
    run: string
    revision: string
    items: string[]
    writer: string
    reader: string
    state: {
      upstream: unknown
      audit: { actorAccountId: string; changes: { activity: string } }[]
    }
    receipts: { path: string; method: string; actor: string; status: number }[]
    exceptions: {
      category: string
      subjectId: string
      status: string
      version: number
    }[]
    decisions: { actorId: string; subjectId: string; next: string }[]
  }
}

test("PG-037-F006-A024-T024 records and reviews synthetic reconciliation through the actual rewrite", async ({
  page,
  browser,
  baseURL,
}) => {
  const initial = await state(page)
  await authenticate(page, "writer")
  const url = "/module/payroll/reconciliation/exceptions?run=" + initial.run
  const path = "/api/payroll/runs/" + initial.run + "/reconciliation"
  await page.goto(url)
  const awaitPost = (suffix: string) =>
    page.waitForResponse(
      (response) =>
        response.url() === baseURL + path + suffix &&
        response.request().method() === "POST",
    )
  const observed = awaitPost("/observations")
  await page.getByRole("button", { name: "Record observations" }).click()
  expect((await observed).status()).toBe(200)
  const details = page.getByRole("button", {
    name: /View failed payout for Synthetic Jo Payroll/i,
  })
  await details.click()
  await page.getByRole("button", { name: "Start Review", exact: true }).click()
  await page
    .getByRole("textbox", { name: "Reason" })
    .fill("Synthetic rewrite investigation")
  const decided = awaitPost("/decisions")
  await page.getByRole("button", { name: "Confirm decision" }).click()
  expect((await decided).status()).toBe(200)
  await expect(
    page.getByRole("heading", { name: "Exception Details", exact: true }),
  ).toHaveCount(0)
  const committed = await state(page)
  const observer = await browser.newContext({ baseURL })
  try {
    const reader = await observer.newPage()
    const token = await authenticate(reader, "reader")
    await reader.goto(url)
    await reader
      .getByRole("button", {
        name: /View failed payout for Synthetic Jo Payroll/i,
      })
      .click()
    await expect(
      reader.getByText("Synthetic rewrite investigation", { exact: true }),
    ).toBeVisible()
    await expect(
      reader.getByRole("button", { name: "Record observations" }),
    ).toHaveCount(0)
    const transport = await reader.evaluate(
      async ({ path, token }) => {
        const summary = await fetch(path, {
          headers: { Authorization: "Bearer " + token },
        })
        const summaryBody = (await summary.json()) as {
          amounts: { realPaid: string }
        }
        const response = await fetch(path + "/observations", {
          method: "POST",
          headers: { Authorization: "Bearer " + token },
        })
        return {
          denied: response.status,
          summary: summary.status,
          realPaid: summaryBody.amounts.realPaid,
        }
      },
      { path, token },
    )
    const after = await state(reader)
    expect(transport).toEqual({ denied: 403, summary: 200, realPaid: "0.00" })
    expect(after.exceptions).toEqual(committed.exceptions)
    expect(after.decisions).toEqual(committed.decisions)
    expect(after.state).toEqual(committed.state)
    expect(after.state.upstream).toEqual(initial.state.upstream)
    expect(
      committed.exceptions
        .map(({ category, subjectId, status, version }) => [
          category,
          subjectId,
          status,
          version,
        ])
        .sort(),
    ).toEqual([
      ["FAILED_PAYOUT", initial.items[0], "UNDER_REVIEW", 1],
      ["MISSING_PAYOUT_RECORD", initial.items[1], "OPEN", 0],
    ])
    expect(committed.decisions).toEqual([
      expect.objectContaining({
        actorId: initial.writer,
        subjectId: initial.items[0],
        next: "UNDER_REVIEW",
      }),
    ])
    expect(
      committed.state.audit
        .filter(({ changes }) =>
          ["RECONCILIATION_OBSERVED", "RECONCILIATION_DECIDED"].includes(
            changes.activity,
          ),
        )
        .map(({ actorAccountId, changes }) => [
          changes.activity,
          actorAccountId,
        ])
        .sort(),
    ).toEqual([
      ["RECONCILIATION_DECIDED", initial.writer],
      ["RECONCILIATION_OBSERVED", initial.writer],
    ])
    expect(after.receipts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: path + "/observations",
          method: "POST",
          status: 200,
          actor: initial.writer,
        }),
        expect.objectContaining({
          path: path + "/decisions",
          method: "POST",
          status: 200,
          actor: initial.writer,
        }),
        expect.objectContaining({
          path,
          method: "GET",
          status: 200,
          actor: initial.reader,
        }),
        expect.objectContaining({
          path:
            path +
            "/exceptions/FAILED_PAYOUT/" +
            initial.items[0] +
            "/decisions",
          method: "GET",
          status: 200,
          actor: initial.reader,
        }),
        expect.objectContaining({
          path: path + "/observations",
          method: "POST",
          status: 403,
          actor: initial.reader,
        }),
      ]),
    )
  } finally {
    await observer.close()
  }
})
