import assert from "node:assert/strict"
import { randomBytes } from "node:crypto"
import { test, type TestContext } from "node:test"
import { setTimeout as delay } from "node:timers/promises"
import { PrismaPg } from "@prisma/adapter-pg"
import pg from "pg"
import { createApp } from "../../../src/app.js"
import { disconnectPrisma, getPrisma } from "../../../src/lib/db.js"
import { closeServer, listen } from "../../support/pglite-app.js"
import { seedPg057 } from "../../support/pg057-inbox.js"

function gate() {
  let release!: () => void
  const promise = new Promise<void>((resolve) => {
    release = resolve
  })
  return { promise, release }
}

type DbContext = {
  pid: number
  isolation: string
  xid: string | null
  snapshot: string
}
type Event = {
  operation: string
  phase: string
  ordinal: number
  tx: number | null
  identity?: DbContext
}

async function native(t: TestContext, label: string) {
  const attempt = process.env.PG057_NATIVE_ATTEMPT ?? ""
  const password = process.env.PG057_NATIVE_PASSWORD ?? ""
  const port = process.env.PG057_NATIVE_PORT ?? ""
  assert.match(attempt, /^pg057-[a-f0-9]{12}$/)
  assert.match(password, /^[a-f0-9]{36}$/)
  assert.match(port, /^\d{4,5}$/)
  const url = `postgresql://pg057_owner:${password}@127.0.0.1:${port}/pg057_disposable?sslmode=disable`
  assert.ok(
    process.env.DATABASE_URL === url && process.env.DIRECT_URL === url,
    "owned datasource",
  )
  assert.equal(process.env.SHADOW_DATABASE_URL, undefined)
  assert.equal(process.env.SESSION_GEOLOCATION, "disabled")
  assert.equal(process.env.WORKFLOW_XENDIT_TEST_ENABLED, "false")
  assert.equal(process.env.WORKFLOW_XENDIT_LIVE_ENABLED, "false")
  const originalSecret = process.env.JWT_SECRET
  process.env.JWT_SECRET = randomBytes(32).toString("base64url")
  const writer = new pg.Client({
    connectionString: url,
    statement_timeout: 18000,
  })
  const reader = new pg.Client({
    connectionString: url,
    statement_timeout: 18000,
  })
  const originalConnect = PrismaPg.prototype.connect
  const cleanup: { server?: Awaited<ReturnType<typeof listen>>["server"] } = {}
  t.after(async () => {
    PrismaPg.prototype.connect = originalConnect
    if (cleanup.server) await closeServer(cleanup.server)
    await disconnectPrisma()
    await Promise.all([writer.end(), reader.end()])
    if (originalSecret === undefined) delete process.env.JWT_SECRET
    else process.env.JWT_SECRET = originalSecret
  })
  await writer.connect()
  await reader.connect()
  for (const client of [writer, reader]) {
    const result = await client.query<{ owned: boolean; version: number }>(
      "SELECT current_database()='pg057_disposable' AND current_user='pg057_owner' AND shobj_description(oid,'pg_database')=$1 AS owned,current_setting('server_version_num')::int AS version FROM pg_database WHERE datname=current_database()",
      [attempt],
    )
    assert.equal(result.rows[0].owned, true)
    assert.ok(
      result.rows[0].version >= 160000 && result.rows[0].version < 170000,
    )
  }
  let ordinal = 0
  let txOrdinal = 0
  const events: Event[] = []
  const coordination: { at?: (event: Event) => Promise<void> } = {}
  PrismaPg.prototype.connect = async function () {
    const adapter = await originalConnect.call(this)
    const begin = adapter.startTransaction.bind(adapter)
    adapter.startTransaction = async (...args) => {
      const tx = await begin(...args)
      const txId = ++txOrdinal
      const ask = tx.queryRaw.bind(tx)
      const exec = tx.executeRaw.bind(tx)
      async function run<R>(
        input: Parameters<typeof ask>[0],
        query: (request: typeof input) => Promise<R>,
      ) {
        const sql = input.sql
        const operation = /pg_enum/.test(sql)
          ? "catalog"
          : /DELETE FROM .*"ServiceRequest"/is.test(sql)
            ? "request-delete"
            : /UPDATE .*"ServiceRequest"/is.test(sql)
              ? "request-update"
              : /INSERT INTO .*"ServiceOperationLog"/is.test(sql)
                ? "audit-insert"
                : /^\s*SELECT\s+COUNT\(/i.test(sql) &&
                    /"ServiceRequest"/.test(sql)
                  ? "request-count"
                  : /SELECT .*FROM .*"ServiceRequest"/is.test(sql)
                    ? "request-rows"
                    : null
        if (!operation || !coordination.at) return query(input)
        const identityResult = await ask({
          sql: "SELECT pg_backend_pid(),current_setting('transaction_isolation'),pg_current_xact_id_if_assigned()::text,pg_current_snapshot()::text",
          args: [],
          argTypes: [],
        })
        const [pid, isolation, xid, snapshot] = identityResult.rows[0]
        const identity = {
          pid: Number(pid),
          isolation: String(isolation),
          xid: xid === null ? null : String(xid),
          snapshot: String(snapshot),
        }
        const dispatched: Event = {
          operation,
          phase: "dispatch",
          ordinal: ++ordinal,
          tx: txId,
          identity,
        }
        events.push(dispatched)
        await coordination.at?.(dispatched)
        let value: R
        try {
          value = await query(input)
        } catch (error) {
          events.push({
            operation,
            phase: "completion-error",
            ordinal: ++ordinal,
            tx: txId,
            identity,
          })
          throw error
        }
        const completed: Event = {
          operation,
          phase: "completion",
          ordinal: ++ordinal,
          tx: txId,
          identity,
        }
        events.push(completed)
        await coordination.at?.(completed)
        return value
      }
      tx.queryRaw = (input) => run(input, ask)
      tx.executeRaw = (input) => run(input, exec)
      return tx
    }
    return adapter
  }
  const prisma = getPrisma()!
  const seed = await seedPg057(prisma, `pg057-${label}`)
  const { server, origin } = await listen(createApp())
  cleanup.server = server
  const request = (path: string, actor: { token: string }, method = "GET") =>
    fetch(`${origin}/api/request-inbox${path}`, {
      method,
      headers: { authorization: `Bearer ${actor.token}` },
      signal: AbortSignal.timeout(15000),
    })
  async function snapshot() {
    const { rows } = await reader.query<{ tablename: string }>(
      "SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename",
    )
    const result: Record<string, string[]> = {}
    for (const { tablename } of rows) {
      assert.match(tablename, /^\w+$/)
      const projection =
        tablename === "Session"
          ? "(to_jsonb(t)-'lastActiveAt')::text"
          : "to_jsonb(t)::text"
      const values = await reader.query<{ x: string }>(
        `SELECT ${projection} x FROM "${tablename}" t ORDER BY 1`,
      )
      result[tablename] = values.rows.map(({ x }) => x)
    }
    return result
  }
  async function independentInsert(id: string, createdAt: string) {
    await writer.query(
      'INSERT INTO "ServiceRequest"(id,"clientId","serviceId",title,"createdAt","updatedAt") VALUES ($1,$2,$3,$1,$4,$4)',
      [id, seed.owner.id, seed.shared.id, createdAt],
    )
  }
  return {
    ...seed,
    request,
    writer,
    reader,
    prisma,
    coordination,
    events,
    snapshot,
    independentInsert,
  }
}

async function bounded<T>(value: Promise<T>) {
  const signal = AbortSignal.timeout(8000)
  return Promise.race([
    value,
    new Promise<never>((_, reject) =>
      signal.addEventListener("abort", () => reject(signal.reason), {
        once: true,
      }),
    ),
  ])
}

function protectedState(
  before: Record<string, string[]>,
  after: Record<string, string[]>,
  changed: string[],
) {
  for (const [table, values] of Object.entries(before)) {
    if (!changed.includes(table))
      assert.ok(
        JSON.stringify(after[table]) === JSON.stringify(values),
        `protected table ${table}`,
      )
  }
}

test("PG-057-T019 production list Repeatable Read", async (t) => {
  const f = await native(t, "snapshot")
  for (let index = 1; index <= 12; index++)
    await f.independentInsert(
      `pg057-L${String(index).padStart(2, "0")}`,
      `2026-01-${String(index).padStart(2, "0")}T00:00:00Z`,
    )
  await f.booking("foreign", f.foreign.id, f.other.id)
  const path = "?view=all&page=2&sortBy=createdAt&sortDir=asc"
  async function result(response: Response) {
    assert.equal(response.status, 200)
    const body = (await response.json()) as {
      serviceRequests: { id: string }[]
      total: number
    }
    return { ids: body.serviceRequests.map((row) => row.id), total: body.total }
  }
  // Rollback first retains the identical baseline for the subsequent commit lane.
  for (const [variant, finish] of [
    ["V104", "ROLLBACK"],
    ["V091", "COMMIT"],
  ] as const) {
    await t.test(`${variant} A074–A077 A103`, async () => {
      const before = await f.snapshot()
      const held = gate()
      const release = gate()
      f.events.length = 0
      f.coordination.at = async (event) => {
        if (
          event.operation === "request-rows" &&
          event.phase === "completion"
        ) {
          held.release()
          await release.promise
        }
      }
      const operation = f.request(path, f.headA)
      try {
        await bounded(held.promise)
        await f.writer.query("BEGIN")
        await f.independentInsert("pg057-L13", "2026-01-13T00:00:00Z")
        const writer = await f.writer.query(
          "SELECT pg_backend_pid() pid,pg_current_xact_id()::text xid",
        )
        await f.writer.query(finish)
        release.release()
        assert.deepEqual(await result(await operation), {
          ids: ["pg057-L11", "pg057-L12"],
          total: 12,
        })
        const traces = [...f.events]
        f.coordination.at = undefined
        const three = finish === "COMMIT"
        assert.deepEqual(await result(await f.request(path, f.headA)), {
          ids: three
            ? ["pg057-L11", "pg057-L12", "pg057-L13"]
            : ["pg057-L11", "pg057-L12"],
          total: three ? 13 : 12,
        })
        const relevant = traces.filter((event) =>
          ["catalog", "request-rows", "request-count"].includes(
            event.operation,
          ),
        )
        assert.deepEqual(
          relevant.map(({ operation, phase }) => `${operation}:${phase}`),
          [
            "catalog:dispatch",
            "catalog:completion",
            "request-rows:dispatch",
            "request-rows:completion",
            "request-count:dispatch",
            "request-count:completion",
          ],
        )
        assert.equal(new Set(relevant.map((event) => event.tx)).size, 1)
        assert.equal(
          new Set(relevant.map((event) => event.identity?.snapshot)).size,
          1,
        )
        assert.ok(
          relevant.every(
            (event) => event.identity?.isolation === "repeatable read",
          ),
        )
        assert.notEqual(relevant[0].identity?.pid, writer.rows[0].pid)
        const after = await f.snapshot()
        protectedState(before, after, three ? ["ServiceRequest"] : [])
        if (three) {
          assert.equal(
            after.ServiceRequest.length,
            before.ServiceRequest.length + 1,
          )
          assert.ok(
            before.ServiceRequest.every((row) =>
              after.ServiceRequest.includes(row),
            ),
          )
        }
        t.diagnostic(
          JSON.stringify({
            variant,
            writer: writer.rows[0],
            traces,
            heldTotal: 12,
            freshTotal: three ? 13 : 12,
          }),
        )
      } finally {
        release.release()
        f.coordination.at = undefined
        await f.writer.query("ROLLBACK").catch(() => undefined)
        await operation.catch(() => undefined)
      }
    })
  }
})

test("PG-057-T020 native competing production decisions", async (t) => {
  const f = await native(t, "decision")
  for (const [variant, firstAction, nextAction, rollback] of [
    ["V092", "accept", "accept", false],
    ["V093", "accept", "decline", false],
    ["V094", "decline", "accept", false],
    ["V095", "accept", "accept", true],
  ] as const) {
    await t.test(`${variant} A078–A081 A104`, async () => {
      const target = await f.booking(variant)
      const before = await f.snapshot()
      const held = gate()
      const release = gate()
      f.events.length = 0
      let winnerPid = 0
      f.coordination.at = async (event) => {
        if (
          event.operation === "request-update" &&
          event.phase === "completion" &&
          !winnerPid
        ) {
          winnerPid = event.identity?.pid ?? 0
          held.release()
          await release.promise
          if (rollback) throw new Error("PG-057 synthetic writer rollback")
        }
      }
      const one = f.request(`/${target.id}/${firstAction}`, f.headA, "POST")
      let two: Promise<Response> | undefined
      try {
        await bounded(held.promise)
        two = f.request(`/${target.id}/${nextAction}`, f.headB, "POST")
        let blocked: { pid: number; wait_event: string } | undefined
        for (let index = 0; index < 70; index++) {
          const { rows } = await f.reader.query<{
            pid: number
            wait_event: string
          }>(
            "SELECT pid,wait_event FROM pg_stat_activity WHERE $1 = ANY(pg_blocking_pids(pid)) AND query LIKE 'UPDATE %'",
            [winnerPid],
          )
          blocked = rows[0]
          if (blocked) break
          await delay(100)
        }
        assert.ok(
          blocked && blocked.pid !== winnerPid,
          "actual competing production write blocked",
        )
        assert.ok(
          f.events.some(
            (event) =>
              event.operation === "request-update" &&
              event.phase === "dispatch" &&
              event.identity?.pid === blocked?.pid,
          ),
        )
        release.release()
        const outcomes = await Promise.all([one, two])
        assert.deepEqual(
          outcomes.map(({ status }) => status),
          rollback ? [500, 200] : [200, 409],
        )
        const actor = rollback ? f.headB : f.headA
        const accepting = rollback || firstAction === "accept"
        const final = await f.prisma.serviceRequest.findUniqueOrThrow({
          where: { id: target.id },
        })
        assert.equal(final.status, accepting ? "UNDER_REVIEW" : "CLOSED")
        assert.equal(final.acceptedById, accepting ? actor.id : null)
        const logs = await f.prisma.serviceOperationLog.findMany({
          where: { requestId: target.id, outcome: "SUCCESS" },
        })
        assert.equal(logs.length, 1)
        assert.equal(logs[0].actorId, actor.id)
        assert.equal(
          logs[0].event,
          accepting ? "REQUEST_ACCEPTED" : "REQUEST_DECLINED",
        )
        assert.equal(
          await f.prisma.requestWorkflow.count({
            where: { requestId: target.id },
          }),
          Number(accepting),
        )
        assert.equal(
          await f.prisma.workflowEvent.count({
            where: { requestId: target.id, actorId: actor.id },
          }),
          Number(accepting),
        )
        const notifications = await f.prisma.workflowNotification.findMany({
          where: { requestId: target.id },
          select: { userId: true },
        })
        assert.deepEqual(
          notifications,
          accepting ? [{ userId: f.owner.id }] : [],
        )
        protectedState(before, await f.snapshot(), [
          "ServiceRequest",
          "ServiceOperationLog",
          ...(accepting
            ? [
                "RequestConversation",
                "RequestWorkflow",
                "WorkflowEvent",
                "WorkflowNotification",
              ]
            : []),
        ])
        t.diagnostic(
          JSON.stringify({
            variant,
            blocked,
            winnerPid,
            statuses: outcomes.map(({ status }) => status),
            events: f.events,
          }),
        )
      } finally {
        release.release()
        await one.catch(() => undefined)
        await two?.catch(() => undefined)
        f.coordination.at = undefined
      }
    })
  }
  await t.test(
    "V096 A079 A081 updated headship and routing at the guarded update",
    async (lane) => {
      for (const change of ["headship", "routing"] as const) {
        await lane.test(change, async () => {
          const target = await f.booking(`guard-${change}`)
          const held = gate()
          const release = gate()
          f.coordination.at = async (event) => {
            if (
              event.operation === "request-update" &&
              event.phase === "dispatch"
            ) {
              held.release()
              await release.promise
            }
          }
          const action = f.request(`/${target.id}/accept`, f.headA, "POST")
          try {
            await bounded(held.promise)
            if (change === "headship") {
              await f.writer.query(
                'UPDATE "Department" SET "headId"=NULL WHERE id=$1',
                [f.departmentA.id],
              )
            } else {
              await f.prisma.service.update({
                where: { id: f.shared.id },
                data: { departments: { disconnect: { id: f.departmentA.id } } },
              })
            }
            const before = await f.snapshot()
            release.release()
            assert.equal((await action).status, 409)
            protectedState(before, await f.snapshot(), [])
          } finally {
            release.release()
            await action.catch(() => undefined)
            f.coordination.at = undefined
            if (change === "headship")
              await f.writer.query(
                'UPDATE "Department" SET "headId"=$1 WHERE id=$2',
                [f.headA.id, f.departmentA.id],
              )
            else
              await f.prisma.service.update({
                where: { id: f.shared.id },
                data: { departments: { connect: { id: f.departmentA.id } } },
              })
          }
        })
      }
    },
  )
})

test("PG-057-T021 native deletion preserves concurrent protected dependents", async (t) => {
  const f = await native(t, "deletion")
  const conversation = await f.prisma.requestConversation.create({
    data: { clientId: f.owner.id, departmentId: f.departmentA.id },
  })
  for (const [variant, relation, commit] of [
    ["V097", "message", true],
    ["V098", "workflow", true],
    ["V098-invoice", "invoice", true],
    ["V100", "message", false],
  ] as const) {
    await t.test(`${variant} A082–A085 A105`, async () => {
      const target = await f.booking(variant)
      await f.prisma.serviceRequest.update({
        where: { id: target.id },
        data: { status: "CLOSED" },
      })
      const before = await f.snapshot()
      const held = gate()
      const release = gate()
      f.events.length = 0
      f.coordination.at = async (event) => {
        if (
          event.operation === "request-delete" &&
          event.phase === "dispatch"
        ) {
          held.release()
          await release.promise
        }
      }
      const operation = f.request(`/${target.id}`, f.headA, "DELETE")
      try {
        await bounded(held.promise)
        await f.writer.query("BEGIN")
        if (relation === "message") {
          await f.writer.query(
            'INSERT INTO "ServiceRequestMessage" (id,"conversationId","requestId","senderId","clientMessageId",body) VALUES ($1,$2,$3,$4,$5,$6)',
            [
              `synthetic-${variant}`,
              conversation.id,
              target.id,
              f.owner.id,
              `correlation-${variant}`,
              "Independent QA message",
            ],
          )
        } else if (relation === "workflow") {
          await f.writer.query(
            'INSERT INTO "RequestWorkflow" ("requestId",state,"updatedAt") VALUES ($1,$2,now())',
            [target.id, "ON_HOLD"],
          )
        } else {
          await f.writer.query(
            'INSERT INTO "Invoice" (id,"invoiceNumber","clientId","requestId",description,total,"issueDate","dueDate","createdById","updatedAt") VALUES ($1,$2,$3,$4,$5,100,now(),now(),$6,now())',
            [
              `pg057-invoice-${variant}`,
              `PG057-${variant}`,
              f.owner.id,
              target.id,
              "Synthetic invoice",
              f.admin.id,
            ],
          )
        }
        const writerIdentity = (
          await f.writer.query(
            "SELECT pg_backend_pid() pid,pg_current_xact_id()::text xid,current_setting('transaction_isolation') isolation",
          )
        ).rows[0]
        await f.writer.query(commit ? "COMMIT" : "ROLLBACK")
        release.release()
        const response = await operation
        const row = await f.prisma.serviceRequest.findUnique({
          where: { id: target.id },
        })
        const message = await f.prisma.serviceRequestMessage.findUnique({
          where: { id: `synthetic-${variant}` },
        })
        const audit = await f.prisma.serviceOperationLog.findMany({
          where: {
            requestId: target.id,
            event: "REQUEST_DELETED",
            outcome: "SUCCESS",
          },
        })
        const auditTrace = f.events.find(
          (event) =>
            event.operation === "audit-insert" && event.phase === "completion",
        )
        const deleteTrace = f.events.find(
          (event) =>
            event.operation === "request-delete" && event.phase === "dispatch",
        )
        const readTrace = f.events.find(
          (event) =>
            event.operation === "request-rows" && event.phase === "completion",
        )
        assert.ok(
          readTrace &&
            auditTrace &&
            deleteTrace &&
            readTrace.ordinal < auditTrace.ordinal &&
            auditTrace.ordinal < deleteTrace.ordinal,
        )
        t.diagnostic(
          JSON.stringify({
            variant,
            writer: writerIdentity,
            writerOutcome: commit ? "COMMIT" : "ROLLBACK",
            status: response.status,
            requestExists: !!row,
            messageRequestId: message?.requestId,
            successAudits: audit.length,
            traces: f.events,
          }),
        )
        protectedState(
          before,
          await f.snapshot(),
          commit
            ? relation === "message"
              ? ["ServiceRequestMessage"]
              : relation === "workflow"
                ? ["RequestWorkflow"]
                : ["Invoice"]
            : ["ServiceRequest", "ServiceOperationLog"],
        )
        if (commit) {
          assert.ok(row, "concurrent dependent must not lose its request")
          if (relation === "message")
            assert.equal(message?.requestId, target.id)
          if (relation === "workflow")
            assert.equal(
              await f.prisma.requestWorkflow.count({
                where: { requestId: target.id },
              }),
              1,
            )
          if (relation === "invoice")
            assert.equal(
              await f.prisma.invoice.count({ where: { requestId: target.id } }),
              1,
            )
          assert.equal(audit.length, 0)
          assert.ok(response.status >= 400)
        } else {
          assert.equal(response.status, 204)
          assert.equal(row, null)
          assert.equal(message, null)
          assert.equal(audit.length, 1)
          assert.equal(audit[0].actorId, f.headA.id)
        }
      } finally {
        release.release()
        f.coordination.at = undefined
        await f.writer.query("ROLLBACK").catch(() => undefined)
        await operation.catch(() => undefined)
      }
    })
  }
  await t.test(
    "V099 A082 A084 A105 delete authorization after an in-flight change",
    async (lane) => {
      for (const change of ["headship", "routing"] as const) {
        await lane.test(change, async () => {
          const target = await f.booking(`delete-${change}`)
          await f.prisma.serviceRequest.update({
            where: { id: target.id },
            data: { status: "CLOSED" },
          })
          const held = gate()
          const release = gate()
          f.events.length = 0
          f.coordination.at = async (event) => {
            if (
              event.operation === "request-delete" &&
              event.phase === "dispatch"
            ) {
              held.release()
              await release.promise
            }
          }
          const action = f.request(`/${target.id}`, f.headA, "DELETE")
          try {
            await bounded(held.promise)
            if (change === "headship")
              await f.writer.query(
                'UPDATE "Department" SET "headId"=NULL WHERE id=$1',
                [f.departmentA.id],
              )
            else
              await f.prisma.service.update({
                where: { id: f.shared.id },
                data: { departments: { disconnect: { id: f.departmentA.id } } },
              })
            const beforeRelease = await f.snapshot()
            const denial = await f.request(`/${target.id}`, f.headA)
            assert.equal(denial.status, change === "headship" ? 403 : 404)
            release.release()
            const result = await action
            const persisted = await f.prisma.serviceRequest.findUnique({
              where: { id: target.id },
            })
            const audit = await f.prisma.serviceOperationLog.findMany({
              where: {
                requestId: target.id,
                event: "REQUEST_DELETED",
                outcome: "SUCCESS",
              },
            })
            const effects = result.status === 204
            assert.equal(persisted === null, effects)
            assert.equal(audit.length, Number(effects))
            protectedState(
              beforeRelease,
              await f.snapshot(),
              effects ? ["ServiceRequest", "ServiceOperationLog"] : [],
            )
            t.diagnostic(
              JSON.stringify({
                variant: "V099",
                change,
                alreadyAdmittedStatus: result.status,
                freshStatus: denial.status,
                requestExists: !!persisted,
                successAudits: audit.length,
                traces: f.events,
              }),
            )
          } finally {
            release.release()
            await action.catch(() => undefined)
            f.coordination.at = undefined
            if (change === "headship")
              await f.writer.query(
                'UPDATE "Department" SET "headId"=$1 WHERE id=$2',
                [f.headA.id, f.departmentA.id],
              )
            else
              await f.prisma.service.update({
                where: { id: f.shared.id },
                data: { departments: { connect: { id: f.departmentA.id } } },
              })
          }
        })
      }
    },
  )
})
