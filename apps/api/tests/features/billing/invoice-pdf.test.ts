import { test } from "node:test"
import assert from "node:assert/strict"
import { calculateInvoiceItems } from "../../../src/features/billing/invoice-itemization.js"
import {
  renderInvoicePdf,
  type InvoicePdfDocument,
} from "../../../src/features/billing/invoice-pdf.js"

const input = {
  invoiceNumber: "INV-PDF-001",
  clientName: "",
  clientEmail: "",
  service: "",
  description: "Monthly services",
  issueDate: "2026-12-01",
  dueDate: "2026-12-31",
  total: "1250.50",
  currency: "PHP",
  draft: false,
  itemization: null,
  paymentTerms: "",
} satisfies InvoicePdfDocument

test("legacy PDF uses persisted total without fabricating line items or tax", () => {
  const pdf = Buffer.from(renderInvoicePdf(input)).toString()
  assert.match(pdf, /INV-PDF-001/)
  assert.match(pdf, /Dec 1, 2026/)
  assert.match(pdf, /Dec 31, 2026/)
  assert.match(pdf, /PHP 1,250\.50/)
  assert.match(pdf, /\/MediaBox \[0 0 595\.28 841\.89\]/)
  assert.match(pdf, /Page 1 of 1/)
  assert.doesNotMatch(pdf, /Unit price|Subtotal|Discount|Tax/)
})

test("itemized documents repeat headings and paginate long entries", () => {
  const itemization = calculateInvoiceItems({
    items: Array.from({ length: 30 }, (_, i) => ({
      description:
        `Line ${i + 1} ` +
        "Detailed scope and deliverables for a multi-channel service. ".repeat(
          4,
        ),
      quantity: 2,
      unitPrice: "250.00",
    })),
    discount: "1000.00",
    taxRate: "10",
  })
  const pdf = Buffer.from(
    renderInvoicePdf({
      ...input,
      clientName: "A firm with a long account name ".repeat(9),
      description: "Scope for the annual agreement. ".repeat(100),
      itemization,
      total: itemization.total,
      paymentTerms: "Payment according to the agreement",
    }),
  ).toString()
  const pageCount = Number(pdf.match(/\/Count (\d+)/)?.[1])
  assert.ok(pageCount >= 3)
  assert.match(pdf, new RegExp(`Page ${pageCount} of ${pageCount}`))
  assert.match(pdf, /PHP 15,400\.00/)
  assert.match(pdf, /PHP -1,000\.00/)
  assert.match(pdf, /Line 30/)
  assert.ok((pdf.match(/Unit price/g)?.length ?? 0) >= 2)
})

test("typed symbols the PDF fonts lack become close matches, not question marks", () => {
  const pdf = Buffer.from(
    renderInvoicePdf({
      ...input,
      clientName: "Jose\u0301 “Pepe” Nuñez",
      description: "₱500 deposit… • design – phase 1 −10%",
    }),
  ).toString("latin1")
  assert.doesNotMatch(pdf, /\?/)
  assert.match(pdf, /PHP 500 deposit\.\.\. - design - phase 1 -10%/)
})
