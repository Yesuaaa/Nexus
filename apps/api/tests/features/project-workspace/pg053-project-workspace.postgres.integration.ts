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
  approveBooking,
  seedPg053,
} from "../../support/pg053-project-workspace.js"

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

async function protectedRows(observer: pg.Client) {
  const tables = [
    "Department",
    "Employee",
    "ProjectMilestone",
    "RequestWorkflow",
    "WorkflowApproval",
    "WorkflowPayment",
    "WorkflowPaymentRefund",
    "Invoice",
    "InvoicePayment",
  ] as const
  const snapshot: Record<string, unknown[]> = {}
  for (const table of tables) {
    const result = await observer.query(
      `SELECT to_jsonb(row) AS record FROM "${table}" row ORDER BY to_jsonb(row)::text`,
    )
    snapshot[table] = result.rows
  }
  return snapshot
}

async function observeMutationIncident(
  observer: pg.Client,
  response: Response,
  actorId: string,
) {
  const correlation = response.headers.get("x-correlation-id")
  assert.ok(correlation)
  const incidents = await observer.query(
    'SELECT event, outcome, status, "actorId" FROM "ProjectManagementLog" WHERE "correlationId" = $1',
    [correlation],
  )
  assert.deepEqual(incidents.rows, [
    { event: "API_FAILURE", outcome: "FAILURE", status: 500, actorId },
  ])
  return { correlation, incidents: incidents.rows }
}
async function native(t: TestContext, prefix: string) {
  requirePg036Isolation()
  assert.equal(process.env.PG053_NATIVE_OWNED, "1")
  assert.equal(process.env.PG053_NATIVE_PORT, "35753")
  const password = process.env.PG053_NATIVE_PASSWORD ?? ""
  assert.match(password, /^[a-f0-9]{32}$/)
  const uri = `postgresql://pg053_owner:${password}@127.0.0.1:35753/pg053_disposable?sslmode=disable`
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
    assert.equal(row.db, "pg053_disposable")
    assert.equal(row.actor, "pg053_owner")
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

  const seed = await seedPg053(prisma, prefix)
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
    read,
    observe(cb?: Observe) {
      observerCallback = cb
    },
  }
}

type DirectoryRow = {
  id: string
  rowId: string
  progress?: { completed: number; total: number } | null
  projectCount?: number
  canRename?: boolean
}
type DirectoryResponse = { total: number; rows: DirectoryRow[] }
type StaffResponse = {
  projectCounts: { total: number; byStatus: Record<string, number> }
  workspaces: DirectoryRow[]
}

for (const lane of ["staff", "head"] as const) {
  const id = lane === "staff" ? "T026" : "T027"
  test(
    `PG-053-${id} native ${lane} snapshot survives an independent writer`,
    { timeout: 120000 },
    async (t) => {
      const db = await native(t, `pg053-${lane}`)
      const { seed, observer, writer, read } = db
      const path = lane === "staff" ? "?limit=10" : "/directory?sort=name"
      const actor = lane === "staff" ? seed.staffA.id : seed.headA.id
      const progressId = `pg053-${lane}-project-a-unassigned`
      const oldRows = [seed.assignedA.id, progressId]
      const groupId = "pg053-native-hydrated-group"
      const plan = (done: number) => ({
        phases: [
          {
            id: "delivery",
            title: "Delivery",
            tasks: Array.from({ length: 5 }, (_, index) => ({
              id: `task-${index}`,
              title: `Deliverable ${index}`,
              role: "Designer",
              status: index < done ? "DONE" : "NOT_STARTED",
            })),
          },
        ],
      })
      if (lane === "head") {
        await db.prisma.projectWorkspaceGroup.create({
          data: {
            id: groupId,
            name: "ZZ PG-053 scoped hydration group",
            clientId: seed.client.id,
            createdById: seed.headA.id,
            structure: "SEPARATE",
          },
        })
        await db.prisma.project.update({
          where: { id: progressId },
          data: { workPlan: plan(2), workspaceGroupId: groupId },
        })
        await db.prisma.project.update({
          where: { id: seed.assignedB.id },
          data: { workPlan: plan(5) },
        })
      } else {
        const assignment = await db.prisma.projectStaff.findFirstOrThrow({
          where: { projectId: seed.assignedA.id },
        })
        await db.prisma.projectStaff.create({
          data: {
            projectId: progressId,
            employeeId: assignment.employeeId,
            approvedById: seed.headA.id,
          },
        })
        await db.prisma.project.update({
          where: { id: progressId },
          data: { updatedAt: new Date("2025-01-01T00:00:00Z") },
        })
      }
      async function response(pending: Promise<Response>) {
        const r = await pending
        assert.equal(r.status, 200)
        return lane === "staff"
          ? ((await r.json()) as StaffResponse)
          : ((await r.json()) as DirectoryResponse)
      }
      function exact(result: StaffResponse | DirectoryResponse, ids: string[]) {
        const rows = "workspaces" in result ? result.workspaces : result.rows
        const total =
          "projectCounts" in result ? result.projectCounts.total : result.total
        assert.equal(total, ids.length)
        assert.deepEqual(
          rows.map((row) => row.rowId),
          ids.map((id) =>
            lane === "head" && id === progressId
              ? "group:" + groupId
              : "ungrouped-project:" + id,
          ),
        )
      }
      const before = await observer.query('SELECT * FROM "Project" ORDER BY id')
      const protectedBefore = await protectedRows(observer)
      async function readState() {
        return {
          assignments: (
            await observer.query('SELECT * FROM "ProjectStaff" ORDER BY id')
          ).rows,
          requests: (
            await observer.query('SELECT * FROM "ServiceRequest" ORDER BY id')
          ).rows,
          groups: (
            await observer.query(
              'SELECT * FROM "ProjectWorkspaceGroup" ORDER BY id',
            )
          ).rows,
          workflowHistory: (
            await observer.query('SELECT * FROM "WorkflowEvent" ORDER BY id')
          ).rows,
          projectHistory: (
            await observer.query(
              'SELECT * FROM "ProjectManagementLog" ORDER BY id',
            )
          ).rows,
          serviceHistory: (
            await observer.query(
              'SELECT * FROM "ServiceOperationLog" ORDER BY id',
            )
          ).rows,
          accounts: (
            await observer.query(
              'SELECT to_jsonb(u) AS record FROM "User" u ORDER BY id',
            )
          ).rows,
          sessions: (
            await observer.query(
              `SELECT to_jsonb(s) - 'lastActiveAt' AS record FROM "Session" s ORDER BY id`,
            )
          ).rows,
        }
      }
      const baseline = await readState()
      for (const rollback of [true, false]) {
        const traces: Trace[] = []
        let held: Trace | undefined
        const reached = gate()
        const resume = gate()
        db.observe(async (trace) => {
          traces.push(trace)
          if (
            !held &&
            trace.isolation === "repeatable read" &&
            (lane === "staff"
              ? /GROUP BY.*"status"/i.test(trace.sql)
              : /WITH authorized/i.test(trace.sql))
          ) {
            held = trace
            reached.release()
            await bounded(resume.promise)
          }
        })
        const pending = read(path, actor)
        try {
          await bounded(reached.promise)
          await writer.query("BEGIN")
          if (lane === "staff") {
            await writer.query(
              'DELETE FROM "ProjectStaff" WHERE "projectId" = $1',
              [seed.assignedA.id],
            )
            await writer.query(
              `UPDATE "Project" SET status = 'ON_HOLD' WHERE id = $1`,
              [progressId],
            )
          } else {
            await writer.query(
              'UPDATE "ServiceRequest" SET "acceptedDepartmentId" = $1 WHERE id = $2',
              [seed.departmentB.id, seed.assignedA.requestId],
            )
            await writer.query(
              'UPDATE "Project" SET "workPlan" = $1::jsonb WHERE id = $2',
              [JSON.stringify(plan(4)), progressId],
            )
            await writer.query(
              'UPDATE "Project" SET "workspaceGroupId" = $1 WHERE id = $2',
              [groupId, seed.assignedB.id],
            )
          }
          await writer.query(rollback ? "ROLLBACK" : "COMMIT")
          resume.release()
          const heldResult = await response(pending)
          exact(heldResult, oldRows)
          db.observe()
          const freshResult = await response(read(path, actor))
          exact(freshResult, rollback ? oldRows : oldRows.slice(1))
          if ("projectCounts" in heldResult && "projectCounts" in freshResult) {
            const original = {
              PLANNED: 1,
              IN_PROGRESS: 1,
              ON_HOLD: 0,
              COMPLETED: 0,
              CANCELLED: 0,
            }
            assert.deepEqual(heldResult.projectCounts.byStatus, original)
            assert.deepEqual(
              freshResult.projectCounts.byStatus,
              rollback
                ? original
                : { ...original, PLANNED: 0, IN_PROGRESS: 0, ON_HOLD: 1 },
            )
          }
          if ("rows" in heldResult && "rows" in freshResult) {
            assert.deepEqual(
              heldResult.rows.map((row) => [row.projectCount, row.canRename]),
              [
                [1, false],
                [1, true],
              ],
            )
            assert.deepEqual(
              freshResult.rows.map((row) => [row.projectCount, row.canRename]),
              rollback
                ? [
                    [1, false],
                    [1, true],
                  ]
                : [[1, false]],
            )
            assert.deepEqual(
              heldResult.rows.map((row) => row.progress),
              [null, { completed: 2, total: 5 }],
            )
            assert.deepEqual(
              freshResult.rows.map((row) => row.progress),
              rollback
                ? [null, { completed: 2, total: 5 }]
                : [{ completed: 4, total: 5 }],
            )
            t.diagnostic(
              JSON.stringify({
                rollback,
                held: heldResult,
                fresh: freshResult,
              }),
            )
          }
          assert.ok(held)
          const next = traces.find(
            (trace) =>
              trace.ordinal === held?.ordinal &&
              trace.dispatch > held.dispatch &&
              /"Project"/.test(trace.sql),
          )
          assert.ok(next)
          assert.equal(next.pid, held.pid)
          assert.equal(next.isolation, "repeatable read")
          assert.equal(next.snapshot, held.snapshot)
          assert.notEqual(next.completion, held.completion)
          const persisted =
            lane === "staff"
              ? (
                  await observer.query(
                    'SELECT "projectId" FROM "ProjectStaff" WHERE "projectId" = $1',
                    [seed.assignedA.id],
                  )
                ).rows.map((row) => row.projectId)
              : (
                  await observer.query(
                    'SELECT "acceptedDepartmentId" FROM "ServiceRequest" WHERE id = $1',
                    [seed.assignedA.requestId],
                  )
                ).rows.map((row) => row.acceptedDepartmentId)
          assert.deepEqual(
            persisted,
            lane === "staff"
              ? rollback
                ? [seed.assignedA.id]
                : []
              : [rollback ? seed.departmentA.id : seed.departmentB.id],
          )
          assert.deepEqual(
            (await observer.query('SELECT * FROM "Project" ORDER BY id')).rows,
            lane === "head" && !rollback
              ? before.rows.map((row) =>
                  row.id === progressId
                    ? { ...row, workPlan: plan(4) }
                    : row.id === seed.assignedB.id
                      ? { ...row, workspaceGroupId: groupId }
                      : row,
                )
              : lane === "staff" && !rollback
                ? before.rows.map((row) =>
                    row.id === progressId ? { ...row, status: "ON_HOLD" } : row,
                  )
                : before.rows,
          )
          t.diagnostic(JSON.stringify({ rollback, traces, persisted }))
          assert.deepEqual(await protectedRows(observer), protectedBefore)
          const expected = {
            ...baseline,
            assignments:
              lane === "staff" && !rollback
                ? baseline.assignments.filter(
                    (row) => row.projectId !== seed.assignedA.id,
                  )
                : baseline.assignments,
            requests:
              lane === "head" && !rollback
                ? baseline.requests.map((row) =>
                    row.id === seed.assignedA.requestId
                      ? { ...row, acceptedDepartmentId: seed.departmentB.id }
                      : row,
                  )
                : baseline.requests,
          }
          const observed = await readState()
          assert.deepEqual(observed, expected)
          t.diagnostic(
            JSON.stringify({
              lane,
              rollback,
              beforeCounts: Object.fromEntries(
                Object.entries(baseline).map(([key, rows]) => [
                  key,
                  rows.length,
                ]),
              ),
              afterCounts: Object.fromEntries(
                Object.entries(observed).map(([key, rows]) => [
                  key,
                  rows.length,
                ]),
              ),
              permittedSessionField: "lastActiveAt",
            }),
          )
        } finally {
          resume.release()
          db.observe()
          await writer.query("ROLLBACK")
          await pending.catch(() => undefined)
        }
      }
    },
  )
}

test(
  "PG-053-T028 native rename blocks on the actual group lock",
  { timeout: 120000 },
  async (t) => {
    const db = await native(t, "pg053-mutation")
    const { prisma, seed, observer, writer, read } = db
    const group = await prisma.projectWorkspaceGroup.create({
      data: {
        id: "pg053-native-group",
        name: "Native initial group",
        structure: "SEPARATE",
        clientId: seed.client.id,
        createdById: seed.headA.id,
      },
    })
    await prisma.project.update({
      where: { id: seed.assignedA.id },
      data: { workspaceGroupId: group.id },
    })
    for (const rollback of [true, false]) {
      const protectedBefore = await protectedRows(observer)
      const traces: Trace[] = []
      db.observe(async (trace) => {
        traces.push(trace)
        if (rollback && /INSERT INTO .*"ProjectManagementLog"/i.test(trace.sql))
          throw new Error("PG-053 injected after actual audit insert")
      })
      const before = await observer.query(
        'SELECT * FROM "ProjectWorkspaceGroup" WHERE id = $1',
        [group.id],
      )
      await writer.query("BEGIN")
      const writerPid = Number(
        (await writer.query("SELECT pg_backend_pid() AS pid")).rows[0].pid,
      )
      await writer.query(
        'SELECT id FROM "ProjectWorkspaceGroup" WHERE id = $1 FOR UPDATE',
        [group.id],
      )
      const pending = read("/group:" + group.id, seed.headA.id, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Native renamed group" }),
      })
      try {
        const until = performance.now() + 7000
        let waiter: number | undefined
        while (performance.now() < until && !waiter) {
          const waiting = await observer.query(
            "SELECT pid FROM pg_stat_activity WHERE $1 = ANY(pg_blocking_pids(pid)) AND query LIKE $2",
            [writerPid, "%FOR UPDATE%"],
          )
          if (waiting.rows.length) waiter = Number(waiting.rows[0].pid)
          else await new Promise((resolve) => setTimeout(resolve, 25))
        }
        assert.ok(waiter, "production rename must wait on independent writer")
        await writer.query("COMMIT")
        const result = await pending
        assert.equal(result.status, rollback ? 500 : 200)
        if (rollback) {
          t.diagnostic(
            JSON.stringify({
              rollbackIncident: await observeMutationIncident(
                observer,
                result,
                seed.headA.id,
              ),
            }),
          )
        }
        assert.ok(
          traces.some(
            (trace) => trace.pid === waiter && /FOR UPDATE/.test(trace.sql),
          ),
        )
        const after = await observer.query(
          'SELECT * FROM "ProjectWorkspaceGroup" WHERE id = $1',
          [group.id],
        )
        if (rollback) assert.deepEqual(after.rows, before.rows)
        else assert.equal(after.rows[0].name, "Native renamed group")
        const rows = await observer.query(
          'SELECT event, "actorId" FROM "ProjectManagementLog" WHERE "projectId"=$1 AND outcome=$2',
          [seed.assignedA.id, "SUCCESS"],
        )
        assert.deepEqual(
          rows.rows,
          rollback
            ? []
            : [{ event: "WORKSPACE_RENAMED", actorId: seed.headA.id }],
        )
        const history = await observer.query(
          'SELECT "requestId", "entityId", "actorId" FROM "WorkflowEvent" WHERE type = $1 AND "requestId" = $2',
          ["WORKSPACE_RENAMED", seed.assignedA.requestId],
        )
        assert.deepEqual(
          history.rows,
          rollback
            ? []
            : [
                {
                  requestId: seed.assignedA.requestId,
                  entityId: seed.assignedA.id,
                  actorId: seed.headA.id,
                },
              ],
        )
        assert.deepEqual(await protectedRows(observer), protectedBefore)
        t.diagnostic(
          JSON.stringify({
            rollback,
            writerPid,
            waiter,
            traces,
            before: before.rows,
            after: after.rows,
            audits: rows.rows,
          }),
        )
      } finally {
        await writer.query("ROLLBACK")
        await pending.catch(() => undefined)
        db.observe()
      }
    }
    for (const rollback of [false, true]) {
      const cancelProject = rollback
        ? await seed.project(
            "pg053-native-cancel-rollback",
            seed.departmentA.id,
            seed.serviceA.id,
            "IN_PROGRESS",
          )
        : seed.assignedA
      const cancelGroup = rollback
        ? await prisma.projectWorkspaceGroup.create({
            data: {
              name: "PG-053 cancellation rollback",
              structure: "SEPARATE",
              clientId: seed.client.id,
              createdById: seed.headA.id,
            },
          })
        : group
      if (rollback) {
        await prisma.project.update({
          where: { id: cancelProject.id },
          data: { workspaceGroupId: cancelGroup.id },
        })
      }
      const cancelPath = "/group:" + cancelGroup.id + "/cancel"
      const lock = gate()
      const release = gate()
      const cancellationTraces: Trace[] = []
      let holder: Trace | undefined
      db.observe(async (trace) => {
        cancellationTraces.push(trace)
        if (
          rollback &&
          trace.ordinal === holder?.ordinal &&
          /INSERT INTO .*"ProjectManagementLog"/i.test(trace.sql)
        ) {
          throw new Error(
            "PG-053 cancellation holder rolled back after audit insertion",
          )
        }
        if (!holder && /ProjectWorkspaceGroup.*FOR UPDATE/i.test(trace.sql)) {
          holder = trace
          lock.release()
          await bounded(release.promise)
        }
      })
      const first = read(cancelPath, seed.headA.id, { method: "POST" })
      let second: Promise<Response> | undefined
      try {
        await bounded(lock.promise)
        assert.ok(holder)
        const holderPid = (holder as Trace).pid
        second = read(cancelPath, seed.headA.id, { method: "POST" })
        let waiter: number | undefined
        const until = performance.now() + 7000
        while (!waiter && performance.now() < until) {
          const result = await observer.query(
            "SELECT pid FROM pg_stat_activity WHERE $1 = ANY(pg_blocking_pids(pid))",
            [holderPid],
          )
          if (result.rows.length) waiter = Number(result.rows[0].pid)
          else await new Promise((resolve) => setTimeout(resolve, 25))
        }
        assert.ok(waiter, "Second production cancellation must wait")
        release.release()
        const firstResult = await first
        assert.equal(firstResult.status, rollback ? 500 : 200)
        assert.equal((await second).status, rollback ? 200 : 409)
        if (rollback)
          t.diagnostic(
            JSON.stringify({
              cancellationRollbackIncident: await observeMutationIncident(
                observer,
                firstResult,
                seed.headA.id,
              ),
            }),
          )
        const competing = cancellationTraces.find(
          (trace) => trace.pid === waiter && /FOR UPDATE/i.test(trace.sql),
        )
        assert.ok(competing)
        assert.notEqual(competing.ordinal, (holder as Trace).ordinal)
        const effects = await observer.query(
          'SELECT event, "actorId" FROM "ProjectManagementLog" WHERE "projectId"=$1 AND event=$2 AND outcome=$3',
          [cancelProject.id, "WORKSPACE_CANCELLED", "SUCCESS"],
        )
        assert.deepEqual(effects.rows, [
          { event: "WORKSPACE_CANCELLED", actorId: seed.headA.id },
        ])
        const rows = await observer.query(
          'SELECT id, status FROM "Project" WHERE id IN ($1,$2) ORDER BY id',
          [cancelProject.id, seed.assignedB.id],
        )
        const cancelled = { id: cancelProject.id, status: "CANCELLED" }
        const foreign = { id: seed.assignedB.id, status: seed.assignedB.status }
        assert.deepEqual(
          rows.rows,
          rollback ? [foreign, cancelled] : [cancelled, foreign],
        )
        const disposition = await observer.query(
          `SELECT r.status, w.state FROM "ServiceRequest" r JOIN "RequestWorkflow" w ON w."requestId"=r.id WHERE r.id=$1`,
          [cancelProject.requestId],
        )
        assert.deepEqual(disposition.rows, [
          { status: "CANCELLED", state: "CANCELLED" },
        ])
        const history = await observer.query(
          'SELECT "requestId", "entityId", "actorId" FROM "WorkflowEvent" WHERE type=$1 AND "requestId"=$2',
          ["WORKSPACE_CANCELLED", cancelProject.requestId],
        )
        assert.deepEqual(history.rows, [
          {
            requestId: cancelProject.requestId,
            entityId: cancelProject.id,
            actorId: seed.headA.id,
          },
        ])
        t.diagnostic(
          JSON.stringify({
            rollback,
            cancellationTraces,
            holderPid,
            waiter,
            effects: effects.rows,
            projects: rows.rows,
            requestAndWorkflow: disposition.rows,
            history: history.rows,
          }),
        )
      } finally {
        release.release()
        await Promise.allSettled(second ? [first, second] : [first])
        db.observe()
      }
    }
    await setupContention(db, t)
    await setupContention(db, t, true)

    const requestsBefore = (
      await observer.query('SELECT * FROM "ServiceRequest" ORDER BY id')
    ).rows
    const readProtected = async () => ({
      tables: await protectedRows(observer),
      projects: (await observer.query('SELECT * FROM "Project" ORDER BY id'))
        .rows,
      groups: (
        await observer.query(
          'SELECT * FROM "ProjectWorkspaceGroup" ORDER BY id',
        )
      ).rows,
      assignments: (
        await observer.query('SELECT * FROM "ProjectStaff" ORDER BY id')
      ).rows,
      events: (
        await observer.query('SELECT * FROM "WorkflowEvent" ORDER BY id')
      ).rows,
      audits: (
        await observer.query('SELECT * FROM "ProjectManagementLog" ORDER BY id')
      ).rows,
      serviceAudits: (
        await observer.query('SELECT * FROM "ServiceOperationLog" ORDER BY id')
      ).rows,
    })
    const protectedBefore = await readProtected()
    const traces: Trace[] = []
    db.observe(async (trace) => {
      traces.push(trace)
    })
    await writer.query("BEGIN")
    const writerPid = Number(
      (await writer.query("SELECT pg_backend_pid() AS pid")).rows[0].pid,
    )
    await writer.query(
      'SELECT id FROM "ProjectWorkspaceGroup" WHERE id = $1 FOR UPDATE',
      [group.id],
    )
    const pending = read("/group:" + group.id, seed.headA.id, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "PG-053 must fail after ownership change" }),
    })
    try {
      const until = performance.now() + 7000
      let waiter: number | undefined
      while (performance.now() < until && !waiter) {
        const waiting = await observer.query(
          "SELECT pid FROM pg_stat_activity WHERE $1 = ANY(pg_blocking_pids(pid)) AND query LIKE $2",
          [writerPid, '%"ProjectWorkspaceGroup"%FOR UPDATE%'],
        )
        waiter = waiting.rows.length ? Number(waiting.rows[0].pid) : undefined
        if (!waiter) await new Promise((resolve) => setTimeout(resolve, 25))
      }
      assert.ok(waiter)
      await writer.query(
        'UPDATE "ServiceRequest" SET "acceptedDepartmentId" = $1 WHERE id = $2',
        [seed.departmentB.id, seed.assignedA.requestId],
      )
      await writer.query("COMMIT")
      const stale = await pending
      assert.equal(stale.status, 404)
      const lock = traces.find(
        (trace) =>
          trace.pid === waiter &&
          /"ProjectWorkspaceGroup".*FOR UPDATE/i.test(trace.sql),
      )
      assert.ok(lock)
      assert.ok(
        traces.some(
          (trace) =>
            trace.ordinal === lock.ordinal &&
            trace.dispatch > lock.dispatch &&
            trace.completion > lock.completion &&
            /ROLLBACK/.test(trace.sql),
        ),
      )
      assert.deepEqual(await readProtected(), protectedBefore)
      const requestsAfter = (
        await observer.query('SELECT * FROM "ServiceRequest" ORDER BY id')
      ).rows
      assert.deepEqual(
        requestsAfter,
        requestsBefore.map((row) =>
          row.id === seed.assignedA.requestId
            ? { ...row, acceptedDepartmentId: seed.departmentB.id }
            : row,
        ),
      )
      t.diagnostic(
        JSON.stringify({
          ownershipRevalidation: {
            writerPid,
            waiter,
            status: stale.status,
            traces,
          },
        }),
      )
    } finally {
      db.observe()
      await writer.query("ROLLBACK")
      await pending.catch(() => undefined)
    }
  },
)

async function setupContention(
  db: Awaited<ReturnType<typeof native>>,
  t: TestContext,
  rollback = false,
) {
  const { seed, prisma, observer, read } = db
  const project = await seed.project(
    rollback ? "pg053-native-setup-rollback" : "pg053-native-setup",
    seed.departmentA.id,
    seed.serviceA.id,
    "PLANNED",
  )
  const requestId = project.requestId
  assert.ok(requestId)
  await approveBooking(prisma, seed.headA.id, requestId)
  const before = await protectedRows(observer)
  const reached = gate()
  const release = gate()
  const traces: Trace[] = []
  let holder: Trace | undefined
  let injected = false
  db.observe(async (trace) => {
    traces.push(trace)
    if (!holder && /UPDATE .*"Project" SET/i.test(trace.sql)) {
      holder = trace
      reached.release()
      await bounded(release.promise)
    }
    if (
      rollback &&
      trace.ordinal === holder?.ordinal &&
      /INSERT INTO .*"ProjectManagementLog"/i.test(trace.sql)
    ) {
      injected = true
      throw new Error("PG-053 setup holder rolled back after audit insertion")
    }
  })
  const submit = () =>
    read("", seed.headA.id, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        requestIds: [requestId],
        structure: "SEPARATE",
        templateKeys: { [requestId]: "blank-custom" },
        customPlans: {
          [requestId]: {
            phases: [{ id: "native-setup", title: "Native plan", tasks: [] }],
          },
        },
      }),
    })
  const first = submit()
  let second: Promise<Response> | undefined
  try {
    await bounded(reached.promise)
    assert.ok(holder)
    const holderPid = (holder as Trace).pid
    second = submit()
    let waiter: number | undefined
    const until = performance.now() + 7000
    while (!waiter && performance.now() < until) {
      const waiting = await observer.query(
        "SELECT pid FROM pg_stat_activity WHERE $1 = ANY(pg_blocking_pids(pid)) AND query LIKE $2",
        [holderPid, '%UPDATE%"Project"%'],
      )
      if (waiting.rows.length) waiter = Number(waiting.rows[0].pid)
      else await new Promise((resolve) => setTimeout(resolve, 25))
    }
    assert.ok(waiter, "Competing setup must wait on production project update")
    release.release()
    const initial = await first
    const competing = await second
    assert.equal(initial.status, rollback ? 500 : 201)
    assert.equal(competing.status, rollback ? 201 : 409)
    if (rollback)
      t.diagnostic(
        JSON.stringify({
          setupRollbackIncident: await observeMutationIncident(
            observer,
            initial,
            seed.headA.id,
          ),
        }),
      )
    assert.equal(injected, rollback)
    const winner = rollback ? competing : initial
    assert.equal(winner.status, 201)
    const body = (await winner.json()) as { workspaces: { id: string }[] }
    const persisted = await observer.query(
      'SELECT "workspaceGroupId", "templateKey", "workPlan" FROM "Project" WHERE id=$1',
      [project.id],
    )
    assert.deepEqual(persisted.rows, [
      {
        workspaceGroupId: body.workspaces[0].id,
        templateKey: "blank-custom",
        workPlan: {
          phases: [{ id: "native-setup", title: "Native plan", tasks: [] }],
        },
      },
    ])
    const history = await observer.query(
      'SELECT "actorId", "entityId" FROM "WorkflowEvent" WHERE "requestId"=$1 AND type=$2',
      [requestId, "WORKSPACE_CREATED"],
    )
    assert.deepEqual(history.rows, [
      { actorId: seed.headA.id, entityId: project.id },
    ])
    const audits = await observer.query(
      'SELECT "projectId", "actorId", event, outcome FROM "ProjectManagementLog" WHERE "projectId" = $1',
      [project.id],
    )
    assert.deepEqual(audits.rows, [
      {
        projectId: project.id,
        actorId: seed.headA.id,
        event: "WORKSPACE_CREATED",
        outcome: "SUCCESS",
      },
    ])
    const group = await observer.query(
      'SELECT "clientId", "createdById", structure FROM "ProjectWorkspaceGroup" WHERE id = $1',
      [body.workspaces[0].id],
    )
    assert.deepEqual(group.rows, [
      {
        clientId: seed.client.id,
        createdById: seed.headA.id,
        structure: "SEPARATE",
      },
    ])
    assert.deepEqual(await protectedRows(observer), before)
    t.diagnostic(
      JSON.stringify({
        holderPid,
        rollback,
        waiter,
        traces,
        persisted: persisted.rows,
        history: history.rows,
        audits: audits.rows,
        group: group.rows,
      }),
    )
  } finally {
    release.release()
    await Promise.allSettled(second ? [first, second] : [first])
    db.observe()
  }
}
