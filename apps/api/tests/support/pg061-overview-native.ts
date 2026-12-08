import assert from "node:assert/strict"
import { randomBytes } from "node:crypto"
import { test } from "node:test"
import { PrismaPg } from "@prisma/adapter-pg"
import pg from "pg"
import { createApp } from "../../src/app.js"
import { issueSession } from "../../src/features/auth/auth.service.js"
import { disconnectPrisma, getPrisma } from "../../src/lib/db.js"
import { closeServer, listen } from "./pglite-app.js"

type Trace = { phase: string; ordinal: number; sql?: string; pid?: number }

function monitorCatalog(interleave: () => Promise<void>) {
  const original = PrismaPg.prototype.connect
  const trace: Trace[] = []
  const isolation = new Map<number, string>()
  let armed = false
  const add = (phase: string, sql?: string, pid?: number) =>
    trace.push({
      phase,
      sql,
      pid,
      ordinal: trace.filter((event) => event.phase === phase).length + 1,
    })
  PrismaPg.prototype.connect = async function () {
    const adapter = await original.call(this)
    const pool = adapter.underlyingDriver()
    const seen = new WeakSet<pg.PoolClient>()
    pool.on("acquire", (client) => {
      if (seen.has(client)) return
      seen.add(client)
      const originalQuery = client.query
      const pid = (client as pg.PoolClient & { processID: number }).processID
      void client
        .query<{ transaction_isolation: string }>("SHOW transaction_isolation")
        .then(
          (result) => isolation.set(pid, result.rows[0].transaction_isolation),
          () => isolation.set(pid, "unavailable"),
        )
      client.query = function (...args: unknown[]) {
        const input = args[0]
        const sql =
          typeof input === "string"
            ? input
            : (input as { text?: string } | undefined)?.text
        if (!armed || !sql) return Reflect.apply(originalQuery, client, args)
        add("dispatch", sql, pid)
        const last = args.length - 1
        const callback = args[last]
        if (typeof callback === "function") {
          args[last] = function (this: unknown, ...result: unknown[]) {
            add("completion", sql, pid)
            return Reflect.apply(callback, this, result)
          }
        }
        const result: unknown = Reflect.apply(originalQuery, client, args)
        if (result instanceof Promise)
          return result.finally(() => add("completion", sql, pid))
        return result
      } as typeof client.query
    })
    const query = adapter.queryRaw.bind(adapter)
    adapter.queryRaw = async (input) => {
      if (
        armed &&
        /FROM\s+(?:"public"\.)?"ServicePackage"(?:\s|$)/i.test(input.sql)
      ) {
        assert.ok(
          trace.some(
            (event) =>
              event.phase === "completion" &&
              /FROM\s+(?:"public"\.)?"Service"(?:\s|$)/i.test(event.sql ?? ""),
          ),
        )
        assert.ok(
          !trace.some(
            (event) => event.phase === "dispatch" && event.sql === input.sql,
          ),
        )
        add("package-arrival", input.sql)
        await interleave()
        add("writer-settled")
        try {
          return await query(input)
        } finally {
          armed = false
        }
      }
      return query(input)
    }
    return adapter
  }
  return {
    trace,
    isolation,
    arm() {
      trace.length = 0
      armed = true
    },
    stop() {
      armed = false
    },
    restore() {
      PrismaPg.prototype.connect = original
    },
  }
}

async function protectedSnapshot(observer: pg.Client) {
  const { rows } = await observer.query<{ name: string }>(
    "SELECT tablename AS name FROM pg_tables WHERE schemaname='public' ORDER BY tablename",
  )
  const statements = rows.map(({ name }) => {
    assert.match(name, /^\w+$/)
    const record =
      name === "Session"
        ? "(to_jsonb(t) - 'lastActiveAt')"
        : name === "Service"
          ? "(to_jsonb(t) - CASE WHEN t.id='pg061-a' THEN 'description' ELSE '' END)"
          : name === "ServicePackage"
            ? "(to_jsonb(t) - CASE WHEN t.id='pg061-package' THEN 'amount' ELSE '' END)"
            : "to_jsonb(t)"
    return `SELECT '${name}' AS name, coalesce(json_agg(record ORDER BY record), '[]') AS records FROM (SELECT ${record}::text AS record FROM "${name}" t) rows`
  })
  return (
    await observer.query<{ name: string; records: string[] }>(
      `${statements.join(" UNION ALL ")} ORDER BY name`,
    )
  ).rows
}

test(
  "PG-061 T019 native split catalog characterizes writer commit and rollback",
  { timeout: 45_000 },
  async (t) => {
    const {
      PG061_NATIVE_ATTEMPT: attempt = "",
      PG061_NATIVE_PORT: port = "",
      PG061_NATIVE_PASSWORD: password = "",
    } = process.env
    assert.match(attempt, /^pg061-[a-f0-9]{12}$/)
    assert.match(port, /^\d{4,5}$/)
    assert.match(password, /^[a-f0-9]{36}$/)
    const url = `postgresql://pg061_owner:${password}@127.0.0.1:${port}/pg061_disposable?sslmode=disable`
    assert.ok(
      process.env.DATABASE_URL === url && process.env.DIRECT_URL === url,
      "Unverified native URL",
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
      connectionTimeoutMillis: 2500,
      statement_timeout: 2000,
      query_timeout: 2500,
    })
    const observer = new pg.Client({
      connectionString: url,
      connectionTimeoutMillis: 2500,
      statement_timeout: 2000,
      query_timeout: 2500,
    })
    t.after(async () => {
      await Promise.allSettled([writer.end(), observer.end()])
    })
    const identities: number[] = []
    for (const client of [writer, observer]) {
      await client.connect()
      const result = await client.query<{ owned: boolean; pid: number }>(
        "SELECT current_user='pg061_owner' AND current_database()='pg061_disposable' AND shobj_description(oid,'pg_database')=$1 AND current_setting('server_version_num')::int BETWEEN 160000 AND 169999 AS owned, pg_backend_pid() AS pid FROM pg_database WHERE datname=current_database()",
        [attempt],
      )
      assert.equal(result.rows[0]?.owned, true)
      identities.push(result.rows[0].pid)
    }
    assert.notEqual(identities[0], identities[1])
    let commit = false
    let writerXid = ""
    const readAmounts = () =>
      observer.query<{ description: string; amount: string }>(
        'SELECT s.description, p.amount::text FROM "Service" s JOIN "ServicePackage" p ON p."serviceId"=s.id WHERE s.id=$1',
        ["pg061-a"],
      )
    const monitor = monitorCatalog(async () => {
      await writer.query("BEGIN")
      try {
        writerXid = (
          await writer.query<{ xid: string }>(
            "SELECT pg_current_xact_id()::text AS xid",
          )
        ).rows[0].xid
        await writer.query('UPDATE "Service" SET description=$1 WHERE id=$2', [
          "Revised",
          "pg061-a",
        ])
        await writer.query(
          'UPDATE "ServicePackage" SET amount=$1 WHERE id=$2',
          ["1750.25", "pg061-package"],
        )
        await writer.query(commit ? "COMMIT" : "ROLLBACK")
        assert.deepEqual((await readAmounts()).rows, [
          commit
            ? { description: "Revised", amount: "1750.25" }
            : { description: "Original", amount: "1250.50" },
        ])
      } catch (error) {
        await writer.query("ROLLBACK")
        throw error
      }
    })
    t.after(async () => {
      monitor.restore()
      await disconnectPrisma()
    })
    const prisma = getPrisma()
    assert.ok(prisma)
    const admin = await prisma.user.create({
      data: {
        id: "pg061-native-admin",
        email: "pg061-native@example.test",
        fullName: "Synthetic reader",
        role: "ADMIN",
        adminPageAccess: ["services:read"],
        passwordHash: "synthetic-only",
      },
    })
    const { token } = await issueSession(admin)
    await prisma.service.create({
      data: {
        id: "pg061-a",
        name: "Native A",
        description: "Original",
        createdAt: new Date("2026-01-02"),
        packages: {
          create: {
            id: "pg061-package",
            name: "Pilot",
            description: "Synthetic fixed",
            pricingModel: "FIXED",
            amount: "1250.50",
          },
        },
      },
    })
    await prisma.service.create({
      data: {
        id: "pg061-b",
        name: "Native B",
        description: "Protected",
        isActive: false,
        createdAt: new Date("2026-01-01"),
      },
    })
    const { server, origin } = await listen(createApp())
    t.after(() => closeServer(server))
    async function read() {
      const response = await fetch(`${origin}/api/services`, {
        headers: { authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(8000),
      })
      assert.equal(response.status, 200)
      const payload = (await response.json()) as {
        services: {
          id: string
          description: string
          packages: { id: string; amount: string }[]
        }[]
      }
      return payload.services.map(({ id, description, packages }) => ({
        id,
        description,
        packages: packages.map(({ id, amount }) => ({
          id,
          amount: Number(amount),
          wireAmount: amount,
        })),
      }))
    }
    const expected = (description: string, amount: number) => [
      {
        id: "pg061-a",
        description,
        packages: [
          {
            id: "pg061-package",
            amount,
            wireAmount: amount === 1250.5 ? "1250.5" : "1750.25",
          },
        ],
      },
      { id: "pg061-b", description: "Protected", packages: [] },
    ]
    for (const [id, mustCommit] of [
      ["V077", true],
      ["V078", false],
    ] as const) {
      await t.test(id, async () => {
        await writer.query('UPDATE "Service" SET description=$1 WHERE id=$2', [
          "Original",
          "pg061-a",
        ])
        await writer.query(
          'UPDATE "ServicePackage" SET amount=$1 WHERE id=$2',
          ["1250.50", "pg061-package"],
        )
        commit = mustCommit
        const before = await protectedSnapshot(observer)
        monitor.arm()
        try {
          const held = await read()
          monitor.stop()
          const fresh = await read()
          const after = await protectedSnapshot(observer)
          const changed = after
            .filter(
              (table, index) =>
                JSON.stringify(table) !== JSON.stringify(before[index]),
            )
            .map(({ name }) => name)
          console.log(
            JSON.stringify({
              id,
              attempt,
              reader: admin.id,
              writerXid,
              identities,
              isolation: [...monitor.isolation],
              trace: monitor.trace,
              held,
              fresh,
              persisted: (await readAmounts()).rows,
              protectedTables: before.map(({ name }) => name),
              changed,
            }),
          )
          assert.deepEqual(after, before)
          assert.ok(
            monitor.trace.some((event) => event.phase === "writer-settled"),
          )
          const relevant = monitor.trace.filter(
            (event) =>
              event.pid &&
              /FROM\s+(?:"public"\.)?"Service(?:Package)?"(?:\s|$)/i.test(
                event.sql ?? "",
              ),
          )
          assert.ok(relevant.length >= 4)
          for (const event of relevant) {
            assert.ok(event.pid && !identities.includes(event.pid))
            assert.equal(monitor.isolation.get(event.pid), "read committed")
          }
          assert.deepEqual(
            held,
            expected("Original", commit ? 1750.25 : 1250.5),
          )
          assert.deepEqual(
            fresh,
            expected(
              commit ? "Revised" : "Original",
              commit ? 1750.25 : 1250.5,
            ),
          )
        } finally {
          monitor.stop()
        }
      })
    }
  },
)
