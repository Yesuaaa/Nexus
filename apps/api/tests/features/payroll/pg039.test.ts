import assert from "node:assert/strict"
import { test } from "node:test"
import { payrollRows, payrollSnapshot } from "../../support/pg033-payroll.js"
import {
  account,
  pg036App,
  request,
  seedSlip,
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
    // Legacy revisions were seeded before premium evidence was required.
    // They must fail closed even for authorized operators.
    assert.deepEqual([submitted.status, approved.status], [409, 409])
    for (const response of [submitted, approved])
      assert.match(
        ((await response.json()) as { error: string }).error,
        /Premium evidence is incomplete/,
      )
    assert.deepEqual(states, [
      { id: prepared.id, status: "CALCULATED" },
      { id: review.id, status: "PENDING_APPROVAL" },
    ])

    const generated = await request(base, admin, "/payroll/periods", "POST", {
      year: 2027,
    })
    const generatedBody = (await generated.json()) as {
      createdCount: number
      rows: { id: string; startDate: string }[]
    }
    assert.equal(generated.status, 201)
    assert.equal(generatedBody.createdCount, 12)
    const employee = await prisma.employee.create({
      data: {
        employeeId: "PG039-T012-CONTROL",
        fullName: "Synthetic PG-039 control employee",
        employmentType: "FULL_TIME",
        status: "ACTIVE",
        startDate: new Date("2026-01-01T00:00:00.000Z"),
      },
    })
    const seededEmployee = await prisma.employee.findUniqueOrThrow({
      where: { employeeId: "PG033-EMP-001" },
    })
    await prisma.employeeCompensation.create({
      data: {
        employeeId: seededEmployee.id,
        payType: "MONTHLY",
        baseRate: "42500.00",
        currency: "PHP",
        effectiveFrom: new Date("2026-01-01T00:00:00.000Z"),
        createdById: admin.user.id,
        changeReason: "Synthetic complete Payroll Runs control fixture",
      },
    })
    await prisma.employeeCompensation.create({
      data: {
        employeeId: employee.id,
        payType: "MONTHLY",
        baseRate: "25000.00",
        currency: "PHP",
        effectiveFrom: new Date("2026-01-01T00:00:00.000Z"),
        createdById: admin.user.id,
        changeReason: "Synthetic PG-039 authorized control",
      },
    })

    const createControlledRun = async (month: string) => {
      const periodRow = generatedBody.rows.find(
        ({ startDate }) => startDate === `2027-${month}-01`,
      )
      assert.ok(periodRow)
      const created = await request(base, admin, "/payroll/runs", "POST", {
        periodId: periodRow.id,
      })
      assert.equal(created.status, 201)
      const body = (await created.json()) as { id: string; status: string }
      assert.equal(body.status, "DRAFT")
      return body.id
    }
    const calculateAndReadRevision = async (runId: string) => {
      const calculated = await request(
        base,
        admin,
        `/payroll/runs/${runId}/calculate`,
        "POST",
      )
      assert.equal(calculated.status, 200)
      const body = (await calculated.json()) as {
        latestCalculation: {
          id: string
          status: string
          grossTotal: string
          calculatedItemCount: number
          reviewItemCount: number
          blockedItemCount: number
        }
      }
      assert.deepEqual(
        [
          body.latestCalculation.status,
          body.latestCalculation.grossTotal,
          body.latestCalculation.calculatedItemCount,
          body.latestCalculation.reviewItemCount,
          body.latestCalculation.blockedItemCount,
        ],
        ["COMPLETE", "67500.00", 2, 0, 0],
      )
      return body.latestCalculation.id
    }

    const submittedRunId = await createControlledRun("01")
    const submittedRevision = await calculateAndReadRevision(submittedRunId)
    const positiveSubmit = await request(
      base,
      admin,
      `/payroll/runs/${submittedRunId}/submit`,
      "POST",
      { calculationId: submittedRevision },
    )
    assert.equal(positiveSubmit.status, 200)
    assert.equal(
      (
        await prisma.payrollRun.findUniqueOrThrow({
          where: { id: submittedRunId },
        })
      ).status,
      "PENDING_APPROVAL",
    )

    const positiveApprove = await request(
      base,
      approver,
      `/payroll/runs/${submittedRunId}/approve`,
      "POST",
      { calculationId: submittedRevision },
    )
    assert.equal(positiveApprove.status, 200)

    const rejectedRunId = await createControlledRun("02")
    const rejectedRevision = await calculateAndReadRevision(rejectedRunId)
    const positiveSubmitForReject = await request(
      base,
      admin,
      `/payroll/runs/${rejectedRunId}/submit`,
      "POST",
      { calculationId: rejectedRevision },
    )
    assert.equal(positiveSubmitForReject.status, 200)
    const positiveReject = await request(
      base,
      approver,
      `/payroll/runs/${rejectedRunId}/reject`,
      "POST",
      { calculationId: rejectedRevision, reason: "Synthetic review" },
    )
    assert.equal(positiveReject.status, 200)

    const positiveControls = await prisma.payrollRun.findMany({
      where: { id: { in: [submittedRunId, rejectedRunId] } },
      orderBy: { id: "asc" },
      include: { calculations: { include: { approvalEvents: true } } },
    })
    assert.deepEqual(
      positiveControls.map(({ id, status, createdById, calculations }) => ({
        id,
        status,
        createdById,
        revisions: calculations.map(
          ({ id: calculationId, approvalEvents }) => ({
            id: calculationId,
            events: approvalEvents
              .map(({ action, actorId }) => ({ action, actorId }))
              .sort((left, right) => left.action.localeCompare(right.action)),
          }),
        ),
      })),
      [
        {
          id: submittedRunId,
          status: "APPROVED",
          createdById: admin.user.id,
          revisions: [
            {
              id: submittedRevision,
              events: [
                { action: "PAYROLL_APPROVED", actorId: approver.user.id },
                { action: "PAYROLL_SUBMITTED", actorId: admin.user.id },
              ],
            },
          ],
        },
        {
          id: rejectedRunId,
          status: "REJECTED",
          createdById: admin.user.id,
          revisions: [
            {
              id: rejectedRevision,
              events: [
                { action: "PAYROLL_REJECTED", actorId: approver.user.id },
                { action: "PAYROLL_SUBMITTED", actorId: admin.user.id },
              ],
            },
          ],
        },
      ],
    )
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
    const persistedRun = await prisma.payrollRun.findUniqueOrThrow({
      where: { id: run.id },
      include: { period: { include: { configuration: true } } },
    })
    const secondEmployee = await prisma.employee.create({
      data: {
        employeeId: "PG039-T015-EMP-02",
        fullName: "Synthetic employee 3 revision 2",
        employmentType: "FULL_TIME",
        status: "ACTIVE",
      },
    })
    const secondItem = await prisma.payrollRunItem.create({
      data: {
        calculationId: run.revision.id,
        employeeId: secondEmployee.id,
        employeeNumberSnapshot: secondEmployee.employeeId,
        employeeNameSnapshot: secondEmployee.fullName,
        employmentTypeSnapshot: secondEmployee.employmentType,
        status: "CALCULATED",
        currency: "PHP",
        grossAmount: "12500.00",
        deductionsAmount: "0.00",
        netAmount: "12500.00",
        compensationSnapshot: [],
        attendanceSnapshot: {},
        warnings: [],
        blocks: [],
      },
    })
    const generatedSlip = await seedSlip(
      prisma,
      run.revision.item,
      admin.user.id,
      "pg039-t015-generated",
    )
    const publishedSlip = await seedSlip(
      prisma,
      secondItem.id,
      admin.user.id,
      "pg039-t015-published",
      true,
    )
    const before = await payrollSnapshot(prisma)
    const observations = []
    for (const actor of [admin, reader]) {
      const list = await request(
        base,
        actor,
        `/payroll/runs?page=1&search=${encodeURIComponent(run.cutoff)}`,
      )
      const detail = await request(base, actor, `/payroll/runs/${run.id}`)
      const item = await request(
        base,
        actor,
        `/payroll/runs/${run.id}/items/${run.revision.item}`,
      )
      const publishedItem = await request(
        base,
        actor,
        `/payroll/runs/${run.id}/items/${secondItem.id}`,
      )
      const history = await request(
        base,
        actor,
        `/payroll/runs/${run.id}/approval-history`,
      )
      observations.push({
        statuses: [
          list.status,
          detail.status,
          item.status,
          publishedItem.status,
          history.status,
        ],
        list: (await list.json()) as Record<string, unknown>,
        detail: (await detail.json()) as Record<string, unknown>,
        item: (await item.json()) as Record<string, unknown>,
        publishedItem: (await publishedItem.json()) as Record<string, unknown>,
        history: (await history.json()) as Record<string, unknown>[],
      })
    }
    const after = await payrollSnapshot(prisma)
    assert.deepEqual(after, before)
    for (const observation of observations) {
      assert.deepEqual(observation.statuses, [200, 200, 200, 200, 200])
      assert.deepEqual(Object.keys(observation.list).sort(), [
        "page",
        "pageSize",
        "rows",
        "total",
      ])
      const listed = observation.list as {
        rows: Record<string, unknown>[]
        total: number
      }
      assert.equal(listed.total, 1)
      assert.equal(listed.rows[0]?.id, run.id)
      assert.deepEqual(Object.keys(observation.detail).sort(), [
        "calculationCount",
        "calculationHistory",
        "createdAt",
        "createdBy",
        "demoSelfApprovalEnabled",
        "id",
        "latestCalculation",
        "paymentScheduleHistory",
        "paymentScheduleOutstanding",
        "period",
        "reference",
        "status",
        "transitionReview",
        "updatedAt",
      ])
      assert.equal(observation.detail.id, run.id)
      assert.equal(observation.detail.status, "PENDING_APPROVAL")
      assert.deepEqual(observation.detail.createdBy, {
        id: admin.user.id,
        fullName: admin.user.fullName,
        role: "ADMIN",
      })
      assert.deepEqual(observation.detail.period, {
        id: persistedRun.period.id,
        configurationId: persistedRun.period.configurationId,
        startDate: persistedRun.period.startDate.toISOString().slice(0, 10),
        endDate: persistedRun.period.endDate.toISOString().slice(0, 10),
        cutoffLabel: persistedRun.period.cutoffLabel,
        status: "OPEN",
        frequency: persistedRun.period.configuration.frequency,
        firstCutoffDay: persistedRun.period.configuration.firstCutoffDay,
        currency: persistedRun.period.configuration.currency,
      })
      const latest = observation.detail.latestCalculation as Record<
        string,
        unknown
      >
      assert.deepEqual(Object.keys(latest).sort(), [
        "approvalEvents",
        "blockedItemCount",
        "calculatedAt",
        "calculatedItemCount",
        "createdBy",
        "currency",
        "deductionsTotal",
        "grossTotal",
        "id",
        "netTotal",
        "paymentSchedule",
        "payslipEmployeeCount",
        "payslipGeneratedCount",
        "payslipLastGeneratedAt",
        "payslipLastPublishedAt",
        "payslipPublishedCount",
        "payslipStatus",
        "reviewItemCount",
        "revision",
        "status",
      ])
      assert.deepEqual(
        [
          latest.payslipEmployeeCount,
          latest.payslipGeneratedCount,
          latest.payslipPublishedCount,
          latest.payslipStatus,
          latest.payslipLastGeneratedAt,
          latest.payslipLastPublishedAt,
        ],
        [
          2,
          2,
          1,
          "PARTIALLY_PUBLISHED",
          generatedSlip.generatedAt.toISOString(),
          publishedSlip.publishedAt?.toISOString(),
        ],
      )
      const historyRows = observation.detail.calculationHistory as Record<
        string,
        unknown
      >[]
      for (const revision of historyRows) {
        assert.deepEqual(Object.keys(revision).sort(), [
          "approvalEvents",
          "blockedItemCount",
          "calculatedAt",
          "calculatedItemCount",
          "createdBy",
          "currency",
          "deductionsTotal",
          "grossTotal",
          "id",
          "netTotal",
          "paymentSchedule",
          "reviewItemCount",
          "revision",
          "status",
        ])
        for (const event of revision.approvalEvents as Record<
          string,
          unknown
        >[])
          assert.deepEqual(Object.keys(event).sort(), [
            "action",
            "actorId",
            "actorName",
            "calculationId",
            "createdAt",
            "id",
            "reason",
          ])
      }
      assert.deepEqual(Object.keys(observation.item).sort(), [
        "attendanceReviewHours",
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
        "premiumEvidence",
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
      assert.deepEqual(observation.item.attendanceReviewHours, [])
      assert.equal(observation.item.premiumEvidence, null)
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
        [
          {
            id: generatedSlip.id,
            reference: generatedSlip.reference,
            generatedAt: generatedSlip.generatedAt.toISOString(),
            generatedBy: admin.user.id,
            publishedAt: null,
            publishedBy: null,
          },
          "GENERATED",
        ],
      )
      assert.deepEqual(
        [
          observation.publishedItem.payslip,
          observation.publishedItem.payslipStatus,
        ],
        [
          {
            id: publishedSlip.id,
            reference: publishedSlip.reference,
            generatedAt: publishedSlip.generatedAt.toISOString(),
            generatedBy: admin.user.id,
            publishedAt: publishedSlip.publishedAt?.toISOString(),
            publishedBy: admin.user.id,
          },
          "PUBLISHED",
        ],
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
      for (const event of observation.history)
        assert.deepEqual(Object.keys(event).sort(), [
          "action",
          "actorId",
          "actorName",
          "calculationId",
          "createdAt",
          "id",
          "reason",
          "revision",
        ])
    }
  },
)
