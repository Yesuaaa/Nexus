import {
  formatPdfAmount,
  pdfText,
  printableText,
  serializePdf,
} from "../../shared/pdf.js"

export type InvoicePdfDocument = {
  invoiceNumber: string
  draft: boolean
  clientName: string
  clientEmail: string
  service: string
  description: string
  issueDate: string
  dueDate: string
  currency: string
  total: string
  itemization: unknown
  paymentTerms: string
}

type InvoiceItems = {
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
}

const left = 46
const right = 549
const bottom = 74
const ink = ".09 .12 .17"
const muted = ".32 .37 .44"
const blue = ".13 .29 .67"
const line = ".85 .88 .92"
const tint = ".95 .97 .99"
const dateFormat = new Intl.DateTimeFormat("en-PH", {
  timeZone: "UTC",
  dateStyle: "medium",
})

// Conservative Helvetica layout widths, including room for bold text.
function width(value: string, size: number) {
  return (
    [...value].reduce(
      (sum, char) =>
        sum +
        (/[WMwm@%]/.test(char) ? 1 : /[ ilI.,'!|:]/.test(char) ? 0.34 : 0.68),
      0,
    ) * size
  )
}

function wrap(value: string, limit: number, size = 10) {
  const lines: string[] = []
  let rest = printableText(value).replace(/\s+/g, " ").trim()
  while (width(rest, size) > limit) {
    let fit = 1
    while (fit < rest.length && width(rest.slice(0, fit + 1), size) <= limit)
      fit++
    const space = rest.lastIndexOf(" ", fit)
    const end = space > 0 ? space : fit
    lines.push(rest.slice(0, end))
    rest = rest.slice(end).trimStart()
  }
  if (rest) lines.push(rest)
  return lines
}

export function renderInvoicePdf(invoice: InvoicePdfDocument) {
  const items = invoice.itemization as InvoiceItems | null
  const pages: string[][] = []
  let commands: string[] = []
  let y = 0
  function text(
    value: string,
    x: number,
    baseline: number,
    size = 10,
    font = "F3",
    color = ink,
  ) {
    commands.push(
      `BT /${font} ${size} Tf ${color} rg ${x} ${baseline} Td (${pdfText(value)}) Tj ET`,
    )
  }
  function rule(x: number, end: number, baseline: number) {
    commands.push(`${line} RG .55 w ${x} ${baseline} m ${end} ${baseline} l S`)
  }
  function box(
    x: number,
    baseline: number,
    w: number,
    h: number,
    color: string,
  ) {
    commands.push(`${color} rg ${x} ${baseline} ${w} ${h} re f`)
  }
  function rightText(
    value: string,
    x: number,
    baseline: number,
    size = 10,
    bold = false,
  ) {
    text(
      value,
      x - value.length * size * 0.6,
      baseline,
      size,
      bold ? "F2" : "F1",
    )
  }
  const money = (value: string) =>
    invoice.currency + " " + formatPdfAmount(value)
  function page() {
    commands = []
    pages.push(commands)
    const first = pages.length === 1
    box(left, 787, 28, 3, blue)
    text("EXP Digital Solutions", left, 765, 16, "F4")
    text(
      first
        ? invoice.draft
          ? "DRAFT INVOICE"
          : "INVOICE"
        : "INVOICE CONTINUED",
      354,
      765,
      17,
      "F4",
      blue,
    )
    const reference = wrap(invoice.invoiceNumber, 195, 10)
    reference.forEach((entry, index) =>
      text(entry, 354, 746 - index * 13, 10, "F4"),
    )
    const divider = 746 - reference.length * 13 - 5
    rule(left, right, divider)
    y = divider - 24
  }
  function room(height: number) {
    if (y - height < bottom) page()
  }
  function paragraph(value: string) {
    for (const entry of wrap(value, right - left)) {
      room(15)
      text(entry, left, y)
      y -= 15
    }
  }
  function section(title: string) {
    room(36)
    text(title, left, y, 11, "F4")
    y -= 18
  }
  function tableHeader(itemized: boolean) {
    box(left, y - 21, right - left, 26, tint)
    text("Description", left + 10, y - 11, 9, "F4")
    if (itemized) {
      rightText("Qty", 325, y - 11, 9, true)
      rightText("Unit price", 429, y - 11, 9, true)
    }
    rightText("Amount", right - 10, y - 11, 9, true)
    y -= 32
  }

  page()
  text("FROM", left, y, 8, "F4", blue)
  text("BILL TO", 222, y, 8, "F4", blue)
  text("INVOICE DATES", 411, y, 8, "F4", blue)
  text("EXP Digital Solutions", left, y - 18, 10, "F4")
  const contact = [
    ...wrap(invoice.clientName, 174),
    ...wrap(invoice.clientEmail, 174, 9),
  ]
  contact.forEach((entry, index) =>
    text(entry, 222, y - 18 - index * 14, index ? 9 : 10, index ? "F3" : "F4"),
  )
  text(
    "Issued  " + dateFormat.format(new Date(invoice.issueDate)),
    411,
    y - 18,
    9,
  )
  text(
    "Due      " + dateFormat.format(new Date(invoice.dueDate)),
    411,
    y - 33,
    9,
  )
  y -= Math.max(58, 32 + contact.length * 14)

  if (items) {
    if (invoice.service || invoice.description) {
      section("Service details")
      if (invoice.service && invoice.service !== invoice.description)
        paragraph(invoice.service)
      paragraph(invoice.description)
      y -= 8
    }
    room(66)
    section("Invoice items")
    tableHeader(true)
    for (const item of items.items) {
      const description = wrap(item.description, 238)
      const height = Math.max(description.length, 1) * 14 + 10
      if (y - height < bottom) {
        page()
        tableHeader(true)
      }
      description.forEach((entry, index) =>
        text(entry, left + 10, y - index * 14),
      )
      rightText(String(item.quantity), 325, y)
      rightText(money(item.unitPrice), 429, y)
      rightText(money(item.lineTotal), right - 10, y)
      y -= height
      rule(left, right, y + 10)
    }
  } else {
    section("Service details")
    if (invoice.service && invoice.service !== invoice.description)
      paragraph(invoice.service)
    paragraph(invoice.description)
  }

  y -= 10
  const totals: [string, string][] = []
  if (items) {
    totals.push(["Subtotal", items.subtotal])
    if (/[1-9]/.test(items.discount))
      totals.push(["Discount", "-" + items.discount])
    if (/[1-9]/.test(items.tax))
      totals.push([`Tax (${items.taxRate}%)`, items.tax])
  }
  room(105 + totals.length * 17)
  for (const [label, amount] of totals) {
    text(label, 297, y)
    rightText(money(amount), right - 10, y)
    y -= 17
  }
  box(285, y - 13, right - 285, 29, tint)
  text("Invoice total", 297, y - 2, 11, "F4", blue)
  rightText(money(invoice.total), right - 10, y - 2, 11, true)
  y -= 35
  const suffix = invoice.draft ? "" : " at issue"
  const balance = [
    ["Amount paid" + suffix, "0.00"],
    ["Balance due" + suffix, invoice.total],
  ]
  for (const [label, amount] of balance) {
    text(label, 297, y, 9, "F3", muted)
    rightText(money(amount), right - 10, y, 10)
    y -= 15
  }
  if (!invoice.draft) {
    room(24)
    text("Payment status at issue: Unpaid", left, y, 9, "F3", muted)
    y -= 14
    text(
      "See Billing for payments recorded after issue.",
      left,
      y,
      9,
      "F3",
      muted,
    )
    y -= 15
  }
  if (invoice.paymentTerms) {
    y -= 10
    section("Payment terms")
    paragraph(invoice.paymentTerms)
  }

  pages.forEach((content, index) => {
    commands = content
    rule(left, right, 62)
    text("Thank you for your business.", left, 45, 9, "F3", muted)
    rightText(`Page ${index + 1} of ${pages.length}`, right, 45, 9)
  })
  return serializePdf(
    pages.map((content) => content.join("\n") + "\n"),
    undefined,
    "mixed",
  )
}
