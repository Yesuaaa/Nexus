import { issueSession } from "../../../src/features/auth/auth.service.js"
import assert from "node:assert/strict"
import { randomBytes } from "node:crypto"
import { test, type TestContext } from "node:test"
import { PrismaPg } from "@prisma/adapter-pg"
import pg from "pg"
import { createApp } from "../../../src/app.js"
import { disconnectPrisma, getPrisma } from "../../../src/lib/db.js"
import { requirePg036Isolation } from "../../support/pg036-payroll-documents.js"
import { closeServer, listen } from "../../support/pglite-app.js"
import { pg055BaseTotals, seedPg055 } from "../../support/pg055-overview.js"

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
  dispatch: number
  completion: number
  ordinal: number
  pid: number
  isolation: string
  snapshot: string
  xid: string | null
}
type Observe = (trace: Trace) => Promise<void>

async function native(t: TestContext, prefix: string) {
  requirePg036Isolation()
  assert.equal(process.env.PG055_NATIVE_OWNED, "1")
  assert.equal(process.env.PG055_NATIVE_PORT, "35855")
  const password = process.env.PG055_NATIVE_PASSWORD ?? ""
  assert.match(password, /^[a-f0-9]{32}$/)
  const uri = `postgresql://pg055_owner:${password}@127.0.0.1:35855/pg055_disposable?sslmode=disable`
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
    assert.equal(row.db, "pg055_disposable")
    assert.equal(row.actor, "pg055_owner")
    assert.ok(row.version >= 160000 && row.version < 170000)
    sessions.push(Number(row.pid))
  }
  assert.notEqual(sessions[0], sessions[1])
  let observerCallback: Observe | undefined
  let ordinal = 0
  let dispatched = 0
  let completed = 0
  PrismaPg.prototype.connect = async function () {
    const adapter = await connect.call(this)
    const start = adapter.startTransaction.bind(adapter)
    adapter.startTransaction = async (...args) => {
      const tx = await start(...args)
      const id = ++ordinal
      const raw = tx.queryRaw.bind(tx)
      const exec = tx.executeRaw.bind(tx)
      const observe = async (
        sql: string,
        dispatch: number,
        completion: number,
      ) => {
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
          dispatch,
          completion,
          ordinal: id,
          pid: Number(pid),
          isolation: String(isolation),
          snapshot: String(snapshot),
          xid: xid === null ? null : String(xid),
        })
      }
      tx.queryRaw = async (query) => {
        const dispatch = ++dispatched
        const result = await raw(query)
        await observe(query.sql, dispatch, ++completed)
        return result
      }
      tx.executeRaw = async (query) => {
        const dispatch = ++dispatched
        const result = await exec(query)
        await observe(query.sql, dispatch, ++completed)
        return result
      }
      return tx
    }
    return adapter
  }
  process.env.JWT_SECRET = randomBytes(32).toString("base64url")
  const prisma = getPrisma()!

  const seed = await seedPg055(prisma, prefix)
  const { origin, server } = await listen(createApp())
  cleanup.closeServer = () => closeServer(server)
  function read(path: string, actor = seed.headA.id, init: RequestInit = {}) {
    return fetch(origin + "/api/project-workspace" + path, {
      ...init,
      headers: {
        Authorization: "Bearer " + seed.sessions.get(actor),
        ...init.headers,
      },
      signal: AbortSignal.timeout(20000),
    })
  }
  return {
    seed,
    prisma,
    observer,
    writer,
    writerPid: sessions[1],
    read,
    observe(cb?: Observe) {
      observerCallback = cb
    },
  }
}

async function snapshot(client: pg.Client) {
  const { rows } = await client.query<{ table_name: string }>(
    "SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE' ORDER BY table_name",
  )
  const state: Record<string, Record<string, unknown>[]> = {}
  for (const { table_name: table } of rows) {
    assert.match(table, /^[A-Za-z_][A-Za-z_0-9]*$/)
    const projection =
      table === "Session" ? "to_jsonb(r) - 'lastActiveAt'" : "to_jsonb(r)"
    const result = await client.query<{ record: Record<string, unknown> }>(
      `SELECT ${projection} AS record FROM "${table}" r ORDER BY 1`,
    )
    state[table] = result.rows.map(({ record }) => record)
  }
  return state
}

type Analytics = {
  totals: typeof pg055BaseTotals
  statusDistribution: { status: string; count: number }[]
  workspaceProgress: {
    identity: string
    name: string
    projectCount: number
    completedTasks: number
    totalTasks: number
  }[]
  upcomingDeadlines: { id: string }[]
  overdueTaskList: { id: string }[]
  clientDistribution: { id: string; name: string; projectCount: number }[]
}

async function analytics(response: Response): Promise<Analytics> {
  const text = await response.text()
  assert.equal(response.status, 200, text)
  return JSON.parse(text) as Analytics
}

function baseline(
  body: Analytics,
  seed: Awaited<ReturnType<typeof seedPg055>>,
) {
  assert.deepEqual(body.totals, pg055BaseTotals)
  assert.deepEqual(
    body.statusDistribution.map(({ count }) => count),
    [2, 2, 1, 1, 1],
  )
  assert.deepEqual(
    body.workspaceProgress.map(({ identity }) => identity),
    [
      "group:" + seed.group,
      ...seed.ids.slice(2).map((id) => "ungrouped-project:" + id),
    ],
  )
  assert.deepEqual(
    body.upcomingDeadlines.map(({ id }) => id),
    ["b", "c"],
  )
  assert.deepEqual(
    body.overdueTaskList.map(({ id }) => id),
    ["a"],
  )
  assert.deepEqual(
    body.clientDistribution.map(({ projectCount }) => projectCount),
    [4, 3],
  )
}

test("PG-055-T021 overview snapshot continuity", async (t) => {
  const f = await native(t, "pg055-native-snapshot")
  const p1 = f.seed.ids[0],
    p2 = f.seed.ids[1]
  for (const end of ["ROLLBACK", "COMMIT"] as const) {
    await t.test(
      end === "COMMIT" ? "V107 commit" : "V108 rollback",
      async (lane) => {
        const initial = await analytics(await f.read("/overview"))
        baseline(initial, f.seed)
        const before = await snapshot(f.observer)
        const gateReached = gate(),
          release = gate()
        const trace: Trace[] = []
        let hit = false
        f.observe(async (candidate) => {
          trace.push(candidate)
          if (
            !hit &&
            candidate.sql.includes('"Project"') &&
            /GROUP BY/i.test(candidate.sql) &&
            candidate.sql.includes('"status"')
          ) {
            hit = true
            gateReached.release()
            await bounded(release.promise)
          }
        })
        const waiting = f.read("/overview")
        void waiting.catch(() => {})
        let writerOpen = false
        try {
          await bounded(gateReached.promise)
          await f.writer.query("BEGIN")
          writerOpen = true
          await f.writer.query(
            'UPDATE "Project" SET status=\'COMPLETED\', "workPlan"=jsonb_set("workPlan",\'{phases,0,tasks,0,status}\',\'"DONE"\'::jsonb) WHERE id=$1',
            [p1],
          )
          await f.writer.query(
            'UPDATE "ServiceRequest" SET "acceptedDepartmentId"=$1 WHERE id=$2',
            [f.seed.departmentB.id, p2 + "-request"],
          )
          await f.writer.query(end)
          writerOpen = false
          release.release()
          const held = await analytics(await waiting)
          f.observe()
          const fresh = await analytics(await f.read("/overview"))
          const after = await snapshot(f.observer)
          lane.diagnostic(
            JSON.stringify({ end, writerPid: f.writerPid, trace, held, fresh }),
          )
          assert.deepEqual(held, initial)
          assert.ok(trace.length >= 6)
          assert.ok(
            trace
              .filter(({ sql }) => sql.trim() !== "COMMIT")
              .every(
                (row) =>
                  row.pid === trace[0].pid &&
                  row.ordinal === trace[0].ordinal &&
                  row.isolation === "repeatable read" &&
                  row.snapshot === trace[0].snapshot,
              ),
          )
          if (end === "ROLLBACK") {
            assert.deepEqual(fresh, initial)
          } else {
            assert.deepEqual(fresh, {
              ...initial,
              totals: {
                ...pg055BaseTotals,
                totalProjects: 6,
                inProgress: 1,
                completed: 2,
                onHold: 0,
                projectsWithTasks: 2,
                totalTasks: 5,
                outstandingTasks: 2,
                overdueTasks: 0,
              },
              statusDistribution: initial.statusDistribution.map(
                (row, index) => ({ ...row, count: [2, 1, 0, 2, 1][index] }),
              ),
              workspaceProgress: initial.workspaceProgress.map((row, index) =>
                index
                  ? row
                  : {
                      ...row,
                      projectCount: 1,
                      completedTasks: 2,
                      totalTasks: 4,
                    },
              ),
              clientDistribution: initial.clientDistribution.map(
                (row, index) => (index ? { ...row, projectCount: 2 } : row),
              ),
              overdueTaskList: [],
            })
            for (const [table, id] of [
              ["Project", p1],
              ["ServiceRequest", p2 + "-request"],
            ] as const) {
              const old = before[table].find((row) => row.id === id)!
              const next = after[table].find((row) => row.id === id)!
              const expected = structuredClone(old)
              if (table === "Project") {
                expected.status = "COMPLETED"
                const plan = expected.workPlan as {
                  phases: { tasks: { status: string }[] }[]
                }
                plan.phases[0].tasks[0].status = "DONE"
              } else expected.acceptedDepartmentId = f.seed.departmentB.id
              assert.deepEqual(next, expected)
              after[table] = after[table].map((row) =>
                row === next ? old : row,
              )
              for (const state of [before, after])
                state[table].sort((a, b) =>
                  String(a.id).localeCompare(String(b.id)),
                )
            }
          }
          assert.deepEqual(after, before)
        } finally {
          release.release()
          f.observe()
          if (writerOpen) await f.writer.query("ROLLBACK")
          await waiting.catch(() => {})
        }
      },
    )
  }
})

test("PG-055-T022 overview headship snapshot and fresh auth", async (t) => {
  const f = await native(t, "pg055-native-head")
  const replacement = await f.prisma.user.create({
    data: {
      id: "pg055-native-successor",
      email: "pg055-native-successor@example.test",
      role: "STAFF",
      passwordHash: "test-only",
    },
  })
  const session = await issueSession(replacement)
  f.seed.sessions.set(replacement.id, session.token)
  await t.test("V111 assignment-only commit", async (lane) => {
    const first = await analytics(await f.read("/overview"))
    const before = await snapshot(f.observer)
    const assignment = await f.prisma.projectStaff.findFirstOrThrow({
      where: { projectId: f.seed.assignedA.id },
    })
    const employee = await f.prisma.employee.findUniqueOrThrow({
      where: { employeeId: "pg055-native-head-emp-b" },
    })
    const trace: Trace[] = []
    f.observe(async (row) => {
      trace.push(row)
    })
    const ready = gate(),
      release = gate()
    let holding = false
    f.observe(async (row) => {
      trace.push(row)
      if (
        !holding &&
        row.sql.includes('"Department"') &&
        row.sql.includes('"headId"')
      ) {
        holding = true
        ready.release()
        await bounded(release.promise)
      }
    })
    const pending = f.read("/overview")
    void pending.catch(() => {})
    let open = false
    try {
      await bounded(ready.promise)
      await f.writer.query("BEGIN")
      open = true
      await f.writer.query(
        'UPDATE "ProjectStaff" SET "employeeId"=$1 WHERE id=$2',
        [employee.id, assignment.id],
      )
      await f.writer.query("COMMIT")
      open = false
      release.release()
      const held = await analytics(await pending)
      f.observe()
      const fresh = await analytics(await f.read("/overview"))
      const after = await snapshot(f.observer)
      assert.deepEqual(held, first)
      assert.deepEqual(fresh, first)
      const old = before.ProjectStaff.find((row) => row.id === assignment.id)!
      const changed = after.ProjectStaff.find(
        (row) => row.id === assignment.id,
      )!
      assert.deepEqual(changed, { ...old, employeeId: employee.id })
      after.ProjectStaff = after.ProjectStaff.map((row) =>
        row === changed ? old : row,
      )
      for (const state of [before, after])
        state.ProjectStaff.sort((a, b) =>
          String(a.id).localeCompare(String(b.id)),
        )
      assert.deepEqual(after, before)
      assert.ok(
        trace
          .filter(({ sql }) => sql.trim() !== "COMMIT")
          .every(
            (row) =>
              row.pid !== f.writerPid &&
              row.ordinal === trace[0].ordinal &&
              row.isolation === "repeatable read" &&
              row.snapshot === trace[0].snapshot,
          ),
      )
      lane.diagnostic(
        JSON.stringify({
          variant: "V111",
          trace,
          writerPid: f.writerPid,
          expectedDelta: { id: assignment.id, employeeId: employee.id },
          held,
          fresh,
        }),
      )
    } finally {
      release.release()
      f.observe()
      if (open) await f.writer.query("ROLLBACK")
      await pending.catch(() => {})
    }
  })
  for (const end of ["ROLLBACK", "COMMIT"] as const) {
    await t.test(
      end === "COMMIT" ? "V109 commit" : "V110 rollback",
      async (lane) => {
        const initial = await analytics(await f.read("/overview"))
        const before = await snapshot(f.observer)
        const headRead = gate(),
          release = gate()
        const trace: Trace[] = []
        let held = false
        f.observe(async (row) => {
          trace.push(row)
          if (
            !held &&
            row.sql.includes('"Department"') &&
            row.sql.includes('"headId"')
          ) {
            held = true
            headRead.release()
            await bounded(release.promise)
          }
        })
        const waiting = f.read("/overview")
        void waiting.catch(() => {})
        let writerOpen = false
        try {
          await bounded(headRead.promise)
          await f.writer.query("BEGIN")
          writerOpen = true
          await f.writer.query(
            'UPDATE "Department" SET "headId"=$1 WHERE id=$2',
            [replacement.id, f.seed.departmentA.id],
          )
          await f.writer.query(end)
          writerOpen = false
          release.release()
          const heldBody = await analytics(await waiting)
          f.observe()
          const oldHead = await f.read("/overview")
          const fresh =
            end === "COMMIT"
              ? await analytics(await f.read("/overview", replacement.id))
              : await analytics(oldHead)
          const after = await snapshot(f.observer)
          lane.diagnostic(
            JSON.stringify({
              end,
              writerPid: f.writerPid,
              trace,
              heldBody,
              fresh,
              oldHeadStatus: oldHead.status,
            }),
          )
          assert.deepEqual(heldBody, initial)
          assert.deepEqual(fresh, initial)
          assert.ok(
            trace
              .filter(({ sql }) => sql.trim() !== "COMMIT")
              .every(
                (row) =>
                  row.isolation === "repeatable read" &&
                  row.pid === trace[0].pid &&
                  row.ordinal === trace[0].ordinal,
              ),
          )
          if (end === "COMMIT") {
            assert.equal(oldHead.status, 403)
            const old = before.Department.find(
              (row) => row.id === f.seed.departmentA.id,
            )!
            assert.deepEqual(
              after.Department.find((row) => row.id === old.id),
              { ...old, headId: replacement.id },
            )
            after.Department = after.Department.map((row) =>
              row.id === old.id ? old : row,
            )
            for (const state of [before, after])
              state.Department.sort((a, b) =>
                String(a.id).localeCompare(String(b.id)),
              )
          }
          assert.deepEqual(after, before)
        } finally {
          release.release()
          f.observe()
          if (writerOpen) await f.writer.query("ROLLBACK")
          await waiting.catch(() => {})
        }
      },
    )
  }
})
