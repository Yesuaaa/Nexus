import assert from "node:assert/strict"
import { test } from "node:test"
import pg from "pg"
import { createApp } from "../../src/app.js"
import { disconnectPrisma, getPrisma } from "../../src/lib/db.js"
import { observePg060PublicBatch } from "./pg060-public-list-native-observer.js"
import { closeServer, listen } from "./pglite-app.js"

async function snapshot(connection: pg.Client) {
  const { rows } = await connection.query<{ name: string }>(
    "SELECT tablename AS name FROM pg_tables WHERE schemaname='public' ORDER BY tablename",
  )
  const statements = rows.map(({ name }) => {
    assert.match(name, /^\w+$/)
    const record =
      name === "Session" ? "(to_jsonb(t) - 'lastActiveAt')" : "to_jsonb(t)"
    return `SELECT '${name}' AS name, coalesce(json_agg(record ORDER BY record), '[]') AS records FROM (SELECT ${record}::text AS record FROM "${name}" t) rows`
  })
  const result = await connection.query<{ name: string; records: string[] }>(
    `${statements.join(" UNION ALL ")} ORDER BY name`,
  )
  return Object.fromEntries(
    result.rows.map(({ name, records }) => [name, records]),
  )
}

if (process.env.PG060_NATIVE_SELECTION !== "Transactions")
  test("PG-060 T030 native public catalog preserves actual batch membership", async (t) => {
    const attempt = process.env.PG060_NATIVE_ATTEMPT ?? ""
    const port = process.env.PG060_NATIVE_PORT ?? ""
    const password = process.env.PG060_NATIVE_PASSWORD ?? ""
    assert.match(attempt, /^pg060-[a-f0-9]{12}$/)
    assert.match(port, /^\d{4,5}$/)
    assert.match(password, /^[a-f0-9]{36}$/)
    const url = `postgresql://pg060_owner:${password}@127.0.0.1:${port}/pg060_disposable?sslmode=disable`
    assert.ok(
      process.env.DATABASE_URL === url && process.env.DIRECT_URL === url,
      "Unverified native datasource",
    )
    for (const key of [
      "SHADOW_DATABASE_URL",
      "SHADOW_URL",
      "PGHOST",
      "PGSERVICE",
      "PGSERVICEFILE",
    ]) {
      assert.equal(
        process.env[key],
        undefined,
        `Unexpected native override: ${key}`,
      )
    }
    for (const key of [
      "PAYROLL_LOCAL_SIMULATOR",
      "PAYROLL_XENDIT_TEST_ENABLED",
      "WORKFLOW_LOCAL_PAYMENT_SIMULATOR",
      "WORKFLOW_XENDIT_TEST_ENABLED",
      "WORKFLOW_XENDIT_LIVE_ENABLED",
    ]) {
      assert.equal(
        process.env[key],
        "false",
        `Unverified provider toggle: ${key}`,
      )
    }
    assert.equal(process.env.SESSION_GEOLOCATION, "disabled")
    const writer = new pg.Client({
      connectionString: url,
      connectionTimeoutMillis: 2000,
      statement_timeout: 1000,
      query_timeout: 1500,
    })
    const observer = new pg.Client({
      connectionString: url,
      connectionTimeoutMillis: 2000,
      statement_timeout: 1000,
      query_timeout: 1500,
    })
    t.after(async () => {
      await Promise.allSettled([writer.end(), observer.end()])
    })
    await writer.connect()
    await observer.connect()
    const pids: number[] = []
    for (const client of [writer, observer]) {
      const { rows } = await client.query<{ owned: boolean; pid: number }>(
        "SELECT current_user='pg060_owner' AND current_database()='pg060_disposable' AND shobj_description(oid,'pg_database')=$1 AND current_setting('server_version_num')::int BETWEEN 160000 AND 169999 AS owned, pg_backend_pid() AS pid FROM pg_database WHERE datname=current_database()",
        [attempt],
      )
      assert.equal(rows[0]?.owned, true)
      pids.push(rows[0].pid)
    }
    assert.notEqual(pids[0], pids[1])
    const monitor = observePg060PublicBatch()
    t.after(async () => {
      monitor.restore()
      await disconnectPrisma()
    })
    const prisma = getPrisma()
    assert.ok(prisma)
    const names = Array.from(
      { length: 13 },
      (_, index) => `S${String(index + 1).padStart(2, "0")}`,
    )
    const services = [
      ...names.map((name) => ({
        id: name,
        slug: name.toLowerCase(),
        name,
        description: "Synthetic service",
      })),
      {
        id: "sentinel",
        slug: "sentinel",
        name: "Inactive sentinel",
        description: "Protected row",
        isActive: false,
      },
    ]
    assert.equal(await prisma.service.count(), 0)
    await prisma.service.createMany({ data: services })
    const { server, origin } = await listen(createApp())
    t.after(() => closeServer(server))
    const path = `${origin}/api/public/services?page=1`
    const read = async () => {
      const response = await fetch(path, { signal: AbortSignal.timeout(4500) })
      assert.equal(response.status, 200)
      const body = (await response.json()) as {
        services: { id: string }[]
        total: number
        page: number
        pageSize: number
      }
      assert.equal(body.page, 1)
      assert.equal(body.pageSize, 12)
      return { ids: body.services.map(({ id }) => id), total: body.total }
    }
    for (const mode of ["rollback", "commit"] as const) {
      await t.test(
        mode === "commit" ? "V154 commit" : "V155 rollback",
        async (lane) => {
          const before = await snapshot(observer)
          let writerXid: string | undefined
          const trace = monitor.arm(async () => {
            let open = false
            try {
              await writer.query("BEGIN")
              open = true
              await writer.query("SET LOCAL lock_timeout = '500ms'")
              const xact = await writer.query<{ xid: string }>(
                "SELECT pg_current_xact_id()::text AS xid",
              )
              writerXid = xact.rows[0]?.xid
              await writer.query(
                'INSERT INTO "Service" ("id","slug","name","description","updatedAt") VALUES ($1,$2,$3,$4,now())',
                ["S00", "s00", "S00", "Synthetic writer service"],
              )
              await writer.query(mode === "commit" ? "COMMIT" : "ROLLBACK")
              open = false
              const independent = await observer.query(
                'SELECT id FROM "Service" WHERE id=$1',
                ["S00"],
              )
              assert.equal(independent.rowCount, mode === "commit" ? 1 : 0)
            } finally {
              if (open) await writer.query("ROLLBACK")
            }
          })
          const held = await read().finally(() => monitor.disarm())
          assert.deepEqual(
            trace.events.map(({ operation, phase }) => `${operation}:${phase}`),
            [
              "rows:dispatch",
              "rows:completion",
              "count:arrival",
              "writer:writer-settled",
              "count:dispatch",
              "count:completion",
              "commit:dispatch",
              "commit:completion",
            ],
          )
          assert.equal(
            new Set(trace.events.map(({ transaction }) => transaction)).size,
            1,
          )
          assert.equal(trace.identities.length, 2)
          const [first, second] = trace.identities
          assert.deepEqual(first.slice(0, 3), second.slice(0, 3))
          const [readerPid, isolation, readerXid, readerSnapshot] = first
          assert.equal(typeof readerPid, "number")
          assert.ok(!pids.includes(Number(readerPid)))
          assert.equal(typeof readerXid, "string")
          assert.equal(typeof readerSnapshot, "string")
          assert.ok(writerXid && writerXid !== readerXid)
          assert.ok(
            isolation === "read committed" ||
              isolation === "repeatable read" ||
              isolation === "serializable",
          )
          assert.deepEqual(held, {
            ids: names.slice(0, 12),
            total:
              mode === "commit" && isolation === "read committed" ? 14 : 13,
          })
          const fresh = await read()
          assert.deepEqual(
            fresh,
            mode === "commit"
              ? { ids: ["S00", ...names.slice(0, 11)], total: 14 }
              : { ids: names.slice(0, 12), total: 13 },
          )
          const after = await snapshot(observer)
          if (mode === "commit") {
            const added = after.Service.filter(
              (row) => (JSON.parse(row) as { id: string }).id === "S00",
            )
            assert.equal(added.length, 1)
            assert.deepEqual(JSON.parse(added[0]), {
              ...(JSON.parse(added[0]) as object),
              id: "S00",
              name: "S00",
              slug: "s00",
              description: "Synthetic writer service",
              isActive: true,
            })
            after.Service = after.Service.filter((row) => row !== added[0])
          }
          assert.deepEqual(after, before)
          lane.diagnostic(
            JSON.stringify({
              attempt,
              mode,
              trace: trace.events,
              identities: trace.identities,
              writerXid,
              pids,
              held,
              fresh,
              protectedTables: Object.keys(before),
            }),
          )
        },
      )
    }
  })

await import("./pg060-native-transaction-cases.js")
