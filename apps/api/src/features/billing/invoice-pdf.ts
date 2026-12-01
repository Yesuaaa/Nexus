import { pdfText, serializePdf, wrapPdfText } from "../../shared/pdf.js"
import type { readIssuedInvoice } from "./client-invoices.js"

export function renderInvoicePdf(
  invoice: Awaited<ReturnType<typeof readIssuedInvoice>>,
) {
  const itemization = invoice.itemization as {
    items: {
      description: string
      quantity: number
      unitPrice: string
      lineTotal: string
    }[]
    subtotal: string
    discount: string
    taxRate: string
    tax: string
  } | null
  const money = (amount: string) => `${invoice.currency} ${amount}`
  const lines = [
    `Bill to: ${invoice.clientName}`,
    `Service: ${invoice.service}`,
    `Request: ${invoice.request}`,
    `Issue date: ${invoice.issueDate}    Due date: ${invoice.dueDate}`,
    "",
    invoice.description,
    "",
    ...(itemization
      ? [
          "Invoice items",
          ...itemization.items.flatMap((item) => [
            item.description,
            `  ${item.quantity} x ${money(item.unitPrice)} = ${money(item.lineTotal)}`,
          ]),
          "",
          `Subtotal: ${money(itemization.subtotal)}`,
          `Discount: ${money(itemization.discount)}`,
          `Tax (${itemization.taxRate}%): ${money(itemization.tax)}`,
        ]
      : []),
    `Total: ${money(invoice.total)}`,
    ...(invoice.paymentTerms
      ? ["", "Payment terms", invoice.paymentTerms]
      : []),
  ].flatMap((line) => wrapPdfText(line, 82))
  const pages: string[] = []
  for (let offset = 0; offset < lines.length; offset += 47) {
    pages.push(
      [
        "BT /F2 16 Tf 46 785 Td (EXP Digital Solutions) Tj ET",
        `BT /F2 12 Tf 46 760 Td (${pdfText(`Invoice ${invoice.invoiceNumber}`)}) Tj ET`,
        ...lines
          .slice(offset, offset + 47)
          .map(
            (line, i) =>
              `BT /F1 10 Tf 46 ${730 - i * 14} Td (${pdfText(line)}) Tj ET`,
          ),
        `BT /F1 9 Tf 46 46 Td (Page ${pages.length + 1}) Tj ET`,
      ].join("\n") + "\n",
    )
  }
  return serializePdf(pages)
}
