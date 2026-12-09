import assert from "node:assert/strict"
import { randomBytes } from "node:crypto"
import { setTimeout as delay } from "node:timers/promises"
import { test } from "node:test"
import { PrismaPg } from "@prisma/adapter-pg"
import pg from "pg"
import { createApp } from "../../src/app.js"
import {
  hashPassword,
  verifyPassword,
} from "../../src/features/auth/auth.password.js"
import { issueSession } from "../../src/features/auth/auth.service.js"
import { disconnectPrisma, getPrisma } from "../../src/lib/db.js"
import { closeServer, listen } from "./pglite-app.js"

async function protectedSnapshot(observer: pg.Client) {
  const { rows } = await observer.query<{ tablename: string }>(
    "SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename",
  )
  const queries = rows.map(({ tablename }) => {
    assert.match(tablename, /^\w+$/)
    const projection =
      tablename === "User"
        ? "CASE WHEN t.id='pg062-native-a' THEN to_jsonb(t) - ARRAY['settings','passwordHash','updatedAt'] ELSE to_jsonb(t) END"
        : tablename === "Session"
          ? "to_jsonb(t) - 'lastActiveAt'"
          : "to_jsonb(t)"
    return `SELECT '${tablename}' AS name, coalesce(json_agg(record ORDER BY record), '[]') AS records FROM (SELECT (${projection})::text AS record FROM "${tablename}" t) snapshot`
  })
  return (await observer.query(`${queries.join(" UNION ALL ")} ORDER BY name`))
    .rows
}

test(
  "PG-062 native production settings and credential boundaries",
  { timeout: 45_000 },
  async (t) => {
    const {
      PG062_NATIVE_ATTEMPT: attempt = "",
      PG062_NATIVE_PORT: port = "",
      PG062_NATIVE_PASSWORD: password = "",
    } = process.env
    assert.match(attempt, /^pg062-[a-f0-9]{12}$/)
    assert.match(port, /^\d{4,5}$/)
    assert.match(password, /^[a-f0-9]{36}$/)
    const url = `postgresql://pg062_owner:${password}@127.0.0.1:${port}/pg062_disposable?sslmode=disable`
    assert.ok(
      process.env.DATABASE_URL === url && process.env.DIRECT_URL === url,
      "Unverified datasource",
    )
    for (const key of [
      "SHADOW_DATABASE_URL",
      "SHADOW_URL",
      "PGHOST",
      "PGSERVICE",
      "PGSERVICEFILE",
    ])
      assert.equal(process.env[key], undefined)
    for (const key of [
      "PAYROLL_LOCAL_SIMULATOR",
      "PAYROLL_XENDIT_TEST_ENABLED",
      "WORKFLOW_LOCAL_PAYMENT_SIMULATOR",
      "WORKFLOW_XENDIT_TEST_ENABLED",
      "WORKFLOW_XENDIT_LIVE_ENABLED",
    ])
      assert.equal(process.env[key], "false")
    assert.equal(process.env.SESSION_GEOLOCATION, "disabled")
    process.env.JWT_SECRET = randomBytes(48).toString("base64url")
    const writer = new pg.Client({
      connectionString: url,
      connectionTimeoutMillis: 2000,
      statement_timeout: 4500,
    })
    const observer = new pg.Client({
      connectionString: url,
      connectionTimeoutMillis: 2000,
      statement_timeout: 4500,
    })
    t.after(async () => {
      await Promise.allSettled([writer.end(), observer.end()])
    })
    const pids: number[] = []
    for (const client of [writer, observer]) {
      await client.connect()
      const identity = await client.query<{ owned: boolean; pid: number }>(
        "SELECT current_user='pg062_owner' AND current_database()='pg062_disposable' AND shobj_description(oid,'pg_database')=$1 AND current_setting('server_version_num')::int BETWEEN 160000 AND 169999 AS owned,pg_backend_pid() AS pid FROM pg_database WHERE datname=current_database()",
        [attempt],
      )
      assert.equal(identity.rows[0]?.owned, true)
      pids.push(identity.rows[0].pid)
    }
    assert.notEqual(pids[0], pids[1])
    const originalConnect = PrismaPg.prototype.connect
    const events: {
      phase: string
      ordinal: number
      sql: string
      pid?: number
    }[] = []
    const isolation = new Map<number, string>()
    let armed: "settings" | "passwordHash" | null = null
    let originalCredential = ""
    const credentialReads: boolean[] = []
    let gate: (() => Promise<void>) | undefined
    const label = (sql: string) => {
      if (/^\s*UPDATE\s+(?:"public"\.)?"User"/i.test(sql)) {
        if (/\bSET\s+"settings"/i.test(sql)) return "settings"
        if (/\bSET\s+"passwordHash"/i.test(sql)) return "passwordHash"
      }
      return null
    }
    const record = (phase: string, sql: string, pid?: number) =>
      events.push({
        phase,
        ordinal: events.filter((entry) => entry.phase === phase).length + 1,
        sql,
        pid,
      })
    PrismaPg.prototype.connect = async function () {
      const adapter = await originalConnect.call(this)
      const patched = new WeakSet<pg.PoolClient>()
      adapter.underlyingDriver().on("acquire", (client) => {
        if (patched.has(client)) return
        patched.add(client)
        const original = client.query
        const pid = (client as pg.PoolClient & { processID: number }).processID
        void client
          .query<{ transaction_isolation: string }>(
            "SHOW transaction_isolation",
          )
          .then(
            ({ rows }) => isolation.set(pid, rows[0].transaction_isolation),
            () => isolation.set(pid, "unavailable"),
          )
        client.query = function (...args: unknown[]) {
          const input = args[0]
          const sql =
            typeof input === "string"
              ? input
              : (input as { text?: string } | undefined)?.text
          if (!sql || !armed || label(sql) !== armed)
            return Reflect.apply(original, client, args)
          record("dispatch", sql, pid)
          const last = args.length - 1
          const callback = args[last]
          if (typeof callback === "function") {
            args[last] = function (this: unknown, ...result: unknown[]) {
              record("completion", sql, pid)
              return Reflect.apply(callback, this, result)
            }
          }
          const result: unknown = Reflect.apply(original, client, args)
          return result instanceof Promise
            ? result.finally(() => record("completion", sql, pid))
            : result
        } as typeof client.query
      })
      const query = adapter.queryRaw.bind(adapter)
      adapter.queryRaw = async (input) => {
        if (gate && armed && label(input.sql) === armed) await gate()
        const result = await query(input)
        if (armed === "passwordHash" && /^\s*SELECT\b/i.test(input.sql)) {
          const index = result.columnNames.indexOf("passwordHash")
          if (index >= 0) {
            for (const row of result.rows)
              credentialReads.push(row[index] === originalCredential)
          }
        }
        return result
      }
      return adapter
    }
    t.after(async () => {
      PrismaPg.prototype.connect = originalConnect
      await disconnectPrisma()
    })
    const prisma = getPrisma()
    assert.ok(prisma)
    const old = "Synthetic-old-062!"
    const first = "Synthetic-first-062!"
    const second = "Synthetic-second-062!"
    const oldHash = await hashPassword(old)
    originalCredential = oldHash
    const actor = await prisma.user.create({
      data: {
        id: "pg062-native-a",
        email: "pg062-native-a@example.test",
        fullName: "Synthetic A",
        role: "USER",
        passwordHash: oldHash,
      },
    })
    const foreign = await prisma.user.create({
      data: {
        id: "pg062-native-b",
        email: "pg062-native-b@example.test",
        fullName: "Synthetic B",
        role: "USER",
        passwordHash: "synthetic-unused",
        settings: { appearance: "dark" },
      },
    })
    const userState = async () =>
      (
        await observer.query<{
          id: string
          settings: Record<string, unknown>
          passwordHash: string
        }>(
          'SELECT id,settings,"passwordHash" FROM "User" WHERE id = ANY($1::text[]) ORDER BY id',
          [[actor.id, foreign.id]],
        )
      ).rows
    const stableForeign = (await userState())[1]
    const sessions = async () =>
      JSON.stringify(
        await observer
          .query(
            'SELECT s.id,s."userId",count(r.id)::int AS refresh FROM "Session" s LEFT JOIN "RefreshToken" r ON r."sessionId"=s.id GROUP BY s.id ORDER BY s.id',
          )
          .then(({ rows }) => rows),
      )
    const tokenA = (await issueSession(actor)).token
    const tokenB = (await issueSession(actor)).token
    const beforeSessions = await sessions()
    const protectedBefore = await protectedSnapshot(observer)
    const verifyProtected = async () => {
      const after = await protectedSnapshot(observer)
      assert.ok(
        JSON.stringify(after) === JSON.stringify(protectedBefore),
        "Native case changed protected tables",
      )
      console.log(
        `Independent protected-table comparison: ${after.length} tables, zero unexpected changes`,
      )
    }
    const { server, origin } = await listen(createApp())
    t.after(() => closeServer(server))
    const send = (token: string, path: string, method: string, body: unknown) =>
      fetch(`${origin}/api/auth/${path}`, {
        method,
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(8000),
        headers: {
          authorization: `Bearer ${token}`,
          "content-type": "application/json",
        },
      })
    const waitFor = async (predicate: () => Promise<boolean>) => {
      for (let check = 0; check < 70; check += 1) {
        if (await predicate()) return
        await delay(30)
      }
      assert.fail("Native gate did not establish the required boundary")
    }
    async function lockEvidence() {
      await waitFor(async () => {
        const dispatch = events.find(({ phase }) => phase === "dispatch")
        if (!dispatch?.pid) return false
        const { rows } = await observer.query<{ blocked: boolean }>(
          "SELECT $1=ANY(pg_blocking_pids($2)) AS blocked",
          [pids[0], dispatch.pid],
        )
        return rows[0]?.blocked === true
      })
    }
    const expected = {
      timeZone: "UTC",
      dateFormat: "YYYY-MM-DD",
      timeFormat: "24h",
      workflowNotifications: false,
    }
    if (process.env.PG062_NATIVE_SELECTION !== "Transactions")
      for (const [id, commit] of [
        ["V138", true],
        ["V139", false],
      ] as const) {
        await t.test(`T020 ${id} independent appearance writer`, async () => {
          await writer.query('UPDATE "User" SET settings=$1 WHERE id=$2', [
            { appearance: "light", profileAbout: "Synthetic" },
            actor.id,
          ])
          await writer.query("BEGIN")
          let pending: Promise<Response> | undefined
          try {
            const xid = await writer.query(
              "SELECT pg_current_xact_id()::text AS xid,current_setting('transaction_isolation') AS isolation",
            )
            await writer.query(
              'UPDATE "User" SET settings=settings || $1::jsonb WHERE id=$2',
              [{ appearance: "dark" }, actor.id],
            )
            events.length = 0
            armed = "settings"
            pending = send(tokenA, "settings", "PATCH", expected)
            void pending.catch(() => undefined)
            await lockEvidence()
            const dispatch = events[0]
            assert.equal(isolation.get(dispatch.pid!), "read committed")
            assert.ok(!pids.includes(dispatch.pid!))
            await writer.query(commit ? "COMMIT" : "ROLLBACK")
            const response = await pending
            assert.equal(response.status, 200)
            const appearance = commit ? "dark" : "light"
            assert.deepEqual(await response.json(), { ...expected, appearance })
            const state = await userState()
            assert.deepEqual(state[0].settings, {
              ...expected,
              appearance,
              profileAbout: "Synthetic",
            })
            assert.ok(
              JSON.stringify(state[1]) === JSON.stringify(stableForeign),
              "Foreign row changed",
            )
            assert.equal(await sessions(), beforeSessions)
            await verifyProtected()
            assert.ok(events.some(({ phase }) => phase === "completion"))
            console.log(
              JSON.stringify({
                id,
                pids,
                xid: xid.rows,
                isolation: [...isolation],
                events,
                appearance,
                settings: state[0].settings,
              }),
            )
          } finally {
            armed = null
            await writer.query("ROLLBACK")
            await pending?.catch(() => undefined)
          }
        })
      }
    await t.test(
      "T021 V140/V141 both authenticated requests reach original password UPDATE",
      async () => {
        let arrivals = 0
        let releaseFirst!: () => void
        let releaseSecond!: () => void
        const one = new Promise<void>((resolve) => {
          releaseFirst = resolve
        })
        const two = new Promise<void>((resolve) => {
          releaseSecond = resolve
        })
        gate = () => (++arrivals === 1 ? one : two)
        armed = "passwordHash"
        credentialReads.length = 0
        events.length = 0
        const a = send(tokenA, "change-password", "POST", {
          currentPassword: old,
          newPassword: first,
        })
        void a.catch(() => undefined)
        let b: Promise<Response> | undefined
        try {
          await waitFor(async () => arrivals === 1)
          b = send(tokenB, "change-password", "POST", {
            currentPassword: old,
            newPassword: second,
          })
          void b.catch(() => undefined)
          await waitFor(async () => arrivals === 2)
          assert.deepEqual(credentialReads, [true, true])
          releaseFirst()
          assert.equal((await a).status, 204)
          releaseSecond()
          assert.equal((await b).status, 204)
          assert.ok(
            events
              .filter(({ phase }) => phase === "dispatch")
              .every(
                ({ sql }) => !/\bWHERE\b[^]*?"passwordHash"\s*=/i.test(sql),
              ),
          )
          const state = await userState()
          assert.ok(await verifyPassword(second, state[0].passwordHash))
          assert.ok(!(await verifyPassword(first, state[0].passwordHash)))
          assert.ok(!(await verifyPassword(old, state[0].passwordHash)))
          assert.ok(
            JSON.stringify(state[1]) === JSON.stringify(stableForeign),
            "Foreign row changed",
          )
          assert.equal(await sessions(), beforeSessions)
          await verifyProtected()
          console.log(
            JSON.stringify({
              ids: ["V140", "V141"],
              pids,
              events,
              arrivals,
              matchedOriginalCredential: credentialReads,
              secondVerified: true,
            }),
          )
        } finally {
          releaseFirst()
          releaseSecond()
          gate = undefined
          armed = null
          await Promise.allSettled([a, ...(b ? [b] : [])])
        }
      },
    )
    await t.test(
      "T021 V142 independent credential lock rolls back",
      async () => {
        await writer.query('UPDATE "User" SET "passwordHash"=$1 WHERE id=$2', [
          oldHash,
          actor.id,
        ])
        await writer.query("BEGIN")
        let pending: Promise<Response> | undefined
        try {
          const xid = await writer.query(
            "SELECT pg_current_xact_id()::text AS xid,current_setting('transaction_isolation') AS isolation",
          )
          await writer.query(
            'UPDATE "User" SET "passwordHash"=$1 WHERE id=$2',
            [await hashPassword(first), actor.id],
          )
          events.length = 0
          armed = "passwordHash"
          pending = send(tokenA, "change-password", "POST", {
            currentPassword: old,
            newPassword: second,
          })
          void pending.catch(() => undefined)
          await lockEvidence()
          const executing = events.find(({ phase }) => phase === "dispatch")
          assert.ok(executing?.pid && !pids.includes(executing.pid))
          assert.equal(isolation.get(executing.pid), "read committed")
          await writer.query("ROLLBACK")
          assert.equal((await pending).status, 204)
          const state = await userState()
          assert.ok(await verifyPassword(second, state[0].passwordHash))
          assert.ok(
            JSON.stringify(state[1]) === JSON.stringify(stableForeign),
            "Foreign row changed",
          )
          assert.equal(await sessions(), beforeSessions)
          await verifyProtected()
          console.log(
            JSON.stringify({
              id: "V142",
              pids,
              xid: xid.rows,
              isolation: [...isolation],
              events,
              secondVerified: true,
            }),
          )
        } finally {
          armed = null
          await writer.query("ROLLBACK")
          await pending?.catch(() => undefined)
        }
      },
    )
  },
)
