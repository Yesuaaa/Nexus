import { getPrisma } from "../../lib/db.js"
import {
  invoiceSummary,
  invoiceWorkflowPaymentSelect,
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
