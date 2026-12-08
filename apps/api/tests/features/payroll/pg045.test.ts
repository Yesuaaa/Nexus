import assert from "node:assert/strict"
import { test, type TestContext } from "node:test"
import {
  account,
  domainState,
  error,
  generatePath,
  json,
  pg036App,
  protectedState,
  publishPath,
  request,
  seedConcern,
} from "../../support/pg036-payroll-documents.js"
import {
  actors,
  amounts,
  financialPdf,
  publishFixture,
  self,
  source,
} from "../../support/pg045-payroll.js"

type Body = Record<string, unknown>
type Slip = typeof amounts & {
  id: string
  employeeName: string
  employeeNumber: string
  lines: unknown[]
  period: unknown
}
type Concern = {
  id: string
  type: string
  status: string
  messages: { body: string }[]
}
type List = {
  total: number
  rows: { id: string }[]
  page: number
  pageSize: number
}
const valid = {
  type: "PAYROLL_DISCREPANCY",
  description: "Synthetic discrepancy",
}

async function setup(t: TestContext, label: string) {
  const { prisma, base, db } = await pg036App(t)
  const fixture = await actors(prisma, label)
  const origin = new URL(base).origin
  const call = (
    path = "",
    actor = fixture.owner,
    method = "GET",
    body?: Body,
  ) => request(origin, actor, self + path, method, body)
  return { prisma, base, db, fixture, origin, call }
}

test("PG-045-T007 admits current STAFF and ADMIN and distinguishes unlinked endpoints", async (t) => {
  const { prisma, origin, fixture, call } = await setup(t, "admission")
  const slips = "/payslips/synthetic-id"
  const concern = "/requests/synthetic-id"
  const gets = [
    "",
    "/payslips",
    slips,
    slips + "/preview",
    slips + "/download",
    "/requests",
    concern,
  ]
  for (const path of gets) {
    assert.equal((await request(origin, undefined, self + path)).status, 401)
    for (const who of [
      await account(prisma, "admission-user-" + gets.indexOf(path), "USER"),
      await account(
        prisma,
        "admission-super-" + gets.indexOf(path),
        "SUPERADMIN",
      ),
    ]) {
      assert.equal((await call(path, who)).status, 403)
    }
  }
  assert.deepEqual(await json(await call("", fixture.admin)), {
    linked: false,
    latestPayslip: null,
    recentRequests: [],
    openConcernCount: 0,
  })
  const { unlinked } = fixture
  assert.deepEqual(await json(await call("", unlinked)), {
    linked: false,
    latestPayslip: null,
    recentRequests: [],
    openConcernCount: 0,
  })
  for (const path of ["/payslips", "/requests"]) {
    assert.deepEqual(await json(await call(path, unlinked)), {
      rows: [],
      total: 0,
      page: 1,
      pageSize: 10,
    })
  }
  for (const path of [
    slips,
    slips + "/preview",
    slips + "/download",
    concern,
  ]) {
    assert.equal((await call(path, unlinked)).status, 404)
  }
  for (const [path, method, status] of [
    ["/requests", "POST", 403],
    [concern, "PATCH", 403],
    [concern, "DELETE", 403],
    [concern + "/messages", "POST", 404],
  ] as const)
    assert.equal((await call(path, unlinked, method, valid)).status, status)
  for (const variant of ["inactive", "archived", "expired", "revoked"]) {
    const actor = await account(prisma, variant, "STAFF")
    if (variant === "inactive" || variant === "archived") {
      await prisma.user.update({
        where: { id: actor.user.id },
        data:
          variant === "inactive"
            ? { isActive: false }
            : { accountDeletedAt: new Date() },
      })
    } else if (variant === "expired") {
      await prisma.session.updateMany({
        where: { userId: actor.user.id },
        data: { expiresAt: new Date(0) },
      })
    } else await prisma.session.deleteMany({ where: { userId: actor.user.id } })
    await error(await call("", actor), 401, "Invalid or expired session")
  }
  await prisma.employee.update({
    where: { id: fixture.member.id },
    data: { status: "ON_LEAVE" },
  })
  assert.equal((await json<{ linked: boolean }>(await call())).linked, true)
})

test("Admin self-service is limited to their linked employee", async (t) => {
  const { prisma, base, fixture, call } = await setup(t, "admin-self")
  const employee = await prisma.employee.create({
    data: {
      employeeId: "PG045-admin-self",
      fullName: "Synthetic admin employee",
      employmentType: "FULL_TIME",
      status: "ACTIVE",
      userId: fixture.admin.user.id,
    },
  })
  const own = await publishFixture(prisma, base, fixture, 1, true, employee.id)
  const foreign = await publishFixture(
    prisma,
    base,
    fixture,
    2,
    true,
    fixture.member.id,
  )
  const slips = await json<List>(await call("/payslips", fixture.admin))
  assert.deepEqual(
    slips.rows.map((row) => row.id),
    [own.slip.id],
  )
  assert.equal(
    (await call("/payslips/" + own.slip.id, fixture.admin)).status,
    200,
  )
  for (const suffix of ["", "/preview", "/download"]) {
    assert.equal(
      (await call("/payslips/" + foreign.slip.id + suffix, fixture.admin))
        .status,
      404,
    )
  }
  const otherConcern = await seedConcern(
    prisma,
    fixture.member.id,
    fixture.owner.user.id,
    "admin-self-foreign",
  )
  assert.equal(
    (await call("/requests/" + otherConcern.id, fixture.admin)).status,
    404,
  )
  const created = await json<Concern>(
    await call("/requests", fixture.admin, "POST", {
      ...valid,
      payslipId: own.slip.id,
      employeeId: fixture.member.id,
    }),
    201,
  )
  const saved = await prisma.payrollEmployeeRequest.findUniqueOrThrow({
    where: { id: created.id },
  })
  assert.equal(saved.employeeId, employee.id)
  assert.equal(saved.createdBy, fixture.admin.user.id)
  assert.equal(
    (await call("/requests/" + created.id, fixture.admin)).status,
    200,
  )
  assert.equal(
    (
      await call("/requests/" + created.id, fixture.admin, "PATCH", {
        ...valid,
        payslipId: own.slip.id,
      })
    ).status,
    200,
  )
  assert.equal(
    (
      await call(
        "/requests/" + created.id + "/messages",
        fixture.admin,
        "POST",
        { message: "A personal follow-up" },
      )
    ).status,
    200,
  )
  assert.equal(
    (await call("/requests/" + created.id, fixture.admin, "DELETE")).status,
    200,
  )
})

test("PG-045-T008 rejects foreign and draft targets and ignores forged authority", async (t) => {
  const { prisma, base, fixture, call } = await setup(t, "ownership")
  const own = await publishFixture(prisma, base, fixture)
  const other = await publishFixture(
    prisma,
    base,
    fixture,
    2,
    true,
    fixture.other.id,
  )
  const draft = await publishFixture(prisma, base, fixture, 3, false)
  const foreign = await seedConcern(
    prisma,
    fixture.other.id,
    fixture.foreign.user.id,
    "foreign-concern",
  )
  const before = await domainState(prisma)
  for (const id of [other.slip.id, draft.slip.id, "nonexistent-slip"]) {
    for (const suffix of ["", "/preview", "/download"])
      await error(
        await call("/payslips/" + id + suffix),
        404,
        "Payslip not found",
      )
    await error(
      await call("/requests", fixture.owner, "POST", {
        ...valid,
        payslipId: id,
      }),
      404,
      "Payslip not found",
    )
  }
  for (const id of [foreign.id, "nonexistent-request"]) {
    for (const [method, tail] of [
      ["GET", ""],
      ["PATCH", ""],
      ["DELETE", ""],
      ["POST", "/messages"],
    ]) {
      const response = await call(
        "/requests/" + id + tail,
        fixture.owner,
        method,
        method === "GET"
          ? undefined
          : { ...valid, payslipId: null, message: "Synthetic reply" },
      )
      assert.equal(
        response.status,
        404,
        method + " " + id + " " + (await response.text()),
      )
    }
  }
  assert.deepEqual(await domainState(prisma), before)
  const created = await json<Concern>(
    await call("/requests", fixture.owner, "POST", {
      ...valid,
      payslipId: own.slip.id,
      employeeId: fixture.other.id,
      actorId: fixture.admin.user.id,
      status: "CLOSED",
      needsFinancialCorrection: true,
      role: "ADMIN",
    }),
    201,
  )
  const saved = await prisma.payrollEmployeeRequest.findUniqueOrThrow({
    where: { id: created.id },
  })
  assert.equal(saved.employeeId, fixture.member.id)
  assert.equal(saved.createdBy, fixture.owner.user.id)
  assert.equal(saved.status, "OPEN")
  assert.equal(saved.needsFinancialCorrection, false)
  for (const id of [other.slip.id, draft.slip.id, "nonexistent-slip"]) {
    await error(
      await call("/requests/" + created.id, fixture.owner, "PATCH", {
        ...valid,
        payslipId: id,
      }),
      400,
      "Select one of your published payslips",
    )
  }
  assert.deepEqual(
    await prisma.payrollEmployeeRequest.findUniqueOrThrow({
      where: { id: created.id },
    }),
    saved,
  )
})

test("PG-045-T009 calculates exact self overview visibility and open count", async (t) => {
  const { prisma, base, fixture, call } = await setup(t, "overview")
  assert.deepEqual(await json(await call()), {
    linked: true,
    latestPayslip: null,
    recentRequests: [],
    openConcernCount: 0,
  })
  const tied = await publishFixture(
    prisma,
    base,
    fixture,
    1,
    true,
    fixture.member.id,
    new Date(Date.UTC(2071, 0, 7)),
  )
  const latest = await publishFixture(prisma, base, fixture, 2)
  await publishFixture(prisma, base, fixture, 3, false)
  await publishFixture(prisma, base, fixture, 4, true, fixture.other.id)
  const expected = []
  for (const [index, status] of (
    ["OPEN", "IN_REVIEW", "RESOLVED", "CLOSED"] as const
  ).entries()) {
    const item = await prisma.payrollEmployeeRequest.create({
      data: {
        employeeId: fixture.member.id,
        createdBy: fixture.owner.user.id,
        status,
        type: "PAYROLL_DISCREPANCY",
        createdAt: new Date(Date.UTC(2071, 0, index + 1)),
        resolvedAt:
          status === "RESOLVED" || status === "CLOSED"
            ? new Date(Date.UTC(2071, 0, index + 2))
            : null,
      },
    })
    expected.unshift(item.id)
  }
  await prisma.payrollEmployeeRequest.create({
    data: {
      employeeId: fixture.other.id,
      createdBy: fixture.foreign.user.id,
      type: "PAYROLL_DISCREPANCY",
    },
  })
  await prisma.payrollEmployeeRequest.create({
    data: {
      employeeId: fixture.member.id,
      createdBy: fixture.owner.user.id,
      type: "PAYROLL_DISCREPANCY",
      status: "CLOSED",
      withdrawnAt: new Date("2072-01-02"),
      withdrawnBy: fixture.owner.user.id,
      createdAt: new Date("2072-01-01"),
    },
  })
  const body = await json<{
    latestPayslip: Slip
    recentRequests: Concern[]
    openConcernCount: number
  }>(await call())
  assert.equal(tied.period.endDate.getTime(), latest.period.endDate.getTime())
  assert.equal(
    body.latestPayslip.id,
    latest.slip.id > tied.slip.id ? latest.slip.id : tied.slip.id,
  )
  assert.deepEqual(
    body.recentRequests.map(({ id }) => id),
    expected.slice(0, 3),
  )
  assert.equal(body.openConcernCount, 2)
})

test("PG-045-T010 preserves exact staff pagination and ignores unsupported slip selectors", async (t) => {
  const { prisma, base, fixture, call } = await setup(t, "paging")
  const slips = []
  const concerns = []
  for (let index = 1; index <= 11; index++) {
    slips.unshift((await publishFixture(prisma, base, fixture, index)).slip.id)
    const id = "pg045-concern-" + String(index).padStart(2, "0")
    await prisma.payrollEmployeeRequest.create({
      data: {
        id,
        employeeId: fixture.member.id,
        createdBy: fixture.owner.user.id,
        type: "PAYROLL_DISCREPANCY",
        createdAt: new Date("2071-01-01"),
      },
    })
    concerns.unshift(id)
  }
  await publishFixture(prisma, base, fixture, 12, false)
  await publishFixture(prisma, base, fixture, 13, true, fixture.other.id)
  for (const employee of [fixture.member, fixture.other]) {
    const own = employee.id === fixture.member.id
    await prisma.payrollEmployeeRequest.create({
      data: {
        employeeId: employee.id,
        createdBy: own ? fixture.owner.user.id : fixture.foreign.user.id,
        type: "PAYROLL_DISCREPANCY",
        ...(own
          ? ({
              status: "CLOSED",
              withdrawnAt: new Date(),
              withdrawnBy: fixture.owner.user.id,
            } as const)
          : {}),
      },
    })
  }
  for (const [path, ids] of [
    ["/payslips", slips],
    ["/requests", concerns],
  ] as const) {
    for (const [page, expected] of [
      ["01", ids.slice(0, 10)],
      ["2", ids.slice(10)],
      ["3", []],
      ["100000", []],
    ] as const) {
      const result = await json<List>(await call(`${path}?page=${page}`))
      assert.deepEqual(
        { ...result, rows: result.rows.map(({ id }) => id) },
        { rows: expected, total: 11, page: Number(page), pageSize: 10 },
      )
    }
    for (const invalid of ["0", "100001", "1.5", "", "1&page=2"])
      await error(await call(`${path}?page=${invalid}`), 400, "Invalid page")
  }
  assert.deepEqual(
    await json(await call("/payslips?status=generated&search=unmatched")),
    await json(await call("/payslips")),
  )
})

test("PG-045-T011 searches only authorized concern fields and matches literal wildcards", async (t) => {
  const { prisma, base, fixture, call } = await setup(t, "search")
  const slip = (await publishFixture(prisma, base, fixture)).slip
  const needle = "synthetic%_\\needle"
  const mine = await prisma.payrollEmployeeRequest.create({
    data: {
      employeeId: fixture.member.id,
      createdBy: fixture.owner.user.id,
      type: "PAYROLL_DISCREPANCY",
      payslipId: slip.id,
      status: "IN_REVIEW",
      messages: {
        create: [
          { actorId: fixture.owner.user.id, isAdmin: false, body: needle },
          {
            actorId: fixture.admin.user.id,
            isAdmin: true,
            body: "ADMIN-ONLY-MARKER",
          },
        ],
      },
    },
  })
  await seedConcern(
    prisma,
    fixture.other.id,
    fixture.foreign.user.id,
    "FOREIGN-MARKER",
  )
  const longMarker = "z".repeat(100)
  await prisma.payrollRequestMessage.create({
    data: {
      requestId: mine.id,
      actorId: fixture.owner.user.id,
      isAdmin: false,
      body: longMarker,
    },
  })
  await prisma.payrollEmployeeRequest.create({
    data: {
      employeeId: fixture.member.id,
      createdBy: fixture.owner.user.id,
      type: "PAYROLL_DISCREPANCY",
      status: "CLOSED",
      withdrawnAt: new Date(),
      withdrawnBy: fixture.owner.user.id,
      messages: {
        create: {
          actorId: fixture.owner.user.id,
          isAdmin: false,
          body: "WITHDRAWN-MARKER",
        },
      },
    },
  })
  const find = async (search: string, tail = "") =>
    (
      await json<List>(
        await call("/requests?search=" + encodeURIComponent(search) + tail),
      )
    ).rows.map(({ id }) => id)
  for (const value of [
    mine.id,
    slip.reference,
    needle,
    "  " + needle.toUpperCase() + "  ",
    "payroll discrepancy",
    "in review",
  ]) {
    assert.deepEqual(await find(value), [mine.id])
  }
  for (const value of [
    "ADMIN-ONLY-MARKER",
    "FOREIGN-MARKER",
    "WITHDRAWN-MARKER",
    "%_unmatched",
    "x".repeat(101),
  ]) {
    assert.deepEqual(await find(value), [])
  }
  assert.deepEqual(
    await find(needle, "&type=PAYROLL_DISCREPANCY&status=IN_REVIEW"),
    [mine.id],
  )
  assert.deepEqual(await find(needle, "&status=OPEN"), [])
  assert.deepEqual(await find(longMarker + "unmatched"), [mine.id])
  assert.deepEqual(await find("unmatched", "&search=ignored"), [mine.id])
  await error(
    await call("/requests?status=UNKNOWN"),
    400,
    "Invalid request status",
  )
  await error(await call("/requests?type=UNKNOWN"), 400, "Invalid request type")
})

async function changeCurrentPayrollInputs(
  prisma: Awaited<ReturnType<typeof setup>>["prisma"],
  base: string,
  fixture: Awaited<ReturnType<typeof actors>>,
) {
  await prisma.employeeCompensation.create({
    data: {
      employeeId: fixture.member.id,
      createdById: fixture.admin.user.id,
      payType: "MONTHLY",
      baseRate: "9876.54",
      effectiveFrom: new Date("2072-01-01"),
      changeReason: "Synthetic current compensation",
    },
  })
  const preferencesPath = "/payroll/settings/preferences"
  const preferences = await json<Body>(
    await request(base, fixture.admin, preferencesPath),
  )
  const updated = await json<Body>(
    await request(base, fixture.admin, preferencesPath, "PUT", {
      ...preferences,
      showCompanyLogo: false,
      showEmployeeId: false,
    }),
  )
  assert.equal(updated.showCompanyLogo, false)
  assert.equal(updated.showEmployeeId, false)
}

test("PG-045-T012 projects exact immutable monetary snapshots", async (t) => {
  const { prisma, base, fixture, call } = await setup(t, "snapshot")
  const ineligible = await source(
    prisma,
    fixture,
    2,
    fixture.member.id,
    undefined,
    [
      {
        componentType: "ALLOWANCE",
        name: "PRIVATE-PG045-UNRESOLVED",
        status: "UNRESOLVED",
        amount: null,
        metadata: {},
      },
    ],
  )
  const beforeRejected = await domainState(prisma)
  await error(
    await request(base, fixture.admin, generatePath(ineligible.run.id), "POST"),
    409,
    "An approved employee result is missing its financial breakdown",
  )
  assert.deepEqual(await domainState(prisma), beforeRejected)
  const seeded = await source(
    prisma,
    fixture,
    1,
    fixture.member.id,
    undefined,
    [
      {
        componentType: "ALLOWANCE",
        name: "Zulu zero",
        status: "CALCULATED",
        amount: "0.00",
        metadata: {},
      },
    ],
  )
  assert.equal(
    (await request(base, fixture.admin, generatePath(seeded.run.id), "POST"))
      .status,
    200,
  )
  assert.deepEqual(
    await json(
      await request(base, fixture.admin, publishPath(seeded.run.id), "POST"),
    ),
    { total: 1, changed: 1 },
  )
  const slip = await prisma.payrollPayslip.findUniqueOrThrow({
    where: { itemId: seeded.item.id },
  })
  const path = "/payslips/" + slip.id
  const before = await json<Slip>(await call(path))
  assert.equal(before.employeeName, "Frozen synthetic worker")
  assert.equal(before.employeeNumber, "SYNTHETIC-045")
  assert.deepEqual(
    { gross: before.gross, deductions: before.deductions, net: before.net },
    amounts,
  )
  assert.deepEqual(before.lines, [
    { componentType: "BASE_EARNING", name: "Base", amount: "1000.25" },
    { componentType: "ALLOWANCE", name: "Allowance", amount: "50.25" },
    { componentType: "ALLOWANCE", name: "Zulu zero", amount: "0.00" },
    { componentType: "DEDUCTION", name: "Deduction", amount: "10.50" },
  ])
  for (const body of [
    (await json<{ latestPayslip: Slip }>(await call())).latestPayslip,
    (await json<{ rows: Slip[] }>(await call("/payslips"))).rows[0],
  ])
    assert.deepEqual(body, before)
  assert.deepEqual(Object.keys(before).sort(), [
    "calculationId",
    "currency",
    "deductions",
    "employeeName",
    "employeeNumber",
    "generatedAt",
    "generatedBy",
    "gross",
    "id",
    "lines",
    "net",
    "period",
    "publishedAt",
    "publishedBy",
    "reference",
    "revision",
    "runId",
  ])
  assert.deepEqual(before.period, {
    cutoffLabel: "Synthetic cutoff 1",
    startDate: "2071-01-03T00:00:00.000Z",
    endDate: "2071-01-04T00:00:00.000Z",
    configuration: { frequency: "MONTHLY" },
  })
  assert.doesNotMatch(
    JSON.stringify(before),
    /PRIVATE-PG045|compensationSnapshot|accountNumber/,
  )
  await prisma.employee.update({
    where: { id: fixture.member.id },
    data: { fullName: "Renamed synthetic worker" },
  })
  await changeCurrentPayrollInputs(prisma, base, fixture)
  assert.deepEqual(await json(await call(path)), before)
  assert.deepEqual(
    Buffer.from(
      (
        await prisma.payrollPayslip.findUniqueOrThrow({
          where: { id: slip.id },
        })
      ).document,
    ),
    Buffer.from(slip.document),
  )
})

test("PG-045-T013 validates and persists concern lifecycle without payment mutations", async (t) => {
  const { prisma, db, fixture, call } = await setup(t, "lifecycle")
  const finance = await protectedState(prisma)
  for (const description of [" x123 ", "x".repeat(2001)]) {
    await error(
      await call("/requests", fixture.owner, "POST", { ...valid, description }),
      400,
      "Enter 5 to 2,000 characters",
    )
  }
  await error(
    await call("/requests", fixture.owner, "POST", {
      ...valid,
      type: "FORGED",
    }),
    400,
    "Invalid request type",
  )
  await error(
    await call("/requests", fixture.owner, "POST", {
      ...valid,
      payslipId: "invalid / reference",
    }),
    400,
    "Invalid payslip reference",
  )
  const noOpMismatches: unknown[] = []
  for (const description of [" abcde ", "x".repeat(2000)]) {
    const created = await json<Concern>(
      await call("/requests", fixture.owner, "POST", {
        ...valid,
        description,
        employeeId: fixture.other.id,
        actorId: fixture.admin.user.id,
        status: "CLOSED",
      }),
      201,
    )
    assert.equal(created.status, "OPEN")
    assert.deepEqual(
      created.messages.map(({ body }) => body),
      [description.trim()],
    )
    const path = "/requests/" + created.id
    const before = await domainState(prisma)
    const initial = before.concerns.find(({ id }) => id === created.id)
    assert.equal(initial?.employeeId, fixture.member.id)
    assert.equal(initial?.createdBy, fixture.owner.user.id)
    assert.equal(initial?.status, "OPEN")
    assert.equal(
      before.messages.find(({ requestId }) => requestId === created.id)
        ?.actorId,
      fixture.owner.user.id,
    )
    await error(
      await call(path, fixture.owner, "PATCH", { ...valid }),
      400,
      "Include a related payslip reference or null",
    )
    await json(
      await call(path, fixture.owner, "PATCH", {
        ...valid,
        description,
        payslipId: null,
      }),
    )
    const afterNoOp = await domainState(prisma)
    try {
      assert.deepEqual(afterNoOp, before)
    } catch (failure) {
      noOpMismatches.push(failure)
      t.diagnostic(
        "No-op added audit: " +
          JSON.stringify(afterNoOp.audit.slice(before.audit.length)),
      )
    }
    await db.exec(`CREATE FUNCTION pg045_fault() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'synthetic audit fault'; END; $$;
      CREATE TRIGGER pg045_fault BEFORE INSERT ON "WorkforceManagementChange" FOR EACH ROW EXECUTE FUNCTION pg045_fault();`)
    try {
      assert.equal(
        (
          await call(path, fixture.owner, "PATCH", {
            ...valid,
            payslipId: null,
          })
        ).status,
        500,
      )
      assert.deepEqual(await domainState(prisma), afterNoOp)
    } finally {
      await db.exec(
        'DROP TRIGGER pg045_fault ON "WorkforceManagementChange"; DROP FUNCTION pg045_fault();',
      )
    }
    await json(
      await call(path + "/messages", fixture.owner, "POST", {
        message: "Synthetic reply",
      }),
    )
    const edited = await json<Concern>(
      await call(path, fixture.owner, "PATCH", { ...valid, payslipId: null }),
    )
    assert.deepEqual(
      edited.messages.map(({ body }) => body),
      [valid.description, "Synthetic reply"],
    )
    const withdrawn = await json<Concern>(
      await call(path, fixture.owner, "DELETE"),
    )
    assert.equal(withdrawn.status, "CLOSED")
    const independent = await prisma.payrollEmployeeRequest.findUniqueOrThrow({
      where: { id: created.id },
    })
    assert.ok(independent.withdrawnAt)
    assert.equal(independent.withdrawnBy, fixture.owner.user.id)
    const afterWithdrawal = await domainState(prisma)
    assert.equal((await call(path)).status, 404)
    await error(
      await call(path, fixture.owner, "PATCH", { ...valid, payslipId: null }),
      409,
      "Only open payroll concerns can be edited",
    )
    await error(
      await call(path, fixture.owner, "DELETE"),
      409,
      "Only open payroll concerns can be deleted",
    )
    assert.equal(
      (
        await call(path + "/messages", fixture.owner, "POST", {
          message: "Synthetic retry",
        })
      ).status,
      409,
    )
    assert.deepEqual(await domainState(prisma), afterWithdrawal)
  }
  assert.deepEqual(await protectedState(prisma), finance)
  assert.equal(
    noOpMismatches.length,
    0,
    "A null-to-null no-op must preserve domain history",
  )
})

test("PG-045-T014 read and denied operations preserve domain except permitted session activity", async (t) => {
  const { prisma, base, fixture, call } = await setup(t, "immutability")
  const { slip } = await publishFixture(prisma, base, fixture)
  const domain = await domainState(prisma)
  const finance = await protectedState(prisma)
  const where = { userId: fixture.owner.user.id }
  const fresh = new Date(Date.now() - 1000)
  await prisma.session.updateMany({ where, data: { lastActiveAt: fresh } })
  const baseline = await prisma.session.findFirstOrThrow({ where })
  for (const path of [
    "",
    "/payslips",
    "/requests",
    "/payslips/" + slip.id,
    "/payslips/" + slip.id + "/preview",
    "/payslips/" + slip.id + "/download",
  ])
    assert.equal((await call(path)).status, 200)
  assert.deepEqual(await prisma.session.findFirstOrThrow({ where }), baseline)
  await prisma.session.updateMany({
    where,
    data: { lastActiveAt: new Date(Date.now() - 360_000) },
  })
  assert.equal((await call()).status, 200)
  const touched = await prisma.session.findFirstOrThrow({ where })
  assert.ok(touched.lastActiveAt && touched.lastActiveAt > fresh)
  assert.deepEqual({ ...touched, lastActiveAt: fresh }, baseline)
  assert.equal(
    (await call("/payslips/" + slip.id + "/download", fixture.foreign)).status,
    404,
  )
  assert.deepEqual(await domainState(prisma), domain)
  assert.deepEqual(await protectedState(prisma), finance)
})

test("PG-045-T015 serves only scoped exact stored PDF bytes and metadata", async (t) => {
  const { prisma, base, fixture, call } = await setup(t, "documents")
  const { slip } = await publishFixture(prisma, base, fixture)
  const { slip: draft } = await publishFixture(prisma, base, fixture, 2, false)
  for (const [operation, disposition] of [
    ["preview", "inline"],
    ["download", "attachment"],
  ]) {
    const path = "/payslips/" + slip.id + "/" + operation
    const response = await call(path)
    assert.equal(response.status, 200)
    assert.equal(response.headers.get("content-type"), "application/pdf")
    assert.equal(response.headers.get("cache-control"), "private, no-store")
    assert.equal(response.headers.get("x-content-type-options"), "nosniff")
    const dispositionValue = response.headers.get("content-disposition")
    assert.ok(
      dispositionValue === `${disposition}; filename=${slip.reference}.pdf` ||
        dispositionValue === `${disposition}; filename="${slip.reference}.pdf"`,
      "Expected exact disposition and safe reference filename",
    )
    const raw = Buffer.from(await response.arrayBuffer())
    assert.deepEqual(raw, Buffer.from(slip.document))
    financialPdf(raw)
    for (const actor of [fixture.foreign, fixture.unlinked]) {
      await error(await call(path, actor), 404, "Payslip not found")
    }
    await error(
      await call("/payslips/" + draft.id + "/" + operation),
      404,
      "Payslip not found",
    )
  }
  await changeCurrentPayrollInputs(prisma, base, fixture)
  for (const operation of ["preview", "download"]) {
    const response = await call("/payslips/" + slip.id + "/" + operation)
    assert.equal(response.status, 200)
    const bytes = Buffer.from(await response.arrayBuffer())
    assert.deepEqual(bytes, Buffer.from(slip.document))
    financialPdf(bytes)
  }
})
