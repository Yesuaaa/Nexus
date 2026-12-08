import assert from "node:assert/strict"
import { randomBytes } from "node:crypto"
import { test, type TestContext } from "node:test"
import { PrismaPg } from "@prisma/adapter-pg"
import pg from "pg"
import { createApp } from "../../../src/app.js"
import { disconnectPrisma, getPrisma } from "../../../src/lib/db.js"
import { requirePg036Isolation } from "../../support/pg036-payroll-documents.js"
import { closeServer, listen } from "../../support/pglite-app.js"
import { seedPg052 } from "../../support/pg052-client-deliverable.js"

function gate() {
  let release!: () => void
  const promise = new Promise<void>((resolve) => {
    release = resolve
  })
  return { promise, release }
}
function bounded<T>(promise: Promise<T>) {
  const signal = AbortSignal.timeout(12000)
  return Promise.race([
    promise,
    new Promise<never>((_, reject) =>
      signal.addEventListener("abort", () => reject(signal.reason), {
        once: true,
      }),
    ),
  ])
}

type Trace = {
  sql: string
  ordinal: number
  pid: number
  isolation: string
  snapshot: string
  xid: string | null
}
type Observe = (trace: Trace) => Promise<void>
async function native(t: TestContext, prefix: string) {
  requirePg036Isolation()
  assert.equal(process.env.PG052_NATIVE_OWNED, "1")
  assert.equal(process.env.PG052_NATIVE_PORT, "35752")
  const password = process.env.PG052_NATIVE_PASSWORD ?? ""
  assert.match(password, /^[a-f0-9]{32}$/)
  const uri = `postgresql://pg052_owner:${password}@127.0.0.1:35752/pg052_disposable?sslmode=disable`
  assert.ok(process.env.DATABASE_URL === uri && process.env.DIRECT_URL === uri)
  assert.equal(process.env.SHADOW_DATABASE_URL, undefined)
  const options = {
    connectionString: uri,
    connectionTimeoutMillis: 3000,
    statement_timeout: 18000,
  }
  const observer = new pg.Client(options)
  const writer = new pg.Client(options)
  const connect = PrismaPg.prototype.connect
  const cleanup: { closeServer?: () => Promise<void> } = {}
  t.after(async () => {
    PrismaPg.prototype.connect = connect
    await cleanup.closeServer?.()
    await disconnectPrisma()
    await observer.end()
    await writer.end()
  })
  await observer.connect()
  await writer.connect()
  const identity =
    "SELECT current_database() AS db,current_user AS actor,pg_backend_pid() AS pid,current_setting('server_version_num')::integer AS version"
  const sessions: number[] = []
  for (const client of [observer, writer]) {
    const { rows } = await client.query(identity)
    const row = rows[0]
    assert.equal(row.db, "pg052_disposable")
    assert.equal(row.actor, "pg052_owner")
    assert.ok(row.version >= 160000 && row.version < 170000)
    sessions.push(Number(row.pid))
  }
  assert.notEqual(sessions[0], sessions[1])
  let observerCallback: Observe | undefined
  let ordinal = 0
  PrismaPg.prototype.connect = async function () {
    const adapter = await connect.call(this)
    const start = adapter.startTransaction.bind(adapter)
    adapter.startTransaction = async (...args) => {
      const tx = await start(...args)
      const id = ++ordinal
      const raw = tx.queryRaw.bind(tx)
      const exec = tx.executeRaw.bind(tx)
      const observe = async (sql: string) => {
        const cb = observerCallback
        if (!cb) return
        const result = await raw({
          sql: "SELECT pg_backend_pid(),current_setting('transaction_isolation'),pg_current_snapshot()::text,pg_current_xact_id_if_assigned()::text",
          args: [],
          argTypes: [],
        })
        const [pid, isolation, snapshot, xid] = result.rows[0]
        assert.ok(!sessions.includes(Number(pid)))
        await cb({
          sql,
          ordinal: id,
          pid: Number(pid),
          isolation: String(isolation),
          snapshot: String(snapshot),
          xid: xid === null ? null : String(xid),
        })
      }
      tx.queryRaw = async (query) => {
        const result = await raw(query)
        await observe(query.sql)
        return result
      }
      tx.executeRaw = async (query) => {
        const result = await exec(query)
        await observe(query.sql)
        return result
      }
      return tx
    }
    return adapter
  }
  process.env.JWT_SECRET = randomBytes(32).toString("base64url")
  const prisma = getPrisma()!
  const f = await seedPg052(prisma, prefix)
  const { origin, server } = await listen(createApp())
  cleanup.closeServer = () => closeServer(server)
  function request(
    path: string,
    decision?: { decision: string; note?: string },
  ) {
    return fetch(origin + "/api" + path, {
      method: decision ? "POST" : "GET",
      headers: {
        authorization: "Bearer " + f.owner.token,
        ...(decision ? { "content-type": "application/json" } : {}),
      },
      body: decision ? JSON.stringify(decision) : undefined,
      signal: AbortSignal.timeout(20000),
    })
  }
  return {
    f,
    prisma,
    observer,
    writer,
    request,
    observe(cb?: Observe) {
      observerCallback = cb
    },
  }
}

async function blocker(observer: pg.Client, holder: number) {
  const until = performance.now() + 8000
  while (performance.now() < until) {
    const result = await observer.query(
      "SELECT pid FROM pg_stat_activity WHERE $1 = ANY(pg_blocking_pids(pid)) AND query LIKE $2",
      [holder, "%FOR UPDATE%"],
    )
    if (result.rows.length) return Number(result.rows[0].pid)
    await new Promise((resolve) => setTimeout(resolve, 25))
  }
  assert.fail("No independently observed production lock waiter")
}

test(
  "PG-052-T025 native concurrent review commit and rollback",
  { timeout: 120000 },
  async (t) => {
    const db = await native(t, "pg052-write")
    const { f, observer, request } = db
    for (const rollback of [false, true]) {
      const child = await f.child(
        f.p,
        rollback ? "native-review-abort" : "native-review-commit",
      )
      const held = gate()
      const resume = gate()
      const traces: Trace[] = []
      let holder: Trace | undefined
      let observedUncommittedAudit = false
      const before = await db.prisma.project.findUniqueOrThrow({
        where: { id: f.p.id },
      })
      db.observe(async (trace) => {
        traces.push(trace)
        if (!holder && /FOR UPDATE/i.test(trace.sql)) {
          holder = trace
          held.release()
          await bounded(resume.promise)
        }
        if (
          trace.ordinal === holder?.ordinal &&
          /INSERT INTO .*"ProjectManagementLog"/i.test(trace.sql)
        ) {
          const audit = await observer.query(
            'SELECT count(*)::int AS n FROM "ProjectManagementLog" WHERE "targetId"=$1 AND outcome=$2',
            [child.milestone.id, "SUCCESS"],
          )
          assert.equal(audit.rows[0].n, 0)
          observedUncommittedAudit = true
          if (rollback)
            throw new Error(
              "PG-052 native injected rollback after audit insert",
            )
        }
      })
      const first = request(child.path + "/review", {
        decision: "APPROVED",
        note: "first",
      })
      let waiter: Promise<Response> | undefined
      try {
        await bounded(held.promise)
        assert.ok(holder)
        waiter = request(child.path + "/review", {
          decision: "REVISION_REQUESTED",
          note: "waiter",
        })
        const waiterPid = await blocker(observer, (holder as Trace).pid)
        assert.notEqual(waiterPid, (holder as Trace).pid)
        assert.equal(
          (
            await observer.query(
              'SELECT count(*)::int AS n FROM "ProjectDeliverableClientReview" WHERE "milestoneId" = $1',
              [child.milestone.id],
            )
          ).rows[0].n,
          0,
        )
        resume.release()
        assert.equal((await first).status, rollback ? 500 : 200)
        assert.equal((await waiter).status, rollback ? 200 : 409)
        const secondLock = traces.find(
          (trace) => /FOR UPDATE/i.test(trace.sql) && trace.pid === waiterPid,
        )
        assert.ok(secondLock)
        assert.notEqual(secondLock.ordinal, (holder as Trace).ordinal)
        assert.equal(secondLock.isolation, "read committed")
        assert.equal((holder as Trace).isolation, "read committed")
        assert.equal(observedUncommittedAudit, true)
        const winner = rollback ? secondLock : (holder as Trace)
        const writes = traces.filter(
          (trace) => trace.ordinal === winner.ordinal,
        )
        const order = [
          /FOR UPDATE/i,
          /SELECT .*"ProjectMilestone"/i,
          /INSERT INTO .*"ProjectDeliverableClientReview"/i,
          /UPDATE .*"Project"/i,
          /INSERT INTO .*"ProjectManagementLog"/i,
          /^COMMIT$/i,
        ].map((matcher) => writes.findIndex((trace) => matcher.test(trace.sql)))
        assert.ok(
          order.every(
            (index, offset) =>
              index >= 0 && (offset === 0 || index > order[offset - 1]),
          ),
        )
        assert.ok(
          traces
            .slice(traces.indexOf(writes[order[5]]) + 1)
            .some(
              (trace) =>
                trace.ordinal !== winner.ordinal &&
                trace.isolation === "repeatable read" &&
                /SELECT .*"Project"/.test(trace.sql),
            ),
        )
        const committed = await observer.query(
          'SELECT "clientId", "workflowFileId", status, note FROM "ProjectDeliverableClientReview" WHERE "milestoneId" = $1',
          [child.milestone.id],
        )
        assert.deepEqual(committed.rows, [
          {
            clientId: f.owner.user.id,
            workflowFileId: child.file.id,
            status: rollback ? "REVISION_REQUESTED" : "APPROVED",
            note: rollback ? "waiter" : "first",
          },
        ])
        const audit = await observer.query(
          'SELECT "actorId", "projectId", event FROM "ProjectManagementLog" WHERE "targetId" = $1 AND outcome = $2',
          [child.milestone.id, "SUCCESS"],
        )
        assert.deepEqual(audit.rows, [
          {
            actorId: f.owner.user.id,
            projectId: f.p.id,
            event: "DELIVERABLE_CLIENT_REVIEWED",
          },
        ])
        const bytes = await observer.query(
          'SELECT data FROM "WorkflowFile" WHERE id = $1',
          [child.file.id],
        )
        assert.deepEqual(bytes.rows[0].data, child.bytes)
        const updated = await db.prisma.project.findUniqueOrThrow({
          where: { id: f.p.id },
        })
        assert.ok(updated.updatedAt > before.updatedAt)
        assert.deepEqual({ ...updated, updatedAt: before.updatedAt }, before)
        assert.deepEqual(
          await db.prisma.projectMilestone.findUniqueOrThrow({
            where: { id: child.milestone.id },
          }),
          child.milestone,
        )
        t.diagnostic(JSON.stringify(traces))
      } finally {
        resume.release()
        await Promise.allSettled(waiter ? [first, waiter] : [first])
        db.observe()
      }
    }
  },
)

type Details = { deliverables: { id: string; workflowFile: { id: string } }[] }

test(
  "PG-052-T026 native metadata snapshot and current-file selection",
  { timeout: 120000 },
  async (t) => {
    const db = await native(t, "pg052-read")
    const { f, observer, writer, request } = db
    for (const rollback of [false, true]) {
      const child = await f.child(
        f.p,
        rollback ? "native-meta-abort" : "native-meta-commit",
        { order: -5 },
      )
      const replacement = await f.child(
        f.p,
        rollback ? "native-replacement-abort" : "native-replacement-commit",
        { order: -4 },
      )
      await db.prisma.projectMilestone.update({
        where: { id: replacement.milestone.id },
        data: { workflowFileId: null },
      })
      const projection = await observer.query<{ id: string; file: string }>(
        'SELECT m.id, f.id AS file FROM "ProjectMilestone" m JOIN "WorkflowFile" f ON f.id=m."workflowFileId" WHERE m."projectId"=$1 AND m."deliveryStatus"=$2 AND f."clientVisible" ORDER BY m."displayOrder",m.id',
        [f.p.id, "SENT_TO_CLIENT"],
      )
      const observed: Trace[] = []
      const held = gate()
      const resume = gate()
      let readTx: Trace | undefined
      db.observe(async (trace) => {
        observed.push(trace)
        if (
          !readTx &&
          trace.isolation === "repeatable read" &&
          /"Project"/.test(trace.sql)
        ) {
          readTx = trace
          held.release()
          await bounded(resume.promise)
        }
      })
      const pending = request("/projects/" + f.p.id)
      let review: Promise<Response> | undefined
      try {
        await bounded(held.promise)
        await writer.query("BEGIN")
        const holder = Number(
          (await writer.query("SELECT pg_backend_pid() AS pid")).rows[0].pid,
        )
        await writer.query(
          'SELECT id FROM "Project" WHERE id = $1 FOR UPDATE',
          [f.p.id],
        )
        await writer.query(
          'UPDATE "ProjectMilestone" SET "workflowFileId" = $1 WHERE id = $2',
          [replacement.file.id, child.milestone.id],
        )
        review = request(child.path + "/review", { decision: "APPROVED" })
        await blocker(observer, holder)
        await writer.query(rollback ? "ROLLBACK" : "COMMIT")
        resume.release()
        const original = await pending
        assert.equal(original.status, 200)
        assert.equal((await review).status, 200)
        const dto = (await original.json()) as Details
        assert.deepEqual(
          dto.deliverables.map((row) => ({
            id: row.id,
            file: row.workflowFile.id,
          })),
          projection.rows,
        )
        const heldFile = dto.deliverables.find(
          (row) => row.id === child.milestone.id,
        )
        assert.equal(heldFile?.workflowFile.id, child.file.id)
        const current = rollback ? child : replacement
        const response = await request("/projects/" + f.p.id)
        assert.equal(response.status, 200)
        const fresh = (await response.json()) as Details
        assert.deepEqual(
          fresh.deliverables.map((row) => ({
            id: row.id,
            file: row.workflowFile.id,
          })),
          projection.rows.map((row) =>
            row.id === child.milestone.id
              ? { id: row.id, file: current.file.id }
              : row,
          ),
        )
        assert.equal(
          fresh.deliverables.find((row) => row.id === child.milestone.id)
            ?.workflowFile.id,
          current.file.id,
        )
        const file = await request(child.path + "/file")
        assert.equal(file.status, 200)
        assert.deepEqual(Buffer.from(await file.arrayBuffer()), current.bytes)
        const saved = await observer.query(
          'SELECT "workflowFileId", "clientId" FROM "ProjectDeliverableClientReview" WHERE "milestoneId" = $1',
          [child.milestone.id],
        )
        assert.deepEqual(saved.rows, [
          { workflowFileId: current.file.id, clientId: f.owner.user.id },
        ])
        const originalBytes = await observer.query(
          'SELECT data FROM "WorkflowFile" WHERE id = $1',
          [child.file.id],
        )
        assert.deepEqual(originalBytes.rows[0].data, child.bytes)
        const initial = readTx as Trace | undefined
        assert.ok(initial)
        const nested = observed.find(
          (trace) =>
            trace.ordinal === initial.ordinal &&
            /"ProjectMilestone"/.test(trace.sql),
        )
        assert.ok(nested)
        assert.equal(nested.isolation, "repeatable read")
        assert.equal(nested.snapshot, initial.snapshot)
        t.diagnostic(JSON.stringify(observed))
      } finally {
        await writer.query("ROLLBACK")
        resume.release()
        await Promise.allSettled(review ? [pending, review] : [pending])
        db.observe()
      }
    }
  },
)
