import {
  Prisma,
  type WorkflowPaymentStatus,
} from "../../generated/prisma/client.js"
import { readDatabase } from "../../lib/database-read.js"
import { getPrisma } from "../../lib/db.js"
import { LEGACY_XENDIT_SANDBOX_REFERENCE_PREFIX } from "../request-workflow/workflow-payment.js"

type Client = { fullName: string | null; email: string }
type InvoiceReference = { invoiceNumber: string }
type DateRange = { gte: Date | undefined; lt: Date | undefined }
type WorkflowAmount = {
  amount: string
  refundedAmount: string
  status: WorkflowPaymentStatus
  currency: string
  reference: string | null
  verifiedById: string | null
  isTest: boolean
}
type BillingRows = {
  invoices: (InvoiceReference & {
    id: string
    clientId: string
    currency: string
    total: string
    issueDate: string
    dueDate: string
    manualAmount: string
    client: Client
    request: { title: string }
    workflowPayment: WorkflowAmount | null
  })[]
  manual: {
    id: string
    reference: string | null
    amount: string
    paidAt: string
    invoice: InvoiceReference & { client: Client }
  }[]
  workflow: (WorkflowAmount & {
    id: string
    verifiedAt: string | null
    invoice: InvoiceReference | null
    workflow: { request: { client: Client } }
  })[]
  refunds: {
    id: string
    amount: string
    refundedAt: string
    payment: {
      invoice: InvoiceReference | null
      workflow: { request: { client: Client } }
    }
  }[]
}

function datePredicate(column: Prisma.Sql, range?: DateRange) {
  return Prisma.sql`
    ${range?.gte ? Prisma.sql`AND ${column} >= ${range.gte}` : Prisma.empty}
    ${range?.lt ? Prisma.sql`AND ${column} < ${range.lt}` : Prisma.empty}
  `
}

export async function readRevenueAndCollections(
  includeInvoices: boolean,
  range?: DateRange,
  timestamps?: DateRange,
) {
  // One PostgreSQL statement gives the invoice and payment projections the
  // same MVCC snapshot without running a sequence of ORM relation queries.
  const invoiceRows = includeInvoices
    ? Prisma.sql`
      SELECT jsonb_agg(jsonb_build_object(
        'id', i.id, 'clientId', i."clientId", 'invoiceNumber', i."invoiceNumber",
        'total', i.total::text, 'currency', i.currency, 'issueDate', i."issueDate", 'dueDate', i."dueDate",
        'client', jsonb_build_object('fullName', u."fullName", 'email', u.email),
        'request', jsonb_build_object('title', r.title),
        'manualAmount', COALESCE(p.amount, 0)::text,
        'workflowPayment', CASE WHEN w.id IS NOT NULL THEN jsonb_build_object(
          'amount', w.amount::text, 'refundedAmount', w."refundedAmount"::text,
          'currency', w.currency, 'status', w.status,
          'reference', w.reference, 'verifiedById', w."verifiedById", 'isTest', w."isTest"
        ) END
      ) ORDER BY i."issueDate" DESC, i.id DESC)
      FROM "Invoice" i
      JOIN "User" u ON u.id = i."clientId"
      JOIN "ServiceRequest" r ON r.id = i."requestId"
      LEFT JOIN "WorkflowPayment" w ON w.id = i."workflowPaymentId"
      LEFT JOIN LATERAL (
        SELECT SUM(amount) AS amount FROM "InvoicePayment" WHERE "invoiceId" = i.id
      ) p ON TRUE
      WHERE i.status = 'ISSUED' ${datePredicate(Prisma.sql`i."issueDate"`, range)}
    `
    : Prisma.sql`SELECT '[]'::jsonb`

  const [rows] = await readDatabase(
    () => getPrisma()!.$queryRaw<BillingRows[]>`
    SELECT COALESCE((${invoiceRows}), '[]'::jsonb) AS invoices,
      COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'id', p.id, 'reference', p.reference, 'amount', p.amount::text, 'paidAt', p."paidAt",
          'invoice', jsonb_build_object('invoiceNumber', i."invoiceNumber",
            'client', jsonb_build_object('fullName', u."fullName", 'email', u.email))
        ) ORDER BY p."paidAt" DESC, p.id DESC)
        FROM "InvoicePayment" p
        JOIN "Invoice" i ON i.id = p."invoiceId"
        JOIN "User" u ON u.id = i."clientId"
        WHERE i.status = 'ISSUED' ${datePredicate(Prisma.sql`p."paidAt"`, range)}
      ), '[]'::jsonb) AS manual,
      COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'id', w.id, 'reference', w.reference, 'amount', w.amount::text,
          'refundedAmount', w."refundedAmount"::text,
          'status', w.status, 'currency', w.currency, 'verifiedAt', w."verifiedAt",
          'verifiedById', w."verifiedById", 'isTest', w."isTest",
          'invoice', CASE WHEN i.id IS NOT NULL THEN jsonb_build_object('invoiceNumber', i."invoiceNumber") END,
          'workflow', jsonb_build_object('request', jsonb_build_object(
            'client', jsonb_build_object('fullName', u."fullName", 'email', u.email)))
        ) ORDER BY w."verifiedAt" DESC NULLS LAST, w.id DESC)
        FROM "WorkflowPayment" w
        JOIN "ServiceRequest" r ON r.id = w."requestId"
        JOIN "User" u ON u.id = r."clientId"
        LEFT JOIN "Invoice" i ON i."workflowPaymentId" = w.id
        WHERE w.status = 'VERIFIED' AND w.currency = 'PHP' AND w.amount > 0
          AND (i.id IS NULL OR i.status = 'ISSUED' OR (i.status = 'CANCELLED' AND w."refundedAmount" > 0))
          ${datePredicate(Prisma.sql`w."verifiedAt"`, timestamps)}
      ), '[]'::jsonb) AS workflow,
      COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'id', f.id, 'amount', f.amount::text, 'refundedAt', f."refundedAt",
          'payment', jsonb_build_object(
            'invoice', CASE WHEN i.id IS NOT NULL THEN jsonb_build_object('invoiceNumber', i."invoiceNumber") END,
            'workflow', jsonb_build_object('request', jsonb_build_object(
              'client', jsonb_build_object('fullName', u."fullName", 'email', u.email))))
        ) ORDER BY f."refundedAt" DESC, f.id DESC)
        FROM "WorkflowPaymentRefund" f
        JOIN "WorkflowPayment" w ON w.id = f."paymentId"
        JOIN "ServiceRequest" r ON r.id = w."requestId"
        JOIN "User" u ON u.id = r."clientId"
        LEFT JOIN "Invoice" i ON i."workflowPaymentId" = w.id
        WHERE w.currency = 'PHP' AND NOT w."isTest"
          AND NOT (w.status = 'VERIFIED' AND w."verifiedById" IS NULL
            AND starts_with(COALESCE(w.reference, ''), ${LEGACY_XENDIT_SANDBOX_REFERENCE_PREFIX}))
          ${datePredicate(Prisma.sql`f."refundedAt"`, timestamps)}
      ), '[]'::jsonb) AS refunds
  `,
  )

  // Prisma stores these dates as UTC timestamps without time zone. JSON does
  // not carry that offset, so restore it explicitly before report calculations.
  const utc = (value: string) => new Date(value + "Z")
  const decimal = (value: string) => new Prisma.Decimal(value)
  return {
    invoices: rows.invoices.map(
      ({
        issueDate,
        dueDate,
        total,
        manualAmount,
        workflowPayment,
        ...invoice
      }) => ({
        ...invoice,
        status: "ISSUED" as const,
        issueDate: utc(issueDate),
        dueDate: utc(dueDate),
        total: decimal(total),
        payments: [{ amount: decimal(manualAmount) }],
        workflowPayment: workflowPayment && {
          ...workflowPayment,
          amount: decimal(workflowPayment.amount),
          refundedAmount: decimal(workflowPayment.refundedAmount),
        },
      }),
    ),
    manual: rows.manual.map((row) => ({
      ...row,
      amount: decimal(row.amount),
      paidAt: utc(row.paidAt),
    })),
    workflow: rows.workflow.map((row) => ({
      ...row,
      amount: decimal(row.amount),
      refundedAmount: decimal(row.refundedAmount),
      verifiedAt: row.verifiedAt ? utc(row.verifiedAt) : null,
    })),
    refunds: rows.refunds.map((row) => ({
      ...row,
      amount: decimal(row.amount),
      refundedAt: utc(row.refundedAt),
    })),
  }
}
