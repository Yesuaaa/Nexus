import { expect, test, type Page } from "@playwright/test"

const fixture = "http://127.0.0.1:5406/__pg040"
const key = process.env.PG040_BROWSER_KEY ?? ""
const headers = { "x-pg040-key": key }
const settings = "/module/payroll/settings"
const reason = "Synthetic PG-040 rewrite schedule"

type Snapshot = {
  writer: string
  reader: string
  receipts: { path: string; method: string; status: number; actor: string }[]
  state: {
    schedules: { id: string; changeReason: string; createdById: string }[]
    preferences: { revision: number; showCompanyLogo: boolean }[]
    audit: { actorAccountId: string; action: string; subjectId: string }[]
  }
}

async function snapshot(page: Page) {
  const response = await page.request.get(fixture, { headers })
  expect(response.status()).toBe(200)
  return (await response.json()) as Snapshot
}

async function session(page: Page, actor: "writer" | "reader") {
  const response = await page.request.get(fixture + "/session/" + actor, {
    headers,
  })
  expect(response.status()).toBe(200)
  const tokens = (await response.json()) as {
    token: string
    refreshToken: string
  }
  await page.addInitScript((value) => {
    sessionStorage.setItem("nexus.auth.token", value.token)
    sessionStorage.setItem("nexus.auth.refreshToken", value.refreshToken)
  }, tokens)
}

test("[PG-040-F001-A015-T015] Settings reads and writes traverse the actual Next rewrite", async ({
  page,
  browser,
  baseURL,
}) => {
  expect(baseURL).toBe("http://127.0.0.1:5407")
  expect(key).toMatch(/^[a-f0-9]{32}$/)
  const baseline = await snapshot(page)
  await session(page, "writer")
  await page.goto(settings)
  await page.getByRole("button", { name: "Add schedule", exact: true }).click()
  await page.getByRole("combobox", { name: "Payroll frequency" }).click()
  await page.getByRole("option", { name: "Monthly", exact: true }).click()
  await page.getByLabel("Reason for change").fill(reason)
  await page.getByRole("button", { name: "Review schedule" }).click()
  const created = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === "/api/payroll/settings/versions" &&
      response.request().method() === "POST",
  )
  await page
    .getByRole("button", { name: "Create schedule", exact: true })
    .click()
  expect((await created).status()).toBe(201)
  await expect(page.getByText(reason, { exact: true }).first()).toBeVisible()
  await page.getByRole("link", { name: "Payroll settings Payslips" }).click()
  await page.getByRole("switch", { name: "Show company logo" }).click()
  const saved = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname ===
        "/api/payroll/settings/preferences" &&
      response.request().method() === "PUT",
  )
  await page.getByRole("button", { name: "Save changes" }).click()
  expect((await saved).status()).toBe(200)
  await expect(page.getByText("Payroll preferences saved")).toBeVisible()
  const committed = await snapshot(page)
  const context = await browser.newContext({ baseURL })
  try {
    const reader = await context.newPage()
    await session(reader, "reader")
    await reader.goto(settings)
    await expect(
      reader.getByText(reason, { exact: true }).first(),
    ).toBeVisible()
    const denied = await reader.evaluate(async () => {
      const response = await fetch("/api/payroll/settings/preferences", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + sessionStorage.getItem("nexus.auth.token"),
        },
        body: JSON.stringify({
          revision: 1,
          showCompanyLogo: true,
          showEmployeeId: true,
          requirePublicationConfirmation: true,
          requireSimulationConfirmation: false,
        }),
      })
      return {
        status: response.status,
        body: (await response.json()) as unknown,
      }
    })
    const after = await snapshot(page)
    expect(after.state).toEqual(committed.state)
    expect(denied).toEqual({
      status: 403,
      body: { error: "Insufficient permissions" },
    })
    expect(after.receipts).toEqual(
      expect.arrayContaining([
        {
          path: "/api/payroll/settings/versions",
          method: "POST",
          status: 201,
          actor: baseline.writer,
        },
        {
          path: "/api/payroll/settings/preferences",
          method: "PUT",
          status: 200,
          actor: baseline.writer,
        },
        {
          path: "/api/payroll/settings",
          method: "GET",
          status: 200,
          actor: baseline.reader,
        },
        {
          path: "/api/payroll/settings/preferences",
          method: "PUT",
          status: 403,
          actor: baseline.reader,
        },
      ]),
    )
    expect(committed.state.schedules).toHaveLength(
      baseline.state.schedules.length + 1,
    )
    const successor = committed.state.schedules.find(
      ({ changeReason }) => changeReason === reason,
    )
    expect(successor?.createdById).toBe(baseline.writer)
    expect(committed.state.preferences).toEqual([
      expect.objectContaining({ revision: 1, showCompanyLogo: false }),
    ])
    expect(committed.state.audit).toHaveLength(baseline.state.audit.length + 2)
    expect(committed.state.audit).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          actorAccountId: baseline.writer,
          subjectId: successor?.id,
          action: "VERSION_CREATED",
        }),
        expect.objectContaining({
          actorAccountId: baseline.writer,
          subjectId: "payroll-preferences",
          action: "PAYROLL_PREFERENCES_UPDATED",
        }),
      ]),
    )
  } finally {
    await context.close()
  }
})
