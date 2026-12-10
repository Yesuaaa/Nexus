import { createHash, randomUUID } from "node:crypto"
import { Prisma } from "../../generated/prisma/client.js"
import { getPrisma } from "../../lib/db.js"
import { isUniqueConflict } from "../../lib/errors.js"
import { manilaCalendarDay } from "../../shared/calendar-date.js"
import { lockRows } from "../../shared/db/locks.js"
import { fail } from "../../shared/http-error.js"
import { paginate } from "../../shared/query/pagination.js"
import { isRecordId, isUuidV4 } from "../../shared/validation.js"
import {
  writeServiceLog,
  type ServiceLogEvent,
} from "../service-operation-logs/log-writer.js"
import type { ServiceLogChange } from "../service-operation-logs/audit-context.js"
import {
  receiptInput,
  validateProject,
  writeExpense,
} from "./billing-expenses.js"
import { amount, optionalText, paymentDate } from "./billing-writes.js"

const zero = new Prisma.Decimal(0)
const day = (value: Date | null) => value?.toISOString().slice(0, 10) ?? null
const billInclude = {
  document: { select: { name: true } },
  project: { select: { id: true, name: true } },
  payments: {
    orderBy: [{ paidOn: "desc" }, { id: "asc" }],
    select: {
      id: true,
      expenseId: true,
      amount: true,
      paidOn: true,
      method: true,
      reference: true,
      actorId: true,
      createdAt: true,
      reversal: true,
      expense: { select: { receipt: { select: { name: true } } } },
    },
  },
} satisfies Prisma.VendorBillInclude
type Bill = Prisma.VendorBillGetPayload<{ include: typeof billInclude }>
type AppliedPayment = { amount: Prisma.Decimal; reversal: object | null }

function balance(total: Prisma.Decimal, payments: readonly AppliedPayment[]) {
  const paid = payments.reduce(
    (sum, payment) => (payment.reversal ? sum : sum.plus(payment.amount)),
    zero,
  )
  return { paid, outstanding: total.minus(paid) }
}

function billView(bill: Bill, observedOn = manilaCalendarDay()) {
  const { paid, outstanding } = balance(bill.amount, bill.payments)
  return {
    ...bill,
    billDate: day(bill.billDate)!,
    dueDate: day(bill.dueDate),
    amount: bill.amount.toFixed(2),
    paid: paid.toFixed(2),
    outstanding: (bill.state === "OPEN" ? outstanding : zero).toFixed(2),
    status:
      bill.state === "OPEN"
        ? outstanding.isZero()
          ? "Paid"
          : paid.gt(0)
            ? "Partially paid"
            : "Open"
        : bill.state === "DRAFT"
          ? "Draft"
          : "Voided",
    planningStatus:
      bill.state !== "OPEN" || !outstanding.gt(0)
        ? null
        : !bill.dueDate
          ? "Unscheduled"
          : bill.dueDate < observedOn
            ? "Overdue"
            : "Upcoming",
    payments: bill.payments.map(({ expense, ...payment }) => ({
      ...payment,
      amount: payment.amount.toFixed(2),
      paidOn: day(payment.paidOn)!,
      evidence: expense.receipt?.name ?? null,
    })),
  }
}

export async function listVendorBills(
  page: number,
  search: string,
  state: "" | "DRAFT" | "OPEN" | "VOIDED",
  id = "",
) {
  const where: Prisma.VendorBillWhereInput = {
    ...(id ? { id } : {}),
    ...(state ? { state } : {}),
    ...(search
      ? {
          OR: [
            { reference: { contains: search, mode: "insensitive" } },
            { vendorName: { contains: search, mode: "insensitive" } },
            { invoiceReference: { contains: search, mode: "insensitive" } },
            { description: { contains: search, mode: "insensitive" } },
          ],
        }
      : {}),
  }
  return getPrisma()!.$transaction(
    async (tx) => {
      const result = await paginate(
        page,
        {
          count: (db) => db.vendorBill.count({ where }),
          rows: (db, window) =>
            db.vendorBill.findMany({
              where,
              ...window,
              include: billInclude,
              orderBy: [{ billDate: "desc" }, { id: "desc" }],
            }),
        },
        { tx },
      )
      return { ...result, rows: result.rows.map((bill) => billView(bill)) }
    },
    { isolationLevel: "RepeatableRead" },
  )
}

export async function findBillingVendors(search: string) {
  return getPrisma()!.billingVendor.findMany({
    where: { name: { contains: search, mode: "insensitive" } },
    select: { id: true, name: true },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    take: 20,
  })
}

export async function vendorBillDocument(id: string) {
  const document = await getPrisma()!.vendorBillDocument.findUnique({
    where: { billId: id },
  })
  if (!document) fail(404, "Vendor bill document not found")
  return document
}

export async function vendorPaymentEvidence(billId: string, paymentId: string) {
  const payment = await getPrisma()!.vendorBillPayment.findFirst({
    where: { id: paymentId, billId },
    select: { expense: { select: { receipt: true } } },
  })
  if (!payment?.expense.receipt) fail(404, "Payment evidence not found")
  return payment.expense.receipt
}

export async function outstandingVendorBills() {
  const rows = await getPrisma()!.vendorBill.findMany({
    where: { state: "OPEN" },
    select: {
      id: true,
      reference: true,
      vendorName: true,
      dueDate: true,
      amount: true,
      payments: {
        select: { amount: true, reversal: { select: { paymentId: true } } },
      },
    },
  })
  return rows.flatMap(({ amount, payments, ...bill }) => {
    const { paid, outstanding } = balance(amount, payments)
    return outstanding.gt(0) ? [{ ...bill, paid, outstanding }] : []
  })
}

function requiredText(value: unknown, label: string, max: number) {
  const valueText = optionalText(value, label, max)
  if (!valueText) fail(400, label + " is required")
  return valueText
}

function reasonFor(value: unknown) {
  const reason = requiredText(value, "Reason", 240)
  if (reason.length < 5) fail(400, "Enter a reason of at least 5 characters")
  return reason
}

async function normalizedKey(tx: Prisma.TransactionClient, value: string) {
  const [result] = await tx.$queryRaw<
    { key: string }[]
  >`SELECT lower(btrim(regexp_replace(${value}, '[[:space:]]+', ' ', 'g'))) AS key`
  if (!result?.key) fail(400, "A nonblank reference or name is required")
  return result.key
}

function dueDateFor(input: unknown, billDate: Date) {
  const due =
    input === null || input === "" || input === undefined
      ? null
      : paymentDate(input, "due date")
  if (due && due < billDate)
    fail(400, "Due date must be on or after the bill date")
  return due
}

async function readBill(tx: Prisma.TransactionClient, id: string) {
  const bill = await tx.vendorBill.findUnique({
    where: { id },
    include: billInclude,
  })
  if (!bill) fail(404, "Vendor bill not found")
  return bill
}

async function withBill<T>(
  id: string,
  work: (tx: Prisma.TransactionClient, bill: Bill) => Promise<T>,
) {
  if (!isRecordId(id)) fail(400, "Invalid vendor bill reference")
  return getPrisma()!.$transaction(
    async (tx) => {
      await lockRows(tx, "VendorBill", id)
      return work(tx, await readBill(tx, id))
    },
    { isolationLevel: "ReadCommitted" },
  )
}

async function logBill(
  tx: Prisma.TransactionClient,
  event: ServiceLogEvent,
  bill: Pick<Bill, "id" | "reference">,
  actor: string,
  changes: ServiceLogChange[],
) {
  await writeServiceLog(tx, event, bill.id, undefined, actor, undefined, {
    targetLabel: bill.reference,
    changes: changes.map(({ field, before, after }) => ({
      field,
      before: typeof before === "string" ? before.slice(0, 240) : before,
      after: typeof after === "string" ? after.slice(0, 240) : after,
    })),
  })
}

function requireVersion(bill: Bill, version: unknown) {
  if (
    typeof version !== "number" ||
    !Number.isSafeInteger(version) ||
    version < 0
  )
    fail(400, "Invalid bill version")
  if (bill.version !== version)
    fail(409, "Vendor bill changed; refresh and try again")
}

async function parseBill(
  tx: Prisma.TransactionClient,
  actorId: string,
  input: Record<string, unknown>,
  billId?: string,
) {
  const projectId = input.projectId || null
  if (projectId !== null && !isRecordId(projectId))
    fail(400, "Invalid project reference")
  await validateProject(tx, projectId)
  const invoiceReference = requiredText(
    input.invoiceReference,
    "Invoice reference",
    300,
  )
  const invoiceKey = await normalizedKey(tx, invoiceReference)
  const billDate = paymentDate(input.billDate, "bill date")
  const dueDate = dueDateFor(input.dueDate, billDate)
  const description = requiredText(input.description, "Description", 1000)
  const category = requiredText(input.category, "Category", 100)
  const total = amount(input.amount)
  const requestedName = requiredText(input.vendor, "Vendor", 300)
  const vendorKey = await normalizedKey(tx, requestedName)
  await tx.billingVendor.createMany({
    data: {
      name: requestedName,
      normalizedKey: vendorKey,
      createdById: actorId,
    },
    skipDuplicates: true,
  })
  const vendor = await tx.billingVendor.findUniqueOrThrow({
    where: { normalizedKey: vendorKey },
  })
  const duplicate = await tx.vendorBill.findUnique({
    where: { vendorId_invoiceKey: { vendorId: vendor.id, invoiceKey } },
    select: { id: true },
  })
  if (duplicate && duplicate.id !== billId)
    fail(409, "This vendor invoice reference already exists")
  return {
    projectId,
    invoiceReference,
    invoiceKey,
    billDate,
    dueDate,
    description,
    category,
    amount: total,
    vendorId: vendor.id,
    vendorName: vendor.name,
  }
}

function billChanges(before: Bill | null, after: Bill): ServiceLogChange[] {
  const pairs: [string, string | null, string | null][] = [
    ["Status", before?.state ?? null, after.state],
    ["Vendor", before?.vendorName ?? null, after.vendorName],
    [
      "Invoice reference",
      before?.invoiceReference ?? null,
      after.invoiceReference,
    ],
    [
      "Description",
      before?.description.slice(0, 160) ?? null,
      after.description.slice(0, 160),
    ],
    ["Category", before?.category ?? null, after.category],
    ["Amount", before?.amount.toFixed(2) ?? null, after.amount.toFixed(2)],
    ["Bill date", before ? day(before.billDate) : null, day(after.billDate)],
    ["Due date", before ? day(before.dueDate) : null, day(after.dueDate)],
    ["Project", before?.projectId ?? null, after.projectId],
  ]
  return pairs
    .filter(([, from, to]) => from !== to)
    .map(([field, before, after]) => ({ field, before, after }))
}

export async function saveVendorBill(
  actorId: string,
  input: Record<string, unknown>,
  id?: string,
) {
  const document = receiptInput(input.document)
  const save = async (tx: Prisma.TransactionClient, current: Bill | null) => {
    if (current) {
      requireVersion(current, input.version)
      if (current.state !== "DRAFT") fail(409, "Only draft bills can be edited")
    }
    const data = await parseBill(tx, actorId, input, current?.id)
    const updated = current
      ? await tx.vendorBill.update({
          where: { id: current.id },
          data: { ...data, version: { increment: 1 } },
        })
      : await tx.vendorBill.create({
          data: {
            ...data,
            reference:
              "VB-" +
              randomUUID().replaceAll("-", "").slice(0, 16).toUpperCase(),
            createdById: actorId,
          },
        })
    if (document)
      await tx.vendorBillDocument.upsert({
        where: { billId: updated.id },
        create: { billId: updated.id, ...document },
        update: document,
      })
    else if (document === null)
      await tx.vendorBillDocument.deleteMany({ where: { billId: updated.id } })
    const result = await readBill(tx, updated.id)
    const changes = billChanges(current, result)
    if (document || (document === null && current?.document))
      changes.push({
        field: "Document",
        before: current?.document ? "Attached" : null,
        after: document ? (current?.document ? "Replaced" : "Attached") : null,
      })
    await logBill(
      tx,
      current ? "VENDOR_BILL_UPDATED" : "VENDOR_BILL_CREATED",
      result,
      actorId,
      changes,
    )
    return billView(result)
  }
  try {
    return id
      ? await withBill(id, save)
      : await getPrisma()!.$transaction((tx) => save(tx, null))
  } catch (error) {
    if (isUniqueConflict(error))
      fail(409, "This vendor invoice reference already exists")
    throw error
  }
}

export async function changeVendorBill(
  actorId: string,
  id: string,
  action: "confirm" | "void" | "due-date",
  input: Record<string, unknown>,
) {
  return withBill(id, async (tx, bill) => {
    requireVersion(bill, input.version)
    if (action === "confirm" && bill.state !== "DRAFT")
      fail(409, "Only drafts can be confirmed")
    if (
      action === "void" &&
      (bill.state === "VOIDED" ||
        bill.payments.some((payment) => !payment.reversal))
    )
      fail(409, "Only unpaid bills can be voided")
    if (
      action === "due-date" &&
      (bill.state !== "OPEN" ||
        !balance(bill.amount, bill.payments).outstanding.gt(0))
    )
      fail(409, "Only outstanding confirmed bills can be rescheduled")
    const reason = action === "confirm" ? null : reasonFor(input.reason)
    const data =
      action === "due-date"
        ? { dueDate: dueDateFor(input.dueDate, bill.billDate) }
        : {
            state:
              action === "confirm" ? ("OPEN" as const) : ("VOIDED" as const),
          }
    const updated = await tx.vendorBill.update({
      where: { id },
      data: { ...data, version: { increment: 1 } },
      include: billInclude,
    })
    const changes = billChanges(bill, updated)
    if (reason) changes.push({ field: "Reason", before: null, after: reason })
    await logBill(
      tx,
      action === "confirm"
        ? "VENDOR_BILL_CONFIRMED"
        : action === "void"
          ? "VENDOR_BILL_VOIDED"
          : "VENDOR_BILL_UPDATED",
      updated,
      actorId,
      changes,
    )
    return billView(updated)
  })
}

export async function recordVendorBillPayment(
  actorId: string,
  id: string,
  input: Record<string, unknown>,
) {
  const key = input.idempotencyKey
  if (!isUuidV4(key)) fail(400, "Invalid payment submission key")
  const total = amount(input.amount)
  const paidOn = paymentDate(input.paidOn, "payment date")
  const method = requiredText(input.method, "Payment method", 100)
  const reference = requiredText(input.reference, "Payment reference", 300)
  const evidence = receiptInput(input.evidence)
  if (!evidence || input.verified !== true)
    fail(
      400,
      "Completed payment verification and supporting evidence are required",
    )
  const payloadHash = createHash("sha256")
    .update(
      JSON.stringify([
        id,
        total.toFixed(2),
        day(paidOn),
        method,
        reference,
        evidence.name,
        evidence.mimeType,
        createHash("sha256").update(evidence.data).digest("hex"),
      ]),
    )
    .digest("hex")
  try {
    return await withBill(id, async (tx, bill) => {
      const existing = await tx.vendorBillPayment.findUnique({
        where: { actorId_key: { actorId, key } },
      })
      if (existing) {
        if (existing.payloadHash !== payloadHash)
          fail(409, "This payment key was used with different details")
        return {
          bill: billView(bill),
          paymentId: existing.id,
          expenseId: existing.expenseId,
          created: false,
        }
      }
      if (bill.state !== "OPEN")
        fail(409, "Only confirmed bills can receive payments")
      if (paidOn < bill.billDate || paidOn > manilaCalendarDay())
        fail(400, "Payment date must be between the bill date and today")
      const outstanding = balance(bill.amount, bill.payments).outstanding
      if (total.gt(outstanding))
        fail(409, "Payment exceeds the outstanding bill amount")
      // Serialize matching payment evidence across bills for the same vendor.
      await lockRows(tx, "BillingVendor", bill.vendorId)
      const paymentKey = await normalizedKey(tx, reference)
      const methodKey = await normalizedKey(tx, method)
      const [duplicate] = await tx.$queryRaw<{ found: boolean }[]>`
        SELECT EXISTS (
          SELECT 1 FROM "VendorBillPayment" p
          JOIN "VendorBill" b ON b.id = p."billId"
          LEFT JOIN "VendorBillPaymentReversal" r ON r."paymentId" = p.id
          WHERE b."vendorId" = ${bill.vendorId} AND r."paymentId" IS NULL
            AND lower(btrim(regexp_replace(p.reference, '[[:space:]]+', ' ', 'g'))) = ${paymentKey}
            AND lower(btrim(regexp_replace(p.method, '[[:space:]]+', ' ', 'g'))) = ${methodKey}
        ) AS found`
      if (duplicate?.found)
        fail(
          409,
          "That payment reference is already recorded for this vendor and method",
        )
      const expense = await writeExpense(
        tx,
        actorId,
        {
          projectId: bill.projectId,
          description: bill.description,
          category: bill.category,
          amount: total,
          expenseDate: paidOn,
          vendor: bill.vendorName,
          reference,
          note: "Vendor bill " + bill.reference,
        },
        evidence,
      )
      const payment = await tx.vendorBillPayment.create({
        data: {
          billId: id,
          expenseId: expense.id,
          amount: total,
          paidOn,
          method,
          reference,
          actorId,
          key,
          payloadHash,
        },
      })
      await tx.vendorBill.update({
        where: { id },
        data: { version: { increment: 1 } },
      })
      await logBill(tx, "VENDOR_BILL_PAYMENT_RECORDED", bill, actorId, [
        { field: "Amount", before: null, after: total.toFixed(2) },
        { field: "Payment date", before: null, after: day(paidOn) },
        { field: "Payment ID", before: null, after: payment.id },
        { field: "Expense ID", before: null, after: expense.id },
      ])
      return {
        bill: billView(await readBill(tx, id)),
        paymentId: payment.id,
        expenseId: expense.id,
        created: true,
      }
    })
  } catch (error) {
    if (isUniqueConflict(error))
      fail(409, "This payment key was used with different details")
    throw error
  }
}

export async function reverseVendorBillPayment(
  actorId: string,
  id: string,
  paymentId: string,
  input: Record<string, unknown>,
) {
  const reason = reasonFor(input.reason)
  return withBill(id, async (tx, bill) => {
    const payment = bill.payments.find((item) => item.id === paymentId)
    if (!payment) fail(404, "Vendor bill payment not found")
    if (payment.reversal) {
      if (
        payment.reversal.reason === reason &&
        payment.reversal.actorId === actorId
      )
        return billView(bill)
      fail(409, "Payment is already reversed")
    }
    requireVersion(bill, input.version)
    await lockRows(tx, "BillingVendor", bill.vendorId)
    await tx.vendorBillPaymentReversal.create({
      data: { paymentId, actorId, reason },
    })
    await tx.vendorBill.update({
      where: { id },
      data: { version: { increment: 1 } },
    })
    await logBill(tx, "VENDOR_BILL_PAYMENT_REVERSED", bill, actorId, [
      { field: "Amount", before: payment.amount.toFixed(2), after: "0.00" },
      { field: "Payment ID", before: paymentId, after: paymentId },
      {
        field: "Expense ID",
        before: payment.expenseId,
        after: payment.expenseId,
      },
      { field: "Reason", before: null, after: reason },
    ])
    return billView(await readBill(tx, id))
  })
}
