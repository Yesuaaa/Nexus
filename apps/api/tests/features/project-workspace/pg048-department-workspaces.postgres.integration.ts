import assert from "node:assert/strict"
import { randomBytes } from "node:crypto"
import { after, before, test } from "node:test"
import { PrismaPg } from "@prisma/adapter-pg"
import pg from "pg"
import { createApp } from "../../../src/app.js"
import { disconnectPrisma, getPrisma } from "../../../src/lib/db.js"
import { closeServer, listen } from "../../support/pglite-app.js"
import {
  baseTime,
  dept,
  detail,
  directoryUrl,
  fixture,
  json,
  type DetailResponse,
  type DirectoryResponse,
} from "../../support/pg048-department-workspaces.js"

type Stage = {
  query: string
  transaction: number
  pid: number
  isolation: string
  snapshot: string
  xid: string | null
}
type Latch = {
  hold: string
  stages: Stage[]
  ready: ReturnType<typeof deferred>
  release: ReturnType<typeof deferred>
}
function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>((done) => {
    resolve = done
  })
  return { promise, resolve }
}
const bounded = <T>(promise: Promise<T>) => {
  const timeout = AbortSignal.timeout(5000)
  return Promise.race([
    promise,
    new Promise<never>((_, reject) => {
      timeout.addEventListener("abort", () => reject(timeout.reason), {
        once: true,
      })
    }),
  ])
}
let latch: Latch | undefined
let writer: pg.Client | undefined
let observer: pg.Client | undefined
let origin: string
let rootToken: string
let headId: string
let server: Awaited<ReturnType<typeof listen>>["server"] | undefined
const connect = PrismaPg.prototype.connect
let ordinal = 0

before(async () => {
  const password = process.env.PG048_NATIVE_PASSWORD ?? ""
  assert.equal(process.env.PG048_NATIVE_OWNED, "1")
  assert.match(password, /^[a-f0-9]{32}$/)
  assert.equal(process.env.PG048_NATIVE_PORT, "35748")
  assert.equal(process.env.NODE_ENV, "test")
  assert.equal(process.env.PAYROLL_LOCAL_SIMULATOR, "false")
  const target =
    "postgresql://pg048_owner:" +
    password +
    "@127.0.0.1:35748/pg048_disposable?sslmode=disable"
  assert.ok(
    process.env.DATABASE_URL === target && process.env.DIRECT_URL === target,
  )
  assert.equal(process.env.SHADOW_DATABASE_URL, undefined)
  const opts = {
    connectionString: target,
    connectionTimeoutMillis: 3000,
    statement_timeout: 5000,
  }
  observer = new pg.Client(opts)
  writer = new pg.Client(opts)
  for (const connection of [observer, writer]) await connection.connect()
  const identity =
    "SELECT current_database() AS db, current_user AS role, pg_backend_pid() AS pid, host(inet_server_addr()) AS address"
  const observed = (await observer.query(identity)).rows[0]
  const written = (await writer.query(identity)).rows[0]
  for (const result of [observed, written]) {
    assert.equal(result.db, "pg048_disposable")
    assert.equal(result.role, "pg048_owner")
    assert.equal(result.address, process.env.PG048_NATIVE_ADDRESS)
  }
  assert.notEqual(observed.pid, written.pid)
  process.env.JWT_SECRET = randomBytes(32).toString("base64url")
  PrismaPg.prototype.connect = async function () {
    const adapter = await connect.call(this)
    const start = adapter.startTransaction.bind(adapter)
    adapter.startTransaction = async (...args) => {
      const tx = await start(...args)
      const active = latch
      const transaction = ++ordinal
      const raw = tx.queryRaw.bind(tx)
      tx.queryRaw = async (input) => {
        const result = await raw(input)
        if (!active) return result
        const query = /WITH authorized AS/.test(input.sql)
          ? "aggregate"
          : input.sql.match(
              /FROM\s+(?:"public"\.)?"(User|Department|ProjectWorkspaceGroup|Project|WorkflowEvent)"/i,
            )?.[1]
        if (!query) return result
        const state = await raw({
          sql: "SELECT pg_backend_pid(),current_setting('transaction_isolation'),pg_current_snapshot()::text,pg_current_xact_id_if_assigned()::text",
          args: [],
          argTypes: [],
        })
        const [pid, isolation, snapshot, xid] = state.rows[0]
        active.stages.push({
          query,
          transaction,
          pid: Number(pid),
          isolation: String(isolation),
          snapshot: String(snapshot),
          xid: xid == null ? null : String(xid),
        })
        if (
          query === active.hold &&
          active.stages.filter((stage) => stage.query === query).length === 1
        ) {
          active.ready.resolve()
          await bounded(active.release.promise)
        }
        return result
      }
      return tx
    }
    return adapter
  }
  const actors = await fixture(getPrisma()!)
  rootToken = actors.root.token
  headId = actors.head.user.id
  ;({ server, origin } = await listen(createApp()))
})

after(async () => {
  latch?.release.resolve()
  PrismaPg.prototype.connect = connect
  if (server) await closeServer(server)
  await disconnectPrisma()
  await observer?.end()
  await writer?.end()
})

async function read<T>(path: string) {
  return json<T>(
    await fetch(origin + path, {
      headers: { Authorization: "Bearer " + rootToken },
    }),
  )
}
async function controlled<T>(
  path: string,
  hold: string,
  sequence: string[],
  mutation: (conn: pg.Client) => Promise<void>,
  commit: boolean,
) {
  const active: Latch = {
    hold,
    stages: [],
    ready: deferred(),
    release: deferred(),
  }
  latch = active
  const pending = read<T>(path)
  const settled = pending.then(() => {
    throw new Error("Reader resolved before hold")
  })
  try {
    await bounded(Promise.race([active.ready.promise, settled]))
    const conn = writer!
    await conn.query("BEGIN")
    try {
      await mutation(conn)
      const status = await conn.query(commit ? "COMMIT" : "ROLLBACK")
      assert.equal(status.command, commit ? "COMMIT" : "ROLLBACK")
      console.log("PG048 writer completion", status.command)
    } catch (error) {
      await conn.query("ROLLBACK")
      throw error
    }
  } catch (error) {
    active.release.resolve()
    await pending.catch(() => {})
    throw error
  } finally {
    active.release.resolve()
    latch = undefined
  }
  const held = await pending
  const fresh = await read<T>(path)
  const stages: Stage[] = active.stages
  console.log("PG048 observed native queries", JSON.stringify(stages))
  // Prisma emits relation hydration statements after several top-level
  // operations. Preserve the full dispatch log and assert first dispatch of
  // each required production query family in exact repository order.
  assert.deepEqual([...new Set(stages.map((stage) => stage.query))], sequence)
  assert.equal(new Set(stages.map((stage) => stage.transaction)).size, 1)
  assert.equal(new Set(stages.map((stage) => stage.pid)).size, 1)
  assert.deepEqual(
    [...new Set(stages.map((stage) => stage.isolation))],
    ["repeatable read"],
  )
  assert.equal(new Set(stages.map((stage) => stage.snapshot)).size, 1)
  assert.equal(new Set(stages.map((stage) => stage.xid)).size, 1)
  return { held, fresh }
}
async function linked(requestId: string, to: string) {
  const data = await observer!.query(
    'SELECT "acceptedDepartmentId" AS dept FROM "ServiceRequest" WHERE id=$1',
    [requestId],
  )
  assert.deepEqual(data.rows, [{ dept: to }])
}
async function move(conn: pg.Client, requestId: string, to: string) {
  const res = await conn.query(
    'UPDATE "ServiceRequest" SET "acceptedDepartmentId"=$1 WHERE id=$2',
    [to, requestId],
  )
  assert.equal(res.rowCount, 1)
}
async function persisted(excludedRequest: string) {
  const conn = observer!
  const projects = await conn.query(
    'SELECT id, "requestId", "workPlan", "workspaceGroupId" FROM "Project" ORDER BY id',
  )
  const links = await conn.query(
    'SELECT id, "acceptedDepartmentId" FROM "ServiceRequest" WHERE id <> $1 ORDER BY id',
    [excludedRequest],
  )
  const events = await conn.query(
    'SELECT id, "requestId", type FROM "WorkflowEvent" WHERE id <> $1 ORDER BY id',
    ["a1-new"],
  )
  return { projects: projects.rows, links: links.rows, events: events.rows }
}

test("PG-048-T028 native directory snapshot through actual aggregate and hydration", async () => {
  for (const requestId of ["request-a2", "request-shared"]) {
    for (const commit of [false, true]) {
      const unrelated = await persisted(requestId)
      try {
        const { held, fresh } = await controlled<DirectoryResponse>(
          directoryUrl(dept.a, "sort=name"),
          "aggregate",
          ["User", "Department", "aggregate", "Project"],
          (conn) => move(conn, requestId, dept.b),
          commit,
        )
        const readOrder = (response: DirectoryResponse) =>
          response.rows.map((row) => row.rowId)
        const a2Moves = commit && requestId === "request-a2"
        const standaloneMoves = commit && requestId === "request-shared"
        assert.deepEqual(readOrder(held), [
          "group:shared",
          "ungrouped-project:shared",
        ])
        assert.deepEqual(
          readOrder(fresh),
          standaloneMoves
            ? ["group:shared"]
            : ["group:shared", "ungrouped-project:shared"],
        )
        assert.equal(held.total, 2)
        assert.equal(fresh.total, standaloneMoves ? 1 : 2)
        assert.equal(held.rows[0].projectCount, 2)
        assert.equal(fresh.rows[0].projectCount, a2Moves ? 1 : 2)
        assert.deepEqual(held.rows[0].progress, { completed: 2, total: 5 })
        assert.deepEqual(
          fresh.rows[0].progress,
          a2Moves ? { completed: 1, total: 2 } : { completed: 2, total: 5 },
        )
        await linked(requestId, commit ? dept.b : dept.a)
        await linked("request-b1", dept.b)
        assert.deepEqual(await persisted(requestId), unrelated)
      } finally {
        await move(writer!, requestId, dept.a)
      }
    }
  }
})

test("PG-048-T029 native drawer snapshot through actual projects and workflow activity", async () => {
  const prisma = getPrisma()!
  for (const [id, requestId, addMs] of [
    ["a1-old", "request-a1", 0],
    ["a2-old", "request-a2", 1000],
  ] as const) {
    await prisma.workflowEvent.create({
      data: {
        id,
        requestId,
        actorId: headId,
        type: "WORKSPACE_TASK_UPDATED",
        summary: id,
        createdAt: new Date(baseTime.getTime() + addMs),
      },
    })
  }
  for (const commit of [false, true]) {
    const unrelated = await persisted("request-a2")
    try {
      const { held, fresh } = await controlled<DetailResponse>(
        detail(dept.a, "group:shared"),
        "Project",
        [
          "User",
          "Department",
          "ProjectWorkspaceGroup",
          "Project",
          "WorkflowEvent",
        ],
        async (conn) => {
          await move(conn, "request-a2", dept.b)
          await conn.query(
            'INSERT INTO "WorkflowEvent" (id,"requestId","actorId",type,summary,"createdAt") VALUES ($1,$2,$3,$4,$5,$6)',
            [
              "a1-new",
              "request-a1",
              headId,
              "WORKSPACE_TASK_UPDATED",
              "a1-new",
              new Date(baseTime.getTime() + 2000),
            ],
          )
        },
        commit,
      )
      assert.deepEqual(
        held.projects.map((p) => p.id),
        ["a1", "a2"],
      )
      assert.deepEqual(
        fresh.projects.map((p) => p.id),
        commit ? ["a1"] : ["a1", "a2"],
      )
      assert.deepEqual(held.progress, { completed: 2, total: 5 })
      assert.deepEqual(
        fresh.progress,
        commit ? { completed: 1, total: 2 } : { completed: 2, total: 5 },
      )
      assert.deepEqual(
        held.activity.map((e) => e.id),
        ["a2-old", "a1-old"],
      )
      assert.deepEqual(
        fresh.activity.map((e) => e.id),
        commit ? ["a1-new", "a1-old"] : ["a2-old", "a1-old"],
      )
      await linked("request-a2", commit ? dept.b : dept.a)
      await linked("request-b1", dept.b)
      const event = await observer!.query(
        'SELECT "requestId" FROM "WorkflowEvent" WHERE id=$1',
        ["a1-new"],
      )
      assert.deepEqual(event.rows, commit ? [{ requestId: "request-a1" }] : [])
      assert.deepEqual(await persisted("request-a2"), unrelated)
    } finally {
      await move(writer!, "request-a2", dept.a)
      // The committed event is intentionally append-only. The commit is the
      // final lane and the owning disposable database performs cleanup.
    }
  }
})
