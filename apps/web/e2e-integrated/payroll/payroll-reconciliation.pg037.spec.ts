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

test("Reconciliation shows canonical balances for exact provider success", async ({
  page,
}, testInfo) => {
  const initial = await state(page)
  await authenticate(page, "reader")
  const root = "/module/payroll/reconciliation"
  const run = "?run=" + encodeURIComponent(initial.run)
  await page.goto(root + "/employees" + run)
  const lee = page.getByRole("row").filter({ hasText: "Synthetic Lee Payroll" })
  const jo = page.getByRole("row").filter({ hasText: "Synthetic Jo Payroll" })
  await expect(lee).toBeVisible()
  await expect(lee.getByRole("cell").nth(3)).toHaveText(/0\.00/)
  await expect(lee.getByRole("cell").nth(4)).toHaveText(/₱18\.05/)
  await expect(lee.getByText("Xendit", { exact: true })).toBeVisible()
  await expect(jo.getByText("Local simulator", { exact: true })).toBeVisible()
  await page.screenshot({
    path: testInfo.outputPath("reconciliation-employees.png"),
  })
  await lee
    .getByRole("button", {
      name: "View reconciliation for Synthetic Lee Payroll",
    })
    .click()
  await expect(
    page.getByText("po-pg037-evidence-only", { exact: true }),
  ).toBeVisible()
  await page.keyboard.press("Escape")
  await page
    .getByRole("searchbox", { name: "Search employees" })
    .fill("no-such-employee")
  await expect(page.getByText("No matching employees")).toBeVisible()

  await page.goto(root + "/overview")
  await expect(
    page.getByText("Outstanding", { exact: true }).first().locator(".."),
  ).toContainText(/₱18\.35/)
  await expect(
    page
      .getByText("Verified settlements", { exact: true })
      .first()
      .locator(".."),
  ).toContainText(/₱0\.00/)
  await page.screenshot({
    path: testInfo.outputPath("reconciliation-overview.png"),
  })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole("button", { name: "Switch to dark mode" }).click()
  await expect(page.locator("body")).toHaveAttribute(
    "data-portal-appearance",
    "dark",
  )
  await expect(
    page.getByRole("button", { name: "Switch to light mode" }),
  ).toBeEnabled()
  await expect(
    page.getByText("Outstanding", { exact: true }).first().locator(".."),
  ).toContainText(/₱18\.35/)
  await page.screenshot({
    path: testInfo.outputPath("reconciliation-overview-mobile.png"),
    fullPage: true,
  })
})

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
  await page.getByRole("tab", { name: "Payment History" }).click()
  await expect(
    page.getByRole("tabpanel", { name: "Payment History" }),
  ).toBeVisible()
  await page.getByRole("tab", { name: "Investigation" }).click()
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
    await reader.getByRole("tab", { name: "Investigation" }).click()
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
