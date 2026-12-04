import { randomUUID } from "node:crypto"
import { expect, test } from "@playwright/test"
import { serializePdf } from "../../api/src/shared/pdf"

const qaEmail = process.env.NEXUS_E2E_EXPENSE_QA_EMAIL
const qaPassword = process.env.NEXUS_E2E_EXPENSE_QA_PASSWORD

test("a lost expense response can be recovered after closing and reloading", async ({
  page,
  baseURL,
}, info) => {
  test.skip(
    !qaEmail || !qaPassword,
    "Set verified local expense QA fixture credentials.",
  )
  test.setTimeout(90000)
  expect(baseURL).toBe("http://127.0.0.1:5473")
  expect(qaEmail).toMatch(/^qa421-[a-f0-9]+@example\.test$/)
  await page.goto("/internal/login")
  await page.getByLabel("Email address").fill(qaEmail!)
  await page.getByLabel("Password", { exact: true }).fill(qaPassword!)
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

  const title = "QA421 recovered expense " + randomUUID().slice(0, 8)
  const filteredExpenses = () =>
    page.evaluate(async (search) => {
      const response = await fetch(
        "/api/billing/expenses?search=" + encodeURIComponent(search),
        {
          headers: {
            Authorization:
              "Bearer " + sessionStorage.getItem("nexus.auth.token"),
          },
        },
      )
      if (!response.ok) throw new Error("Unable to read QA expenses")
      return response.json() as Promise<{
        total: number
        summary: { amount: string }
        rows: { id: string }[]
      }>
    }, title)
  const reportTotal = () =>
    page.evaluate(async () => {
      const response = await fetch("/api/billing/reports/expense-summary", {
        headers: {
          Authorization: "Bearer " + sessionStorage.getItem("nexus.auth.token"),
        },
      })
      if (!response.ok) throw new Error("Unable to read QA expense summary")
      return ((await response.json()) as { total: string }).total
    })
  const cents = (amount: string) => Number(amount.replace(".", ""))
  const before = await reportTotal()
  expect((await filteredExpenses()).total).toBe(0)
  await page.goto("/billing-finance/expenses")
  const addExpense = page.getByRole("button", { name: "Add Expense" })
  await addExpense.click()
  const panel = page.getByRole("dialog")
  await panel.getByLabel("Description").fill(title)
  await panel.getByLabel("Category").fill("QA421 recovery")
  await panel.getByLabel("Amount (PHP)").fill("4.23")
  await panel.getByLabel("Expense date").fill("2026-12-04")
  await panel.getByLabel(/Receipt \(optional/).setInputFiles({
    name: "qa421-recovered.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(serializePdf(["q\nQ\n"])),
  })
  let originalId = ""
  let submittedBody: string | null = null
  await page.route(
    "**/api/billing/expenses",
    async (route) => {
      submittedBody = route.request().postData()
      const upstream = await route.fetch()
      expect(upstream.status()).toBe(201)
      originalId = ((await upstream.json()) as { expense: { id: string } })
        .expense.id
      await route.abort("timedout")
    },
    { times: 1 },
  )
  await panel.getByRole("button", { name: "Save expense" }).click()
  await expect(panel.getByRole("alert")).toBeVisible()
  expect(originalId).toBeTruthy()
  expect((await filteredExpenses()).total).toBe(1)
  const afterCommit = await reportTotal()
  expect(cents(afterCommit) - cents(before)).toBe(423)
  await panel.getByRole("button", { name: "Close", exact: true }).click()
  await addExpense.click()
  await expect(panel.getByText("Receipt: qa421-recovered.pdf")).toBeVisible()
  await page.reload()
  await addExpense.click()
  await expect(panel.getByText("Receipt: qa421-recovered.pdf")).toBeVisible()
  await page.screenshot({
    path: info.outputPath("recovered-expense-submission.png"),
  })
  const responsePromise = page.waitForResponse(
    (r) =>
      new URL(r.url()).pathname === "/api/billing/expenses" &&
      r.request().method() === "POST",
  )
  await panel.getByRole("button", { name: "Retry expense" }).click()
  const replay = await responsePromise
  expect(replay.status()).toBe(200)
  expect(replay.request().postData()).toBe(submittedBody)
  expect((await replay.json()).expense.id).toBe(originalId)
  const final = await filteredExpenses()
  expect(final.total).toBe(1)
  expect(final.rows[0].id).toBe(originalId)
  expect(final.summary.amount).toBe("4.23")
  expect(await reportTotal()).toBe(afterCommit)
  await expect(panel).toHaveCount(0)
  await addExpense.click()
  await expect(panel.getByLabel("Description")).toHaveValue("")
  await info.attach("expense financial checkpoints", {
    body: JSON.stringify({
      before,
      afterCommit,
      afterRetry: afterCommit,
      filteredRecords: final.total,
    }),
    contentType: "application/json",
  })
})
