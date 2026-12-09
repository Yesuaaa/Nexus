import assert from "node:assert/strict"
import { test } from "node:test"
import { calculateInvoiceItems } from "../../../src/features/billing/invoice-itemization.js"

test("itemized invoice applies a fixed discount before rounding tax", () => {
  const result = calculateInvoiceItems({
    items: [{ description: "Design", quantity: 3, unitPrice: "100.01" }],
    discount: "0.01",
    taxRate: "12",
  })
  assert.equal(result.subtotal, "300.03")
  assert.equal(result.tax, "36.00")
  assert.equal(result.total, "336.02")
  assert.equal(result.items[0]?.lineTotal, "300.03")
})

test("itemized invoice rejects invalid amounts and excessive discounts", () => {
  const base = {
    items: [{ description: "Work", quantity: 1, unitPrice: "1.00" }],
  }
  for (const value of [
    { ...base, discount: "2" },
    { ...base, taxRate: "100.01" },
    { ...base, items: [{ description: "Work", quantity: 0, unitPrice: "1" }] },
    {
      ...base,
      items: [{ description: "Work", quantity: 1, unitPrice: "0.001" }],
    },
  ])
    assert.throws(() => calculateInvoiceItems(value))
})

test("tax rounds half up to the nearest centavo", () => {
  const result = calculateInvoiceItems({
    items: [{ description: "Work", quantity: 1, unitPrice: "0.05" }],
    taxRate: "10",
  })
  assert.equal(result.tax, "0.01")
  assert.equal(result.total, "0.06")
})
