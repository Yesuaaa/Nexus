import assert from "node:assert/strict"
import { randomBytes, randomUUID } from "node:crypto"
import { test } from "node:test"
import { setTimeout as delay } from "node:timers/promises"
import { PrismaPg } from "@prisma/adapter-pg"
import pg from "pg"
import { createApp } from "../../src/app.js"
import { issueSession } from "../../src/features/auth/auth.service.js"
import { disconnectPrisma, getPrisma } from "../../src/lib/db.js"
import { closeServer, listen } from "./pglite-app.js"

const week = "2026-11-09"
const employeeId = "pg063-native-employee"
const headId = "pg063-native-head"
const selection = process.env.PG063_NATIVE_SELECTION
assert.ok(
  selection === "Capacity" ||
    selection === "Read" ||
    selection === "Assignment",
)

function disposableUrl() {
  const {
    PG063_NATIVE_ATTEMPT: attempt = "",
    PG063_NATIVE_PORT: port = "",
    PG063_NATIVE_PASSWORD: password = "",
  } = process.env
  assert.match(attempt, /^pg063-[a-f0-9]{12}$/)
  assert.match(port, /^\d{4,5}$/)
  assert.match(password, /^[a-f0-9]{36}$/)
  const url = `postgresql://pg063_owner:${password}@127.0.0.1:${port}/pg063_disposable?sslmode=disable`
  assert.ok(
    process.env.DATABASE_URL === url && process.env.DIRECT_URL === url,
    "Unverified datasource",
  )
  for (const key of [
    "SHADOW_DATABASE_URL",
    "SHADOW_URL",
    "PGHOST",
    "PGSERVICE",
    "PGSERVICEFILE",
  ])
    assert.equal(process.env[key], undefined)
  for (const key of [
    "PAYROLL_LOCAL_SIMULATOR",
    "PAYROLL_XENDIT_TEST_ENABLED",
    "WORKFLOW_LOCAL_PAYMENT_SIMULATOR",
    "WORKFLOW_XENDIT_TEST_ENABLED",
    "WORKFLOW_XENDIT_LIVE_ENABLED",
  ])
    assert.equal(process.env[key], "false")
  assert.equal(process.env.SESSION_GEOLOCATION, "disabled")
  return { attempt, url }
}

async function publicState(observer: pg.Client, capacityMayChange: boolean) {
  const tables = await observer.query<{ tablename: string }>(
    "SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename",
  )
  const state: Record<string, unknown[]> = {}
  for (const { tablename } of tables.rows) {
    assert.match(tablename, /^\w+$/)
    if (
      capacityMayChange &&
      ["WorkloadCapacity", "ServiceOperationLog"].includes(tablename)
    )
      continue
    let project = "to_jsonb(t)"
    if (tablename === "Session") project += " - 'lastActiveAt'"
    if (capacityMayChange && tablename === "Employee") {
      project =
        "CASE WHEN id = 'pg063-native-employee' THEN to_jsonb(t) - 'updatedAt' ELSE to_jsonb(t) END"
    }
    state[tablename] = (
      await observer.query(
        `SELECT ${project} AS record FROM "${tablename}" t ORDER BY 1`,
      )
    ).rows
  }
  return state
}

type SqlEvent = {
  phase: "dispatch" | "completion" | "injected"
  ordinal: number
  pid: number
  sql: string
}
function observeCapacity() {
  const connect = PrismaPg.prototype.connect
  let enabled = false
  let abortBefore: "ServiceOperationLog" | "WorkflowNotification" | undefined
  let readInterleave: (() => Promise<void>) | undefined
  let events: SqlEvent[] = []
  const identities: unknown[][] = []
  PrismaPg.prototype.connect = async function () {
    const adapter = await connect.call(this)
    const seen = new WeakSet<pg.PoolClient>()
    adapter.underlyingDriver().on("acquire", (client) => {
      if (seen.has(client)) return
      seen.add(client)
      const query = client.query
      const pid = (client as pg.PoolClient & { processID: number }).processID
      client.query = function (...args: unknown[]) {
        const input = args[0]
        const sql = (
          typeof input === "string"
            ? input
            : (input as { text?: string } | undefined)?.text
        )?.replace(/\s+/g, " ")
        if (!sql || !enabled) return Reflect.apply(query, client, args)
        const track = events
        const record = (phase: SqlEvent["phase"]) =>
          track.push({ phase, ordinal: track.length + 1, pid, sql })
        record("dispatch")
        const pos = args.length - 1
        const callback = args[pos]
        if (typeof callback === "function") {
          args[pos] = function (this: unknown, ...result: unknown[]) {
            record("completion")
            return Reflect.apply(callback, this, result)
          }
        }
        const result: unknown = Reflect.apply(query, client, args)
        return result instanceof Promise
          ? result.finally(() => record("completion"))
          : result
      } as typeof client.query
    })
    const start = adapter.startTransaction.bind(adapter)
    adapter.startTransaction = async (...args) => {
      const tx = await start(...args)
      if (!enabled) return tx
      const raw = tx.queryRaw.bind(tx)
      const identity = () =>
        raw({
          sql: "SELECT pg_backend_pid(),current_setting('transaction_isolation'),pg_current_xact_id_if_assigned()::text",
          args: [],
          argTypes: [],
        })
      if (readInterleave) {
        const interleave = readInterleave
        tx.queryRaw = async (input) => {
          if (/\bFROM\s+(?:"public"\.)?"WorkloadCapacity"/i.test(input.sql)) {
            assert.ok(
              events.some(
                ({ phase, sql }) =>
                  phase === "completion" &&
                  /\bFROM\s+(?:"public"\.)?"Employee"/i.test(sql),
              ),
            )
            const checkpoint = async () =>
              (
                await raw({
                  sql: "SELECT pg_backend_pid(),current_setting('transaction_isolation'),pg_current_xact_id_if_assigned()::text,pg_current_snapshot()::text",
                  args: [],
                  argTypes: [],
                })
              ).rows[0]
            const held = await checkpoint()
            identities.push(held)
            await interleave()
            const output = await raw(input)
            identities.push(await checkpoint())
            return output
          }
          return raw(input)
        }
        return tx
      }
      const sample = await identity()
      identities.push(sample.rows[0])
      const guard = async (input: { sql: string }) => {
        if (
          abortBefore &&
          new RegExp(
            `^\\s*INSERT INTO (?:"public"\\.)?"${abortBefore}"`,
            "i",
          ).test(input.sql)
        ) {
          const pid = Number(sample.rows[0][0])
          events.push({
            phase: "injected",
            ordinal: events.length + 1,
            pid,
            sql: input.sql,
          })
          await raw({ sql: "SELECT 1 / 0", args: [], argTypes: [] })
        }
      }
      tx.queryRaw = async (input) => {
        await guard(input)
        return raw(input)
      }
      const execute = tx.executeRaw.bind(tx)
      tx.executeRaw = async (input) => {
        await guard(input)
        return execute(input)
      }
      return tx
    }
    return adapter
  }
  return {
    arm(failBefore?: "ServiceOperationLog" | "WorkflowNotification") {
      events = []
      identities.length = 0
      enabled = true
      abortBefore = failBefore
    },
    armRead(interleave: () => Promise<void>) {
      events = []
      identities.length = 0
      readInterleave = interleave
      enabled = true
    },
    events: () => events,
    identities: () => identities,
    disarm() {
      enabled = false
      abortBefore = undefined
      readInterleave = undefined
    },
    restore() {
      PrismaPg.prototype.connect = connect
    },
  }
}

test(
  "PG-063 native workload production transactions",
  { timeout: 60_000 },
  async (t) => {
    const { attempt, url } = disposableUrl()
    const writer = new pg.Client({
      connectionString: url,
      connectionTimeoutMillis: 2000,
      statement_timeout: 5000,
    })
    const observer = new pg.Client({
      connectionString: url,
      connectionTimeoutMillis: 2000,
      statement_timeout: 5000,
    })
    t.after(async () => {
      await Promise.allSettled([writer.end(), observer.end()])
    })
    const identities: number[] = []
    for (const client of [writer, observer]) {
      await client.connect()
      const identity = await client.query<{ owned: boolean; pid: number }>(
        "SELECT current_user='pg063_owner' AND current_database()='pg063_disposable' AND shobj_description(oid,'pg_database')=$1 AND current_setting('server_version_num')::int BETWEEN 160000 AND 169999 AS owned,pg_backend_pid() AS pid FROM pg_database WHERE datname=current_database()",
        [attempt],
      )
      assert.equal(identity.rows[0]?.owned, true)
      identities.push(identity.rows[0].pid)
    }
    assert.notEqual(...(identities as [number, number]))
    process.env.JWT_SECRET = randomBytes(48).toString("base64url")
    const capture = observeCapacity()
    t.after(async () => {
      capture.restore()
      await disconnectPrisma()
    })
    const prisma = getPrisma()
    assert.ok(prisma)
    const department = await prisma.department.create({
      data: { name: "PG063 Native" },
    })
    const head = await prisma.user.create({
      data: {
        id: headId,
        fullName: "Native Head",
        email: "native-head@pg063.test",
        role: "STAFF",
        passwordHash: "test-only",
        departmentId: department.id,
      },
    })
    const staff = await prisma.user.create({
      data: {
        fullName: "Native Employee",
        email: "native-employee@pg063.test",
        role: "STAFF",
        passwordHash: "test-only",
        departmentId: department.id,
      },
    })
    await prisma.department.update({
      where: { id: department.id },
      data: { headId },
    })
    await prisma.employee.create({
      data: {
        id: employeeId,
        employeeId: "PG063-NATIVE",
        fullName: "Native Employee",
        userId: staff.id,
        departmentId: department.id,
      },
    })
    await prisma.workloadCapacity.create({
      data: {
        id: randomUUID(),
        employeeId,
        week,
        scheduledHours: 30,
        timeOffHours: 2,
        updatedById: headId,
      },
    })
    const { token } = await issueSession(head)
    const { server, origin } = await listen(createApp())
    t.after(() => closeServer(server))
    const send = (scheduledHours: number, timeOffHours: number) =>
      fetch(`${origin}/api/workload/capacity`, {
        method: "PUT",
        headers: {
          authorization: `Bearer ${token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          employeeId,
          week,
          scheduledHours,
          timeOffHours,
        }),
        signal: AbortSignal.timeout(8000),
      })
    const capacity = async () =>
      (
        await observer.query(
          'SELECT "scheduledHours", "timeOffHours", "updatedById" FROM "WorkloadCapacity" WHERE "employeeId"=$1 AND week=$2',
          [employeeId, week],
        )
      ).rows
    const audits = async () =>
      (
        await observer.query(
          'SELECT event,"actorId","subjectId",changes FROM "ServiceOperationLog" WHERE outcome=\'SUCCESS\' ORDER BY "createdAt", id',
        )
      ).rows
    if (selection === "Capacity") {
      for (const [end, final, timeOff] of [
        ["COMMIT", 40, 8],
        ["ROLLBACK", 42, 6],
      ] as const) {
        await t.test(`V173/V175 writer ${end}, A091/A092/A094`, async () => {
          const before = await publicState(observer, true)
          const oldAudit = await audits()
          const oldCapacity = await capacity()
          let pending: Promise<Response> | undefined
          let held = true
          await writer.query("BEGIN")
          try {
            await writer.query(
              'SELECT id FROM "Employee" WHERE id=$1 FOR UPDATE',
              [employeeId],
            )
            await writer.query(
              'UPDATE "WorkloadCapacity" SET "scheduledHours"=36 WHERE "employeeId"=$1 AND week=$2',
              [employeeId, week],
            )
            const writerIdentity = (
              await writer.query(
                "SELECT pg_backend_pid() AS pid, pg_current_xact_id()::text AS xid",
              )
            ).rows[0]
            capture.arm()
            pending = send(final, timeOff)
            void pending.catch(() => undefined)
            const deadline = Date.now() + 2500
            let blocked:
              | {
                  pid: number
                  blockers: number[]
                  query: string
                  backend_xid: string | null
                }
              | undefined
            while (Date.now() < deadline && !blocked) {
              blocked = (
                await observer.query<typeof blocked & { pid: number }>(
                  "SELECT pid, pg_blocking_pids(pid) AS blockers, query, backend_xid::text FROM pg_stat_activity WHERE $1=ANY(pg_blocking_pids(pid)) AND datname=current_database()",
                  [identities[0]],
                )
              ).rows[0]
              if (!blocked) await delay(20)
            }
            assert.ok(blocked, "Actual reader lock contention required")
            assert.notEqual(blocked.pid, identities[0])
            assert.notEqual(blocked.pid, identities[1])
            assert.match(blocked.query, /UPDATE\s+(?:"public"\.)?"Employee"/i)
            assert.deepEqual(blocked.blockers, [identities[0]])
            const guard = capture
              .events()
              .find(
                ({ phase, sql }) =>
                  phase === "dispatch" &&
                  /UPDATE\s+(?:"public"\.)?"Employee"/i.test(sql),
              )
            assert.equal(guard?.pid, blocked.pid)
            assert.equal(
              capture
                .events()
                .some(
                  ({ phase, sql }) =>
                    phase === "completion" &&
                    /UPDATE\s+(?:"public"\.)?"Employee"/i.test(sql),
                ),
              false,
            )
            await writer.query(end)
            held = false
            const response = await pending
            assert.equal(response.status, 200)
            assert.deepEqual(await response.json(), { saved: true })
            assert.deepEqual(await capacity(), [
              {
                scheduledHours: final,
                timeOffHours: timeOff,
                updatedById: headId,
              },
            ])
            assert.deepEqual(
              capture.identities().map((row) => row.slice(0, 2)),
              [[blocked.pid, "read committed"]],
            )
            const newAudit = await audits()
            assert.deepEqual(newAudit.slice(0, -1), oldAudit)
            assert.deepEqual(newAudit.at(-1), {
              event: "CAPACITY_UPDATED",
              actorId: headId,
              subjectId: employeeId,
              changes: [
                {
                  field: "Scheduled hours",
                  before: oldCapacity[0].scheduledHours,
                  after: final,
                },
                {
                  field: "Time off hours",
                  before: oldCapacity[0].timeOffHours,
                  after: timeOff,
                },
              ],
            })
            assert.deepEqual(await publicState(observer, true), before)
            const tx = capture
              .events()
              .filter((entry) => entry.pid === blocked.pid)
            assert.ok(
              tx.some(
                ({ phase, sql }) => phase === "completion" && sql === "COMMIT",
              ),
            )
            t.diagnostic(
              JSON.stringify({
                end,
                writerIdentity,
                blocked,
                identities: capture.identities(),
                tx,
              }),
            )
          } finally {
            if (held) await writer.query("ROLLBACK")
            if (pending) await pending.catch(() => undefined)
            capture.disarm()
          }
        })
      }
      await t.test(
        "V174 A093 injected audit boundary rolls back original transaction",
        async () => {
          const before = await publicState(observer, false)
          capture.arm("ServiceOperationLog")
          try {
            const response = await send(48, 7)
            assert.equal(response.status, 500)
            await response.arrayBuffer()
            const trace = capture.events()
            const upsert = trace.find(
              ({ phase, sql }) =>
                phase === "completion" &&
                /INSERT INTO (?:"public"\.)?"WorkloadCapacity"/i.test(sql),
            )
            const injection = trace.find(({ phase }) => phase === "injected")
            assert.ok(upsert && injection && upsert.ordinal < injection.ordinal)
            assert.equal(upsert.pid, injection.pid)
            assert.ok(
              trace.some(
                ({ phase, sql, pid }) =>
                  phase === "completion" &&
                  sql === "ROLLBACK" &&
                  pid === injection.pid,
              ),
            )
            const after = await publicState(observer, false)
            const history = (
              await observer.query(
                'SELECT event,outcome,status,endpoint,"actorId","subjectId" FROM "ServiceOperationLog" WHERE "correlationId"=$1',
                [response.headers.get("x-correlation-id")],
              )
            ).rows
            assert.deepEqual(history, [
              {
                event: "API_FAILURE",
                outcome: "FAILURE",
                status: 500,
                endpoint: "PUT /api/workload/capacity",
                actorId: headId,
                subjectId: employeeId,
              },
            ])
            assert.deepEqual(
              after.ServiceOperationLog.filter((row) => {
                const { record } = row as { record: { correlationId: string } }
                return (
                  record.correlationId !==
                  response.headers.get("x-correlation-id")
                )
              }),
              before.ServiceOperationLog,
            )
            assert.deepEqual(
              { ...after, ServiceOperationLog: before.ServiceOperationLog },
              before,
            )
            t.diagnostic(
              JSON.stringify({
                lane: "V174",
                trace,
                identities: capture.identities(),
              }),
            )
          } finally {
            capture.disarm()
          }
        },
      )
    }
    if (selection === "Assignment") {
      await t.test(
        "PG-063 T026 native assignment guard, rollback and scope",
        async (lane) => {
          const service = await prisma.service.create({
            data: {
              name: "PG063 Native allocation",
              description: "Synthetic service",
            },
          })
          const request = await prisma.serviceRequest.create({
            data: {
              clientId: staff.id,
              serviceId: service.id,
              title: "Native allocation",
              acceptedDepartmentId: department.id,
              workflow: { create: { state: "READY_FOR_ACTIVATION" } },
            },
          })
          const project = await prisma.project.create({
            data: {
              name: "PG063 Native allocation",
              status: "PLANNED",
              clientId: staff.id,
              requestId: request.id,
            },
          })
          const resource = "/api/workload/assignment"
          const sendAssignment = (
            weeklyHours: number,
            method = "PUT",
            suffix = "",
          ) =>
            fetch(`${origin}${resource}${suffix}`, {
              method,
              headers: {
                authorization: `Bearer ${token}`,
                "content-type": "application/json",
              },
              body:
                method === "PUT"
                  ? JSON.stringify({
                      projectId: project.id,
                      employeeId,
                      weeklyHours,
                      week,
                      endDate: week,
                    })
                  : undefined,
              signal: AbortSignal.timeout(8000),
            })
          const allocations = () =>
            observer.query<{ id: string; weeklyHours: number }>(
              'SELECT id,"weeklyHours","approvedById","allocationStart"::text,"allocationEnd"::text FROM "ProjectStaff" WHERE "projectId"=$1 AND "employeeId"=$2 ORDER BY id',
              [project.id, employeeId],
            )
          const successfulAudit = () =>
            observer.query(
              'SELECT event,"actorId","subjectId","requestId" FROM "ServiceOperationLog" WHERE outcome=\'SUCCESS\' AND "subjectId"=$1 ORDER BY "createdAt",id',
              [project.id],
            )
          async function withHeldProject(invalidate: boolean) {
            await writer.query("BEGIN")
            let held = true
            let pending: Promise<Response> | undefined
            try {
              await writer.query(
                'UPDATE "Project" SET description=$1 WHERE id=$2',
                [
                  invalidate ? "Scope audit lane" : "Concurrent description",
                  project.id,
                ],
              )
              capture.arm()
              pending = sendAssignment(invalidate ? 12 : 10)
              void pending.catch(() => undefined)
              const deadline = Date.now() + 2500
              let blocked:
                { pid: number; query: string; blockers: number[] } | undefined
              while (!blocked && Date.now() < deadline) {
                blocked = (
                  await observer.query<{
                    pid: number
                    query: string
                    blockers: number[]
                  }>(
                    "SELECT pid,query,pg_blocking_pids(pid) AS blockers FROM pg_stat_activity WHERE $1=ANY(pg_blocking_pids(pid)) AND datname=current_database()",
                    [identities[0]],
                  )
                ).rows[0]
                if (!blocked) await delay(20)
              }
              assert.ok(blocked)
              assert.match(blocked.query, /UPDATE\s+(?:"public"\.)?"Project"/i)
              assert.deepEqual(blocked.blockers, [identities[0]])
              assert.ok(![identities[0], identities[1]].includes(blocked.pid))
              if (invalidate)
                await writer.query(
                  'UPDATE "Department" SET "headId"=NULL WHERE id=$1',
                  [department.id],
                )
              await writer.query("COMMIT")
              held = false
              const result = await pending
              assert.equal(result.status, 200)
              assert.deepEqual(await result.json(), { saved: true })
              const trace = capture
                .events()
                .filter((entry) => entry.pid === blocked.pid)
              const projectUpdate = trace.find(
                ({ phase, sql }) =>
                  phase === "completion" &&
                  /UPDATE\s+(?:"public"\.)?"Project"/i.test(sql),
              )
              const employeeUpdate = trace.find(
                ({ phase, sql }) =>
                  phase === "dispatch" &&
                  /UPDATE\s+(?:"public"\.)?"Employee"/i.test(sql),
              )
              assert.ok(
                projectUpdate &&
                  employeeUpdate &&
                  projectUpdate.ordinal < employeeUpdate.ordinal,
              )
              assert.ok(
                trace.some(
                  ({ phase, sql }) =>
                    phase === "completion" && sql === "COMMIT",
                ),
              )
              return {
                blocked,
                trace,
                transaction: capture.identities(),
                writerPid: identities[0],
                observerPid: identities[1],
              }
            } finally {
              if (held) await writer.query("ROLLBACK")
              if (pending) await pending.catch(() => undefined)
              capture.disarm()
            }
          }
          await lane.test(
            "V176 actual Project contention and required commit effects",
            async (iteration) => {
              const before = await publicState(observer, false)
              const events = await withHeldProject(false)
              assert.deepEqual(
                (await allocations()).rows.map((row) => ({
                  ...row,
                  id: undefined,
                })),
                [
                  {
                    id: undefined,
                    weeklyHours: 10,
                    approvedById: headId,
                    allocationStart: `${week} 00:00:00`,
                    allocationEnd: `${week} 00:00:00`,
                  },
                ],
              )
              assert.deepEqual((await successfulAudit()).rows, [
                {
                  event: "STAFF_ALLOCATED",
                  actorId: headId,
                  subjectId: project.id,
                  requestId: request.id,
                },
              ])
              assert.deepEqual(
                (
                  await observer.query(
                    'SELECT e.type,e."actorId",e."entityId",n."userId",n."requestId" FROM "WorkflowEvent" e JOIN "WorkflowNotification" n ON n."eventId"=e.id WHERE e."requestId"=$1',
                    [request.id],
                  )
                ).rows,
                [
                  {
                    type: "STAFFING_ALLOCATED",
                    actorId: headId,
                    entityId: project.id,
                    userId: staff.id,
                    requestId: request.id,
                  },
                ],
              )
              const after = await publicState(observer, false)
              assert.deepEqual(
                Object.keys(before).filter(
                  (name) =>
                    JSON.stringify(before[name]) !==
                    JSON.stringify(after[name]),
                ),
                [
                  "Employee",
                  "Project",
                  "ProjectStaff",
                  "ServiceOperationLog",
                  "WorkflowEvent",
                  "WorkflowNotification",
                ],
              )
              iteration.diagnostic(JSON.stringify(events))
            },
          )
          await lane.test(
            "V177 notification-boundary failure rolls allocation and workflow back",
            async (iteration) => {
              const before = await publicState(observer, false)
              capture.arm("WorkflowNotification")
              try {
                const result = await sendAssignment(16)
                assert.equal(result.status, 500)
                await result.arrayBuffer()
                const trace = capture.events()
                const point = trace.find(({ phase }) => phase === "injected")
                const completed = trace.filter(
                  ({ phase, ordinal, pid }) =>
                    point &&
                    phase === "completion" &&
                    ordinal < point.ordinal &&
                    pid === point.pid,
                )
                for (const table of [
                  "ProjectStaff",
                  "ServiceOperationLog",
                  "WorkflowEvent",
                ]) {
                  assert.ok(
                    completed.some(({ sql }) =>
                      sql.startsWith(`INSERT INTO "public"."${table}"`),
                    ),
                  )
                }
                assert.ok(
                  trace.some(
                    ({ phase, sql, pid }) =>
                      phase === "completion" &&
                      sql === "ROLLBACK" &&
                      pid === point?.pid,
                  ),
                )
                const after = await publicState(observer, false)
                const correlation = result.headers.get("x-correlation-id")
                const incidents = (
                  await observer.query(
                    'SELECT event,outcome,status FROM "ServiceOperationLog" WHERE "correlationId"=$1',
                    [correlation],
                  )
                ).rows
                assert.deepEqual(incidents, [
                  { event: "API_FAILURE", outcome: "FAILURE", status: 500 },
                ])
                after.ServiceOperationLog = after.ServiceOperationLog.filter(
                  (value) =>
                    (value as { record: { correlationId: string } }).record
                      .correlationId !== correlation,
                )
                assert.deepEqual(after, before)
                iteration.diagnostic(JSON.stringify(trace))
              } finally {
                capture.disarm()
              }
            },
          )
          await lane.test(
            "V178 admitted request and independent fresh denial",
            async (iteration) => {
              const events = await withHeldProject(true)
              const baseline = await publicState(observer, false)
              const fresh = await sendAssignment(20)
              assert.equal(fresh.status, 403)
              assert.deepEqual(await fresh.json(), {
                error: "Only the department head can manage workload",
              })
              const rows = (await allocations()).rows
              assert.equal(rows.length, 1)
              assert.equal(rows[0].weeklyHours, 12)
              assert.deepEqual(await publicState(observer, false), baseline)
              await writer.query(
                'UPDATE "Department" SET "headId"=$1 WHERE id=$2',
                [headId, department.id],
              )
              const beforeRemoval = await publicState(observer, false)
              const removed = await sendAssignment(
                0,
                "DELETE",
                `/${rows[0].id}`,
              )
              assert.equal(removed.status, 200)
              assert.deepEqual(await removed.json(), { saved: true })
              assert.deepEqual((await allocations()).rows, [])
              assert.deepEqual((await successfulAudit()).rows.at(-1), {
                event: "STAFF_REMOVED",
                actorId: headId,
                subjectId: project.id,
                requestId: request.id,
              })
              const afterRemoval = await publicState(observer, false)
              assert.deepEqual(
                Object.keys(beforeRemoval).filter(
                  (name) =>
                    JSON.stringify(beforeRemoval[name]) !==
                    JSON.stringify(afterRemoval[name]),
                ),
                ["ProjectStaff", "ServiceOperationLog"],
              )
              iteration.diagnostic(JSON.stringify(events))
            },
          )
        },
      )
    }
    if (selection === "Read") {
      await t.test(
        "PG-063 T024 held and fresh Repeatable Read observations",
        async (lane) => {
          const project = await prisma.project.create({
            data: {
              name: "Native workload snapshot",
              status: "IN_PROGRESS",
              clientId: staff.id,
            },
          })
          const allocation = await prisma.projectStaff.create({
            data: {
              employeeId,
              projectId: project.id,
              approvedById: headId,
              weeklyHours: 8,
            },
          })
          const policy = await prisma.attendancePolicy.create({
            data: {
              name: "Native workload policy",
              timeZone: "UTC",
              days: {
                create: Array.from({ length: 7 }, (_, weekday) => ({
                  weekday,
                  isWorkingDay: weekday > 0 && weekday < 6,
                  requiredMinutes: weekday > 0 && weekday < 6 ? 480 : 0,
                })),
              },
            },
          })
          const assignment = await prisma.attendancePolicyAssignment.create({
            data: {
              employeeId,
              policyId: policy.id,
              effectiveFrom: new Date("2026-11-01"),
            },
          })
          const get = () =>
            fetch(`${origin}/api/workload?week=${week}`, {
              headers: { authorization: `Bearer ${token}` },
              signal: AbortSignal.timeout(8000),
            })
          async function observe(response: Response) {
            assert.equal(response.status, 200)
            const content = (await response.json()) as {
              week: string
              projects: unknown[]
              staff: {
                id: string
                capacity: { scheduledHours: number; timeOffHours: number }
                assignments: { id: string; weeklyHours: number }[]
                planning: {
                  approvedLeaveHours: number
                  approvedLeave: unknown[]
                }
              }[]
            }
            assert.equal(content.week, week)
            assert.deepEqual(content.projects, [])
            assert.deepEqual(
              content.staff.map(({ id }) => id),
              [employeeId],
            )
            const row = content.staff[0]
            return {
              scheduled: row.capacity.scheduledHours,
              timeOff: row.capacity.timeOffHours,
              assignments: row.assignments.map(({ id, weeklyHours }) => [
                id,
                weeklyHours,
              ]),
              leave: row.planning.approvedLeave,
              leaveHours: row.planning.approvedLeaveHours,
            }
          }
          let baseline = await observe(await get())
          for (const [id, end, date, minutes, nextScheduled, nextHours] of [
            ["V171", "COMMIT", "2026-11-10", 120, 44, 12],
            ["V172", "ROLLBACK", "2026-11-11", 60, 48, 16],
          ] as const) {
            await lane.test(`${id} ${end} A086–A090`, async (iteration) => {
              const before = await publicState(observer, false)
              const requestId = `pg063-native-leave-${id}`
              let writerXid: unknown
              capture.armRead(async () => {
                await writer.query("BEGIN")
                let held = true
                try {
                  await writer.query(
                    'UPDATE "WorkloadCapacity" SET "scheduledHours"=$1 WHERE "employeeId"=$2 AND week=$3',
                    [nextScheduled, employeeId, week],
                  )
                  await writer.query(
                    'UPDATE "ProjectStaff" SET "weeklyHours"=$1 WHERE id=$2',
                    [nextHours, allocation.id],
                  )
                  await writer.query(
                    `INSERT INTO "LeaveRequest" (id,"requestKey","employeeId","requestedById",type,reason,"startDate","endDate",status,"updatedAt") VALUES ($1,$2,$3,$4,'ANNUAL','Synthetic native leave',$5,$5,'APPROVED',NOW())`,
                    [requestId, randomUUID(), employeeId, staff.id, date],
                  )
                  await writer.query(
                    `INSERT INTO "LeaveRequestDay" (id,"requestId","employeeId","assignmentId","workDate","timeZone","policyName","baseRequiredMinutes","leaveMinutes") VALUES ($1,$2,$3,$4,$5,'UTC','Native workload policy',480,$6)`,
                    [
                      `${requestId}-day`,
                      requestId,
                      employeeId,
                      assignment.id,
                      date,
                      minutes,
                    ],
                  )
                  writerXid = (
                    await writer.query(
                      "SELECT pg_current_xact_id()::text AS xid",
                    )
                  ).rows[0].xid
                  await writer.query(end)
                  held = false
                } finally {
                  if (held) await writer.query("ROLLBACK")
                }
              })
              let held
              try {
                held = await observe(await get())
              } finally {
                capture.disarm()
              }
              assert.deepEqual(held, baseline)
              const [first, last] = capture.identities()
              assert.ok(first && last && writerXid)
              assert.deepEqual(first, last)
              assert.equal(first[1], "repeatable read")
              assert.notEqual(first[0], identities[0])
              assert.notEqual(first[0], identities[1])
              const trace = capture.events()
              const begin = trace.find(
                ({ phase, sql }) => phase === "dispatch" && sql === "BEGIN",
              )
              const commit = trace.find(
                ({ phase, sql }) => phase === "completion" && sql === "COMMIT",
              )
              assert.ok(begin && commit)
              assert.ok(
                trace
                  .filter(
                    ({ ordinal }) =>
                      ordinal >= begin.ordinal && ordinal <= commit.ordinal,
                  )
                  .every(({ pid }) => pid === first[0]),
              )
              const fresh = await observe(await get())
              const after = await publicState(observer, false)
              if (end === "COMMIT") {
                const expected = {
                  scheduled: nextScheduled,
                  timeOff: baseline.timeOff,
                  assignments: [[allocation.id, nextHours]],
                  leave: [{ workDate: date, minutes }],
                  leaveHours: 2,
                }
                assert.deepEqual(fresh, expected)
                const changedTables = Object.keys(before).filter(
                  (name) =>
                    JSON.stringify(before[name]) !==
                    JSON.stringify(after[name]),
                )
                assert.deepEqual(changedTables, [
                  "LeaveRequest",
                  "LeaveRequestDay",
                  "ProjectStaff",
                  "WorkloadCapacity",
                ])
                assert.deepEqual(await capacity(), [
                  {
                    scheduledHours: nextScheduled,
                    timeOffHours: baseline.timeOff,
                    updatedById: headId,
                  },
                ])
                assert.deepEqual(
                  (
                    await observer.query(
                      'SELECT "weeklyHours" FROM "ProjectStaff" WHERE id=$1',
                      [allocation.id],
                    )
                  ).rows,
                  [{ weeklyHours: nextHours }],
                )
                assert.deepEqual(
                  (
                    await observer.query(
                      'SELECT "leaveMinutes" FROM "LeaveRequestDay" WHERE "requestId"=$1',
                      [requestId],
                    )
                  ).rows,
                  [{ leaveMinutes: minutes }],
                )
                baseline = expected
              } else {
                assert.deepEqual(fresh, baseline)
                assert.deepEqual(after, before)
              }
              iteration.diagnostic(
                JSON.stringify({
                  end,
                  writerXid,
                  writerPid: identities[0],
                  observerPid: identities[1],
                  first,
                  last,
                  held,
                  fresh,
                  trace,
                }),
              )
            })
          }
        },
      )
    }
  },
)
