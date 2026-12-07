import assert from "node:assert/strict"
import { randomBytes } from "node:crypto"
import { test, type TestContext } from "node:test"
import { PrismaPg } from "@prisma/adapter-pg"
import pg from "pg"
import { createApp } from "../../../src/app.js"
import { disconnectPrisma, getPrisma } from "../../../src/lib/db.js"
import { requirePg036Isolation } from "../../support/pg036-payroll-documents.js"
import { closeServer, listen } from "../../support/pglite-app.js"
import { seedPg053 } from "../../support/pg053-project-workspace.js"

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
  assert.equal(process.env.PG054_NATIVE_OWNED, "1")
  assert.equal(process.env.PG054_NATIVE_PORT, "35854")
  const password = process.env.PG054_NATIVE_PASSWORD ?? ""
  assert.match(password, /^[a-f0-9]{32}$/)
  const uri = `postgresql://pg054_owner:${password}@127.0.0.1:35854/pg054_disposable?sslmode=disable`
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
    assert.equal(row.db, "pg054_disposable")
    assert.equal(row.actor, "pg054_owner")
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

async function waitForBlockedProjectOperation(
  observer: pg.Client,
  writerPid: number,
  relation: string,
) {
  const end = Date.now() + 10000
  while (Date.now() < end) {
    const { rows } = await observer.query<{
      pid: number
      state: string
      wait_event_type: string
      query: string
    }>(
      "SELECT pid, state, wait_event_type, query FROM pg_stat_activity WHERE datname=current_database() AND $1=ANY(pg_blocking_pids(pid)) AND query LIKE $2",
      [writerPid, "%" + relation + "%FOR UPDATE%"],
    )
    if (rows.length > 0) {
      assert.equal(rows.length, 1)
      assert.equal(rows[0].state, "active")
      assert.equal(rows[0].wait_event_type, "Lock")
      return rows[0]
    }
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
  throw new Error("No production row-lock waiter observed")
}

test(
  "PG-054-T031 native plan lock commit and rollback",
  { timeout: 90_000 },
  async (t) => {
    const f = await native(t, "pg054-native-plan")
    const project = f.seed.assignedA
    const plans = {
      original: {
        phases: [{ id: "phase", title: "Original phase", tasks: [] }],
      },
      writer: {
        phases: [{ id: "phase", title: "Independent writer phase", tasks: [] }],
      },
      api: { phases: [{ id: "phase", title: "Waiting API phase", tasks: [] }] },
    }
    const detail = "/" + encodeURIComponent("ungrouped-project:" + project.id)
    const { writerPid } = f
    for (const end of ["COMMIT", "ROLLBACK"] as const) {
      await t.test(end, async (lane) => {
        const start = await f.prisma.project.update({
          where: { id: project.id },
          data: {
            workPlan: plans.original,
            updatedAt: new Date("2026-01-01T00:00:00Z"),
          },
        })
        const before = await snapshot(f.observer)
        const trace: Trace[] = []
        f.observe(async (row) => {
          trace.push(row)
        })
        await f.writer.query("BEGIN")
        let ended = false
        try {
          await f.writer.query(
            'UPDATE "Project" SET "workPlan"=$1, "updatedAt"=$2 WHERE id=$3',
            [
              JSON.stringify(plans.writer),
              new Date("2026-01-02T00:00:00Z"),
              project.id,
            ],
          )
          const pending = f.read(
            detail + "/projects/" + project.id + "/plan",
            f.seed.headA.id,
            {
              method: "PUT",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({
                expectedUpdatedAt: start.updatedAt.toISOString(),
                plan: plans.api,
              }),
            },
          )
          void pending.catch(() => {})
          const blocked = await waitForBlockedProjectOperation(
            f.observer,
            writerPid,
            '"Project"',
          )
          await f.writer.query(end)
          ended = true
          const response = await pending
          const body = await response.text()
          f.observe()
          const after = await snapshot(f.observer)
          const matching = trace.filter(
            ({ pid, sql }) => pid === blocked.pid && /FOR UPDATE/i.test(sql),
          )
          assert.ok(matching.length > 0)
          assert.ok(matching.some(({ sql }) => sql === blocked.query))
          const lock = matching[0]
          const tx = trace.filter((row) => row.ordinal === lock.ordinal)
          assert.ok(
            tx.every(
              ({ pid, isolation }) =>
                pid === blocked.pid && isolation === lock.isolation,
            ),
          )
          assert.notEqual(writerPid, blocked.pid)
          const row = after.Project.find(({ id }) => id === project.id)!
          const startRow = before.Project.find(({ id }) => id === project.id)!
          assert.equal(response.status, end === "COMMIT" ? 409 : 200, body)
          assert.deepEqual(row, {
            ...startRow,
            updatedAt: row.updatedAt,
            workPlan: end === "COMMIT" ? plans.writer : plans.api,
          })
          const effects = (table: string) =>
            after[table].filter(
              (item) => !before[table].some(({ id }) => id === item.id),
            )
          const events = effects("WorkflowEvent")
          const audits = effects("ProjectManagementLog")
          if (end === "COMMIT") {
            assert.deepEqual(events, [])
            assert.deepEqual(audits, [])
          } else {
            assert.equal(events.length, 1)
            assert.equal(events[0].actorId, f.seed.headA.id)
            assert.equal(events[0].entityId, project.id)
            assert.equal(audits.length, 1)
            assert.equal(audits[0].actorId, f.seed.headA.id)
            assert.equal(
              audits[0].correlationId,
              response.headers.get("x-correlation-id"),
            )
          }
          after.Project = after.Project.map((item) =>
            item.id === project.id ? startRow : item,
          ).sort((a, b) => String(a.id).localeCompare(String(b.id)))
          before.Project.sort((a, b) =>
            String(a.id).localeCompare(String(b.id)),
          )
          for (const [table, added] of [
            ["WorkflowEvent", events],
            ["ProjectManagementLog", audits],
          ] as const) {
            after[table] = after[table].filter((item) => !added.includes(item))
          }
          assert.deepEqual(after, before)
          lane.diagnostic(
            JSON.stringify({
              end,
              writerPid,
              blocked,
              status: response.status,
              correlation: response.headers.get("x-correlation-id"),
              plan: row.workPlan,
              events,
              audits,
              trace: tx,
              protectedState: "equal after expected deltas",
            }),
          )
        } finally {
          f.observe()
          if (!ended) await f.writer.query("ROLLBACK")
        }
      })
    }
  },
)

type Detail = {
  workstreams: {
    id: string
    notes: { id: string; revisions: { content: string }[] }[]
  }[]
}

test(
  "PG-054-T030 native detail snapshot and hydration",
  { timeout: 90_000 },
  async (t) => {
    const f = await native(t, "pg054-native-detail")
    const first = f.seed.assignedA.id
    const second = "pg054-native-detail-project-a-unassigned"
    const group = "pg054-native-detail-group"
    await f.prisma.projectWorkspaceGroup.create({
      data: {
        id: group,
        name: "Synthetic native group",
        structure: "SEPARATE",
        clientId: f.seed.client.id,
        createdById: f.seed.headA.id,
      },
    })
    await f.prisma.project.updateMany({
      where: { id: { in: [first, second] } },
      data: {
        workspaceGroupId: group,
        createdAt: new Date("2026-01-01T00:00:00Z"),
      },
    })
    const note = await f.prisma.projectNote.create({
      data: {
        id: "pg054-native-detail-note",
        projectId: second,
        createdById: f.seed.headA.id,
        revisions: {
          create: {
            revision: 1,
            content: "Original p2 note",
            authorId: f.seed.headA.id,
            status: "APPROVED",
          },
        },
      },
      include: { revisions: true },
    })
    const route = "/" + encodeURIComponent("group:" + group)
    async function decode(response: Response) {
      assert.equal(
        response.status,
        200,
        response.status === 200 ? undefined : await response.text(),
      )
      return (await response.json()) as Detail
    }
    const initial = await decode(await f.read(route))
    assert.deepEqual(
      initial.workstreams.map(({ id }) => id),
      [first, second],
    )
    assert.deepEqual(
      initial.workstreams[1].notes[0].revisions.map(({ content }) => content),
      ["Original p2 note"],
    )
    for (const end of ["ROLLBACK", "COMMIT"] as const) {
      await t.test(end, async (lane) => {
        const before = await snapshot(f.observer)
        const scoped = gate()
        const release = gate()
        const trace: Trace[] = []
        let hit = false
        f.observe(async (row) => {
          trace.push(row)
          if (
            !hit &&
            row.sql.includes('"public"."Project"') &&
            row.sql.includes('"workspaceGroupId"') &&
            /ORDER BY/.test(row.sql)
          ) {
            hit = true
            scoped.release()
            await bounded(release.promise)
          }
        })
        const pending = f.read(route)
        void pending.catch(() => {})
        let writing = false
        try {
          await bounded(scoped.promise)
          await f.writer.query("BEGIN")
          writing = true
          await f.writer.query(
            'UPDATE "ServiceRequest" SET "acceptedDepartmentId"=$1 WHERE id=$2',
            [f.seed.departmentB.id, second + "-request"],
          )
          await f.writer.query(
            'UPDATE "ProjectNoteRevision" SET content=$1 WHERE id=$2',
            ["Writer p2 note", note.revisions[0].id],
          )
          await f.writer.query(end)
          writing = false
          release.release()
          const held = await decode(await pending)
          f.observe()
          assert.deepEqual(held.workstreams, initial.workstreams)
          const fresh = await decode(await f.read(route))
          assert.deepEqual(
            fresh.workstreams.map(({ id }) => id),
            end === "COMMIT" ? [first] : [first, second],
          )
          if (end === "ROLLBACK")
            assert.deepEqual(fresh.workstreams, initial.workstreams)
          else
            assert.deepEqual(fresh.workstreams, initial.workstreams.slice(0, 1))
          const scopedTrace = trace.find(
            (row) =>
              row.sql.includes('"public"."Project"') &&
              row.sql.includes('"workspaceGroupId"') &&
              row.sql.includes("ORDER BY"),
          )!
          for (const table of [
            "ProjectNote",
            "ProjectChangeRequest",
            "ProjectDeliverableSubmission",
            "WorkspaceKanbanColumn",
            "WorkspaceKanbanAssignment",
          ]) {
            const rows = trace.filter((row) =>
              row.sql.includes('"' + table + '"'),
            )
            assert.ok(rows.length, table + " hydration was not observed")
            assert.ok(
              rows.every(
                (row) =>
                  row.ordinal === scopedTrace.ordinal &&
                  row.pid === scopedTrace.pid &&
                  row.isolation === "repeatable read" &&
                  row.snapshot === scopedTrace.snapshot,
              ),
            )
          }
          const after = await snapshot(f.observer)
          if (end === "COMMIT") {
            for (const [table, key, field, value] of [
              [
                "ServiceRequest",
                second + "-request",
                "acceptedDepartmentId",
                f.seed.departmentB.id,
              ],
              [
                "ProjectNoteRevision",
                note.revisions[0].id,
                "content",
                "Writer p2 note",
              ],
            ]) {
              const old = before[table].find(({ id }) => id === key)!
              const row = after[table].find(({ id }) => id === key)!
              assert.deepEqual(row, { ...old, [field]: value })
              after[table] = after[table].map((item) =>
                item.id === key ? old : item,
              )
              before[table].sort((a, b) =>
                String(a.id).localeCompare(String(b.id)),
              )
              after[table].sort((a, b) =>
                String(a.id).localeCompare(String(b.id)),
              )
            }
          }
          assert.deepEqual(after, before)
          lane.diagnostic(
            JSON.stringify({
              end,
              held: held.workstreams,
              fresh: fresh.workstreams,
              trace,
              protectedState: "equal after expected deltas",
            }),
          )
        } finally {
          release.release()
          f.observe()
          if (writing) await f.writer.query("ROLLBACK")
          await pending.catch(() => {})
        }
      })
    }
  },
)

test(
  "PG-054-T032 native note revision lock commit and rollback",
  { timeout: 90_000 },
  async (t) => {
    const f = await native(t, "pg054-native-note")
    const project = f.seed.assignedA
    const author = f.seed.staffA.id
    for (const end of ["COMMIT", "ROLLBACK"] as const) {
      await t.test(end, async (lane) => {
        const note = await f.prisma.projectNote.create({
          data: {
            projectId: project.id,
            createdById: author,
            revisions: {
              create: {
                revision: 1,
                content: "Approved original",
                authorId: author,
                status: "APPROVED",
              },
            },
          },
        })
        const before = await snapshot(f.observer)
        const trace: Trace[] = []
        f.observe(async (row) => {
          trace.push(row)
        })
        await f.writer.query("BEGIN")
        let ended = false
        try {
          await f.writer.query(
            'SELECT id FROM "ProjectNote" WHERE id=$1 FOR UPDATE',
            [note.id],
          )
          await f.writer.query(
            'INSERT INTO "ProjectNoteRevision" (id,"noteId",revision,content,"authorId",status) VALUES ($1,$2,2,$3,$4,$5)',
            [
              "pg054-writer-" + end,
              note.id,
              "Independent writer revision",
              author,
              "SUBMITTED",
            ],
          )
          const pending = f.read(
            "/" +
              encodeURIComponent("ungrouped-project:" + project.id) +
              "/projects/" +
              project.id +
              "/notes/" +
              note.id +
              "/revisions",
            author,
            {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ content: "Waiting author revision" }),
            },
          )
          void pending.catch(() => {})
          const blocked = await waitForBlockedProjectOperation(
            f.observer,
            f.writerPid,
            '"ProjectNote"',
          )
          await f.writer.query(end)
          ended = true
          const response = await pending
          const body = await response.text()
          f.observe()
          const after = await snapshot(f.observer)
          const lock = trace.find(
            ({ pid, sql }) =>
              pid === blocked.pid &&
              sql.includes('"ProjectNote"') &&
              /FOR UPDATE/i.test(sql),
          )!
          assert.ok(lock)
          const projectLock = trace.find(
            ({ ordinal, sql }) =>
              ordinal === lock.ordinal &&
              sql.includes('"Project"') &&
              /FOR UPDATE/i.test(sql),
          )!
          assert.ok(
            projectLock &&
              projectLock.dispatch < lock.dispatch &&
              projectLock.completion < lock.completion,
          )
          const insertions = after.ProjectNoteRevision.filter(
            (row) =>
              !before.ProjectNoteRevision.some(({ id }) => id === row.id),
          )
          assert.equal(response.status, end === "COMMIT" ? 409 : 201, body)
          assert.equal(insertions.length, 1)
          const added = insertions[0]
          assert.deepEqual(
            [
              added.noteId,
              added.revision,
              added.authorId,
              added.status,
              added.content,
            ],
            [
              note.id,
              2,
              author,
              "SUBMITTED",
              end === "COMMIT"
                ? "Independent writer revision"
                : "Waiting author revision",
            ],
          )
          const events = after.WorkflowEvent.filter(
            (row) => !before.WorkflowEvent.some(({ id }) => id === row.id),
          )
          const audits = after.ProjectManagementLog.filter(
            (row) =>
              !before.ProjectManagementLog.some(({ id }) => id === row.id),
          )
          if (end === "COMMIT") {
            assert.deepEqual(events, [])
            assert.deepEqual(audits, [])
          } else {
            assert.equal(events.length, 1)
            assert.deepEqual(
              [events[0].actorId, events[0].entityId, events[0].requestId],
              [author, added.id, project.requestId],
            )
            assert.deepEqual(audits, [])
            for (const [table, id] of [
              ["Project", project.id],
              ["ProjectNote", note.id],
            ]) {
              const old = before[table].find((row) => row.id === id)!
              const updated = after[table].find((row) => row.id === id)!
              assert.notEqual(updated.updatedAt, old.updatedAt)
              assert.deepEqual(updated, {
                ...old,
                updatedAt: updated.updatedAt,
              })
              after[table] = after[table].map((row) =>
                row.id === id ? old : row,
              )
              for (const state of [after, before])
                state[table].sort((a, b) =>
                  String(a.id).localeCompare(String(b.id)),
                )
            }
          }
          after.ProjectNoteRevision = after.ProjectNoteRevision.filter(
            (row) => row !== added,
          )
          after.WorkflowEvent = after.WorkflowEvent.filter(
            (row) => !events.includes(row),
          )
          assert.deepEqual(after, before)
          lane.diagnostic(
            JSON.stringify({
              end,
              status: response.status,
              writerPid: f.writerPid,
              blocked,
              trace,
              added,
              events,
              audits,
              protectedState: "equal after expected deltas",
            }),
          )
        } finally {
          f.observe()
          if (!ended) await f.writer.query("ROLLBACK")
        }
      })
    }
  },
)
