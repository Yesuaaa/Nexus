import { clientProjectScope } from "../projects/projects.service.js"
import {
  currentRecordReview,
  recordReviewSelect,
} from "../projects/deliverable-reviews.js"
import type { Prisma } from "../../generated/prisma/client.js"
import { readTransaction } from "../../lib/database-read.js"
import { activeAccount, activeStaff } from "../../shared/query/accounts.js"
import { PAGE_SIZE, pageWindow } from "../../shared/query/pagination.js"
import {
  invoiceSummary,
  invoiceWorkflowPaymentSelect,
} from "../billing/billing-summary.js"
import {
  invoicePayableBalance,
  readBookingPayableBalances,
  unbillableRequestStatuses,
} from "../billing/booking-collections.js"
import {
  invoiceBookingTermsSelect,
  invoiceCurrencyOnHold,
} from "../billing/invoice-currency.js"
import { workflowCheckoutMode } from "./workflow-simulator.js"
import {
  canSubmitAgreement,
  closedRequestStatuses,
  financialWorkflowStates,
  isPublishedSentQuotation,
  terminalWorkflowStates,
} from "./workflow.eligibility.js"

type Action = {
  id: string
  requestId: string | null
  destination?: string
  reference: string | null
  service: string
  title: string
  reason: string
  deadline?: Date
}

export function listClientOutstandingActions(clientId: string, page: number) {
  return readTransaction(async (tx) => {
    const now = new Date()
    const actionableWorkflow: Prisma.RequestWorkflowWhereInput = {
      state: { notIn: [...terminalWorkflowStates, "ON_HOLD"] },
      OR: [
        { requirements: { some: { status: "REQUESTED" } } },
        {
          state: "CLIENT_APPROVAL",
          quotations: {
            some: {
              status: "SENT",
              publishedAt: { not: null },
              validUntil: { gt: now },
            },
          },
        },
        {
          state: { in: [...financialWorkflowStates] },
          OR: [
            {
              agreement: {
                is: {
                  status: "PENDING",
                  documentFile: { clientVisible: true },
                },
              },
            },
            {
              payment: {
                is: { status: "PENDING", mandatory: true, amount: { gt: 0 } },
              },
            },
          ],
        },
      ],
    }
    const records = await tx.serviceRequest.findMany({
      where: {
        clientId,
        client: { ...activeAccount, role: "USER" },
        OR: [
          { status: "AWAITING_CLIENT_INFO", workflow: null },
          {
            status: { notIn: [...closedRequestStatuses] },
            acceptedDepartment: { head: activeStaff },
            workflow: { is: actionableWorkflow },
          },
        ],
      },
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      select: {
        id: true,
        status: true,
        referenceNumber: true,
        service: { select: { name: true } },
        meetings: {
          where: { meeting: { status: "COMPLETED" } },
          take: 1,
          select: { meetingId: true },
        },
        workflow: {
          select: {
            state: true,
            consultationRequired: true,
            quotationApprovalRequired: true,
            requirements: {
              where: { status: "REQUESTED" },
              orderBy: { id: "asc" },
              select: { id: true, title: true },
            },
            _count: {
              select: {
                requirements: {
                  where: { mandatory: true, status: { not: "COMPLETED" } },
                },
                consultations: { where: { status: "COMPLETED" } },
              },
            },
            quotations: {
              orderBy: { version: "desc" },
              take: 1,
              select: {
                id: true,
                status: true,
                publishedAt: true,
                validUntil: true,
                internallyApprovedAt: true,
              },
            },
            agreement: {
              select: {
                id: true,
                status: true,
                documentFileId: true,
                documentFile: { select: { clientVisible: true } },
              },
            },
            payment: {
              select: { id: true, status: true, amount: true, mandatory: true },
            },
          },
        },
      },
    })
    const checkoutMode = await workflowCheckoutMode(tx, clientId)
    const paymentReason =
      checkoutMode === "xendit-live"
        ? "Pay the outstanding balance through Xendit."
        : checkoutMode === "xendit-test"
          ? "Pay the outstanding balance through Xendit test checkout."
          : "Pay the outstanding balance."
    const actions: Action[] = []
    for (const request of records) {
      const common = {
        requestId: request.id,
        reference: request.referenceNumber,
        service: request.service.name,
      }
      const workflow = request.workflow
      if (!workflow) {
        actions.push({
          ...common,
          id: `info:${request.id}`,
          title: "Provide the requested information",
          reason: "Your request is waiting for more information.",
        })
        continue
      }
      for (const item of workflow.requirements) {
        actions.push({
          ...common,
          id: `requirement:${item.id}`,
          title: "Provide the requested information",
          reason: item.title,
        })
      }
      const quote = workflow.quotations[0]
      if (
        workflow.state === "CLIENT_APPROVAL" &&
        quote &&
        isPublishedSentQuotation(quote) &&
        quote.validUntil > now &&
        (!workflow.quotationApprovalRequired || quote.internallyApprovedAt) &&
        !workflow._count.requirements &&
        (!workflow.consultationRequired ||
          workflow._count.consultations ||
          request.meetings.length)
      ) {
        actions.push({
          ...common,
          id: `quotation:${quote.id}`,
          title: "Review your quotation",
          reason: "Accept or request revisions to the latest quotation.",
          deadline: quote.validUntil,
        })
      }
      if (financialWorkflowStates.some((state) => state === workflow.state)) {
        const { agreement, payment } = workflow
        if (
          agreement?.documentFile?.clientVisible &&
          canSubmitAgreement(agreement)
        ) {
          actions.push({
            ...common,
            id: `agreement:${agreement.id}`,
            title: "Sign your agreement",
            reason: "Review the agreement and submit a signed copy.",
          })
        }
        if (
          payment &&
          payment.status !== "VERIFIED" &&
          payment.mandatory &&
          payment.amount.gt(0)
        ) {
          actions.push({
            ...common,
            id: `payment:${payment.id}`,
            title: "Complete your payment",
            reason: paymentReason,
          })
        }
      }
    }
    // Unpaid invoices from Billing logs. Those of a closed or cancelled request
    // can't be paid online, so they aren't something to do here.
    const invoices = await tx.invoice.findMany({
      where: {
        clientId,
        client: { ...activeAccount, role: "USER" },
        status: "ISSUED",
        request: {
          clientId,
          status: { notIn: [...unbillableRequestStatuses] },
        },
      },
      orderBy: [{ dueDate: "asc" }, { id: "asc" }],
      select: {
        id: true,
        invoiceNumber: true,
        requestId: true,
        status: true,
        total: true,
        currency: true,
        dueDate: true,
        request: {
          select: {
            service: { select: { name: true } },
            ...invoiceBookingTermsSelect,
          },
        },
        payments: { select: { amount: true } },
        workflowPayment: { select: invoiceWorkflowPaymentSelect },
      },
    })
    const balances = await readBookingPayableBalances(
      tx,
      invoices.map(({ requestId }) => requestId),
    )
    for (const invoice of invoices) {
      const currencyOnHold = invoiceCurrencyOnHold(
        invoice.currency,
        invoice.request,
      )
      const { outstanding, displayStatus } = invoiceSummary(invoice, now)
      const payable = invoicePayableBalance(
        outstanding,
        balances.get(invoice.requestId),
        currencyOnHold,
      )
      if (Number(payable) <= 0) continue
      const amount = new Intl.NumberFormat("en-PH", {
        style: "currency",
        currency: invoice.currency,
      }).format(Number(payable))
      actions.push({
        id: `invoice:${invoice.id}`,
        requestId: invoice.requestId,
        reference: invoice.invoiceNumber,
        service: invoice.request.service.name,
        title:
          displayStatus === "OVERDUE"
            ? "Pay your overdue invoice"
            : "Pay your invoice",
        reason: `${amount} is still to be paid.`,
        deadline: invoice.dueDate,
        destination: `/billing-logs?invoice=${encodeURIComponent(invoice.id)}`,
      })
    }
    const deliverables = await tx.projectMilestone.findMany({
      where: {
        project: {
          ...clientProjectScope(clientId),
          status: { not: "CANCELLED" },
        },
        deliveryStatus: "SENT_TO_CLIENT",
        OR: [
          {
            workflowFile: {
              clientVisible: true,
              clientDeliverableReviews: { none: { clientId } },
            },
          },
          { workflowFileId: null, recordSentAt: { not: null } },
        ],
      },
      orderBy: [{ sentToClientAt: "desc" }, { id: "desc" }],
      select: {
        id: true,
        title: true,
        workflowFileId: true,
        recordSentAt: true,
        clientReviews: {
          where: { clientId, recordSentAt: { not: null } },
          select: recordReviewSelect,
        },
        project: { select: { id: true, name: true, requestId: true } },
      },
    })
    for (const deliverable of deliverables) {
      if (
        currentRecordReview(
          deliverable.recordSentAt,
          clientId,
          deliverable.clientReviews,
        )
      )
        continue
      actions.push({
        id: "deliverable:" + (deliverable.workflowFileId ?? deliverable.id),
        requestId: deliverable.project.requestId,
        reference: null,
        service: deliverable.project.name,
        title: "Review your deliverable",
        reason: deliverable.title,
        destination:
          "/projects/" +
          encodeURIComponent(deliverable.project.id) +
          "/deliverables/" +
          encodeURIComponent(deliverable.id),
      })
    }
    const { skip, take } = pageWindow(page)
    return {
      actions: actions.slice(skip, skip + take),
      total: actions.length,
      page,
      pageSize: PAGE_SIZE,
    }
  })
}
