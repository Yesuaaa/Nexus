import { Prisma } from "../../generated/prisma/client.js"
import { fail } from "../../shared/http-error.js"

/** Calculates an invoice's authoritative itemized amounts in PHP. */
export function calculateInvoiceItems(input: Record<string, unknown>) {
  if (
    !Array.isArray(input.items) ||
    input.items.length < 1 ||
    input.items.length > 30
  )
    fail(400, "Provide between 1 and 30 invoice items")
  const decimal = (value: unknown, name: string, maxIntegerDigits: number) => {
    if (
      typeof value !== "string" ||
      !new RegExp(
        `^(?:0|[1-9]\\d{0,${maxIntegerDigits - 1}})(?:\\.\\d{1,2})?$`,
      ).test(value)
    )
      fail(400, `Invalid ${name}`)
    return new Prisma.Decimal(value)
  }
  let subtotal = new Prisma.Decimal(0)
  const items = input.items.map((entry: unknown) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry))
      fail(400, "Invalid invoice item")
    const item = entry as Record<string, unknown>
    if (
      typeof item.description !== "string" ||
      !item.description.trim() ||
      item.description.trim().length > 300
    )
      fail(400, "Invalid invoice item description")
    if (
      !Number.isSafeInteger(item.quantity) ||
      Number(item.quantity) < 1 ||
      Number(item.quantity) > 10000
    )
      fail(400, "Quantity must be 1–10000")
    const price = decimal(item.unitPrice, "unit price", 10)
    if (price.lte(0)) fail(400, "Unit price must be positive")
    const lineTotal = price.mul(Number(item.quantity))
    subtotal = subtotal.plus(lineTotal)
    return {
      description: item.description.trim(),
      quantity: Number(item.quantity),
      unitPrice: price.toFixed(2),
      lineTotal: lineTotal.toFixed(2),
    }
  })
  const discount = decimal(input.discount ?? "0", "discount", 10)
  const taxRate = decimal(input.taxRate ?? "0", "tax rate", 3)
  if (discount.gt(subtotal)) fail(400, "Discount exceeds subtotal")
  if (taxRate.gt(100)) fail(400, "Tax rate must not exceed 100%")
  const tax = subtotal
    .minus(discount)
    .mul(taxRate)
    .div(100)
    .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP)
  const total = subtotal.minus(discount).plus(tax)
  if (total.lte(0) || total.gt("9999999999.99") || subtotal.gt("9999999999.99"))
    fail(400, "Invoice amount is outside the supported range")
  return {
    items,
    subtotal: subtotal.toFixed(2),
    discount: discount.toFixed(2),
    taxRate: taxRate.toFixed(2),
    tax: tax.toFixed(2),
    total: total.toFixed(2),
  }
}
