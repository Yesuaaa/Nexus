import assert from "node:assert/strict"
import { randomBytes } from "node:crypto"
import { after, before, test } from "node:test"
import { PrismaPg } from "@prisma/adapter-pg"
import pg from "pg"
import { createApp } from "../../../src/app.js"
import { disconnectPrisma, getPrisma } from "../../../src/lib/db.js"
import { closeServer, listen } from "../../support/pglite-app.js"
import {
  departments,
  endpoint,
  expectedTotals,
  fixture,
  overview,
  recentOrder,
  statuses,
  type Overview,
} from "../../support/pg049-project-overview.js"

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
let server: Awaited<ReturnType<typeof listen>>["server"] | undefined
const connect = PrismaPg.prototype.connect
let ordinal = 0

before(async () => {
  const password = process.env.PG049_NATIVE_PASSWORD ?? ""
  assert.equal(process.env.PG049_NATIVE_OWNED, "1")
  assert.match(password, /^[a-f0-9]{32}$/)
  assert.equal(process.env.PG049_NATIVE_PORT, "35749")
  assert.equal(process.env.NODE_ENV, "test")
  assert.equal(process.env.PAYROLL_LOCAL_SIMULATOR, "false")
  const target =
    "postgresql://pg049_owner:" +
    password +
    "@127.0.0.1:35749/pg049_disposable?sslmode=disable"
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
    assert.equal(result.db, "pg049_disposable")
    assert.equal(result.role, "pg049_owner")
    assert.equal(result.address, process.env.PG049_NATIVE_ADDRESS)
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
        const sql = input.sql
        const query = /WITH authorized_projects AS/.test(sql)
          ? "departments"
          : /WITH active_projects AS/.test(sql)
            ? "workload"
            : /LIMIT 6/.test(sql) && sql.includes('"ProjectStaff"')
              ? "staff"
              : sql.includes('"ProjectWorkspaceGroup"') && /COUNT/i.test(sql)
                ? "groups"
                : sql.includes('"Project"') && /GROUP BY/i.test(sql)
                  ? "status"
                  : sql.includes('"Project"') &&
                      /ORDER BY/i.test(sql) &&
                      sql.includes('"updatedAt"')
                    ? "recent"
                    : "relation"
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

async function read(path: string) {
  return overview(
    await fetch(origin + path, {
      headers: { Authorization: "Bearer " + rootToken },
    }),
  )
}
async function controlled(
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
  const pending = read(path)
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
      console.log("PG049 writer completion", status.command)
      await checkPersisted(commit)
    } catch (error) {
      await conn.query("ROLLBACK")
      throw error
    }
  } catch (error) {
    active.release.resolve()
    await pending.catch(() => {})
    latch = undefined
    throw error
  } finally {
    active.release.resolve()
  }
  const held = await pending.finally(() => {
    latch = undefined
  })
  const fresh = await read(path)
  const stages: Stage[] = active.stages
  console.log("PG049 observed native queries", JSON.stringify(stages))
  // Prisma emits relation hydration statements after several top-level
  // operations. Preserve the full dispatch log and assert first dispatch of
  // each required production query family in exact repository order.
  assert.deepEqual(
    stages
      .filter((stage) => stage.query !== "relation")
      .map((stage) => stage.query),
    sequence,
  )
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
const stamp = new Date("2026-02-15T00:30:00Z")
async function checkPersisted(commit: boolean) {
  const rows = await observer!.query(
    'SELECT p.status,p."updatedAt"::text AS "updatedAt",r."acceptedDepartmentId",ps."isTeamLead" FROM "Project" p JOIN "ServiceRequest" r ON r.id=p."requestId" JOIN "ProjectStaff" ps ON ps."projectId"=$1 AND ps."employeeId"=$2 WHERE p.id=$3',
    ["p3", "e3", "p2"],
  )
  assert.deepEqual(rows.rows, [
    {
      status: commit ? "COMPLETED" : "IN_PROGRESS",
      updatedAt: commit ? "2026-02-15 00:30:00" : "2026-01-02 00:30:00",
      acceptedDepartmentId: commit ? departments.b : departments.a,
      isTeamLead: commit,
    },
  ])
  console.log(
    "PG049 independently persisted before reader release",
    JSON.stringify(rows.rows),
  )
}
function exact(data: Overview, commit: boolean) {
  const vector = commit ? [1, 1, 1, 3, 2] : [1, 2, 1, 2, 2]
  assert.deepEqual(
    data.statusDistribution,
    statuses.map((status, i) => ({ status, count: vector[i] })),
  )
  assert.deepEqual(
    data.totals,
    commit
      ? {
          ...expectedTotals,
          inProgress: 1,
          completed: 3,
          activeProjects: 3,
          activeProjectsWithoutLead: 1,
          activeAssignments: 2,
        }
      : expectedTotals,
  )
  const a = [
    departments.a,
    commit ? 2 : 3,
    1,
    commit ? 0 : 1,
    0,
    1,
    0,
    2,
    5,
    2,
    commit ? 0 : 1,
  ]
  const b = [
    departments.b,
    commit ? 4 : 3,
    0,
    1,
    1,
    commit ? 2 : 1,
    0,
    1,
    3,
    2,
    commit ? 2 : 1,
  ]
  assert.deepEqual(
    data.departments.map((d) => [
      d.departmentId,
      d.projectCount,
      d.planned,
      d.inProgress,
      d.onHold,
      d.completed,
      d.cancelled,
      d.completedTasks,
      d.totalTasks,
      d.projectsWithTasks,
      d.projectsWithoutTasks,
    ]),
    [...(commit ? [b, a] : [a, b]), [null, 2, 0, 0, 0, 0, 2, 0, 0, 0, 2]],
  )
  assert.deepEqual(
    data.topStaffAssignments.map((r) => [
      r.employeeId,
      r.activeProjects,
      r.leadProjects,
    ]),
    commit
      ? [
          ["e1", 1, 1],
          ["e3", 1, 1],
        ]
      : [
          ["e1", 2, 1],
          ["e2", 1, 0],
          ["e3", 1, 0],
        ],
  )
  assert.deepEqual(
    data.recentlyUpdatedProjects.map((r) => r.id),
    commit ? ["p2", "p8", "p7", "p6", "p5", "p4", "p3", "p1"] : recentOrder,
  )
  const changed = data.recentlyUpdatedProjects.find((r) => r.id === "p2")
  assert.equal(changed?.departmentId, commit ? departments.b : departments.a)
  assert.equal(changed?.status, commit ? "COMPLETED" : "IN_PROGRESS")
  assert.equal(
    changed?.updatedAt,
    commit ? stamp.toISOString() : "2026-01-02T00:30:00.000Z",
  )
}

test("PG-049-T022 native overview production queries share a held snapshot", async () => {
  const independent = async () => ({
    projects: (
      await observer!.query(
        'SELECT * FROM "Project" WHERE id<>$1 ORDER BY id',
        ["p2"],
      )
    ).rows,
    requests: (
      await observer!.query(
        'SELECT * FROM "ServiceRequest" WHERE id<>$1 ORDER BY id',
        ["req-p2"],
      )
    ).rows,
    assignments: (
      await observer!.query(
        'SELECT * FROM "ProjectStaff" WHERE NOT ("projectId"=$1 AND "employeeId"=$2) ORDER BY id',
        ["p3", "e3"],
      )
    ).rows,
    history: (
      await observer!.query('SELECT * FROM "ProjectManagementLog" ORDER BY id')
    ).rows,
  })
  for (const commit of [false, true]) {
    const before = await independent()
    const { held, fresh } = await controlled(
      endpoint,
      "status",
      ["status", "groups", "departments", "workload", "staff", "recent"],
      async (conn) => {
        for (const result of [
          await conn.query(
            'UPDATE "ServiceRequest" SET "acceptedDepartmentId"=$1 WHERE id=$2',
            [departments.b, "req-p2"],
          ),
          await conn.query(
            'UPDATE "Project" SET status=$1,"updatedAt"=$2 WHERE id=$3',
            ["COMPLETED", stamp.toISOString(), "p2"],
          ),
          await conn.query(
            'UPDATE "ProjectStaff" SET "isTeamLead"=true WHERE "projectId"=$1 AND "employeeId"=$2',
            ["p3", "e3"],
          ),
        ])
          assert.equal(result.rowCount, 1)
      },
      commit,
    )
    exact(held, false)
    exact(fresh, commit)
    await checkPersisted(commit)
    assert.deepEqual(await independent(), before)
    console.log(
      "PG049 held/fresh totals",
      JSON.stringify({ commit, held: held.totals, fresh: fresh.totals }),
    )
  }
})
