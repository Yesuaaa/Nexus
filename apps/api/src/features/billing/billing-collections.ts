import { Prisma } from "../../generated/prisma/client.js"
import { getPrisma } from "../../lib/db.js"
import { PAGE_SIZE, pageWindow } from "../../shared/query/pagination.js"
import { LEGACY_XENDIT_SANDBOX_REFERENCE_PREFIX } from "../request-workflow/workflow-payment.js"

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
  sandbox: boolean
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
    SELECT wp."id", 'COMMENCEMENT'::text AS "source", wp."amount", wp."refundedAmount", wp."currency", COALESCE(u."fullName", u."email") AS "clientName", i."id" AS "invoiceId", i."invoiceNumber", wp."verifiedAt" AS "paidAt", wp."reference", wp."status"::text AS "status",
      (wp."status" = 'VERIFIED' AND (
        wp."isTest" OR (
          wp."verifiedById" IS NULL AND starts_with(COALESCE(wp."reference", ''), ${LEGACY_XENDIT_SANDBOX_REFERENCE_PREFIX})
        )
      )) AS "sandbox"
    FROM "WorkflowPayment" wp JOIN "ServiceRequest" r ON r."id" = wp."requestId" JOIN "User" u ON u."id" = r."clientId" LEFT JOIN "Invoice" i ON i."workflowPaymentId" = wp."id"
    UNION ALL
    SELECT p."id", 'INVOICE'::text AS "source", p."amount", 0::decimal AS "refundedAmount", i."currency", COALESCE(u."fullName", u."email") AS "clientName", i."id" AS "invoiceId", i."invoiceNumber", p."paidAt", p."reference", 'RECORDED'::text AS "status", false AS "sandbox"
    FROM "InvoicePayment" p JOIN "Invoice" i ON i."id" = p."invoiceId" JOIN "User" u ON u."id" = i."clientId"
  `
  const displayStatus = Prisma.sql`
    CASE
      WHEN "sandbox" THEN 'TEST'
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
        (Collection & { displayStatus: string })[]
      >`SELECT *, (${displayStatus}) AS "displayStatus" FROM (${union}) AS collections WHERE ${filter} ORDER BY "paidAt" DESC NULLS LAST, "id" DESC LIMIT ${take} OFFSET ${skip}`,
      prisma.$queryRaw<
        { count: bigint }[]
      >`SELECT count(*) AS count FROM (${union}) AS collections WHERE ${filter}`,
    ],
    { isolationLevel: "RepeatableRead" },
  )
  return {
    rows: rows.map(({ displayStatus, ...row }) => ({
      ...row,
      amount: row.amount.toFixed(2),
      refundedAmount: row.refundedAmount.toFixed(2),
      status: row.sandbox ? row.status : displayStatus,
      allocation: row.invoiceId ? "ALLOCATED" : "UNALLOCATED",
    })),
    total: Number(counts[0].count),
    page,
    pageSize: PAGE_SIZE,
  }
}
