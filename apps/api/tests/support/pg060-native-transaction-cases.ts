import assert from "node:assert/strict"
import { randomBytes, randomUUID } from "node:crypto"
import { setTimeout as pause } from "node:timers/promises"
import { test, type TestContext } from "node:test"
import { PrismaPg } from "@prisma/adapter-pg"
import pg from "pg"
import { createApp } from "../../src/app.js"
import { disconnectPrisma, getPrisma } from "../../src/lib/db.js"
import { seedPg057 } from "./pg057-inbox.js"
import { closeServer, listen } from "./pglite-app.js"

type Adapter = Awaited<ReturnType<PrismaPg["connect"]>>
type Transaction = Awaited<ReturnType<Adapter["startTransaction"]>>

function observeTransactions(wrap: (tx: Transaction, ordinal: number) => void) {
  const original = PrismaPg.prototype.connect
  let ordinal = 0
  PrismaPg.prototype.connect = async function () {
    const adapter = await original.call(this)
    const start = adapter.startTransaction.bind(adapter)
    adapter.startTransaction = async (...args) => {
      const tx = await start(...args)
      wrap(tx, ++ordinal)
      return tx
    }
    return adapter
  }
  return () => {
    PrismaPg.prototype.connect = original
  }
}

function gate() {
  let release!: () => void
  const promise = new Promise<void>((resolve) => {
    release = resolve
  })
  return { promise, release }
}

async function bounded<T>(promise: Promise<T>, limit: number, message: string) {
  const stop = new AbortController()
  try {
    return await Promise.race([
      promise,
      pause(limit, undefined, { signal: stop.signal }).then(() => {
        throw new Error(message)
      }),
    ])
  } finally {
    stop.abort()
  }
}

async function fixture(t: TestContext) {
  const attempt = process.env.PG060_NATIVE_ATTEMPT ?? ""
  const password = process.env.PG060_NATIVE_PASSWORD ?? ""
  const port = process.env.PG060_NATIVE_PORT ?? ""
  assert.match(attempt, /^pg060-[a-f0-9]{12}$/)
  assert.match(password, /^[a-f0-9]{36}$/)
  assert.match(port, /^\d{4,5}$/)
  const url = `postgresql://pg060_owner:${password}@127.0.0.1:${port}/pg060_disposable?sslmode=disable`
  assert.ok(
    process.env.DATABASE_URL === url && process.env.DIRECT_URL === url,
    "Unverified native datasource",
  )
  assert.equal(process.env.SHADOW_DATABASE_URL, undefined)
  assert.equal(process.env.TRUST_PROXY, "127.0.0.1")
  assert.equal(process.env.SESSION_GEOLOCATION, "disabled")
  for (const key of [
    "PAYROLL_LOCAL_SIMULATOR",
    "PAYROLL_XENDIT_TEST_ENABLED",
    "WORKFLOW_LOCAL_PAYMENT_SIMULATOR",
    "WORKFLOW_XENDIT_TEST_ENABLED",
    "WORKFLOW_XENDIT_LIVE_ENABLED",
  ]) {
    assert.equal(process.env[key], "false", key)
  }
  const writer = new pg.Client({
    connectionString: url,
    connectionTimeoutMillis: 2000,
    statement_timeout: 3500,
    query_timeout: 4000,
  })
  const observer = new pg.Client({
    connectionString: url,
    connectionTimeoutMillis: 2000,
    statement_timeout: 2000,
    query_timeout: 2500,
  })
  const originalSecret = process.env.JWT_SECRET
  process.env.JWT_SECRET = randomBytes(32).toString("base64url")
  t.after(async () => {
    if (originalSecret === undefined) delete process.env.JWT_SECRET
    else process.env.JWT_SECRET = originalSecret
    await Promise.allSettled([writer.end(), observer.end()])
  })
  const ids: number[] = []
  for (const client of [writer, observer]) {
    await client.connect()
    const { rows } = await client.query<{ owned: boolean; pid: number }>(
      "SELECT current_user='pg060_owner' AND current_database()='pg060_disposable' AND shobj_description(oid,'pg_database')=$1 AND current_setting('server_version_num')::int BETWEEN 160000 AND 169999 AS owned, pg_backend_pid() AS pid FROM pg_database WHERE datname=current_database()",
      [attempt],
    )
    assert.equal(rows[0]?.owned, true)
    ids.push(rows[0].pid)
  }
  assert.notEqual(ids[0], ids[1])
  return { writer, observer, ids, attempt }
}

async function blocked(observer: pg.Client, waiting: number, blocking: number) {
  return bounded(
    (async () => {
      for (let attempt = 0; attempt < 28; attempt += 1) {
        const { rows } = await observer.query<{ blocked: boolean }>(
          "SELECT $1::int=ANY(pg_blocking_pids($2::int)) AS blocked",
          [blocking, waiting],
        )
        if (rows[0]?.blocked) return
        await pause(25)
      }
      assert.fail(`No blocker ${blocking} on backend ${waiting}`)
    })(),
    2000,
    "Native lock observation did not settle",
  )
}

function identity(query: Transaction["queryRaw"]) {
  return query({
    sql: "SELECT pg_backend_pid(), current_setting('transaction_isolation'), pg_current_xact_id()::text, pg_current_snapshot()::text",
    args: [],
    argTypes: [],
  })
}

async function protectedState(connection: pg.Client) {
  const { rows: tables } = await connection.query<{ name: string }>(
    "SELECT tablename AS name FROM pg_tables WHERE schemaname='public' ORDER BY tablename",
  )
  const sql = tables
    .map(({ name }) => {
      assert.match(name, /^\w+$/)
      const field =
        name === "Session" ? "(to_jsonb(t) - 'lastActiveAt')" : "to_jsonb(t)"
      return `SELECT '${name}' AS name, coalesce(json_agg(record ORDER BY record), '[]') AS records FROM (SELECT ${field}::text AS record FROM "${name}" t) rows`
    })
    .join(" UNION ALL ")
  const { rows } = await connection.query<{ name: string; records: string[] }>(
    sql,
  )
  return Object.fromEntries(rows.map(({ name, records }) => [name, records]))
}

const rowId = (raw: string) => (JSON.parse(raw) as { id: string }).id

test("PG-060 T028 guest sender and service locks contend on native PostgreSQL", async (t) => {
  const f = await fixture(t)
  let active:
    | {
        events: {
          ordinal: number
          tx: number
          phase: string
          operation?: string
          sql?: string
          db?: unknown[]
        }[]
        first?: number
        second?: number
        afterWrite: ReturnType<typeof gate>
        arrived: ReturnType<typeof gate>
        held: ReturnType<typeof gate>
        mode: "commit" | "rollback" | "service"
      }
    | undefined
  const restore = observeTransactions((tx, ordinal) => {
    const lane = active
    if (!lane) return
    const query = tx.queryRaw.bind(tx)
    tx.queryRaw = async (input) => {
      const operation = /pg_advisory_xact_lock/.test(input.sql)
        ? "sender-lock"
        : /"ServiceInquiry"/.test(input.sql) && /\bINSERT\b/.test(input.sql)
          ? "insert"
          : /"ServiceInquiry"/.test(input.sql) && /COUNT\(/i.test(input.sql)
            ? "count"
            : /"ServiceInquiry"/.test(input.sql) &&
                /"submissionKey"\s*=/.test(input.sql)
              ? "key-lookup"
              : /"ServiceInquiry"/.test(input.sql) &&
                  /"fingerprint"\s*=/.test(input.sql)
                ? "duplicate"
                : /FOR SHARE/.test(input.sql)
                  ? "service-lock"
                  : undefined
      if (!operation) return query(input)
      if (operation === "sender-lock") {
        const db = (await identity(query)).rows[0]
        assert.equal(typeof db[0], "number")
        assert.ok(!f.ids.includes(Number(db[0])))
        lane.events.push({
          ordinal: lane.events.length + 1,
          tx: ordinal,
          phase: "identity",
          db,
        })
        if (lane.first === undefined) lane.first = Number(db[0])
        else {
          lane.second = Number(db[0])
          lane.arrived.release()
        }
      }
      lane.events.push({
        ordinal: lane.events.length + 1,
        tx: ordinal,
        phase: "dispatch",
        operation,
        sql: input.sql,
      })
      const result = await query(input)
      lane.events.push({
        ordinal: lane.events.length + 1,
        tx: ordinal,
        phase: "completion",
        operation,
      })
      if (
        lane.second === undefined &&
        (lane.mode === "service"
          ? operation === "service-lock"
          : operation === "insert")
      ) {
        const observed = (await identity(query)).rows[0]
        const beginning = lane.events.find(
          (event) => event.tx === ordinal && event.phase === "identity",
        )?.db
        assert.deepEqual(observed.slice(0, 3), beginning?.slice(0, 3))
        lane.afterWrite.release()
        await bounded(lane.held.promise, 3000, "Guest producer hold timed out")
        if (lane.mode === "rollback")
          throw new Error("PG-060 synthetic post-insert rollback")
      }
      return result
    }
  })
  t.after(async () => {
    restore()
    await disconnectPrisma()
  })
  const prisma = getPrisma()
  assert.ok(prisma)
  const { server, origin } = await listen(createApp())
  t.after(() => closeServer(server))
  let source = 70
  for (const [variant, mode] of [
    ["V149", "commit"],
    ["V150", "rollback"],
    ["V151", "service"],
  ] as const) {
    await t.test(variant, async (iteration) => {
      const service = await prisma.service.create({
        data: {
          id: `pg060-guest-${mode}`,
          name: `PG060 guest ${mode}`,
          description: "Synthetic",
        },
      })
      const body = {
        website: "",
        agreed: true,
        termsAccepted: true,
        termsVersion: "1",
        fullName: "Alex Rivera",
        email: `${mode}@example.test`,
        contactNumber: "+639123456789",
        subject: "Website redesign",
        message: "Please review the website redesign.",
        submissionKey: randomUUID(),
      }
      const submit = () =>
        fetch(`${origin}/api/public/services/${service.id}/inquiries`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-forwarded-for": `192.0.2.${++source}`,
          },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(6000),
        })
      const lane: NonNullable<typeof active> = {
        events: [],
        afterWrite: gate(),
        arrived: gate(),
        held: gate(),
        mode,
      }
      const before = await protectedState(f.observer)
      active = lane
      const first = submit()
      let second: Promise<Response> | undefined
      let change: Promise<pg.QueryResult> | undefined
      try {
        await bounded(
          lane.afterWrite.promise,
          2500,
          "First guest transaction did not reach the hold",
        )
        assert.ok(lane.first)
        if (mode === "service") {
          change = f.writer.query(
            'UPDATE "Service" SET "isActive"=false WHERE id=$1',
            [service.id],
          )
          void change.catch(() => undefined)
          await blocked(f.observer, f.ids[0], lane.first)
        } else {
          second = submit()
          void second.catch(() => undefined)
          await bounded(
            lane.arrived.promise,
            1600,
            "Contender did not reach the sender lock",
          )
          assert.ok(lane.second)
          await blocked(f.observer, lane.second, lane.first)
        }
        lane.held.release()
        const response = await first
        assert.equal(response.status, mode === "rollback" ? 500 : 201)
        const winner = (await response.json()) as { inquiry?: { id: string } }
        let expected = winner.inquiry?.id
        if (second) {
          const subsequent = await second
          assert.equal(subsequent.status, mode === "commit" ? 200 : 201)
          const returned = (await subsequent.json()) as {
            inquiry: { id: string }
          }
          if (mode === "commit") assert.equal(returned.inquiry.id, expected)
          else expected = returned.inquiry.id
        }
        if (change) assert.equal((await change).rowCount, 1)
        const stored = await f.observer.query(
          'SELECT id,email,"serviceId","termsVersion" FROM "ServiceInquiry" WHERE "submissionKey"=$1',
          [body.submissionKey],
        )
        assert.deepEqual(stored.rows, [
          {
            id: expected,
            email: body.email,
            serviceId: service.id,
            termsVersion: "1",
          },
        ])
        const firstTx = lane.events.find(
          ({ phase }) => phase === "identity",
        )?.tx
        assert.deepEqual(
          lane.events
            .filter(({ phase, tx }) => phase === "completion" && tx === firstTx)
            .map(({ operation }) => operation),
          [
            "sender-lock",
            "key-lookup",
            "service-lock",
            "duplicate",
            "count",
            "insert",
          ],
        )
        const after = await protectedState(f.observer)
        after.ServiceInquiry = after.ServiceInquiry.filter(
          (row) => rowId(row) !== expected,
        )
        if (mode === "service") {
          const old = before.Service.find((row) => rowId(row) === service.id)
          const changed = after.Service.find((row) => rowId(row) === service.id)
          assert.ok(old && changed)
          assert.deepEqual(JSON.parse(changed), {
            ...(JSON.parse(old) as object),
            isActive: false,
          })
          before.Service = before.Service.filter(
            (row) => rowId(row) !== service.id,
          )
          after.Service = after.Service.filter(
            (row) => rowId(row) !== service.id,
          )
        }
        assert.deepEqual(after, before)
        iteration.diagnostic(
          JSON.stringify({
            attempt: f.attempt,
            variant,
            protectedTables: Object.keys(before),
            events: lane.events,
            blocker: lane.first,
            waiter: lane.second ?? f.ids[0],
            persisted: stored.rows,
          }),
        )
      } finally {
        lane.held.release()
        await Promise.allSettled([first, second, change])
        active = undefined
      }
    })
  }
})

test("PG-060 T029 signed-in request retains native Repeatable Read price snapshot", async (t) => {
  const f = await fixture(t)
  let active:
    | {
        rows: ReturnType<typeof gate>
        release: ReturnType<typeof gate>
        trace: unknown[]
        db?: unknown[]
      }
    | undefined
  const restore = observeTransactions((tx, ordinal) => {
    const lane = active
    if (!lane) return
    const query = tx.queryRaw.bind(tx)
    tx.queryRaw = async (input) => {
      const sql = input.sql
      const operation = /FROM "public"\."Service"\s/.test(sql)
        ? "eligibility"
        : /FROM "public"\."ServicePackage"/.test(sql)
          ? "package"
          : /INSERT INTO "public"\."ServiceRequest"/.test(sql)
            ? "request"
            : /INSERT INTO "public"\."ServiceOperationLog"/.test(sql)
              ? "audit"
              : undefined
      if (!operation) return query(input)
      lane.trace.push({
        ordinal: lane.trace.length + 1,
        tx: ordinal,
        operation,
        phase: "dispatch",
        sql,
      })
      const result = await query(input)
      lane.trace.push({
        ordinal: lane.trace.length + 1,
        tx: ordinal,
        operation,
        phase: "completion",
      })
      if (operation === "eligibility" && !lane.db) {
        lane.db = (await identity(query)).rows[0]
        lane.rows.release()
        await bounded(
          lane.release.promise,
          3000,
          "Eligibility checkpoint timeout",
        )
      } else {
        const next = (await identity(query)).rows[0]
        assert.deepEqual(next, lane.db)
      }
      return result
    }
  })
  t.after(async () => {
    restore()
    await disconnectPrisma()
  })
  const prisma = getPrisma()
  assert.ok(prisma)
  const seed = await seedPg057(prisma, "pg060-native-client")
  const pack = await prisma.servicePackage.create({
    data: {
      serviceId: seed.shared.id,
      name: "Native price package",
      description: "Synthetic",
      pricingModel: "FIXED",
      amount: "1250.50",
      isPricingPublic: true,
    },
  })
  const { server, origin } = await listen(createApp())
  t.after(() => closeServer(server))
  const submit = () =>
    fetch(`${origin}/api/client/service-requests`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${seed.owner.token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        serviceId: seed.shared.id,
        packageId: pack.id,
        preferredSpecialistId: null,
        submissionKey: randomUUID(),
        goals: "Synthetic native goal",
        requirements: "Synthetic native requirement",
        expectedTimeline: "Two weeks",
      }),
      signal: AbortSignal.timeout(6000),
    })
  const persisted = async (response: Response, amount: string) => {
    assert.equal(response.status, 201)
    const { serviceRequest } = (await response.json()) as {
      serviceRequest: { id: string; status: string }
    }
    assert.equal(serviceRequest.status, "SUBMITTED")
    const { rows } = await f.observer.query(
      'SELECT r.id,r."clientId",r."packageId",r."quotedPrice"::text AS amount,r."projectGoals",r."projectRequirements",r."expectedTimeline",l."actorId",l.event,l.id AS "auditId" FROM "ServiceRequest" r JOIN "ServiceOperationLog" l ON l."subjectId"=r.id WHERE r.id=$1',
      [serviceRequest.id],
    )
    assert.deepEqual(rows, [
      {
        id: serviceRequest.id,
        clientId: seed.owner.id,
        packageId: pack.id,
        amount,
        actorId: seed.owner.id,
        event: "REQUEST_SUBMITTED",
        auditId: rows[0].auditId,
        projectGoals: "Synthetic native goal",
        projectRequirements: "Synthetic native requirement",
        expectedTimeline: "Two weeks",
      },
    ])
    return rows[0]
  }
  for (const [variant, mode] of [
    ["V153", "ROLLBACK"],
    ["V152", "COMMIT"],
  ] as const) {
    await t.test(variant, async (iteration) => {
      const lane: NonNullable<typeof active> = {
        rows: gate(),
        release: gate(),
        trace: [],
      }
      const before = await protectedState(f.observer)
      active = lane
      const pending = submit()
      void pending.catch(() => undefined)
      let open = false
      try {
        await bounded(
          lane.rows.promise,
          2300,
          "Production eligibility statement was not observed",
        )
        assert.equal(lane.db?.[1], "repeatable read")
        assert.ok(!f.ids.includes(Number(lane.db?.[0])))
        await f.writer.query("BEGIN")
        open = true
        const identity = await f.writer.query<{ xid: string }>(
          "SELECT pg_current_xact_id()::text AS xid",
        )
        assert.notEqual(identity.rows[0]?.xid, lane.db?.[2])
        await f.writer.query(
          'UPDATE "ServicePackage" SET amount=1750.25 WHERE id=$1',
          [pack.id],
        )
        await f.writer.query(mode)
        open = false
        lane.trace.push({
          ordinal: lane.trace.length + 1,
          phase: "writer-settled",
          mode,
          writerPid: f.ids[0],
          writerXid: identity.rows[0]?.xid,
        })
        const price = mode === "COMMIT" ? "1750.25" : "1250.50"
        const check = await f.observer.query<{ price: string }>(
          'SELECT amount::text AS price FROM "ServicePackage" WHERE id=$1',
          [pack.id],
        )
        assert.equal(check.rows[0]?.price, price)
        lane.release.release()
        const held = await persisted(await pending, "1250.50")
        active = undefined
        const fresh = await persisted(await submit(), price)
        assert.equal(typeof held.auditId, "string")
        assert.equal(typeof fresh.auditId, "string")
        const after = await protectedState(f.observer)
        after.ServiceRequest = after.ServiceRequest.filter(
          (row) => ![held.id, fresh.id].includes(rowId(row)),
        )
        after.ServiceOperationLog = after.ServiceOperationLog.filter(
          (row) => ![held.auditId, fresh.auditId].includes(rowId(row)),
        )
        if (mode === "COMMIT") {
          const old = before.ServicePackage.find(
            (row) => rowId(row) === pack.id,
          )
          const changed = after.ServicePackage.find(
            (row) => rowId(row) === pack.id,
          )
          assert.ok(old && changed)
          assert.deepEqual(JSON.parse(changed), {
            ...(JSON.parse(old) as object),
            amount: 1750.25,
          })
          before.ServicePackage = before.ServicePackage.filter(
            (row) => rowId(row) !== pack.id,
          )
          after.ServicePackage = after.ServicePackage.filter(
            (row) => rowId(row) !== pack.id,
          )
        }
        assert.deepEqual(after, before)
        assert.ok(
          lane.trace.some(
            (event) =>
              (event as { operation?: string }).operation === "request",
          ),
        )
        assert.ok(
          lane.trace.some(
            (event) => (event as { operation?: string }).operation === "audit",
          ),
        )
        iteration.diagnostic(
          JSON.stringify({
            attempt: f.attempt,
            variant,
            trace: lane.trace,
            application: lane.db,
            held,
            fresh,
          }),
        )
      } finally {
        lane.release.release()
        if (open) await f.writer.query("ROLLBACK")
        await Promise.allSettled([pending])
        active = undefined
      }
    })
  }
})
