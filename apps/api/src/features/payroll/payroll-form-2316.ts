import { Prisma } from "../../generated/prisma/client.js"
import { getPrisma } from "../../lib/db.js"
import { fail } from "../../shared/http-error.js"
import { approvedSnapshotWhere } from "./payroll-approved-snapshot.js"
import { verifiedObligationBalance } from "../billing/billing-payroll-settlements.js"
import { paymentDate } from "../billing/billing-writes.js"
import { manilaCalendarDay } from "../../shared/calendar-date.js"

const stages = ["PREPARED", "REVIEWED", "ISSUED", "DELIVERED"] as const
type Stage = (typeof stages)[number]
type Event = {
  stage: Stage
  actorId: string
  documentReference: string
  evidence: string
  createdAt: Date
}

export function terminationForm2316(
  runId: string,
  employeeId: string,
  action?: { actorId: string; body: unknown },
) {
  return getPrisma()!.$transaction(async (tx) => {
    const snapshot = await tx.payrollTaxSnapshot.findFirst({
      where: {
        runId,
        employeeId,
        annualized: true,
        component: {
          item: {
            calculation: {
              ...approvedSnapshotWhere,
              run: { status: "APPROVED" },
            },
          },
        },
      },
      include: {
        component: {
          select: {
            item: {
              select: { id: true, calculationId: true, netAmount: true },
            },
          },
        },
      },
    })
    if (
      !snapshot ||
      (snapshot.details as { taxMethod?: string } | null)?.taxMethod !==
        "TERMINATION"
    )
      fail(404, "Approved termination tax reconciliation not found.")
    const calculationId = snapshot.component.item.calculationId
    const [employment] = await tx.$queryRaw<
      { id: string; lastEmployedDate: Date }[]
    >`
      SELECT p.id, p."lastEmployedDate" FROM "PayrollFinalPayClaim" c
      JOIN "PayrollFinalPayInput" i ON i.id = c."inputId"
      JOIN "PayrollEmploymentPeriod" p ON p.id = i."employmentPeriodId"
      WHERE c."employeeId" = ${employeeId} AND c."calculationId" = ${calculationId}
        AND c.key = 'EMPLOYMENT:' || p.id
    `
    if (!employment)
      fail(409, "The approved termination has no verified separation link.")
    if (action)
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(848237, hashtext(${snapshot.id}))`
    const events = await tx.$queryRaw<Event[]>`
      SELECT stage, "actorId", "documentReference", evidence, "createdAt"
      FROM "PayrollForm2316Event" WHERE "taxSnapshotId" = ${snapshot.id}
      ORDER BY CASE stage WHEN 'PREPARED' THEN 1 WHEN 'REVIEWED' THEN 2 WHEN 'ISSUED' THEN 3 ELSE 4 END
    `
    if (action) {
      const body = action.body as {
        stage?: unknown
        documentReference?: unknown
        evidence?: unknown
        lastPaymentDate?: unknown
        deliveredDate?: unknown
      } | null
      const next = stages[events.length]
      if (!next || body?.stage !== next)
        fail(
          409,
          "Form 2316 must be prepared, reviewed, issued and delivered in order.",
        )
      const documentReference =
        typeof body?.documentReference === "string"
          ? body.documentReference.trim()
          : ""
      let evidence =
        typeof body?.evidence === "string" ? body.evidence.trim() : ""
      if (
        !documentReference ||
        documentReference.length > 250 ||
        !evidence ||
        evidence.length > 1500 ||
        /\0/.test(documentReference + evidence)
      )
        fail(400, "Provide the document reference and supporting evidence.")
      const [prepared] = events
      if (next === "REVIEWED" && prepared?.actorId === action.actorId)
        fail(403, "Form 2316 requires an independent reviewer.")
      if (prepared && prepared.documentReference !== documentReference)
        fail(409, "Use the reviewed document reference for this issuance.")
      if (next === "DELIVERED") {
        const paid = paymentDate(
          body?.lastPaymentDate,
          "actual last compensation payment date",
        )
        const delivered = paymentDate(
          body?.deliveredDate,
          "actual employee receipt date",
        )
        if (paid > manilaCalendarDay() || delivered > manilaCalendarDay())
          fail(400, "Provide actual dates through today.")
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(848232, hashtext(${snapshot.component.item.id}))`
        const item = snapshot.component.item
        const settlements = await tx.payrollVerifiedSettlement.findMany({
          where: { itemId: item.id },
        })
        const active = settlements.filter(
          (entry) =>
            !entry.reversesId &&
            !settlements.some((other) => other.reversesId === entry.id),
        )
        const latest = active
          .map((entry) => entry.paymentDate.getTime())
          .sort((a, b) => b - a)[0]
        if (
          !item.netAmount?.gt(0) ||
          verifiedObligationBalance(item.netAmount, settlements).state !==
            "SETTLED" ||
          paid.getTime() !== latest
        )
          fail(
            409,
            "Reconcile the last verified final-pay settlement before recording delivery.",
          )
        const paidOn = paid.toISOString().slice(0, 10)
        const deliveredOn = delivered.toISOString().slice(0, 10)
        evidence = `Last compensation payment: ${paidOn}\nEmployee receipt: ${deliveredOn}\nTiming: ${paidOn === deliveredOn ? "same day" : "review required"}\n${evidence}`
        if (evidence.length > 1500)
          fail(400, "Shorten the employee receipt evidence.")
      }
      const [event] = await tx.$queryRaw<Event[]>(Prisma.sql`
        INSERT INTO "PayrollForm2316Event" ("taxSnapshotId", stage, "actorId", "documentReference", evidence)
        VALUES (${snapshot.id}, ${next}, ${action.actorId}, ${documentReference}, ${evidence})
        RETURNING stage, "actorId", "documentReference", evidence, "createdAt"
      `)
      events.push(event!)
    }
    return {
      employeeId,
      employment,
      calculationId,
      taxYear: snapshot.year,
      taxSnapshotId: snapshot.id,
      terminationTax: snapshot.details,
      events,
    }
  })
}
