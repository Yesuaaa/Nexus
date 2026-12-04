import { readFileSync } from "node:fs"
import { expect, test } from "@playwright/test"

const email = process.env.NEXUS_E2E_REVENUE_REVISION_EMAIL
const password = process.env.NEXUS_E2E_REVENUE_REVISION_PASSWORD
const term = process.env.NEXUS_E2E_REVENUE_REVISION_SEARCH
const draftId = process.env.NEXUS_E2E_REVENUE_REVISION_DRAFT

test("Revenue history and CSV use the same revision until the detail changes", async ({
  page,
  baseURL,
}, info) => {
  test.skip(
    !email || !password || !term || !draftId,
    "Set isolated Revenue QA fixtures.",
  )
  test.setTimeout(130_000)
  expect(baseURL).toBe("http://127.0.0.1:5473")
  expect(email).toMatch(/^qa453-[a-f0-9]+-admin-a@example\.test$/)
  expect(term).toMatch(/^QA453-[a-f0-9]+ BROWSER$/)
  await page.goto("/internal/login")
  await page.getByLabel("Email address").fill(email!)
  await page.getByLabel("Password", { exact: true }).fill(password!)
  await page.getByRole("button", { name: "Sign In", exact: true }).click()
  await expect
    .poll(() =>
      page.evaluate(() => Boolean(sessionStorage.getItem("nexus.auth.token"))),
    )
    .toBe(true)
  const query = new URLSearchParams({
    period: "custom",
    from: "2026-12-01",
    to: "2026-12-01",
    search: term!,
    sortBy: "invoiceNumber",
    sortOrder: "asc",
  })
  const details = page.getByRole("region", { name: "Detailed report" })
  await page.goto("/billing-finance/reports/revenue?" + query)
  const prefix = term!.split(" ")[0]
  const first = "ZZ-" + prefix + "-BROWSER-001"
  const boundary = "ZZ-" + prefix + "-BROWSER-011"
  const incoming = "AA-" + prefix + "-BROWSER-INCOMING"
  await expect(details.getByText(first, { exact: true })).toBeVisible()
  await page.getByRole("button", { name: "Page 2", exact: true }).click()
  await expect(details.getByText(boundary, { exact: true })).toBeVisible()
  await expect(details.getByText(first, { exact: true })).toHaveCount(0)
  const revision = new URL(page.url()).searchParams.get("revision")
  expect(revision).toMatch(/^[a-f0-9]{64}$/)
  await page.goBack()
  await expect(details.getByText(first, { exact: true })).toBeVisible()
  await page.goForward()
  await expect(details.getByText(boundary, { exact: true })).toBeVisible()
  await page.goBack()
  await expect(details.getByText(first, { exact: true })).toBeVisible()
  const issue = await page.evaluate(async (id) => {
    const response = await fetch("/api/billing/invoices/" + id + "/issue", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + sessionStorage.getItem("nexus.auth.token"),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ version: 0 }),
    })
    return response.status
  }, draftId!)
  expect(issue).toBe(200)
  await page.goForward()
  await expect(details.getByRole("alert")).toContainText(
    "Revenue results changed",
  )
  await expect(details.getByText(boundary, { exact: true })).toHaveCount(0)
  await page.screenshot({
    path: info.outputPath("revenue-revision-conflict.png"),
  })
  await details.getByRole("button", { name: "Refresh report" }).click()
  await expect(details.getByText(incoming, { exact: true })).toBeVisible()
  await page.getByRole("button", { name: "Page 2", exact: true }).click()
  const shifted = "ZZ-" + prefix + "-BROWSER-010"
  await expect(details.getByText(shifted, { exact: true })).toBeVisible()
  expect(new URL(page.url()).searchParams.get("revision")).not.toBe(revision)
  const waiting = page.waitForEvent("download")
  await page.getByRole("button", { name: "Download CSV" }).click()
  const download = await waiting
  const csv = readFileSync((await download.path())!, "utf8")
  expect(csv).toContain('quoted ""client"", multiline\nreceipt')
  expect(csv.split('"' + incoming + '"')).toHaveLength(2)
  for (let index = 1; index <= 14; index++) {
    const number = "ZZ-" + prefix + "-BROWSER-" + String(index).padStart(3, "0")
    expect(csv.split('"' + number + '"')).toHaveLength(2)
  }
  await page
    .getByRole("searchbox", { name: "Search report records" })
    .fill(term! + " missing")
  await expect(
    details.getByText("No report records", { exact: true }),
  ).toBeVisible()
  expect(new URL(page.url()).searchParams.has("revision")).toBe(false)
  expect(new URL(page.url()).searchParams.has("page")).toBe(false)
  await page.screenshot({ path: info.outputPath("revenue-filter-reset.png") })
  console.log(
    "QA453_BROWSER",
    JSON.stringify({
      stableHistory: true,
      conflictOnForward: true,
      freshCsvRows: 15,
      filterReset: true,
    }),
  )
})
