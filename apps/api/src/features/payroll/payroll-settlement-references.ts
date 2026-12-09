import type { Prisma } from "../../generated/prisma/client.js"
import { fail } from "../../shared/http-error.js"

export async function requireUnusedPayrollEvidenceReference(
  tx: Prisma.TransactionClient,
  reference: string,
) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(848235, hashtext(${reference}))`
  const matches = await Promise.all([
    tx.payrollVerifiedSettlement.findUnique({
      where: { reference },
      select: { id: true },
    }),
    tx.payrollDeductionEvidence.findUnique({
      where: { reference },
      select: { id: true },
    }),
    tx.payrollAgencyRemittance.findUnique({
      where: { reference },
      select: { id: true },
    }),
  ])
  if (matches.some(Boolean))
    fail(409, "This payroll evidence reference has already been verified.")
}
