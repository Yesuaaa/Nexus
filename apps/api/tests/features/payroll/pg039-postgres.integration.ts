import assert from "node:assert/strict"

import { setTimeout as delay } from "node:timers/promises"
import { test, type TestContext } from "node:test"
import pg from "pg"
import type { PrismaClient } from "../../../src/generated/prisma/client.js"
import { createApp } from "../../../src/app.js"
import { disconnectPrisma, getPrisma } from "../../../src/lib/db.js"
import { closeServer, listen } from "../../support/pglite-app.js"
import { payrollRows, payrollSnapshot } from "../../support/pg033-payroll.js"
import {
  account,
  json,
  request,
  requirePg036Isolation,
} from "../../support/pg036-payroll-documents.js"

const testOptions = { timeout: 90000 }
const identitySql =
  "SELECT current_database() AS db,current_user AS role,host(inet_server_addr()) AS address,pg_backend_pid() AS pid,current_setting('server_version') AS version"
type Identity = {
  db: string
  role: string
  address: string
  pid: number
  version: string
}

function target() {
  requirePg036Isolation()
  const password = process.env.PG039_NATIVE_PASSWORD ?? ""
  assert.match(password, /^[a-f0-9]{32}$/)
  const uri =
    "postgresql://pg039_owner:" +
    password +
    "@127.0.0.1:55439/pg039_disposable?sslmode=disable"
  assert.equal(
    process.env.PG039_NATIVE_OWNED === "1" &&
      process.env.DATABASE_URL === uri &&
      process.env.DIRECT_URL === uri &&
      process.env.DATABASE_POOL_MAX === "4",
    true,
    "PG-039 native requires both exact owned targets",
  )
  const address = process.env.PG039_NATIVE_ADDRESS ?? ""
  assert.match(
    address,
    /^(172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3})$/,
  )
  return { uri, address }
}

function verifyIdentity(t: TestContext, identity: Identity, address: string) {
  assert.deepEqual(
    [identity.db, identity.role, identity.address],
    ["pg039_disposable", "pg039_owner", address],
  )
  assert.match(identity.version, /^16\./)
  t.diagnostic(JSON.stringify({ native: identity }))
}

async function connect(t: TestContext) {
  const { uri, address } = target()
  const client = new pg.Client({
    connectionString: uri,
    connectionTimeoutMillis: 3000,
    statement_timeout: 9000,
  })
  await client.connect()
  t.after(() => client.end())
  const result = await client.query<Identity>(identitySql)
  const identity = result.rows[0]!
  verifyIdentity(t, identity, address)
  return { client, identity }
}

async function setup(t: TestContext, label: string) {
  const { address } = target()
  const prisma = getPrisma()!
  t.after(disconnectPrisma)
  const [identity] = await prisma.$queryRawUnsafe<Identity[]>(identitySql)
  verifyIdentity(t, identity!, address)
  const { server, origin } = await listen(createApp())
  t.after(() => closeServer(server))
  const first = await account(prisma, label + "-first")
  const second = await account(prisma, label + "-second")
  const reader = await account(prisma, label + "-reader", "SUPERADMIN")
  return { prisma, first, second, reader, base: origin + "/api" }
}

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((finish) => {
    resolve = finish
  })
  return { promise, resolve }
}
const originalQuery = pg.Client.prototype.query
const executeQuery = originalQuery as unknown as (
  this: pg.Client,
  ...args: unknown[]
) => unknown
function queryInfo(client: pg.Client, arg: unknown) {
  const text =
    typeof arg === "string"
      ? arg
      : arg && typeof arg === "object"
        ? Reflect.get(arg, "text")
        : ""
  const pid: unknown = Reflect.get(client, "processID")
  return {
    text: typeof text === "string" ? text : "",
    pid: typeof pid === "number" ? pid : -1,
  }
}

async function configuration(
  prisma: PrismaClient,
  actor: string,
  year: number,
) {
  return prisma.payrollConfiguration.create({
    data: {
      frequency: "MONTHLY",
      createdById: actor,
      effectiveFrom: new Date(Date.UTC(year, 0, 1)),
      changeReason: "PG-039 synthetic native schedule",
    },
  })
}

async function waitUntil(
  predicate: () => boolean | Promise<boolean>,
  message: string,
) {
  const deadline = Date.now() + 7500
  while (Date.now() < deadline) {
    if (await predicate()) return
    await delay(30)
  }
  assert.fail(message)
}

test(
  "[PG-039-F006-A029-T029] same-period draft creation waits on independent backends",
  testOptions,
  async (t) => {
    const { prisma, first, second, base } = await setup(t, "draft-contention")
    const holder = await connect(t)
    const observer = await connect(t)
    const schedule = await configuration(prisma, first.user.id, 2079)
    const period = await prisma.payrollPeriod.create({
      data: {
        configurationId: schedule.id,
        createdById: first.user.id,
        startDate: new Date("2079-01-01"),
        endDate: new Date("2079-01-31"),
        cutoffLabel: "PG039 locked period",
      },
    })
    const before = await payrollSnapshot(prisma)
    await holder.client.query("BEGIN")
    await holder.client.query(
      "SELECT pg_advisory_xact_lock(848224,hashtext($1))",
      [period.id],
    )
    const calls = [first, second].map((actor) =>
      request(base, actor, "/payroll/runs", "POST", { periodId: period.id }),
    )
    const settled = Promise.allSettled(calls)
    let pids: number[] = []
    try {
      await waitUntil(async () => {
        const result = await observer.client.query<{ pid: number }>(
          "SELECT l.pid FROM pg_locks l JOIN pg_stat_activity a USING (pid) WHERE l.locktype='advisory' AND l.classid=848224 AND l.objsubid=2 AND NOT l.granted AND l.objid=(hashtext($1)::bigint & 4294967295)::oid AND a.datname=current_database() AND a.usename=current_user ORDER BY l.pid",
          [period.id],
        )
        pids = result.rows.map(({ pid }) => pid)
        return new Set(pids).size === 2
      }, "Two independent production draft waiters were not observed")
    } finally {
      await holder.client.query("ROLLBACK")
      await settled
    }
    const results = await Promise.all(
      calls.map(async (call) => {
        const response = await call
        return {
          status: response.status,
          body: (await response.json()) as Record<string, unknown>,
        }
      }),
    )
    const after = await payrollSnapshot(prisma)
    const periodAfter = await prisma.payrollPeriod.findUnique({
      where: { id: period.id },
    })
    t.diagnostic(
      JSON.stringify({ pids, statuses: results.map(({ status }) => status) }),
    )
    assert.deepEqual(periodAfter, period)
    assert.deepEqual(after.calculations, before.calculations)
    assert.deepEqual(after.items, before.items)
    assert.deepEqual(after.components, before.components)
    assert.deepEqual(after.events, before.events)
    assert.deepEqual(after.payslips, before.payslips)
    assert.deepEqual(after.batches, before.batches)
    assert.deepEqual(after.transfers, before.transfers)
    assert.deepEqual(results.map(({ status }) => status).sort(), [201, 409])
    const winner = results.findIndex(({ status }) => status === 201)
    const actor = [first, second][winner]!.user.id
    const saved = after.runs.filter(({ periodId }) => periodId === period.id)
    assert.deepEqual(
      saved.map(({ id, status, createdById, calculationCount }) => ({
        id,
        status,
        createdById,
        calculationCount,
      })),
      [
        {
          id: results[winner]!.body.id,
          status: "DRAFT",
          createdById: actor,
          calculationCount: 0,
        },
      ],
    )
    assert.deepEqual(
      after.audit
        .filter(({ subjectId }) => subjectId === saved[0]!.id)
        .map(({ action, actorAccountId }) => ({ action, actorAccountId })),
      [{ action: "PAYROLL_RUN_CREATED", actorAccountId: actor }],
    )
    assert.match(
      String(results.find(({ status }) => status === 409)?.body.error),
      /already|concurren|conflict/i,
    )
  },
)

type PageResponse = { rows: { id: string }[]; total: number }

async function checkInterleave(
  t: TestContext,
  table: "PayrollRun" | "PayrollRunItem",
  read: (page: number) => Promise<Response>,
  write: () => Promise<string>,
  originalIds: string[],
  expectedOrderAfterWrite: (id: string) => string[],
) {
  const release = deferred<void>()
  const isolationPids = new Set<number>()
  const sequence: string[] = []
  let readerPid = -1
  pg.Client.prototype.query = function (this: pg.Client, ...args: unknown[]) {
    const { text, pid } = queryInfo(this, args[0])
    if (/^SET TRANSACTION ISOLATION LEVEL REPEATABLE READ/i.test(text))
      isolationPids.add(pid)
    if (/^COMMIT\b|^ROLLBACK\b/i.test(text)) isolationPids.delete(pid)
    if (/^SELECT\b/i.test(text) && text.includes('"' + table + '"')) {
      if (/\bcount\s*\(/i.test(text) && readerPid === pid) {
        sequence.push("count held")
        return release.promise.then(async () => {
          sequence.push("count dispatched")
          return executeQuery.apply(this, args)
        })
      }
      if (
        readerPid === -1 &&
        isolationPids.has(pid) &&
        !/\bcount\s*\(/i.test(text)
      ) {
        readerPid = pid
        return Promise.resolve(executeQuery.apply(this, args)).then((data) => {
          sequence.push("rows completed")
          return data
        })
      }
    }
    return executeQuery.apply(this, args)
  } as typeof originalQuery
  const pending = read(1)
  void pending.catch(() => {})
  let held: Response
  let inserted: string
  try {
    await waitUntil(
      () => sequence.includes("count held"),
      "Actual production count did not reach barrier",
    )
    inserted = await write()
    sequence.push("independent commit observed")
  } finally {
    release.resolve()
    try {
      held = await pending
    } finally {
      pg.Client.prototype.query = originalQuery
    }
  }
  const [pinned, fresh, pageTwo] = await Promise.all([
    json<PageResponse>(held),
    read(1).then((response) => json<PageResponse>(response)),
    read(2).then((response) => json<PageResponse>(response)),
  ])
  t.diagnostic(
    JSON.stringify({
      table,
      readerPid,
      sequence,
      held: pinned.total,
      fresh: fresh.total,
    }),
  )
  const ordered = expectedOrderAfterWrite(inserted)
  assert.ok(readerPid > 0)
  assert.deepEqual(sequence, [
    "rows completed",
    "count held",
    "independent commit observed",
    "count dispatched",
  ])
  assert.deepEqual(
    { ids: pinned.rows.map(({ id }) => id), total: pinned.total },
    { ids: originalIds, total: 10 },
  )
  assert.deepEqual(
    { ids: fresh.rows.map(({ id }) => id), total: fresh.total },
    { ids: ordered.slice(0, 10), total: 11 },
  )
  assert.deepEqual(
    { ids: pageTwo.rows.map(({ id }) => id), total: pageTwo.total },
    { ids: ordered.slice(10), total: 11 },
  )
}

test(
  "[PG-039-F006-A032-T032] production run and item rows/count pin each independent commit",
  testOptions,
  async (t) => {
    const { prisma, first, second, reader, base } = await setup(
      t,
      "runs-paging",
    )
    const observer = await connect(t)
    const seed = await payrollRows(prisma, first.user.id, 2082)
    const laneFailures: unknown[] = []
    const fixtures = []
    for (let index = 1; index <= 10; index++)
      fixtures.push(
        await seed(index, { status: "DRAFT", cutoff: "PG039 paging " + index }),
      )
    const config = await configuration(prisma, first.user.id, 2083)
    const period = await prisma.payrollPeriod.create({
      data: {
        configurationId: config.id,
        createdById: first.user.id,
        cutoffLabel: "PG039 paging new",
        startDate: new Date("2083-01-01"),
        endDate: new Date("2083-01-31"),
      },
    })
    const originalIds = fixtures.map(({ id }) => id).reverse()
    await checkInterleave(
      t,
      "PayrollRun",
      (page) =>
        request(base, reader, "/payroll/runs?search=PG039+paging&page=" + page),
      async () => {
        const response = await request(base, second, "/payroll/runs", "POST", {
          periodId: period.id,
        })
        const { id } = await json<{ id: string }>(response, 201)
        const seen = await observer.client.query(
          'SELECT "periodId","createdById" FROM "PayrollRun" WHERE id=$1',
          [id],
        )
        assert.deepEqual(seen.rows, [
          { periodId: period.id, createdById: second.user.id },
        ])
        const audit = await prisma.workforceManagementChange.findMany({
          where: { subjectId: id, action: "PAYROLL_RUN_CREATED" },
        })
        assert.deepEqual(
          audit.map(({ actorAccountId }) => actorAccountId),
          [second.user.id],
        )
        return id
      },
      originalIds,
      (id) => [id, ...originalIds],
    ).catch((error: unknown) => {
      laneFailures.push(error)
    })

    const run = await seed(11, { status: "CALCULATED" })
    const original = await prisma.payrollRunItem.findUniqueOrThrow({
      where: { id: run.revision.item },
    })
    const ids: {
      id: string
      employeeId: string
      number: string
      name: string
    }[] = []
    for (let index = 1; index <= 10; index++) {
      const ordinal = String(index).padStart(2, "0")
      const employee = await prisma.employee.create({
        data: {
          employeeId: "PG039-NATIVE-" + ordinal,
          fullName: "A synthetic paging " + ordinal,
          employmentType: "FULL_TIME",
          status: "ACTIVE",
          startDate: new Date("2080-01-01"),
        },
      })
      ids.push({
        id: "pg039-native-item-" + ordinal,
        employeeId: employee.id,
        number: employee.employeeId,
        name: employee.fullName,
      })
    }
    async function addItem(fixture: (typeof ids)[number]) {
      return prisma.payrollRunItem.create({
        data: {
          id: fixture.id,
          calculationId: run.revision.id,
          employeeId: fixture.employeeId,
          employeeNumberSnapshot: fixture.number,
          employeeNameSnapshot: fixture.name,
          employmentTypeSnapshot: "FULL_TIME",
          status: "CALCULATED",
          currency: "PHP",
          grossAmount: "10",
          deductionsAmount: "0",
          netAmount: "10",
          compensationSnapshot: [],
          attendanceSnapshot: {},
          warnings: [],
          blocks: [],
        },
      })
    }
    for (const fixture of ids.slice(0, 9)) await addItem(fixture)
    const itemIds = ids
      .slice(0, 9)
      .map(({ id }) => id)
      .concat(original.id)
    await checkInterleave(
      t,
      "PayrollRunItem",
      (page) =>
        request(
          base,
          reader,
          `/payroll/runs/${run.id}/items?calculationId=${run.revision.id}&page=${page}`,
        ),
      async () => {
        const item = await addItem(ids[9]!)
        const seen = await observer.client.query(
          'SELECT "calculationId","employeeId" FROM "PayrollRunItem" WHERE id=$1',
          [item.id],
        )
        assert.deepEqual(seen.rows, [
          { calculationId: run.revision.id, employeeId: item.employeeId },
        ])
        return item.id
      },
      itemIds,
      (id) => [...itemIds.slice(0, 9), id, original.id],
    ).catch((error: unknown) => {
      laneFailures.push(error)
    })
    assert.deepEqual(
      await prisma.payrollRunItem.findUniqueOrThrow({
        where: { id: original.id },
      }),
      original,
    )
    if (laneFailures.length)
      throw new AggregateError(
        laneFailures,
        "PG-039 native pagination lane failed",
      )
  },
)
