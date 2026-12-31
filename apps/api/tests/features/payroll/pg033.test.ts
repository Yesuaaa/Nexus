import assert from "node:assert/strict"
import { before, test, type TestContext } from "node:test"
import {
  embeddedGuard,
  marker,
  payrollActor,
  payrollFixture,
  payrollRequest,
  payrollRows,
  payrollSnapshot,
} from "../../support/pg033-payroll.js"
import {
  request,
  seedRun,
  seedSlip,
} from "../../support/pg036-payroll-documents.js"

before(() => {
  process.env.DATABASE_URL = embeddedGuard
  process.env.DIRECT_URL = embeddedGuard
})

async function setup(t: TestContext) {
  const { prisma, base } = await payrollFixture(t)
  const preparer = await payrollActor(prisma, "preparer", "ADMIN")
  const reviewer = await payrollActor(prisma, "reviewer", "ADMIN")
  const reader = await payrollActor(prisma, "reader", "SUPERADMIN")
  const seed = await payrollRows(prisma, preparer.user.id)
  return {
    prisma,
    preparer,
    reviewer,
    reader,
    seed,
    read: (path: string, readonly = false) =>
      payrollRequest(base, readonly ? reader.headers : reviewer.headers, path),
    decide: (
      run: string,
      action: "submit" | "approve" | "reject",
      calculationId: string,
      reason?: unknown,
    ) =>
      payrollRequest(base, reviewer.headers, `/runs/${run}/${action}`, {
        calculationId,
        reason,
      }),
  }
}

test(
  "PG-033-F001-A003-T003 queue scope, query validation and paging",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, seed, read } = await setup(t)
    const expected: string[] = []
    for (let index = 1; index <= 11; index++) {
      expected.unshift(
        (await seed(index, { cutoff: `Synthetic window ${index}` })).id,
      )
    }
    const draft = await seed(12, { status: "DRAFT" })
    const semi = await seed(13, { frequency: "SEMI_MONTHLY" })
    const rejected = await seed(14, { status: "REJECTED" })
    const approved = await seed(15, { status: "APPROVED" })
    const before = await payrollSnapshot(prisma)
    const query =
      "/approvals?status=PENDING_APPROVAL&frequency=MONTHLY&search=synthetic+window"
    for (const [page, ids] of [
      [1, expected.slice(0, 10)],
      [2, expected.slice(10)],
      [100000, []],
    ] as const) {
      const result = await read(`${query}&page=${page}`, page === 2)
      const body = result.json as {
        rows: { id: string }[]
        page: number
        total: number
        pageSize: number
      }
      assert.equal(result.status, 200)
      assert.deepEqual(
        {
          ids: body.rows.map(({ id }) => id),
          page: body.page,
          total: body.total,
          pageSize: body.pageSize,
        },
        { ids, page, total: 11, pageSize: 10 },
      )
    }
    const all = await read("/approvals")
    assert.equal(all.status, 200)
    const queue = all.json as {
      page: number
      total: number
      rows: { id: string }[]
    }
    assert.equal(queue.total, 14)
    assert.equal(queue.page, 1)
    assert.deepEqual(
      queue.rows.slice(0, 3).map(({ id }) => id),
      [approved.id, rejected.id, semi.id],
    )
    assert.deepEqual(await read(`/approvals?search=${draft.id}`), {
      status: 200,
      json: { rows: [], page: 1, pageSize: 10, total: 0 },
    })
    assert.equal(
      (await read(`/approvals?search=${"x".repeat(100)}`)).status,
      200,
    )
    const invalidInputs = [
      "page=0",
      "page=100001",
      "page=1.5",
      "page=%2B1",
      "page=1&page=2",
      "search=a&search=b",
      "search%5Bk%5D=a",
      `search=${"x".repeat(101)}`,
      "status=wrong",
      "frequency=WEEKLY",
    ]
    const observed = []
    for (const input of invalidInputs)
      observed.push(await read(`/approvals?${input}`))
    assert.deepEqual(await payrollSnapshot(prisma), before)
    assert.deepEqual(
      observed.map(({ status }, index) => [invalidInputs[index], status]),
      invalidInputs.map((input) => [input, 400]),
    )
    for (const response of observed)
      assert.deepEqual(response.json, { error: "Invalid payroll run filters" })
  },
)

test(
  "PG-033-F003-A002-T008 run, revision and item parent scope",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, seed, read } = await setup(t)
    const first = await seed(1, { revisions: 2 })
    const other = await seed(2)
    const old = first.revisions[0]!
    const additional = await prisma.employee.create({
      data: {
        employeeId: "PG033-EMP-002",
        fullName: "Avery Synthetic",
        employmentType: "FULL_TIME",
        status: "ACTIVE",
        startDate: new Date("2026-01-01"),
      },
    })
    const additionalItem = await prisma.payrollRunItem.create({
      data: {
        calculationId: old.id,
        employeeId: additional.id,
        employeeNumberSnapshot: additional.employeeId,
        employeeNameSnapshot: additional.fullName,
        employmentTypeSnapshot: "FULL_TIME",
        status: "CALCULATED",
        grossAmount: "100.00",
        deductionsAmount: "0.00",
        netAmount: "100.00",
        compensationSnapshot: [],
        attendanceSnapshot: {},
        warnings: [],
        blocks: [],
      },
    })
    const before = await payrollSnapshot(prisma)
    for (const readonly of [false, true]) {
      const detail = await read(`/runs/${first.id}`, readonly)
      assert.equal(detail.status, 200)
      assert.equal((detail.json as { id: string }).id, first.id)
      const list = await read(
        `/runs/${first.id}/items?calculationId=${old.id}&search=PG033-EMP-001`,
        readonly,
      )
      assert.equal(list.status, 200)
      assert.deepEqual(
        {
          ...(list.json as object),
          rows: (list.json as { rows: { id: string }[] }).rows.map(
            ({ id }) => id,
          ),
        },
        {
          rows: [old.item],
          total: 1,
          page: 1,
          pageSize: 10,
          calculationId: old.id,
        },
      )
      for (const [page, expected] of [
        [1, [additionalItem.id, old.item]],
        [2, []],
      ] as const) {
        const result = await read(
          `/runs/${first.id}/items?calculationId=${old.id}&page=${page}`,
          readonly,
        )
        const actual = result.json as {
          rows: { id: string }[]
          page: number
          pageSize: number
          total: number
          calculationId: string
        }
        assert.equal(result.status, 200)
        assert.deepEqual(
          { ...actual, rows: actual.rows.map(({ id }) => id) },
          {
            rows: expected,
            page,
            pageSize: 10,
            total: 2,
            calculationId: old.id,
          },
        )
      }
      const direct = await read(`/runs/${first.id}/items/${old.item}`, readonly)
      assert.equal(direct.status, 200)
      assert.equal((direct.json as { id: string }).id, old.item)
      for (const [path, status, error] of [
        [
          `/runs/${first.id}/items?calculationId=${other.revision.id}`,
          404,
          "Payroll calculation revision not found",
        ],
        [
          `/runs/${first.id}/items/${other.revision.item}`,
          404,
          "Payroll run item not found",
        ],
        ["/runs/pg033-missing-run", 404, "Payroll run not found"],
        ["/runs/bad%20id", 400, "Invalid payroll run reference"],
        [
          `/runs/${first.id}/items/bad%20id`,
          400,
          "Invalid payroll item reference",
        ],
        [
          `/runs/${first.id}/items?calculationId=x&calculationId=y`,
          400,
          "Invalid payroll item filters",
        ],
      ] as const)
        assert.deepEqual(await read(path, readonly), {
          status,
          json: { error },
        })
    }
    assert.deepEqual(await payrollSnapshot(prisma), before)
  },
)

function keys(value: object, required: string) {
  assert.deepEqual(Object.keys(value).sort(), required.split(" ").sort())
}

test(
  "PG-033-F003-A003-T009 allowed projections, literal markers and approval history",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, seed, read, preparer } = await setup(t)
    const run = await seed(1, { status: "REJECTED", revisions: 2 })
    const before = await payrollSnapshot(prisma)
    for (const readonly of [false, true]) {
      const queue = await read("/approvals", readonly)
      const detail = await read(`/runs/${run.id}`, readonly)
      const history = await read(`/runs/${run.id}/approval-history`, readonly)
      const item = await read(
        `/runs/${run.id}/items/${run.revision.item}`,
        readonly,
      )
      assert.deepEqual(
        [queue.status, detail.status, history.status, item.status],
        [200, 200, 200, 200],
      )
      const body = detail.json as {
        createdBy: object
        latestCalculation: { netTotal: string }
        calculationHistory: { revision: number; approvalEvents: object[] }[]
        paymentScheduleHistory: unknown[]
        paymentScheduleOutstanding: unknown
        transitionReview: unknown
      }
      const {
        paymentScheduleHistory,
        paymentScheduleOutstanding,
        transitionReview,
        ...queueBody
      } = body
      assert.deepEqual(
        [paymentScheduleHistory, paymentScheduleOutstanding, transitionReview],
        [[], null, null],
      )
      assert.deepEqual(queue.json, {
        rows: [queueBody],
        total: 1,
        page: 1,
        pageSize: 10,
      })
      keys(
        body,
        "id status reference calculationCount demoSelfApprovalEnabled createdAt updatedAt createdBy period latestCalculation calculationHistory paymentScheduleHistory paymentScheduleOutstanding transitionReview",
      )
      assert.deepEqual(body.createdBy, {
        id: preparer.user.id,
        fullName: preparer.user.fullName,
        role: "ADMIN",
      })
      assert.equal(body.latestCalculation.netTotal, "41500.00")
      const revisionKeys =
        "id revision status calculatedAt currency grossTotal deductionsTotal netTotal calculatedItemCount reviewItemCount blockedItemCount approvalEvents createdBy paymentSchedule"
      keys(
        body.latestCalculation,
        revisionKeys +
          " payslipEmployeeCount payslipGeneratedCount payslipPublishedCount payslipStatus payslipLastGeneratedAt payslipLastPublishedAt",
      )
      for (const entry of body.calculationHistory) {
        keys(entry, revisionKeys)
        for (const event of entry.approvalEvents)
          keys(
            event,
            "id calculationId action actorId actorName reason createdAt",
          )
      }
      assert.deepEqual(
        body.calculationHistory.map((entry) => entry.revision),
        [2, 1],
      )
      const events = history.json as {
        revision: number
        action: string
        reason: string | null
        actorId: string
      }[]
      assert.deepEqual(
        events.map(({ revision, action, reason, actorId }) => [
          revision,
          action,
          reason,
          actorId,
        ]),
        [
          [2, "PAYROLL_RESUBMITTED", null, preparer.user.id],
          [
            2,
            "PAYROLL_REJECTED",
            "Synthetic amount needs review",
            preparer.user.id,
          ],
          [1, "PAYROLL_SUBMITTED", null, preparer.user.id],
          [
            1,
            "PAYROLL_REJECTED",
            "Synthetic amount needs review",
            preparer.user.id,
          ],
        ],
      )
      for (const event of events)
        keys(
          event,
          "id calculationId action actorId actorName reason createdAt revision",
        )
      const itemBody = item.json as {
        employeeName: string
        netAmount: string
        payslip: null
        premiumEvidence: null
      }
      keys(
        itemBody,
        "id employeeId employeeNumber employeeName employmentType status currency grossAmount deductionsAmount netAmount compensationSnapshot attendanceSnapshot attendanceReviewHours warnings blocks calculation payslip payslipStatus components premiumEvidence",
      )
      assert.deepEqual(
        [
          itemBody.employeeName,
          itemBody.netAmount,
          itemBody.payslip,
          itemBody.premiumEvidence,
        ],
        [marker, "41500.00", null, null],
      )
      assert.doesNotMatch(
        JSON.stringify([body, events, itemBody]),
        /passwordHash|contactNumber|@pg033\.example\.test/,
      )
    }
    assert.deepEqual(await payrollSnapshot(prisma), before)
  },
)

test(
  "Premium evidence is restricted to the internal payroll item detail",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await payrollFixture(t)
    const admin = await payrollActor(prisma, "premium-admin", "ADMIN")
    const reader = await payrollActor(prisma, "premium-reader", "SUPERADMIN")
    const staff = await payrollActor(prisma, "premium-staff", "STAFF")
    const client = await payrollActor(prisma, "premium-client", "USER")
    await prisma.user.update({
      where: { id: admin.user.id },
      data: { adminPageAccess: ["payroll-runs:read"] },
    })
    const draft = await seedRun(
      prisma,
      admin.user.id,
      reader.user.id,
      "Premium evidence",
      undefined,
      "draft",
    )
    const evidence = {
      schemaVersion: 1,
      status: "NOT_APPLICABLE",
      segments: [],
    }
    const saved = await prisma.payrollPremiumEvidence.create({
      data: { itemId: draft.items[0]!.id, evidence },
    })
    const runPath = "/payroll/runs/" + draft.run.id
    const path = runPath + "/items/" + draft.items[0]!.id
    for (const actor of [admin, reader]) {
      const detail = await request(base, actor, path)
      assert.equal(detail.status, 200)
      const detailBody = (await detail.json()) as { premiumEvidence: unknown }
      assert.deepEqual(detailBody.premiumEvidence, {
        id: saved.id,
        createdAt: saved.createdAt.toISOString(),
        evidence,
      })
      const list = await request(base, actor, runPath + "/items")
      assert.equal(list.status, 200)
      const listBody = (await list.json()) as { rows: object[] }
      assert.equal(Object.hasOwn(listBody.rows[0]!, "premiumEvidence"), false)
    }
    for (const actor of [staff, client]) {
      const denied = await request(base, actor, path)
      assert.equal(denied.status, 403)
      keys((await denied.json()) as { error: string }, "error")
    }
    const approved = await seedRun(
      prisma,
      admin.user.id,
      reader.user.id,
      "Staff payslip",
    )
    const item = approved.items[0]!
    await prisma.employee.update({
      where: { id: item.employeeId },
      data: { userId: staff.user.id },
    })
    const slip = await seedSlip(
      prisma,
      item.id,
      admin.user.id,
      "premium-separation",
      true,
    )
    const published = await request(
      base,
      staff,
      "/staff/my-payroll/payslips/" + slip.id,
    )
    assert.equal(published.status, 200)
    assert.doesNotMatch(
      JSON.stringify(await published.json()),
      /"premiumEvidence"/,
    )
  },
)

test(
  "PG-033-F005-A001-T013 decision requires the current eligible submitted revision",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, seed, decide } = await setup(t)
    const run = await seed(1, { revisions: 2 })
    const calculated = await seed(2, { status: "CALCULATED" })
    const approved = await seed(3, { status: "APPROVED" })
    const blocked = await seed(4, { eligibility: "blocked" })
    const review = await seed(5, { eligibility: "review" })
    const zero = await seed(6, { eligibility: "zero" })
    const noSubmission = await seed(7, { status: "CALCULATED" })
    const noRevision = await seed(8, { status: "DRAFT" })
    await prisma.payrollRun.update({
      where: { id: noSubmission.id },
      data: { status: "PENDING_APPROVAL" },
    })
    const moved =
      "The payroll calculation changed; refresh and review the current revision"
    const unavailable =
      "This payroll action is unavailable in the current run status"
    const ineligible = "Resolve all employee calculation issues before approval"
    const denied = [
      [
        run.id,
        "approve",
        "bad id",
        400,
        "A valid calculation revision is required",
      ],
      [
        "pg033-missing-run",
        "approve",
        run.revision.id,
        404,
        "Payroll run not found",
      ],
      [run.id, "reject", calculated.revision.id, 409, moved],
      [run.id, "approve", run.revisions[0]!.id, 409, moved],
      [calculated.id, "approve", calculated.revision.id, 409, unavailable],
      [run.id, "submit", run.revision.id, 409, unavailable],
      [
        noSubmission.id,
        "approve",
        noSubmission.revision.id,
        409,
        "The current revision does not match the approval workflow",
      ],
      [noRevision.id, "submit", run.revision.id, 409, moved],
      [approved.id, "approve", approved.revision.id, 409, unavailable],
      ...[blocked, review, zero].map(
        (row) => [row.id, "approve", row.revision.id, 409, ineligible] as const,
      ),
    ] as const
    const before = await payrollSnapshot(prisma)
    const receipts = []
    for (const [id, action, revision, status, error] of denied) {
      const response = await decide(id, action, revision, "Synthetic reason")
      receipts.push({
        response,
        expected: { status, json: { error } },
        snapshot: await payrollSnapshot(prisma),
      })
    }
    const rejected = await decide(
      review.id,
      "reject",
      review.revision.id,
      "Synthetic reason",
    )
    const final = await payrollSnapshot(prisma)
    for (const { response, expected, snapshot } of receipts) {
      assert.deepEqual(response, expected)
      assert.deepEqual(snapshot, before)
    }
    assert.equal(rejected.status, 200)
    assert.equal(
      final.runs.find(({ id }) => id === review.id)?.status,
      "REJECTED",
    )
    assert.deepEqual(final.calculations, before.calculations)
    assert.deepEqual(final.items, before.items)
    assert.deepEqual(final.payslips, before.payslips)
    assert.deepEqual(final.transfers, before.transfers)
  },
)

test(
  "PG-033-F005-A002-T014 rejection reason validation and trimmed persistence",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, reviewer, seed, decide, read } = await setup(t)
    const variants = [
      "   abcd ",
      " abcde ",
      ` ${"x".repeat(500)} `,
      "x".repeat(501),
      "    ",
      12345,
    ]
    const evidence = []
    for (const [index, reason] of variants.entries()) {
      const run = await seed(index + 1)
      const before = await payrollSnapshot(prisma)
      const response = await decide(run.id, "reject", run.revision.id, reason)
      evidence.push({
        index,
        run,
        reason,
        response,
        before,
        after: await payrollSnapshot(prisma),
      })
    }
    for (const { index, run, reason, response, before, after } of evidence) {
      if (index !== 1 && index !== 2) {
        assert.deepEqual(response, {
          status: 400,
          json: {
            error: "Enter a rejection reason between 5 and 500 characters",
          },
        })
        assert.deepEqual(after, before)
      } else {
        assert.equal(response.status, 200)
        const event = after.events.find(
          (row) =>
            row.calculationId === run.revision.id &&
            row.action === "PAYROLL_REJECTED",
        )
        assert.equal(event?.reason, String(reason).trim())
        assert.equal(event?.actorId, reviewer.user.id)
        const history = await read(`/runs/${run.id}/approval-history`)
        assert.equal(history.status, 200)
        assert.equal(
          (history.json as { action: string; reason: string | null }[]).find(
            ({ action }) => action === "PAYROLL_REJECTED",
          )?.reason,
          String(reason).trim(),
        )
        assert.equal(
          after.runs.find(({ id }) => id === run.id)?.status,
          "REJECTED",
        )
        assert.deepEqual(
          after.audit.find(
            ({ subjectId, action }) =>
              subjectId === run.id && action === "PAYROLL_REJECTED",
          )?.changes,
          { calculationId: run.revision.id, reason: String(reason).trim() },
        )
        assert.deepEqual(after.calculations, before.calculations)
        assert.deepEqual(after.payslips, before.payslips)
      }
    }
  },
)
