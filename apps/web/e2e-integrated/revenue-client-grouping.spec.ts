import { readFileSync } from "node:fs"
import { expect, test } from "@playwright/test"

const email = process.env.NEXUS_E2E_REVENUE_QA_EMAIL
const password = process.env.NEXUS_E2E_REVENUE_QA_PASSWORD

test("live Revenue renders and exports distinct same-name client data", async ({
  page,
  baseURL,
}, info) => {
  test.skip(
    !email || !password,
    "Set verified local Revenue QA fixture credentials.",
  )
  test.setTimeout(90000)
  expect(baseURL).toBe("http://127.0.0.1:5473")
  expect(email).toMatch(/^qa421-[a-f0-9]+@example\.test$/)
  await page.goto("/internal/login")
  await page.getByLabel("Email address").fill(email!)
  await page.getByLabel("Password", { exact: true }).fill(password!)
  const login = page.waitForResponse(
    (response) => new URL(response.url()).pathname === "/api/auth/login",
  )
  await page.getByRole("button", { name: "Sign In", exact: true }).click()
  expect((await login).status()).toBe(200)
  await expect
    .poll(() =>
      page.evaluate(() => Boolean(sessionStorage.getItem("nexus.auth.token"))),
    )
    .toBe(true)

  const duplicateKeyMessages: string[] = []
  page.on("console", (message) => {
    if (/encountered two children with the same key/i.test(message.text()))
      duplicateKeyMessages.push(message.text())
  })
  const responsePromise = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname ===
      "/api/billing/reports/revenue/dashboard",
  )
  await page.goto("/billing-finance/reports/revenue")
  const dashboard = await responsePromise
  expect(dashboard.status()).toBe(200)
  const report = (await dashboard.json()) as {
    breakdown: { label: string; value: string; clientId: string }[]
  }
  const label = "QA41 Same Name"
  const matching = report.breakdown.filter((row) => row.label === label)
  expect(matching.map(({ value }) => value)).toEqual(["512.80", "100.00"])
  expect(new Set(matching.map(({ clientId }) => clientId)).size).toBe(2)
  const chart = page.getByRole("region", { name: "Revenue by Client" })
  await expect(
    chart.getByRole("img", { name: label + ": ₱512.80" }),
  ).toBeVisible()
  await expect(
    chart.getByRole("img", { name: label + ": ₱100.00" }),
  ).toBeVisible()
  await page.screenshot({
    path: info.outputPath("revenue-distinct-client-groups.png"),
  })

  await page
    .getByRole("searchbox", { name: "Search report records" })
    .fill(label)
  const details = page.getByRole("region", { name: "Detailed report" })
  await expect(
    details.getByText("QA41-RECEIPT-A", { exact: true }),
  ).toBeVisible()
  await expect(details.getByText("QA41-FOREIGN", { exact: true })).toBeVisible()
  const downloadPromise = page.waitForEvent("download")
  await page.getByRole("button", { name: "Download CSV" }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toBe("converyn-revenue.csv")
  const csv = readFileSync((await download.path())!, "utf8")
  expect(csv).toContain('"QA41-RECEIPT-A","QA41 Same Name"')
  expect(csv).toContain('"QA41-FOREIGN","QA41 Same Name"')
  expect(csv.trim().split(/\r?\n/)).toHaveLength(6)
  expect(duplicateKeyMessages).toEqual([])
})
