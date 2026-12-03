import assert from "node:assert/strict"
import { test } from "node:test"
import { payrollRows, payrollSnapshot } from "../../support/pg033-payroll.js"
import {
  account,
  pg036App,
  request,
} from "../../support/pg036-payroll-documents.js"

test(
  "[PG-039-F002-A012-T012] Payroll Runs writes enforce backend grants and session admission",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await pg036App(t)
    const admin = await account(prisma, "runs-preparer")
    const approver = await account(prisma, "runs-approver")
    const denied = [
      {
        actor: await account(prisma, "runs-reader", "SUPERADMIN"),
        status: 403,
      },
      { actor: await account(prisma, "runs-staff", "STAFF"), status: 403 },
      { actor: await account(prisma, "runs-client", "USER"), status: 403 },
      {
        actor: await account(prisma, "runs-inactive", "ADMIN", {
          isActive: false,
        }),
        status: 401,
      },
      {
        actor: await account(prisma, "runs-deleted", "ADMIN", {
          accountDeletedAt: new Date("2025-01-01"),
        }),
        status: 401,
      },
      { actor: undefined, status: 401 },
    ]
    const revoked = await account(prisma, "runs-revoked")
    const expired = await account(prisma, "runs-expired")
    await prisma.session.deleteMany({ where: { userId: revoked.user.id } })
    await prisma.session.updateMany({
      where: { userId: expired.user.id },
      data: { expiresAt: new Date("2025-01-01") },
    })
    denied.push(
      { actor: revoked, status: 401 },
      { actor: expired, status: 401 },
    )

    const seed = await payrollRows(prisma, admin.user.id)
    const prepared = await seed(1, { status: "CALCULATED" })
    const review = await seed(2)
    const revision = (run: typeof review) => ({
      calculationId: run.revision.id,
    })
    const generation = { year: 2027 }
    const period = await prisma.payrollRun.findUniqueOrThrow({
      where: { id: prepared.id },
      select: { periodId: true },
    })
    const operations = [
      { path: "/periods", body: generation },
      { path: "/runs", body: period },
      { path: `/runs/${prepared.id}/calculate` },
      { path: `/runs/${prepared.id}/submit`, body: revision(prepared) },
      { path: `/runs/${review.id}/approve`, body: revision(review) },
      {
        path: `/runs/${review.id}/reject`,
        body: { ...revision(review), reason: "Synthetic review decision" },
      },
    ]
    async function snapshot() {
      return {
        payroll: await payrollSnapshot(prisma),
        periods: await prisma.payrollPeriod.findMany({
          orderBy: { id: "asc" },
        }),
        audit: await prisma.workforceManagementChange.findMany({
          orderBy: { id: "asc" },
        }),
      }
    }
    const before = await snapshot()
    const observations = []
    for (const { path, body } of operations) {
      for (const { actor, status } of denied) {
        const response = await request(
          base,
          actor,
          "/payroll" + path,
          "POST",
          body,
        )
        observations.push({
          path,
          actor: actor?.user.id,
          actual: {
            status: response.status,
            body: (await response.json()) as unknown,
          },
          expected: {
            status,
            body: {
              error:
                status === 403
                  ? "Insufficient permissions"
                  : actor
                    ? "Invalid or expired session"
                    : "Authentication required",
            },
          },
        })
      }
    }
    const after = await snapshot()
    const submitted = await request(
      base,
      admin,
      `/payroll/runs/${prepared.id}/submit`,
      "POST",
      revision(prepared),
    )
    const approved = await request(
      base,
      approver,
      `/payroll/runs/${review.id}/approve`,
      "POST",
      revision(review),
    )
    const states = await prisma.payrollRun.findMany({
      where: { id: { in: [prepared.id, review.id] } },
      orderBy: { id: "asc" },
      select: { id: true, status: true },
    })
    assert.deepEqual(after, before)
    assert.deepEqual(
      observations.map(({ path, actor, actual }) => ({
        path,
        actor,
        result: actual,
      })),
      observations.map(({ path, actor, expected }) => ({
        path,
        actor,
        result: expected,
      })),
    )
    assert.deepEqual([submitted.status, approved.status], [200, 200])
    assert.deepEqual(states, [
      { id: prepared.id, status: "PENDING_APPROVAL" },
      { id: review.id, status: "APPROVED" },
    ])
  },
)

test(
  "[PG-039-F002-A015-T015] Payroll Runs projects synthetic items and ordered revision history",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await pg036App(t)
    const admin = await account(prisma, "projection-preparer")
    const reader = await account(prisma, "projection-reader", "SUPERADMIN")
    const seed = await payrollRows(prisma, admin.user.id)
    const run = await seed(2, { revisions: 2, status: "PENDING_APPROVAL" })
    const before = await payrollSnapshot(prisma)
    const observations = []
    for (const actor of [admin, reader]) {
      const item = await request(
        base,
        actor,
        `/payroll/runs/${run.id}/items/${run.revision.item}`,
      )
      const history = await request(
        base,
        actor,
        `/payroll/runs/${run.id}/approval-history`,
      )
      observations.push({
        statuses: [item.status, history.status],
        item: (await item.json()) as Record<string, unknown>,
        history: (await history.json()) as Record<string, unknown>[],
      })
    }
    const after = await payrollSnapshot(prisma)
    assert.deepEqual(after, before)
    for (const observation of observations) {
      assert.deepEqual(observation.statuses, [200, 200])
      assert.deepEqual(Object.keys(observation.item).sort(), [
        "attendanceSnapshot",
        "blocks",
        "calculation",
        "compensationSnapshot",
        "components",
        "currency",
        "deductionsAmount",
        "employeeId",
        "employeeName",
        "employeeNumber",
        "employmentType",
        "grossAmount",
        "id",
        "netAmount",
        "payslip",
        "payslipStatus",
        "status",
        "warnings",
      ])
      assert.equal(observation.item.id, run.revision.item)
      assert.equal(
        observation.item.employeeName,
        "Synthetic employee 2 revision 2",
      )
      assert.equal(observation.item.employeeNumber, "PG033-EMP-001")
      assert.deepEqual(observation.item.compensationSnapshot, [])
      assert.deepEqual(observation.item.attendanceSnapshot, {})
      assert.deepEqual(
        [
          observation.item.grossAmount,
          observation.item.deductionsAmount,
          observation.item.netAmount,
        ],
        ["42500.00", "1000.00", "41500.00"],
      )
      assert.deepEqual(
        [observation.item.payslip, observation.item.payslipStatus],
        [null, "NOT_GENERATED"],
      )
      assert.deepEqual(
        observation.history.map(({ revision, action, actorId, createdAt }) => ({
          revision,
          action,
          actorId,
          createdAt,
        })),
        [
          {
            revision: 2,
            action: "PAYROLL_RESUBMITTED",
            actorId: admin.user.id,
            createdAt: "2026-01-01T00:00:00.000Z",
          },
          {
            revision: 1,
            action: "PAYROLL_SUBMITTED",
            actorId: admin.user.id,
            createdAt: "2026-01-01T00:00:00.000Z",
          },
        ],
      )
    }
  },
)
