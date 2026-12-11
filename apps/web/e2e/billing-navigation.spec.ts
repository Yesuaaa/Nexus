import { expect, test, type Locator } from "@playwright/test"
import { configureRegressionTest, restoreSession } from "./regression-support"

configureRegressionTest()
test.setTimeout(120_000)
async function expectSelectLabelFits(trigger: Locator) {
  await expect(trigger).toBeVisible()
  await expect
    .poll(() =>
      trigger.evaluate((control) => {
        const label = control.querySelector(":scope > span")
        const icon = control.querySelector(":scope > svg")
        if (!label || !icon || !label.textContent?.trim()) return false
        const range = document.createRange()
        range.selectNodeContents(label)
        const button = control.getBoundingClientRect()
        const chevron = icon.getBoundingClientRect()
        return (
          Array.from(range.getClientRects()).every(
            (line) =>
              line.left >= button.left - 1 &&
              line.right <= chevron.left + 1 &&
              line.top >= button.top - 1 &&
              line.bottom <= button.bottom + 1,
          ) &&
          label.scrollWidth <= label.clientWidth + 1 &&
          label.scrollHeight <= label.clientHeight + 1
        )
      }),
    )
    .toBe(true)
}

const routes = [
  ["overview", "Overview"],
  ["management/invoices", "Invoices"],
  ["management/payments", "Payments"],
  ["management/recurring-billing", "Recurring Billing"],
  ["reports/expenses/records", "Expense Records"],
  ["reports/revenue", "Revenue Overview"],
  ["reports/collections", "Collections"],
  ["reports/receivables", "Receivables"],
  ["reports/expenses/overview", "Expense Overview"],
  ["reports/payroll", "Payroll Report"],
  ["settings", "Billing Settings"],
] as const

for (const role of ["ADMIN", "SUPERADMIN"] as const) {
  test(`${role} can open Billing and navigate each page`, async ({ page }) => {
    await restoreSession(page, role)
    await page.route("**/api/billing/invoices**", async (route) =>
      route.fulfill({ json: { rows: [], page: 1, pageSize: 10, total: 0 } }),
    )
    await page.goto("/module")
    await expect(
      page.getByRole("link", { name: "Open Billing & Finance workspace" }),
    ).toBeVisible()
    await page
      .getByRole("link", { name: "Open Billing & Finance workspace" })
      .focus()
    await page.keyboard.press("Enter")
    await expect(page).toHaveURL(/billing-finance\/overview$/)
    const sidebar = page.getByRole("complementary", {
      name: "Primary navigation",
    })
    await page.waitForLoadState("networkidle")
    for (const [path, title] of routes) {
      await page.goto(`/billing-finance/${path}`)
      await expect(
        page.getByRole("heading", { name: title, exact: true }).first(),
      ).toBeVisible()
      await expect(
        page.getByRole("navigation", { name: "Breadcrumb" }),
      ).toContainText(
        path === "settings"
          ? "Settings"
          : path === "reports/payroll"
            ? "Payroll"
            : title.replace(/^(Expense|Revenue) /, ""),
      )
      await expect(
        sidebar.getByRole("link", {
          name:
            path === "reports/payroll"
              ? "Payroll Overview"
              : path === "reports/collections" || path === "reports/receivables"
                ? title + " Overview"
                : path === "settings"
                  ? "Settings"
                  : title,
          exact: true,
        }),
      ).toHaveAttribute("aria-current", "page")
      await page.waitForLoadState("networkidle")
      await page.reload()
      await expect(page).toHaveURL(`/billing-finance/${path}`)
      await page.waitForLoadState("networkidle")
    }
    for (const [parent, child] of [
      ["management", "invoices"],
      ["reports", "revenue"],
    ]) {
      await page.goto(`/billing-finance/${parent}`)
      await expect(page).toHaveURL(new RegExp(`${parent}/${child}$`))
      await page.waitForLoadState("networkidle")
    }
  })
}
for (const role of ["STAFF", "USER"] as const) {
  test(`${role} cannot open Billing`, async ({ page }) => {
    await restoreSession(page, role)
    await page.goto("/billing-finance/overview")
    await expect(page).not.toHaveURL(/billing-finance/)
  })
}

test("Billing dropdown labels fit on desktop, tablet, and phone", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  await page.route("**/api/billing/invoices**", (route) =>
    route.fulfill({ json: { rows: [], page: 1, pageSize: 10, total: 0 } }),
  )
  for (const [path, title] of [
    ...routes,
    ["reports/revenue/records", "Revenue Records"],
  ] as const) {
    await page.waitForLoadState("networkidle")
    await page.goto("/billing-finance/" + path)
    await expect(
      page.getByRole("heading", { name: title, exact: true }).first(),
    ).toBeVisible()
    const main = page.getByRole("main")
    if (
      path.startsWith("reports/") &&
      path !== "reports/revenue" &&
      path !== "reports/expenses/records" &&
      ![
        "reports/collections",
        "reports/receivables",
        "reports/payroll",
      ].includes(path)
    )
      await expect(
        main.getByRole("button", { name: "Download CSV" }),
      ).toBeVisible()
    for (const width of [1280, 768, 390]) {
      await page.setViewportSize({ width, height: 900 })
      for (const control of await main.getByRole("combobox").all())
        await expectSelectLabelFits(control)
      await expect
        .poll(() =>
          page.evaluate(
            () => document.documentElement.scrollWidth <= window.innerWidth,
          ),
        )
        .toBe(true)
    }
  }
})

test("invoice list loads, searches, paginates and reports errors", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  await page.route("**/api/billing/invoices**", async (route) => {
    const url = new URL(route.request().url())
    const search = url.searchParams.get("search")
    const pageNumber = Number(url.searchParams.get("page") || 1)
    if (search === "error")
      return route.fulfill({
        status: 500,
        json: { error: "Unable to load invoices" },
      })
    const rows =
      search === "none"
        ? []
        : [
            {
              id: "inv1",
              invoiceNumber: pageNumber === 2 ? "INV-002" : "INV-001",
              client: {
                fullName: "Example Client",
                email: "client@example.test",
              },
              request: { title: "Design", service: { name: "Graphic Design" } },
              description: "Graphic Design services",
              dueDate: "2099-01-01T00:00:00Z",
              total: "100.00",
              outstanding: "75.00",
              displayStatus: "PARTIALLY_PAID",
            },
          ]
    return route.fulfill({
      json: {
        rows,
        total: search === "none" ? 0 : 11,
        page: pageNumber,
        pageSize: 10,
      },
    })
  })
  await page.goto("/billing-finance/management/invoices")
  await expect(
    page
      .getByRole("table", { name: "Invoices" })
      .getByRole("cell", { name: "INV-001", exact: true }),
  ).toHaveCSS("font-size", "12px")
  await expect(page.getByRole("button", { name: "Clear filters" })).toHaveCount(
    0,
  )
  const invoiceTable = page.getByRole("table", { name: "Invoices" })
  await expect(
    invoiceTable.getByRole("cell", { name: "Graphic Design", exact: true }),
  ).toHaveCSS("text-align", "center")
  await expect(invoiceTable.getByText("Graphic Design services")).toHaveCount(0)
  for (const column of ["Service", "Due Date", "Status", "Actions"]) {
    await expect(
      invoiceTable.getByRole("columnheader", { name: column, exact: true }),
    ).toHaveCSS("text-align", "center")
  }
  const header = await invoiceTable
    .getByRole("columnheader", { name: "Actions" })
    .boundingBox()
  const button = await invoiceTable
    .getByRole("button", { name: "View invoice INV-001" })
    .boundingBox()
  const row = await invoiceTable
    .getByRole("row")
    .filter({ hasText: "INV-001" })
    .boundingBox()
  expect(header && button && row).toBeTruthy()
  expect(
    Math.abs(header!.x + header!.width / 2 - button!.x - button!.width / 2),
  ).toBeLessThan(1)
  expect(
    Math.abs(row!.y + row!.height / 2 - button!.y - button!.height / 2),
  ).toBeLessThan(1)
  await expect(page.getByText("₱75.00")).toBeVisible()
  await page.getByRole("button", { name: "Page 2", exact: true }).click()
  await expect(page.getByText("INV-002")).toBeVisible()
  const search = page.getByRole("searchbox", { name: "Search invoices" })
  await search.fill("none")
  await expect(page.getByText("No invoices found")).toBeVisible()
  await page.getByRole("button", { name: "Clear filters" }).click()
  await expect(search).toHaveValue("")
  await expect(invoiceTable.getByText("INV-001", { exact: true })).toBeVisible()
  await expect(page.getByRole("button", { name: "Clear filters" })).toHaveCount(
    0,
  )
  await search.fill("error")
  await expect(
    page.getByRole("table", { name: "Invoices" }).getByRole("alert"),
  ).toContainText("Unable to load invoices")
})

test("Billing disclosures use route-aware expansion and active states", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  await page.route("**/api/billing/invoices**", (route) =>
    route.fulfill({ json: { rows: [], page: 1, pageSize: 10, total: 0 } }),
  )
  const sidebar = page.getByRole("complementary", {
    name: "Primary navigation",
  })
  for (const [path, group, child] of [
    ["overview", "Billing & Finance", "Overview"],
    ["management/invoices", "Management", "Invoices"],
    ["management/payments", "Management", "Payments"],
    ["management/recurring-billing", "Management", "Recurring Billing"],
    ["expenses", "Reports", "Expense Records"],
    ["reports/revenue", "Revenue", "Revenue Overview"],
    ["reports/collections", "Collections", "Collections Overview"],
    ["reports/receivables", "Receivables", "Receivables Overview"],
    ["reports/expense-summary", "Reports", "Expense Overview"],
    ["reports/payroll", "Payroll", "Payroll Overview"],
  ]) {
    await page.goto(`/billing-finance/${path}`)
    if (group === "Management") {
      const billing = sidebar.getByRole("button", {
        name: "Billing & Finance",
        exact: true,
      })
      await expect(billing).toHaveAttribute("aria-expanded", "true")
      const controls = await billing.getAttribute("aria-controls")
      const items = sidebar.locator('[id="' + controls + '"]')
      await expect(
        items.getByRole("link", { name: "Overview", exact: true }),
      ).toBeVisible()
      await expect(
        items.getByRole("button", { name: "Management", exact: true }),
      ).toBeVisible()
    }
    await expect(
      sidebar.getByRole("button", { name: group, exact: true }),
    ).toHaveAttribute("aria-expanded", "true")
    await expect(
      sidebar.getByRole("link", { name: child, exact: true }),
    ).toHaveAttribute("aria-current", "page")
    await page.waitForLoadState("networkidle")
    await page.reload()
    await expect(
      sidebar.getByRole("button", { name: group, exact: true }),
    ).toHaveAttribute("aria-expanded", "true")
    await page.waitForLoadState("networkidle")
  }
  for (const [legacy, section] of [
    ["billing-configuration", "billing-defaults"],
    ["payment-methods", "payment-methods"],
    ["invoice-numbering", "invoice-numbering"],
  ]) {
    await page.goto("/billing-finance/settings/" + legacy)
    await expect(page).toHaveURL(
      new RegExp("/billing-finance/settings#" + section + "$"),
    )
    const label = section.replaceAll("-", " ")
    await expect(
      page.getByRole("tab", { name: new RegExp(label, "i") }),
    ).toHaveAttribute("aria-selected", "true")
    await expect(
      page.getByRole("tabpanel", { name: label, exact: false }),
    ).toBeVisible()
    await page.waitForLoadState("networkidle")
  }
  await expect(
    sidebar.getByRole("link", { name: "Settings", exact: true }),
  ).toHaveAttribute("aria-current", "page")
  await expect(
    sidebar.getByRole("link", { name: "Calendar", exact: true }),
  ).toBeVisible()
  await expect(
    sidebar.getByRole("link", { name: "Internal Messages", exact: true }),
  ).toBeVisible()
})

test("Admin records an invoice payment from the detail panel", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  let saved = false
  await page.route("**/api/billing/invoices**", async (route) => {
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON() as {
        amount: string
        paidAt: string
        idempotencyKey: string
        reference: string
      }
      expect(body.amount).toBe("25.00")
      expect(body.paidAt).toBe("2026-11-24")
      expect(body.idempotencyKey).toMatch(/^[0-9a-f-]{36}$/)
      if (body.reference === "duplicate-fixture-receipt")
        return route.fulfill({
          status: 409,
          json: {
            error:
              "This receipt reference is already recorded. If one transfer pays several invoices, record each part with its own reference suffix (for example BDO-555-A and BDO-555-B).",
          },
        })
      saved = true
      return route.fulfill({ status: 201, json: { created: true } })
    }
    return route.fulfill({
      json: {
        rows: [
          {
            id: "invoice-1",
            invoiceNumber: "INV-001",
            client: { fullName: "Example", email: "client@example.test" },
            request: { title: "Design" },
            description: "Design work",
            projectId: null,
            status: "ISSUED",
            version: 1,
            issueDate: "2026-11-01T00:00:00Z",
            dueDate: "2099-01-01T00:00:00Z",
            total: "100.00",
            collected: "0.00",
            outstanding: "100.00",
            displayStatus: "ISSUED",
            payments: [],
            workflowPayment: null,
          },
        ],
        page: 1,
        pageSize: 10,
        total: 1,
      },
    })
  })
  let captured = false
  await page.route("**/api/billing/invoices/invoice-1/delivery**", (route) => {
    if (route.request().method() === "POST") {
      expect(route.request().postDataJSON().recipient).toBe(
        "client@example.test",
      )
      captured = true
      return route.fulfill({ json: { outcome: "SIMULATED" } })
    }
    return route.fulfill({
      json: {
        enabled: true,
        recipient: "client@example.test",
        total: captured ? 1 : 0,
        pageSize: 10,
        rows: captured
          ? [
              {
                id: "delivery-1",
                kind: "INVOICE",
                outcome: "SIMULATED",
                recipient: "client@example.test",
                createdAt: "2026-12-02T00:00:00Z",
              },
            ]
          : [],
      },
    })
  })
  await page.goto("/billing-finance/management/invoices")
  await page.getByRole("button", { name: "View invoice" }).click()
  await expect(page.getByRole("tab", { name: "Details" })).toHaveAttribute(
    "aria-selected",
    "true",
  )
  await expect(
    page.getByRole("button", { name: "Send invoice (local simulation)" }),
  ).toHaveCount(0)
  await page.getByRole("tab", { name: "Delivery" }).click()
  await expect(
    page.getByRole("button", { name: "Record payment" }),
  ).toHaveCount(0)
  await page
    .getByRole("button", { name: "Send invoice (local simulation)" })
    .click()
  await expect(
    page.getByRole("list", { name: "Delivery history" }),
  ).toContainText("Captured locally")
  await page.getByRole("tab", { name: "Details" }).click()
  await expect(page.getByRole("button", { name: "Record payment" })).toHaveCSS(
    "font-size",
    "12px",
  )
  await page.getByRole("button", { name: "Record payment" }).click()
  await page.getByLabel("Amount (PHP)").fill("25.00")
  await page.getByLabel("Payment date").fill("2026-11-24")
  await page
    .getByLabel("Reference (optional)")
    .fill("duplicate-fixture-receipt")
  await page.getByRole("button", { name: "Save payment" }).click()
  await expect(
    page.getByRole("dialog", { name: "INV-001" }).getByRole("alert"),
  ).toContainText(
    "This receipt reference is already recorded. If one transfer pays several invoices, record each part with its own reference suffix",
  )
  expect(saved).toBe(false)
  await page.getByLabel("Reference (optional)").fill("unused-fixture-receipt")
  await page.getByRole("button", { name: "Save payment" }).click()
  await expect.poll(() => saved).toBe(true)
  await expect(page.getByRole("dialog", { name: "INV-001" })).toHaveCount(0)
})

for (const appearance of ["light", "dark"] as const) {
  test(`Admin recovers an invoice draft submission in ${appearance}`, async ({
    page,
  }) => {
    await restoreSession(page, "ADMIN")
    await page.route("**/api/auth/settings", (route) =>
      route.fulfill({ json: { preferences: { appearance }, sessions: [] } }),
    )
    let attempts = 0
    let pendingBody: unknown
    let saved = false
    const invoice = {
      id: "invoice-1",
      invoiceNumber: "INV-CLAIM-01",
      status: "DRAFT",
      displayStatus: "DRAFT",
      version: 0,
      description: "Design work",
      requestId: "request-1",
      request: {
        title: "Design",
        referenceNumber: "REQ-1",
        status: "PENDING",
        project: null,
      },
      client: { fullName: "Fixture Client", email: "client@example.test" },
      projectId: "project-1",
      quotationId: null,
      issueDate: "2026-11-24T00:00:00Z",
      dueDate: "2026-12-24T00:00:00Z",
      total: "120.50",
      collected: "0.00",
      outstanding: "120.50",
      payments: [],
      workflowPayment: null,
    }
    await page.route("**/api/billing/requests**", (route) =>
      route.fulfill({
        json: {
          rows: [
            {
              id: "request-1",
              title: "Design",
              referenceNumber: "REQ-1",
              client: {
                fullName:
                  "Metropolitan Creative Strategy and International Development Corporation",
                email: "client@example.test",
              },
              project: { id: "project-1", name: "Brand launch" },
              workflow: null,
            },
          ],
          page: 1,
          pageSize: 10,
          total: 1,
        },
      }),
    )
    await page.route("**/api/billing/invoices**", async (route) => {
      if (route.request().method() === "POST") {
        const body = route.request().postDataJSON() as {
          requestId: string
          projectId: string
          items: { description: string; quantity: number; unitPrice: string }[]
          description: string
          idempotencyKey: string
        }
        expect(body.requestId).toBe("request-1")
        expect(body.projectId).toBe("project-1")
        expect(body.items).toEqual([
          { description: "Design", quantity: 1, unitPrice: "120.50" },
        ])
        expect(body.description).toBe("Design work")
        expect(body.idempotencyKey).toMatch(/^[a-f0-9-]{36}$/i)
        attempts++
        if (attempts === 1) {
          pendingBody = body
          return route.abort("failed")
        }
        expect(body).toEqual(pendingBody)
        if (attempts === 2) {
          return route.fulfill({
            status: 409,
            json: {
              error:
                "Invoice submission key was already used for different input",
            },
          })
        }
        saved = true
        return route.fulfill({ status: 200, json: { invoice } })
      }
      return route.fulfill({
        json: {
          rows: saved ? [invoice] : [],
          page: 1,
          pageSize: 10,
          total: saved ? 1 : 0,
        },
      })
    })
    await page.goto("/billing-finance/management/invoices")
    await page.getByRole("button", { name: "Create invoice" }).click()
    if (appearance === "dark")
      await page.setViewportSize({ width: 390, height: 844 })
    const requestSelect = page.getByRole("combobox", {
      name: "Service request",
    })
    await expect(requestSelect).toContainText("Choose a service request")
    await requestSelect.press("Enter")
    const option = page.getByRole("option", {
      name: "Metropolitan Creative Strategy and International Development Corporation · REQ-1",
    })
    await expect(option).toBeVisible()
    await option.click()
    await expect(requestSelect).toContainText(
      "Metropolitan Creative Strategy and International Development Corporation · REQ-1",
    )
    await expectSelectLabelFits(requestSelect)
    await page.getByRole("combobox", { name: "Project", exact: true }).click()
    await page
      .getByRole("option", { name: "Brand launch", exact: true })
      .click()
    await page.getByLabel("Description", { exact: true }).fill("Design work")
    await page.getByLabel("Item 1 description").fill("Design")
    await page.getByLabel("Unit price (PHP)").fill("120.50")
    await page.getByLabel("Issue date").fill("2026-11-24")
    await page.locator("#draft-due").fill("2026-12-24")
    await page.getByRole("button", { name: "Save draft" }).click()
    await expect(
      page.getByRole("button", { name: "Retry draft" }),
    ).toBeEnabled()
    await page.reload()
    await page.getByRole("button", { name: "Create invoice" }).click()
    await expect(page.getByText("Design work", { exact: true })).toBeVisible()
    await page.getByRole("button", { name: "Retry draft" }).click()
    await expect(page.getByRole("alert")).toContainText(
      "Invoice submission key was already used",
    )
    await page.getByRole("button", { name: "Retry draft" }).click()
    await expect(
      page.getByRole("cell", { name: "INV-CLAIM-01", exact: true }),
    ).toBeVisible()
    await page
      .getByRole("button", { name: "View invoice INV-CLAIM-01" })
      .click()
    await expect(
      page.getByRole("dialog", { name: "INV-CLAIM-01" }),
    ).toBeVisible()
    expect(attempts).toBe(3)
  })
}

test("a refused or unconfirmed invoice goes back to the filled form", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  await page.route("**/api/billing/requests**", (route) =>
    route.fulfill({
      json: {
        rows: [
          {
            id: "request-1",
            title: "Design",
            referenceNumber: "REQ-1",
            client: {
              fullName: "Fixture Client",
              email: "client@example.test",
            },
            project: null,
            workflow: null,
          },
        ],
        page: 1,
        pageSize: 10,
        total: 1,
      },
    }),
  )
  const keys: string[] = []
  await page.route("**/api/billing/invoices**", (route) => {
    if (route.request().method() !== "POST")
      return route.fulfill({
        json: { rows: [], page: 1, pageSize: 10, total: 0 },
      })
    const body = route.request().postDataJSON() as {
      requestId: string
      description: string
      idempotencyKey: string
    }
    expect(body).not.toHaveProperty("request")
    expect(body.requestId).toBe("request-1")
    expect(body.description).toBe("Design work")
    keys.push(body.idempotencyKey)
    if (keys.length === 1)
      return route.fulfill({
        status: 400,
        json: { error: "Invalid invoice items" },
      })
    if (keys.length === 2) return route.abort("failed")
    return route.fulfill({ status: 201, json: { invoice: { id: "new" } } })
  })
  const panel = page.getByRole("dialog", { name: "Create invoice" })
  const expectFilled = async () => {
    await expect(panel.getByLabel("Item 1 description")).toHaveValue("Design")
    await expect(panel.getByLabel("Description", { exact: true })).toHaveValue(
      "Design work",
    )
    await expect(
      panel.getByRole("combobox", { name: "Service request" }),
    ).toContainText("Fixture Client · REQ-1")
    await expect(
      panel.getByRole("button", { name: "Retry draft" }),
    ).toHaveCount(0)
  }
  await page.goto("/billing-finance/management/invoices")
  await page.getByRole("button", { name: "Create invoice" }).click()
  await panel.getByRole("combobox", { name: "Service request" }).click()
  await page.getByRole("option", { name: "Fixture Client · REQ-1" }).click()
  await panel.getByLabel("Description", { exact: true }).fill("Design work")
  await panel.getByLabel("Item 1 description").fill("Design")
  await panel.getByLabel("Unit price (PHP)").fill("120.50")
  await panel.getByLabel("Issue date").fill("2026-11-24")
  await panel.locator("#draft-due").fill("2026-12-24")

  // Certainly refused: the error shows and everything typed is still there.
  await panel.getByRole("button", { name: "Save draft" }).click()
  await expect(panel.getByRole("alert")).toContainText("Invalid invoice items")
  await expectFilled()

  // Lost response: retrying or editing the saved details are both offered.
  await panel.getByRole("button", { name: "Save draft" }).click()
  await expect(panel.getByRole("button", { name: "Retry draft" })).toBeVisible()
  await page.reload()
  await page.getByRole("button", { name: "Create invoice" }).click()
  await panel.getByRole("button", { name: "Edit saved details" }).click()
  await expect(
    panel.getByText(/An earlier attempt may already have created this invoice/),
  ).toBeVisible()
  await expectFilled()
  await panel.getByRole("button", { name: "Save draft" }).click()
  await expect(panel).toHaveCount(0)
  expect(new Set(keys).size).toBe(3)
})

test("payments page shows distinct sources and payment details", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  await page.route("**/api/billing/payments**", (route) =>
    route.fulfill({
      json: {
        rows: [
          {
            id: "pay1",
            source: "COMMENCEMENT",
            clientName: "Example Client",
            amount: "30.00",
            invoiceNumber: null,
            allocation: "UNALLOCATED",
            paidAt: "2026-11-01T16:30:00.000Z",
            reference: "REF-1",
            status: "VERIFIED",
            sandbox: false,
          },
        ],
        page: 1,
        pageSize: 10,
        total: 1,
      },
    }),
  )
  await page.route("**/api/billing/payments/summary", (route) =>
    route.fulfill({
      json: { collected: "30.00", allocated: "0.00", unallocated: "30.00" },
    }),
  )
  await page.goto("/billing-finance/management/payments")
  const clear = page.getByRole("button", { name: "Clear filters" })
  const search = page.getByRole("searchbox", { name: "Search payments" })
  await expect(clear).toHaveCount(0)
  await search.fill("Example")
  await clear.click()
  await expect(search).toHaveValue("")
  await expect(clear).toHaveCount(0)
  await expect(page.getByText("Example Client")).toBeVisible()
  await expect(
    page
      .getByRole("table", { name: "Payments" })
      .getByRole("cell", { name: "Example Client", exact: true }),
  ).toHaveCSS("font-size", "12px")
  await expect(
    page
      .getByRole("table", { name: "Payments" })
      .getByText("Unallocated", { exact: true }),
  ).toBeVisible()
  await expect(page.getByText("₱30.00").first()).toBeVisible()
  await expect(page.getByText("Nov 2, 2026", { exact: true })).toBeVisible()
  await page
    .getByRole("button", { name: "View payment for Example Client" })
    .click()
  await expect(
    page.getByRole("dialog", { name: "Payment details" }),
  ).toContainText("REF-1")
})

test("Admin records an expense", async ({ page }) => {
  await restoreSession(page, "ADMIN")
  let saved = false
  let firstSubmission: string | null = null
  await page.route("**/api/billing/expenses**", (route) => {
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON() as {
        idempotencyKey: string
        amount: string
        category: string
      }
      expect(body.amount).toBe("25.50")
      expect(body.category).toBe("Software")
      expect(body.idempotencyKey).toMatch(/^[a-f0-9-]{36}$/)
      if (!firstSubmission) {
        firstSubmission = route.request().postData()
        saved = true
        return route.abort("timedout")
      }
      expect(route.request().postData()).toBe(firstSubmission)
      return route.fulfill({
        status: 200,
        json: { expense: { id: "expense-1" } },
      })
    }
    return route.fulfill({
      json: {
        rows: saved
          ? [
              {
                id: "expense-1",
                description: "Cloud service",
                category: "Software",
                amount: "25.50",
                expenseDate: "2026-11-24",
                createdBy: {
                  fullName: "Demo Admin",
                  email: "admin@example.test",
                },
              },
            ]
          : [],
        total: saved ? 1 : 0,
        page: 1,
        pageSize: 10,
      },
    })
  })
  await page.goto("/billing-finance/expenses")
  const search = page.getByRole("searchbox", { name: "Search expenses" })
  const toolbarClear = page.getByRole("button", { name: "Clear filters" })
  await expect(toolbarClear).toHaveCount(0)
  await search.fill("Software")
  await toolbarClear.click()
  await expect(search).toHaveValue("")
  await expect(toolbarClear).toHaveCount(0)
  await page.getByRole("button", { name: "Add Expense" }).click()
  const panel = page.getByRole("dialog", { name: "Record expense" })
  await expect(panel.getByLabel("Description")).toHaveCSS("font-size", "12px")
  await expect(panel.getByLabel("Amount (PHP)")).toHaveCSS("font-size", "12px")
  await panel.getByLabel("Description").fill("Cloud service")
  await panel.getByLabel("Category", { exact: true }).fill("Software")
  await panel.getByLabel("Amount (PHP)").fill("25.50")
  await panel.getByLabel("Expense date").fill("2026-11-24")
  await panel.getByRole("button", { name: "Save expense" }).click()
  await expect(
    panel.getByText(/This expense may already be recorded/),
  ).toBeVisible()
  await page.reload()
  await page.getByRole("button", { name: "Add Expense" }).click()
  await expect(
    panel.getByText(/This expense may already be recorded/),
  ).toBeVisible()
  await panel.getByRole("button", { name: /Retry/ }).click()
  await expect(panel).toBeHidden()
  const table = page.getByRole("table", { name: "Expenses" })
  await expect(table.getByText("Software", { exact: true })).toHaveCSS(
    "background-color",
    "rgb(232, 238, 249)",
  )
  await expect(
    table.getByRole("button", { name: "Edit Cloud service" }),
  ).toBeVisible()
  await table.getByRole("button", { name: "Delete Cloud service" }).click()
  await expect(
    page.getByRole("dialog", { name: "Delete expense?" }),
  ).toBeVisible()
})

test("Admin can persist billing configuration", async ({ page }) => {
  await restoreSession(page, "ADMIN")
  let saved = false
  await page.route("**/api/billing/settings", (route) => {
    if (route.request().method() === "PATCH") {
      const body = route.request().postDataJSON() as {
        defaultDueDays: number
        invoicePrefix: string
        reminderOffset: number
      }
      expect(body.defaultDueDays).toBe(14)
      expect(body.invoicePrefix).toBe("INV")
      expect(body.reminderOffset).toBe(-3)
      saved = true
      return route.fulfill({ json: { configuration: { ...body, version: 1 } } })
    }
    return route.fulfill({
      json: {
        configuration: {
          defaultTerms: "Net 30",
          defaultDueDays: 30,
          invoicePrefix: "INV",
          version: 0,
        },
        methods: [],
      },
    })
  })
  await page.goto("/billing-finance/settings/billing-configuration")
  await page.getByLabel("Default due period (days)").fill("14")
  await page.getByLabel("Payment reminder offset").fill("-3")
  await page.getByRole("tab", { name: "Payment methods", exact: true }).click()
  await expect(
    page.getByRole("tabpanel", { name: "Payment methods", exact: true }),
  ).toBeVisible()
  await page
    .getByRole("tab", { name: "Invoice numbering", exact: true })
    .click()
  await expect(
    page.getByRole("button", { name: "Save numbering" }),
  ).toBeVisible()
  await page.getByRole("tab", { name: "Billing defaults", exact: true }).click()
  await expect(page.getByLabel("Default due period (days)")).toHaveValue("14")
  await page.getByRole("button", { name: "Save settings" }).click()
  await expect.poll(() => saved).toBe(true)
})

test("finance overview and reports display server totals", async ({ page }) => {
  await restoreSession(page, "SUPERADMIN")
  await page.route("**/api/billing/overview", (route) =>
    route.fulfill({
      json: {
        totals: {
          invoiced: "100.00",
          collected: "25.00",
          outstanding: "75.00",
          overdue: "0.00",
          current: "75.00",
          unallocated: "0.00",
          expenses: "0.00",
          netCollections: "25.00",
          monthlyExpenses: "0.00",
        },
        aging: ["0.00", "0.00", "0.00", "0.00"],
        performance: [
          { month: "2026-11", collections: "25.00", expenses: "4.00" },
        ],
        activity: [
          {
            id: "p1",
            reference: "PAY-1",
            description: "Acme",
            type: "Payment",
            amount: "25.00",
            status: "Received",
            date: "2026-11-24T00:00:00Z",
          },
          {
            id: "e1",
            reference: "EXP-1",
            description: "Hosting",
            type: "Expense",
            amount: "4.00",
            status: "Recorded",
            date: "2026-11-23T00:00:00Z",
          },
        ],
        recentPayments: [],
        outstandingInvoices: [],
        unallocated: [],
      },
    }),
  )
  await page.route("**/api/billing/reports/revenue**", (route) =>
    route.fulfill({
      json: {
        metrics: [
          {
            label: "Total Billed",
            value: "100.00",
            description: "Issued in period",
            money: true,
          },
        ],
        chartTitle: "Billed vs Collected",
        breakdownTitle: "Revenue by Client",
        series: ["Billed", "Collected"],
        aging: [],
        columns: ["Issue Date", "Billed"],
        rows: [{ id: "i1", cells: ["2026-11-01", "100.00"] }],
        chart: [{ label: "2026-11", first: "100.00", second: "0.00" }],
        breakdown: [{ label: "Client", value: "100.00" }],
      },
    }),
  )
  await page.goto("/billing-finance/overview")
  await expect(page.getByText("₱100.00")).toBeVisible()
  await expect(page.getByRole("img", { name: /Collections/ })).toBeVisible()
  await page.getByRole("searchbox", { name: "Search activity" }).fill("Hosting")
  await expect(page.getByRole("cell", { name: "EXP-1" })).toHaveCSS(
    "font-size",
    "12px",
  )
  await expect(page.getByText("PAY-1")).toHaveCount(0)
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(
    page.getByRole("heading", { name: "Outstanding Receivables" }),
  ).toBeVisible()
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    )
    .toBe(true)
  await page.goto("/billing-finance/reports/revenue")
  await expect(
    page.getByRole("region", { name: "Records preview" }),
  ).toBeVisible()
  await expect(
    page.getByRole("region", { name: "Revenue summary" }),
  ).toContainText("₱100.00")
  await page.getByRole("button", { name: "Open navigation menu" }).click()
  await page.getByRole("link", { name: "Revenue Records", exact: true }).click()
  await expect(
    page.getByRole("table", { name: "Revenue report" }),
  ).toContainText("2026-11-01")
})

test("Superadmin settings are read-only", async ({ page }) => {
  await restoreSession(page, "SUPERADMIN")
  await page.goto("/billing-finance/settings/billing-configuration")
  await expect(page.getByText("Read-only access.")).toBeVisible()
  await expect(
    page.getByText("Default due period", { exact: true }),
  ).toBeVisible()
  await expect(page.getByLabel("Default due period (days)")).toHaveCount(0)
  await expect(page.getByRole("button", { name: "Save settings" })).toHaveCount(
    0,
  )
})

test("Admin can change a draft service request", async ({ page }) => {
  await restoreSession(page, "ADMIN")
  let saved = false
  await page.route("**/api/billing/requests**", (route) =>
    route.fulfill({
      json: {
        rows: [
          {
            id: "request-2",
            title: "New request",
            referenceNumber: "REQ-2",
            client: { fullName: "Other Client", email: "other@example.test" },
            project: null,
            workflow: null,
          },
        ],
        page: 1,
        pageSize: 10,
        total: 1,
      },
    }),
  )
  await page.route("**/api/billing/invoices**", (route) => {
    if (route.request().method() === "PATCH") {
      const body = route.request().postDataJSON() as {
        requestId: string
        version: number
      }
      expect(body.requestId).toBe("request-2")
      expect(body.version).toBe(0)
      saved = true
      return route.fulfill({ json: { invoice: { id: "invoice-1" } } })
    }
    return route.fulfill({
      json: {
        rows: [
          {
            id: "invoice-1",
            requestId: "request-1",
            quotationId: null,
            invoiceNumber: "INV-001",
            client: { fullName: "Example", email: "client@example.test" },
            request: {
              title: "Old request",
              referenceNumber: "REQ-1",
              project: null,
            },
            description: "Design work",
            projectId: null,
            status: "DRAFT",
            version: 0,
            issueDate: "2026-11-01T00:00:00Z",
            dueDate: "2026-12-01T00:00:00Z",
            total: "100.00",
            collected: "0.00",
            outstanding: "100.00",
            displayStatus: "DRAFT",
            payments: [],
            workflowPayment: null,
          },
        ],
        page: 1,
        pageSize: 10,
        total: 1,
      },
    })
  })
  await page.goto("/billing-finance/management/invoices")
  await page.getByRole("button", { name: "View invoice" }).click()
  await page.getByRole("button", { name: "Edit draft" }).click()
  await page.getByRole("combobox", { name: "Service request" }).click()
  await page.getByRole("option", { name: "Other Client · REQ-2" }).click()
  await page.getByRole("button", { name: "Save draft" }).click()
  await expect.poll(() => saved).toBe(true)
})

test("finance overview shows an error and retries without fake totals", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  let fail = true
  await page.route("**/api/billing/overview", async (route) => {
    if (fail)
      return route.fulfill({
        status: 500,
        json: { error: "Overview unavailable" },
      })
    return route.fulfill({
      json: {
        totals: {
          invoiced: "0.00",
          collected: "0.00",
          outstanding: "0.00",
          overdue: "0.00",
          current: "0.00",
          unallocated: "0.00",
          expenses: "0.00",
          netCollections: "0.00",
          monthlyExpenses: "0.00",
        },
        aging: ["0.00", "0.00", "0.00", "0.00"],
        performance: [],
        activity: [],
        outstandingInvoices: [],
      },
    })
  })
  await page.goto("/billing-finance/overview")
  await expect(page.getByText("Overview unavailable")).toBeVisible()
  await expect(page.getByText("₱0.00")).toHaveCount(0)
  fail = false
  await page.getByRole("button", { name: "Try again" }).click()
  await expect(
    page.getByRole("heading", { name: "Outstanding Receivables" }),
  ).toBeVisible()
})

test("finance overview keeps monetary hierarchy and fits small screens", async ({
  page,
}, testInfo) => {
  await restoreSession(page, "ADMIN")
  await page.route("**/api/auth/settings", (route) =>
    route.fulfill({
      json: { preferences: { appearance: "dark" }, sessions: [] },
    }),
  )
  await page.route("**/api/billing/overview", (route) =>
    route.fulfill({
      json: {
        totals: {
          invoiced: "1234567890.00",
          collected: "50000.00",
          outstanding: "987654321.00",
          overdue: "20000.00",
          current: "987634321.00",
          unallocated: "5000.00",
          expenses: "13900.00",
          netCollections: "36100.00",
          monthlyExpenses: "13900.00",
        },
        aging: ["987634321.00", "15000.00", "5000.00", "0.00"],
        performance: [
          {
            month: "2026-08",
            billed: "10000.00",
            collections: "0.00",
            expenses: "200.00",
            netCollections: "-200.00",
          },
          {
            month: "2026-09",
            billed: "25000.00",
            collections: "-1000.00",
            expenses: "1200.00",
            netCollections: "-2200.00",
          },
          {
            month: "2026-10",
            billed: "50000.00",
            collections: "45000.00",
            expenses: "8200.00",
            netCollections: "36800.00",
          },
          {
            month: "2026-11",
            billed: "0.00",
            collections: "50000.00",
            expenses: "13900.00",
            netCollections: "36100.00",
          },
        ],
        activity: Array.from({ length: 10 }, (_, index) => ({
          id: `p${index + 1}`,
          reference: `PAY-${index + 1}`,
          description: "Acme",
          type: "Payment",
          amount: "50000.00",
          status: "Received",
          date: "2026-11-24T00:00:00Z",
        })),
        topClients: [{ id: "a1", clientName: "Acme", balance: "987654321.00" }],
        outstandingInvoices: [
          {
            id: "i1",
            invoiceNumber: "INV-1",
            clientName: "Acme",
            total: "75000.00",
            outstanding: "60000.00",
            dueDate: "2026-11-20T00:00:00Z",
            daysLate: 14,
            status: "OVERDUE",
          },
        ],
      },
    }),
  )
  await page.route("**/api/billing/overview/export?months=3", (route) =>
    route.fulfill({
      body: '"Section","Amount"\r\n"Overview","987654321.00"',
      contentType: "text/csv",
    }),
  )
  await page.setViewportSize({ width: 1600, height: 1000 })
  await page.goto("/billing-finance/overview")
  await expect(page.locator("body")).toHaveAttribute(
    "data-portal-appearance",
    "dark",
  )
  const hero = page.getByRole("region", { name: "Outstanding Receivables" })
  const kpis = page.getByRole("region", { name: "Billing performance" })
  await expect(
    kpis.getByRole("img", { name: "Total Billed monthly trend" }),
  ).toBeVisible()
  await expect(
    kpis.getByText("-100% vs last month", { exact: true }),
  ).toHaveCount(0)
  await expect(
    kpis.getByText("+11% vs last month", { exact: true }),
  ).toBeVisible()
  await expect(hero.getByText("₱987,654,321.00", { exact: true })).toBeVisible()
  await expect(hero.getByText("₱987,654,321.00", { exact: true })).toHaveCSS(
    "font-size",
    "36px",
  )
  const billed = kpis.getByText("₱1,234,567,890.00", { exact: true })
  await expect(billed).toBeVisible()
  await expect(billed).toHaveCSS("font-weight", "500")
  await expect(hero.getByText("₱987,654,321.00", { exact: true })).toHaveCSS(
    "font-weight",
    "500",
  )
  const billedSize = await billed.evaluate((amount) =>
    Number.parseFloat(getComputedStyle(amount).fontSize),
  )
  expect(billedSize).toBeGreaterThanOrEqual(16)
  expect(billedSize).toBeLessThanOrEqual(24)
  await expect(page.getByText("₱8,200.00")).toBeVisible()
  const invoices = page.getByRole("table", { name: "Outstanding invoices" })
  await expect(invoices.getByText("Overdue", { exact: true })).toBeVisible()
  await expect(invoices.getByText("14 days late")).toBeVisible()
  await expect(
    page
      .getByRole("region", { name: "Top Clients by Balance" })
      .getByText("Acme", { exact: true }),
  ).toBeVisible()
  const activity = page.getByRole("table", {
    name: "Recent financial activity",
  })
  await expect(activity.getByText("PAY-9", { exact: true })).toHaveCount(0)
  await page.getByRole("button", { name: "View all 10" }).click()
  await expect(activity.getByText("PAY-9", { exact: true })).toBeVisible()
  await page.getByRole("button", { name: "Show fewer" }).click()
  await page
    .getByRole("combobox", { name: "Financial performance period" })
    .click()
  await page.getByRole("option", { name: "Last 3 months" }).click()
  await expect(
    page
      .getByRole("region", { name: "Financial Performance", exact: true })
      .getByText("Aug", { exact: true }),
  ).toHaveCount(0)
  await expect(hero.getByText("₱987,654,321.00", { exact: true })).toBeVisible()
  const download = page.waitForEvent("download")
  await page.getByRole("button", { name: "Export", exact: true }).click()
  expect((await download).suggestedFilename()).toBe(
    "converyn-billing-overview.csv",
  )
  await page
    .getByRole("combobox", { name: "Financial performance period" })
    .click()
  await page.getByRole("option", { name: "Last 6 months" }).click()
  await page.screenshot({
    path: testInfo.outputPath("finance-desktop.png"),
    fullPage: true,
  })
  for (const width of [1440, 820, 390, 320]) {
    await page.setViewportSize({ width, height: 850 })
    await expect
      .poll(() =>
        page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      )
      .toBe(true)
    await expect
      .poll(() =>
        kpis
          .locator("article")
          .evaluateAll((cards) =>
            cards.every((card) => card.scrollWidth <= card.clientWidth),
          ),
      )
      .toBe(true)
    await expect
      .poll(() =>
        kpis
          .getByText("₱1,234,567,890.00", { exact: true })
          .evaluate((amount) => {
            const range = document.createRange()
            range.selectNodeContents(amount)
            return range.getClientRects().length
          }),
      )
      .toBe(1)
  }
  await page.screenshot({
    path: testInfo.outputPath("finance-mobile.png"),
    fullPage: true,
  })
})

test("collapsed Reports group opens Expenses", async ({ page }) => {
  await restoreSession(page, "ADMIN")
  await page.goto("/billing-finance/overview")
  const sidebar = page.getByRole("complementary", {
    name: "Primary navigation",
  })
  await sidebar.getByRole("button", { name: "Collapse sidebar" }).click()
  const expenses = sidebar.getByRole("button", {
    name: "Reports",
    exact: true,
  })
  await expect(expenses).toBeVisible()
  await expect(expenses.locator("svg")).toBeVisible()
  await expenses.click()
  await page
    .getByRole("menuitem", { name: "Expense Records", exact: true })
    .click()
  await expect(page).toHaveURL(/billing-finance\/reports\/expenses\/records$/)
  await expect(
    sidebar
      .getByRole("link", { name: "Settings", exact: true })
      .locator("svg.lucide-settings"),
  ).toBeVisible()
})

test("financial dashboards share date controls and searchable details", async ({
  page,
}, testInfo) => {
  await restoreSession(page, "SUPERADMIN")
  const seen: string[] = []
  const revenueQueries: URLSearchParams[] = []
  const badges = {
    revenue: ["Status", "OVERDUE", "Overdue", "rgb(253, 228, 234)"],
    collections: ["Allocation", "Allocated", "Allocated", "rgb(220, 245, 229)"],
    receivables: ["Status", "ISSUED", "Issued", "rgb(232, 238, 249)"],
    "expense-summary": ["Category", "Hosting", "Hosting", "rgb(220, 245, 229)"],
  } as const
  await page.route("**/api/billing/reports/*/dashboard**", (route) => {
    const url = new URL(route.request().url())
    seen.push(url.searchParams.get("from") || "")
    const kind = url.pathname.split("/").at(-2) as keyof typeof badges
    if (kind === "revenue") revenueQueries.push(url.searchParams)
    const label =
      kind === "collections"
        ? "Collections Over Time"
        : kind === "receivables"
          ? "Receivable Aging"
          : kind === "expense-summary"
            ? "Expenses Over Time"
            : "Billed vs Collected"
    return route.fulfill({
      json: {
        metrics: [
          {
            label: "Selected total",
            value: "45.00",
            description: "Selected period",
            money: true,
          },
        ],
        chartTitle: label,
        breakdownTitle: "Source breakdown",
        series: ["First", "Second"],
        aging:
          kind === "receivables"
            ? [{ label: "0–30 days", value: "45.00" }]
            : [],
        columns: [
          "Reference",
          kind === "revenue" ? "Billed" : "Amount",
          badges[kind][0],
        ],
        rows:
          url.searchParams.get("search") === "missing"
            ? []
            : [{ id: "r1", cells: ["REPORT-123", "45.00", badges[kind][1]] }],
        total: url.searchParams.get("search") === "missing" ? 0 : 11,
        page: Number(url.searchParams.get("page")),
        pageSize: 10,
        facets: {
          clientId: [
            {
              value: "long-client",
              label:
                "Metropolitan Creative Strategy and International Development Corporation",
            },
          ],
        },
        chart: [{ label: "2026-11", first: "45.00", second: "0.00" }],
        breakdown: [{ label: "Category A", value: "45.00" }],
      },
    })
  })
  await page.route("**/api/billing/reports/revenue/export**", (route) => {
    const query = new URL(route.request().url()).searchParams
    expect(query.get("status")).toBe("PAID")
    expect(query.get("sortBy")).toBe("billed")
    expect(query.get("sortOrder")).toBe("desc")
    return route.fulfill({
      contentType: "text/csv",
      body: "Reference,Amount\r\nREPORT-123,45.00\r\n",
    })
  })
  for (const [path, title] of [
    ["revenue/records", "Revenue"],
    ["collections/records", "Collections"],
    ["receivables/records", "Receivables"],
    ["expenses/overview", "Expense Overview"],
  ]) {
    await page.goto(`/billing-finance/reports/${path}`)
    const basis = page.getByRole("button", { name: "Reporting basis" })
    await basis.focus()
    await expect(page.getByRole("tooltip")).toBeVisible()
    if (!path.endsWith("/records"))
      await expect(
        page.getByRole("region", { name: `${title} summary` }),
      ).toContainText("₱45.00")
    await expect(
      page.getByRole("table", { name: `${title} report` }),
    ).toContainText("REPORT-123")
    await expect(
      page
        .getByRole("table", { name: `${title} report` })
        .getByRole("cell", { name: "REPORT-123", exact: true }),
    ).toHaveCSS("font-size", "12px")
    const [column, , badge, color] =
      badges[
        path === "expenses/overview"
          ? "expense-summary"
          : (path.replace("/records", "") as keyof typeof badges)
      ]
    const report = page.getByRole("table", { name: `${title} report` })
    await expect(report.getByRole("columnheader", { name: column })).toHaveCSS(
      "text-align",
      "center",
    )
    await expect(
      report.getByRole("cell", { name: badge, exact: true }),
    ).toHaveCSS("text-align", "center")
    await expect(report.getByText(badge, { exact: true })).toHaveCSS(
      "background-color",
      color,
    )
    if (!path.endsWith("/records"))
      await expect(page.getByText("Category A")).toBeVisible()
    await expect(
      page.getByRole("button", { name: "Clear filters" }),
    ).toHaveCount(0)
    {
      const detail = page.getByRole("region", { name: "Detailed report" })
      const download = detail.getByRole("button", { name: "Download CSV" })
      const client = detail.getByRole("combobox").first()
      const status = detail.getByRole("combobox").last()
      const sectionBox = await detail.boundingBox()
      const downloadBox = await download.boundingBox()
      const clientBox = await client.boundingBox()
      const statusBox = await status.boundingBox()
      expect(sectionBox && downloadBox && clientBox && statusBox).toBeTruthy()
      expect(
        Math.abs(
          downloadBox!.x +
            downloadBox!.width -
            sectionBox!.x -
            sectionBox!.width,
        ),
      ).toBeLessThan(1)
      expect(clientBox!.x).toBeLessThan(statusBox!.x)
      if (downloadBox!.y >= statusBox!.y + statusBox!.height)
        expect(downloadBox!.y).toBeGreaterThan(statusBox!.y)
      else expect(statusBox!.x + statusBox!.width).toBeLessThan(downloadBox!.x)
    }
    if (path === "revenue/records") {
      await page.getByRole("combobox", { name: "Status" }).click()
      await page.getByRole("option", { name: "PAID", exact: true }).click()
      await basis.focus()
      await expect(page.getByRole("tooltip")).toContainText(
        "Outstanding balances reflect current invoice balances.",
      )
      const billed = report.getByRole("columnheader", { name: /Billed/ })
      const sortButton = report.getByRole("button", { name: "Sort by Billed" })
      await sortButton.click()
      await expect(billed).toHaveAttribute("aria-sort", "ascending")
      await sortButton.click()
      await expect(billed).toHaveAttribute("aria-sort", "descending")
      await page.getByRole("button", { name: "Page 2", exact: true }).click()
      await expect
        .poll(() => {
          const query = revenueQueries.at(-1)
          return [
            query?.get("page"),
            query?.get("sortBy"),
            query?.get("sortOrder"),
            query?.get("status"),
          ]
        })
        .toEqual(["2", "billed", "desc", "PAID"])
      const download = page.waitForEvent("download")
      await page.getByRole("button", { name: "Download CSV" }).click()
      expect((await download).suggestedFilename()).toBe("converyn-revenue.csv")
      await page.screenshot({
        path: testInfo.outputPath("revenue-desktop.png"),
        fullPage: true,
      })
    }
    await page
      .getByRole("searchbox", { name: "Search report records" })
      .fill("missing")
    await expect(page.getByText("No report records")).toBeVisible()
    await page.getByRole("button", { name: "Clear filters" }).click()
    await expect(
      page.getByRole("searchbox", { name: "Search report records" }),
    ).toHaveValue("")
    await expect(
      page.getByRole("button", { name: "Clear filters" }),
    ).toHaveCount(0)
    await page.getByRole("combobox", { name: "Reporting period" }).click()
    await page.getByRole("option", { name: "Custom Range" }).click()
    await page.getByLabel("From").fill("2026-11-01")
    await page.getByLabel("To", { exact: true }).fill("2026-11-30")
    await expect.poll(() => seen.includes("2026-11-01")).toBe(true)
    await expect(
      page.getByRole("table", { name: `${title} report` }),
    ).toContainText("REPORT-123")
    await page.setViewportSize({ width: 390, height: 844 })
    {
      const detail = page.getByRole("region", { name: "Detailed report" })
      const downloadBox = await detail
        .getByRole("button", { name: "Download CSV" })
        .boundingBox()
      const statusBox = await detail.getByRole("combobox").last().boundingBox()
      const sectionBox = await detail.boundingBox()
      expect(downloadBox && statusBox && sectionBox).toBeTruthy()
      expect(downloadBox!.y).toBeGreaterThan(statusBox!.y)
      expect(
        Math.abs(
          downloadBox!.x +
            downloadBox!.width -
            sectionBox!.x -
            sectionBox!.width,
        ),
      ).toBeLessThan(1)
    }
    await expect
      .poll(() =>
        page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      )
      .toBe(true)
    if (path === "receivables/records") {
      const client = page.getByRole("combobox", { name: "Client" })
      await client.click()
      const option = page.getByRole("option", {
        name: "Metropolitan Creative Strategy and International Development Corporation",
      })
      await expect(option).toBeVisible()
      expect(
        await option.evaluate((element) => {
          const text = element.lastElementChild
          return (
            !!text &&
            text.scrollWidth <= text.clientWidth + 1 &&
            text.scrollHeight <= text.clientHeight + 1
          )
        }),
      ).toBe(true)
      await option.click()
      await expect(client).toContainText(
        "Metropolitan Creative Strategy and International Development Corporation",
      )
      await expectSelectLabelFits(client)
      await page
        .getByRole("region", { name: "Detailed report" })
        .locator(":scope > div")
        .first()
        .screenshot({
          path: testInfo.outputPath("receivables-dropdown-mobile.png"),
        })
      await page.setViewportSize({ width: 1280, height: 850 })
      await expectSelectLabelFits(client)
      await page
        .getByRole("region", { name: "Detailed report" })
        .locator(":scope > div")
        .first()
        .screenshot({
          path: testInfo.outputPath("receivables-dropdown-desktop.png"),
        })
    }
    await page.setViewportSize({ width: 1280, height: 850 })
  }
})

test("report dashboard distinguishes errors from empty results", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  let fail = true
  await page.route("**/api/billing/reports/revenue/dashboard**", (route) =>
    fail
      ? route.fulfill({ status: 500, json: { error: "Report unavailable" } })
      : route.fulfill({
          json: {
            metrics: [
              {
                label: "Total Billed",
                value: "0.00",
                description: "Issued in period",
                money: true,
              },
            ],
            chartTitle: "Billed vs Collected",
            breakdownTitle: "Revenue by Client",
            series: ["Billed", "Collected"],
            aging: [],
            columns: [],
            rows: [],
            chart: [],
            breakdown: [],
          },
        }),
  )
  await page.goto("/billing-finance/reports/revenue")
  await expect(page.getByText("Report unavailable")).toBeVisible()
  await expect(page.getByText("₱0.00")).toHaveCount(0)
  fail = false
  await page.getByRole("button", { name: "Try again" }).click()
  await expect(page.getByText("₱0.00")).toBeVisible()
  await expect(page.getByText("No activity in this period")).toBeVisible()
  await page.getByRole("link", { name: "Revenue Records", exact: true }).click()
  await expect(page.getByText("No report records")).toBeVisible()
})

test("Admin saves a monthly recurring invoice template", async ({ page }) => {
  await restoreSession(page, "ADMIN")
  const client = { fullName: "Example Client", email: "client@example.test" }
  const request = {
    id: "request-1",
    title: "Design",
    referenceNumber: "REQ-1",
    client,
    project: null,
    workflow: null,
  }
  await page.route("**/api/billing/requests**", (route) =>
    route.fulfill({
      json: { rows: [request], page: 1, pageSize: 10, total: 1 },
    }),
  )
  let schedule: Record<string, unknown> | undefined
  await page.route("**/api/billing/recurring**", (route) => {
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON()
      expect(body).toMatchObject({
        requestId: request.id,
        startDate: "2027-01-01",
        endDate: "",
        billingDay: 31,
        dueDays: 15,
        paymentTerms: "Net 15",
        items: [
          { description: "Design retainer", quantity: 1, unitPrice: "120.50" },
        ],
      })
      expect(body.idempotencyKey).toMatch(/^[a-f0-9-]{36}$/)
      schedule = {
        ...body,
        id: "schedule-1",
        client,
        request,
        version: 0,
        status: "ACTIVE",
        nextDate: "2027-01-31",
        endDate: null,
        template: { items: body.items, discount: "0", taxRate: "0" },
      }
      return route.fulfill({ status: 201, json: schedule })
    }
    return route.fulfill({
      json: {
        rows: schedule ? [schedule] : [],
        pageSize: 10,
        total: schedule ? 1 : 0,
        schedulingEnabled: true,
      },
    })
  })
  await page.goto("/billing-finance/management/recurring-billing")
  await expect(
    page.getByRole("heading", { name: "Recurring Billing" }),
  ).toBeVisible()
  await page.getByRole("button", { name: "Create schedule" }).click()
  await page.getByRole("combobox", { name: "Service request" }).click()
  await page.getByRole("option", { name: "Example Client · REQ-1" }).click()
  await page.getByLabel("Description", { exact: true }).fill("Monthly design")
  await page.getByLabel("Item 1 description").fill("Design retainer")
  await page.getByLabel("Unit price (PHP)").fill("120.50")
  await page.getByLabel("Start date").fill("2027-01-01")
  await page.getByLabel("Monthly billing day").fill("31")
  await page.getByLabel("Days until payment is due").fill("15")
  await page.getByLabel("Payment terms", { exact: true }).fill("Net 15")
  await page.getByRole("button", { name: "Save schedule" }).click()
  await expect(
    page.getByRole("table", { name: "Recurring schedules" }),
  ).toContainText("Jan 31, 2027")
  await expect(
    page
      .getByRole("table", { name: "Recurring schedules" })
      .getByRole("cell", { name: "Jan 31, 2027" }),
  ).toHaveCSS("font-size", "12px")
})
