import assert from "node:assert/strict"
import { randomBytes } from "node:crypto"
import { test, type TestContext } from "node:test"
import { PrismaPg } from "@prisma/adapter-pg"
import pg from "pg"
import { createApp } from "../../../src/app.js"
import { disconnectPrisma, getPrisma } from "../../../src/lib/db.js"
import { requirePg036Isolation } from "../../support/pg036-payroll-documents.js"
import { closeServer, listen } from "../../support/pglite-app.js"
import {
  details,
  fixture,
  json,
  request,
  snapshot,
  target,
  type Detail,
} from "../../support/pg051-project-details.js"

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
async function native(t: TestContext) {
  requirePg036Isolation()
  assert.equal(process.env.PG051_NATIVE_OWNED, "1")
  assert.equal(process.env.PG051_NATIVE_PORT, "35751")
  const password = process.env.PG051_NATIVE_PASSWORD ?? ""
  assert.match(password, /^[a-f0-9]{32}$/)
  const uri = `postgresql://pg051_owner:${password}@127.0.0.1:35751/pg051_disposable?sslmode=disable`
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
    assert.equal(row.db, "pg051_disposable")
    assert.equal(row.actor, "pg051_owner")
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
  const actors = await fixture(prisma)
  const { origin, server } = await listen(createApp())
  cleanup.closeServer = () => closeServer(server)
  return {
    prisma,
    actors,
    observer,
    writer,
    observe: (callback?: Observe) => {
      observerCallback = callback
    },
    call: (token: string, path = target, method = "GET", body?: unknown) =>
      request(origin, token, path, method, body),
  }
}

test(
  "PG-051-T030 observes actual detail transaction through independent commit and rollback",
  { timeout: 120000 },
  async (t) => {
    const { prisma, actors, writer, observer, observe, call } = await native(t)
    for (const [kind, outcome] of [
      ["owner", "ROLLBACK"],
      ["owner", "COMMIT"],
      ["assigned", "ROLLBACK"],
      ["assigned", "COMMIT"],
    ] as const) {
      await prisma.project.update({
        where: { id: "p2" },
        data: { clientId: actors.a.user.id },
      })
      await prisma.projectNoteRevision.update({
        where: { id: "n1" },
        data: { content: "Synthetic note n1" },
      })
      await prisma.projectStaff.upsert({
        where: {
          projectId_employeeId: { projectId: "p2", employeeId: "pg050-s" },
        },
        update: {},
        create: {
          projectId: "p2",
          employeeId: "pg050-s",
          approvedById: actors.head.user.id,
        },
      })
      const actor = kind === "owner" ? actors.a : actors.staff
      const baseline = await json<Detail>(await call(actor.token), 200)
      const domainBefore = await snapshot(prisma)
      const hold = gate(),
        ready = gate()
      const records: Trace[] = []
      let readerId: number | undefined
      observe(async (trace) => {
        if (
          readerId === undefined &&
          /SELECT/i.test(trace.sql) &&
          trace.sql.includes('"Project"')
        ) {
          readerId = trace.ordinal
          records.push(trace)
          ready.release()
          await bounded(hold.promise)
        } else if (trace.ordinal === readerId) records.push(trace)
      })
      const pending = call(actor.token)
      void pending.catch(() => {})
      try {
        await bounded(
          Promise.race([
            ready.promise,
            pending.then(() => {
              throw new Error("Detail finished before hold")
            }),
          ]),
        )
        await writer.query("BEGIN")
        try {
          if (kind === "owner") {
            await writer.query(
              'UPDATE "Project" SET "clientId"=$1 WHERE id=$2',
              [actors.b.user.id, "p2"],
            )
            await writer.query(
              'UPDATE "ProjectNoteRevision" SET content=$1 WHERE id=$2',
              ["Independent new note", "n1"],
            )
          } else
            await writer.query(
              'DELETE FROM "ProjectStaff" WHERE "projectId"=$1 AND "employeeId"=$2',
              ["p2", "pg050-s"],
            )
          assert.equal((await writer.query(outcome)).command, outcome)
        } catch (e) {
          await writer.query("ROLLBACK")
          throw e
        }
        const state = await observer.query(
          'SELECT "clientId" FROM "Project" WHERE id=$1',
          ["p2"],
        )
        assert.equal(
          state.rows[0].clientId,
          kind === "owner" && outcome === "COMMIT"
            ? actors.b.user.id
            : actors.a.user.id,
        )
        const assigned = await observer.query(
          'SELECT id FROM "ProjectStaff" WHERE "projectId"=$1 AND "employeeId"=$2',
          ["p2", "pg050-s"],
        )
        assert.equal(
          assigned.rowCount,
          kind === "assigned" && outcome === "COMMIT" ? 0 : 1,
        )
        const persistedNote = await observer.query(
          'SELECT content FROM "ProjectNoteRevision" WHERE id=$1',
          ["n1"],
        )
        assert.equal(
          persistedNote.rows[0].content,
          kind === "owner" && outcome === "COMMIT"
            ? "Independent new note"
            : "Synthetic note n1",
        )
      } finally {
        hold.release()
      }
      const held = await json<Detail>(await bounded(pending), 200)
      observe()
      assert.deepEqual(held, baseline)
      const domainAfter = await snapshot(prisma)
      if (outcome === "ROLLBACK") assert.deepEqual(domainAfter, domainBefore)
      else {
        const unchanged = (state: Awaited<ReturnType<typeof snapshot>>) => ({
          ...state,
          projects: state.projects.filter((row) => row.id !== "p2"),
          assignments: state.assignments.filter(
            (row) => !(row.projectId === "p2" && row.employeeId === "pg050-s"),
          ),
          noteRevisions: state.noteRevisions.filter((row) => row.id !== "n1"),
        })
        assert.deepEqual(unchanged(domainAfter), unchanged(domainBefore))
      }
      assert.ok(records.length >= 3)
      assert.ok(records[0]?.sql.includes('"Project"'))
      const countStages = records.filter(
        (x) => /COUNT/i.test(x.sql) && x.sql.includes('"Project"'),
      )
      assert.equal(countStages.length, 2)
      for (const stage of records) {
        assert.equal(stage.isolation, "repeatable read")
        assert.equal(stage.ordinal, readerId)
        assert.equal(stage.snapshot, records[0]?.snapshot)
        assert.equal(stage.xid, records[0]?.xid)
      }
      const fresh = await call(actor.token)
      if (outcome === "ROLLBACK")
        assert.deepEqual(await json<Detail>(fresh, 200), baseline)
      else {
        await json(fresh, 404)
        if (kind === "owner") {
          const peer = await json<Detail>(await call(actors.b.token), 200)
          assert.equal(peer.id, "p2")
          assert.match(JSON.stringify(peer.notes), /Independent new note/)
        }
      }
      t.diagnostic(
        JSON.stringify({
          kind,
          outcome,
          records,
          ids: held.notes.map((x) => x.id),
          milestones: held.milestones.map((x) => x.id),
        }),
      )
    }
  },
)

test(
  "PG-051-T031 observes contention, independent rollback, and persisted writes",
  { timeout: 120000 },
  async (t) => {
    const { prisma, actors, observer, observe, call } = await native(t)
    const write = (text: string) =>
      call(actors.a.token, target + "/change-requests", "POST", {
        details: text,
      })
    for (const rollback of [false, true]) {
      await prisma.projectChangeRequest.deleteMany({
        where: { projectId: "p2" },
      })
      await prisma.projectManagementLog.deleteMany({
        where: { projectId: "p2" },
      })
      const ready = gate(),
        resume = gate()
      let holder: Trace | undefined
      const traces: Trace[] = []
      observe(async (trace) => {
        if (
          !holder &&
          /FOR UPDATE/i.test(trace.sql) &&
          trace.sql.includes('"Project"')
        ) {
          holder = trace
          traces.push(trace)
          ready.release()
          await bounded(resume.promise)
        } else if (holder?.ordinal === trace.ordinal) {
          traces.push(trace)
          if (
            rollback &&
            trace.sql.includes('"ProjectManagementLog"') &&
            /INSERT/i.test(trace.sql)
          )
            throw new Error("PG051 injected rollback after audit insert")
        }
      })
      const first = write("Synthetic winner proposal")
      void first.catch(() => {})
      await bounded(
        Promise.race([
          ready.promise,
          first.then(() => {
            throw new Error("Writer did not reach actual lock")
          }),
        ]),
      )
      const second = write("Synthetic waiter proposal")
      void second.catch(() => {})
      try {
        assert.ok(holder)
        const deadline = Date.now() + 7000
        let waiter: number | undefined
        while (Date.now() < deadline && waiter === undefined) {
          const result = await observer.query(
            "SELECT pid FROM pg_stat_activity WHERE $1::integer = ANY(pg_blocking_pids(pid))",
            [holder.pid],
          )
          waiter = result.rows[0]?.pid
          if (waiter === undefined)
            await new Promise((resolve) => setTimeout(resolve, 50))
        }
        assert.ok(waiter)
        assert.equal(
          (
            await observer.query(
              'SELECT count(*)::int AS n FROM "ProjectChangeRequest" WHERE "projectId"=$1',
              ["p2"],
            )
          ).rows[0].n,
          0,
        )
        t.diagnostic(
          JSON.stringify({
            holder: holder.pid,
            waiter,
            rollback,
            uncommittedVisible: false,
          }),
        )
      } finally {
        resume.release()
      }
      const [winner, waiter] = await bounded(Promise.all([first, second]))
      observe()
      assert.match(traces[0]?.sql ?? "", /FOR UPDATE/i)
      assert.ok(
        traces.some(
          (trace) =>
            trace.sql.includes('"ProjectChangeRequest"') &&
            /SELECT/i.test(trace.sql),
        ),
      )
      assert.deepEqual(
        [winner.status, waiter.status],
        rollback ? [500, 201] : [201, 409],
      )
      const state = await observer.query(
        'SELECT id,details,"requestedById" FROM "ProjectChangeRequest" WHERE "projectId"=$1',
        ["p2"],
      )
      assert.equal(state.rowCount, 1)
      assert.equal(
        state.rows[0].details,
        rollback ? "Synthetic waiter proposal" : "Synthetic winner proposal",
      )
      const history = await observer.query(
        'SELECT "actorId","targetId",outcome FROM "ProjectManagementLog" WHERE "projectId"=$1 AND "event"=$2',
        ["p2", "CHANGE_REQUEST_SUBMITTED"],
      )
      assert.deepEqual(history.rows, [
        {
          actorId: actors.a.user.id,
          targetId: state.rows[0].id,
          outcome: "SUCCESS",
        },
      ])
      const before = await snapshot(prisma)
      await json(
        await call(actors.staff.token, target + "/milestones/mB", "PATCH", {
          completed: true,
        }),
        404,
      )
      assert.deepEqual(await snapshot(prisma), before)
      t.diagnostic(
        JSON.stringify({
          rollback,
          actualWriteTrace: traces,
          persisted: state.rows,
          history: history.rows,
        }),
      )
    }
    const created = await prisma.projectChangeRequest.create({
      data: {
        projectId: "p2",
        requestedById: actors.a.user.id,
        kind: "CANCELLATION",
        details,
      },
    })
    await prisma.projectChangeRequest.update({
      where: { id: created.id },
      data: { status: "NOT_APPROVED" },
    })
    observe(async (trace) => {
      if (
        trace.isolation === "repeatable read" &&
        trace.sql.includes('"Project"') &&
        /SELECT/i.test(trace.sql)
      )
        throw new Error("PG051 injected post-commit detail read error")
    })
    await json(
      await call(actors.a.token, target + "/brief", "PATCH", {
        name: "Committed before acknowledgement",
        description: "Synthetic",
      }),
      500,
    )
    observe()
    assert.equal(
      (await observer.query('SELECT name FROM "Project" WHERE id=$1', ["p2"]))
        .rows[0].name,
      "Committed before acknowledgement",
    )
    await prisma.projectChangeRequest.update({
      where: { id: created.id },
      data: { status: "PENDING" },
    })
    const path = target + "/cancellation-requests/" + created.id
    const before = await snapshot(prisma)
    observe(async (trace) => {
      if (
        trace.sql.includes('"ProjectManagementLog"') &&
        /INSERT/i.test(trace.sql)
      )
        throw new Error("PG051 cancellation audit rollback")
    })
    await json(
      await call(actors.head.token, path, "PATCH", { decision: "ACCEPTED" }),
      500,
    )
    observe()
    const rolledBack = await snapshot(prisma)
    const { serviceAudit: oldDiagnostics, ...oldDomain } = before
    const { serviceAudit: newDiagnostics, ...newDomain } = rolledBack
    assert.deepEqual(newDomain, oldDomain)
    t.diagnostic(
      JSON.stringify({
        rollbackDiagnosticDelta: newDiagnostics.length - oldDiagnostics.length,
      }),
    )
    await json(
      await call(actors.head.token, path, "PATCH", { decision: "ACCEPTED" }),
      200,
    )
    assert.equal(
      (await observer.query('SELECT status FROM "Project" WHERE id=$1', ["p2"]))
        .rows[0].status,
      "CANCELLED",
    )
    assert.equal(
      (
        await observer.query(
          'SELECT state FROM "RequestWorkflow" WHERE "requestId"=$1',
          ["r2"],
        )
      ).rows[0].state,
      "CANCELLED",
    )
  },
)
