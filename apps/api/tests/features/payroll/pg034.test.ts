import assert from "node:assert/strict"
import { test, type TestContext } from "node:test"
import {
  actor,
  callCompensation,
  compensationMarker,
  compensationState,
  historyPath,
  revision,
  seedVersion,
  startCompensation,
  writePath,
} from "../../support/pg034-compensation.js"

const timeout = 120_000

async function setup(t: TestContext) {
  const { prisma, base } = await startCompensation(t)
  const admin = await actor(prisma, "writer")
  const reader = await actor(prisma, "reader", "SUPERADMIN")
  const department = await prisma.department.create({
    data: { name: "Synthetic Department" },
  })
  const create = (key: string, status: "ACTIVE" | "INACTIVE" = "ACTIVE") =>
    prisma.employee.create({
      data: {
        id: "pg034-" + key,
        employeeId: "PG034-" + key,
        fullName: key,
        departmentId: department.id,
        status,
      },
    })
  return {
    prisma,
    admin,
    reader,
    department,
    create,
    read: (suffix = "", readonly = false) =>
      callCompensation(base, readonly ? reader.headers : admin.headers, suffix),
    write: (id: string, body: unknown) =>
      callCompensation(base, admin.headers, writePath(id), body),
    base,
  }
}

const error = (status: number, message: string) => ({
  status,
  json: { error: message },
})
type Version = {
  id: string
  baseRate: string
  payType: string
  effectiveFrom: string
  effectiveTo: string | null
  components: { amount: string; name: string; calculationType: string }[]
}
type Directory = {
  rows: {
    employee: { id: string }
    compensation: Version | null
    configurationStatus: string
  }[]
  total: number
  page: number
  pageSize: number
}
type Detail = {
  employee: { id: string }
  current: Version | null
  future: Version | null
}

test(
  "PG-034-F003-A003-T009 Manila effective-day projections",
  { timeout },
  async (t) => {
    t.mock.timers.enable({
      apis: ["Date"],
      now: new Date("2026-04-30T15:59:59.999Z"),
    })
    const { prisma, admin, create, read } = await setup(t)
    const rollover = await create("Rollover")
    const expired = await create("Expired")
    const future = await create("Future")
    const blank = await create("Blank")
    const add = (
      id: string,
      start: string,
      end?: string,
      kind?: "DAILY" | "HOURLY",
    ) => seedVersion(prisma, id, admin.user.id, start, end, kind)
    const ending = await add(rollover.id, "2026-04-01", "2026-04-30")
    const beginning = await add(rollover.id, "2026-05-01", undefined, "DAILY")
    await add(expired.id, "2026-01-01", "2026-01-02")
    const firstFuture = await add(
      future.id,
      "2026-05-03",
      "2026-05-31",
      "HOURLY",
    )
    await add(future.id, "2026-06-01", undefined, "HOURLY")
    const before = await compensationState(prisma)
    for (const [instant, chosen, isReader] of [
      ["2026-04-30T15:59:59.999Z", ending, false],
      ["2026-04-30T16:00:00.000Z", beginning, true],
    ] as const) {
      t.mock.timers.setTime(Date.parse(instant))
      const response = await read("", isReader)
      assert.equal(response.status, 200)
      const result = response.json as Directory
      const rows = Object.fromEntries(
        result.rows.map((row) => [row.employee.id, row]),
      )
      assert.equal(result.total, 4)
      assert.deepEqual(
        [
          rows[rollover.id]?.configurationStatus,
          rows[rollover.id]?.compensation?.id,
          rows[rollover.id]?.compensation?.baseRate,
        ],
        ["CONFIGURED", chosen.id, "72500.10"],
      )
      assert.deepEqual(
        [
          rows[expired.id]?.configurationStatus,
          rows[blank.id]?.configurationStatus,
          rows[future.id]?.configurationStatus,
          rows[future.id]?.compensation?.id,
        ],
        ["NOT_CONFIGURED", "NOT_CONFIGURED", "FUTURE_REVISION", firstFuture.id],
      )
      assert.equal(rows[expired.id]?.compensation, null)
      assert.equal(rows[blank.id]?.compensation, null)
      const detail = await read("/" + rollover.id, isReader)
      assert.equal(detail.status, 200)
      assert.equal((detail.json as Detail).current?.id, chosen.id)
      assert.equal(
        (detail.json as Detail).future?.id ?? null,
        isReader ? null : beginning.id,
      )
      const empty = await read("/" + blank.id, isReader)
      assert.equal(empty.status, 200)
      assert.deepEqual(
        [(empty.json as Detail).current, (empty.json as Detail).future],
        [null, null],
      )
      const history = await read(historyPath(rollover.id), isReader)
      assert.equal(history.status, 200)
      assert.deepEqual(
        (history.json as { rows: Version[] }).rows.map(({ id }) => id),
        [beginning.id, ending.id],
      )
      const filtered = await read(
        "?status=CONFIGURED&payType=" + chosen.payType,
        isReader,
      )
      assert.equal(filtered.status, 200)
      assert.deepEqual(
        (filtered.json as Directory).rows.map(({ employee }) => employee.id),
        [rollover.id],
      )
    }
    assert.deepEqual(await compensationState(prisma), before)
  },
)

test(
  "PG-034-F004-A001-T010 recognized filter and pagination validation",
  { timeout },
  async (t) => {
    const { prisma, create, read, department } = await setup(t)
    const employee = await create("Filter Employee")
    const before = await compensationState(prisma)
    const denied = [
      "page=0",
      "page=100001",
      "page=1.5",
      "page=%2B1",
      "page=1&page=2",
      "search=a&search=b",
      "status=NO",
      "status=CONFIGURED&status=NOT_CONFIGURED",
      "payType=YEARLY",
      "payType=DAILY&payType=MONTHLY",
      "departmentId=bad%20id",
      "departmentId=one&departmentId=two",
      "search=" + "a".repeat(101),
    ]
    const results = []
    for (const filters of denied)
      results.push([filters, await read("?" + filters)] as const)
    const accepted = await read("?departmentId=" + department.id)
    const absent = await read("?departmentId=synthetic-missing")
    const exactMax = await read("?search=" + "a".repeat(100))
    const after = await compensationState(prisma)
    assert.deepEqual(after, before)
    for (const [query, response] of results)
      assert.deepEqual(
        response,
        error(400, "Invalid compensation filters"),
        query,
      )
    assert.equal(exactMax.status, 200)
    assert.equal(accepted.status, 200)
    assert.deepEqual(
      (accepted.json as Directory).rows.map(({ employee }) => employee.id),
      [employee.id],
    )
    assert.deepEqual(absent, {
      status: 200,
      json: { rows: [], page: 1, pageSize: 10, total: 0 },
    })
  },
)

function keys(value: object, expected: string) {
  assert.deepEqual(Object.keys(value).sort(), expected.split(" ").sort())
}
function projection(value: Version) {
  keys(
    value,
    "id payType baseRate currency effectiveFrom effectiveTo changeReason createdAt components",
  )
  for (const component of value.components)
    keys(component, "id type name amount calculationType")
}

test(
  "PG-034-F004-A002-T011 projections and employee parent scope",
  { timeout },
  async (t) => {
    const { prisma, admin, base, create, read } = await setup(t)
    const initial = await create("Projection-A")
    const employee = await prisma.employee.update({
      where: { id: initial.id },
      data: { fullName: compensationMarker },
    })
    const otherEmployee = await create("Projection-B", "INACTIVE")
    const sibling = await prisma.employee.update({
      where: { id: otherEmployee.id },
      data: { fullName: "Sibling secret marker" },
    })
    const own = await seedVersion(
      prisma,
      employee.id,
      admin.user.id,
      "2020-01-01",
    )
    const other = await seedVersion(
      prisma,
      sibling.id,
      admin.user.id,
      "2021-01-01",
    )
    const before = await compensationState(prisma)
    for (const readonly of [false, true]) {
      const result = await read("?search=PG034-Projection-A", readonly)
      assert.equal(result.status, 200)
      const list = result.json as Directory
      keys(list, "rows total page pageSize")
      assert.equal(list.total, 1)
      const row = list.rows[0]!
      keys(row, "employee compensation configurationStatus")
      keys(
        row.employee,
        "id employeeId fullName employmentType status department",
      )
      assert.equal(row.employee.id, employee.id)
      assert.equal(
        (row.employee as { fullName?: string }).fullName,
        compensationMarker,
      )
      keys((row.employee as { department?: object }).department!, "id name")
      projection(row.compensation!)
      const detail = await read("/" + employee.id, readonly)
      const history = await read(historyPath(employee.id), readonly)
      assert.deepEqual([detail.status, history.status], [200, 200])
      const body = detail.json as Detail
      keys(body, "employee current future")
      keys(history.json as object, "rows")
      keys(
        body.employee,
        "id employeeId fullName employmentType status startDate department",
      )
      projection(body.current!)
      assert.equal(body.current?.id, own.id)
      assert.equal(body.current?.baseRate, "72500.10")
      assert.equal(body.future, null)
      assert.deepEqual((history.json as { rows: Version[] }).rows, [
        body.current,
      ])
      assert.doesNotMatch(
        JSON.stringify([list, detail.json, history.json]),
        /Sibling secret marker|passwordHash|@pg034\.example\.test/,
      )
      for (const path of ["/", "/history"]) {
        const found = await read(
          "/" + sibling.id + (path === "/" ? "" : path),
          readonly,
        )
        assert.equal(found.status, 200)
        assert.match(JSON.stringify(found.json), new RegExp(other.id))
      }
      for (const suffix of ["", "/history"]) {
        assert.deepEqual(
          await read("/bad%20id" + suffix, readonly),
          error(400, "Invalid employee reference"),
        )
        assert.deepEqual(
          await read("/synthetic-missing" + suffix, readonly),
          error(404, "Employee not found"),
        )
      }
    }
    const employeeDirectory = await fetch(base + "/employees?search=PG034", {
      headers: admin.headers,
    })
    assert.equal(employeeDirectory.status, 200)
    assert.doesNotMatch(
      await employeeDirectory.text(),
      /baseRate|72500\.10|1250\.05/,
    )
    assert.deepEqual(await compensationState(prisma), before)
  },
)

test(
  "PG-034-F007-A002-T020 strict write envelopes and validation",
  { timeout },
  async (t) => {
    const { prisma, create, write, admin } = await setup(t)
    const employee = await create("Validated")
    const sibling = await create("Untouched")
    await seedVersion(prisma, employee.id, admin.user.id, "2020-01-01")
    await seedVersion(prisma, sibling.id, admin.user.id, "2020-02-01")
    const allowed = { type: "ALLOWANCE", name: " Transport ", amount: "0" }
    const rows = Array.from({ length: 30 }, () => ({ ...allowed }))
    const { baseRate: omitted, ...missing } = revision
    assert.equal(omitted, "72500.10")
    const invalid: [unknown, string][] = [
      [missing, "Enter a complete compensation version"],
      [[], "Enter a complete compensation version"],
      [
        { ...revision, createdById: "synthetic" },
        "Enter a complete compensation version",
      ],
      [{ ...revision, payType: "WEEKLY" }, "Choose a valid pay type"],
      ...["0", "1.001", "1e3", "10000000000", 20].map(
        (baseRate): [unknown, string] => [
          { ...revision, baseRate },
          "Enter a valid positive base rate with up to two decimals",
        ],
      ),
      [{ ...revision, currency: "USD" }, "Currency must be PHP"],
      [
        { ...revision, effectiveFrom: "2099-02-29" },
        "Enter a valid effective date",
      ],
      ...["ab", " ".repeat(3), "a".repeat(501), "abc\u0000"].map(
        (changeReason): [unknown, string] => [
          { ...revision, changeReason },
          "Enter a reason between 3 and 500 characters",
        ],
      ),
      [
        { ...revision, components: [...rows, allowed] },
        "Enter up to 30 fixed compensation components",
      ],
      [
        { ...revision, components: [{ ...allowed, calculationType: "FIXED" }] },
        "Enter valid fixed compensation components",
      ],
      [
        { ...revision, components: [{ ...allowed, type: "OTHER" }] },
        "Choose a valid compensation component type",
      ],
      ...[" ", "a".repeat(81), "abc\u0000"].map((name): [unknown, string] => [
        { ...revision, components: [{ ...allowed, name }] },
        "Enter a component name up to 80 characters",
      ]),
      [
        { ...revision, components: [{ ...allowed, amount: "-0.01" }] },
        "Enter a valid nonnegative component amount",
      ],
    ]
    const before = await compensationState(prisma)
    const observed = []
    for (const [body, message] of invalid)
      observed.push({
        response: await write(employee.id, body),
        message,
        state: await compensationState(prisma),
      })
    const success = await write(employee.id, {
      ...revision,
      baseRate: "0.1",
      changeReason: ` ${"r".repeat(500)} `,
      components: rows.map((component, index) =>
        index === 29 ? { ...component, name: "N".repeat(80) } : component,
      ),
    })
    const after = await compensationState(prisma)
    for (const x of observed) {
      assert.deepEqual(x.state, before)
      assert.deepEqual(x.response, error(400, x.message))
    }
    assert.equal(success.status, 201)
    const saved = (success.json as { compensation: Version }).compensation
    assert.equal(saved.baseRate, "0.10")
    assert.equal(saved.components.length, 30)
    assert.equal(
      saved.components.filter(({ name }) => name === "Transport").length,
      29,
    )
    assert.ok(
      saved.components.every(
        ({ amount, calculationType }) =>
          amount === "0.00" && calculationType === "FIXED",
      ),
    )
    assert.equal(
      after.versions.find(({ id }) => id === saved.id)?.createdById,
      admin.user.id,
    )
    assert.deepEqual(
      after.versions.filter(({ employeeId }) => employeeId === sibling.id),
      before.versions.filter(({ employeeId }) => employeeId === sibling.id),
    )
    const minimum = await write(employee.id, {
      ...revision,
      effectiveFrom: "2099-02-02",
      changeReason: " abc ",
      components: [],
    })
    assert.equal(minimum.status, 201)
    assert.equal(
      (minimum.json as { compensation: { changeReason: string } }).compensation
        .changeReason,
      "abc",
    )
  },
)

test(
  "PG-034-F008-A001-T022 chronology, replay, target eligibility and unchanged state",
  { timeout },
  async (t) => {
    const { prisma, create, write, admin } = await setup(t)
    const active = await create("Active")
    const inactive = await create("Inactive", "INACTIVE")
    await seedVersion(
      prisma,
      active.id,
      admin.user.id,
      "2020-01-01",
      "2099-01-31",
    )
    await seedVersion(prisma, active.id, admin.user.id, revision.effectiveFrom)
    const conflict =
      "A compensation version already exists on or after this date"
    const before = await compensationState(prisma)
    const scenarios = [
      [active.id, revision, 409, conflict],
      [active.id, { ...revision, baseRate: "1.00" }, 409, conflict],
      [active.id, { ...revision, effectiveFrom: "2099-01-01" }, 409, conflict],
      [
        inactive.id,
        revision,
        409,
        "Compensation cannot be configured for an inactive employee",
      ],
      ["synthetic-missing", revision, 404, "Employee not found"],
      ["bad%20id", revision, 400, "Invalid employee reference"],
    ] as const
    const observed = []
    for (const [id, body, status, message] of scenarios)
      observed.push({
        response: await write(id, body),
        status,
        message,
        state: await compensationState(prisma),
      })
    for (const x of observed) {
      assert.deepEqual(x.state, before)
      assert.deepEqual(x.response, error(x.status, x.message))
    }
  },
)
