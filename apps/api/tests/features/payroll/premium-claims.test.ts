import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { PGlite } from "@electric-sql/pglite"
import { actor, startDisbursements } from "../../support/pg035-disbursements.js"
import { payrollRows } from "../../support/pg033-payroll.js"
import {
  findPremiumClaimConflicts,
  premiumClaimCandidates,
  reconcilePayablePremiumClaims,
  reserveReconciledPremiumClaims,
} from "../../../src/features/payroll/payroll-premium-claims.js"

test("premium earning migration preserves existing component types", async () => {
  const db = new PGlite()
  try {
    await db.exec(
      `CREATE TYPE "PayrollRunItemComponentType" AS ENUM ('BASE_EARNING', 'ALLOWANCE', 'DEDUCTION')`,
    )
    const migration = readFileSync(
      new URL(
        "../../../prisma/migrations/20261211170000_payroll_premium_earning_component/migration.sql",
        import.meta.url,
      ),
      "utf8",
    )
    await db.exec(migration)
    await db.exec(migration)
    const values = await db.query<{ value: string }>(
      `SELECT unnest(enum_range(NULL::"PayrollRunItemComponentType"))::text AS value`,
    )
    assert.deepEqual(
      values.rows.map((row) => row.value),
      ["BASE_EARNING", "ALLOWANCE", "DEDUCTION", "PREMIUM_EARNING"],
    )
  } finally {
    await db.close()
  }
})

test("claim preview separates additional work and night compensation", () => {
  const segment = {
    sessionId: "session",
    overtimeId: "approval",
    start: "2026-01-01T01:00:00Z",
    end: "2026-01-01T02:00:00Z",
    additionalPremium: "0.00",
    overtimeEarnings: "25.00",
    nightDifferential: "12.50",
  }
  assert.deepEqual(
    premiumClaimCandidates("employee", [segment]).map((row) => row.category),
    ["WORK_COMPENSATION", "NIGHT_DIFFERENTIAL"],
  )
  assert.equal(
    premiumClaimCandidates("employee", [
      { ...segment, overtimeEarnings: "0.00", nightDifferential: "0.00" },
    ]).length,
    0,
  )
})

test("payable reconciliation preserves stacked work and night claims", () => {
  const segment = {
    segmentId: "segment",
    sessionId: "session",
    overtimeId: "overtime",
    policyId: "policy",
    compensationId: "comp",
    classification: "ORDINARY",
    timeKind: "OVERTIME",
    night: true,
    start: "2026-01-01T01:00:00Z",
    end: "2026-01-01T02:00:00Z",
    additionalPremium: "0.00",
    overtimeEarnings: "25.00",
    nightDifferential: "12.50",
  }
  const treatment = {
    gross: "INCLUDED",
    sss: "INCLUDED",
    philhealth: "EXCLUDED",
    pagibig: "EXCLUDED",
    withholding: "INCLUDED",
    regularOrSupplementary: "SUPPLEMENTARY",
    minimumWageEarner: "EXCLUDED",
    thirteenthMonth: "EXCLUDED",
  }
  const earning = (identity: string, amount: string) => ({
    ...segment,
    identity,
    amount,
    workClassification: "ORDINARY",
    status: "REVIEWED",
    unresolvedReasons: [],
    treatments: treatment,
    financialTreatmentEvidence: {
      createdBy: "author",
      reviewedBy: "reviewer",
      reviewedAt: "2026-01-01",
      policyId: "policy",
      earningIdentity: identity,
      workClassification: "ORDINARY",
    },
  })
  const component = (identity: string, amount: string) => ({
    componentType: "PREMIUM_EARNING",
    status: "CALCULATED",
    sourceId: "overtime",
    amount,
    metadata: {
      segmentId: "segment",
      premiumIdentity: identity,
      sessionId: "session",
      compensationId: "comp",
      policyId: "policy",
      premiumEvidenceFingerprint: "fingerprint",
      premiumBasisReviewId: "review",
    },
  })
  const candidates = premiumClaimCandidates("employee", [segment])
  const claims = reconcilePayablePremiumClaims({
    employeeId: "employee",
    itemId: "item",
    calculationId: "calc",
    revision: 1,
    evidence: {
      employeeId: "employee",
      itemId: "item",
      calculationId: "calc",
      revision: 1,
      status: "CALCULATED",
      financialBasisFingerprint: "fingerprint",
      segments: [segment],
      classifiedEarnings: [
        earning("OVERTIME", "25.00"),
        earning("NIGHT_DIFFERENTIAL", "12.50"),
      ],
      claimReview: { status: "AVAILABLE_PREVIEW", candidates },
      totals: {
        totalAdditional: "37.50",
        unpricedApprovedRemainderMilliseconds: 0,
      },
    },
    components: [
      component("OVERTIME", "25.00"),
      component("NIGHT_DIFFERENTIAL", "12.50"),
    ],
  })
  assert.deepEqual(
    claims.map(({ category }) => category),
    ["WORK_COMPENSATION", "NIGHT_DIFFERENTIAL"],
  )
})

test(
  "premium claims enforce approved ownership, overlap and immutable history",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, db } = await startDisbursements(t)
    const repair = readFileSync(
      new URL(
        "../../../prisma/migrations/20261211160000_payroll_premium_claim_validation/migration.sql",
        import.meta.url,
      ),
      "utf8",
    )
    const legacy = repair.replace(
      /AND CASE WHEN NEW\.category = 'NIGHT_DIFFERENTIAL'[\s\S]*?ELSE COALESCE\(\(segment->>'overtimeEarnings'\)::numeric, 0\) > 0 END\)/,
      "AND (NEW.category <> 'NIGHT_DIFFERENTIAL' OR segment->>'night' = 'true'))",
    )
    assert.notEqual(legacy, repair)
    await db.exec(legacy)
    await db.exec(repair)
    const admin = await actor(prisma, "premium-claims")
    const seed = await payrollRows(prisma, admin.user.id)
    const first = await seed(1, { status: "CALCULATED" })
    const second = await seed(2, { status: "CALCULATED" })
    const employee = await prisma.employee.findUniqueOrThrow({
      where: { employeeId: "PG033-EMP-001" },
    })
    const secondRun = await prisma.payrollRun.findUniqueOrThrow({
      where: { id: second.id },
    })
    await prisma.payrollPeriod.update({
      where: { id: secondRun.periodId },
      data: { startDate: new Date("2026-01-01") },
    })
    const policy = await prisma.attendancePolicy.create({
      data: {
        name: "Synthetic",
        timeZone: "Asia/Manila",
        days: {
          create: Array.from({ length: 7 }, (_, weekday) => ({
            weekday,
            isWorkingDay: true,
            requiredMinutes: 480,
          })),
        },
      },
    })
    const assignment = await prisma.attendancePolicyAssignment.create({
      data: {
        employeeId: employee.id,
        policyId: policy.id,
        effectiveFrom: new Date("2026-01-01"),
      },
    })
    const day = await prisma.attendanceWorkday.create({
      data: {
        employeeId: employee.id,
        assignmentId: assignment.id,
        workDate: new Date("2026-01-01"),
        timeZone: "Asia/Manila",
        isWorkingDay: true,
        requiredMinutes: 480,
        policyName: "Synthetic",
        unpaidBreaksEnabled: true,
        overnightRequiresReview: false,
      },
    })
    const session = await prisma.attendanceWorkSession.create({
      data: {
        employeeId: employee.id,
        workdayId: day.id,
        startedAt: new Date("2026-01-01T01:00:00Z"),
        endedAt: new Date("2026-01-01T05:00:00Z"),
      },
    })
    const snapshot = async (run: typeof first) =>
      prisma.payrollPremiumEvidence.create({
        data: {
          itemId: run.revision.item,
          evidence: {
            schemaVersion: 1,
            status: "CALCULATED",
            employeeId: employee.id,
            itemId: run.revision.item,
            runId: run.id,
            calculationId: run.revision.id,
            segments: [
              {
                sessionId: session.id,
                overtimeId: null,
                timeKind: "FIRST_HOURS",
                night: true,
                additionalPremium: "100.00",
                nightDifferential: "10.00",
                start: "2026-01-01T01:00:00.000Z",
                end: "2026-01-01T04:00:00.000Z",
              },
              {
                sessionId: session.id,
                overtimeId: null,
                timeKind: "FIRST_HOURS",
                night: true,
                additionalPremium: "0.00",
                nightDifferential: "0.00",
                start: "2026-01-01T04:00:00.000Z",
                end: "2026-01-01T05:00:00.000Z",
              },
            ],
          },
        },
      })
    const a = await snapshot(first),
      b = await snapshot(second)
    const data = {
      evidenceId: a.id,
      employeeId: employee.id,
      sessionId: session.id,
      category: "WORK_COMPENSATION",
      startedAt: new Date("2026-01-01T01:00:00Z"),
      endedAt: new Date("2026-01-01T03:00:00Z"),
    }
    await assert.rejects(
      db.query(
        `INSERT INTO "PayrollPremiumClaim" (id, "evidenceId", "employeeId", "sessionId", category, "startedAt", "endedAt") VALUES ('unapproved', $1, $2, $3, 'WORK_COMPENSATION', '2026-01-01T01:00:00Z', '2026-01-01T03:00:00Z')`,
        [a.id, employee.id, session.id],
      ),
      (error: unknown) =>
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "23514",
    )
    const candidate = {
      evidenceId: a.id,
      employeeId: employee.id,
      sessionId: session.id,
      overtimeId: null,
      category: "WORK_COMPENSATION" as const,
      start: "2026-01-01T01:00:00.000Z",
      end: "2026-01-01T03:00:00.000Z",
    }
    await assert.rejects(
      prisma.$transaction(async (tx) => {
        await tx.payrollRun.update({
          where: { id: first.id },
          data: { status: "APPROVED" },
        })
        await tx.payrollApprovalEvent.create({
          data: {
            calculationId: first.revision.id,
            action: "PAYROLL_APPROVED",
            actorId: admin.user.id,
          },
        })
        await reserveReconciledPremiumClaims(tx, [
          { ...candidate, end: "2026-01-01T05:00:00.000Z" },
        ])
      }),
    )
    assert.equal(
      (await prisma.payrollRun.findUniqueOrThrow({ where: { id: first.id } }))
        .status,
      "CALCULATED",
    )
    assert.equal(
      await prisma.payrollApprovalEvent.count({
        where: { calculationId: first.revision.id, action: "PAYROLL_APPROVED" },
      }),
      0,
    )
    assert.equal(await prisma.payrollPremiumClaim.count(), 0)
    for (const run of [first, second]) {
      await prisma.payrollApprovalEvent.create({
        data: {
          calculationId: run.revision.id,
          action: "PAYROLL_APPROVED",
          actorId: admin.user.id,
        },
      })
      await prisma.payrollRun.update({
        where: { id: run.id },
        data: { status: "APPROVED" },
      })
    }
    for (const category of ["WORK_COMPENSATION", "NIGHT_DIFFERENTIAL"]) {
      await assert.rejects(
        db.query(
          `INSERT INTO "PayrollPremiumClaim" (id, "evidenceId", "employeeId", "sessionId", category, "startedAt", "endedAt") VALUES ($1, $2, $3, $4, $5, '2026-01-01T04:00:00Z', '2026-01-01T05:00:00Z')`,
          [`zero-${category}`, a.id, employee.id, session.id, category],
        ),
        (error: unknown) =>
          typeof error === "object" &&
          error !== null &&
          "code" in error &&
          error.code === "23514",
      )
    }
    await prisma.$transaction((tx) =>
      reserveReconciledPremiumClaims(tx, [candidate]),
    )
    const claim = await prisma.payrollPremiumClaim.findFirstOrThrow({
      where: { evidenceId: a.id, category: "WORK_COMPENSATION" },
    })
    await prisma.payrollPremiumClaim.create({
      data: {
        ...data,
        evidenceId: b.id,
        startedAt: new Date("2026-01-01T03:00:00Z"),
        endedAt: new Date("2026-01-01T04:00:00Z"),
      },
    })
    await prisma.payrollPremiumClaim.create({
      data: { ...data, category: "NIGHT_DIFFERENTIAL" },
    })
    const conflicts = await prisma.$transaction((tx) =>
      findPremiumClaimConflicts(tx, [
        {
          employeeId: employee.id,
          sessionId: session.id,
          overtimeId: null,
          category: "WORK_COMPENSATION",
          start: "2026-01-01T02:00:00Z",
          end: "2026-01-01T02:30:00Z",
        },
        {
          employeeId: employee.id,
          sessionId: session.id,
          overtimeId: null,
          category: "WORK_COMPENSATION",
          start: "2026-01-01T04:00:00Z",
          end: "2026-01-01T05:00:00Z",
        },
      ]),
    )
    assert.equal(conflicts.length, 1)
    assert.deepEqual(conflicts[0].claimIds, [claim.id])
    const nonOverlapping = {
      ...candidate,
      start: "2026-01-01T04:00:00Z",
      end: "2026-01-01T05:00:00Z",
    }
    const boundary = await prisma.$transaction((tx) =>
      findPremiumClaimConflicts(tx, [
        ...Array.from({ length: 100 }, () => nonOverlapping),
        candidate,
        { ...candidate, category: "NIGHT_DIFFERENTIAL" },
        { ...candidate, employeeId: "different-employee" },
      ]),
    )
    assert.equal(boundary.length, 2)
    assert.deepEqual(boundary[0].claimIds, [claim.id])
    assert.equal(boundary[1].candidate.category, "NIGHT_DIFFERENTIAL")
    assert.notDeepEqual(boundary[1].claimIds, [claim.id])
    await assert.rejects(
      db.query(
        `INSERT INTO "PayrollPremiumClaim" (id, "evidenceId", "employeeId", "sessionId", category, "startedAt", "endedAt") VALUES ('overlap', $1, $2, $3, 'WORK_COMPENSATION', '2026-01-01T02:00:00Z', '2026-01-01T04:00:00Z')`,
        [b.id, employee.id, session.id],
      ),
      (error: unknown) =>
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "23P01",
    )
    await assert.rejects(
      db.query(`DELETE FROM "PayrollPremiumClaim" WHERE id = $1`, [claim.id]),
    )
    await assert.rejects(
      db.query(
        `UPDATE "PayrollPremiumEvidence" SET evidence = '{}' WHERE id = $1`,
        [a.id],
      ),
    )
  },
)
