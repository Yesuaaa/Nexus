import { test, type Page } from "@playwright/test"
import { restoreSession } from "../regression-support"
import { configureValidation, rejectInvalid } from "./validation"
configureValidation()
async function openInvoice(page: Page) {
  await restoreSession(page, "ADMIN")
  await page.route("**/api/billing/invoices**", (r) =>
    r.fulfill({ json: { rows: [], page: 1, pageSize: 10, total: 0 } }),
  )
  await page.route("**/api/billing/requests**", (r) =>
    r.fulfill({
      json: {
        rows: [
          {
            id: "qa-request",
            title: "Brand",
            referenceNumber: "REQ-1",
            client: { fullName: "Client", email: "client@example.test" },
            project: null,
            workflow: null,
          },
        ],
        pageSize: 10,
        total: 1,
      },
    }),
  )
  await page.route("**/api/billing/settings", (r) =>
    r.fulfill({
      json: { configuration: { defaultTerms: "", defaultDueDays: 30 } },
    }),
  )
  await page.goto("/billing-finance/management/invoices")
  await page.getByRole("button", { name: "Create invoice" }).click()
  await page.getByRole("combobox", { name: "Service request" }).click()
  await page.getByRole("option", { name: /Client.*REQ-1/ }).click()
  for (const [label, value] of [
    ["Description", "Services"],
    ["Item 1 description", "Design"],
    ["Quantity", "2"],
    ["Unit price (PHP)", "100"],
    ["Issue date", "2026-11-01"],
  ])
    await page.getByLabel(label, { exact: true }).fill(value)
  await page.locator("#draft-due").fill("2026-12-01")
}

const invoiceCases = [
  {
    id: "NEG-UI-P2-001",
    field: "Description",
    problem: "Empty",
    value: "",
    feedback:
      /required|decimal places|please fill|please enter|must|invalid|at least|greater|less|valid value|select/i,
  },
  {
    id: "NEG-UI-P2-002",
    field: "Description",
    problem: "Spaces only",
    value: "   ",
    feedback:
      /required|decimal places|please fill|please enter|must|invalid|at least|greater|less|valid value|select/i,
  },
  {
    id: "NEG-UI-P2-003",
    field: "Item 1 description",
    problem: "Empty",
    value: "",
    feedback:
      /required|decimal places|please fill|please enter|must|invalid|at least|greater|less|valid value|select/i,
  },
  {
    id: "NEG-UI-P2-004",
    field: "Item 1 description",
    problem: "Spaces only",
    value: "   ",
    feedback:
      /required|decimal places|please fill|please enter|must|invalid|at least|greater|less|valid value|select/i,
  },
  {
    id: "NEG-UI-P2-005",
    field: "Quantity",
    problem: "Zero",
    value: "0",
    feedback:
      /required|decimal places|please fill|please enter|must|invalid|at least|greater|less|valid value|select/i,
  },
  {
    id: "NEG-UI-P2-006",
    field: "Quantity",
    problem: "Negative",
    value: "-1",
    feedback:
      /required|decimal places|please fill|please enter|must|invalid|at least|greater|less|valid value|select/i,
  },
  {
    id: "NEG-UI-P2-007",
    field: "Quantity",
    problem: "Fractional quantity",
    value: "1.5",
    feedback:
      /required|decimal places|please fill|please enter|must|invalid|at least|greater|less|valid value|select/i,
  },
  {
    id: "NEG-UI-P2-008",
    field: "Quantity",
    problem: "Missing",
    value: "",
    feedback:
      /required|decimal places|please fill|please enter|must|invalid|at least|greater|less|valid value|select/i,
  },
  {
    id: "NEG-UI-P2-009",
    field: "Tax rate (%)",
    problem: "Negative percent",
    value: "-1",
    feedback:
      /required|decimal places|please fill|please enter|must|invalid|at least|greater|less|valid value|select/i,
  },
  {
    id: "NEG-UI-P2-010",
    field: "Tax rate (%)",
    problem: "Above 100 percent",
    value: "101",
    feedback:
      /required|decimal places|please fill|please enter|must|invalid|at least|greater|less|valid value|select/i,
  },
  {
    id: "NEG-UI-P2-011",
    field: "Tax rate (%)",
    problem: "Three decimals",
    value: "0.001",
    feedback:
      /required|decimal places|please fill|please enter|must|invalid|at least|greater|less|valid value|select/i,
  },
  {
    id: "NEG-UI-P2-012",
    field: "Unit price (PHP)",
    problem: "Zero amount",
    value: "0",
    feedback:
      /required|decimal places|please fill|please enter|must|invalid|at least|greater|less|valid value|select/i,
  },
  {
    id: "NEG-UI-P2-013",
    field: "Unit price (PHP)",
    problem: "Missing amount",
    value: "",
    feedback:
      /required|decimal places|please fill|please enter|must|invalid|at least|greater|less|valid value|select/i,
  },
  {
    id: "NEG-UI-P2-014",
    field: "Unit price (PHP)",
    problem: "Three decimal places",
    value: "1.234",
    feedback:
      /required|decimal places|please fill|please enter|must|invalid|at least|greater|less|valid value|select/i,
  },
  {
    id: "NEG-UI-P2-015",
    field: "Issue date",
    problem: "Missing date",
    value: "",
    feedback:
      /required|decimal places|please fill|please enter|must|invalid|at least|greater|less|valid value|select/i,
  },
  {
    id: "NEG-UI-P2-016",
    field: "Due date",
    problem: "Before issue date",
    value: "2026-10-31",
    feedback:
      /required|decimal places|please fill|please enter|must|invalid|at least|greater|less|valid value|select/i,
  },
] as const
for (const c of invoiceCases) {
  test(`[${c.id}] Invoice draft - ${c.field}: ${c.problem}`, async ({
    page,
  }) => {
    await openInvoice(page)
    const field =
      c.field === "Due date"
        ? page.locator("#draft-due")
        : page.getByLabel(c.field, { exact: true })
    await rejectInvalid(
      page,
      field,
      page.getByRole("button", { name: "Save draft" }),
      c.value,
      c.feedback,
      /\/api\/billing\/invoices(?:\?|$)/,
    )
  })
}
async function openVendor(page: Page) {
  await restoreSession(page, "ADMIN", {
    account: {
      adminPageAccess: [
        "billing-overview:read",
        "billing-vendor-bills:read",
        "billing-vendor-bills:create",
        "billing-vendor-bills:edit",
      ],
    },
  })
  await page.route("**/api/billing/vendor-bills**", (r) =>
    r.fulfill({
      json: new URL(r.request().url()).pathname.endsWith("/vendor-bills")
        ? { rows: [], total: 0, page: 1, pageSize: 10 }
        : [],
    }),
  )
  await page.goto("/billing-finance/management/vendor-bills")
  await page.getByRole("button", { name: "New vendor bill" }).click()
  for (const [name, value] of [
    ["Vendor", "QA Supplier"],
    ["Vendor invoice reference", "QA-001"],
    ["Description", "Office supplies"],
    ["Expense category", "Supplies"],
    ["Amount (PHP)", "25.00"],
  ])
    await page.getByLabel(name, { exact: true }).fill(value)
}
const vendorCases = [
  {
    id: "NEG-UI-P2-017",
    field: "Vendor",
    problem: "Missing",
    value: "",
    feedback:
      /required|please fill|enter.*(?:vendor|reference|description|category)/i,
  },
  {
    id: "NEG-UI-P2-018",
    field: "Vendor",
    problem: "Spaces only",
    value: "   ",
    feedback:
      /required|please fill|enter.*(?:vendor|reference|description|category)/i,
  },
  {
    id: "NEG-UI-P2-019",
    field: "Vendor invoice reference",
    problem: "Missing",
    value: "",
    feedback:
      /required|please fill|enter.*(?:vendor|reference|description|category)/i,
  },
  {
    id: "NEG-UI-P2-020",
    field: "Vendor invoice reference",
    problem: "Spaces only",
    value: "   ",
    feedback:
      /required|please fill|enter.*(?:vendor|reference|description|category)/i,
  },
  {
    id: "NEG-UI-P2-021",
    field: "Description",
    problem: "Missing",
    value: "",
    feedback:
      /required|please fill|enter.*(?:vendor|reference|description|category)/i,
  },
  {
    id: "NEG-UI-P2-022",
    field: "Description",
    problem: "Spaces only",
    value: "   ",
    feedback:
      /required|please fill|enter.*(?:vendor|reference|description|category)/i,
  },
  {
    id: "NEG-UI-P2-023",
    field: "Expense category",
    problem: "Missing",
    value: "",
    feedback:
      /required|please fill|enter.*(?:vendor|reference|description|category)/i,
  },
  {
    id: "NEG-UI-P2-024",
    field: "Expense category",
    problem: "Spaces only",
    value: "   ",
    feedback:
      /required|please fill|enter.*(?:vendor|reference|description|category)/i,
  },
  {
    id: "NEG-UI-P2-025",
    field: "Amount (PHP)",
    problem: "Zero",
    value: "0",
    feedback: /required|positive|amount|please fill|decimal/i,
  },
  {
    id: "NEG-UI-P2-026",
    field: "Amount (PHP)",
    problem: "Negative",
    value: "-1",
    feedback: /required|positive|amount|please fill|decimal/i,
  },
  {
    id: "NEG-UI-P2-027",
    field: "Amount (PHP)",
    problem: "Three fractional digits",
    value: "1.001",
    feedback: /required|positive|amount|please fill|decimal/i,
  },
  {
    id: "NEG-UI-P2-028",
    field: "Amount (PHP)",
    problem: "Missing",
    value: "",
    feedback: /required|positive|amount|please fill|decimal/i,
  },
] as const
for (const c of vendorCases) {
  test(`[${c.id}] Vendor bill draft - ${c.field}: ${c.problem}`, async ({
    page,
  }) => {
    await openVendor(page)
    await rejectInvalid(
      page,
      page.getByLabel(c.field, { exact: true }),
      page.getByRole("button", { name: "Save draft" }),
      c.value,
      c.feedback,
      /\/api\/billing\/vendor-bills$/,
    )
  })
}

const termsCases = [
  {
    id: "NEG-UI-P2-029",
    field: "Default due period (days)",
    problem: "Negative days",
    value: "-1",
    feedback: /value must|enter|positive|whole|between/i,
  },
  {
    id: "NEG-UI-P2-030",
    field: "Default due period (days)",
    problem: "Fractional day",
    value: "1.5",
    feedback: /value must|enter|positive|whole|between/i,
  },
] as const
for (const c of termsCases) {
  test(`[${c.id}] Billing billing-configuration - ${c.field}: ${c.problem}`, async ({
    page,
  }) => {
    await restoreSession(page, "ADMIN")
    await page.route("**/api/billing/settings", (r) =>
      r.fulfill({
        json: {
          configuration: {
            defaultTerms: "Net 30",
            defaultDueDays: 30,
            invoicePrefix: "INV",
            version: 1,
          },
          methods: [],
        },
      }),
    )
    await page.goto("/billing-finance/settings/billing-configuration")

    await rejectInvalid(
      page,
      page.getByLabel(c.field),
      page.getByRole("button", { name: "Save settings", exact: true }),
      c.value,
      c.feedback,
      /\/api\/billing\/(?:settings|payment-methods)$/,
    )
  })
}

const prefixCases = [
  {
    id: "NEG-UI-P2-031",
    field: "Invoice prefix",
    problem: "Empty",
    value: "",
    feedback: /please fill|format|prefix must|enter.*prefix/i,
  },
  {
    id: "NEG-UI-P2-032",
    field: "Invoice prefix",
    problem: "Spaces only",
    value: "   ",
    feedback: /please fill|format|prefix must|enter.*prefix/i,
  },
  {
    id: "NEG-UI-P2-033",
    field: "Invoice prefix",
    problem: "Symbols",
    value: "<QA>",
    feedback: /please fill|format|prefix must|enter.*prefix/i,
  },
  {
    id: "NEG-UI-P2-034",
    field: "Invoice prefix",
    problem: "Emoji",
    value: "🙂",
    feedback: /please fill|format|prefix must|enter.*prefix/i,
  },
] as const
for (const c of prefixCases) {
  test(`[${c.id}] Billing invoice-numbering - ${c.field}: ${c.problem}`, async ({
    page,
  }) => {
    await restoreSession(page, "ADMIN")
    await page.route("**/api/billing/settings", (r) =>
      r.fulfill({
        json: {
          configuration: {
            defaultTerms: "Net 30",
            defaultDueDays: 30,
            invoicePrefix: "INV",
            version: 1,
          },
          methods: [],
        },
      }),
    )
    await page.goto("/billing-finance/settings/invoice-numbering")

    await rejectInvalid(
      page,
      page.getByLabel(c.field),
      page.getByRole("button", { name: "Save numbering", exact: true }),
      c.value,
      c.feedback,
      /\/api\/billing\/(?:settings|payment-methods)$/,
    )
  })
}

const methodCases = [
  {
    id: "NEG-UI-P2-035",
    field: "Payment method label",
    problem: "Empty",
    value: "",
    feedback: /please fill|enter a|label is required/i,
  },
  {
    id: "NEG-UI-P2-036",
    field: "Payment method label",
    problem: "Spaces only",
    value: "   ",
    feedback: /please fill|enter a|label is required/i,
  },
] as const
for (const c of methodCases) {
  test(`[${c.id}] Billing payment-methods - ${c.field}: ${c.problem}`, async ({
    page,
  }) => {
    await restoreSession(page, "ADMIN")
    await page.route("**/api/billing/settings", (r) =>
      r.fulfill({
        json: {
          configuration: {
            defaultTerms: "Net 30",
            defaultDueDays: 30,
            invoicePrefix: "INV",
            version: 1,
          },
          methods: [],
        },
      }),
    )
    await page.goto("/billing-finance/settings/payment-methods")
    await page.getByRole("button", { name: "Add payment method" }).click()
    await rejectInvalid(
      page,
      page.getByLabel(c.field),
      page.getByRole("button", { name: "Add method", exact: true }),
      c.value,
      c.feedback,
      /\/api\/billing\/(?:settings|payment-methods)$/,
    )
  })
}
