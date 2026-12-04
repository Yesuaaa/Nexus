import { readFile } from "node:fs/promises"
import { inflateRawSync } from "node:zlib"
import { createHash } from "node:crypto"
import { expect, test, type Page } from "@playwright/test"

const fixture = "http://127.0.0.1:5386/__pg038"
const headers = { "x-pg038-key": process.env.PG038_BROWSER_KEY ?? "" }
const route = "/module/payroll/reports"
type Snapshot = {
  writer: string
  reader: string
  revision: string
  state: unknown
  receipts: { path: string; method: string; status: number; actor: string }[]
}
async function snapshot(page: Page) {
  const result = await page.request.get(fixture, { headers })
  expect(result.status()).toBe(200)
  return (await result.json()) as Snapshot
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
  await page.addInitScript((session) => {
    sessionStorage.setItem("nexus.auth.token", session.token)
    sessionStorage.setItem("nexus.auth.refreshToken", session.refreshToken)
  }, value)
  return value.token
}
function zipSheets(data: Buffer) {
  const result = new Map<string, string>()
  for (
    let offset = 0;
    offset + 30 < data.length && data.readUInt32LE(offset) === 0x04034b50;
  ) {
    const size = data.readUInt32LE(offset + 18)
    const nameEnd = offset + 30 + data.readUInt16LE(offset + 26)
    const start = nameEnd + data.readUInt16LE(offset + 28)
    result.set(
      data.toString("utf8", offset + 30, nameEnd),
      inflateRawSync(data.subarray(start, start + size)).toString("utf8"),
    )
    offset = start + size
  }
  return result
}
test("PG-038-F005-A021-T021 downloads real report artifacts through the actual Next rewrite", async ({
  browser,
  page,
  baseURL,
}) => {
  const before = await snapshot(page)
  await session(page, "writer")
  await page.goto(route)
  await expect(
    page.getByRole("heading", { name: "Payroll Reports", exact: true }),
  ).toBeVisible()
  const reports = page.getByRole("table", {
    name: "Payroll Summary",
    exact: true,
  })
  await expect(
    reports.getByText("PG038 Actual Report", { exact: true }),
  ).toBeVisible()
  await expect(
    reports.getByText("₱0.30", { exact: true }).first(),
  ).toBeVisible()
  await page.getByRole("tab", { name: "Disbursements", exact: true }).click()
  await page.getByRole("combobox", { name: "Report status" }).click()
  await page.getByRole("option", { name: "Failed", exact: true }).click()
  await expect(
    page
      .getByRole("table", { name: "Disbursements" })
      .getByText("PG038-JO", { exact: true }),
  ).toBeVisible()
  for (const [label, format] of [
    ["Export CSV", "csv"],
    ["Export Excel (.xlsx)", "xlsx"],
  ] as const) {
    await page
      .getByRole("button", { name: "Export Report", exact: true })
      .click()
    const artifact = page.waitForEvent("download")
    const transfer = page.waitForResponse((response) => {
      const url = new URL(response.url())
      return (
        url.pathname === "/api/payroll/reports/export" &&
        url.searchParams.get("format") === format
      )
    })
    await page.getByRole("menuitem", { name: label, exact: true }).click()
    const result = await artifact
    const response = await transfer
    expect(response.status()).toBe(200)
    expect(response.headers()["cache-control"]).toBe("private, no-store")
    expect(response.headers()["content-disposition"]).toMatch(
      new RegExp("converyn-payroll-disbursements-.*\\." + format),
    )
    expect(result.suggestedFilename()).toBe(
      "converyn-payroll-disbursements-latest-6." + format,
    )
    const bytes = await readFile((await result.path())!)
    if (format === "csv") {
      expect(response.headers()["content-type"]).toMatch(/^text\/csv/)
      const records = bytes.toString("utf8").trimEnd().split("\r\n")
      expect(records).toHaveLength(2)
      expect(records[0]).toContain(
        '"Expected net pay","Payout reference","Batch reference"',
      )
      expect(records[1]).toContain('"PG038-JO","0.10"')
      expect(records[1]).toContain('"Failed","None"')
    } else {
      expect(response.headers()["content-type"]).toBe(
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      )
      const files = zipSheets(bytes)
      expect(files.get("xl/workbook.xml")).toContain('name="Disbursements"')
      const detail = files.get("xl/worksheets/sheet2.xml")!
      expect(detail).toContain("PG038-JO")
      expect(detail).toContain("<v>0.10</v>")
      expect(detail).not.toMatch(/<f(?:>|\s)|lastFour|passwordHash/)
    }
    await result.delete()
    console.log(
      "PG-038 synthetic " +
        format +
        " artifact SHA-256 " +
        createHash("sha256").update(bytes).digest("hex"),
    )
  }
  const context = await browser.newContext({ baseURL })
  try {
    const reader = await context.newPage()
    const token = await session(reader, "reader")
    await reader.goto(route)
    await expect(
      reader
        .getByRole("table", { name: "Payroll Summary" })
        .getByText("PG038 Actual Report", { exact: true }),
    ).toBeVisible()
    await expect(
      reader.getByRole("button", { name: "Export Report" }),
    ).toHaveCount(0)
    const response = await reader.evaluate(async (value) => {
      const response = await fetch(
        "/api/payroll/reports/export?category=summary&format=csv",
        { headers: { Authorization: "Bearer " + value } },
      )
      return {
        status: response.status,
        attachment: response.headers.get("content-disposition"),
        type: response.headers.get("content-type"),
        body: (await response.json()) as unknown,
      }
    }, token)
    expect(response).toEqual({
      status: 403,
      attachment: null,
      type: expect.stringContaining("application/json"),
      body: { error: "Insufficient permissions" },
    })
  } finally {
    await context.close()
  }
  const after = await snapshot(page)
  expect(after.state).toEqual(before.state)
  expect(after.receipts).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        path: "/api/payroll/reports",
        method: "GET",
        status: 200,
        actor: before.writer,
      }),
      expect.objectContaining({
        path: "/api/payroll/reports",
        method: "GET",
        status: 200,
        actor: before.reader,
      }),
      expect.objectContaining({
        path: "/api/payroll/reports/export",
        method: "GET",
        status: 200,
        actor: before.writer,
      }),
      expect.objectContaining({
        path: "/api/payroll/reports/export",
        method: "GET",
        status: 403,
        actor: before.reader,
      }),
    ]),
  )
  expect(
    after.receipts.filter(
      ({ path, status, actor }) =>
        path.endsWith("/export") && status === 200 && actor === before.writer,
    ),
  ).toHaveLength(2)
})
