import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import type { TestContext } from "node:test"
import { inflateRawSync } from "node:zlib"
import type { PGlite } from "@electric-sql/pglite"
import type { PrismaClient } from "../../src/generated/prisma/client.js"
import {
  account,
  domainState,
  error,
  json,
  request,
  seedRun,
} from "./pg036-payroll-documents.js"

export async function approveReport(
  prisma: PrismaClient,
  run: Awaited<ReturnType<typeof seedRun>>,
  actor: string,
  amount: string,
) {
  await prisma.payrollRunCalculation.update({
    where: { id: run.calculation.id },
    data: { grossTotal: amount, netTotal: amount },
  })
  await prisma.payrollApprovalEvent.create({
    data: {
      calculationId: run.calculation.id,
      action: "PAYROLL_APPROVED",
      actorId: actor,
    },
  })
  await prisma.payrollRun.update({
    where: { id: run.run.id },
    data: { status: "APPROVED" },
  })
}

export function workbookEntries(bytes: Buffer) {
  const result = new Map<string, string>()
  for (
    let offset = 0;
    offset + 30 < bytes.length && bytes.readUInt32LE(offset) === 0x04034b50;
  ) {
    const size = bytes.readUInt32LE(offset + 18)
    const end = offset + 30 + bytes.readUInt16LE(offset + 26)
    const start = end + bytes.readUInt16LE(offset + 28)
    result.set(
      bytes.toString("utf8", offset + 30, end),
      inflateRawSync(bytes.subarray(start, start + size)).toString("utf8"),
    )
    offset = start + size
  }
  return result
}

type View = {
  rows: { id: string; status: string; targetId: string; cells: string[] }[]
  total: number
  scope: { periods: number; from: string | null; to: string | null }
  metrics: { label: string; value: string }[]
  trend: { period: string }[]
}

export async function verifyPg038Retained(
  t: TestContext,
  prisma: PrismaClient,
  base: string,
  db: PGlite,
) {
  const admin = await account(prisma, "pg038-reports-admin")
  const reader = await account(prisma, "pg038-reports-reader", "SUPERADMIN")
  const staff = await account(prisma, "pg038-reports-staff", "STAFF")
  const user = await account(prisma, "pg038-reports-user", "USER")
  const revoked = await account(prisma, "pg038-reports-revoked")
  const expired = await account(prisma, "pg038-reports-expired")
  await prisma.session.deleteMany({ where: { userId: revoked.user.id } })
  await prisma.session.updateMany({
    where: { userId: expired.user.id },
    data: { expiresAt: new Date(0) },
  })
  const selected = await seedRun(
    prisma,
    admin.user.id,
    reader.user.id,
    "PG038 Scope A",
    [
      { snapshot: "PG038 Synthetic Worker", number: "PG038-A", amount: "0.10" },
      { snapshot: "PG038 Synthetic Zero", number: "PG038-Z", amount: "0.00" },
      {
        snapshot: "PG038 Synthetic Pending",
        number: "PG038-P",
        amount: "0.20",
      },
      { snapshot: "PG038 Synthetic OK", number: "PG038-S", amount: "0.30" },
      {
        snapshot: "PG038 Synthetic Blocked",
        number: "PG038-B",
        amount: "0.40",
      },
    ],
    "draft",
  )
  const sibling = await seedRun(
    prisma,
    admin.user.id,
    reader.user.id,
    "PG038 Scope B",
    [
      { snapshot: "PG038 Repeated Worker", amount: "0.20", missingBase: true },
      { snapshot: "PG038 No Components", amount: "0.30", missingBase: true },
    ],
    "draft",
  )
  await prisma.payrollRunItem.update({
    where: { id: sibling.items[0]!.id },
    data: { employeeId: selected.items[0]!.employeeId },
  })
  const batch = await prisma.payrollDisbursementBatch.create({
    data: { calculationId: selected.calculation.id, createdBy: admin.user.id },
  })
  const variants = [
    "FAILED",
    "NO_PAYMENT",
    "PENDING",
    "SUCCEEDED",
    "BLOCKED",
  ] as const
  for (const [i, status] of variants.entries()) {
    const outcome =
      status === "NO_PAYMENT" || status === "BLOCKED" ? undefined : status
    const row = selected.items[i]!
    await prisma.payrollDisbursementItem.create({
      data: {
        id: "pg038-projected-" + i,
        payrollItemId: row.id,
        batchId: batch.id,
        amount: row.netAmount!,
        destination: {
          create: {
            kind: "TEST_BANK",
            lastFour: "0000",
            createdBy: admin.user.id,
          },
        },
        attempt: outcome
          ? {
              create: {
                idempotencyKey: randomUUID(),
                outcome,
                createdBy: admin.user.id,
              },
            }
          : undefined,
      },
    })
  }
  await prisma.payrollDisbursementItem.create({
    data: {
      payrollItemId: sibling.items[1]!.id,
      batchId: batch.id,
      amount: "0.30",
    },
  })
  await prisma.payrollRunItemComponent.create({
    data: {
      itemId: selected.items[0]!.id,
      name: "PG038 Synthetic deduction line",
      componentType: "DEDUCTION",
      status: "CALCULATED",
      amount: "0.00",
      metadata: {},
    },
  })
  await prisma.payrollRunItemComponent.create({
    data: {
      itemId: selected.items[0]!.id,
      componentType: "ALLOWANCE",
      status: "CALCULATED",
      name: "Synthetic recorded zero",
      amount: "0.00",
      metadata: {},
    },
  })
  await prisma.payrollRunItemComponent.create({
    data: {
      itemId: sibling.items[1]!.id,
      componentType: "ALLOWANCE",
      status: "UNRESOLVED",
      name: "Synthetic unresolved allowance",
      amount: null,
      metadata: {},
    },
  })
  await approveReport(prisma, selected, reader.user.id, "1.00")
  await approveReport(prisma, sibling, reader.user.id, "0.50")
  const path = "/payroll/reports"
  const query = (scope: string) => path + "?" + scope
  const state = async () => ({
    domain: await domainState(prisma),
    destinations: await prisma.payrollSandboxDestination.findMany({
      orderBy: { id: "asc" },
    }),
    exceptions: await prisma.payrollReconciliationException.findMany({
      orderBy: [
        { calculationId: "asc" },
        { category: "asc" },
        { subjectId: "asc" },
      ],
    }),
    decisions: await prisma.payrollReconciliationDecision.findMany({
      orderBy: { id: "asc" },
    }),
  })
  const failures: Error[] = []
  const group = async (id: string, check: () => Promise<void>) => {
    try {
      await check()
      t.diagnostic(id + " passed")
    } catch (cause) {
      failures.push(new Error(id, { cause }))
      t.diagnostic(id + " failed: " + String(cause))
    }
  }
  const get = async (suffix: string) =>
    json<View>(await request(base, reader, query(suffix)))
  await group("PG-038-F002-A009-T009", async () => {
    const before = await state()
    for (const actor of [admin, reader]) {
      const response = await request(base, actor, path)
      assert.equal(response.headers.get("cache-control"), "no-store")
      await json(response)
    }
    for (const mode of ["", "?format=csv", "?format=xlsx"]) {
      const endpoint = path + "/export" + mode
      const allowed = await request(base, admin, endpoint)
      assert.equal(allowed.status, 200)
      assert.equal(allowed.headers.get("cache-control"), "private, no-store")
      await allowed.arrayBuffer()
      for (const actor of [reader, staff, user, revoked, expired, undefined]) {
        const denied = await request(base, actor, endpoint)
        assert.equal(denied.headers.get("content-disposition"), null)
        const forbidden = actor === reader || actor === staff || actor === user
        await error(
          denied,
          forbidden ? 403 : 401,
          forbidden
            ? "Insufficient permissions"
            : actor
              ? "Invalid or expired session"
              : "Authentication required",
        )
      }
    }
    for (const actor of [staff, user, revoked, expired, undefined]) {
      const forbidden = actor === staff || actor === user
      await error(
        await request(base, actor, path),
        forbidden ? 403 : 401,
        forbidden
          ? "Insufficient permissions"
          : actor
            ? "Invalid or expired session"
            : "Authentication required",
      )
    }
    assert.deepEqual(await state(), before)
  })
  await group("PG-038-F002-A010-T010", async () => {
    const before = await state()
    for (const value of [
      "",
      "?page=1",
      "?page=100000",
      "?through=2072-02-29",
      "?search=" + "x".repeat(200),
      "?periods=3",
      "?periods=6",
      "?periods=12",
    ])
      await json(await request(base, admin, path + value))
    for (const [value, diagnostic] of [
      ["?page=0", "Invalid report page"],
      ["?page=100001", "Invalid report page"],
      ["?page=1.0", "Invalid report page"],
      ["?page=1&page=2", "Invalid report page"],
      ["?periods=4", "Select 3, 6, or 12 payroll periods"],
      ["?through=2071-02-29", "Enter a valid reporting cutoff"],
      ["?search=" + "x".repeat(201), "Invalid report filter"],
      ["?search=x&search=y", "Invalid report filter"],
      ["?category=unknown", "Invalid report category"],
      ["?category=summary&category=compensation", "Invalid report category"],
      ["?periods=3&periods=6", "Select 3, 6, or 12 payroll periods"],
      [
        "?through=2072-02-29&through=2072-03-01",
        "Enter a valid reporting cutoff",
      ],
      [
        "?category=disbursements&status=FAILED&status=PENDING",
        "Invalid report filter",
      ],
      ["?status=FAILED", "Invalid report filter"],
      ["?category=disbursements&status=HISTORICAL", "Invalid report filter"],
      ["/export?format=pdf", "Choose CSV or Excel"],
    ]) {
      const denied = await request(base, admin, path + value)
      assert.equal(denied.headers.get("content-disposition"), null)
      await error(denied, 400, diagnostic!)
    }
    assert.deepEqual(await state(), before)
  })
  await group("PG-038-F003-A012-T012", async () => {
    const before = await state()
    const first = await get("category=summary&search=pg038%20scope")
    assert.deepEqual(
      first.rows.map(({ cells }) => cells),
      [
        ["PG038 Scope B", "1", "2", "0.50", "0.00", "0.50"],
        ["PG038 Scope A", "1", "5", "1.00", "0.00", "1.00"],
      ],
    )
    assert.deepEqual(
      first.metrics.map(({ value }) => value),
      ["1.50", "0.00", "1.50", "6", "2"],
    )
    assert.deepEqual(
      first.trend.map(({ period }) => period),
      ["PG038 Scope A", "PG038 Scope B"],
    )
    const scoped = await get("category=summary&search=pg038%20scope%20b")
    assert.deepEqual(
      scoped.metrics.map(({ value }) => value),
      ["0.50", "0.00", "0.50", "2", "1"],
    )
    assert.deepEqual(scoped.scope, first.scope)
    assert.deepEqual(await state(), before)
  })
  await group("PG-038-F003-A013-T013", async () => {
    const before = await state()
    const result = await get("category=compensation&search=pg038%20scope")
    assert.deepEqual(
      result.rows.map(({ cells }) => cells),
      [
        ["PG038 Scope B", "2", "", "", "0.00", "0.50"],
        ["PG038 Scope A", "5", "1.00", "0.00", "0.00", "1.00"],
      ],
    )
    assert.deepEqual(
      result.metrics.slice(-2).map(({ value }) => value),
      ["1.00", "0.00"],
    )
    assert.doesNotMatch(
      JSON.stringify(result),
      /Synthetic recorded zero|Synthetic deduction line|private-source|exportData/,
    )
    assert.deepEqual(await state(), before)
  })
  await group("PG-038-F003-A014-T014", async () => {
    const before = await state()
    const labels = [
      "Failed",
      "No payment required",
      "Pending",
      "Simulated confirmed",
      "Blocked",
    ]
    for (const [i, status] of variants.entries()) {
      const value = await get(
        "category=disbursements&search=pg038%20scope&status=" + status,
      )
      assert.equal(value.total, 1)
      assert.deepEqual(
        value.rows.map(({ id, targetId, status, cells }) => [
          id,
          targetId,
          status,
          ...cells.slice(2, 5),
        ]),
        [
          [
            "pg038-projected-" + i,
            batch.id,
            status,
            ["0.10", "0.00", "0.20", "0.30", "0.40"][i],
            labels[i],
            status === "SUCCEEDED" ? "Simulated" : "None",
          ],
        ],
      )
      const payout = await prisma.payrollDisbursementItem.findUniqueOrThrow({
        where: { id: "pg038-projected-" + i },
        include: { attempt: true },
      })
      assert.equal(
        value.rows[0]?.cells[5],
        payout.attempt?.createdAt.toISOString() ?? "",
      )
      assert.equal(
        value.metrics.find(({ label }) => label === "Real confirmed")?.value,
        "0",
      )
      assert.equal(
        value.metrics.find(({ label }) => label === labels[i])?.value,
        "1",
      )
      assert.doesNotMatch(
        JSON.stringify(value),
        /lastFour|idempotencyKey|provider/,
      )
    }
    assert.deepEqual(await state(), before)
  })
  await group("PG-038-F003-A015-T015", async () => {
    const before = await state()
    const unrecorded = await get(
      "category=reconciliation&status=CURRENT&search=pg038%20scope",
    )
    for (const row of unrecorded.rows)
      assert.deepEqual(Object.keys(row).sort(), [
        "cells",
        "id",
        "runReference",
        "status",
        "targetId",
      ])
    const payout = unrecorded.rows.find(
      ({ cells }) => cells[1] === "Failed payout",
    )
    assert.deepEqual(payout?.cells.slice(1, 5), [
      "Failed payout",
      "PG038-A",
      "Current",
      "Unrecorded",
    ])
    assert.equal(
      unrecorded.rows.some(({ cells }) => cells[1] === "Unmatched payout"),
      true,
    )
    assert.deepEqual(await state(), before)
    const failed = selected.items[0]!
    const when = new Date("2071-02-01T00:00:00Z")
    const failedPayout = await prisma.payrollDisbursementItem.findUniqueOrThrow(
      {
        where: { id: "pg038-projected-0" },
        include: { attempt: true },
      },
    )
    const evidence = {
      category: "FAILED_PAYOUT",
      subjectId: failed.id,
      payrollItemId: failed.id,
      payoutId: failedPayout.id,
      batchId: batch.id,
      attemptId: failedPayout.attempt!.id,
      expected: "0.10",
      observed: "0.10",
    }
    const history = {
      category: "MISSING_PAYOUT_RECORD",
      subjectId: failed.id,
      payrollItemId: failed.id,
      payoutId: null,
      batchId: batch.id,
      attemptId: null,
      expected: "0.10",
      observed: null,
    }
    await prisma.payrollReconciliationException.createMany({
      data: [
        {
          calculationId: selected.calculation.id,
          category: evidence.category,
          subjectId: failed.id,
          status: "RESOLVED",
          firstEvidence: evidence,
          lastEvidence: evidence,
          firstDetectedAt: when,
          lastObservedAt: when,
          observed: true,
        },
        {
          calculationId: selected.calculation.id,
          category: history.category,
          subjectId: failed.id,
          status: "DISMISSED",
          firstEvidence: history,
          lastEvidence: history,
          firstDetectedAt: when,
          lastObservedAt: when,
          observed: false,
        },
      ],
    })
    const recorded = await state()
    const historical = await get(
      "category=reconciliation&status=HISTORICAL&search=pg038%20scope%20a",
    )
    const resolved = await get(
      "category=reconciliation&status=RESOLVED&search=pg038%20scope%20a",
    )
    assert.deepEqual(
      historical.rows.map(({ id, cells }) => [id, ...cells]),
      [
        [
          selected.calculation.id + ":MISSING_PAYOUT_RECORD:" + failed.id,
          "PG038 Scope A",
          "Missing payout record",
          "PG038-A",
          "Historical",
          "DISMISSED",
          when.toISOString(),
          "",
        ],
      ],
    )
    assert.deepEqual(
      resolved.rows.map(({ cells }) => cells.slice(1)),
      [
        [
          "Failed payout",
          "PG038-A",
          "Current",
          "RESOLVED",
          when.toISOString(),
          "",
        ],
      ],
    )
    assert.deepEqual(await state(), recorded)
    await prisma.payrollReconciliationException.update({
      where: {
        calculationId_category_subjectId: {
          calculationId: selected.calculation.id,
          category: "FAILED_PAYOUT",
          subjectId: failed.id,
        },
      },
      data: { lastEvidence: { ...evidence, observed: "0.20" } },
    })
    const recurringState = await state()
    const recurring = await get(
      "category=reconciliation&status=RECURRING&search=pg038%20scope%20a",
    )
    assert.deepEqual(
      recurring.rows.map(({ cells }) => cells.slice(1)),
      [
        [
          "Failed payout",
          "PG038-A",
          "Current",
          "OPEN",
          when.toISOString(),
          "Recurring",
        ],
      ],
    )
    assert.deepEqual(await state(), recurringState)
    const outside = await seedRun(
      prisma,
      admin.user.id,
      reader.user.id,
      "outside-report",
      undefined,
      "draft",
    )
    const foreign = await prisma.payrollDisbursementItem.create({
      data: {
        batchId: batch.id,
        payrollItemId: outside.items[0]!.id,
        amount: "0.10",
      },
    })
    const untouched = await state()
    const missingReference = await get(
      "category=reconciliation&search=" + foreign.id,
    )
    assert.deepEqual(missingReference.rows, [
      {
        id: selected.calculation.id + ":UNMATCHED_PAYOUT:" + foreign.id,
        targetId: selected.run.id,
        runReference: selected.run.reference,
        status: "CURRENT||",
        cells: [
          "PG038 Scope A",
          "Unmatched payout",
          foreign.id,
          "Current",
          "Unrecorded",
          "",
          "",
        ],
      },
    ])
    assert.deepEqual(await state(), untouched)
    await prisma.payrollDisbursementItem.delete({ where: { id: foreign.id } })
    const invalid = await seedRun(
      prisma,
      admin.user.id,
      reader.user.id,
      "pg038-invalid-null",
      undefined,
      "draft",
      false,
      2081,
    )
    await assert.rejects(
      db.query('UPDATE "PayrollRunItem" SET "netAmount"=-1 WHERE id=$1', [
        invalid.items[0]!.id,
      ]),
      /payroll_run_item_amounts_nonnegative/,
    )
    await assert.rejects(
      db.query("UPDATE \"PayrollRunItem\" SET currency='USD' WHERE id=$1", [
        invalid.items[0]!.id,
      ]),
      /payroll_run_item_currency_php/,
    )
    await prisma.payrollRunItem.update({
      where: { id: invalid.items[0]!.id },
      data: { status: "REVIEW_REQUIRED", netAmount: null },
    })
    await approveReport(prisma, invalid, reader.user.id, "0.10")
    const snapshot = await state()
    await error(
      await request(base, reader, query("category=reconciliation")),
      409,
      "The approved snapshot contains invalid payable amounts",
    )
    assert.deepEqual(await state(), snapshot)
  })
  await group("PG-038-F004-A017-T017", async () => {
    const before = await state()
    const legacy = await request(
      base,
      admin,
      path + "/export?category=summary&search=PG038%20Scope&page=99",
    )
    assert.equal(legacy.status, 200)
    assert.match(
      legacy.headers.get("content-disposition")!,
      /payroll-summary\.csv/,
    )
    assert.equal(
      Buffer.from(await legacy.arrayBuffer()).toString("utf8"),
      `\uFEFF"Payroll period","Approved runs","Employees","Gross pay","Deductions","Net pay","Payroll reference"\r\n"PG038 Scope B","1","2","0.50","0.00","0.50","${sibling.run.reference}"\r\n"PG038 Scope A","1","5","1.00","0.00","1.00","${selected.run.reference}"\r\n`,
    )
    const employee =
      '"Payroll period","Run reference","Approved calculation","Revision","Approval status","Approved at","Employee ID","Employee name","Base compensation","Allowances","Gross pay","Recorded deductions","Total deductions","Net pay"'
    const employeeDetails: string[][] = []
    for (const [label, run, amounts, bases] of [
      ["PG038 Scope B", sibling, ["0.20", "0.30"], ["", ""]],
      [
        "PG038 Scope A",
        selected,
        ["0.10", "0.00", "0.20", "0.30", "0.40"],
        ["0.10", "0.00", "0.20", "0.30", "0.40"],
      ],
    ] as const) {
      const approval = await prisma.payrollApprovalEvent.findFirstOrThrow({
        where: {
          calculationId: run.calculation.id,
          action: "PAYROLL_APPROVED",
        },
      })
      for (const [index, item] of run.items.entries()) {
        const designated = run === selected && index === 0
        employeeDetails.push([
          label,
          run.run.reference,
          run.calculation.id,
          "1",
          "Approved",
          approval.createdAt.toISOString(),
          item.employeeNumberSnapshot,
          item.employeeNameSnapshot,
          bases[index]!,
          designated ? "0.00" : "",
          amounts[index]!,
          designated ? "PG038 Synthetic deduction line: 0.00" : "",
          "0.00",
          amounts[index]!,
        ])
      }
    }
    const payoutDetails: string[][] = []
    for (const [i, label] of [
      "Failed",
      "No payment required",
      "Pending",
      "Simulated confirmed",
      "Blocked",
    ].entries()) {
      const id = "pg038-projected-" + i
      const payout = await prisma.payrollDisbursementItem.findUniqueOrThrow({
        where: { id },
        include: { attempt: true },
      })
      payoutDetails.push([
        "PG038 Scope A",
        selected.run.reference,
        selected.calculation.id,
        selected.items[i]!.employeeNumberSnapshot,
        ["0.10", "0.00", "0.20", "0.30", "0.40"][i]!,
        id,
        batch.id,
        label,
        i === 3 ? "Simulated" : "None",
        payout.attempt?.createdAt.toISOString() ?? "",
        payout.attempt?.id ?? "",
      ])
    }
    const unmatched = await prisma.payrollDisbursementItem.findUniqueOrThrow({
      where: { payrollItemId: sibling.items[1]!.id },
    })
    const unmatchedRow = (label: string, run: typeof selected) => [
      label,
      run.run.reference,
      run.calculation.id,
      unmatched.id,
      "Unmatched payout",
      sibling.items[1]!.employeeNumberSnapshot,
      "Current",
      "Unrecorded",
      "",
      "",
      "",
      "",
    ]
    const fixedTime = "2071-02-01T00:00:00.000Z"
    const reconciliationDetails = [
      unmatchedRow("PG038 Scope B", sibling),
      unmatchedRow("PG038 Scope A", selected),
      [
        "PG038 Scope A",
        selected.run.reference,
        selected.calculation.id,
        selected.items[0]!.id,
        "Failed payout",
        "PG038-A",
        "Current",
        "OPEN",
        fixedTime,
        fixedTime,
        "Recurring",
        "",
      ],
      [
        "PG038 Scope A",
        selected.run.reference,
        selected.calculation.id,
        selected.items[0]!.id,
        "Missing payout record",
        "PG038-A",
        "Historical",
        "DISMISSED",
        fixedTime,
        fixedTime,
        "",
        "",
      ],
    ]
    const expectedDetail = {
      summary: employeeDetails,
      compensation: employeeDetails,
      disbursements: payoutDetails,
      reconciliation: reconciliationDetails,
    }
    const categories = [
      ["summary", "Employee Payroll Details", employee, 7],
      ["compensation", "Compensation &amp; Deductions", employee, 7],
      [
        "disbursements",
        "Disbursements",
        '"Payroll period","Run reference","Approved calculation","Employee ID","Expected net pay","Payout reference","Batch reference","Payout status","Confirmation type","Last attempt","Attempt reference"',
        5,
      ],
      [
        "reconciliation",
        "Reconciliation",
        '"Payroll period","Run reference","Approved calculation","Exception reference","Exception","Employee ID / Reference","Detection","Review status","First observed","Last observed","Recurrence","Latest decision reference"',
        4,
      ],
    ] as const
    for (const [kind, sheet, header, count] of categories) {
      const scope =
        "/export?category=" +
        kind +
        "&search=PG038%20Scope&through=2080-12-31&page=99&format="
      const csv = await request(base, admin, path + scope + "csv")
      const xlsx = await request(base, admin, path + scope + "xlsx")
      const contents = Buffer.from(await csv.arrayBuffer()).toString("utf8")
      const files = workbookEntries(Buffer.from(await xlsx.arrayBuffer()))
      assert.deepEqual([csv.status, xlsx.status], [200, 200])
      assert.match(csv.headers.get("content-type")!, /^text\/csv/)
      assert.equal(
        xlsx.headers.get("content-type"),
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      )
      for (const response of [csv, xlsx])
        assert.equal(response.headers.get("cache-control"), "private, no-store")
      const rows = contents.trimEnd().split("\r\n")
      assert.equal(rows[0], "\uFEFF" + header)
      assert.equal(rows.length, count + 1)
      const expectedRows = expectedDetail[kind]
      assert.deepEqual(
        rows.slice(1),
        expectedRows.map((cells) =>
          cells.map((cell) => '"' + cell + '"').join(","),
        ),
      )
      assert.match(contents, /PG038 Scope/)
      assert.match(files.get("xl/workbook.xml")!, /name="Summary"/)
      assert.ok(files.get("xl/workbook.xml")?.includes('name="' + sheet + '"'))
      const detail = files.get(
        kind === "summary" || kind === "compensation"
          ? "xl/worksheets/sheet3.xml"
          : "xl/worksheets/sheet2.xml",
      )!
      const values = [...detail.matchAll(/<row\b[^>]*>(.*?)<\/row>/gs)]
        .slice(-count)
        .map((match) =>
          [
            ...match[1]!.matchAll(/<(?:v|t)(?:\s[^>]*)?>(.*?)<\/(?:v|t)>/gs),
          ].map((value) => value[1]!.replaceAll("&amp;", "&")),
        )
      assert.deepEqual(values, expectedRows)
      assert.doesNotMatch(
        contents + [...files.values()].join(""),
        /lastFour|idempotencyKey|private-source|passwordHash/,
      )
      assert.match(
        csv.headers.get("content-disposition")!,
        new RegExp(
          "converyn-payroll-" +
            kind +
            "-\\d{4}-\\d{2}-\\d{2}-to-\\d{4}-\\d{2}-\\d{2}\\.csv",
        ),
      )
      assert.match(
        xlsx.headers.get("content-disposition")!,
        new RegExp(
          "converyn-payroll-" +
            kind +
            "-\\d{4}-\\d{2}-\\d{2}-to-\\d{4}-\\d{2}-\\d{2}\\.xlsx",
        ),
      )
      if (kind === "summary" || kind === "compensation") {
        assert.match(contents, /"Employee name"/)
        assert.match(contents, /PG038 Synthetic deduction line: 0\.00/)
      }
    }
    const empty = await request(base, admin, path + "/export?search=pg038-none")
    assert.equal(empty.status, 200)
    assert.equal((await empty.text()).trimEnd().split("\r\n").length, 1)
    const emptyWorkbook = await request(
      base,
      admin,
      path + "/export?search=pg038-none&format=xlsx",
    )
    assert.equal(emptyWorkbook.status, 200)
    const emptySheets = workbookEntries(
      Buffer.from(await emptyWorkbook.arrayBuffer()),
    )
    assert.match(emptySheets.get("xl/workbook.xml")!, /name="Summary"/)
    assert.equal(emptySheets.has("xl/worksheets/sheet2.xml"), false)
    assert.deepEqual(await state(), before)
  })
  if (failures.length)
    throw new AggregateError(failures, "PG-038 retained groups")
}
