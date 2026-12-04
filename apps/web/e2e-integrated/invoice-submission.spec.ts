import { randomUUID } from "node:crypto"
import { expect, test } from "@playwright/test"

const email = process.env.NEXUS_E2E_INVOICE_QA_EMAIL
const password = process.env.NEXUS_E2E_INVOICE_QA_PASSWORD
const reference = process.env.NEXUS_E2E_INVOICE_QA_REQUEST

test("invoice draft retry after response loss and reload preserves its identity", async ({
  page,
  baseURL,
}, info) => {
  test.skip(
    !email || !password || !reference,
    "Set isolated invoice QA fixtures.",
  )
  test.setTimeout(150_000)
  expect(baseURL).toBe("http://127.0.0.1:5473")
  expect(email).toMatch(/^qa452-[a-f0-9]+-admin-a@example\.test$/)
  expect(reference).toMatch(/^QA452-[a-f0-9]+-REQ$/)
  await page.goto("/internal/login")
  await page.getByLabel("Email address").fill(email!)
  await page.getByLabel("Password", { exact: true }).fill(password!)
  await page.getByRole("button", { name: "Sign In", exact: true }).click()
  await expect
    .poll(() =>
      page.evaluate(() => Boolean(sessionStorage.getItem("nexus.auth.token"))),
    )
    .toBe(true)

  await page.goto("/billing-finance/management/invoices")
  const title = `${reference} browser ${randomUUID().slice(0, 8)}`
  const open = page.getByRole("button", { name: "Create invoice", exact: true })
  const panel = page.getByRole("dialog")
  const fill = async () => {
    await open.click()
    await panel.getByPlaceholder("Search requests").fill(reference!)
    await panel.getByRole("combobox", { name: "Service request" }).click()
    await page.getByRole("option", { name: new RegExp(reference!) }).click()
    await panel.getByLabel("Description", { exact: true }).fill(title)
    await panel.getByLabel("Item 1 description").fill("QA design")
    await panel.getByLabel("Unit price (PHP)").fill("100.00")
    await panel.getByLabel("Issue date").fill("2026-12-04")
    await panel.locator("#draft-due").fill("2026-12-31")
    await expect(
      panel.getByRole("button", { name: "Save draft" }),
    ).toBeEnabled()
  }
  const rows = () =>
    page.evaluate(async (search) => {
      const response = await fetch(
        "/api/billing/invoices?search=" + encodeURIComponent(search),
        {
          headers: {
            Authorization:
              "Bearer " + sessionStorage.getItem("nexus.auth.token"),
          },
        },
      )
      if (!response.ok) throw new Error("Unable to read QA invoice drafts")
      return response.json() as Promise<{
        total: number
        rows: {
          id: string
          invoiceNumber: string
          status: string
          total: string
        }[]
      }>
    }, title)
  expect((await rows()).total).toBe(0)
  await fill()

  let attempts = 0
  let body: string | null = null
  let committed: { id: string; invoiceNumber: string } | undefined
  await page.route("**/api/billing/invoices", async (route) => {
    if (route.request().method() !== "POST") return route.continue()
    attempts++
    if (attempts === 1) {
      body = route.request().postData()
      await route.abort("timedout")
    } else if (attempts === 2) {
      expect(route.request().postData()).toBe(body)
      const upstream = await route.fetch()
      expect(upstream.status()).toBe(201)
      committed = (
        (await upstream.json()) as { invoice: NonNullable<typeof committed> }
      ).invoice
      await route.abort("timedout")
    } else {
      await route.continue()
    }
  })
  await panel.locator("form").evaluate((form: HTMLFormElement) => {
    form.requestSubmit()
    form.requestSubmit()
  })
  await expect(panel.getByRole("alert")).toBeVisible()
  expect(attempts).toBe(1)
  expect((await rows()).total).toBe(0)
  await panel.getByRole("button", { name: "Retry draft" }).click()
  await expect(panel.getByRole("alert")).toBeVisible()
  expect(attempts).toBe(2)
  expect(committed).toBeDefined()
  expect((await rows()).total).toBe(1)
  await page.reload()
  await open.click()
  await expect(panel.getByText(title, { exact: true })).toBeVisible()
  await page.screenshot({
    path: info.outputPath("invoice-recovered-after-reload.png"),
  })
  const response = () =>
    page.waitForResponse(
      (r) =>
        new URL(r.url()).pathname === "/api/billing/invoices" &&
        r.request().method() === "POST",
    )
  const replayed = response()
  await panel.getByRole("button", { name: "Retry draft" }).click()
  const replay = await replayed
  expect(replay.status()).toBe(200)
  expect(replay.request().postData()).toBe(body)
  expect((await replay.json()).invoice).toMatchObject(committed!)
  await expect(panel).toHaveCount(0)
  const list = await rows()
  expect(list.total).toBe(1)
  expect(list.rows[0]).toMatchObject({
    ...committed,
    status: "DRAFT",
    total: "100.00",
  })
  await page.getByRole("searchbox", { name: "Search invoices" }).fill(title)
  await expect(
    page.getByRole("row").filter({ hasText: committed!.invoiceNumber }),
  ).toHaveCount(1)
  await page.screenshot({
    path: info.outputPath("invoice-replay-one-draft.png"),
  })

  await fill()
  const newlySubmitted = response()
  await panel.getByRole("button", { name: "Save draft" }).click()
  const fresh = await newlySubmitted
  expect(fresh.status()).toBe(201)
  expect(fresh.request().postDataJSON().idempotencyKey).not.toBe(
    JSON.parse(body!).idempotencyKey,
  )
  const newInvoice = (await fresh.json()).invoice
  expect(newInvoice.id).not.toBe(committed!.id)
  expect(newInvoice.invoiceNumber).not.toBe(committed!.invoiceNumber)
  expect((await rows()).total).toBe(2)
  console.log(
    "QA452_BROWSER",
    JSON.stringify({
      title,
      attempts,
      original: committed,
      fresh: { id: newInvoice.id, invoiceNumber: newInvoice.invoiceNumber },
    }),
  )
})
