import assert from "node:assert/strict"
import { before, test } from "node:test"
import {
  account,
  concernPath,
  domainState,
  error,
  json,
  payroll,
  pg036App,
  pg036EmbeddedSentinel,
  request,
  seedConcern,
  seedRun,
  seedSlip,
  slipPath,
  windowIds,
  type PageOf,
} from "../../support/pg036-payroll-documents.js"

before(() => {
  Object.assign(process.env, {
    NODE_ENV: "test",
    PAYROLL_LOCAL_SIMULATOR: "false",
    DATABASE_URL: pg036EmbeddedSentinel,
    DIRECT_URL: pg036EmbeddedSentinel,
  })
})

const options = { timeout: 90000 }
const list = payroll + "/payslips"
const requests = payroll + "/requests"
const query = (search: string) => "?search=" + encodeURIComponent(search)

test(
  "PG-036-F002-A001-T004 filters and pages payslips by immutable snapshot",
  options,
  async (t) => {
    const { prisma, base } = await pg036App(t)
    const admin = await account(prisma, "directory")
    const first = await seedRun(
      prisma,
      admin.user.id,
      admin.user.id,
      "Earlier cutoff",
      Array.from({ length: 6 }, (_, i) => ({
        snapshot: i === 0 ? "Literal A%_Mark" : "Literal AXMark",
        amount: "0.10",
      })),
    )
    const second = await seedRun(
      prisma,
      admin.user.id,
      admin.user.id,
      "Newest cutoff",
      Array.from({ length: 6 }, (_, i) => ({
        snapshot: i === 0 ? "Z".repeat(100) : "Latest Worker",
        amount: "0.20",
      })),
    )
    const fixtures: Awaited<ReturnType<typeof seedSlip>>[] = []
    for (const [group, run] of [first, second].entries()) {
      for (const [i, item] of run.items.entries()) {
        fixtures.push(
          await seedSlip(
            prisma,
            item.id,
            admin.user.id,
            "directory-" + group + "-" + i,
            i % 2 === 0,
            group === 0 && i === 1 ? "ReferenceUnique" : undefined,
          ),
        )
      }
    }
    const expected = fixtures.slice().reverse()
    const before = await domainState(prisma)
    const checks: [string, typeof fixtures, number, number?][] = [
      ["", expected.slice(0, 10), 12],
      ["?page=2", expected.slice(10), 12, 2],
      ["?status=generated", expected.filter((row) => !row.publishedAt), 6],
      ["?status=published", expected.filter((row) => row.publishedAt), 6],
      [query("  a%_mark "), [fixtures[0]!], 1],
      [query("referenceunique"), [fixtures[1]!], 1],
      [query("NEWEST CUTOFF"), expected.slice(0, 6), 6],
      [query(" " + "z".repeat(100) + "omitted "), [fixtures[6]!], 1],
    ]
    const responses = []
    for (const [suffix] of checks)
      responses.push(await request(base, admin, list + suffix))
    assert.deepEqual(await domainState(prisma), before)
    for (const [i, [, rows, count, page]] of checks.entries())
      await windowIds(
        responses[i]!,
        rows.map((row) => row.id),
        count,
        page,
      )
  },
)

test(
  "PG-036-F002-A002-T005 enforces page, publication and payslip reference boundaries",
  options,
  async (t) => {
    const { prisma, base } = await pg036App(t)
    const admin = await account(prisma, "scalar")
    const run = await seedRun(prisma, admin.user.id, admin.user.id, "scalar")
    const slip = await seedSlip(
      prisma,
      run.items[0]!.id,
      admin.user.id,
      "scalar",
    )
    const before = await domainState(prisma)
    const cases: [string, number, string][] = [
      ...["0", "%2B1", "1.2", "100001", "1&page=2"].map(
        (p): [string, number, string] => [
          list + "?page=" + p,
          400,
          "Invalid page",
        ],
      ),
      ...["unknown", "generated&status=published"].map(
        (status): [string, number, string] => [
          list + "?status=" + status,
          400,
          "Invalid publication filter",
        ],
      ),
      ...["", "/download", "/preview"].flatMap(
        (suffix): [string, number, string][] => [
          [slipPath("x".repeat(81)) + suffix, 400, "Invalid payroll reference"],
          [slipPath("pg036-missing") + suffix, 404, "Payslip not found"],
        ],
      ),
    ]
    const responses = []
    for (const [path] of cases) responses.push(await request(base, admin, path))
    const far = await request(base, admin, list + "?page=100000")
    const known = await request(base, admin, slipPath(slip.id))
    assert.deepEqual(await domainState(prisma), before)
    for (const [i, [, status, message]] of cases.entries())
      await error(responses[i]!, status, message)
    await windowIds(far, [], 1, 100000)
    assert.equal((await json<{ id: string }>(known)).id, slip.id)
  },
)

test(
  "PG-036-F002-A005-T008 uses a precise frozen payslip projection for both read roles",
  options,
  async (t) => {
    const { prisma, base } = await pg036App(t)
    const admin = await account(prisma, "projection-admin")
    const superadmin = await account(prisma, "projection-reader", "SUPERADMIN")
    const run = await seedRun(
      prisma,
      admin.user.id,
      admin.user.id,
      "Projection cutoff",
      [
        { snapshot: "Frozen A", amount: "0.10", number: "Snapshot A" },
        {
          snapshot: "Frozen B",
          amount: "0.20",
          number: "Snapshot B",
          unresolved: true,
        },
      ],
    )
    const fixtures: Awaited<ReturnType<typeof seedSlip>>[] = []
    for (const [i, item] of run.items.entries())
      fixtures.push(
        await seedSlip(
          prisma,
          item.id,
          admin.user.id,
          "projection-" + i,
          i === 1,
        ),
      )
    const before = await domainState(prisma)
    const observations = []
    for (const actor of [admin, superadmin]) {
      for (const [i, slip] of fixtures.entries())
        observations.push([
          i,
          await request(base, actor, slipPath(slip.id)),
        ] as const)
    }
    assert.deepEqual(await domainState(prisma), before)
    for (const [i, response] of observations) {
      const slip = fixtures[i]!
      const expected = {
        id: slip.id,
        reference: slip.reference,
        generatedAt: slip.generatedAt.toISOString(),
        generatedBy: admin.user.id,
        publishedAt: slip.publishedAt?.toISOString() ?? null,
        publishedBy: slip.publishedBy,
        employeeName: i === 0 ? "Frozen A" : "Frozen B",
        employeeNumber: i === 0 ? "Snapshot A" : "Snapshot B",
        currency: "PHP",
        gross: i === 0 ? "0.10" : "0.20",
        deductions: "0.00",
        net: i === 0 ? "0.10" : "0.20",
        revision: 1,
        calculationId: run.calculation.id,
        runId: run.run.id,
        period: {
          cutoffLabel: "Projection cutoff",
          startDate: run.period.startDate.toISOString(),
          endDate: run.period.endDate.toISOString(),
          configuration: { frequency: "MONTHLY" },
        },
      }
      const { lines, ...rest } = await json<
        { lines: unknown } & Record<string, unknown>
      >(response)
      assert.deepEqual(rest, expected)
      assert.deepEqual(lines, [
        {
          componentType: "BASE_EARNING",
          name: "Base earnings",
          amount: i === 0 ? "0.10" : "0.20",
        },
      ])
    }
  },
)

test(
  "PG-036-F004-A002-T015 scopes item projections to the selected run and revision",
  options,
  async (t) => {
    const { prisma, base } = await pg036App(t)
    const admin = await account(prisma, "parents-admin")
    const reader = await account(prisma, "parents-reader", "SUPERADMIN")
    const first = await seedRun(
      prisma,
      admin.user.id,
      admin.user.id,
      "First parent",
      [
        { snapshot: "Worker Zebra", amount: "1.00" },
        { snapshot: "Worker Alpha", amount: "2.00" },
      ],
      "approved",
      true,
    )
    const foreign = await seedRun(
      prisma,
      admin.user.id,
      admin.user.id,
      "Other parent",
    )
    const draft = await seedRun(
      prisma,
      admin.user.id,
      admin.user.id,
      "Draft parent",
      undefined,
      "draft",
    )
    await seedSlip(prisma, first.items[0]!.id, admin.user.id, "parents-current")
    const path = payroll + "/runs/" + first.run.id
    const before = await domainState(prisma)
    const observations = []
    for (const actor of [admin, reader]) {
      observations.push({
        approved: await request(base, actor, payroll + "/runs?status=APPROVED"),
        current: await request(
          base,
          actor,
          path + "/items?calculationId=" + first.calculation.id,
        ),
        previous: await request(
          base,
          actor,
          path + "/items?calculationId=" + first.prior!.id,
        ),
        foreignRevision: await request(
          base,
          actor,
          path + "/items?calculationId=" + foreign.calculation.id,
        ),
        foreignItem: await request(
          base,
          actor,
          path + "/items/" + foreign.items[0]!.id,
        ),
        invalid: await request(base, actor, path + "/items?page=0"),
        draft: await request(base, actor, payroll + "/runs/" + draft.run.id),
        summary: await request(base, actor, path),
      })
    }
    assert.deepEqual(await domainState(prisma), before)
    for (const row of observations) {
      await windowIds(row.approved, [foreign.run.id, first.run.id], 2)
      const current = await json<
        PageOf<{ id: string }> & { calculationId: string }
      >(row.current)
      assert.deepEqual(
        [current.calculationId, current.total, current.rows.map((x) => x.id)],
        [first.calculation.id, 2, [first.items[1]!.id, first.items[0]!.id]],
      )
      const previous = await json<
        PageOf<{ id: string }> & { calculationId: string }
      >(row.previous)
      assert.deepEqual(
        [
          previous.calculationId,
          previous.total,
          previous.rows.map((x) => x.id),
        ],
        [first.prior!.id, 1, [first.prior!.id + "-item"]],
      )
      await error(
        row.foreignRevision,
        404,
        "Payroll calculation revision not found",
      )
      await error(row.foreignItem, 404, "Payroll run item not found")
      await error(row.invalid, 400, "Invalid payroll item filters")
      assert.equal((await json<{ status: string }>(row.draft)).status, "DRAFT")
      const summary = (
        await json<{ latestCalculation: Record<string, unknown> }>(row.summary)
      ).latestCalculation
      assert.deepEqual(
        [
          summary.id,
          summary.payslipGeneratedCount,
          summary.payslipPublishedCount,
        ],
        [first.calculation.id, 1, 0],
      )
    }
  },
)

test(
  "PG-036-F007-A001-T028 scopes administrative request filters, messages and activity",
  options,
  async (t) => {
    const { prisma, base } = await pg036App(t)
    const admin = await account(prisma, "request-list")
    const reader = await account(prisma, "request-reader", "SUPERADMIN")
    // Concerns come from staff; Admins cannot answer concerns they raised.
    const owner = await account(prisma, "request-owner", "STAFF")
    const run = await seedRun(
      prisma,
      admin.user.id,
      admin.user.id,
      "request list",
      [
        { snapshot: "Concern A", amount: "1.00" },
        { snapshot: "Concern B", amount: "2.00" },
      ],
    )
    const slip = await seedSlip(
      prisma,
      run.items[0]!.id,
      admin.user.id,
      "request-reference",
      true,
    )
    const seeded = []
    for (let i = 0; i < 12; ++i) {
      seeded.push(
        await seedConcern(
          prisma,
          run.items[i % 2]!.employeeId,
          owner.user.id,
          "window-" + String(i).padStart(2, "0"),
          {
            type: i === 0 ? "PAYROLL_DISCREPANCY" : "PAYSLIP_CORRECTION",
            status: i === 1 ? "IN_REVIEW" : "OPEN",
            ...(i === 0
              ? {
                  payslipId: slip.id,
                  adminMessage: "Synthetic response marker only",
                }
              : {}),
            ...(i === 2 ? { withdrawnAt: new Date("2071-04-02") } : {}),
          },
        ),
      )
    }
    const patched = await request(
      base,
      admin,
      concernPath(seeded[0]!.id),
      "PATCH",
      { message: "Synthetic audited response" },
    )
    await json(patched)
    const before = await domainState(prisma)
    const id = seeded[0]!.id
    const descending = seeded
      .slice()
      .reverse()
      .map((x) => x.id)
    const selections: [string, string[], number, number?][] = [
      ["", descending.slice(0, 10), 12],
      ["?page=2", descending.slice(10), 12, 2],
      ["?status=IN_REVIEW", [seeded[1]!.id], 1],
      ["?type=PAYROLL_DISCREPANCY", [id], 1],
      [query(id), [id], 1],
      [query("initial window-00"), [id], 1],
      [query(slip.reference), [id], 1],
      [query("payroll discrepancy"), [id], 1],
      [query("response marker only"), [], 0],
    ]
    const observed = []
    for (const [suffix] of selections)
      observed.push(await request(base, reader, requests + suffix))
    const detail = await request(base, reader, concernPath(id))
    const bad = []
    for (const suffix of ["?page=0", "?status=bad", "?type=bad"])
      bad.push(await request(base, reader, requests + suffix))
    assert.deepEqual(await domainState(prisma), before)
    for (const [i, [, ids, total, page]] of selections.entries())
      await windowIds(observed[i]!, ids, total, page)
    const value = await json<{
      id: string
      messages: { isAdmin: boolean; body: string }[]
      activity: { changes: { activity: string } }[]
    }>(detail)
    assert.equal(value.id, id)
    assert.deepEqual(
      value.messages.map((m) => [m.isAdmin, m.body]),
      [
        [false, "Synthetic initial window-00"],
        [true, "Synthetic response marker only"],
        [true, "Synthetic audited response"],
      ],
    )
    assert.deepEqual(
      value.activity.map((a) => a.changes.activity),
      ["REQUEST_UPDATED"],
    )
    assert.doesNotMatch(
      JSON.stringify(value),
      /passwordHash|"document"|pg036-request-window-01/,
    )
    for (const [i, message] of [
      "Invalid page",
      "Invalid request status",
      "Invalid request type",
    ].entries())
      await error(bad[i]!, 400, message)
  },
)

test(
  "PG-036-F007-A004-T031 enforces administrative response validation and attribution",
  options,
  async (t) => {
    const { prisma, base } = await pg036App(t)
    const admin = await account(prisma, "response-admin")
    const reader = await account(prisma, "response-reader", "SUPERADMIN")
    // Concerns come from staff; Admins cannot answer concerns they raised.
    const owner = await account(prisma, "response-owner", "STAFF")
    const run = await seedRun(
      prisma,
      admin.user.id,
      admin.user.id,
      "response source",
    )
    const safe = await domainState(prisma)
    const fixtures = [
      {
        label: "triage",
        current: "OPEN",
        next: "IN_REVIEW",
        message: "  abcde  ",
        status: 200,
      },
      {
        label: "close-open",
        current: "OPEN",
        next: "CLOSED",
        message: "b".repeat(2000),
        status: 200,
      },
      {
        label: "resolve",
        current: "IN_REVIEW",
        next: "RESOLVED",
        message: "resolved",
        status: 200,
      },
      {
        label: "close-review",
        current: "IN_REVIEW",
        next: "CLOSED",
        message: "closed",
        status: 200,
      },
      {
        label: "reply",
        current: "OPEN",
        next: "OPEN",
        message: "still open",
        status: 200,
      },
      {
        label: "invalid-step",
        current: "OPEN",
        next: "RESOLVED",
        message: "not permitted",
        status: 409,
        error: "This request cannot move to the selected status",
      },
      {
        label: "discrepancy",
        current: "OPEN",
        next: "IN_REVIEW",
        message: "Synthetic discrepancy",
        status: 200,
      },
      {
        label: "invalid-status",
        current: "OPEN",
        next: "NOT_A_STATUS",
        message: "Invalid status",
        status: 400,
        error: "Invalid request status",
      },
      {
        label: "short",
        current: "OPEN",
        next: "OPEN",
        message: "abcd",
        status: 400,
        error: "Enter 5 to 2,000 characters",
      },
      {
        label: "long",
        current: "OPEN",
        next: "OPEN",
        message: "a".repeat(2001),
        status: 400,
        error: "Enter 5 to 2,000 characters",
      },
      {
        label: "nonstring",
        current: "OPEN",
        next: "OPEN",
        message: 42,
        status: 400,
        error: "Enter 5 to 2,000 characters",
      },
      {
        label: "terminal",
        current: "RESOLVED",
        next: "CLOSED",
        message: "terminal",
        status: 409,
        error: "This request is closed to updates",
      },
      {
        label: "withdrawn",
        current: "OPEN",
        next: "CLOSED",
        message: "withdrawn",
        status: 409,
        error: "This payroll concern was withdrawn",
      },
      {
        label: "wrong-type",
        current: "OPEN",
        next: "OPEN",
        message: "correction",
        status: 400,
        error:
          "Only a correction or discrepancy can require a financial correction",
      },
      {
        label: "wrong-flag",
        current: "OPEN",
        next: "OPEN",
        message: "wrong flag",
        status: 400,
        error: "Invalid correction flag",
      },
      {
        label: "denied",
        current: "OPEN",
        next: "OPEN",
        message: "read only",
        status: 403,
        error: "Insufficient permissions",
      },
    ] as const
    const results = []
    for (const fixture of fixtures) {
      const concern = await seedConcern(
        prisma,
        run.items[0]!.employeeId,
        owner.user.id,
        fixture.label,
        {
          status: fixture.current,
          ...(fixture.label === "wrong-type"
            ? { type: "MISSING_PAYSLIP" as const }
            : {}),
          ...(fixture.label === "discrepancy"
            ? { type: "PAYROLL_DISCREPANCY" as const }
            : {}),
          ...(fixture.label === "withdrawn"
            ? { withdrawnAt: new Date("2071-04-02") }
            : {}),
        },
      )
      const response = await request(
        base,
        fixture.label === "denied" ? reader : admin,
        concernPath(concern.id),
        "PATCH",
        {
          status: fixture.next,
          message: fixture.message,
          actorId: reader.user.id,
          ...(["triage", "discrepancy", "wrong-type"].includes(fixture.label)
            ? { needsFinancialCorrection: true }
            : {}),
          ...(fixture.label === "wrong-flag"
            ? { needsFinancialCorrection: "true" }
            : {}),
        },
      )
      const saved = await prisma.payrollEmployeeRequest.findUniqueOrThrow({
        where: { id: concern.id },
        include: { messages: true },
      })
      const audit = await prisma.workforceManagementChange.findMany({
        where: { subjectId: concern.id },
      })
      results.push({ fixture, concern, response, saved, audit })
    }
    const after = await domainState(prisma)
    assert.deepEqual(after.upstream, safe.upstream)
    assert.deepEqual(after.slips, safe.slips)
    for (const { fixture, concern, response, saved, audit } of results) {
      const { messages, ...fields } = saved
      if ("error" in fixture) {
        assert.deepEqual(fields, concern, fixture.label)
        assert.equal(messages.length, 1, fixture.label)
        assert.equal(audit.length, 0, fixture.label)
        await error(response, fixture.status, fixture.error)
        continue
      }
      const value = await json<{ id: string; status: string }>(response)
      const correction = ["triage", "discrepancy"].includes(fixture.label)
      assert.deepEqual(
        [
          value.id,
          value.status,
          fields.status,
          fields.needsFinancialCorrection,
        ],
        [concern.id, fixture.next, fixture.next, correction],
      )
      assert.equal(messages.length, 2)
      assert.deepEqual(
        messages.filter((m) => m.isAdmin).map((m) => [m.actorId, m.body]),
        [[admin.user.id, fixture.message.trim()]],
      )
      assert.equal(audit.length, 1)
      assert.equal(audit[0]!.actorAccountId, admin.user.id)
      assert.deepEqual(audit[0]!.changedFields, [
        ...(fixture.current !== fixture.next ? ["requestStatus"] : []),
        ...(correction ? ["correctionFlag"] : []),
      ])
    }
  },
)
