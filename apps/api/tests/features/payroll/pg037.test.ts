import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { test } from "node:test"
import {
  account,
  domainState,
  error,
  json,
  pg036App,
  request,
  seedRun,
} from "../../support/pg036-payroll-documents.js"

const path = (id: string) => "/payroll/runs/" + id + "/reconciliation"

test(
  "PG-037-F004-A018-T018 requires independent finalization",
  { timeout: 90000 },
  async (t) => {
    const { prisma, base } = await pg036App(t)
    const actors = await Promise.all(
      ["run", "revision", "batch", "destination", "attempt", "reviewer"].map(
        (label) => account(prisma, "reconcile-finalizer-" + label),
      ),
    )
    const [
      creator,
      revisionAuthor,
      preparer,
      destinationAuthor,
      simulator,
      reviewer,
    ] = actors
    for (const action of ["RESOLVE", "DISMISS"] as const) {
      const run = await seedRun(
        prisma,
        creator!.user.id,
        reviewer!.user.id,
        "reconcile-" + action,
        undefined,
        "draft",
      )
      await prisma.payrollRunCalculation.update({
        where: { id: run.calculation.id },
        data: { createdById: revisionAuthor!.user.id },
      })
      await prisma.payrollApprovalEvent.create({
        data: {
          calculationId: run.calculation.id,
          action: "PAYROLL_APPROVED",
          actorId: reviewer!.user.id,
        },
      })
      await prisma.payrollRun.update({
        where: { id: run.run.id },
        data: { status: "APPROVED" },
      })
      const batch = await prisma.payrollDisbursementBatch.create({
        data: {
          calculationId: run.calculation.id,
          createdBy: preparer!.user.id,
        },
      })
      await prisma.payrollDisbursementItem.create({
        data: {
          payrollItemId: run.items[0]!.id,
          batchId: batch.id,
          amount: "0.10",
          destination: {
            create: {
              kind: "TEST_BANK",
              lastFour: "0000",
              createdBy: destinationAuthor!.user.id,
            },
          },
          attempt: {
            create: {
              idempotencyKey: randomUUID(),
              outcome: "FAILED",
              createdBy: simulator!.user.id,
            },
          },
        },
      })
      const endpoint = path(run.run.id)
      assert.deepEqual(
        await json(
          await request(base, reviewer, endpoint + "/observations", "POST"),
        ),
        { observed: 1 },
      )
      const where = {
        calculationId: run.calculation.id,
        category: "FAILED_PAYOUT",
        subjectId: run.items[0]!.id,
      }
      const exception =
        await prisma.payrollReconciliationException.findUniqueOrThrow({
          where: { calculationId_category_subjectId: where },
        })
      const payload = {
        category: where.category,
        subjectId: where.subjectId,
        version: exception.version,
        action,
        reason: "Synthetic independent investigation",
        classification:
          action === "RESOLVE"
            ? "INVESTIGATION_CONCLUDED"
            : "EXPECTED_CONDITION",
      }
      const before = await domainState(prisma)
      const denied = []
      for (const actor of actors.slice(0, 5))
        denied.push(
          await request(base, actor, endpoint + "/decisions", "POST", {
            ...payload,
            requestId: randomUUID(),
          }),
        )
      assert.deepEqual(await domainState(prisma), before)
      assert.deepEqual(
        await prisma.payrollReconciliationException.findUnique({
          where: { calculationId_category_subjectId: where },
        }),
        exception,
      )
      assert.equal(
        await prisma.payrollReconciliationDecision.count({ where }),
        0,
      )
      for (const response of denied)
        await error(
          response,
          403,
          "An independent administrator with attributable evidence must finalize this exception",
        )
      const accepted = await json<{ id: string }>(
        await request(base, reviewer, endpoint + "/decisions", "POST", {
          ...payload,
          requestId: randomUUID(),
        }),
      )
      const decision =
        await prisma.payrollReconciliationDecision.findUniqueOrThrow({
          where: { id: accepted.id },
        })
      assert.equal(decision.actorId, reviewer!.user.id)
      assert.equal(
        decision.next,
        action === "RESOLVE" ? "RESOLVED" : "DISMISSED",
      )
      assert.equal(decision.version, exception.version + 1)
      assert.deepEqual((await domainState(prisma)).upstream, before.upstream)
    }
    const owner = creator!
    const independent = reviewer!
    const target = await seedRun(
      prisma,
      owner.user.id,
      independent.user.id,
      "reconcile-unmatched",
    )
    const foreign = await seedRun(
      prisma,
      owner.user.id,
      independent.user.id,
      "reconcile-unmatched-sibling",
    )
    const batch = await prisma.payrollDisbursementBatch.create({
      data: { calculationId: target.calculation.id, createdBy: owner.user.id },
    })
    const payout = await prisma.payrollDisbursementItem.create({
      data: {
        batchId: batch.id,
        payrollItemId: foreign.items[0]!.id,
        amount: "0.10",
      },
    })
    const endpoint = path(target.run.id)
    assert.deepEqual(
      await json(
        await request(base, independent, endpoint + "/observations", "POST"),
      ),
      { observed: 2 },
    )
    const where = {
      calculationId: target.calculation.id,
      category: "UNMATCHED_PAYOUT",
      subjectId: payout.id,
    }
    const exception =
      await prisma.payrollReconciliationException.findUniqueOrThrow({
        where: { calculationId_category_subjectId: where },
      })
    const before = await domainState(prisma)
    const blocked = []
    for (const action of ["RESOLVE", "DISMISS"] as const)
      blocked.push(
        await request(base, independent, endpoint + "/decisions", "POST", {
          category: where.category,
          subjectId: where.subjectId,
          version: exception.version,
          action,
          requestId: randomUUID(),
          reason: "Synthetic unmatched item assessment",
          classification:
            action === "RESOLVE"
              ? "INVESTIGATION_CONCLUDED"
              : "EXPECTED_CONDITION",
        }),
      )
    assert.deepEqual(await domainState(prisma), before)
    assert.deepEqual(
      await prisma.payrollReconciliationException.findUnique({
        where: { calculationId_category_subjectId: where },
      }),
      exception,
    )
    assert.equal(await prisma.payrollReconciliationDecision.count({ where }), 0)
    for (const response of blocked)
      await error(
        response,
        403,
        "An independent administrator with attributable evidence must finalize this exception",
      )
  },
)

test(
  "PG-037-F003-A012-T012 requires an approved current revision and valid payable amounts",
  { timeout: 90000 },
  async (t) => {
    const { prisma, base, db } = await pg036App(t)
    const admin = await account(prisma, "reconciliation-prerequisites")
    const seed = (
      label: string,
      mode: Parameters<typeof seedRun>[5],
      amount = "0.10",
    ) =>
      seedRun(
        prisma,
        admin.user.id,
        admin.user.id,
        label,
        [{ snapshot: "Synthetic obligation", amount }],
        mode,
      )
    const draft = await seed("reconciliation-draft", "draft")
    const stale = await seed("reconciliation-stale", "stale")
    const noEvent = await seed("reconciliation-no-event", "no-event")
    const invalid = await seed("reconciliation-invalid-payable", "draft")
    const item = invalid.items[0]!
    await assert.rejects(
      db.query('UPDATE "PayrollRunItem" SET "netAmount" = $1 WHERE id = $2', [
        "-0.10",
        item.id,
      ]),
      /payroll_run_item_amounts_nonnegative/,
    )
    await assert.rejects(
      db.query('UPDATE "PayrollRunItem" SET currency = $1 WHERE id = $2', [
        "USD",
        item.id,
      ]),
      /payroll_run_item_currency_php/,
    )
    await prisma.payrollRunItem.update({
      where: { id: item.id },
      data: { status: "REVIEW_REQUIRED", netAmount: null },
    })
    await prisma.payrollApprovalEvent.create({
      data: {
        calculationId: invalid.calculation.id,
        action: "PAYROLL_APPROVED",
        actorId: admin.user.id,
      },
    })
    await prisma.payrollRun.update({
      where: { id: invalid.run.id },
      data: { status: "APPROVED" },
    })
    const sibling = await seed("reconciliation-valid", "approved")
    const before = await domainState(prisma)
    const cases = [
      ["synthetic-absent-run", 404, "Payroll run not found"],
      [draft.run.id, 409, "Payslips require an approved payroll run"],
      [stale.run.id, 409, "The approved calculation has no employee results"],
      [noEvent.run.id, 409, "The approved calculation has no employee results"],
      [
        invalid.run.id,
        409,
        "The approved snapshot contains invalid payable amounts",
      ],
    ] as const
    const responses = []
    for (const [id] of cases)
      responses.push(await request(base, admin, path(id)))
    const valid = await request(base, admin, path(sibling.run.id))
    assert.deepEqual(await domainState(prisma), before)
    for (const [i, [, status, message]] of cases.entries())
      await error(responses[i]!, status, message)
    assert.equal(
      (await json<{ calculationId: string }>(valid)).calculationId,
      sibling.calculation.id,
    )
  },
)

test(
  "PG-037-F003-A013-T013 checks employee windows, literal filters and independent exception pagination",
  { timeout: 90000 },
  async (t) => {
    const { prisma, base } = await pg036App(t)
    const admin = await account(prisma, "reconciliation-filters")
    const run = await seedRun(
      prisma,
      admin.user.id,
      admin.user.id,
      "reconciliation-filters",
      Array.from({ length: 11 }, (_, i) => ({
        snapshot: i === 0 ? "Synthetic A%_" : "Synthetic other",
        amount: "0.10",
        number: "R-" + i,
      })),
    )
    const route = path(run.run.id)
    const before = await domainState(prisma)
    const get = (suffix: string) => request(base, admin, route + suffix)
    const pages = []
    for (const suffix of [
      "",
      "?page=2&exceptionPage=3",
      "?search=a%25_",
      "?search=R-0",
      "?search=" + run.items[0]!.id,
      "?search=" + "x".repeat(200),
    ])
      pages.push(await get(suffix))
    const rejects = []
    for (const suffix of [
      "?page=0",
      "?exceptionPage=0",
      "?search=x&search=y",
      "?search=" + "x".repeat(201),
      "?category=UNKNOWN",
      "?observation=UNKNOWN",
      "?payoutStatus=UNKNOWN",
    ])
      rejects.push(await get(suffix))
    assert.deepEqual(await domainState(prisma), before)
    const ids = run.items.map((row) => row.id).sort()
    const expected = [
      ids.slice(0, 10),
      ids.slice(10),
      ids.slice(0, 1),
      ids.slice(0, 1),
      ids.slice(0, 1),
      [],
    ]
    for (const [i, response] of pages.entries()) {
      const value = await json<{
        amounts: { approved: string; realPaid: string }
        employees: {
          rows: { payrollItemId: string }[]
          total: number
          page: number
        }
        exceptions: {
          rows: unknown[]
          total: number
          page: number
          pageSize: number
        }
      }>(response)
      assert.equal(response.headers.get("cache-control"), "no-store")
      assert.equal(value.amounts.approved, "1.10")
      assert.equal(value.amounts.realPaid, "0.00")
      assert.deepEqual(
        value.employees.rows.map((row) => row.payrollItemId),
        expected[i],
      )
      assert.equal(value.employees.total, i < 2 ? 11 : i === 5 ? 0 : 1)
      assert.equal(value.employees.page, i === 1 ? 2 : 1)
      assert.deepEqual(value.exceptions, {
        rows: [],
        total: 0,
        page: i === 1 ? 3 : 1,
        pageSize: 10,
      })
    }
    for (const response of rejects)
      await error(response, 400, "Invalid reconciliation filters")

    const batch = await prisma.payrollDisbursementBatch.create({
      data: { calculationId: run.calculation.id, createdBy: admin.user.id },
    })
    assert.deepEqual(
      await json(await request(base, admin, route + "/observations", "POST")),
      { observed: 11 },
    )
    const payout = await prisma.payrollDisbursementItem.create({
      data: {
        batchId: batch.id,
        payrollItemId: ids[0]!,
        amount: "0.10",
        destination: {
          create: {
            kind: "TEST_BANK",
            lastFour: "0000",
            createdBy: admin.user.id,
          },
        },
        attempt: {
          create: {
            idempotencyKey: randomUUID(),
            outcome: "FAILED",
            createdBy: admin.user.id,
          },
        },
      },
      include: { attempt: true },
    })
    assert.deepEqual(
      await json(await request(base, admin, route + "/observations", "POST")),
      { observed: 11 },
    )
    const protectedSnapshot = {
      domain: await domainState(prisma),
      exceptions: await prisma.payrollReconciliationException.findMany({
        where: { calculationId: run.calculation.id },
        orderBy: [{ category: "asc" }, { subjectId: "asc" }],
      }),
    }
    const reader = await account(
      prisma,
      "reconciliation-filters-reader",
      "SUPERADMIN",
    )
    type Filtered = {
      amounts: Record<string, string>
      employees: {
        rows: { payrollItemId: string; attempt: unknown }[]
        total: number
      }
      exceptions: {
        rows: { subjectId: string; category: string; observation: string }[]
        total: number
        page: number
      }
    }
    const query = async (suffix: string) =>
      json<Filtered>(await request(base, reader, route + suffix))
    const current = await query("?observation=CURRENT&exceptionPage=2")
    const historical = await query("?observation=HISTORICAL")
    const failed = await query("?payoutStatus=FAILED&category=FAILED_PAYOUT")
    const preferred = await query("?payoutStatus=EXCEPTION")
    assert.deepEqual(
      [
        current.exceptions.total,
        current.exceptions.page,
        current.exceptions.rows.map((row) => row.subjectId),
      ],
      [11, 2, ids.slice(10)],
    )
    assert.deepEqual(
      historical.exceptions.rows.map(({ subjectId, category, observation }) => [
        subjectId,
        category,
        observation,
      ]),
      [[ids[0], "MISSING_PAYOUT_RECORD", "HISTORICAL"]],
    )
    assert.equal(historical.exceptions.total, 1)
    assert.deepEqual(
      failed.exceptions.rows.map(({ subjectId, category, observation }) => [
        subjectId,
        category,
        observation,
      ]),
      [[ids[0], "FAILED_PAYOUT", "CURRENT"]],
    )
    assert.equal(failed.exceptions.total, 1)
    assert.deepEqual(
      failed.employees.rows.map(({ payrollItemId, attempt }) => [
        payrollItemId,
        attempt,
      ]),
      [
        [
          ids[0],
          {
            id: payout.attempt!.id,
            outcome: "FAILED",
            createdAt: payout.attempt!.createdAt.toISOString(),
            source: "LOCAL_SIMULATOR",
          },
        ],
      ],
    )
    assert.equal(failed.employees.total, 1)
    assert.equal(preferred.employees.total, 10)
    assert.deepEqual(
      preferred.employees.rows.map(({ payrollItemId }) => payrollItemId),
      ids.slice(1),
    )
    for (const value of [historical, failed, preferred])
      assert.deepEqual(value.amounts, current.amounts)
    assert.equal(current.amounts.realPaid, "0.00")
    assert.deepEqual(await domainState(prisma), protectedSnapshot.domain)
    assert.deepEqual(
      await prisma.payrollReconciliationException.findMany({
        where: { calculationId: run.calculation.id },
        orderBy: [{ category: "asc" }, { subjectId: "asc" }],
      }),
      protectedSnapshot.exceptions,
    )
  },
)
