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
import { approveReport } from "../../support/pg038-retained.js"

const path = "/payroll/reports"
type Report = {
  rows: { id: string; targetId: string; cells: string[] }[]
  page: number
  pageSize: number
  total: number
  metrics: { label: string; value: string }[]
  scope: { periods: number; from: string | null; to: string | null }
}

test(
  "PG-038-F003-A011-T011 selects the bounded period window and eligible current revision",
  { timeout: 90000 },
  async (t) => {
    const { prisma, base } = await pg036App(t)
    const admin = await account(prisma, "report-window")
    const reader = await account(prisma, "report-window-reader", "SUPERADMIN")
    const runs: Awaited<ReturnType<typeof seedRun>>[] = []
    for (let index = 0; index < 13; index++)
      runs.push(
        await seedRun(
          prisma,
          admin.user.id,
          reader.user.id,
          "period-" + index,
          [{ snapshot: "Synthetic employee", amount: index + ".10" }],
          index === 10 ? "stale" : index === 9 ? "no-event" : "draft",
          index === 12,
        ),
      )
    for (const [index, run] of runs.entries())
      if (index < 9 || index === 12)
        await approveReport(prisma, run, reader.user.id, index + ".10")
    const latest = runs[12]!
    const period = await prisma.payrollPeriod.findUniqueOrThrow({
      where: { id: latest.run.periodId },
    })
    await prisma.payrollPeriod.create({
      data: {
        configurationId: period.configurationId,
        createdById: admin.user.id,
        cutoffLabel: "Excluded runless period",
        startDate: new Date("2072-01-01"),
        endDate: new Date("2072-01-03"),
      },
    })
    const before = await domainState(prisma)
    for (const range of [3, 6, 12]) {
      const expected = runs
        .slice(-range)
        .reverse()
        .filter((row) => !runs.slice(9, 12).includes(row))
      const response = await json<Report>(
        await request(base, reader, path + "?periods=" + range),
      )
      assert.deepEqual(
        response.rows.map(({ id }) => id),
        expected.slice(0, 10).map(({ calculation }) => calculation.id),
      )
      assert.equal(response.total, expected.length)
      const oldest = await prisma.payrollPeriod.findUniqueOrThrow({
        where: { id: runs.at(-range)!.run.periodId },
      })
      assert.deepEqual(response.scope, {
        periods: range,
        from: oldest.startDate.toISOString(),
        to: period.endDate.toISOString(),
      })
      assert.equal(response.rows[0]?.cells[5], "12.10")
    }
    const cutoff = period.endDate.toISOString().slice(0, 10)
    const inclusive = await json<Report>(
      await request(base, admin, path + "?periods=3&through=" + cutoff),
    )
    assert.equal(inclusive.rows[0]?.id, latest.calculation.id)
    const prior = new Date(period.endDate.getTime() - 86400000)
      .toISOString()
      .slice(0, 10)
    const exclusive = await json<Report>(
      await request(base, admin, path + "?periods=3&through=" + prior),
    )
    assert.equal(
      exclusive.rows.some(({ id }) => id === latest.calculation.id),
      false,
    )
    assert.deepEqual(await domainState(prisma), before)
  },
)

test(
  "PG-038-F003-A016-T016 preserves literal matching and independent report windows",
  { timeout: 90000 },
  async (t) => {
    const { prisma, base } = await pg036App(t)
    const admin = await account(prisma, "report-window-filter")
    const run = await seedRun(
      prisma,
      admin.user.id,
      admin.user.id,
      "literal-filter",
      Array.from({ length: 12 }, (_, index) => ({
        snapshot: "Synthetic employee " + index,
        amount: "0.10",
        number: index === 11 ? "Other" : "PG%_-" + index,
      })),
    )
    const batch = await prisma.payrollDisbursementBatch.create({
      data: { calculationId: run.calculation.id, createdBy: admin.user.id },
    })
    for (const [index, item] of run.items.entries())
      await prisma.payrollDisbursementItem.create({
        data: {
          id: "pg038-payout-" + String(index).padStart(2, "0"),
          batchId: batch.id,
          payrollItemId: item.id,
          amount: "0.10",
          attempt: {
            create: {
              idempotencyKey: randomUUID(),
              outcome: "FAILED",
              createdBy: admin.user.id,
            },
          },
        },
      })
    const query =
      path +
      "?category=disbursements&status=FAILED&search=" +
      encodeURIComponent("  pg%_  ")
    const before = await domainState(prisma)
    const views = []
    for (const page of [1, 2, 3])
      views.push(
        await json<Report>(await request(base, admin, query + "&page=" + page)),
      )
    const ids = Array.from(
      { length: 11 },
      (_, index) => "pg038-payout-" + String(index).padStart(2, "0"),
    )
    assert.deepEqual(
      views.map(({ rows }) => rows.map(({ id }) => id)),
      [ids.slice(0, 10), ids.slice(10), []],
    )
    for (const [index, value] of views.entries()) {
      assert.equal(value.page, index + 1)
      assert.equal(value.pageSize, 10)
      assert.equal(value.total, 11)
      assert.deepEqual(value.metrics, views[0]!.metrics)
      assert.deepEqual(
        value.metrics.find(({ label }) => label === "Failed"),
        { label: "Failed", value: "11" },
      )
    }
    assert.deepEqual(await domainState(prisma), before)
  },
)

test(
  "PG-038-F004-A018-T018 enforces bounded export detail cardinality and retries narrower scope",
  { timeout: 120000 },
  async (t) => {
    const { prisma, base, db } = await pg036App(t)
    const admin = await account(prisma, "report-cap")
    const tables = [
      "PayrollPeriod",
      "PayrollRun",
      "PayrollRunCalculation",
      "PayrollRunItem",
      "PayrollRunItemComponent",
      "PayrollApprovalEvent",
      "PayrollDisbursementBatch",
      "PayrollDisbursementItem",
      "PayrollSandboxDestination",
      "PayrollTransferAttempt",
      "PayrollReconciliationException",
      "PayrollReconciliationDecision",
      "WorkforceManagementChange",
    ]
    const fingerprints = async () =>
      (
        await db.query(
          tables
            .map(
              (name) =>
                `SELECT '${name}' AS relation, count(*)::text AS count, md5(coalesce(string_agg(to_jsonb(snapshot)::text, '|' ORDER BY to_jsonb(snapshot)::text), '')) AS digest FROM "${name}" AS snapshot`,
            )
            .join(" UNION ALL ") + " ORDER BY relation",
        )
      ).rows
    const readOnly = async (endpoint: string) => {
      const before = await fingerprints()
      const response = await request(base, admin, endpoint)
      assert.deepEqual(await fingerprints(), before)
      if (response.status === 422)
        assert.equal(response.headers.get("content-disposition"), null)
      return response
    }
    const make = (label: string, year: number) =>
      seedRun(
        prisma,
        admin.user.id,
        admin.user.id,
        label,
        undefined,
        "draft",
        false,
        year,
      )
    const anchor = await make("report-cap-deductions", 2073)
    const overDeductions = await make("report-cap-deductions-over", 2074)
    const itemId = anchor.items[0]!.id
    const insert = (item: string, first: number, last: number) =>
      db.query(
        `INSERT INTO "PayrollRunItemComponent" (id,"itemId","componentType",status,name,amount,metadata)
     SELECT 'pg038-line-' || i,$1,'DEDUCTION','CALCULATED','D',0,'{}'::jsonb FROM generate_series($2::int,$3::int) i`,
        [item, first, last],
      )
    const endpoint = path + "/export?category=summary&format=csv"
    await insert(itemId, 1, 10000)
    await approveReport(prisma, anchor, admin.user.id, "0.10")
    const accepted = await readOnly(endpoint)
    assert.equal(accepted.status, 200)
    assert.match(await accepted.text(), /D: 0\.00/)
    await insert(overDeductions.items[0]!.id, 10001, 20001)
    await approveReport(prisma, overDeductions, admin.user.id, "0.10")
    const overflow = await readOnly(endpoint)
    const narrowed = await readOnly(endpoint + "&through=2072-12-31")
    assert.equal(overflow.headers.get("content-disposition"), null)
    await error(
      overflow,
      422,
      "Too many recorded deduction lines. Narrow the reporting scope.",
    )
    assert.equal(narrowed.status, 200)
    assert.equal((await narrowed.text()).split("\r\n").length, 2)
    assert.equal(
      await prisma.payrollRunItemComponent.count({
        where: {
          itemId: overDeductions.items[0]!.id,
          componentType: "DEDUCTION",
        },
      }),
      10001,
    )
    const atExportRun = await make("report-cap-export", 2071)
    const overExportRun = await make("report-cap-export-over", 2070)
    const atDataRun = await make("report-cap-view", 2069)
    const overDataRun = await make("report-cap-view-over", 2068)
    const insertItems = async (
      run: Awaited<ReturnType<typeof make>>,
      first: number,
      last: number,
    ) => {
      await db.query(
        `
      INSERT INTO "Employee" (id,"employeeId","fullName","updatedAt")
      SELECT 'pg038-cap-e-' || i,'PG038-CAP-' || i,'Synthetic cap employee',now()
      FROM generate_series($1::int,$2::int) i`,
        [first, last],
      )
      await db.query(
        `
      INSERT INTO "PayrollRunItem" (id,"employeeId","calculationId","employeeNumberSnapshot","employeeNameSnapshot",
        "employmentTypeSnapshot",status,currency,"grossAmount","deductionsAmount","netAmount","compensationSnapshot","attendanceSnapshot",warnings,blocks)
      SELECT 'pg038-cap-i-' || i,'pg038-cap-e-' || i,$1,'PG038-CAP-' || i,'Synthetic cap employee',
        'FULL_TIME','CALCULATED','PHP',0,0,0,'{}'::jsonb,'{}'::jsonb,'[]'::jsonb,'[]'::jsonb
      FROM generate_series($2::int,$3::int) i`,
        [run.calculation.id, first, last],
      )
    }
    await insertItems(atExportRun, 1, 4999)
    await approveReport(prisma, atExportRun, admin.user.id, "0.10")
    const atExport = await readOnly(endpoint + "&through=2071-12-31")
    assert.equal(atExport.status, 200)
    assert.equal((await atExport.text()).trimEnd().split("\r\n").length, 5001)
    await insertItems(overExportRun, 5000, 9999)
    await approveReport(prisma, overExportRun, admin.user.id, "0.10")
    const overExport = await readOnly(endpoint + "&through=2070-12-31")
    assert.equal(overExport.headers.get("content-disposition"), null)
    await error(
      overExport,
      422,
      "Export exceeds 5,000 matching employee records. Narrow the filters.",
    )
    await insertItems(atDataRun, 10000, 19998)
    await approveReport(prisma, atDataRun, admin.user.id, "0.10")
    const read = await json<Report>(
      await readOnly(path + "?through=2069-12-31"),
    )
    assert.equal(read.rows[0]?.cells[2], "10000")
    const batch = await prisma.payrollDisbursementBatch.create({
      data: {
        calculationId: atDataRun.calculation.id,
        createdBy: admin.user.id,
      },
    })
    const payouts = (first: number, last: number) =>
      db.query(
        `
    INSERT INTO "PayrollDisbursementItem" (id,"batchId","payrollItemId",amount)
    SELECT 'pg038-cap-p-' || i,$1,'pg038-cap-i-' || i,0 FROM generate_series($2::int,$3::int) i`,
        [batch.id, first, last],
      )
    const payoutView = path + "?category=disbursements&through=2069-12-31"
    const payoutExport =
      path + "/export?category=disbursements&through=2069-12-31&format=csv"
    await payouts(10000, 14999)
    const acceptsPayout = await readOnly(payoutExport)
    assert.equal(acceptsPayout.status, 200)
    assert.equal(
      (await acceptsPayout.text()).trimEnd().split("\r\n").length,
      5001,
    )
    await payouts(15000, 15000)
    const rejectsPayout = await readOnly(payoutExport)
    assert.equal(rejectsPayout.headers.get("content-disposition"), null)
    await error(
      rejectsPayout,
      422,
      "CSV export exceeds 5,000 matching rows. Narrow the filters.",
    )
    await payouts(15001, 19998)
    await prisma.payrollDisbursementItem.create({
      data: {
        batchId: batch.id,
        payrollItemId: atDataRun.items[0]!.id,
        amount: "0.10",
      },
    })
    assert.equal((await json<Report>(await readOnly(payoutView))).total, 10000)
    await prisma.payrollDisbursementItem.create({
      data: {
        batchId: batch.id,
        payrollItemId: overDataRun.items[0]!.id,
        amount: "0.10",
      },
    })
    await error(
      await readOnly(payoutView),
      422,
      "This reporting scope is too large. Choose fewer periods or an earlier cutoff.",
    )
    const historyEnd =
      "/payroll/reports?category=reconciliation&status=HISTORICAL&through=2068-12-31"
    const historyRun = await make("report-history-cap", 2067)
    const history = (first: number, last: number) =>
      db.query(
        `
    INSERT INTO "PayrollReconciliationException" ("calculationId",category,"subjectId",status,"firstEvidence","lastEvidence","firstDetectedAt","lastObservedAt",observed)
    SELECT $1,'MISSING_PAYOUT_RECORD','pg038-history-' || i,'OPEN','{}'::jsonb,'{}'::jsonb,now(),now(),false
    FROM generate_series($2::int,$3::int) i`,
        [historyRun.calculation.id, first, last],
      )
    await history(1, 10000)
    await approveReport(prisma, historyRun, admin.user.id, "0.10")
    assert.equal((await json<Report>(await readOnly(historyEnd))).total, 10000)
    await history(10001, 10001)
    await error(
      await readOnly(historyEnd),
      422,
      "This reporting scope is too large. Choose fewer periods or an earlier cutoff.",
    )
    await insertItems(overDataRun, 19999, 29998)
    await approveReport(prisma, overDataRun, admin.user.id, "0.10")
    const overData = await readOnly(path + "?through=2068-12-31")
    assert.equal(overData.headers.get("content-disposition"), null)
    await error(
      overData,
      422,
      "This reporting scope is too large. Choose fewer periods or an earlier cutoff.",
    )
    assert.equal(
      await prisma.payrollRunItem.count({
        where: { calculationId: overDataRun.calculation.id },
      }),
      10001,
    )
  },
)

test(
  "dashboard reports group deductions and batches and include saved simulation matches",
  { timeout: 90000 },
  async (t) => {
    const { prisma, base } = await pg036App(t)
    const admin = await account(prisma, "report-dashboard")
    const run = await seedRun(
      prisma,
      admin.user.id,
      admin.user.id,
      "report-dashboard",
      [{ snapshot: "Synthetic report employee", amount: "100.00" }],
      "draft",
    )
    const item = run.items[0]!
    await prisma.payrollRunItemComponent.create({
      data: {
        itemId: item.id,
        name: "Synthetic deduction",
        componentType: "DEDUCTION",
        status: "CALCULATED",
        amount: "25.00",
        metadata: {},
      },
    })
    await approveReport(prisma, run, admin.user.id, "100.00")
    const batch = await prisma.payrollDisbursementBatch.create({
      data: { calculationId: run.calculation.id, createdBy: admin.user.id },
    })
    await prisma.payrollDisbursementItem.create({
      data: {
        batchId: batch.id,
        payrollItemId: item.id,
        amount: "100.00",
        attempt: {
          create: {
            idempotencyKey: randomUUID(),
            outcome: "SUCCEEDED",
            createdBy: admin.user.id,
          },
        },
      },
    })
    const report = async (category: string) =>
      json<Report>(
        await request(
          base,
          admin,
          path + "?view=dashboard&category=" + category,
        ),
      )
    const deductions = await report("compensation")
    assert.deepEqual(deductions.rows[0]?.cells, [
      "Synthetic deduction",
      "1",
      "25.00",
      "100.0%",
    ])
    const payouts = await report("disbursements")
    assert.equal(payouts.total, 1)
    assert.deepEqual(payouts.rows[0]?.cells.slice(2), ["1", "100.00", "Draft"])
    const reconciliation = await report("reconciliation")
    assert.deepEqual(reconciliation.rows[0]?.cells.slice(2), [
      "Local simulation",
      "100.00",
      "100.00",
      "0.00",
      "Matched",
    ])
  },
)
