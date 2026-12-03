import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { setTimeout as delay } from "node:timers/promises"
import { test, type TestContext } from "node:test"
import pg from "pg"
import { createApp } from "../../../src/app.js"
import { disconnectPrisma, getPrisma } from "../../../src/lib/db.js"
import { closeServer, listen } from "../../support/pglite-app.js"
import {
  account,
  domainState,
  json,
  request,
  requirePg036Isolation,
  seedRun,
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
  const password = process.env.PG038_NATIVE_PASSWORD ?? ""
  assert.match(password, /^[a-f0-9]{32}$/)
  const uri =
    "postgresql://pg038_owner:" +
    password +
    "@127.0.0.1:55438/pg038_disposable?sslmode=disable"
  assert.equal(
    process.env.PG038_NATIVE_OWNED === "1" &&
      process.env.DATABASE_URL === uri &&
      process.env.DIRECT_URL === uri &&
      process.env.DATABASE_POOL_MAX === "4",
    true,
    "PG-038 native requires both exact owned targets",
  )
  const address = process.env.PG038_NATIVE_ADDRESS ?? ""
  assert.match(
    address,
    /^(172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3})$/,
  )
  return { uri, address }
}

function verifyIdentity(t: TestContext, identity: Identity, address: string) {
  assert.deepEqual(
    [identity.db, identity.role, identity.address],
    ["pg038_disposable", "pg038_owner", address],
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
test(
  "PG-038-F005-A022-T022 pins reports across an independent committed local attempt",
  testOptions,
  async (t) => {
    const { prisma, first, second, reader, base } = await setup(
      t,
      "report-native",
    )
    const observer = await connect(t)
    const run = await seedRun(
      prisma,
      first.user.id,
      second.user.id,
      "report-native",
      [
        {
          snapshot: "Synthetic native worker",
          number: "PG038-NATIVE",
          amount: "0.10",
        },
      ],
    )
    const batch = await prisma.payrollDisbursementBatch.create({
      data: { calculationId: run.calculation.id, createdBy: first.user.id },
    })
    const item = await prisma.payrollDisbursementItem.create({
      data: {
        batchId: batch.id,
        payrollItemId: run.items[0]!.id,
        amount: "0.10",
        destination: {
          create: {
            kind: "TEST_BANK",
            lastFour: "0000",
            createdBy: first.user.id,
          },
        },
      },
    })
    const before = await domainState(prisma)
    const destinationBefore =
      await prisma.payrollSandboxDestination.findUniqueOrThrow({
        where: { itemId: item.id },
      })
    const entered = deferred<number>()
    const release = deferred<void>()
    const order = new Map<number, string[]>()
    const writerPids = new Set<number>()
    let held = false
    pg.Client.prototype.query = function (this: pg.Client, ...args: unknown[]) {
      const { text, pid } = queryInfo(this, args[0])
      if (/^BEGIN/i.test(text)) order.set(pid, [])
      if (/SET TRANSACTION ISOLATION LEVEL REPEATABLE READ/i.test(text))
        order.get(pid)?.push("snapshot")
      if (/^SELECT/i.test(text)) {
        for (const name of [
          "PayrollPeriod",
          "PayrollRunCalculation",
          "PayrollRunItem",
        ])
          if (text.includes('FROM "public"."' + name + '"'))
            order.get(pid)?.push(name)
        if (
          !held &&
          text.includes('FROM "public"."PayrollDisbursementItem"') &&
          order.get(pid)?.includes("snapshot")
        ) {
          held = true
          entered.resolve(pid)
          return release.promise.then(() => executeQuery.call(this, ...args))
        }
      }
      if (/^INSERT/i.test(text) && text.includes('"PayrollTransferAttempt"'))
        writerPids.add(pid)
      return executeQuery.call(this, ...args)
    } as typeof originalQuery
    const path = "/payroll/reports?category=disbursements"
    const response = request(base, reader, path)
    void response.catch(() => {})
    const key = randomUUID()
    let attemptTime: string
    try {
      const pid = await Promise.race([
        entered.promise,
        delay(5000).then(() => {
          throw Error("Production payout read did not reach the barrier")
        }),
      ])
      const queryOrder = order.get(pid)!
      assert.deepEqual(
        [...new Set(queryOrder)],
        [
          "snapshot",
          "PayrollPeriod",
          "PayrollRunCalculation",
          "PayrollRunItem",
        ],
      )
      const running = await observer.client.query<{
        datname: string
        usename: string
      }>("SELECT datname,usename FROM pg_stat_activity WHERE pid=$1", [pid])
      assert.deepEqual(running.rows, [
        { datname: "pg038_disposable", usename: "pg038_owner" },
      ])
      process.env.NODE_ENV = "development"
      process.env.PAYROLL_LOCAL_SIMULATOR = "true"
      let simulated: Response
      try {
        simulated = await request(
          base,
          first,
          "/payroll/disbursements/" +
            batch.id +
            "/items/" +
            item.id +
            "/simulate",
          "POST",
          { outcome: "FAILED", idempotencyKey: key },
        )
      } finally {
        process.env.NODE_ENV = "test"
        process.env.PAYROLL_LOCAL_SIMULATOR = "false"
      }
      const state = await observer.client.query<{
        outcome: string
        actor: string
        time: Date
      }>(
        'SELECT outcome,"createdBy" AS actor,"createdAt" AS time FROM "PayrollTransferAttempt" WHERE "itemId"=$1 AND "idempotencyKey"=$2',
        [item.id, key],
      )
      assert.deepEqual(
        state.rows.map(({ outcome, actor }) => [outcome, actor]),
        [["FAILED", first.user.id]],
      )
      attemptTime = state.rows[0]!.time.toISOString()
      assert.equal(simulated.status, 200)
      assert.equal(new Set([pid, observer.identity.pid, ...writerPids]).size, 3)
      t.diagnostic(
        JSON.stringify({
          reader: pid,
          writer: [...writerPids],
          observer: observer.identity.pid,
          queryOrder,
        }),
      )
    } finally {
      pg.Client.prototype.query = originalQuery
      release.resolve()
      await response.catch(() => {})
    }
    type View = {
      rows: { id: string; cells: string[] }[]
      total: number
      page: number
      scope: unknown
      metrics: { label: string; value: string }[]
    }
    const heldReport = await json<View>(await response)
    const fresh = await json<View>(await request(base, reader, path))
    const empty = await json<View>(
      await request(base, reader, path + "&page=2"),
    )
    const after = await domainState(prisma)
    assert.deepEqual(
      { ...after.upstream, attempts: before.upstream.attempts },
      before.upstream,
    )
    assert.deepEqual(
      after.upstream.attempts.map(
        ({ itemId, idempotencyKey, outcome, createdBy }) => [
          itemId,
          idempotencyKey,
          outcome,
          createdBy,
        ],
      ),
      [[item.id, key, "FAILED", first.user.id]],
    )
    assert.deepEqual(
      await prisma.payrollSandboxDestination.findUniqueOrThrow({
        where: { itemId: item.id },
      }),
      destinationBefore,
    )
    assert.deepEqual(
      heldReport.rows.map(({ id, cells }) => [id, ...cells]),
      [
        [
          item.id,
          "report-native",
          "PG038-NATIVE",
          "0.10",
          "Blocked",
          "None",
          "",
        ],
      ],
    )
    assert.deepEqual(
      fresh.rows.map(({ id, cells }) => [id, ...cells]),
      [
        [
          item.id,
          "report-native",
          "PG038-NATIVE",
          "0.10",
          "Failed",
          "None",
          attemptTime,
        ],
      ],
    )
    assert.deepEqual(
      [heldReport.total, fresh.total, empty.total, empty.page, empty.rows],
      [1, 1, 1, 2, []],
    )
    assert.deepEqual(
      [heldReport.scope, empty.scope],
      [fresh.scope, fresh.scope],
    )
    for (const report of [heldReport, fresh, empty])
      assert.equal(
        report.metrics.find(({ label }) => label === "Real confirmed")?.value,
        "0",
      )
    assert.equal(
      heldReport.metrics.find(({ label }) => label === "Blocked")?.value,
      "1",
    )
    assert.equal(
      fresh.metrics.find(({ label }) => label === "Failed")?.value,
      "1",
    )
    const changes = after.audit.filter(
      ({ id }) => !before.audit.some((prior) => prior.id === id),
    )
    assert.deepEqual(
      changes.map(({ actorAccountId, subjectId }) => [
        actorAccountId,
        subjectId,
      ]),
      [[first.user.id, run.run.id]],
    )
    assert.deepEqual(changes[0]?.changes, {
      activity: "DISBURSEMENT_SIMULATED",
      calculationId: run.calculation.id,
      batchId: batch.id,
    })
  },
)
