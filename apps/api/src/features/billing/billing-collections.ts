import { Prisma } from "../../generated/prisma/client.js"
import { getPrisma } from "../../lib/db.js"
import { PAGE_SIZE, pageWindow } from "../../shared/query/pagination.js"
import { isSandboxWorkflowPayment } from "../request-workflow/workflow-payment.js"
import { fail } from "../../shared/http-error.js"
import { isRecordId } from "../../shared/validation.js"
import { commencementCreditPrefix } from "./commencement-credits.js"

export async function paymentEvidence(scope: {
  paymentId?: string
  invoiceId?: string
}) {
  const id = scope.paymentId ?? scope.invoiceId
  if (!isRecordId(id)) fail(404, "Payment evidence not found")
  const payment = await getPrisma()!.workflowPayment.findFirst({
    where: {
      status: "VERIFIED",
      ...(scope.paymentId
        ? { id: scope.paymentId }
        : { invoice: { id: scope.invoiceId } }),
    },
    select: {
      requestId: true,
      isTest: true,
      reference: true,
      verifiedById: true,
      status: true,
      workflow: {
        select: {
          approval: {
            select: { quotation: { select: { id: true, version: true } } },
          },
        },
      },
      invoice: {
        select: {
          requestId: true,
          clientId: true,
          request: { select: { clientId: true } },
        },
      },
      proofFile: {
        select: {
          requestId: true,
          name: true,
          mimeType: true,
          size: true,
          data: true,
        },
      },
    },
  })
  if (!payment) fail(404, "Payment evidence not found")
  if (
    scope.invoiceId &&
    (!payment.invoice ||
      payment.invoice.requestId !== payment.requestId ||
      payment.invoice.clientId !== payment.invoice.request.clientId)
  )
    fail(404, "Payment evidence not found")
  const file =
    payment.proofFile?.requestId === payment.requestId
      ? payment.proofFile
      : null
  return {
    file,
    sandbox: isSandboxWorkflowPayment(payment),
    quotation: payment.workflow.approval?.quotation ?? null,
  }
}

type Collection = {
  id: string
  source: string
  amount: Prisma.Decimal
  refundedAmount: Prisma.Decimal
  currency: string
  clientName: string
  invoiceId: string | null
  invoiceNumber: string | null
  paidAt: Date | null
  reference: string | null
  status: string
  verifiedById: string | null
  isTest: boolean
}
export async function listCollections(
  page: number,
  search: string,
  source: string,
  allocation = "",
  status = "",
  id = "",
) {
  const union = Prisma.sql`
    SELECT wp."id", 'COMMENCEMENT'::text AS "source", wp."amount", wp."refundedAmount", wp."currency", COALESCE(u."fullName", u."email") AS "clientName", COALESCE(i."id", credit."id") AS "invoiceId", COALESCE(i."invoiceNumber", credit."invoiceNumber") AS "invoiceNumber", wp."verifiedAt" AS "paidAt", wp."reference", wp."status"::text AS "status", wp."verifiedById", wp."isTest"
    FROM "WorkflowPayment" wp JOIN "ServiceRequest" r ON r."id" = wp."requestId" JOIN "User" u ON u."id" = r."clientId" LEFT JOIN "Invoice" i ON i."workflowPaymentId" = wp."id"
    LEFT JOIN LATERAL (
      SELECT min(applied."id") AS "id", string_agg(applied."invoiceNumber", ', ' ORDER BY applied."invoiceNumber") AS "invoiceNumber"
      FROM (
        SELECT linked."id", linked."invoiceNumber"
        FROM "Invoice" linked JOIN "InvoicePayment" entry ON entry."invoiceId" = linked."id"
        WHERE linked."requestId" = wp."requestId" AND starts_with(entry."xenditReference", ${commencementCreditPrefix} || wp."id" || ':')
        GROUP BY linked."id", linked."invoiceNumber" HAVING sum(entry."amount") > 0
      ) AS applied
    ) credit ON i."id" IS NULL
    UNION ALL
    SELECT p."id", 'INVOICE'::text AS "source", p."amount", 0::decimal AS "refundedAmount", i."currency", COALESCE(u."fullName", u."email") AS "clientName", i."id" AS "invoiceId", i."invoiceNumber", p."paidAt", p."reference", CASE WHEN p."amount" < 0 THEN 'REFUNDED' ELSE 'RECORDED' END AS "status", NULL::text AS "verifiedById", false AS "isTest"
    FROM "InvoicePayment" p JOIN "Invoice" i ON i."id" = p."invoiceId" JOIN "User" u ON u."id" = i."clientId"
    WHERE NOT COALESCE(starts_with(p."xenditReference", ${commencementCreditPrefix}), false)
  `
  const displayStatus = Prisma.sql`
    CASE
      WHEN "source" = 'COMMENCEMENT' AND "status" = 'VERIFIED'
        AND ("isTest" OR ("verifiedById" IS NULL AND COALESCE("reference", '') LIKE 'XENDIT-SANDBOX-%'))
        THEN 'TEST'
      WHEN "refundedAmount" > 0 AND "refundedAmount" = "amount" THEN 'REFUNDED'
      WHEN "refundedAmount" > 0 THEN 'PARTIALLY_REFUNDED'
      ELSE "status"
    END
  `
  const filter = Prisma.sql`
    (${id} = '' OR "id" = ${id})
    AND (${source} = '' OR "source" = ${source})
    AND (${search} = '' OR strpos(lower(concat_ws(' ', "clientName", "invoiceNumber", "reference")), lower(${search})) > 0)
    AND (${allocation} = '' OR (${allocation} = 'ALLOCATED' AND "invoiceId" IS NOT NULL)
      OR (${allocation} = 'UNALLOCATED' AND "invoiceId" IS NULL))
    AND (${status} = '' OR (${displayStatus}) = ${status})
  `
  const { skip, take } = pageWindow(page)
  const prisma = getPrisma()!
  const [rows, counts] = await prisma.$transaction(
    [
      prisma.$queryRaw<
        Collection[]
      >`SELECT * FROM (${union}) AS collections WHERE ${filter} ORDER BY "paidAt" DESC NULLS LAST, "id" DESC LIMIT ${take} OFFSET ${skip}`,
      prisma.$queryRaw<
        { count: bigint }[]
      >`SELECT count(*) AS count FROM (${union}) AS collections WHERE ${filter}`,
    ],
    { isolationLevel: "RepeatableRead" },
  )
  return {
    rows: rows.map(({ verifiedById, isTest, ...row }) => ({
      ...row,
      amount: row.amount.toFixed(2),
      refundedAmount: row.refundedAmount.toFixed(2),
      status: row.refundedAmount.isZero()
        ? row.status
        : row.refundedAmount.eq(row.amount)
          ? "REFUNDED"
          : "PARTIALLY_REFUNDED",
      allocation: row.invoiceId ? "ALLOCATED" : "UNALLOCATED",
      sandbox:
        row.source === "COMMENCEMENT" &&
        isSandboxWorkflowPayment({ ...row, verifiedById, isTest }),
    })),
    total: Number(counts[0].count),
    page,
    pageSize: PAGE_SIZE,
  }
}
