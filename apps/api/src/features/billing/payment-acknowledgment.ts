import { getPrisma } from "../../lib/db.js"
import { fail } from "../../shared/http-error.js"
import { isRecordId } from "../../shared/validation.js"
import {
  formatPdfAmount,
  pdfText,
  serializePdf,
  wrapPdfText,
} from "../../shared/pdf.js"
import { isSandboxWorkflowPayment } from "../request-workflow/workflow-payment.js"
import { cashInvoicePayment } from "./commencement-credits.js"

export async function paymentAcknowledgment(scope: {
  paymentId?: string
  invoiceId?: string
  clientId?: string
}) {
  if (!isRecordId(scope.paymentId ?? scope.invoiceId))
    fail(404, "Payment acknowledgment not found")
  const payment = await getPrisma()!.workflowPayment.findFirst({
    where: {
      status: "VERIFIED",
      ...(scope.paymentId
        ? { id: scope.paymentId }
        : { invoice: { id: scope.invoiceId } }),
      ...(scope.clientId
        ? {
            workflow: { request: { clientId: scope.clientId } },
            invoice: {
              id: scope.invoiceId,
              clientId: scope.clientId,
              status: "ISSUED",
              request: { clientId: scope.clientId },
            },
          }
        : {}),
    },
    select: {
      id: true,
      requestId: true,
      amount: true,
      refundedAmount: true,
      currency: true,
      reference: true,
      verifiedAt: true,
      verifiedById: true,
      isTest: true,
      status: true,
      xenditCheckoutId: true,
      refunds: {
        select: { amount: true, refundedAt: true, id: true },
        orderBy: [{ refundedAt: "asc" }, { id: "asc" }],
      },
      invoice: {
        select: {
          invoiceNumber: true,
          currency: true,
          requestId: true,
          clientId: true,
          request: { select: { clientId: true } },
        },
      },
      workflow: {
        select: {
          request: {
            select: {
              client: { select: { fullName: true, email: true } },
              service: { select: { name: true } },
              referenceNumber: true,
            },
          },
          approval: { select: { quotation: { select: { version: true } } } },
        },
      },
    },
  })
  if (
    !payment ||
    !payment.amount.gt(0) ||
    (payment.invoice &&
      (payment.invoice.requestId !== payment.requestId ||
        payment.invoice.currency !== payment.currency ||
        payment.invoice.clientId !== payment.invoice.request.clientId))
  )
    fail(404, "Payment acknowledgment not found")
  const test = isSandboxWorkflowPayment(payment)
  const date = (value: Date) =>
    new Intl.DateTimeFormat("en-PH", {
      timeZone: "Asia/Manila",
      dateStyle: "medium",
    }).format(value)
  const money = (value: { toFixed: (n: number) => string }) =>
    `${payment.currency} ${formatPdfAmount(value.toFixed(2))}`
  const lines: string[] = [
    "EXP Digital Solutions",
    "PAYMENT ACKNOWLEDGMENT",
    ...(test ? ["TEST DOCUMENT - NOT A LIVE PAYMENT"] : []),
    "System-generated acknowledgment. Not a provider receipt or tax invoice.",
    `Client: ${payment.workflow.request.client.fullName || payment.workflow.request.client.email}`,
    `Payment: Commencement payment - ${payment.workflow.request.service.name}`,
    `Payment reference: ${payment.reference || "Not recorded"}`,
    `Recognized: ${payment.verifiedAt ? date(payment.verifiedAt) : "Date not recorded"}`,
    `Method: ${payment.xenditCheckoutId ? "Xendit hosted checkout" : "Not recorded"}`,
    ...(payment.xenditCheckoutId && payment.reference
      ? [`Provider reference: ${payment.reference}`]
      : []),
    ...(payment.workflow.request.referenceNumber
      ? [`Booking reference: ${payment.workflow.request.referenceNumber}`]
      : []),
    ...(payment.workflow.approval?.quotation
      ? [`Quotation: version ${payment.workflow.approval.quotation.version}`]
      : []),
    ...(payment.invoice
      ? [`Invoice: ${payment.invoice.invoiceNumber}`]
      : ["Invoice: Unallocated"]),
    "Verification status: Verified",
    `Original received amount: ${money(payment.amount)}`,
    `Total refunded: ${money(payment.refundedAmount)}`,
    ...payment.refunds.map(
      (refund) =>
        `Refund ${date(refund.refundedAt)}: ${money(refund.amount)} (reference ${refund.id})`,
    ),
    ...(payment.refundedAmount.gt(0) && !payment.refunds.length
      ? ["Refund detail not available in this record."]
      : []),
  ]
  return renderAcknowledgment(lines)
}

function renderAcknowledgment(lines: string[]) {
  const pages: string[][] = [[]]
  let y = 790
  for (const [index, line] of lines.entries()) {
    for (const part of wrapPdfText(line, 85)) {
      if (y < 70) {
        pages.push([])
        y = 790
      }
      pages
        .at(-1)!
        .push(
          `BT /${index < 2 ? "F4" : "F3"} ${index === 1 ? 16 : 10} Tf 46 ${y} Td (${pdfText(part)}) Tj ET`,
        )
      y -= index === 1 ? 25 : 18
    }
  }
  return serializePdf(
    pages.map((page) => page.join("\n") + "\n"),
    undefined,
    "mixed",
  )
}

export async function invoicePaymentAcknowledgment(scope: {
  paymentId: string
  invoiceId?: string
  clientId?: string
}) {
  if (
    !isRecordId(scope.paymentId) ||
    (scope.invoiceId && !isRecordId(scope.invoiceId))
  )
    fail(404, "Payment acknowledgment not found")
  const payment = await getPrisma()!.invoicePayment.findFirst({
    where: {
      ...cashInvoicePayment,
      id: scope.paymentId,
      amount: { gt: 0 },
      ...(scope.invoiceId ? { invoiceId: scope.invoiceId } : {}),
      ...(scope.clientId
        ? {
            invoice: {
              clientId: scope.clientId,
              status: "ISSUED",
              request: { clientId: scope.clientId },
            },
          }
        : {}),
    },
    include: {
      invoice: {
        include: {
          client: { select: { fullName: true, email: true } },
          request: { select: { clientId: true } },
          payments: {
            select: {
              amount: true,
              reference: true,
              xenditReference: true,
              paidAt: true,
            },
          },
        },
      },
    },
  })
  if (!payment || payment.invoice.clientId !== payment.invoice.request.clientId)
    fail(404, "Payment acknowledgment not found")
  const originalProviderId = payment.xenditReference?.startsWith("py-")
    ? payment.xenditReference
    : null
  const refunds = originalProviderId
    ? payment.invoice.payments.filter(
        (row) =>
          row.amount.lt(0) &&
          row.xenditReference?.startsWith("rfd-") &&
          row.reference?.startsWith(`${originalProviderId}/`),
      )
    : []
  const money = (value: { toFixed: (n: number) => string }) =>
    `${payment.invoice.currency} ${formatPdfAmount(value.toFixed(2))}`
  const lines = [
    "EXP Digital Solutions",
    "PAYMENT ACKNOWLEDGMENT",
    "System-generated acknowledgment. Not a provider receipt or tax invoice.",
    `Client: ${payment.invoice.client.fullName || payment.invoice.client.email}`,
    `Invoice: ${payment.invoice.invoiceNumber}`,
    "Payment: Invoice payment",
    `Recognized: ${payment.paidAt.toISOString().slice(0, 10)}`,
    `Method: ${payment.methodLabel || "Not recorded"}`,
    `Payment reference: ${payment.reference || "Not recorded"}`,
    ...(originalProviderId
      ? [`Provider reference: ${originalProviderId}`]
      : []),
    "Verification status: Recorded",
    `Original received amount: ${money(payment.amount)}`,
    ...refunds.map(
      (refund) =>
        `Refund ${refund.paidAt.toISOString().slice(0, 10)}: ${money(refund.amount.negated())} (reference ${refund.xenditReference})`,
    ),
  ]
  return renderAcknowledgment(lines)
}
