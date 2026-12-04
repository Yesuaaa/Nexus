import assert from "node:assert/strict"
import { randomBytes } from "node:crypto"
import { test, type TestContext } from "node:test"
import { PrismaPg } from "@prisma/adapter-pg"
import pg from "pg"
import { createApp } from "../../../src/app.js"
import { disconnectPrisma, getPrisma } from "../../../src/lib/db.js"
import {
  domainState,
  json,
  protectedState,
  request,
  requirePg036Isolation,
  seedConcern,
} from "../../support/pg036-payroll-documents.js"
import { closeServer, listen } from "../../support/pglite-app.js"
import {
  actors,
  amounts,
  publishFixture,
  self,
} from "../../support/pg045-payroll.js"

function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

function ownedTarget() {
  requirePg036Isolation()
  assert.equal(process.env.PG045_NATIVE_OWNED, "1")
  assert.equal(process.env.DATABASE_POOL_MAX, "4")
  assert.match(process.env.PG045_NATIVE_PASSWORD ?? "", /^[a-f0-9]{32}$/)
  assert.match(process.env.PG045_NATIVE_PORT ?? "", /^[1-9]\d{3,4}$/)
  const target =
    "postgresql://pg045_owner:" +
    process.env.PG045_NATIVE_PASSWORD +
    "@127.0.0.1:" +
    process.env.PG045_NATIVE_PORT +
    "/pg045_disposable?sslmode=disable"
  assert.ok(
    process.env.DATABASE_URL === target && process.env.DIRECT_URL === target,
    "Native targets must match the verified owned URI",
  )
  assert.equal(process.env.SHADOW_DATABASE_URL, undefined)
  return target
}

type Identity = {
  db: string
  role: string
  pid: number
  version: string
  address: string
}
type Snapshot = { pid: number; level: string; snapshot: string }

type Query = { sql: string; args: unknown[] }
type Stage = { ordinal: number; sql: string; meta: Snapshot }
type Control = {
  match: (query: Query) => boolean
  hold: (query: Query) => boolean
  stages: Stage[]
  order: string[]
  started: ReturnType<typeof deferred>
  release: ReturnType<typeof deferred>
}
function control(match: Control["match"], hold: Control["hold"]): Control {
  return {
    match,
    hold,
    stages: [],
    order: [],
    started: deferred(),
    release: deferred(),
  }
}

async function setup(t: TestContext, label: string) {
  const connectionString = ownedTarget()
  process.env.JWT_SECRET = randomBytes(32).toString("base64url")
  const options = {
    connectionString,
    connectionTimeoutMillis: 3000,
    statement_timeout: 3000,
  }
  const observer = new pg.Client(options)
  const writer = new pg.Client(options)
  await observer.connect()
  t.after(() => observer.end())
  await writer.connect()
  t.after(() => writer.end())
  const identity =
    "SELECT current_database() AS db,current_user AS role,pg_backend_pid() AS pid,current_setting('server_version') AS version,host(inet_server_addr()) AS address"
  const observed = (await observer.query<Identity>(identity)).rows[0]
  const written = (await writer.query<Identity>(identity)).rows[0]
  assert.deepEqual({ ...written, pid: observed.pid }, observed)
  assert.notEqual(written.pid, observed.pid)
  assert.equal(observed.db, "pg045_disposable")
  assert.equal(observed.role, "pg045_owner")
  assert.match(observed.version, /^16\./)
  assert.equal(observed.address, process.env.PG045_NATIVE_ADDRESS)
  let latch: Control | undefined
  let ordinal = 0
  const connect = PrismaPg.prototype.connect
  PrismaPg.prototype.connect = async function () {
    const adapter = await connect.call(this)
    const rootQuery = adapter.queryRaw.bind(adapter)
    adapter.queryRaw = async (query) => {
      const result = await rootQuery(query)
      if (
        /FROM\s+(?:"public"\.)?"Employee"(?:\s|$)/i.test(query.sql) &&
        query.sql.includes('"userId"')
      )
        latch?.order.push(query.sql)
      return result
    }
    const start = adapter.startTransaction.bind(adapter)
    adapter.startTransaction = async (...args) => {
      const tx = await start(...args)
      const id = ++ordinal
      const raw = tx.queryRaw.bind(tx)
      const execute = tx.executeRaw.bind(tx)
      const active = latch
      async function observe(query: Query) {
        if (!active?.match(query)) return
        const result = await raw({
          sql: "SELECT pg_backend_pid(), current_setting('transaction_isolation'), pg_current_snapshot()::text",
          args: [],
          argTypes: [],
        })
        const [pid, level, snapshot] = result.rows[0]
        active.order.push(/\bCOUNT\s*\(/i.test(query.sql) ? "count" : "rows")
        active.stages.push({
          ordinal: id,
          sql: query.sql,
          meta: {
            pid: Number(pid),
            level: String(level),
            snapshot: String(snapshot),
          },
        })
        if (active.hold(query)) {
          active.started.resolve()
          const timeout = AbortSignal.timeout(3000)
          await Promise.race([
            active.release.promise,
            new Promise<never>((_resolve, reject) => {
              timeout.addEventListener("abort", () => reject(timeout.reason), {
                once: true,
              })
            }),
          ])
        }
      }
      tx.queryRaw = async (query) => {
        const result = await raw(query)
        await observe(query)
        return result
      }
      tx.executeRaw = async (query) => {
        const result = await execute(query)
        await observe(query)
        return result
      }
      return tx
    }
    return adapter
  }
  t.after(async () => {
    PrismaPg.prototype.connect = connect
    await disconnectPrisma()
  })
  const prisma = getPrisma()!
  const { server, origin } = await listen(createApp())
  t.after(() => closeServer(server))
  const fixture = await actors(prisma, label)
  return {
    prisma,
    origin,
    fixture,
    observer,
    writer,
    observed,
    written,
    arm: (next?: Control) => {
      latch = next
    },
  }
}

test(
  "PG-045-T027 production staff list snapshots survive publication commit and rollback",
  { timeout: 90000 },
  async (t) => {
    const {
      prisma,
      origin,
      fixture,
      observer,
      writer,
      observed,
      written,
      arm,
    } = await setup(t, "native-list")
    const baseline = []
    for (let index = 1; index <= 10; index++)
      baseline.unshift(
        (await publishFixture(prisma, origin + "/api", fixture, index)).slip.id,
      )
    const pending = (
      await publishFixture(prisma, origin + "/api", fixture, 11, false)
    ).slip
    await publishFixture(
      prisma,
      origin + "/api",
      fixture,
      12,
      true,
      fixture.other.id,
    )
    const finance = await protectedState(prisma)
    const get = async (page = 1) =>
      json<{
        total: number
        rows: { id: string; gross: string; deductions: string; net: string }[]
      }>(await request(origin, fixture.owner, self + "/payslips?page=" + page))
    async function check(
      value: Awaited<ReturnType<typeof get>>,
      count: number,
      ids: string[],
    ) {
      assert.equal(value.total, count)
      assert.deepEqual(
        value.rows.map(({ id }) => id),
        ids,
      )
      for (const { gross, deductions, net } of value.rows)
        assert.deepEqual({ gross, deductions, net }, amounts)
    }
    await check(await get(), 10, baseline)
    for (const commit of [false, true]) {
      const slipQuery = (q: Query) => q.sql.includes('"PayrollPayslip"')
      const gate = control(slipQuery, (q) => !/\bCOUNT\s*\(/i.test(q.sql))
      arm(gate)
      const read = get()
      try {
        await Promise.race([
          gate.started.promise,
          read.then(() => {
            throw new Error("No observed production row hold")
          }),
        ])
        arm()
        await writer.query("BEGIN")
        try {
          const update = await writer.query(
            'UPDATE "PayrollPayslip" SET "publishedAt"=now(),"publishedBy"=$2 WHERE id=$1',
            [pending.id, fixture.admin.user.id],
          )
          assert.equal(update.rowCount, 1)
          await writer.query(commit ? "COMMIT" : "ROLLBACK")
        } catch (error) {
          await writer.query("ROLLBACK")
          throw error
        }
        const data = (
          await observer.query(
            'SELECT "publishedAt","publishedBy",document FROM "PayrollPayslip" WHERE id=$1',
            [pending.id],
          )
        ).rows[0]
        assert.equal(data.publishedBy, commit ? fixture.admin.user.id : null)
        assert.equal(data.publishedAt !== null, commit)
        assert.deepEqual(data.document, Buffer.from(pending.document))
      } finally {
        arm()
        gate.release.resolve()
        await read.catch(() => undefined)
      }
      await check(await read, 10, baseline)
      assert.deepEqual(
        gate.stages.map((stage) =>
          /\bCOUNT\s*\(/i.test(stage.sql) ? "count" : "rows",
        ),
        ["rows", "count"],
      )
      assert.deepEqual(gate.order.slice(-2), ["rows", "count"])
      const outsideLookups = gate.order.slice(0, -2)
      assert.ok(
        outsideLookups.some((sql) =>
          /^SELECT\s+(?:"public"\.)?"Employee"\."id"\s+FROM\s+(?:"public"\.)?"Employee"/i.test(
            sql,
          ),
        ),
      )
      t.diagnostic(
        JSON.stringify({ outsideLookups, batchOrder: gate.order.slice(-2) }),
      )
      const [first, last] = gate.stages
      assert.equal(first.ordinal, last.ordinal)
      assert.deepEqual(first.meta, last.meta)
      assert.equal(first.meta.level, "repeatable read")
      assert.notEqual(first.meta.pid, observed.pid)
      assert.notEqual(first.meta.pid, written.pid)
      await check(
        await get(),
        commit ? 11 : 10,
        commit ? [pending.id, ...baseline.slice(0, 9)] : baseline,
      )
      await check(
        await get(2),
        commit ? 11 : 10,
        commit ? baseline.slice(9) : [],
      )
      assert.deepEqual(await protectedState(prisma), finance)
      t.diagnostic(
        JSON.stringify({
          commit,
          transaction: first.ordinal,
          meta: first.meta,
          writer: written.pid,
          observer: observed.pid,
          heldTotal: 10,
          freshTotal: commit ? 11 : 10,
        }),
      )
    }
  },
)

test(
  "PG-045-T028 observes real advisory contention in both directions and rolls audit faults back",
  { timeout: 90000 },
  async (t) => {
    const { prisma, origin, fixture, observer, writer, arm } = await setup(
      t,
      "native-lock",
    )
    const finance = await protectedState(prisma)
    for (const lane of [
      "review-before-edit",
      "review-before-withdraw",
      "withdraw-before-review",
    ] as const) {
      const staffFirst = lane === "withdraw-before-review"
      const concern = await seedConcern(
        prisma,
        fixture.member.id,
        fixture.owner.user.id,
        lane,
      )
      const staffPath = self + "/requests/" + concern.id
      const adminPath = "/api/payroll/requests/" + concern.id
      const admin = () =>
        request(origin, fixture.admin, adminPath, "PATCH", {
          status: "IN_REVIEW",
          message: "Synthetic review",
        })
      const staff = () =>
        lane !== "review-before-edit"
          ? request(origin, fixture.owner, staffPath, "DELETE")
          : request(origin, fixture.owner, staffPath, "PATCH", {
              type: "PAYROLL_DISCREPANCY",
              description: "Blocked synthetic edit",
              payslipId: null,
            })
      const gate = control(
        (q) =>
          q.sql.includes("pg_advisory_xact_lock(848226, hashtext(") &&
          q.args.includes(concern.id),
        () => true,
      )
      const before = await domainState(prisma)
      arm(gate)
      const winner = staffFirst ? staff() : admin()
      let loser: Promise<Response> | undefined
      let waiter: number | undefined
      try {
        await Promise.race([
          gate.started.promise,
          winner.then(() => {
            throw new Error("No observable lock hold")
          }),
        ])
        arm()
        const holder = gate.stages[0].meta.pid
        loser = staffFirst ? admin() : staff()
        for (let tries = 0; tries < 50 && !waiter; tries++) {
          const result = await observer.query<{ pid: number }>(
            "SELECT pid FROM pg_stat_activity WHERE pid<>$1 AND $1=ANY(pg_blocking_pids(pid)) AND wait_event='advisory'",
            [holder],
          )
          waiter = result.rows[0]?.pid
          if (!waiter) await new Promise((resolve) => setTimeout(resolve, 15))
        }
        assert.ok(
          waiter,
          "independent observer must see genuine blocked advisory waiter",
        )
        assert.notEqual(waiter, holder)
        assert.deepEqual(await domainState(prisma), before)
      } finally {
        arm()
        gate.release.resolve()
        await Promise.allSettled([winner, loser])
      }
      assert.equal((await winner).status, 200)
      assert.equal((await loser)?.status, 409)
      const after = await domainState(prisma)
      const record = after.concerns.find(({ id }) => id === concern.id)
      assert.equal(record?.status, staffFirst ? "CLOSED" : "IN_REVIEW")
      assert.equal(
        record?.withdrawnBy,
        staffFirst ? fixture.owner.user.id : null,
      )
      assert.equal(
        after.messages.length,
        before.messages.length + (staffFirst ? 0 : 1),
      )
      assert.ok(
        !JSON.stringify(after.messages).includes("Blocked synthetic edit"),
      )
      const delta = after.audit.filter(
        ({ id }) => !before.audit.some((row) => row.id === id),
      )
      assert.equal(delta.length, 1)
      assert.equal(
        delta[0].actorAccountId,
        staffFirst ? fixture.owner.user.id : fixture.admin.user.id,
      )
      assert.equal(delta[0].subjectId, concern.id)
      assert.deepEqual(await protectedState(prisma), finance)
      t.diagnostic(
        JSON.stringify({
          lane,
          staffFirst,
          winnerTransaction: gate.stages[0].ordinal,
          holder: gate.stages[0].meta.pid,
          waiter,
        }),
      )
    }
    const fault = await seedConcern(
      prisma,
      fixture.member.id,
      fixture.owner.user.id,
      "native-fault",
    )
    const before = await domainState(prisma)
    await writer.query(`CREATE FUNCTION pg045_native_fault() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'synthetic audit fault'; END; $$;
    CREATE TRIGGER pg045_native_fault BEFORE INSERT ON "WorkforceManagementChange" FOR EACH ROW EXECUTE FUNCTION pg045_native_fault();`)
    try {
      const denied = await request(
        origin,
        fixture.owner,
        self + "/requests/" + fault.id + "/messages",
        "POST",
        { message: "Synthetic rollback reply" },
      )
      assert.equal(denied.status, 500)
      assert.deepEqual(await domainState(prisma), before)
      const exact = await observer.query(
        'SELECT count(*)::int AS count FROM "PayrollRequestMessage" WHERE "requestId"=$1 AND body=$2',
        [fault.id, "Synthetic rollback reply"],
      )
      assert.deepEqual(exact.rows, [{ count: 0 }])
    } finally {
      await writer.query(
        'DROP TRIGGER pg045_native_fault ON "WorkforceManagementChange"; DROP FUNCTION pg045_native_fault();',
      )
    }
  },
)
