import assert from "node:assert/strict"
import { randomBytes, randomUUID } from "node:crypto"
import { test, type TestContext } from "node:test"
import { PrismaPg } from "@prisma/adapter-pg"
import pg from "pg"
import { createApp } from "../../../src/app.js"
import { setTimeout as delay } from "node:timers/promises"
import { disconnectPrisma, getPrisma } from "../../../src/lib/db.js"
import { closeServer, listen } from "../../support/pglite-app.js"
import {
  descFirst,
  summaryA,
  seedPg059History,
} from "../../support/pg059-history.js"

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
  sql?: string
  identity?: DbContext
}

async function native(t: TestContext, label: string) {
  const attempt = process.env.PG059_NATIVE_ATTEMPT ?? ""
  const password = process.env.PG059_NATIVE_PASSWORD ?? ""
  const port = process.env.PG059_NATIVE_PORT ?? ""
  assert.match(attempt, /^pg059-[a-f0-9]{12}$/)
  assert.match(password, /^[a-f0-9]{36}$/)
  assert.match(port, /^\d{4,5}$/)
  const url = `postgresql://pg059_owner:${password}@127.0.0.1:${port}/pg059_disposable?sslmode=disable`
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
      "SELECT current_database()='pg059_disposable' AND current_user='pg059_owner' AND shobj_description(oid,'pg_database')=$1 AS owned,current_setting('server_version_num')::int AS version FROM pg_database WHERE datname=current_database()",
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
    const rootQuery = adapter.queryRaw.bind(adapter)
    adapter.queryRaw = async (input) => {
      if (
        !coordination.at ||
        input.sql.match(/\bFROM\s+"public"\."([^"]+)"/i)?.[1] !== "Department"
      )
        return rootQuery(input)
      const dispatch = {
        operation: "department",
        phase: "dispatch",
        ordinal: ++ordinal,
        tx: null,
        sql: input.sql.replace(/\s+/g, " "),
      }
      events.push(dispatch)
      await coordination.at(dispatch)
      const result = await rootQuery(input)
      const completion = {
        ...dispatch,
        phase: "completion",
        ordinal: ++ordinal,
      }
      events.push(completion)
      await coordination.at(completion)
      return result
    }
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
        const operation = /^\s*INSERT\b.*"ServiceOperationLog"/is.test(sql)
          ? "audit"
          : !/"ServiceRequest"/.test(sql)
            ? null
            : /^\s*UPDATE\b/i.test(sql)
              ? "update"
              : /^\s*INSERT\b/i.test(sql)
                ? "insert"
                : /GROUP BY/i.test(sql)
                  ? "group"
                  : /COUNT\(/i.test(sql)
                    ? "count"
                    : /ORDER BY/i.test(sql)
                      ? "rows"
                      : null
        if (!operation || !coordination.at) return query(input)
        const identityResult = await ask({
          sql: "SELECT pg_backend_pid(),current_setting('transaction_isolation'),pg_current_xact_id()::text,pg_current_snapshot()::text",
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
          sql: input.sql.replace(/\s+/g, " "),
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
  const seed = await seedPg059History(prisma, `pg059-${label}`)
  const { server, origin } = await listen(createApp())
  cleanup.server = server
  const request = (
    path: string,
    actor: { token: string },
    method = "GET",
    body?: object,
  ) =>
    fetch(`${origin}/api${path}`, {
      method,
      headers: {
        authorization: `Bearer ${actor.token}`,
        ...(body ? { "content-type": "application/json" } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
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

const history = "/client/service-requests"
type History = {
  total: number
  summary: typeof summaryA
  requests: { id: string; status: string }[]
}
async function historyBody(response: Response): Promise<History> {
  assert.equal(response.status, 200)
  return response.json() as Promise<History>
}

function sameRows(
  before: Record<string, string[]>,
  after: Record<string, string[]>,
  allowed: string[],
) {
  const changes = Object.keys(after).filter(
    (table) => JSON.stringify(after[table]) !== JSON.stringify(before[table]),
  )
  assert.deepEqual(changes, [...allowed].sort())
}

function requestRows(snapshot: Record<string, string[]>, id: string) {
  return snapshot.ServiceRequest.map(
    (row) =>
      JSON.parse(row) as {
        id: string
        status: string
        clientId: string
        updatedAt: string
      },
  ).filter((row) => row.id === id)
}

async function observeBlocked(observer: pg.Client, pid: number) {
  for (let check = 0; check < 80; check++) {
    const result = await observer.query<{
      pid: number
      wait_event_type: string
      wait_event: string
    }>(
      `SELECT pid,wait_event_type,wait_event FROM pg_stat_activity WHERE datname=current_database() AND $1=ANY(pg_blocking_pids(pid))`,
      [pid],
    )
    if (result.rows[0]) return result.rows[0]
    await delay(50)
  }
  assert.fail("No independent PostgreSQL blocker observation")
}

async function installAuditFault(
  writer: pg.Client,
  pid: number,
  name: string,
  event: string,
) {
  assert.ok(Number.isSafeInteger(pid))
  assert.match(name, /^[a-z0-9_]+$/)
  assert.match(event, /^[A-Z_]+$/)
  await writer.query(`CREATE FUNCTION ${name}() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN IF pg_backend_pid()=${pid} AND NEW.event='${event}' THEN RAISE EXCEPTION 'synthetic PG059 audit rollback'; END IF; RETURN NEW; END; $$;
    CREATE TRIGGER ${name} BEFORE INSERT ON "ServiceOperationLog" FOR EACH ROW EXECUTE FUNCTION ${name}();`)
}

async function removeAuditFault(writer: pg.Client, name: string) {
  await writer.query(
    `DROP TRIGGER IF EXISTS ${name} ON "ServiceOperationLog"; DROP FUNCTION IF EXISTS ${name}()`,
  )
}

test(
  "PG-059-T027 native Repeatable Read history",
  { timeout: 120_000 },
  async (t) => {
    for (const [variant, commit] of [
      ["V078", true],
      ["V079", false],
    ] as const) {
      await t.test(variant, async (lane) => {
        const f = await native(lane, variant.toLowerCase())
        const base = await historyBody(await f.request(history, f.owner))
        assert.deepEqual(
          base.requests.map(({ id }) => id),
          descFirst.map(f.requestId),
        )
        assert.deepEqual(base.summary, summaryA)
        assert.equal(base.total, 12)
        const foreign = await historyBody(await f.request(history, f.foreign))
        const snapshot = await f.snapshot()
        const held = gate(),
          resume = gate()
        let paused = false
        f.coordination.at = async (event) => {
          if (
            paused ||
            event.operation !== "rows" ||
            event.phase !== "completion"
          )
            return
          paused = true
          held.release()
          await resume.promise
        }
        const pending = f.request(history, f.owner)
        let writer: unknown
        try {
          await bounded(held.promise)
          await f.writer.query("BEGIN")
          writer = (
            await f.writer.query(
              "SELECT pg_backend_pid() pid,pg_current_xact_id()::text xid",
            )
          ).rows[0]
          await f.independentInsert(f.requestId("x"), "2026-12-01T00:00:00Z")
          await f.writer.query(commit ? "COMMIT" : "ROLLBACK")
        } finally {
          await f.writer.query("ROLLBACK")
          resume.release()
        }
        const retained = await historyBody(await pending)
        f.coordination.at = undefined
        const fresh = await historyBody(await f.request(history, f.owner))
        const sql = f.events.filter(({ tx }) => tx !== null)
        console.log(
          JSON.stringify({
            variant,
            writer,
            events: f.events,
            held: retained,
            fresh,
          }),
        )
        assert.deepEqual(
          sql.map(({ operation, phase }) => `${operation}:${phase}`),
          [
            "rows:dispatch",
            "rows:completion",
            "count:dispatch",
            "count:completion",
            "group:dispatch",
            "group:completion",
          ],
        )
        assert.equal(new Set(sql.map(({ tx }) => tx)).size, 1)
        assert.equal(new Set(sql.map(({ identity }) => identity?.pid)).size, 1)
        assert.equal(new Set(sql.map(({ identity }) => identity?.xid)).size, 1)
        assert.ok(
          sql.every(
            ({ identity }) => identity?.isolation === "repeatable read",
          ),
        )
        assert.notEqual((writer as { pid: number }).pid, sql[0].identity?.pid)
        assert.deepEqual(retained, base)
        assert.equal(fresh.total, commit ? 13 : 12)
        assert.deepEqual(
          fresh.summary,
          commit ? { ...summaryA, total: 13, pending: 4 } : summaryA,
        )
        assert.deepEqual(
          fresh.requests.map(({ id }) => id),
          (commit ? ["x", ...descFirst.slice(0, 9)] : descFirst).map(
            f.requestId,
          ),
        )
        assert.deepEqual(
          await historyBody(await f.request(history, f.foreign)),
          foreign,
        )
        const after = await f.snapshot()
        sameRows(snapshot, after, commit ? ["ServiceRequest"] : [])
        const onlyX = requestRows(after, f.requestId("x"))
        assert.equal(onlyX.length, commit ? 1 : 0)
        if (commit) {
          assert.equal(onlyX[0].clientId, f.owner.id)
          assert.equal(onlyX[0].status, "SUBMITTED")
          assert.deepEqual(
            after.ServiceRequest.filter(
              (row) =>
                (JSON.parse(row) as { id: string }).id !== f.requestId("x"),
            ),
            snapshot.ServiceRequest,
          )
        }
      })
    }
  },
)

test(
  "PG-059-T028 native cancellation and acceptance contention",
  { timeout: 120_000 },
  async (t) => {
    for (const [variant, accept, rollback] of [
      ["V080", false, false],
      ["V081", false, true],
      ["V082", true, false],
      ["V083", true, true],
    ] as const) {
      await t.test(variant, async (lane) => {
        const f = await native(lane, variant.toLowerCase())
        const id = f.requestId("r01")
        const cancel = `${history}/${id}/cancel`
        const snapshot = await f.snapshot()
        const held = gate(),
          resume = gate()
        let winnerPid = 0
        f.coordination.at = async (event) => {
          if (
            winnerPid ||
            event.operation !== "update" ||
            event.phase !== "completion"
          )
            return
          winnerPid = event.identity?.pid ?? 0
          held.release()
          await resume.promise
        }
        const first = f.request(
          accept ? `/request-inbox/${id}/accept` : cancel,
          accept ? f.headA : f.owner,
          "POST",
        )
        let second: Promise<Response> | undefined
        let blocker: Awaited<ReturnType<typeof observeBlocked>> | undefined
        const trigger = `pg059_${variant.toLowerCase()}`
        try {
          await bounded(held.promise)
          assert.ok(winnerPid)
          if (rollback)
            await installAuditFault(
              f.writer,
              winnerPid,
              trigger,
              accept ? "REQUEST_ACCEPTED" : "REQUEST_CANCELLED",
            )
          second = f.request(cancel, f.owner, "POST")
          blocker = await observeBlocked(f.reader, winnerPid)
        } finally {
          resume.release()
        }
        const firstResult = await first
        const secondResult = await second!
        if (rollback) await removeAuditFault(f.writer, trigger)
        f.coordination.at = undefined
        const after = await f.snapshot()
        const persisted = requestRows(after, id)[0]
        const firstWinsAcceptance = accept && !rollback
        const logs = after.ServiceOperationLog.filter(
          (row) => !snapshot.ServiceOperationLog.includes(row),
        ).map(
          (row) =>
            JSON.parse(row) as {
              event: string
              actorId: string
              requestId: string
              outcome: string
            },
        )
        console.log(
          JSON.stringify({
            variant,
            winnerPid,
            blocker,
            events: f.events,
            statuses: [firstResult.status, secondResult.status],
            persisted,
            logs,
          }),
        )
        assert.equal(blocker?.wait_event_type, "Lock")
        assert.notEqual(blocker?.pid, winnerPid)
        assert.ok(
          f.events.some(
            ({ identity, operation, phase }) =>
              identity?.pid === blocker?.pid &&
              operation === "update" &&
              phase === "dispatch",
          ),
        )
        assert.equal(firstResult.status, rollback ? 500 : 200)
        assert.equal(secondResult.status, rollback ? 200 : 409)
        assert.equal(
          persisted.status,
          firstWinsAcceptance ? "UNDER_REVIEW" : "CANCELLED",
        )
        const success = logs.filter(({ outcome }) => outcome === "SUCCESS")
        assert.deepEqual(
          success.map(({ event, actorId, requestId }) => ({
            event,
            actorId,
            requestId,
          })),
          [
            {
              event: firstWinsAcceptance
                ? "REQUEST_ACCEPTED"
                : "REQUEST_CANCELLED",
              actorId: firstWinsAcceptance ? f.headA.id : f.owner.id,
              requestId: id,
            },
          ],
        )
        if (firstWinsAcceptance) {
          const selected = persisted as typeof persisted & {
            acceptedAt: string
          }
          assert.ok(selected.acceptedAt)
          assert.deepEqual(persisted, {
            ...requestRows(snapshot, id)[0],
            status: "UNDER_REVIEW",
            acceptedDepartmentId: f.departmentA.id,
            acceptedById: f.headA.id,
            acceptedAt: selected.acceptedAt,
            conversationId: f.ownerConversation.id,
            updatedAt: persisted.updatedAt,
          })
          const row = await f.reader.query<{
            acceptedDepartmentId: string
            acceptedById: string
            conversationId: string
          }>(
            `SELECT "acceptedDepartmentId","acceptedById","conversationId" FROM "ServiceRequest" WHERE id=$1`,
            [id],
          )
          assert.deepEqual(row.rows, [
            {
              acceptedDepartmentId: f.departmentA.id,
              acceptedById: f.headA.id,
              conversationId: f.ownerConversation.id,
            },
          ])
          const workflow = await f.reader.query(
            `SELECT "requestId", state FROM "RequestWorkflow" WHERE "requestId"=$1`,
            [id],
          )
          assert.deepEqual(workflow.rows, [
            { requestId: id, state: "CONSULTATION" },
          ])
          const events = await f.reader.query<{
            id: string
            actorId: string
            type: string
          }>(
            `SELECT id,"actorId",type FROM "WorkflowEvent" WHERE "requestId"=$1`,
            [id],
          )
          assert.equal(events.rows.length, 1)
          assert.equal(events.rows[0].actorId, f.headA.id)
          assert.equal(events.rows[0].type, "CONSULTATION_OPENED")
          const notifications = await f.reader.query(
            `SELECT "userId","eventId" FROM "WorkflowNotification" WHERE "requestId"=$1`,
            [id],
          )
          assert.deepEqual(notifications.rows, [
            { userId: f.owner.id, eventId: events.rows[0].id },
          ])
          sameRows(snapshot, after, [
            "ServiceRequest",
            "ServiceOperationLog",
            "RequestConversation",
            "RequestWorkflow",
            "WorkflowEvent",
            "WorkflowNotification",
          ])
          for (const table of [
            "RequestWorkflow",
            "WorkflowEvent",
            "WorkflowNotification",
          ]) {
            const added = after[table].filter(
              (entry) => !snapshot[table].includes(entry),
            )
            assert.equal(added.length, 1)
            assert.deepEqual(
              after[table].filter((entry) => !added.includes(entry)),
              snapshot[table],
            )
          }
          const ownerBefore = snapshot.RequestConversation.map(
            (entry) => JSON.parse(entry) as { id: string; updatedAt: string },
          ).find(({ id }) => id === f.ownerConversation.id)
          const ownerAfter = after.RequestConversation.map(
            (entry) => JSON.parse(entry) as { id: string; updatedAt: string },
          ).find(({ id }) => id === f.ownerConversation.id)
          assert.notEqual(ownerAfter?.updatedAt, ownerBefore?.updatedAt)
          assert.deepEqual(ownerAfter, {
            ...ownerBefore,
            updatedAt: ownerAfter?.updatedAt,
          })
          const nonOwner = (rows: string[]) =>
            rows.filter(
              (entry) =>
                (JSON.parse(entry) as { id: string }).id !==
                f.ownerConversation.id,
            )
          assert.deepEqual(
            nonOwner(after.RequestConversation),
            nonOwner(snapshot.RequestConversation),
          )
        } else {
          sameRows(snapshot, after, ["ServiceRequest", "ServiceOperationLog"])
          const original = requestRows(snapshot, id)[0]
          assert.deepEqual(persisted, {
            ...original,
            status: "CANCELLED",
            updatedAt: persisted.updatedAt,
          })
        }
        assert.deepEqual(
          after.ServiceRequest.filter(
            (row) => (JSON.parse(row) as { id: string }).id !== id,
          ),
          snapshot.ServiceRequest.filter(
            (row) => (JSON.parse(row) as { id: string }).id !== id,
          ),
        )
      })
    }
  },
)

test(
  "PG-059-T029 native same-key submission",
  { timeout: 120_000 },
  async (t) => {
    for (const [variant, rollback, changed] of [
      ["V084", false, false],
      ["V085", true, false],
      ["V086", false, true],
    ] as const) {
      await t.test(variant, async (lane) => {
        const f = await native(lane, variant.toLowerCase())
        const pkg = await f.prisma.servicePackage.findFirstOrThrow({
          where: { serviceId: f.shared.id },
        })
        const input = {
          serviceId: f.shared.id,
          packageId: pkg.id,
          preferredSpecialistId: null,
          submissionKey: randomUUID(),
          goals: "Synthetic goal",
          requirements: "Synthetic requirements",
          expectedTimeline: "Synthetic timeline",
          additionalDetails: "",
        }
        const snapshot = await f.snapshot()
        const held = gate(),
          resume = gate()
        let firstPid = 0
        f.coordination.at = async (event) => {
          if (
            firstPid ||
            event.operation !== "insert" ||
            event.phase !== "completion"
          )
            return
          firstPid = event.identity?.pid ?? 0
          held.release()
          await resume.promise
        }
        const first = f.request(history, f.owner, "POST", input)
        let second: Promise<Response> | undefined
        let blocker: Awaited<ReturnType<typeof observeBlocked>> | undefined
        const trigger = `pg059_${variant.toLowerCase()}`
        try {
          await bounded(held.promise)
          assert.ok(firstPid)
          if (rollback)
            await installAuditFault(
              f.writer,
              firstPid,
              trigger,
              "REQUEST_SUBMITTED",
            )
          second = f.request(
            history,
            f.owner,
            "POST",
            changed ? { ...input, goals: "Changed synthetic goal" } : input,
          )
          blocker = await observeBlocked(f.reader, firstPid)
        } finally {
          resume.release()
        }
        const firstResult = await first
        const secondResult = await second!
        if (rollback) await removeAuditFault(f.writer, trigger)
        f.coordination.at = undefined
        const after = await f.snapshot()
        const firstBody = await firstResult.json()
        const secondBody = await secondResult.json()
        const rows = await f.reader.query<{
          id: string
          clientId: string
          projectGoals: string
          packageId: string
        }>(
          `SELECT id,"clientId","projectGoals","packageId" FROM "ServiceRequest" WHERE "submissionKey"=$1`,
          [input.submissionKey],
        )
        console.log(
          JSON.stringify({
            variant,
            firstPid,
            blocker,
            events: f.events,
            statuses: [firstResult.status, secondResult.status],
            rows: rows.rows,
          }),
        )
        assert.equal(blocker?.wait_event_type, "Lock")
        assert.notEqual(blocker?.pid, firstPid)
        assert.equal(blocker?.wait_event, "transactionid")
        const inserts = f.events.filter(
          ({ operation, phase }) =>
            operation === "insert" && phase === "dispatch",
        )
        assert.deepEqual(
          inserts.map(({ identity }) => identity?.pid),
          [firstPid, blocker?.pid],
        )
        assert.ok(
          inserts.every(
            ({ identity }) => identity?.isolation === "repeatable read",
          ),
        )
        assert.equal(firstResult.status, rollback ? 500 : 201)
        assert.equal(secondResult.status, changed ? 409 : 201)
        if (!rollback && !changed) assert.deepEqual(secondBody, firstBody)
        const id = (
          (rollback ? secondBody : firstBody) as {
            serviceRequest: { id: string }
          }
        ).serviceRequest.id
        assert.deepEqual(rows.rows, [
          {
            id,
            clientId: f.owner.id,
            projectGoals: input.goals,
            packageId: pkg.id,
          },
        ])
        const logs = await f.reader.query<{
          actorId: string
          requestId: string
        }>(
          `SELECT "actorId","requestId" FROM "ServiceOperationLog" WHERE event='REQUEST_SUBMITTED' AND "requestId"=$1`,
          [id],
        )
        assert.deepEqual(logs.rows, [{ actorId: f.owner.id, requestId: id }])
        sameRows(snapshot, after, ["ServiceRequest", "ServiceOperationLog"])
        assert.deepEqual(
          after.ServiceRequest.filter(
            (row) => (JSON.parse(row) as { id: string }).id !== id,
          ),
          snapshot.ServiceRequest,
        )
      })
    }
  },
)
