import assert from "node:assert/strict"
import { randomBytes, randomUUID } from "node:crypto"
import { test } from "node:test"
import { PrismaPg } from "@prisma/adapter-pg"
import pg from "pg"
import { createApp } from "../../../src/app.js"
import { disconnectPrisma, getPrisma } from "../../../src/lib/db.js"
import {
  account,
  json,
  request,
  requirePg036Isolation,
} from "../../support/pg036-payroll-documents.js"
import { closeServer, listen } from "../../support/pglite-app.js"

function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

function ownedTarget() {
  requirePg036Isolation()
  assert.equal(process.env.PG043_NATIVE_OWNED, "1")
  assert.equal(process.env.DATABASE_POOL_MAX, "4")
  assert.match(process.env.PG043_NATIVE_PASSWORD ?? "", /^[a-f0-9]{32}$/)
  assert.match(process.env.PG043_NATIVE_PORT ?? "", /^[1-9]\d{3,4}$/)
  const target =
    "postgresql://pg043_owner:" +
    process.env.PG043_NATIVE_PASSWORD +
    "@127.0.0.1:" +
    process.env.PG043_NATIVE_PORT +
    "/pg043_disposable?sslmode=disable"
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
type History = {
  total: number
  page: number
  events: {
    id: string
    actor: { name: string; role: string; attribution: string }
    changes: unknown[]
  }[]
}

test(
  "PG-043-T031 actual Repeatable Read ordered rows across commit and rollback",
  { timeout: 90000 },
  async (t) => {
    const target = ownedTarget()
    process.env.JWT_SECRET = randomBytes(32).toString("base64url")
    const observer = new pg.Client({
      connectionString: target,
      connectionTimeoutMillis: 3000,
      statement_timeout: 3000,
    })
    await observer.connect()
    t.after(() => observer.end())
    const identitySql =
      "SELECT current_database() AS db,current_user AS role,pg_backend_pid() AS pid,current_setting('server_version') AS version,host(inet_server_addr()) AS address"
    const observed = (await observer.query<Identity>(identitySql)).rows[0]
    assert.equal(observed.db, "pg043_disposable")
    assert.equal(observed.role, "pg043_owner")
    assert.match(observed.version, /^16\./)
    assert.equal(observed.address, process.env.PG043_NATIVE_ADDRESS)
    const connect = PrismaPg.prototype.connect
    let hold:
      | {
          started: ReturnType<typeof deferred>
          release: ReturnType<typeof deferred>
          snapshots: { ordinal: number; phase: string; meta: Snapshot }[]
        }
      | undefined
    let ordinal = 0
    PrismaPg.prototype.connect = async function () {
      const adapter = await connect.call(this)
      const start = adapter.startTransaction.bind(adapter)
      adapter.startTransaction = async (...args) => {
        const tx = await start(...args)
        const current = ++ordinal
        const raw = tx.queryRaw.bind(tx)
        const active = hold
        tx.queryRaw = async (query) => {
          const logQuery = query.sql.includes('"ServiceOperationLog"')
          const actorQuery = /FROM (?:"public"\.)?"User"/i.test(query.sql)
          const actorPhase = actorQuery
            ? /\bILIKE\b/i.test(query.sql)
              ? "lookup"
              : "hydrate"
            : null
          const phase =
            logQuery && /\bCOUNT\s*\(/i.test(query.sql)
              ? "matched"
              : logQuery && /\bORDER BY\b/i.test(query.sql)
                ? "expanded"
                : actorPhase
          const result = await raw(query)
          if (active && phase) {
            const meta = await raw({
              sql: "SELECT pg_backend_pid() AS pid,current_setting('transaction_isolation') AS level,pg_current_snapshot()::text AS snapshot",
              args: [],
              argTypes: [],
            })
            const [pid, level, snapshot] = meta.rows[0]
            assert.equal(typeof pid, "number")
            assert.equal(typeof level, "string")
            assert.equal(typeof snapshot, "string")
            active.snapshots.push({
              ordinal: current,
              phase,
              meta: {
                pid: Number(pid),
                level: String(level),
                snapshot: String(snapshot),
              },
            })
            if (phase === "matched") {
              active.started.resolve()
              const deadline = AbortSignal.timeout(3000)
              await Promise.race([
                active.release.promise,
                new Promise<never>((_resolve, reject) =>
                  deadline.addEventListener(
                    "abort",
                    () => reject(deadline.reason),
                    { once: true },
                  ),
                ),
              ])
            }
          }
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
    const reader = await account(prisma, "pg043-native-reader", "SUPERADMIN")
    const old = new Date(Date.now() - 60_000)
    const newTime = new Date(old.getTime() + 1000)
    const lower = new Date(old.getTime() - 1000).toISOString()
    const upper = new Date(newTime.getTime() + 1000).toISOString()
    for (const legacy of [false, true]) {
      for (const commit of [true, false]) {
        const prefix = `${legacy ? "legacy" : "ordered"}-${commit ? "commit" : "rollback"}-`
        const actor = await account(prisma, prefix + "actor", "STAFF")
        await prisma.user.update({
          where: { id: actor.user.id },
          data: { fullName: "Snapshot Quartz" },
        })
        const ids = (
          legacy
            ? ["L02", "L01"]
            : Array.from(
                { length: 26 },
                (_, index) => "A" + String(26 - index).padStart(2, "0"),
              )
        ).map((id) => prefix + id)
        const writerId = prefix + (legacy ? "L03" : "B99")
        const trace = randomUUID()
        const seed = {
          event: "SERVICE_STATUS_CHANGED",
          source: "catalog",
          outcome: "SUCCESS",
          correlationId: trace,
          actorId: actor.user.id,
          actorName: legacy ? null : "Recorded Actor",
          actorRole: "STAFF" as const,
          changes: [
            {
              field: "Availability",
              before: "Available",
              after: "Unavailable",
            },
          ],
        }
        await prisma.serviceOperationLog.createMany({
          data: ids.map((id) => ({ ...seed, id, createdAt: old })),
        })
        const independent = async () => {
          const rows = (
            await observer.query(
              'SELECT id,"actorId","actorName","actorRole" FROM "ServiceOperationLog" WHERE "correlationId" = $1 ORDER BY "createdAt" DESC,id DESC',
              [trace],
            )
          ).rows
          const names = (
            await observer.query(
              'SELECT "fullName" FROM "User" WHERE id = $1',
              [actor.user.id],
            )
          ).rows
          return { rows, names }
        }
        const expectState = async (ordered: string[], name: string) => {
          assert.deepEqual(await independent(), {
            rows: ordered.map((id) => ({
              id,
              actorId: actor.user.id,
              actorName: seed.actorName,
              actorRole: "STAFF",
            })),
            names: [{ fullName: name }],
          })
        }
        await expectState(ids, "Snapshot Quartz")
        const read = async (page: number, search?: string) =>
          json<History>(
            await request(
              origin,
              reader,
              "/api/service-operation-logs?" +
                new URLSearchParams({
                  correlationId: trace,
                  from: lower,
                  to: upper,
                  page: String(page),
                  ...(search ? { search } : {}),
                }),
            ),
          )
        // Acquire connections and compile representative queries before holding a snapshot.
        await read(legacy ? 1 : 2, legacy ? "Quartz" : undefined)
        const writer = new pg.Client({
          connectionString: target,
          connectionTimeoutMillis: 3000,
          statement_timeout: 3000,
        })
        await writer.connect()
        const writerIdentity = (await writer.query<Identity>(identitySql))
          .rows[0]
        try {
          assert.equal(writerIdentity.db, observed.db)
          assert.equal(writerIdentity.role, observed.role)
          assert.equal(writerIdentity.version, observed.version)
          assert.equal(writerIdentity.address, observed.address)
          assert.notEqual(writerIdentity.pid, observed.pid)
          const barrier = {
            started: deferred(),
            release: deferred(),
            snapshots: [] as {
              ordinal: number
              phase: string
              meta: Snapshot
            }[],
          }
          hold = barrier
          const held = read(legacy ? 1 : 2, legacy ? "Quartz" : undefined)
          try {
            await Promise.race([
              barrier.started.promise,
              held.then(() => {
                throw new Error("Reader returned before count latch")
              }),
            ])
            hold = undefined
            const readerPid = barrier.snapshots[0].meta.pid
            assert.notEqual(readerPid, writerIdentity.pid)
            assert.notEqual(readerPid, observed.pid)
            await writer.query("BEGIN")
            try {
              if (legacy)
                await writer.query(
                  'UPDATE "User" SET "fullName" = $1 WHERE id = $2',
                  ["Snapshot Amber", actor.user.id],
                )
              await writer.query(
                'INSERT INTO "ServiceOperationLog" (id,event,source,outcome,"correlationId","actorId","actorName","actorRole",changes,"createdAt") VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
                [
                  writerId,
                  seed.event,
                  seed.source,
                  seed.outcome,
                  trace,
                  seed.actorId,
                  seed.actorName,
                  seed.actorRole,
                  JSON.stringify(seed.changes),
                  newTime,
                ],
              )
              await writer.query(commit ? "COMMIT" : "ROLLBACK")
            } catch (error) {
              await writer.query("ROLLBACK")
              throw error
            }
            await expectState(
              commit ? [writerId, ...ids] : ids,
              legacy && commit ? "Snapshot Amber" : "Snapshot Quartz",
            )
          } finally {
            hold = undefined
            barrier.release.resolve()
            await held.catch(() => undefined)
          }
          const first = await held
          const phases = legacy
            ? ["lookup", "matched", "expanded", "hydrate"]
            : ["matched", "expanded"]
          assert.deepEqual(
            barrier.snapshots.map(({ phase }) => phase),
            phases,
          )
          const [initial] = barrier.snapshots
          for (const stage of barrier.snapshots) {
            assert.equal(stage.ordinal, initial.ordinal)
            assert.deepEqual(stage.meta, initial.meta)
            assert.equal(stage.meta.level, "repeatable read")
          }
          function verify(
            result: History,
            expectedIds: string[],
            total: number,
            page: number,
            name: string,
          ) {
            assert.equal(result.total, total)
            assert.equal(result.page, page)
            assert.deepEqual(
              result.events.map(({ id }) => id),
              expectedIds,
            )
            for (const event of result.events) {
              assert.deepEqual(event.actor, {
                id: actor.user.id,
                name,
                role: "STAFF",
                attribution: legacy ? "CURRENT" : "RECORDED",
              })
              assert.deepEqual(event.changes, seed.changes)
            }
          }
          if (legacy) {
            verify(first, ids, 2, 1, "Snapshot Quartz")
            verify(
              await read(1, "Quartz"),
              commit ? [] : ids,
              commit ? 0 : 2,
              1,
              "Snapshot Quartz",
            )
            verify(
              await read(1, "Amber"),
              commit ? [writerId, ...ids] : [],
              commit ? 3 : 0,
              1,
              "Snapshot Amber",
            )
          } else {
            verify(first, ids.slice(25), 26, 2, "Recorded Actor")
            const fresh = commit ? [writerId, ...ids] : ids
            verify(
              await read(2),
              fresh.slice(25),
              fresh.length,
              2,
              "Recorded Actor",
            )
            verify(
              await read(1),
              fresh.slice(0, 25),
              fresh.length,
              1,
              "Recorded Actor",
            )
          }
          await expectState(
            commit ? [writerId, ...ids] : ids,
            legacy && commit ? "Snapshot Amber" : "Snapshot Quartz",
          )
          t.diagnostic(
            JSON.stringify({
              lane: legacy ? "legacy" : "ordered",
              commit,
              phases,
              transaction: initial.ordinal,
              reader: initial.meta,
              writerPid: writerIdentity.pid,
              observerPid: observed.pid,
            }),
          )
        } finally {
          await writer.end()
        }
      }
    }
  },
)
