import { recordedExpenseWhere } from "./recorded-expense.js"
import { createHash } from "node:crypto"
import { Prisma } from "../../generated/prisma/client.js"
import { getPrisma } from "../../lib/db.js"
import { lockRows } from "../../shared/db/locks.js"
import { fail } from "../../shared/http-error.js"
import { isRecordId, isUuidV4 } from "../../shared/validation.js"
import { paginate } from "../../shared/query/pagination.js"
import { writeServiceLog } from "../service-operation-logs/log-writer.js"
import { amount, optionalText, paymentDate } from "./billing-writes.js"
import { parseWorkflowUpload } from "../request-workflow/workflow.files.js"

export function receiptInput(input: unknown) {
  if (input === undefined || input === null) return input
  const { name, mimeType, data } = parseWorkflowUpload(input)
  if (!["application/pdf", "image/png", "image/jpeg"].includes(mimeType))
    fail(400, "Choose a PDF, PNG, or JPEG receipt")
  return { name, mimeType, data: Uint8Array.from(data) }
}

export async function readExpenseReceipt(id: string) {
  if (!isRecordId(id)) fail(400, "Invalid expense reference")
  const receipt = await getPrisma()!.expenseReceipt.findUnique({
    where: { expenseId: id },
  })
  if (!receipt) fail(404, "Receipt not found")
  return receipt
}

export async function validateProject(
  tx: Prisma.TransactionClient,
  projectId: string | null | undefined,
) {
  if (
    projectId &&
    !(await tx.project.findUnique({
      where: { id: projectId },
      select: { id: true },
    }))
  )
    fail(400, "Project not found")
}

const expenseRelations = {
  vendorBillPayment: { select: { id: true } },
  project: { select: { id: true, name: true } },
  receipt: { select: { name: true, mimeType: true } },
} satisfies Prisma.ExpenseInclude

function parseExpense(input: Record<string, unknown>) {
  const projectId = input.projectId
  if (projectId !== undefined && projectId !== null && !isRecordId(projectId))
    fail(400, "Invalid project reference")
  const description = optionalText(input.description, "description", 1000)
  const category = optionalText(input.category, "category", 100)
  if (!description || !category)
    fail(400, "Description and category are required")
  return {
    projectId,
    description,
    category,
    amount: amount(input.amount),
    expenseDate: paymentDate(input.expenseDate, "expense date"),
    vendor: optionalText(input.vendor, "vendor", 300),
    reference: optionalText(input.reference, "reference", 300),
    note: optionalText(input.note, "note", 2000),
  }
}
export async function listExpenses(
  page: number,
  search: string,
  category: string,
  from: string,
  to: string,
  projectId = "",
) {
  const start = from ? paymentDate(from, "start date") : undefined
  const end = to ? paymentDate(to, "end date") : undefined
  if (start && end && start > end) fail(400, "Invalid date range")
  const where: Prisma.ExpenseWhereInput = {
    AND: [recordedExpenseWhere],
    ...(projectId ? { projectId } : {}),
    ...(category
      ? { category: { equals: category, mode: "insensitive" } }
      : {}),
    ...(start || end ? { expenseDate: { gte: start, lte: end } } : {}),
    ...(search
      ? {
          OR: [
            { description: { contains: search, mode: "insensitive" } },
            { vendor: { contains: search, mode: "insensitive" } },
            { reference: { contains: search, mode: "insensitive" } },
          ],
        }
      : {}),
  }
  return getPrisma()!.$transaction(
    async (tx) => {
      const result = await paginate(
        page,
        {
          rows: (db, window) =>
            db.expense.findMany({
              where,
              ...window,
              orderBy: [{ expenseDate: "desc" }, { id: "desc" }],
              include: {
                ...expenseRelations,
                createdBy: { select: { fullName: true, email: true } },
              },
            }),
          count: (db) => db.expense.count({ where }),
        },
        { tx },
      )
      const groups = await tx.expense.groupBy({
        by: ["category"],
        where,
        _sum: { amount: true },
        orderBy: [{ _sum: { amount: "desc" } }, { category: "asc" }],
      })
      const categories = await tx.expense.groupBy({
        by: ["category"],
        where: { ...recordedExpenseWhere, category: { not: "" } },
        orderBy: { category: "asc" },
      })
      return {
        ...result,
        rows: result.rows.map((row) => ({
          ...row,
          amount: row.amount.toFixed(2),
        })),
        summary: {
          amount: groups
            .reduce(
              (sum, entry) => sum.plus(entry._sum.amount ?? 0),
              new Prisma.Decimal(0),
            )
            .toFixed(2),
          topCategory: groups[0] ? groups[0].category || "Uncategorized" : null,
        },
        categories: categories.map((entry) => entry.category),
      }
    },
    { isolationLevel: "RepeatableRead" },
  )
}
export async function createExpense(
  actorId: string,
  input: Record<string, unknown>,
) {
  const key = input.idempotencyKey
  if (!isUuidV4(key)) fail(400, "Invalid expense submission key")
  const data = parseExpense(input)
  const receipt = receiptInput(input.receipt)
  const payloadHash = createHash("sha256")
    .update(
      JSON.stringify({
        ...data,
        projectId: data.projectId ?? null,
        amount: data.amount.toFixed(2),
        receipt: receipt
          ? {
              name: receipt.name,
              mimeType: receipt.mimeType,
              digest: createHash("sha256").update(receipt.data).digest("hex"),
            }
          : null,
      }),
    )
    .digest("hex")
  const identity = { actorId, key }
  return getPrisma()!.$transaction(
    async (tx) => {
      const claim = await tx.expenseCreationReceipt.createMany({
        data: { ...identity, payloadHash },
        skipDuplicates: true,
      })
      if (!claim.count) {
        const existing = await tx.expenseCreationReceipt.findUniqueOrThrow({
          where: { actorId_key: identity },
        })
        if (existing.payloadHash !== payloadHash)
          fail(
            409,
            "Expense submission key was already used for different input",
          )
        const expense = existing.expenseId
          ? await tx.expense.findUnique({ where: { id: existing.expenseId } })
          : null
        if (!expense)
          fail(409, "The expense for this submission is no longer available")
        return { expense, created: false }
      }
      const expense = await writeExpense(tx, actorId, data, receipt)
      // Keep the original ID on the receipt after deletion so old retries cannot recreate it.
      await tx.expenseCreationReceipt.update({
        where: { actorId_key: identity },
        data: { expenseId: expense.id },
      })
      return { expense, created: true }
    },
    { isolationLevel: "ReadCommitted" },
  )
}
export async function writeExpense(
  tx: Prisma.TransactionClient,
  actorId: string,
  data: ReturnType<typeof parseExpense>,
  receipt?: ReturnType<typeof receiptInput>,
) {
  await validateProject(tx, data.projectId)
  const expense = await tx.expense.create({
    data: {
      ...data,
      createdById: actorId,
      ...(receipt ? { receipt: { create: receipt } } : {}),
    },
  })
  await writeServiceLog(
    tx,
    "EXPENSE_CREATED",
    expense.id,
    undefined,
    actorId,
    undefined,
    {
      targetLabel: expense.description,
      changes: [
        {
          field: "Amount",
          before: null,
          after: `PHP ${expense.amount.toFixed(2)}`,
        },
        { field: "Category", before: null, after: expense.category },
        { field: "Project", before: null, after: expense.projectId },
        {
          field: "Receipt",
          before: null,
          after: receipt ? "Attached" : null,
        },
      ],
    },
  )
  return expense
}

export async function editExpense(
  id: string,
  actorId: string,
  input: Record<string, unknown>,
) {
  if (
    !isRecordId(id) ||
    !Number.isSafeInteger(input.version) ||
    (input.version as number) < 0
  )
    fail(400, "Invalid expense reference or version")
  const data = parseExpense(input)
  const receipt = receiptInput(input.receipt)
  return getPrisma()!.$transaction(async (tx) => {
    await lockRows(tx, "Expense", id)
    const current = await tx.expense.findUnique({
      where: { id },
      include: expenseRelations,
    })
    if (!current) fail(404, "Expense not found")
    if (current.vendorBillPayment)
      fail(409, "Correct this expense through its vendor bill")
    if (current.version !== input.version)
      fail(409, "Expense changed; refresh and retry")
    await validateProject(tx, data.projectId)
    if (receipt === null)
      await tx.expenseReceipt.deleteMany({ where: { expenseId: id } })
    else if (receipt)
      await tx.expenseReceipt.upsert({
        where: { expenseId: id },
        create: { expenseId: id, ...receipt },
        update: receipt,
      })
    const expense = await tx.expense.update({
      where: { id },
      data: { ...data, version: { increment: 1 } },
    })
    await writeServiceLog(
      tx,
      "EXPENSE_EDITED",
      id,
      undefined,
      actorId,
      undefined,
      {
        targetLabel: expense.description,
        changes: [
          {
            field: "Amount",
            before: `PHP ${current.amount.toFixed(2)}`,
            after: `PHP ${expense.amount.toFixed(2)}`,
          },
          {
            field: "Category",
            before: current.category,
            after: expense.category,
          },
          {
            field: "Project",
            before: current.projectId,
            after: expense.projectId,
          },
          ...(receipt !== undefined
            ? [
                {
                  field: "Receipt",
                  before: current.receipt ? "Attached" : null,
                  after: receipt
                    ? current.receipt
                      ? "Replaced"
                      : "Attached"
                    : null,
                },
              ]
            : []),
        ],
      },
    )
    return expense
  })
}
export async function deleteExpense(
  id: string,
  actorId: string,
  version: unknown,
) {
  if (!isRecordId(id)) fail(400, "Invalid expense reference")
  if (!Number.isSafeInteger(version) || (version as number) < 0)
    fail(400, "Invalid expense version")
  await getPrisma()!.$transaction(async (tx) => {
    await lockRows(tx, "Expense", id)
    const current = await tx.expense.findUnique({
      where: { id },
      include: expenseRelations,
    })
    if (!current) fail(404, "Expense not found")
    if (current.version !== version)
      fail(409, "Expense changed; refresh and retry")
    if (current.vendorBillPayment)
      fail(409, "Correct this expense through its vendor bill")
    await tx.expense.delete({ where: { id } })
    await writeServiceLog(
      tx,
      "EXPENSE_DELETED",
      id,
      undefined,
      actorId,
      undefined,
      {
        targetLabel: current.description,
        changes: [
          {
            field: "Amount",
            before: `PHP ${current.amount.toFixed(2)}`,
            after: null,
          },
          { field: "Category", before: current.category, after: null },
          { field: "Project", before: current.projectId, after: null },
          {
            field: "Receipt",
            before: current.receipt ? "Attached" : null,
            after: null,
          },
        ],
      },
    )
  })
}
