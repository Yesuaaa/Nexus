import assert from "node:assert/strict"
import { randomBytes, randomUUID } from "node:crypto"
import { test } from "node:test"
import pg from "pg"
import { createApp } from "../../src/app.js"
import { getPrisma } from "../../src/lib/db.js"
import { closeServer, listen } from "../support/pglite-app.js"
import { oversightGet, seedOversight } from "../support/pg029-fixture.js"
import { postgresFixtureOnly } from "../support/postgres-only.js"

test(
  "PG-029-F022-A001-T022 linked rows and count share a PostgreSQL read snapshot",
  {
    timeout: 120_000,
    skip: postgresFixtureOnly(
      "PG029_POSTGRES_URL",
      "a migrated, empty database at postgresql://postgres:<password>@127.0.0.1:<PG029_OWNED_PORT>/nexus_pg029_snapshot, with PG029_OWNED_PORT, DATABASE_URL and DIRECT_URL set to match",
      "tests/support/pg029-oversight-native.ts",
    ),
  },
  async (t) => {
    const target = process.env.PG029_POSTGRES_URL
    if (!target) {
      t.skip(
        "PG029_POSTGRES_URL is unset; disposable PostgreSQL is unavailable",
      )
      return
    }
    assert.ok(
      target === process.env.DATABASE_URL &&
        target === process.env.DIRECT_URL &&
        process.env.PG029_OWNED_PORT,
    )
    const url = new URL(target)
    assert.ok(
      url.protocol === "postgresql:" &&
        url.hostname === "127.0.0.1" &&
        url.port === process.env.PG029_OWNED_PORT &&
        url.pathname === "/nexus_pg029_snapshot" &&
        url.username === "postgres",
    )
    const writer = new pg.Client({ connectionString: target })
    await writer.connect()
    t.after(() => writer.end())
    const identity = await writer.query<{
      pid: number
      version: string
      database: string
      role: string
      users: number
    }>(
      'SELECT pg_backend_pid() AS pid, version() AS version, current_database() AS database, current_user AS role, (SELECT count(*)::int FROM "User") AS users',
    )
    const writerIdentity = identity.rows[0]
    assert.equal(writerIdentity.database, "nexus_pg029_snapshot")
    assert.equal(writerIdentity.role, "postgres")
    assert.equal(writerIdentity.users, 0)
    t.diagnostic(writerIdentity.version)
    process.env.JWT_SECRET = randomBytes(32).toString("base64url")
    const prisma = getPrisma()!
    const { server, origin } = await listen(createApp())
    t.after(async () => {
      await closeServer(server)
      await prisma.$disconnect()
    })
    const f = await seedOversight(prisma)
    const siblingDepartment = await prisma.department.create({
      data: { name: "Unrelated fixture" },
    })
    const sibling = await prisma.requestConversation.create({
      data: { clientId: f.client.id, departmentId: siblingDepartment.id },
    })
    const before = await f.snapshot()
    const original = pg.Client.prototype.query
    let observedReader:
      { pid: number; isolation: string; xid: string } | undefined
    let countInReader = false
    let armed = true
    const inserted = randomUUID()
    // Pause only after the actual linked-row SELECT has completed, before Prisma receives it.
    const seam = t.mock.method(
      pg.Client.prototype,
      "query",
      function (this: pg.Client, ...args: unknown[]) {
        const input = args[0]
        const sql =
          typeof input === "string"
            ? input
            : input && typeof input === "object" && "text" in input
              ? String(input.text)
              : ""
        const result: unknown = Reflect.apply(original, this, args)
        if (
          armed &&
          this !== writer &&
          sql.includes('"ServiceRequest"') &&
          sql.includes('"conversationId"') &&
          sql.includes("ORDER BY") &&
          !observedReader
        ) {
          return Promise.resolve(result).then(async (value) => {
            const row = (await Reflect.apply(original, this, [
              "SELECT pg_backend_pid() AS pid, current_setting('transaction_isolation') AS isolation, txid_current()::text AS xid",
            ])) as { rows: { pid: number; isolation: string; xid: string }[] }
            observedReader = row.rows[0]
            await writer.query("BEGIN")
            try {
              await writer.query(
                'INSERT INTO "ServiceRequest" ("id","title","clientId","serviceId","conversationId","updatedAt") VALUES ($1,$2,$3,$4,$5,CURRENT_TIMESTAMP)',
                [
                  inserted,
                  "Intervening committed fixture",
                  f.client.id,
                  f.service.id,
                  f.thread.id,
                ],
              )
              await writer.query("COMMIT")
            } catch (error) {
              await writer.query("ROLLBACK")
              throw error
            }
            return value
          })
        }
        if (
          armed &&
          this !== writer &&
          observedReader &&
          sql.includes('"ServiceRequest"') &&
          sql.includes("COUNT")
        ) {
          return Promise.resolve(result).then(async (value) => {
            const row = (await Reflect.apply(original, this, [
              "SELECT pg_backend_pid() AS pid, txid_current()::text AS xid",
            ])) as { rows: { pid: number; xid: string }[] }
            countInReader =
              row.rows[0].pid === observedReader?.pid &&
              row.rows[0].xid === observedReader?.xid
            return value
          })
        }
        return result
      },
    )
    const suffix = "/service/" + f.thread.id
    const historic = await oversightGet(origin, f.session.token, suffix)
    armed = false
    seam.mock.restore()
    const current = await oversightGet(origin, f.session.token, suffix)
    const previousBody = (await historic.json()) as {
      total: number
      linkedRecords: { id: string }[]
    }
    const currentBody = (await current.json()) as typeof previousBody
    const after = await f.snapshot()
    t.diagnostic(
      `Independent snapshot reader: ${!!observedReader && observedReader.pid !== writerIdentity.pid}; isolation: ${observedReader?.isolation}; same count transaction: ${countInReader}; totals: ${previousBody.total}, ${currentBody.total}`,
    )
    await t.test("committed intended row and protected state", () => {
      assert.equal(after.bookings.length, before.bookings.length + 1)
      assert.equal(
        after.bookings.find((row) => row.id === inserted)?.conversationId,
        f.thread.id,
      )
      assert.deepEqual(
        after.bookings.filter((row) => row.id !== inserted),
        before.bookings,
      )
      assert.deepEqual(after.threads, before.threads)
      assert.deepEqual(
        after.threads.find((row) => row.id === sibling.id),
        sibling,
      )
      assert.deepEqual(after.messages, before.messages)
      assert.deepEqual(after.projectReads, before.projectReads)
    })
    await t.test(
      "witnessed commit between actual rows and same-transaction count",
      () => {
        assert.ok(observedReader)
        assert.notEqual(observedReader.pid, writerIdentity.pid)
        assert.equal(observedReader.isolation, "repeatable read")
        assert.equal(countInReader, true)
        assert.deepEqual([historic.status, current.status], [200, 200])
        assert.deepEqual(
          [previousBody.total, previousBody.linkedRecords.map((row) => row.id)],
          [1, [f.booking.id]],
        )
        assert.equal(currentBody.total, 2)
        assert.deepEqual(
          new Set(currentBody.linkedRecords.map((row) => row.id)),
          new Set([inserted, f.booking.id]),
        )
      },
    )
  },
)
