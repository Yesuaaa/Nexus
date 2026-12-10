import assert from "node:assert/strict"
import { randomBytes } from "node:crypto"
import { setTimeout as delay } from "node:timers/promises"
import { test } from "node:test"
import { PrismaPg } from "@prisma/adapter-pg"
import pg from "pg"
import { createApp } from "../src/app.js"
import { disconnectPrisma } from "../src/lib/db.js"
import { closeServer, listen } from "./support/pglite-app.js"
import { mockRegistrationEmail } from "./support/registration-email.js"

test("PG-056-T021 native registration uniqueness contention", async (t) => {
  const attempt = process.env.PG056_NATIVE_ATTEMPT ?? ""
  const password = process.env.PG056_NATIVE_PASSWORD ?? ""
  const port = process.env.PG056_NATIVE_PORT ?? ""
  assert.match(attempt, /^pg056-[a-f0-9]{12}$/)
  assert.match(password, /^[a-f0-9]{36}$/)
  assert.match(port, /^\d{4,5}$/)
  const connectionString = `postgresql://pg056_owner:${password}@127.0.0.1:${port}/pg056_disposable?sslmode=disable`
  assert.ok(
    process.env.DATABASE_URL === connectionString &&
      process.env.DIRECT_URL === connectionString,
    "verified owned native URLs",
  )
  assert.equal(process.env.SHADOW_DATABASE_URL, undefined)
  assert.equal(process.env.SESSION_GEOLOCATION, "disabled")
  const registrationCodes = mockRegistrationEmail(t)
  const originalSecret = process.env.JWT_SECRET
  process.env.JWT_SECRET = randomBytes(32).toString("base64url")
  t.after(() => {
    if (originalSecret === undefined) delete process.env.JWT_SECRET
    else process.env.JWT_SECRET = originalSecret
  })
  const options = {
    connectionString,
    connectionTimeoutMillis: 3000,
    statement_timeout: 18000,
  }
  const writer = new pg.Client(options)
  const observer = new pg.Client(options)
  const connect = PrismaPg.prototype.connect
  t.after(async () => {
    PrismaPg.prototype.connect = connect
    await disconnectPrisma()
    await Promise.all([writer.end(), observer.end()])
  })
  await writer.connect()
  await observer.connect()
  const identities: number[] = []
  for (const client of [writer, observer]) {
    const {
      rows: [row],
    } = await client.query<{
      db: string
      owner: string
      pid: number
      version: number
    }>(
      "SELECT current_database() db,current_user owner,pg_backend_pid() pid,current_setting('server_version_num')::int version",
    )
    assert.equal(row.db, "pg056_disposable")
    assert.equal(row.owner, "pg056_owner")
    assert.ok(row.version >= 160000 && row.version < 170000)
    identities.push(row.pid)
  }
  assert.notEqual(identities[0], identities[1])
  const ownership = await observer.query<{ comment: string }>(
    "SELECT shobj_description(oid,'pg_database') AS comment FROM pg_database WHERE datname=current_database()",
  )
  assert.equal(ownership.rows[0].comment, attempt)

  type QueryEvent = {
    kind: string
    phase: string
    ordinal: number
    empty?: boolean
    failed?: boolean
  }
  const events: QueryEvent[] = []
  let ordinal = 0
  PrismaPg.prototype.connect = async function () {
    const adapter = await connect.call(this)
    const wrap =
      (query: typeof adapter.queryRaw): typeof adapter.queryRaw =>
      async (operation) => {
        const kind = /INSERT INTO .*"User"/i.test(operation.sql)
          ? "user-insert"
          : /SELECT .*FROM .*"User".*"email"/is.test(operation.sql)
            ? "email-precheck"
            : null
        if (!kind) return query(operation)
        events.push({ kind, phase: "dispatch", ordinal: ++ordinal })
        try {
          const result = await query(operation)
          events.push({
            kind,
            phase: "completion",
            ordinal: ++ordinal,
            empty: result.rows.length === 0,
          })
          return result
        } catch (error) {
          events.push({
            kind,
            phase: "completion",
            ordinal: ++ordinal,
            failed: true,
          })
          throw error
        }
      }
    adapter.queryRaw = wrap(adapter.queryRaw.bind(adapter))
    const start = adapter.startTransaction.bind(adapter)
    adapter.startTransaction = async (...args) => {
      const transaction = await start(...args)
      transaction.queryRaw = wrap(transaction.queryRaw.bind(transaction))
      return transaction
    }
    return adapter
  }
  const snapshot = async () => {
    const { rows } = await observer.query<{ tablename: string }>(
      "SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename",
    )
    const state: Record<string, string[]> = {}
    for (const { tablename } of rows) {
      assert.match(tablename, /^\w+$/)
      const result = await observer.query<{ row: string }>(
        `SELECT to_jsonb(t)::text AS row FROM "${tablename}" t ORDER BY 1`,
      )
      state[tablename] = result.rows.map(({ row }) => row)
    }
    return state
  }
  const { server, origin } = await listen(createApp())
  t.after(() => closeServer(server))
  for (const [variant, finish] of [
    ["V086", "COMMIT"],
    ["V087", "ROLLBACK"],
  ] as const) {
    await t.test(`${variant} ${finish} A083–A087`, async () => {
      events.length = 0
      const before = await snapshot()
      const email = `native-${variant.toLowerCase()}@example.com`
      const expectedWriter = `writer-${variant.toLowerCase()}`
      const registration = {
        email: finish === "COMMIT" ? email : ` ${email.toUpperCase()} `,
        fullName: "QA Native",
        contactNumber: "09123456789",
        password: `Strong1!${randomBytes(18).toString("hex")}`,
      }
      const postRegistration = (body: unknown) =>
        fetch(`${origin}/api/auth/register`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        })
      const requested = await postRegistration(registration)
      assert.equal(requested.status, 202)
      const { challengeId } = (await requested.json()) as {
        challengeId: string
      }
      const verificationCode = registrationCodes.get(email)
      assert.ok(verificationCode)
      events.length = 0
      await writer.query("BEGIN")
      let operation: Promise<Response> | undefined
      try {
        await writer.query(
          'INSERT INTO "User" (id,email,"passwordHash","updatedAt") VALUES ($1,$2,$3,now())',
          [expectedWriter, email, "synthetic-unused"],
        )
        const xid = await writer.query<{ xid: string; isolation: string }>(
          "SELECT pg_current_xact_id()::text xid,current_setting('transaction_isolation') isolation",
        )
        assert.equal(xid.rows[0].isolation, "read committed")
        operation = postRegistration({
          ...registration,
          challengeId,
          verificationCode,
        })
        type Blocked = { pid: number; wait_event: string; backend_xid: string }
        let blocked: Blocked | undefined
        for (let probe = 0; probe < 80; probe++) {
          const result = await observer.query<Blocked>(
            "SELECT pid,wait_event,backend_xid::text FROM pg_stat_activity WHERE $1 = ANY(pg_blocking_pids(pid)) AND query LIKE 'INSERT INTO %'",
            [identities[0]],
          )
          blocked = result.rows[0]
          if (blocked) break
          await delay(100)
        }
        assert.ok(blocked, "production INSERT waits on the writer")
        assert.equal(blocked.wait_event, "transactionid")
        assert.notEqual(blocked.pid, identities[0])
        assert.notEqual(blocked.pid, identities[1])
        t.diagnostic(
          JSON.stringify({ variant, phase: "held", blocked, events }),
        )
        const precheck = events.find(
          ({ kind, phase }) =>
            kind === "email-precheck" && phase === "completion",
        )
        const insert = events.find(
          ({ kind, phase }) => kind === "user-insert" && phase === "dispatch",
        )
        assert.ok(
          precheck?.empty && insert && precheck.ordinal < insert.ordinal,
        )
        assert.ok(
          !events.some(
            ({ kind, phase }) =>
              kind === "user-insert" && phase === "completion",
          ),
        )
        await writer.query(finish)
        const response = await operation
        assert.equal(response.status, finish === "COMMIT" ? 409 : 201)
        const complete = events.find(
          ({ kind, phase }) => kind === "user-insert" && phase === "completion",
        )
        assert.ok(complete && complete.ordinal > insert.ordinal)
        if (finish === "COMMIT")
          assert.equal(
            ((await response.json()) as { error: string }).error,
            "Email is already registered",
          )
        const user = await observer.query<{ id: string; role: string }>(
          'SELECT id,role FROM "User" WHERE email=$1',
          [email],
        )
        assert.equal(user.rowCount, 1)
        assert.equal(user.rows[0].role, "USER")
        const persisted = await observer.query<{
          sessions: number
          refreshes: number
        }>(
          'SELECT count(DISTINCT s.id)::int sessions,count(r.id)::int refreshes FROM "Session" s LEFT JOIN "RefreshToken" r ON r."sessionId"=s.id WHERE s."userId"=$1',
          [user.rows[0].id],
        )
        assert.equal(user.rows[0].id === expectedWriter, finish === "COMMIT")
        const count = finish === "COMMIT" ? 0 : 1
        assert.deepEqual(persisted.rows[0], {
          sessions: count,
          refreshes: count,
        })
        const after = await snapshot()
        for (const [name, existing] of Object.entries(before)) {
          const expected =
            name === "User"
              ? 1
              : name === "RegistrationEmailChallenge"
                ? Number(finish === "COMMIT")
                : ["Session", "RefreshToken"].includes(name)
                  ? count
                  : 0
          assert.equal(after[name].length, existing.length + expected, name)
          assert.ok(
            existing.every((row) => after[name].includes(row)),
            `prior rows retained in ${name}`,
          )
        }
        t.diagnostic(
          JSON.stringify({
            variant,
            finish,
            writerPid: identities[0],
            observerPid: identities[1],
            writerXid: xid.rows[0].xid,
            writerIsolation: xid.rows[0].isolation,
            blocked,
            events,
            responseStatus: response.status,
            userId: user.rows[0].id,
            ...persisted.rows[0],
          }),
        )
      } finally {
        await writer.query("ROLLBACK")
        await operation?.catch(() => undefined)
      }
    })
  }
})
