import { readTransaction } from "../../lib/database-read.js"
import { fail } from "../../shared/http-error.js"
import { manilaCalendarDay } from "../../shared/calendar-date.js"
import { creditedPaymentId } from "./commencement-credits.js"
import {
  bookingClosedForBilling,
  invoicePayableBalance,
  readBookingPayableBalances,
} from "./booking-collections.js"
import {
  invoiceBookingTermsSelect,
  invoiceCurrencyOnHold,
} from "./invoice-currency.js"
import {
  invoiceSummary,
  invoiceWorkflowPaymentSelect,
  recognizedCommencement,
} from "./billing-summary.js"

export function listClientInvoices(clientId: string) {
  return readTransaction(async (tx) => {
    const invoices = await tx.invoice.findMany({
      where: { clientId, status: "ISSUED", request: { clientId } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: {
        id: true,
        requestId: true,
        invoiceNumber: true,
        description: true,
        itemization: true,
        issuedSnapshot: true,
        total: true,
        status: true,
        dueDate: true,
        currency: true,
        request: { select: { status: true, ...invoiceBookingTermsSelect } },
        payments: { select: { amount: true } },
        workflowPayment: { select: invoiceWorkflowPaymentSelect },
      },
    })
    const balances = await readBookingPayableBalances(
      tx,
      invoices.map(({ requestId }) => requestId),
    )
    return invoices.map(
      ({
        payments,
        workflowPayment,
        issuedSnapshot,
        request,
        requestId,
        ...invoice
      }) => {
        const currencyOnHold = invoiceCurrencyOnHold(invoice.currency, request)
        const summary = invoiceSummary({
          ...invoice,
          payments,
          workflowPayment,
        })
        return {
          ...invoice,
          bookingClosed: bookingClosedForBilling(request.status),
          currencyOnHold,
          payableBalance: invoicePayableBalance(
            summary.outstanding,
            balances.get(requestId),
            currencyOnHold,
          ),
          itemization:
            issuedSnapshot &&
            typeof issuedSnapshot === "object" &&
            !Array.isArray(issuedSnapshot) &&
            "itemization" in issuedSnapshot
              ? issuedSnapshot.itemization
              : invoice.itemization,
          ...summary,
        }
      },
    )
  })
}

export function readIssuedInvoice(id: string, clientId?: string) {
  return readTransaction(async (tx) => {
    const invoice = await tx.invoice.findFirst({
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
        request: {
          select: {
            title: true,
            status: true,
            service: { select: { name: true } },
            ...invoiceBookingTermsSelect,
          },
        },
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
      source: creditedPaymentId(payment.xenditReference)
        ? payment.amount.lt(0)
          ? "Commencement refund"
          : "Commencement payment"
        : payment.xenditReference?.startsWith("rfd-")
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
          paidAt: manilaCalendarDay(refund.refundedAt)
            .toISOString()
            .slice(0, 10),
          source: "Commencement refund",
          method: null,
          reference: null,
        })
      }
    payments.sort((a, b) => b.paidAt.localeCompare(a.paidAt))
    const balances = await readBookingPayableBalances(tx, [invoice.requestId])
    const currencyOnHold = invoiceCurrencyOnHold(
      invoice.currency,
      invoice.request,
    )
    const summary = invoiceSummary(invoice)
    return {
      id: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      bookingClosed: bookingClosedForBilling(invoice.request.status),
      currency: invoice.currency,
      currencyOnHold,
      payableBalance: invoicePayableBalance(
        summary.outstanding,
        balances.get(invoice.requestId),
        currencyOnHold,
      ),
      clientName: field(
        "clientName",
        field("clientEmail", invoice.client.fullName || invoice.client.email),
      ),
      service: field("serviceName", invoice.request.service.name),
      request: field("requestTitle", invoice.request.title),
      description: field("description", invoice.description),
      issueDate: field("issueDate", invoice.issueDate.toISOString()).slice(
        0,
        10,
      ),
      dueDate: field("dueDate", invoice.dueDate.toISOString()).slice(0, 10),
      paymentTerms: field("paymentTerms", ""),
      commencementAcknowledgmentAvailable:
        Boolean(commencement) &&
        invoice.workflowPayment?.requestId === invoice.requestId,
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
      ...summary,
    }
  })
}
