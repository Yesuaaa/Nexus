import { expect, test } from "@playwright/test"
import { configureRegressionTest, restoreSession } from "../regression-support"

configureRegressionTest()

test("[NEX-018] client reviews billing due and history with proof preview and download recovery", async ({
  page,
}) => {
  await restoreSession(page, "USER")
  const payment = {
    id: "payment-1",
    requestId: "request-1",
    serviceName: "Website Development",
    bookingReference: "BK-NEX018",
    amount: "1500.00",
    currency: "PHP",
    status: "PENDING",
    reference: null,
    approvedAt: "2026-11-10T08:00:00Z",
    verifiedAt: null,
    submittedAt: null,
    sandbox: false,
    proofFile: null,
  }
  await page.route("**/api/request-workflows/billing", (route) =>
    route.fulfill({
      json: [
        payment,
        {
          ...payment,
          id: "payment-2",
          status: "SUBMITTED",
          reference: "TEST-PROOF",
          submittedAt: "2026-11-10T09:00:00Z",
          proofFile: {
            id: "proof-1",
            name: "proof.png",
            mimeType: "image/png",
          },
        },
      ],
    }),
  )
  let failDownload = false
  let fileReads = 0
  await page.route(
    "**/api/request-workflows/request-1/files/proof-1",
    (route) => {
      fileReads += 1
      return failDownload
        ? route.fulfill({
            status: 503,
            json: { error: "Proof temporarily unavailable" },
          })
        : route.fulfill({
            contentType: "image/png",
            body: Buffer.from(
              "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jZyQAAAAASUVORK5CYII=",
              "base64",
            ),
          })
    },
  )
  await page.goto("/billing-logs")
  await expect(
    page.getByRole("heading", { name: "Due next", exact: true }),
  ).toBeVisible()
  await expect(
    page.getByText("Awaiting verification", { exact: true }),
  ).toBeVisible()
  await page.getByRole("button", { name: "Review", exact: true }).click()
  let dialog = page.getByRole("dialog", {
    name: "Payment summary",
    exact: true,
  })
  await expect(dialog.getByRole("link", { name: /^Pay / })).toHaveAttribute(
    "href",
    "/messages?request=request-1#workflow-payment-1",
  )
  await expect(
    dialog.getByRole("link", { name: "Go to chats", exact: true }),
  ).toHaveAttribute("href", "/messages?request=request-1")
  await expect(dialog.getByText("BK-NEX018", { exact: true })).toBeVisible()
  await page.keyboard.press("Escape")
  await page
    .getByRole("button", {
      name: "View proof for Website Development",
      exact: true,
    })
    .click()
  dialog = page.getByRole("dialog", { name: "Payment proof", exact: true })
  await expect(
    dialog.getByRole("button", { name: "Enlarge payment proof", exact: true }),
  ).toBeVisible()
  await dialog
    .getByRole("button", { name: "Enlarge payment proof", exact: true })
    .click()
  await expect(
    dialog.getByRole("img", { name: "Uploaded payment proof", exact: true }),
  ).toBeVisible()
  const previewReads = fileReads
  failDownload = true
  await dialog
    .getByRole("button", { name: "Download proof", exact: true })
    .click()
  await expect(dialog.getByRole("alert")).toContainText(
    "Proof temporarily unavailable",
  )
  await expect(
    dialog.getByRole("button", { name: "Download proof", exact: true }),
  ).toBeEnabled()
  failDownload = false
  const download = page.waitForEvent("download")
  await dialog
    .getByRole("button", { name: "Download proof", exact: true })
    .click()
  expect((await download).suggestedFilename()).toBe("proof.png")
  await expect(dialog.getByRole("alert")).toHaveCount(0)
  expect(fileReads - previewReads).toBe(2)
  // PG-016-F001-A003-T001: due order uses approval date, including missing dates.
  await page.keyboard.press("Escape")
  await page.route("**/api/request-workflows/billing", (route) =>
    route.fulfill({
      json: [
        {
          ...payment,
          id: "later",
          serviceName: "Later due",
          approvedAt: "2026-11-12T08:00:00Z",
        },
        {
          ...payment,
          id: "earlier",
          serviceName: "Earlier due",
          approvedAt: "2026-11-01T08:00:00Z",
        },
        {
          ...payment,
          id: "missing-date",
          serviceName: "Unspecified acceptance",
          approvedAt: null,
        },
      ],
    }),
  )
  await page.waitForLoadState("networkidle")
  await page.reload()
  const dueRows = page.locator('section[aria-labelledby="billing-due"] li')
  await expect(dueRows).toHaveCount(3)
  await expect(dueRows.nth(0)).toContainText("Unspecified acceptance")
  await expect(dueRows.nth(1)).toContainText("Earlier due")
  await expect(dueRows.nth(2)).toContainText("Later due")
})

test("[NEX-018] billing loading empty and error states recover on retry", async ({
  page,
}) => {
  await restoreSession(page, "USER")
  let mode: "empty" | "error" = "empty"
  let release: () => void = () => undefined
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route("**/api/request-workflows/billing", async (route) => {
    await gate
    return mode === "error"
      ? route.fulfill({
          status: 503,
          json: { error: "Billing temporarily unavailable" },
        })
      : route.fulfill({ json: [] })
  })
  await page.goto("/billing-logs")
  await expect(
    page.getByRole("status").filter({ hasText: "Loading billing records" }),
  ).toBeVisible()
  release()
  await expect(
    page.getByText("No booking payments due.", { exact: true }),
  ).toBeVisible()
  await expect(
    page.getByText("No booking payments yet.", { exact: true }),
  ).toBeVisible()
  await page.waitForLoadState("networkidle")
  mode = "error"
  await page.reload()
  const failure = page.getByRole("main").getByRole("alert")
  await expect(failure).toContainText("Billing temporarily unavailable")
  await page.waitForLoadState("networkidle")
  mode = "empty"
  await failure.getByRole("button", { name: "Try again" }).click()
  await expect(
    page.getByText("No booking payments due.", { exact: true }),
  ).toBeVisible()
})

for (const role of ["STAFF", "ADMIN", "SUPERADMIN"] as const) {
  test(`[NEX-018] ${role} cannot open Billing Logs or fetch its records`, async ({
    page,
  }) => {
    await restoreSession(page, role)
    let reads = 0
    await page.route("**/api/request-workflows/billing", (route) => {
      reads += 1
      return route.fulfill({ json: [] })
    })
    await page.goto("/billing-logs")
    await expect(page).toHaveURL(/\/module$/)
    await expect(
      page.getByRole("heading", { name: "Billing Logs", exact: true }),
    ).toHaveCount(0)
    expect(reads).toBe(0)
  })
}

test("issued invoices appear alongside existing billing history", async ({
  page,
}) => {
  await restoreSession(page, "USER")
  await page.route("**/api/request-workflows/billing", (route) =>
    route.fulfill({ json: [] }),
  )
  await page.route("**/api/request-workflows/billing/invoices", (route) =>
    route.fulfill({
      json: [
        {
          id: "invoice-1",
          invoiceNumber: "INV-001",
          description: "Design work",
          total: "100.00",
          collected: "25.00",
          outstanding: "75.00",
          dueDate: "2099-01-01T00:00:00.000Z",
          displayStatus: "PARTIALLY_PAID",
        },
      ],
    }),
  )
  await page.goto("/billing-logs")
  const invoices = page.getByRole("list", { name: "Issued invoices" })
  await expect(invoices.getByText(/INV-001 · Due/)).toBeVisible()
  await expect(invoices.getByText("₱75.00")).toBeVisible()
  await expect(page.getByText("No booking payments yet.")).toBeVisible()
})

test("the client can read a closed booking invoice with a zero payable balance", async ({
  page,
}) => {
  await restoreSession(page, "USER")
  const path = "**/api/request-workflows/billing/invoices"
  const invoice = {
    id: "invoice-closed",
    invoiceNumber: "INV-CLOSED",
    description: "Design work",
    currency: "PHP",
    bookingClosed: true,
    total: "100.00",
    collected: "0.00",
    outstanding: "100.00",
    payableBalance: "0.00",
    displayStatus: "OVERDUE",
    dueDate: "2026-11-01",
  }
  await page.route("**/api/request-workflows/billing", (route) =>
    route.fulfill({ json: [] }),
  )
  await page.route(path, (route) => route.fulfill({ json: [invoice] }))
  await page.route(path + "/invoice-closed", (route) =>
    route.fulfill({
      json: {
        ...invoice,
        clientName: "Example Client",
        service: "Design",
        request: "Design work",
        issueDate: "2026-10-25",
        paymentTerms: "",
        checkoutEnabled: false,
        payments: [],
      },
    }),
  )
  await page.goto("/billing-logs")
  const list = page.getByRole("list", { name: "Issued invoices" })
  await expect(list.getByText("Booking closed", { exact: true })).toBeVisible()
  await expect(list.getByRole("listitem")).toContainText(
    /Payable balance\s*₱0\.00/,
  )
  await list.getByRole("button", { name: "View invoice INV-CLOSED" }).click()
  const panel = page.getByRole("dialog", { name: "INV-CLOSED" })
  await expect(
    panel.getByText("Payment collection is closed for this booking."),
  ).toBeVisible()
  await expect(
    panel.getByText("Payable balance", { exact: true }),
  ).toBeVisible()
  await expect(
    panel.getByRole("button", { name: /pay with Xendit/i }),
  ).toHaveCount(0)
})

test("returning from Xendit checks the payment instead of showing the invoice as unpaid", async ({
  page,
}) => {
  await restoreSession(page, "USER")
  await page.route("**/api/request-workflows/billing", (route) =>
    route.fulfill({ json: [] }),
  )
  let paid = false
  let checks = 0
  const invoice = () => ({
    id: "invoice-1",
    invoiceNumber: "INV-001",
    description: "Design",
    total: "125000.00",
    collected: paid ? "125000.00" : "0.00",
    outstanding: paid ? "0.00" : "125000.00",
    dueDate: "2099-01-01",
    displayStatus: paid ? "PAID" : "ISSUED",
  })
  const path = "**/api/request-workflows/billing/invoices"
  await page.route(path, (route) => route.fulfill({ json: [invoice()] }))
  await page.route(path + "/invoice-1", (route) =>
    route.fulfill({
      json: {
        ...invoice(),
        clientName: "Example Client",
        service: "Graphic Design",
        request: "Brand refresh",
        issueDate: "2026-11-01",
        paymentTerms: "",
        checkoutEnabled: true,
        checkoutMode: "xendit-live",
        checkouts: [
          {
            reference: "INVOICE-1",
            amount: "125000.00",
            status: paid ? "SUCCEEDED" : "PENDING",
            exception: null,
            hosted: true,
            isTest: false,
          },
        ],
        payments: [],
      },
    }),
  )
  await page.route(path + "/invoice-1/checkout", (route) => {
    expect(route.request().postDataJSON()).toEqual({
      action: "check",
      reference: "INVOICE-1",
    })
    checks += 1
    paid = true
    return route.fulfill({ json: { status: "verified" } })
  })
  await page.goto("/billing-logs?invoice=invoice-1")
  const panel = page.getByRole("dialog", { name: "INV-001" })
  await expect(panel.getByText("Xendit confirmed your payment.")).toBeVisible()
  await expect(
    panel.getByRole("button", { name: "Return to Xendit" }),
  ).toHaveCount(0)
  await expect(panel.getByText("₱125,000.00").first()).toBeVisible()
  expect(checks).toBeGreaterThan(0)
})

test("client opens invoice details, reviews payment history and downloads the PDF", async ({
  page,
}) => {
  await restoreSession(page, "USER")
  await page.route("**/api/request-workflows/billing", (route) =>
    route.fulfill({ json: [] }),
  )
  const invoice = {
    id: "invoice-1",
    invoiceNumber: "INV-001",
    description: "Design",
    total: "100.00",
    collected: "25.00",
    outstanding: "75.00",
    dueDate: "2099-01-01",
    displayStatus: "PARTIALLY_PAID",
  }
  const path = "**/api/request-workflows/billing/invoices"
  await page.route(path, (route) => route.fulfill({ json: [invoice] }))
  let checkoutStatus = ""
  await page.route(path + "/invoice-1/checkout", (route) => {
    const { action, reference } = route.request().postDataJSON()
    if (action === "succeed") expect(reference).toBe("INVOICE-SIM-123")
    checkoutStatus = action === "start" ? "PENDING" : "SUCCEEDED"
    return route.fulfill({ json: { status: checkoutStatus } })
  })
  await page.route(path + "/invoice-1", (route) =>
    route.fulfill({
      json: {
        ...invoice,
        clientName: "Example Client",
        service: "Graphic Design",
        request: "Brand refresh",
        issueDate: "2026-11-01",
        paymentTerms: "Net 30",
        checkoutEnabled: true,
        checkouts: checkoutStatus
          ? [
              {
                reference: "INVOICE-SIM-123",
                amount: "75.00",
                status: checkoutStatus,
                exception: null,
              },
            ]
          : [],
        payments: [
          {
            amount: "25.00",
            paidAt: "2026-11-05",
            source: "Invoice payment",
            method: "Bank transfer",
            reference: "REF-1",
          },
        ],
      },
    }),
  )
  await page.route(path + "/invoice-1/pdf", (route) =>
    route.fulfill({
      contentType: "application/pdf",
      body: "%PDF-1.4\n%%EOF\n",
    }),
  )
  await page.goto("/billing-logs")
  await page.setViewportSize({ width: 390, height: 844 })
  const list = page.getByRole("list", { name: "Issued invoices" })
  await expect(list).toBeVisible()
  expect(
    await list.evaluate(
      (element) => element.scrollWidth <= element.clientWidth,
    ),
  ).toBe(true)
  const title = await list.getByText("Design", { exact: true }).boundingBox()
  expect(title).not.toBeNull()
  await page.mouse.click(title!.x + 4, title!.y + title!.height / 2)
  const panel = page.getByRole("dialog", { name: "INV-001" })
  await expect(panel.getByText("Graphic Design")).toBeVisible()
  await expect(panel.getByText("Net 30")).toBeVisible()
  await expect(panel.getByText(/Bank transfer.*REF-1/)).toBeVisible()
  await panel.getByRole("button", { name: "Pay invoice (sandbox)" }).click()
  await panel.getByRole("button", { name: /Simulate payment of/ }).click()
  await expect(
    panel.getByRole("list", { name: "Sandbox payment history" }),
  ).toContainText("succeeded")
  await expect(panel.getByText(/Bank transfer.*REF-1/)).toBeVisible()
  await panel.getByRole("button", { name: "Preview PDF" }).click()
  const preview = page.getByRole("dialog", { name: "Invoice PDF preview" })
  await expect(preview.getByTitle("Invoice PDF for INV-001")).toHaveAttribute(
    "src",
    /^blob:/,
  )
  await preview.getByRole("button", { name: "Close", exact: true }).click()
  await expect(preview).toHaveCount(0)
  const started = page.waitForEvent("download")
  await panel.getByRole("button", { name: "Download PDF" }).click()
  expect((await started).suggestedFilename()).toBe("INV-001.pdf")
})
