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
  assert.equal(process.env.PG042_NATIVE_OWNED, "1")
  assert.equal(process.env.DATABASE_POOL_MAX, "4")
  assert.match(process.env.PG042_NATIVE_PASSWORD ?? "", /^[a-f0-9]{32}$/)
  assert.match(process.env.PG042_NATIVE_PORT ?? "", /^[1-9]\d{3,4}$/)
  const target =
    "postgresql://pg042_owner:" +
    process.env.PG042_NATIVE_PASSWORD +
    "@127.0.0.1:" +
    process.env.PG042_NATIVE_PORT +
    "/pg042_disposable?sslmode=disable"
  assert.ok(
    process.env.DATABASE_URL === target && process.env.DIRECT_URL === target,
    "Native targets must match the verified owned URI",
  )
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
    actor: { name: string; role: string }
    changes: unknown[]
  }[]
}

test(
  "PG-042-T028 actual Repeatable Read ordered rows across commit and rollback",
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
    assert.equal(observed.db, "pg042_disposable")
    assert.equal(observed.role, "pg042_owner")
    assert.match(observed.version, /^16\./)
    assert.equal(observed.address, process.env.PG042_NATIVE_ADDRESS)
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
          const logQuery = query.sql.includes('"ProjectManagementLog"')
          const phase =
            logQuery && /\bCOUNT\s*\(/i.test(query.sql)
              ? "matched"
              : logQuery && /\bORDER BY\b/i.test(query.sql)
                ? "expanded"
                : null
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
    const reader = await account(prisma, "pg042-native-reader", "SUPERADMIN")
    const client = await account(prisma, "pg042-native-client", "USER")
    const old = new Date(Date.now() - 60000)
    const newTime = new Date(old.getTime() + 1000)
    const upper = new Date().toISOString()
    const rollback = new Error("Intentional PG042 writer rollback")
    for (const commit of [true, false]) {
      const prefix = commit ? "commit-" : "rollback-"
      const project = await prisma.project.create({
        data: {
          clientId: client.user.id,
          name: "Synthetic snapshot",
          status: "IN_PROGRESS",
        },
      })
      const ascending = Array.from(
        { length: 26 },
        (_, index) => prefix + "A" + String(index + 1).padStart(2, "0"),
      )
      const ids = [...ascending].reverse()
      const writerId = prefix + "B99"
      const trace = randomUUID()
      const seed = {
        projectId: project.id,
        projectName: project.name,
        event: "TASK_STATUS_CHANGED",
        source: "planning",
        outcome: "SUCCESS",
        correlationId: trace,
        actorId: reader.user.id,
        actorName: "Recorded Reader",
        actorRole: "SUPERADMIN" as const,
        changes: [{ field: "Status", before: "In progress", after: "Done" }],
      }
      await prisma.projectManagementLog.createMany({
        data: ascending.map((id) => ({ ...seed, id, createdAt: old })),
      })
      const sql =
        'SELECT id FROM "ProjectManagementLog" WHERE "projectId" = $1 ORDER BY "createdAt" DESC,id DESC'
      const independent = async () =>
        (await observer.query<{ id: string }>(sql, [project.id])).rows.map(
          ({ id }) => id,
        )
      const baseline = await observer.query(
        'SELECT * FROM "Project" WHERE id=$1',
        [project.id],
      )
      assert.deepEqual(await independent(), ids)
      const read = async (page: number) =>
        json<History>(
          await request(
            origin,
            reader,
            "/api/project-management-logs?" +
              new URLSearchParams({
                projectId: project.id,
                to: upper,
                page: String(page),
              }),
          ),
        )
      const barrier = {
        started: deferred(),
        release: deferred(),
        snapshots: [] as { ordinal: number; phase: string; meta: Snapshot }[],
      }
      hold = barrier
      const held = read(2)
      try {
        await Promise.race([
          barrier.started.promise,
          held.then(() => {
            throw new Error("Reader returned before count latch")
          }),
        ])
        hold = undefined
        const write = prisma.$transaction(async (tx) => {
          const [writer] = await tx.$queryRaw<
            Identity[]
          >`SELECT pg_backend_pid() AS pid`
          assert.notEqual(writer.pid, barrier.snapshots[0].meta.pid)
          assert.notEqual(writer.pid, observed.pid)
          await tx.projectManagementLog.create({
            data: { ...seed, id: writerId, createdAt: newTime },
          })
          if (!commit) throw rollback
        })
        if (commit) await write
        else await assert.rejects(write, (error) => error === rollback)
        assert.deepEqual(await independent(), commit ? [writerId, ...ids] : ids)
      } finally {
        hold = undefined
        barrier.release.resolve()
      }
      const first = await held
      const fresh = await read(2)
      const top = await read(1)
      assert.deepEqual(
        barrier.snapshots.map((x) => x.phase),
        ["matched", "expanded"],
      )
      assert.equal(barrier.snapshots[0].ordinal, barrier.snapshots[1].ordinal)
      assert.deepEqual(barrier.snapshots[0].meta, barrier.snapshots[1].meta)
      assert.equal(barrier.snapshots[0].meta.level, "repeatable read")
      assert.equal(first.total, 26)
      assert.equal(first.page, 2)
      assert.deepEqual(
        first.events.map((x) => x.id),
        [ids[25]],
      )
      assert.deepEqual(first.events[0].changes, seed.changes)
      assert.equal(first.events[0].actor.name, "Recorded Reader")
      assert.equal(first.events[0].actor.role, "SUPERADMIN")
      assert.equal(fresh.total, commit ? 27 : 26)
      assert.equal(fresh.page, 2)
      assert.deepEqual(
        fresh.events.map((x) => x.id),
        commit ? ids.slice(24) : ids.slice(25),
      )
      assert.deepEqual(
        top.events.map((x) => x.id),
        (commit ? [writerId, ...ids] : ids).slice(0, 25),
      )
      assert.deepEqual(await independent(), commit ? [writerId, ...ids] : ids)
      assert.deepEqual(
        (
          await observer.query('SELECT * FROM "Project" WHERE id=$1', [
            project.id,
          ])
        ).rows,
        baseline.rows,
      )
      t.diagnostic(suffixDiagnostic(commit, barrier.snapshots[0].ordinal))
    }
  },
)

function suffixDiagnostic(commit: boolean, ordinal: number) {
  return `${commit ? "commit" : "rollback"}: reader transaction ${ordinal}, two ordered production queries, direct response-array comparison`
}
