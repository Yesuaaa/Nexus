import assert from "node:assert/strict"
import { randomBytes, randomUUID } from "node:crypto"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import pg from "pg"
import { createApp } from "../../../src/app.js"
import { issueSession } from "../../../src/features/auth/auth.service.js"
import { disconnectPrisma, getPrisma } from "../../../src/lib/db.js"
import { closeServer, listen } from "../../support/pglite-app.js"
import { auditRow, observe } from "../../support/pg032-logs.js"

const target = process.env.PG032_POSTGRES_URL
const port = process.env.PG032_OWNED_PORT
const ownerFile = process.env.PG032_OWNED_MARKER
const owner = process.env.PG032_OWNER
if (
  !target ||
  target !== process.env.DATABASE_URL ||
  target !== process.env.DIRECT_URL ||
  !port ||
  !ownerFile ||
  !owner
)
  throw new Error("PG-032 PostgreSQL target and ownership guard are required")
const url = new URL(target)
if (
  url.protocol !== "postgresql:" ||
  url.hostname !== "127.0.0.1" ||
  url.port !== port ||
  url.pathname !== "/nexus_pg032" ||
  url.username !== "postgres" ||
  url.search !== "?sslmode=disable" ||
  readFileSync(ownerFile, "utf8") !== owner
)
  throw new Error("PG-032 isolated PostgreSQL target mismatch")

type Identity = {
  pid: number
  xid: string
  isolation: string
  database: string
  role: string
  version: string
}
const identitySql =
  "SELECT pg_backend_pid() AS pid, pg_current_xact_id()::text AS xid, current_setting('transaction_isolation') AS isolation, current_database() AS database, current_user AS role, current_setting('server_version') AS version"
const query = pg.Client.prototype.query

test(
  "PG-032-F018-A001-T018 committed and rolled-back history across read snapshots",
  { timeout: 120_000 },
  async (t) => {
    const clients: pg.Client[] = []
    t.after(async () => {
      for (const client of clients.reverse()) await client.end()
    })
    const connect = async () => {
      const client = new pg.Client({
        connectionString: target,
        connectionTimeoutMillis: 5000,
      })
      await client.connect()
      clients.push(client)
      const identity = (await client.query<Identity>(identitySql)).rows[0]
      assert.equal(identity.database, "nexus_pg032")
      assert.equal(identity.role, "postgres")
      return client
    }
    const writer = await connect()
    const rollback = await connect()
    const observer = await connect()
    assert.equal(
      (await observer.query('SELECT count(*)::int AS total FROM "User"'))
        .rows[0].total,
      0,
    )
    process.env.JWT_SECRET = randomBytes(32).toString("base64url")
    const prisma = getPrisma()!
    const { server, origin } = await listen(createApp())
    t.after(async () => {
      await closeServer(server)
      await disconnectPrisma()
    })
    for (const mode of ["search", "unsearched"])
      await t.test(mode, async (sub) => {
        const name = `PG032 ${mode} Actor`
        const person = await prisma.user.create({
          data: {
            email: `pg032-${mode}@example.test`,
            role: "SUPERADMIN",
            fullName: name,
            passwordHash: "synthetic",
          },
        })
        const employee = await prisma.employee.create({
          data: { employeeId: "pg032-" + mode, fullName: name },
        })
        const stamp = Date.now() - 120_000
        const from = new Date(stamp - 60_000)
        const to = new Date(stamp + 1000)
        // The second fixture uses an independent range to exclude earlier rows.
        const delta = mode === "search" ? -3_600_000 : 0
        const date = (offset: number) => new Date(stamp + delta + offset)
        const leave = await prisma.leaveRequest.create({
          data: {
            requestKey: randomUUID(),
            employeeId: employee.id,
            requestedById: person.id,
            type: "SICK",
            reason: "synthetic",
            startDate: date(0),
            endDate: date(0),
          },
        })
        const oldIds: string[] = []
        for (let i = 0; i < 27; i++) {
          const id = `${mode}-initial-${i}`
          if (i % 2 === 0) {
            await prisma.attendanceAudit.create({
              data: {
                ...auditRow(id, date(-1000 - i * 1000)),
                employeeId: employee.id,
                actorId: person.id,
              },
            })
            oldIds.push("attendance:" + id)
          } else {
            await prisma.leaveDecision.create({
              data: {
                id,
                requestId: leave.id,
                actorId: person.id,
                actionId: randomUUID(),
                action: "SUBMITTED",
                toStatus: "SUBMITTED",
                version: 1,
                createdAt: date(-1000 - i * 1000),
              },
            })
            oldIds.push("leave:" + id)
          }
        }
        const { token } = await issueSession(person)
        const filters = new URLSearchParams({
          from: new Date(from.getTime() + delta).toISOString(),
          to: new Date(to.getTime() + delta).toISOString(),
        })
        if (mode === "search") filters.set("search", name)
        const suffix = "/api/workforce-compliance-logs?"
        async function read(page = 1, window?: Record<string, unknown>) {
          const params = new URLSearchParams(filters)
          params.set("page", String(page))
          if (window) {
            params.set("asOf", String(window.asOf))
            params.set("snapshot", String(window.snapshot))
          }
          return observe(
            await fetch(origin + suffix + params, {
              headers: { authorization: `Bearer ${token}` },
              signal: AbortSignal.timeout(20_000),
            }),
          )
        }
        const committed = `${mode}-commit`,
          cancelled = `${mode}-rollback`
        async function insert(client: pg.Client, id: string) {
          await client.query("BEGIN")
          const current = (await client.query<Identity>(identitySql)).rows[0]
          const audit = auditRow(id, date(100))
          await client.query(
            'INSERT INTO "AttendanceAudit" (id,"actionId","entityId","entityType",action,reason,"createdAt",after,"employeeId","actorId") VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10)',
            [
              audit.id,
              audit.actionId,
              audit.entityId,
              audit.entityType,
              audit.action,
              audit.reason,
              audit.createdAt,
              JSON.stringify(audit.after),
              employee.id,
              person.id,
            ],
          )
          await client.query(
            'INSERT INTO "LeaveDecision" (id,"requestId","actorId","actionId",action,"toStatus",version,"createdAt") VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
            [
              id,
              leave.id,
              person.id,
              randomUUID(),
              "SUBMITTED",
              "SUBMITTED",
              1,
              date(200),
            ],
          )
          return current
        }
        async function persisted() {
          const { rows } = await observer.query<{
            table_name: string
            id: string
            writer: string
          }>(
            `SELECT 'audit' AS table_name,id,"writerTransaction" AS writer FROM "AttendanceAudit" WHERE id = ANY($1)
         UNION ALL SELECT 'leave',id,"writerTransaction" FROM "LeaveDecision" WHERE id = ANY($1) ORDER BY 1,2`,
            [[committed, cancelled]],
          )
          return rows
        }
        const protectedBefore = await prisma.leaveRequest.findUniqueOrThrow({
          where: { id: leave.id },
        })
        let initial: Awaited<ReturnType<typeof read>>
        let writerId: Identity, rollbackId: Identity
        let readIdentity: Identity | undefined
        const related: { phase: string; identity: Identity }[] = []
        let invisible: Awaited<ReturnType<typeof persisted>>
        let committedBeforeResume = false
        try {
          writerId = await insert(writer, committed)
          rollbackId = await insert(rollback, cancelled)
          invisible = await persisted()
          const seam = sub.mock.method(
            pg.Client.prototype,
            "query",
            function (this: pg.Client, ...args: unknown[]) {
              const input = args[0]
              const sql =
                typeof input === "string"
                  ? input
                  : input && typeof input === "object" && "text" in input
                    ? String(input.text)
                    : ""
              const output: unknown = Reflect.apply(query, this, args)
              if ([writer, rollback, observer].includes(this)) return output
              const phase = sql.includes(
                "date_trunc('milliseconds', CURRENT_TIMESTAMP)",
              )
                ? "snapshot"
                : sql.includes("SELECT h.*, left(actor.")
                  ? "effects"
                  : sql.includes("WITH matched AS") ||
                      sql.includes('SELECT "groupId" FROM')
                    ? "match"
                    : null
              if (!phase) return output
              return Promise.resolve(output).then(async (value) => {
                const { rows } = (await Reflect.apply(query, this, [
                  identitySql,
                ])) as { rows: Identity[] }
                if (phase === "snapshot") {
                  readIdentity = rows[0]
                  await writer.query("COMMIT")
                  await rollback.query("ROLLBACK")
                  committedBeforeResume = (await persisted()).length === 2
                } else related.push({ phase, identity: rows[0] })
                return value
              })
            },
          )
          try {
            initial = await read()
          } finally {
            seam.mock.restore()
          }
        } finally {
          await writer.query("ROLLBACK")
          await rollback.query("ROLLBACK")
        }
        const pinned = await read(2, initial.body)
        const fresh = await read()
        const tail = await read(2, fresh.body)
        const saved = await persisted()
        const protectedAfter = await prisma.leaveRequest.findUniqueOrThrow({
          where: { id: leave.id },
        })
        const groups = (response: typeof initial) =>
          response.body.events as {
            id: string
            effects: { id: string; target: { id: string; type: string } }[]
          }[]
        const ids = (response: typeof initial) =>
          groups(response).map(({ id }) => id)
        const expectedEffects = (groupIds: string[]) =>
          groupIds.map((groupId) => {
            const [source, id] = groupId.split(":")
            return {
              id: groupId,
              effects: [
                {
                  id,
                  type:
                    source === "leave" ? "Leave request" : "Attendance session",
                  subject: source === "leave" ? leave.id : "session-" + id,
                },
              ],
            }
          })
        const effects = (items: ReturnType<typeof groups>) =>
          items.map((group) => ({
            id: group.id,
            effects: group.effects.map(({ id, target }) => ({
              id,
              type: target.type,
              subject: target.id,
            })),
          }))
        sub.diagnostic(
          JSON.stringify({
            mode,
            provider: writerId.version,
            reader: readIdentity,
            phases: related.map(({ phase, identity }) => ({
              phase,
              pid: identity.pid,
              xid: identity.xid,
            })),
            commitPid: writerId.pid,
            rollbackPid: rollbackId.pid,
            committedBeforeResume,
            totals: [
              initial.body.total,
              pinned.body.total,
              fresh.body.total,
              tail.body.total,
            ],
          }),
        )
        assert.deepEqual(invisible, [])
        assert.deepEqual(saved, [
          { table_name: "audit", id: committed, writer: writerId.xid },
          { table_name: "leave", id: committed, writer: writerId.xid },
        ])
        assert.deepEqual(protectedAfter, protectedBefore)
        assert.ok(readIdentity)
        assert.equal(
          new Set([readIdentity.pid, writerId.pid, rollbackId.pid]).size,
          3,
        )
        assert.equal(
          new Set([readIdentity.xid, writerId.xid, rollbackId.xid]).size,
          3,
        )
        assert.equal(readIdentity.isolation, "repeatable read")
        assert.deepEqual(
          related.map(({ phase }) => phase),
          ["match", "effects"],
        )
        for (const { identity } of related)
          assert.deepEqual(identity, readIdentity)
        assert.ok(committedBeforeResume)
        assert.deepEqual(
          [initial.status, pinned.status, fresh.status, tail.status],
          [200, 200, 200, 200],
        )
        assert.deepEqual(
          [
            initial.body.total,
            pinned.body.total,
            fresh.body.total,
            tail.body.total,
          ],
          [27, 27, 29, 29],
        )
        assert.deepEqual(ids(initial), oldIds.slice(0, 25))
        assert.deepEqual(ids(pinned), oldIds.slice(25))
        assert.equal(pinned.body.snapshot, initial.body.snapshot)
        assert.equal(pinned.body.asOf, initial.body.asOf)
        assert.notEqual(fresh.body.snapshot, initial.body.snapshot)
        const freshIds = [
          "leave:" + committed,
          "attendance:" + committed,
          ...oldIds,
        ]
        assert.deepEqual(ids(fresh), freshIds.slice(0, 25))
        assert.deepEqual(ids(tail), freshIds.slice(25))
        assert.deepEqual(
          effects([...groups(initial), ...groups(pinned)]),
          expectedEffects(oldIds),
        )
        assert.deepEqual(
          effects([...groups(fresh), ...groups(tail)]),
          expectedEffects(freshIds),
        )
      })
  },
)
