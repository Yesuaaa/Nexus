import assert from "node:assert/strict"
import { randomBytes } from "node:crypto"
import { test } from "node:test"
import { PrismaPg } from "@prisma/adapter-pg"
import pg from "pg"
import { createApp } from "../../../src/app.js"
import { disconnectPrisma, getPrisma } from "../../../src/lib/db.js"
import {
  account,
  requirePg036Isolation,
} from "../../support/pg036-payroll-documents.js"
import { closeServer, listen } from "../../support/pglite-app.js"
import {
  epoch,
  get,
  json,
  state,
  type Row,
} from "../../support/pg050-client-projects.js"

function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>((finish) => {
    resolve = finish
  })
  return { promise, resolve }
}

function bounded<T>(promise: Promise<T>) {
  const signal = AbortSignal.timeout(10000)
  return Promise.race([
    promise,
    new Promise<never>((_, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), {
        once: true,
      })
    }),
  ])
}

type Stage = {
  family: string
  sql: string
  ordinal: number
  pid: number
  isolation: string
  snapshot: string
  xid: string | null
}

test(
  "PG-050-T027 observes native account and project snapshot through commit and rollback",
  { timeout: 120000 },
  async (t) => {
    requirePg036Isolation()
    assert.equal(process.env.PG050_NATIVE_OWNED, "1")
    assert.equal(process.env.PG050_NATIVE_PORT, "35750")
    const password = process.env.PG050_NATIVE_PASSWORD ?? ""
    assert.match(password, /^[a-f0-9]{32}$/)
    const target = `postgresql://pg050_owner:${password}@127.0.0.1:35750/pg050_disposable?sslmode=disable`
    assert.equal(process.env.SHADOW_DATABASE_URL, undefined)
    assert.ok(
      process.env.DATABASE_URL === target && process.env.DIRECT_URL === target,
    )
    const options = {
      connectionString: target,
      connectionTimeoutMillis: 3000,
      statement_timeout: 5000,
    }
    const writer = new pg.Client(options)
    const observer = new pg.Client(options)
    const connect = PrismaPg.prototype.connect
    t.after(async () => {
      PrismaPg.prototype.connect = connect
      await disconnectPrisma()
      await writer.end()
      await observer.end()
    })
    await writer.connect()
    await observer.connect()
    const identity =
      "SELECT current_database() AS db, current_user AS actor, pg_backend_pid() AS pid, current_setting('server_version_num')::integer AS version"
    const writerIdentity = (await writer.query(identity)).rows[0]
    const observerIdentity = (await observer.query(identity)).rows[0]
    for (const row of [writerIdentity, observerIdentity]) {
      assert.equal(row.db, "pg050_disposable")
      assert.equal(row.actor, "pg050_owner")
      assert.ok(row.version >= 160000 && row.version < 170000)
    }
    assert.notEqual(writerIdentity.pid, observerIdentity.pid)
    process.env.JWT_SECRET = randomBytes(32).toString("base64url")
    let ordinal = 0
    let held:
      | {
          ready: ReturnType<typeof deferred>
          release: ReturnType<typeof deferred>
          stages: Stage[]
        }
      | undefined
    PrismaPg.prototype.connect = async function () {
      const adapter = await connect.call(this)
      const start = adapter.startTransaction.bind(adapter)
      adapter.startTransaction = async (...args) => {
        const tx = await start(...args)
        const active = held
        const id = ++ordinal
        const raw = tx.queryRaw.bind(tx)
        tx.queryRaw = async (query) => {
          const result = await raw(query)
          if (!active) return result
          const observation = await raw({
            sql: "SELECT pg_backend_pid(),current_setting('transaction_isolation'),pg_current_snapshot()::text,pg_current_xact_id_if_assigned()::text",
            args: [],
            argTypes: [],
          })
          const [pid, isolation, snapshot, xid] = observation.rows[0]
          const family = query.sql.includes('"Project"')
            ? "project"
            : query.sql.includes('"User"') && active.stages.length === 0
              ? "account"
              : "relation"
          active.stages.push({
            family,
            sql: query.sql,
            ordinal: id,
            pid: Number(pid),
            isolation: String(isolation),
            snapshot: String(snapshot),
            xid: xid == null ? null : String(xid),
          })
          if (family === "account") {
            active.ready.resolve()
            await bounded(active.release.promise)
          }
          return result
        }
        return tx
      }
      return adapter
    }
    const db = getPrisma()!
    const a = await account(db, "pg050-native-a", "USER")
    const b = await account(db, "pg050-native-b", "USER")
    const { origin, server } = await listen(createApp())
    t.after(() => closeServer(server))
    const read = async () => json<Row[]>(await get(origin, a.token), 200)
    const failures: unknown[] = []
    for (const lane of ["commit", "rollback"] as const) {
      try {
        await db.project.deleteMany({
          where: { id: { in: ["p1", "p2", "p9"] } },
        })
        for (const [id, clientId] of [
          ["p1", a.user.id],
          ["p2", a.user.id],
          ["p9", b.user.id],
        ]) {
          await db.project.create({
            data: {
              id,
              clientId,
              name: id,
              updatedAt: epoch,
              status: "IN_PROGRESS",
            },
          })
        }
        const before = await state(db)
        const controlled = {
          ready: deferred(),
          release: deferred(),
          stages: [] as Stage[],
        }
        held = controlled
        const response = read()
        void response.catch(() => {})
        try {
          await bounded(
            Promise.race([
              controlled.ready.promise,
              response.then(() => {
                throw new Error("List settled before production account hold")
              }),
            ]),
          )
          await writer.query("BEGIN")
          try {
            await writer.query(
              'UPDATE "Project" SET status=$1, "updatedAt"=$2 WHERE id=$3',
              ["PLANNED", new Date("2026-03-02T00:00:00Z"), "p1"],
            )
            assert.equal(
              (await writer.query(lane === "commit" ? "COMMIT" : "ROLLBACK"))
                .command,
              lane === "commit" ? "COMMIT" : "ROLLBACK",
            )
          } catch (error) {
            await writer.query("ROLLBACK")
            throw error
          }
          const persisted = (
            await observer.query(
              'SELECT status, "updatedAt"::text AS stamp FROM "Project" WHERE id=$1',
              ["p1"],
            )
          ).rows[0]
          assert.equal(
            persisted.status,
            lane === "commit" ? "PLANNED" : "IN_PROGRESS",
          )
          assert.equal(
            persisted.stamp,
            lane === "commit" ? "2026-03-02 00:00:00" : "2026-03-01 00:00:00",
          )
          t.diagnostic(
            JSON.stringify({
              lane,
              persistedBeforeReaderRelease: persisted,
              writerPid: writerIdentity.pid,
              observerPid: observerIdentity.pid,
            }),
          )
        } finally {
          controlled.release.resolve()
          held = undefined
        }
        const frozen = await bounded(response)
        const fresh = await read()
        assert.deepEqual(
          frozen.map(({ id }) => id),
          ["p2", "p1"],
        )
        assert.deepEqual(
          frozen.map(({ taskCount, completedTasks }) => [
            taskCount,
            completedTasks,
          ]),
          [
            [0, 0],
            [0, 0],
          ],
        )
        assert.deepEqual(
          fresh.map(({ id }) => id),
          lane === "commit" ? ["p2"] : ["p2", "p1"],
        )
        const [first, second] = controlled.stages
        assert.equal(first?.family, "account")
        assert.equal(second?.family, "project")
        assert.ok(first)
        for (const stage of controlled.stages) {
          assert.equal(stage.ordinal, first.ordinal)
          assert.equal(stage.isolation, "repeatable read")
          assert.equal(stage.snapshot, first.snapshot)
          assert.equal(stage.xid, first.xid)
          assert.notEqual(stage.pid, writerIdentity.pid)
          assert.notEqual(stage.pid, observerIdentity.pid)
        }
        const after = await state(db)
        const comparable = (snapshot: Awaited<ReturnType<typeof state>>) => ({
          ...snapshot,
          projects: snapshot.projects.filter(({ id }) => id !== "p1"),
        })
        assert.deepEqual(comparable(after), comparable(before))
        t.diagnostic(
          JSON.stringify({
            lane,
            held: frozen.map(({ id }) => id),
            fresh: fresh.map(({ id }) => id),
            stages: controlled.stages,
          }),
        )
      } catch (error) {
        failures.push(new Error(lane, { cause: error }))
      }
    }
    if (failures.length)
      throw new AggregateError(failures, "Native writer lanes failed")
  },
)
