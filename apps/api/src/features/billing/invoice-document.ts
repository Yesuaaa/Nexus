import { getPrisma } from "../../lib/db.js"
import { fail } from "../../shared/http-error.js"
import { isRecordId } from "../../shared/validation.js"
import type { InvoicePdfDocument } from "./invoice-pdf.js"

export async function readInvoiceDocument(
  id: string,
  clientId?: string,
): Promise<InvoicePdfDocument> {
  if (!isRecordId(id)) fail(404, "Invoice document not found")
  const db = getPrisma()!
  const invoice = await db.invoice.findFirst({
    where: clientId
      ? { id, clientId, status: "ISSUED", request: { clientId } }
      : { id, status: { in: ["DRAFT", "ISSUED"] } },
    include: {
      client: { select: { fullName: true, email: true } },
      request: { select: { title: true, service: { select: { name: true } } } },
    },
  })
  if (!invoice) fail(404, "Invoice document not found")
  const draft = invoice.status === "DRAFT"
  const snapshot =
    !draft &&
    invoice.issuedSnapshot &&
    typeof invoice.issuedSnapshot === "object" &&
    !Array.isArray(invoice.issuedSnapshot)
      ? invoice.issuedSnapshot
      : {}
  const field = (key: string, fallback = "") =>
    typeof snapshot[key] === "string" ? snapshot[key] : fallback
  const invoiceNumber = field("invoiceNumber", invoice.invoiceNumber)
  const defaultTerms =
    draft && invoice.recurringTerms === null
      ? (
          await db.billingConfiguration.findUnique({
            where: { id: "global" },
            select: { defaultTerms: true },
          })
        )?.defaultTerms
      : undefined
  return {
    invoiceNumber,
    draft,
    clientName: draft ? (invoice.client.fullName ?? "") : field("clientName"),
    clientEmail: draft ? invoice.client.email : field("clientEmail"),
    service: draft ? invoice.request.service.name : field("serviceName"),
    description: field("description", invoice.description),
    issueDate: field("issueDate", invoice.issueDate.toISOString()).slice(0, 10),
    dueDate: field("dueDate", invoice.dueDate.toISOString()).slice(0, 10),
    currency: field("currency", invoice.currency),
    total: field("total", invoice.total.toFixed(2)),
    itemization: Object.hasOwn(snapshot, "itemization")
      ? snapshot.itemization
      : invoice.itemization,
    paymentTerms: draft
      ? (invoice.recurringTerms ?? defaultTerms ?? "")
      : field("paymentTerms"),
  }
}
