import assert from "node:assert/strict"
import { randomBytes } from "node:crypto"
import { test, type TestContext } from "node:test"
import { PrismaPg } from "@prisma/adapter-pg"
import pg from "pg"
import { createApp } from "../../../src/app.js"
import { issueSession } from "../../../src/features/auth/auth.service.js"
import { disconnectPrisma, getPrisma } from "../../../src/lib/db.js"
import { closeServer, listen } from "../../support/pglite-app.js"
import {
  expectedHeadA,
  seedPg058Overview,
} from "../../support/pg058-overview.js"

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
  const attempt = process.env.PG058_NATIVE_ATTEMPT ?? ""
  const password = process.env.PG058_NATIVE_PASSWORD ?? ""
  const port = process.env.PG058_NATIVE_PORT ?? ""
  assert.match(attempt, /^pg058-[a-f0-9]{12}$/)
  assert.match(password, /^[a-f0-9]{36}$/)
  assert.match(port, /^\d{4,5}$/)
  const url = `postgresql://pg058_owner:${password}@127.0.0.1:${port}/pg058_disposable?sslmode=disable`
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
      "SELECT current_database()='pg058_disposable' AND current_user='pg058_owner' AND shobj_description(oid,'pg_database')=$1 AS owned,current_setting('server_version_num')::int AS version FROM pg_database WHERE datname=current_database()",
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
        const operation = !/"ServiceRequest"/.test(sql)
          ? null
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
  const seed = await seedPg058Overview(prisma, `pg058-${label}`)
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

type AnalyticalResponse = {
  department: { id: string; name: string }
  total: number
  statusCounts: Record<string, number>
  recentRequests: { id: string; status: string }[]
}

async function analytics(response: Response) {
  assert.equal(response.status, 200)
  const dto = (await response.json()) as AnalyticalResponse
  return {
    department: dto.department,
    total: dto.total,
    counts: dto.statusCounts,
    ids: dto.recentRequests.map(({ id }) => id),
    statuses: dto.recentRequests.map(({ status }) => status),
  }
}

function assertOnlyRowFields(
  before: string[],
  after: string[],
  id: string,
  changes: Record<string, string>,
) {
  const parse = (rows: string[]) =>
    rows.map((row) => JSON.parse(row) as Record<string, unknown>)
  const original = parse(before)
  const final = parse(after)
  const target = original.find((row) => row.id === id)
  assert.ok(target)
  assert.deepEqual(
    final.find((row) => row.id === id),
    { ...target, ...changes },
  )
  assert.deepEqual(
    final.filter((row) => row.id !== id),
    original.filter((row) => row.id !== id),
  )
}

test(
  "PG-058-T017 native statement snapshots",
  { timeout: 120_000 },
  async (t) => {
    for (const [variant, commit, update] of [
      ["V076", true, false],
      ["V077", false, false],
      ["V078", true, true],
    ] as const) {
      await t.test(`${variant} A080–A084`, async (lane) => {
        const f = await native(lane, variant.toLowerCase())
        const base = await analytics(await f.request("/overview", f.headA))
        assert.equal(base.total, 10)
        assert.deepEqual(base.counts, expectedHeadA.statusCounts)
        assert.deepEqual(
          base.ids,
          expectedHeadA.ids.map((id) => `${f.prefix}-${id}`),
        )
        const before = await f.snapshot()
        const heldGate = gate()
        const release = gate()
        const offset = f.events.length
        let paused = false
        f.coordination.at = async (event) => {
          if (paused || event.tx === null || event.phase !== "completion")
            return
          paused = true
          heldGate.release()
          await release.promise
        }
        const pending = f.request("/overview", f.headA)
        let writer: unknown
        try {
          await bounded(heldGate.promise)
          await f.writer.query("BEGIN")
          writer = (
            await f.writer.query(
              "SELECT pg_backend_pid() pid, pg_current_xact_id()::text xid",
            )
          ).rows[0]
          if (update) {
            await f.writer.query(
              'UPDATE "ServiceRequest" SET status = $2 WHERE id = $1',
              [`${f.prefix}-m02`, "UNDER_REVIEW"],
            )
          } else {
            await f.independentInsert(`${f.prefix}-x`, "2026-12-01T00:00:00Z")
          }
          await f.writer.query(commit ? "COMMIT" : "ROLLBACK")
        } finally {
          await f.writer.query("ROLLBACK")
          release.release()
        }
        const held = await analytics(await pending)
        f.coordination.at = undefined
        const events = f.events.slice(offset)
        const sql = events.filter((event) => event.tx !== null)
        const tx = sql[0]?.tx
        assert.ok(tx)
        assert.equal(new Set(sql.map((event) => event.tx)).size, 1)
        assert.equal(new Set(sql.map((event) => event.identity?.pid)).size, 1)
        assert.notEqual(sql[0]?.identity?.pid, (writer as { pid: number }).pid)
        assert.equal(new Set(sql.map((event) => event.identity?.xid)).size, 1)
        const lookups = events.filter(
          (event) =>
            event.operation === "department" && event.phase === "completion",
        )
        assert.ok(lookups.length >= 2)
        assert.ok(lookups.every((event) => event.ordinal < sql[0].ordinal))
        const next = structuredClone(base)
        if (commit && update) {
          next.counts.SUBMITTED = 2
          next.counts.UNDER_REVIEW = 2
          next.statuses[1] = "UNDER_REVIEW"
        } else if (commit) {
          next.total++
          next.counts.SUBMITTED++
          next.ids = [`${f.prefix}-x`, ...base.ids.slice(0, 4)]
          next.statuses = ["SUBMITTED", ...base.statuses.slice(0, 4)]
        }
        const first = sql.find(
          (event) => event.phase === "completion",
        )?.operation
        assert.ok(first === "count" || first === "group" || first === "rows")
        const isolation = sql[0]?.identity?.isolation
        assert.ok(
          isolation === "read committed" ||
            isolation === "repeatable read" ||
            isolation === "serializable",
        )
        const expectedHeld =
          isolation === "read committed"
            ? {
                department: base.department,
                total: first === "count" ? base.total : next.total,
                counts: first === "group" ? base.counts : next.counts,
                ids: first === "rows" ? base.ids : next.ids,
                statuses: first === "rows" ? base.statuses : next.statuses,
              }
            : base
        const fresh = await analytics(await f.request("/overview", f.headA))
        const after = await f.snapshot()
        console.log(JSON.stringify({ variant, writer, events, held, fresh }))
        assert.deepEqual(held, expectedHeld)
        assert.deepEqual(fresh, next)
        assert.deepEqual(
          Object.keys(after).filter(
            (key) => JSON.stringify(after[key]) !== JSON.stringify(before[key]),
          ),
          commit ? ["ServiceRequest"] : [],
        )
        if (commit) {
          const id = `${f.prefix}-${update ? "m02" : "x"}`
          const changed = after.ServiceRequest.filter(
            (row) => (JSON.parse(row) as { id: string }).id === id,
          )
          assert.equal(changed.length, 1)
          assert.deepEqual(
            after.ServiceRequest.filter(
              (row) => (JSON.parse(row) as { id: string }).id !== id,
            ),
            before.ServiceRequest.filter(
              (row) => (JSON.parse(row) as { id: string }).id !== id,
            ),
          )
          if (update) {
            assertOnlyRowFields(
              before.ServiceRequest,
              after.ServiceRequest,
              id,
              { status: "UNDER_REVIEW" },
            )
          } else {
            const inserted = JSON.parse(changed[0]) as Record<string, unknown>
            assert.equal(inserted.status, "SUBMITTED")
            assert.equal(inserted.serviceId, f.shared.id)
            assert.equal(inserted.clientId, f.owner.id)
            assert.equal(inserted.acceptedDepartmentId, null)
            // PostgreSQL JSON encodes this timestamp-without-time-zone column
            // without an offset. The writer and Prisma use UTC wall time.
            assert.match(
              String(inserted.createdAt),
              /^2026-12-01T00:00:00(?:\.0+)?$/,
            )
          }
        }
      })
    }
  },
)

test(
  "PG-058-T018 native headship and routing freshness",
  { timeout: 120_000 },
  async (t) => {
    for (const [variant, commit, changedTable] of [
      ["V079", true, "Department"],
      ["V080", false, "Department"],
      ["V081", true, "_ServiceDepartments"],
      ["V082", true, "ServiceRequest"],
    ] as const) {
      await t.test(`${variant} A085–A089`, async (lane) => {
        const f = await native(lane, variant.toLowerCase())
        const successorUser = await f.prisma.user.create({
          data: {
            id: `${f.prefix}-successor`,
            email: `${f.prefix}-successor@example.test`,
            fullName: "Synthetic successor",
            role: "STAFF",
            passwordHash: "synthetic-unused",
          },
        })
        const successor = await issueSession(successorUser)
        const base = await analytics(await f.request("/overview", f.headA))
        const before = await f.snapshot()
        const heldGate = gate()
        const release = gate()
        const offset = f.events.length
        let heldFirst = false
        f.coordination.at = async (event) => {
          if (event.tx === null || event.phase !== "dispatch" || heldFirst)
            return
          heldFirst = true
          heldGate.release()
          await release.promise
        }
        const pending = f.request("/overview", f.headA)
        let writer: unknown
        try {
          await bounded(heldGate.promise)
          await f.writer.query("BEGIN")
          writer = (
            await f.writer.query(
              "SELECT pg_backend_pid() pid, pg_current_xact_id()::text xid",
            )
          ).rows[0]
          if (changedTable === "Department") {
            await f.writer.query(
              'UPDATE "Department" SET "headId" = $2 WHERE id = $1',
              [f.departmentA.id, successorUser.id],
            )
          } else if (changedTable === "_ServiceDepartments") {
            await f.writer.query(
              'DELETE FROM "_ServiceDepartments" WHERE "A"=$1 AND "B"=$2',
              [f.departmentA.id, f.shared.id],
            )
          } else {
            await f.writer.query(
              'UPDATE "ServiceRequest" SET "acceptedDepartmentId"=$2,"acceptedById"=$3 WHERE id=$1',
              [`${f.prefix}-m03`, f.departmentB.id, f.headB.id],
            )
          }
          await f.writer.query(commit ? "COMMIT" : "ROLLBACK")
        } finally {
          await f.writer.query("ROLLBACK")
          release.release()
        }
        const held = await analytics(await pending)
        f.coordination.at = undefined
        const events = f.events.slice(offset)
        const firstAnalytical = events.find((event) => event.tx !== null)
        assert.ok(firstAnalytical)
        const lookups = events.filter(
          (event) =>
            event.operation === "department" && event.phase === "completion",
        )
        assert.ok(lookups.length >= 2)
        assert.ok(
          lookups.every((event) => event.ordinal < firstAnalytical.ordinal),
        )
        const counts = { ...base.counts }
        const after = await f.snapshot()
        console.log(JSON.stringify({ variant, writer, events, held }))
        assert.deepEqual(
          Object.keys(after).filter(
            (key) => JSON.stringify(after[key]) !== JSON.stringify(before[key]),
          ),
          commit ? [changedTable] : [],
        )
        if (variant === "V079") {
          assertOnlyRowFields(
            before.Department,
            after.Department,
            f.departmentA.id,
            { headId: successorUser.id },
          )
          assert.equal(held.total, 0)
          assert.deepEqual(held.counts, {})
          assert.deepEqual(held.ids, [])
          assert.equal((await f.request("/overview", f.headA)).status, 403)
          assert.deepEqual(
            await analytics(await f.request("/overview", successor)),
            base,
          )
        } else if (variant === "V080") {
          assert.deepEqual(held, base)
          assert.deepEqual(
            await analytics(await f.request("/overview", f.headA)),
            base,
          )
        } else {
          const unlinked = variant === "V081"
          const expected = unlinked
            ? ["m02", "m03", "m04", "m05", "m06"]
            : ["m01", "m02", "m04", "m05", "m06"]
          if (unlinked) counts.SUBMITTED = 2
          else delete counts.UNDER_REVIEW
          assert.equal(held.total, 9)
          assert.deepEqual(held.counts, counts)
          assert.deepEqual(
            held.ids,
            expected.map((id) => `${f.prefix}-${id}`),
          )
          assert.deepEqual(
            await analytics(await f.request("/overview", f.headA)),
            held,
          )
          if (unlinked) {
            const original = before._ServiceDepartments.filter((row) => {
              const link = JSON.parse(row) as { A: string; B: string }
              return link.A !== f.departmentA.id || link.B !== f.shared.id
            })
            assert.equal(original.length, before._ServiceDepartments.length - 1)
            assert.deepEqual(after._ServiceDepartments, original)
          } else {
            assertOnlyRowFields(
              before.ServiceRequest,
              after.ServiceRequest,
              `${f.prefix}-m03`,
              {
                acceptedDepartmentId: f.departmentB.id,
                acceptedById: f.headB.id,
              },
            )
            const foreign = await analytics(
              await f.request("/overview", f.headB),
            )
            assert.equal(foreign.total, 4)
            assert.deepEqual(foreign.counts, { SUBMITTED: 2, UNDER_REVIEW: 2 })
            assert.deepEqual(
              foreign.ids,
              ["f01", "f02", "m01", "m03"].map((id) => `${f.prefix}-${id}`),
            )
          }
        }
      })
    }
  },
)
