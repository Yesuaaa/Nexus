import { getPrisma } from "../../lib/db.js"
import { fail } from "../../shared/http-error.js"
import { manilaCalendarDay } from "../../shared/calendar-date.js"
import {
  invoiceSummary,
  invoiceWorkflowPaymentSelect,
  recognizedCommencement,
} from "./billing-summary.js"

export async function listClientInvoices(clientId: string) {
  const invoices = await getPrisma()!.invoice.findMany({
    where: { clientId, status: "ISSUED", request: { clientId } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: {
      id: true,
      invoiceNumber: true,
      description: true,
      itemization: true,
      issuedSnapshot: true,
      total: true,
      status: true,
      dueDate: true,
      currency: true,
      payments: { select: { amount: true } },
      workflowPayment: { select: invoiceWorkflowPaymentSelect },
    },
  })
  return invoices.map(
    ({ payments, workflowPayment, issuedSnapshot, ...invoice }) => ({
      ...invoice,
      itemization:
        issuedSnapshot &&
        typeof issuedSnapshot === "object" &&
        !Array.isArray(issuedSnapshot) &&
        "itemization" in issuedSnapshot
          ? issuedSnapshot.itemization
          : invoice.itemization,
      ...invoiceSummary({ ...invoice, payments, workflowPayment }),
    }),
  )
}

export async function readIssuedInvoice(id: string, clientId?: string) {
  const invoice = await getPrisma()!.invoice.findFirst({
    where: {
      id,
      status: "ISSUED",
      ...(clientId ? { clientId, request: { clientId } } : {}),
    },
    select: {
      id: true,
      requestId: true,
      invoiceNumber: true,
      description: true,
      itemization: true,
      issuedSnapshot: true,
      total: true,
      status: true,
      issueDate: true,
      dueDate: true,
      currency: true,
      client: { select: { fullName: true, email: true } },
      request: { select: { title: true, service: { select: { name: true } } } },
      payments: {
        orderBy: [{ paidAt: "desc" }, { id: "desc" }],
        select: {
          id: true,
          amount: true,
          paidAt: true,
          methodLabel: true,
          reference: true,
          xenditReference: true,
        },
      },
      workflowPayment: {
        select: {
          ...invoiceWorkflowPaymentSelect,
          verifiedAt: true,
          requestId: true,
          proofFile: {
            select: {
              id: true,
              requestId: true,
              name: true,
              mimeType: true,
              clientVisible: true,
            },
          },
          refunds: { select: { amount: true, refundedAt: true } },
        },
      },
    },
  })
  if (!invoice) fail(404, "Issued invoice not found")
  const snapshot = invoice.issuedSnapshot
  const fields =
    snapshot && typeof snapshot === "object" && !Array.isArray(snapshot)
      ? snapshot
      : {}
  const field = (key: string, fallback: string) =>
    typeof fields[key] === "string" ? fields[key] : fallback
  const commencement = recognizedCommencement(invoice)
  const payments = invoice.payments.map((payment) => ({
    id: payment.id,
    amount: payment.amount.toFixed(2),
    paidAt: payment.paidAt.toISOString().slice(0, 10),
    source: payment.xenditReference?.startsWith("rfd-")
      ? "Invoice refund"
      : "Invoice payment",
    method: payment.methodLabel,
    reference: payment.reference,
  }))
  if (commencement)
    payments.push({
      id: "",
      amount: commencement.amount.toFixed(2),
      paidAt: invoice.workflowPayment?.verifiedAt
        ? manilaCalendarDay(invoice.workflowPayment.verifiedAt)
            .toISOString()
            .slice(0, 10)
        : "",
      source: "Commencement payment",
      method: null,
      reference: commencement.reference,
    })
  if (commencement)
    for (const refund of invoice.workflowPayment?.refunds ?? []) {
      payments.push({
        id: "",
        amount: refund.amount.negated().toFixed(2),
        paidAt: manilaCalendarDay(refund.refundedAt).toISOString().slice(0, 10),
        source: "Commencement refund",
        method: null,
        reference: null,
      })
    }
  payments.sort((a, b) => b.paidAt.localeCompare(a.paidAt))
  return {
    id: invoice.id,
    invoiceNumber: invoice.invoiceNumber,
    currency: invoice.currency,
    clientName: field(
      "clientName",
      field("clientEmail", invoice.client.fullName || invoice.client.email),
    ),
    service: field("serviceName", invoice.request.service.name),
    request: field("requestTitle", invoice.request.title),
    description: field("description", invoice.description),
    issueDate: field("issueDate", invoice.issueDate.toISOString()).slice(0, 10),
    dueDate: field("dueDate", invoice.dueDate.toISOString()).slice(0, 10),
    paymentTerms: field("paymentTerms", ""),
    paymentEvidence:
      commencement &&
      invoice.workflowPayment?.requestId === invoice.requestId &&
      invoice.workflowPayment.proofFile?.requestId === invoice.requestId &&
      invoice.workflowPayment.proofFile.clientVisible
        ? {
            requestId: invoice.requestId,
            file: {
              id: invoice.workflowPayment.proofFile.id,
              name: invoice.workflowPayment.proofFile.name,
              mimeType: invoice.workflowPayment.proofFile.mimeType,
            },
          }
        : null,
    itemization: Object.hasOwn(fields, "itemization")
      ? fields.itemization
      : invoice.itemization,
    payments,
    ...invoiceSummary(invoice),
  }
}
