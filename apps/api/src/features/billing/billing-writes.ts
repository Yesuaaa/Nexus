import { createHash } from "node:crypto"
import { Prisma, type InvoicePayment } from "../../generated/prisma/client.js"
import { getPrisma } from "../../lib/db.js"
import { lockRows, lockServiceRequest } from "../../shared/db/locks.js"
import { manilaCalendarDay } from "../../shared/calendar-date.js"
import { fail, HttpError } from "../../shared/http-error.js"
import { isRecordId, isUuidV4 } from "../../shared/validation.js"
import { writeServiceLog } from "../service-operation-logs/log-writer.js"
import { refreshReadiness } from "../request-workflow/workflow-readiness.js"
import {
  isSandboxWorkflowPayment,
  remainingCapturedAmount,
} from "../request-workflow/workflow-payment.js"
import { claimBillingCreation } from "./billing-creation-receipts.js"
import { invoiceSummary, recognizedCommencement } from "./billing-summary.js"
import {
  appliedCommencementCredit,
  hasNetInvoiceCollections,
  postCommencementCredit,
} from "./commencement-credits.js"
import { calculateInvoiceItems } from "./invoice-itemization.js"
import { invoiceSettlementSchemaAvailable } from "./invoice-settlement-schema.js"
import {
  hasInvoiceCurrencyHold,
  agreedBookingTerms,
  invoiceBookingTermsSelect,
  invoiceCurrencyHoldMessage,
} from "./invoice-currency.js"
import {
  bookingCollectionCapacity,
  bookingCollectionLimitMessage,
  bookingClosedForBilling,
  bookedInvoiceCurrency,
  pendingCommencementReservation,
  prepareBookingInvoiceIssuance,
} from "./booking-collections.js"

function requireBillableRequest(status: string) {
  if (bookingClosedForBilling(status))
    throw new HttpError(
      409,
      "Closed or cancelled service requests cannot be invoiced",
      undefined,
      { code: "REQUEST_CLOSED" },
    )
}

type LockedInvoice = NonNullable<Awaited<ReturnType<typeof readInvoice>>>
async function readInvoice(tx: Prisma.TransactionClient, id: string) {
  return tx.invoice.findUnique({
    where: { id },
    include: { payments: true, workflowPayment: true },
  })
}
function totals(invoice: LockedInvoice) {
  const { collected, outstanding } = invoiceSummary(invoice)
  return {
    collected,
    outstanding,
  }
}
export async function withInvoice<T>(
  id: string,
  operation: (
    tx: Prisma.TransactionClient,
    invoice: LockedInvoice,
  ) => Promise<T>,
  nextRequestId?: string,
  timeout?: number,
): Promise<T> {
  if (!isRecordId(id)) fail(400, "Invalid invoice reference")
  const prisma = getPrisma()!
  const initial = await prisma.invoice.findUnique({
    where: { id },
    select: { requestId: true },
  })
  if (!initial) fail(404, "Invoice not found")
  return prisma.$transaction(
    async (tx) => {
      if (nextRequestId && nextRequestId !== initial.requestId) {
        const requestIds = [initial.requestId, nextRequestId]
        await lockRows(tx, "ServiceRequest", requestIds)
        const requests = await tx.serviceRequest.findMany({
          where: { id: { in: requestIds } },
          select: { acceptedDepartmentId: true },
        })
        await lockRows(
          tx,
          "Department",
          requests.map((request) => request.acceptedDepartmentId),
          "share",
        )
      } else {
        await lockServiceRequest(tx, initial.requestId)
      }
      await lockRows(tx, "Invoice", id)
      const invoice = await readInvoice(tx, id)
      if (!invoice || invoice.requestId !== initial.requestId)
        fail(409, "Invoice changed; refresh and retry")
      return operation(tx, invoice)
    },
    { timeout },
  )
}
export function amount(value: unknown): Prisma.Decimal {
  if (
    typeof value !== "string" ||
    !/^(?:0|[1-9]\d{0,9})(?:\.\d{1,2})?$/.test(value)
  )
    fail(400, "Enter a valid amount with at most two decimal places")
  const result = new Prisma.Decimal(value)
  if (result.lte(0)) fail(400, "Amount must be positive")
  return result
}
export function paymentDate(value: unknown, label = "date"): Date {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    fail(400, `Invalid ${label}`)
  const date = new Date(`${value}T00:00:00.000Z`)
  if (
    !Number.isFinite(date.valueOf()) ||
    date.toISOString().slice(0, 10) !== value
  )
    fail(400, `Invalid ${label}`)
  return date
}
export function optionalText(
  value: unknown,
  label: string,
  max: number,
): string | null {
  if (value === undefined || value === null || value === "") return null
  if (typeof value !== "string" || value.trim().length > max)
    fail(400, `Invalid ${label}`)
  return value.trim() || null
}
function requireOutstanding(invoice: LockedInvoice, value: Prisma.Decimal) {
  if (invoice.status !== "ISSUED")
    fail(409, "Invoice is not eligible for payment")
  const remaining = new Prisma.Decimal(totals(invoice).outstanding)
  if (remaining.lte(0) || value.gt(remaining))
    fail(409, "Payment exceeds the outstanding balance")
}

type CheckoutScope =
  { invoiceId: string } | { invoice: { requestId: { in: string[] } } }

const heldInvoiceCaptureMessage =
  "A card payment captured by Xendit for this invoice is held for review. Apply it to the invoice or refund it in Xendit before making this change."

/**
 * A PENDING live checkout may still capture. A live capture held in EXCEPTION
 * is client money that was neither posted to the invoice nor fully refunded
 * (see applyHeldInvoiceCapture and reconcileXenditInvoiceRefund). Both block
 * other payments, a new checkout and cancelling the invoice.
 */
export async function requireNoLiveInvoiceCheckout(
  tx: Prisma.TransactionClient,
  where: CheckoutScope,
) {
  const checkout = await tx.invoiceCheckout.findFirst({
    where: {
      ...where,
      isTest: false,
      status: { in: ["PENDING", "EXCEPTION"] },
    },
    // "EXCEPTION" sorts first, so a held capture gets its specific message.
    orderBy: { status: "asc" },
    select: { status: true },
  })
  if (checkout?.status === "EXCEPTION") fail(409, heldInvoiceCaptureMessage)
  if (checkout)
    fail(409, "Resolve the live invoice checkout before making this change")
}

/** Live captures held in EXCEPTION stay with the booking until refunded. */
export async function requireNoHeldInvoiceCapture(
  tx: Prisma.TransactionClient,
  where: CheckoutScope,
) {
  const checkout = await tx.invoiceCheckout.findFirst({
    where: { ...where, isTest: false, status: "EXCEPTION" },
    select: { id: true },
  })
  if (checkout)
    fail(
      409,
      "This booking has a captured invoice payment awaiting refund and cannot be cancelled.",
    )
}

export async function invoiceCollectionCapacity(
  tx: Prisma.TransactionClient,
  invoice: { requestId: string; currency: string },
  excludedCheckoutId?: string,
) {
  const request = await tx.serviceRequest.findUniqueOrThrow({
    where: { id: invoice.requestId },
    select: {
      ...invoiceBookingTermsSelect,
      workflow: {
        select: { ...invoiceBookingTermsSelect.workflow.select, payment: true },
      },
    },
  })
  const { total, currency } = agreedBookingTerms(request)
  const payment = request.workflow?.payment
  const commencement = payment?.currency === invoice.currency ? payment : null
  if (total !== null) {
    if (invoice.currency !== currency) fail(409, invoiceCurrencyHoldMessage)
    const captured = recognizedCommencement({
      currency,
      workflowPayment: commencement ?? null,
    })
    const reserved = captured
      ? remainingCapturedAmount(captured)
      : pendingCommencementReservation(commencement)
    const capacity = await bookingCollectionCapacity(
      tx,
      invoice.requestId,
      invoice.currency,
      total,
      excludedCheckoutId,
    )
    return Prisma.Decimal.max(0, capacity.minus(reserved))
  }
  return null
}
/**
 * One offline receipt (method label namespace + trimmed reference) is recorded
 * once across all invoices, so one transfer can never be counted twice. Staff
 * split a transfer that pays several invoices into suffixed references.
 */
const duplicateReceiptMessage =
  "This receipt reference is already recorded. If one transfer pays several invoices, record each part with its own reference suffix (for example BDO-555-A and BDO-555-B)."

async function findOfflineReceipt(
  tx: Prisma.TransactionClient,
  methodLabel: string | null,
  reference: string,
) {
  // Also catches "bdo-777" after "BDO-777", which the exact unique index
  // InvoicePayment_offline_receipt_key lets through.
  const [payment] = await tx.$queryRaw<InvoicePayment[]>`
    SELECT * FROM "InvoicePayment"
    WHERE COALESCE("methodLabel", '') = ${methodLabel ?? ""}
      AND NULLIF(btrim("reference"), '') IS NOT NULL
      AND lower(btrim("reference")) = lower(${reference})
    LIMIT 1
  `
  return payment
}

export async function recordInvoicePayment(
  id: string,
  actorId: string,
  input: Record<string, unknown>,
) {
  const value = amount(input.amount)
  const paidAt = paymentDate(input.paidAt, "payment date")
  if (paidAt > manilaCalendarDay())
    fail(400, "Payment date cannot be in the future")
  const reference = optionalText(input.reference, "reference", 300)
  const note = optionalText(input.note, "note", 2000)
  const methodId =
    input.methodId == null || input.methodId === "" ? null : input.methodId
  if (methodId !== null && !isRecordId(methodId))
    fail(400, "Invalid payment method")
  if (!isUuidV4(input.idempotencyKey)) fail(400, "Invalid idempotency key")
  const key = input.idempotencyKey
  return withInvoice(id, async (tx, invoice) => {
    if (methodId) await lockRows(tx, "BillingPaymentMethod", methodId)
    const method = methodId
      ? await tx.billingPaymentMethod.findUnique({ where: { id: methodId } })
      : null
    if (methodId && !method) fail(400, "Payment method not found")
    const methodLabel = method?.label ?? null
    const prior = await tx.invoicePayment.findUnique({
      where: {
        createdById_idempotencyKey: {
          createdById: actorId,
          idempotencyKey: key,
        },
      },
    })
    if (prior) {
      if (
        prior.invoiceId !== id ||
        !prior.amount.equals(value) ||
        prior.paidAt.getTime() !== paidAt.getTime() ||
        prior.reference !== reference ||
        prior.note !== note ||
        prior.methodLabel !== methodLabel
      )
        fail(409, "Idempotency key was already used for a different payment")
      return { created: false, payment: prior, ...totals(invoice) }
    }
    if (reference) {
      const receipt = await findOfflineReceipt(tx, methodLabel, reference)
      if (receipt) {
        // Only an exact resubmission on the same invoice replays the receipt.
        if (
          receipt.invoiceId !== id ||
          !receipt.amount.equals(value) ||
          receipt.paidAt.getTime() !== paidAt.getTime() ||
          receipt.note !== note
        )
          fail(409, duplicateReceiptMessage)
        return { created: false, payment: receipt, ...totals(invoice) }
      }
    }
    requireOutstanding(invoice, value)
    const request = await tx.serviceRequest.findUniqueOrThrow({
      where: { id: invoice.requestId },
      select: { status: true },
    })
    requireBillableRequest(request.status)
    await requireNoLiveInvoiceCheckout(tx, { invoiceId: id })
    const capacity = await invoiceCollectionCapacity(tx, invoice)
    if (capacity && value.gt(capacity)) fail(409, bookingCollectionLimitMessage)
    const [payment] = await tx.invoicePayment.createManyAndReturn({
      skipDuplicates: true,
      data: {
        invoiceId: id,
        amount: value,
        paidAt,
        reference,
        note,
        methodLabel,
        createdById: actorId,
        idempotencyKey: key,
      },
    })
    if (!payment) {
      if (reference && (await findOfflineReceipt(tx, methodLabel, reference)))
        fail(409, duplicateReceiptMessage)
      fail(409, "Idempotency key was already used for a different payment")
    }
    await writeServiceLog(
      tx,
      "INVOICE_PAYMENT_RECORDED",
      id,
      invoice.requestId,
      actorId,
      undefined,
      {
        targetLabel: invoice.invoiceNumber,
        changes: [
          {
            field: "Amount",
            before: null,
            after: `${invoice.currency} ${value.toFixed(2)}`,
          },
        ],
      },
    )
    await refreshReadiness(tx, invoice.requestId, null)
    const updated = await readInvoice(tx, id)
    if (!updated) fail(409, "Invoice changed")
    return { created: true, payment, ...totals(updated) }
  })
}
async function logCommencementAllocation(
  tx: Prisma.TransactionClient,
  invoice: {
    id: string
    requestId: string
    invoiceNumber: string
    currency: string
  },
  actorId: string,
  captured: Prisma.Decimal,
) {
  await writeServiceLog(
    tx,
    "INVOICE_PAYMENT_ALLOCATED",
    invoice.id,
    invoice.requestId,
    actorId,
    undefined,
    {
      targetLabel: invoice.invoiceNumber,
      changes: [
        {
          field: "Amount",
          before: null,
          after: `${invoice.currency} ${captured.toFixed(2)}`,
        },
      ],
    },
  )
}

async function commencementApplication(
  tx: Prisma.TransactionClient,
  invoice: LockedInvoice,
) {
  if (
    invoice.status !== "ISSUED" ||
    invoice.workflowPaymentId ||
    (await hasInvoiceCurrencyHold(tx, invoice))
  )
    return null
  const payment = await tx.workflowPayment.findUnique({
    where: { requestId: invoice.requestId },
    include: { invoice: { select: { id: true } } },
  })
  if (
    !payment ||
    payment.status !== "VERIFIED" ||
    isSandboxWorkflowPayment(payment) ||
    payment.currency !== invoice.currency ||
    payment.invoice
  )
    return null
  const applied = await appliedCommencementCredit(tx, payment.id)
  const captured = remainingCapturedAmount(payment)
  const amount = Prisma.Decimal.min(
    captured.minus(applied),
    totals(invoice).outstanding,
  )
  if (!amount.gt(0)) return null
  const useFullLink = applied.isZero() && amount.eq(captured)
  if (!useFullLink && !(await invoiceSettlementSchemaAvailable(tx))) return null
  return { payment, amount, useFullLink }
}

export async function allocateCommencement(
  id: string,
  actorId: string,
  paymentId: unknown,
) {
  if (!isRecordId(paymentId)) fail(400, "Invalid payment reference")
  return withInvoice(id, async (tx, invoice) => {
    const allocation = await commencementApplication(tx, invoice)
    if (!allocation || allocation.payment.id !== paymentId)
      fail(409, "Commencement payment is not eligible for allocation")
    const { payment, amount, useFullLink } = allocation
    await requireNoLiveInvoiceCheckout(tx, { invoiceId: id })
    await tx.invoice.update({
      where: { id },
      data: {
        ...(useFullLink ? { workflowPaymentId: payment.id } : {}),
        version: { increment: 1 },
      },
    })
    if (!useFullLink)
      await postCommencementCredit(tx, {
        invoiceId: id,
        paymentId: payment.id,
        actorId,
        amount,
        date: payment.verifiedAt ?? new Date(),
      })
    await logCommencementAllocation(tx, invoice, actorId, amount)
    const updated = await readInvoice(tx, id)
    if (!updated) fail(409, "Invoice changed")
    return totals(updated)
  })
}

export async function eligibleCommencement(id: string) {
  if (!isRecordId(id)) fail(400, "Invalid payment reference")
  const prisma = getPrisma()!
  const invoice = await readInvoice(prisma, id)
  if (!invoice) fail(404, "Invoice not found")
  const allocation = await commencementApplication(prisma, invoice)
  return allocation
    ? {
        id: allocation.payment.id,
        amount: allocation.amount.toFixed(2),
        reference: allocation.payment.reference,
      }
    : null
}
export async function cancelInvoice(
  id: string,
  actorId: string,
  version: unknown,
) {
  if (!Number.isSafeInteger(version) || (version as number) < 0)
    fail(400, "Invalid invoice version")
  return withInvoice(id, async (tx, invoice) => {
    if (invoice.version !== version)
      fail(409, "Invoice changed; refresh and retry")
    await requireNoLiveInvoiceCheckout(tx, { invoiceId: id })
    if (
      invoice.status === "CANCELLED" ||
      (invoice.workflowPayment &&
        remainingCapturedAmount(invoice.workflowPayment).gt(0)) ||
      hasNetInvoiceCollections(invoice.payments)
    )
      fail(409, "Invoice cannot be cancelled")
    const updated = await tx.invoice.update({
      where: { id },
      data: { status: "CANCELLED", version: { increment: 1 } },
    })
    await writeServiceLog(
      tx,
      "INVOICE_CANCELLED",
      id,
      invoice.requestId,
      actorId,
      undefined,
      {
        targetLabel: invoice.invoiceNumber,
        changes: [
          { field: "Status", before: invoice.status, after: "CANCELLED" },
        ],
      },
    )
    return updated
  })
}

export async function issueInvoice(
  id: string,
  actorId: string,
  version: unknown,
) {
  if (!Number.isSafeInteger(version) || (version as number) < 0)
    fail(400, "Invalid invoice version")
  return withInvoice(id, (tx, invoice) =>
    issueLockedInvoice(tx, invoice, actorId, version),
  )
}

async function issueLockedInvoice(
  tx: Prisma.TransactionClient,
  invoice: LockedInvoice,
  actorId: string,
  version: unknown,
) {
  const { id } = invoice
  if (invoice.status !== "DRAFT" || invoice.version !== version)
    fail(409, "Invoice changed; refresh and retry")
  if (
    invoice.total.lte(0) ||
    invoice.dueDate < invoice.issueDate ||
    invoice.workflowPaymentId ||
    invoice.payments.length
  )
    fail(409, "Invoice is not eligible for issuance")
  const request = await tx.serviceRequest.findUnique({
    where: { id: invoice.requestId },
    include: {
      client: { select: { fullName: true, email: true } },
      service: { select: { name: true } },
      project: { select: { id: true, name: true, clientId: true } },
    },
  })
  if (
    !request ||
    request.clientId !== invoice.clientId ||
    (invoice.projectId &&
      (request.project?.id !== invoice.projectId ||
        request.project.clientId !== request.clientId))
  )
    fail(409, "Invoice associations no longer match")
  requireBillableRequest(request.status)
  if (
    invoice.quotationId &&
    !(await tx.workflowQuotation.findFirst({
      where: {
        id: invoice.quotationId,
        requestId: invoice.requestId,
        status: "ACCEPTED",
      },
      select: { id: true },
    }))
  )
    fail(409, "Invoice quotation is not approved for this request")
  const allocation = await prepareBookingInvoiceIssuance(tx, invoice)
  await lockRows(tx, "BillingConfiguration", "global", "share")
  const configuration = await tx.billingConfiguration.findUniqueOrThrow({
    where: { id: "global" },
  })
  const issued = await tx.invoice.update({
    where: { id },
    data: {
      status: "ISSUED",
      ...(allocation?.useFullLink ? { workflowPaymentId: allocation.id } : {}),
      issuedAt: new Date(),
      version: { increment: 1 },
      issuedSnapshot: {
        invoiceNumber: invoice.invoiceNumber,
        clientId: invoice.clientId,
        clientName: request.client.fullName,
        clientEmail: request.client.email,
        requestId: invoice.requestId,
        requestTitle: request.title,
        serviceName: request.service.name,
        projectId: invoice.projectId,
        projectName: invoice.projectId ? (request.project?.name ?? null) : null,
        description: invoice.description,
        itemization: invoice.itemization,
        total: invoice.total.toFixed(2),
        currency: invoice.currency,
        issueDate: invoice.issueDate.toISOString(),
        dueDate: invoice.dueDate.toISOString(),
        // "" marks a recurring invoice whose schedule set no terms of its own.
        paymentTerms: invoice.recurringTerms || configuration.defaultTerms,
      },
    },
  })
  await writeServiceLog(
    tx,
    "INVOICE_ISSUED",
    id,
    invoice.requestId,
    actorId,
    undefined,
    {
      targetLabel: invoice.invoiceNumber,
      changes: [{ field: "Status", before: "DRAFT", after: "ISSUED" }],
    },
  )
  if (allocation) {
    if (!allocation.useFullLink)
      await postCommencementCredit(tx, {
        invoiceId: id,
        paymentId: allocation.id,
        actorId,
        amount: allocation.amount,
        date: allocation.date,
      })
    await logCommencementAllocation(tx, issued, actorId, allocation.amount)
  }
  return issued
}

type DraftInput = {
  requestId: string
  description: string
  itemization?: Prisma.InputJsonValue
  total: Prisma.Decimal
  issueDate: Date
  dueDate: Date
  projectId: string | null
  quotationId: string | null
}
function parseDraft(input: Record<string, unknown>): DraftInput {
  if (!isRecordId(input.requestId)) fail(400, "Invalid service request")
  if (
    typeof input.description !== "string" ||
    !input.description.trim() ||
    input.description.trim().length > 4000
  )
    fail(400, "Invalid description")
  const issueDate = paymentDate(input.issueDate)
  const dueDate = paymentDate(input.dueDate)
  if (dueDate < issueDate) fail(400, "Due date must not precede issue date")
  const projectId =
    input.projectId == null || input.projectId === "" ? null : input.projectId
  const quotationId =
    input.quotationId == null || input.quotationId === ""
      ? null
      : input.quotationId
  if (
    (projectId !== null && !isRecordId(projectId)) ||
    (quotationId !== null && !isRecordId(quotationId))
  )
    fail(400, "Invalid invoice association")
  const itemization =
    input.items === undefined ? undefined : calculateInvoiceItems(input)
  return {
    requestId: input.requestId,
    description: input.description.trim(),
    ...(itemization ? { itemization } : {}),
    total: amount(itemization?.total ?? input.total),
    issueDate,
    dueDate,
    projectId,
    quotationId,
  }
}
async function validateDraftAssociations(
  tx: Prisma.TransactionClient,
  draft: DraftInput,
) {
  const request = await tx.serviceRequest.findUnique({
    where: { id: draft.requestId },
    select: {
      clientId: true,
      status: true,
      project: { select: { id: true, clientId: true } },
    },
  })
  if (!request) fail(404, "Service request not found")
  requireBillableRequest(request.status)
  if (
    draft.projectId &&
    (draft.projectId !== request.project?.id ||
      request.project.clientId !== request.clientId)
  )
    fail(400, "Project does not belong to the service request")
  if (
    draft.quotationId &&
    !(await tx.workflowQuotation.findFirst({
      where: {
        id: draft.quotationId,
        requestId: draft.requestId,
        status: "ACCEPTED",
      },
      select: { id: true },
    }))
  )
    fail(400, "Quotation is not approved for the service request")
  return request.clientId
}
function prepareInvoiceCreation(
  actorId: string,
  input: Record<string, unknown>,
  recurring?: {
    tx: Prisma.TransactionClient
    clientId: string
    paymentTerms: string
  },
) {
  if (input.items === undefined) fail(400, "New invoices require invoice items")
  const replacesInvoiceId = input.replacesInvoiceId
  if (replacesInvoiceId !== undefined && !isRecordId(replacesInvoiceId))
    fail(400, "Invalid replacement invoice reference")
  const draft = parseDraft(input)
  const create = async (tx: Prisma.TransactionClient) => {
    await lockServiceRequest(tx, draft.requestId)
    const clientId = await validateDraftAssociations(tx, draft)
    if (recurring && clientId !== recurring.clientId)
      fail(409, "The service request client changed")
    let replacedNumber: string | undefined
    if (typeof replacesInvoiceId === "string") {
      await lockRows(tx, "Invoice", replacesInvoiceId)
      const original = await readInvoice(tx, replacesInvoiceId)
      if (
        !original ||
        original.status !== "CANCELLED" ||
        original.requestId !== draft.requestId ||
        original.clientId !== clientId ||
        original.workflowPaymentId ||
        original.payments.length
      )
        throw new HttpError(
          409,
          "Replacement requires a cancelled unpaid invoice for this request",
          undefined,
          { code: "REPLACEMENT_UNAVAILABLE" },
        )
      replacedNumber = original.invoiceNumber
    }
    await lockRows(tx, "BillingConfiguration", "global", "share")
    const configuration = await tx.billingConfiguration.findUniqueOrThrow({
      where: { id: "global" },
    })
    let invoiceNumber = ""
    for (let attempt = 0; attempt < 100; attempt++) {
      const [sequence] = await tx.$queryRaw<
        { value: bigint }[]
      >`SELECT nextval('"BillingInvoiceNumberSequence"') AS value`
      invoiceNumber = `${configuration.invoicePrefix}-${sequence.value.toString().padStart(6, "0")}`
      if (
        !(await tx.invoice.findUnique({
          where: { invoiceNumber },
          select: { id: true },
        }))
      )
        break
      invoiceNumber = ""
    }
    if (!invoiceNumber) fail(409, "Unable to reserve an invoice number")
    const invoice = await tx.invoice.create({
      data: {
        ...draft,
        invoiceNumber,
        clientId,
        createdById: actorId,
        currency: await bookedInvoiceCurrency(tx, draft.requestId),
        recurringTerms: recurring?.paymentTerms,
      },
    })
    await writeServiceLog(
      tx,
      "INVOICE_CREATED",
      invoice.id,
      invoice.requestId,
      actorId,
      undefined,
      {
        targetLabel: invoice.invoiceNumber,
        changes: [
          { field: "Status", before: null, after: "DRAFT" },
          ...(replacedNumber
            ? [
                {
                  field: "Replaces invoice",
                  before: null,
                  after: replacedNumber,
                },
              ]
            : []),
          {
            field: "Total",
            before: null,
            after: `${invoice.currency} ${invoice.total.toFixed(2)}`,
          },
        ],
      },
    )
    return invoice
  }
  return { draft, replacesInvoiceId, create }
}
export async function createInvoice(
  actorId: string,
  input: Record<string, unknown>,
  recurring: {
    tx: Prisma.TransactionClient
    clientId: string
    paymentTerms: string
  },
) {
  return prepareInvoiceCreation(actorId, input, recurring).create(recurring.tx)
}

/** Issue the server-calculated, uninvoiced balance under the booking lock. */
export async function issueProjectBalanceInvoice(
  tx: Prisma.TransactionClient,
  actorId: string,
  project: { id: string; requestId: string },
  balance: Prisma.Decimal,
) {
  await lockRows(tx, "BillingConfiguration", "global", "share")
  const { defaultDueDays } = await tx.billingConfiguration.findUniqueOrThrow({
    where: { id: "global" },
    select: { defaultDueDays: true },
  })
  const issue = manilaCalendarDay()
  const due = new Date(issue)
  due.setUTCDate(due.getUTCDate() + defaultDueDays)
  const description = "Remaining project balance"
  const draft = await prepareInvoiceCreation(actorId, {
    requestId: project.requestId,
    projectId: project.id,
    description,
    items: [{ description, quantity: 1, unitPrice: balance.toFixed(2) }],
    issueDate: issue.toISOString().slice(0, 10),
    dueDate: due.toISOString().slice(0, 10),
  }).create(tx)
  return issueLockedInvoice(
    tx,
    { ...draft, payments: [], workflowPayment: null },
    actorId,
    draft.version,
  )
}

export async function createInvoiceDraft(
  actorId: string,
  input: Record<string, unknown>,
) {
  const key = input.idempotencyKey
  if (key !== undefined && !isUuidV4(key))
    fail(400, "Invalid invoice submission key")
  const { draft, replacesInvoiceId, create } = prepareInvoiceCreation(
    actorId,
    input,
  )
  if (key === undefined)
    return { invoice: await getPrisma()!.$transaction(create), created: true }

  // Match the branch 320 fingerprint so persisted claims need no rewrite.
  const payloadHash = createHash("sha256")
    .update(JSON.stringify({ ...draft, replacesInvoiceId }))
    .digest("hex")
  const identity = { actorId, key }
  return getPrisma()!.$transaction(
    async (tx) => {
      const existing = await claimBillingCreation(
        tx,
        identity,
        "INVOICE",
        payloadHash,
      )
      if (existing) {
        const invoice = existing.invoiceId
          ? await tx.invoice.findFirst({
              where: {
                id: existing.invoiceId,
                createdById: actorId,
                requestId: draft.requestId,
              },
              include: { request: { select: { clientId: true } } },
            })
          : null
        if (!invoice)
          fail(409, "The invoice for this submission is no longer available")
        const { request, ...record } = invoice
        if (record.clientId !== request.clientId)
          fail(409, "The invoice for this submission is no longer available")
        return { invoice: record, created: false }
      }
      const invoice = await create(tx)
      await tx.expenseCreationReceipt.update({
        where: { actorId_key: identity },
        data: { invoiceId: invoice.id },
      })
      return { invoice, created: true }
    },
    { isolationLevel: "ReadCommitted" },
  )
}

export async function editInvoice(
  id: string,
  actorId: string,
  input: Record<string, unknown>,
) {
  const draft = parseDraft(input)
  if (!Number.isSafeInteger(input.version) || (input.version as number) < 0)
    fail(400, "Invalid invoice version")
  return withInvoice(
    id,
    async (tx, invoice) => {
      if (invoice.status !== "DRAFT" || invoice.version !== input.version)
        fail(409, "Invoice changed; refresh and retry")
      if (
        invoice.recurringTerms !== null &&
        draft.requestId !== invoice.requestId
      )
        fail(
          409,
          "A recurring invoice must stay linked to its original request",
        )
      if (invoice.itemization && !draft.itemization)
        fail(400, "Itemized invoices require invoice items")
      if (invoice.workflowPaymentId || invoice.payments.length)
        fail(409, "A draft with collections cannot be edited")
      const clientId = await validateDraftAssociations(tx, draft)
      const updated = await tx.invoice.update({
        where: { id },
        data: {
          ...draft,
          clientId,
          currency: await bookedInvoiceCurrency(tx, draft.requestId),
          version: { increment: 1 },
        },
      })
      await writeServiceLog(
        tx,
        "INVOICE_EDITED",
        id,
        updated.requestId,
        actorId,
        undefined,
        {
          targetLabel: invoice.invoiceNumber,
          changes: [
            {
              field: "Service request",
              before: invoice.requestId,
              after: updated.requestId,
            },
            {
              field: "Total",
              before: `${invoice.currency} ${invoice.total.toFixed(2)}`,
              after: `${updated.currency} ${updated.total.toFixed(2)}`,
            },
            {
              field: "Issue date",
              before: invoice.issueDate.toISOString().slice(0, 10),
              after: updated.issueDate.toISOString().slice(0, 10),
            },
            {
              field: "Due date",
              before: invoice.dueDate.toISOString().slice(0, 10),
              after: updated.dueDate.toISOString().slice(0, 10),
            },
          ],
        },
      )
      return updated
    },
    draft.requestId,
  )
}
