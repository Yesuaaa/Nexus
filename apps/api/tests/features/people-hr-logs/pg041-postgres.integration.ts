import assert from "node:assert/strict"
import { randomBytes } from "node:crypto"
import { test } from "node:test"
import { PrismaPg } from "@prisma/adapter-pg"
import pg from "pg"
import { createApp } from "../../../src/app.js"
import { disconnectPrisma, getPrisma } from "../../../src/lib/db.js"
import { createManagementOperation } from "../../../src/shared/management-history.js"
import type { Prisma } from "../../../src/generated/prisma/client.js"
import { createEmployeeWithAttribution } from "../../../src/features/employees/employee-creation.service.js"
import { createEmployeeAccount } from "../../../src/features/employees/employees.service.js"
import { writeWorkforceManagementChange } from "../../../src/features/employees/workforce-management-history.js"
import {
  account,
  json,
  request,
  requirePg036Isolation,
} from "../../support/pg036-payroll-documents.js"
import { closeServer, listen } from "../../support/pglite-app.js"

function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

function ownedTarget() {
  requirePg036Isolation()
  assert.equal(process.env.PG041_NATIVE_OWNED, "1")
  assert.equal(process.env.DATABASE_POOL_MAX, "4")
  assert.match(process.env.PG041_NATIVE_PASSWORD ?? "", /^[a-f0-9]{32}$/)
  assert.match(process.env.PG041_NATIVE_PORT ?? "", /^[1-9]\d{3,4}$/)
  const target =
    "postgresql://pg041_owner:" +
    process.env.PG041_NATIVE_PASSWORD +
    "@127.0.0.1:" +
    process.env.PG041_NATIVE_PORT +
    "/pg041_disposable?sslmode=disable"
  assert.ok(
    process.env.DATABASE_URL === target && process.env.DIRECT_URL === target,
    "Native targets must match the verified owned URI",
  )
  return target
}

type Identity = {
  db: string
  role: string
  pid: number
  version: string
  address: string
}
type Snapshot = { pid: number; level: string; snapshot: string }
type History = {
  total: number
  page: number
  events: {
    operationId: string
    actor: { name: string; role: string }
    effects: { id: string }[]
  }[]
}

test(
  "PG-041-T025 actual Repeatable Read expansion across commit and rollback",
  { timeout: 90000 },
  async (t) => {
    const target = ownedTarget()
    process.env.JWT_SECRET = randomBytes(32).toString("base64url")
    const observer = new pg.Client({
      connectionString: target,
      connectionTimeoutMillis: 3000,
      statement_timeout: 3000,
    })
    await observer.connect()
    t.after(() => observer.end())
    const identitySql =
      "SELECT current_database() AS db,current_user AS role,pg_backend_pid() AS pid,current_setting('server_version') AS version,host(inet_server_addr()) AS address"
    const observed = (await observer.query<Identity>(identitySql)).rows[0]
    assert.equal(observed.db, "pg041_disposable")
    assert.equal(observed.role, "pg041_owner")
    assert.match(observed.version, /^16\./)
    assert.equal(observed.address, process.env.PG041_NATIVE_ADDRESS)
    const connect = PrismaPg.prototype.connect
    let hold:
      | {
          started: ReturnType<typeof deferred>
          release: ReturnType<typeof deferred>
          snapshots: { ordinal: number; phase: string; meta: Snapshot }[]
        }
      | undefined
    let ordinal = 0
    PrismaPg.prototype.connect = async function () {
      const adapter = await connect.call(this)
      const start = adapter.startTransaction.bind(adapter)
      adapter.startTransaction = async (...args) => {
        const tx = await start(...args)
        const current = ++ordinal
        const raw = tx.queryRaw.bind(tx)
        const active = hold
        tx.queryRaw = async (query) => {
          const phase = query.sql.includes("WITH matched AS")
            ? "matched"
            : query.sql.includes('SELECT h.*, left(actor."fullName"')
              ? "expanded"
              : null
          const result = await raw(query)
          if (active && phase) {
            const meta = await raw({
              sql: "SELECT pg_backend_pid() AS pid,current_setting('transaction_isolation') AS level,pg_current_snapshot()::text AS snapshot",
              args: [],
              argTypes: [],
            })
            const [pid, level, snapshot] = meta.rows[0]
            assert.equal(typeof pid, "number")
            assert.equal(typeof level, "string")
            assert.equal(typeof snapshot, "string")
            active.snapshots.push({
              ordinal: current,
              phase,
              meta: {
                pid: Number(pid),
                level: String(level),
                snapshot: String(snapshot),
              },
            })
            if (phase === "matched") {
              active.started.resolve()
              const deadline = AbortSignal.timeout(3000)
              await Promise.race([
                active.release.promise,
                new Promise<never>((_resolve, reject) =>
                  deadline.addEventListener(
                    "abort",
                    () => reject(deadline.reason),
                    { once: true },
                  ),
                ),
              ])
            }
          }
          return result
        }
        return tx
      }
      return adapter
    }
    t.after(async () => {
      PrismaPg.prototype.connect = connect
      await disconnectPrisma()
    })
    const prisma = getPrisma()!
    const { server, origin } = await listen(createApp())
    t.after(() => closeServer(server))
    const reader = await account(prisma, "pg041-native-reader", "SUPERADMIN")
    const department = await prisma.department.create({
      data: { name: "Synthetic Native Department" },
    })
    const snapshot = async () =>
      (
        await observer.query<{ state: unknown }>(`
      SELECT jsonb_build_object(
        'users',(SELECT jsonb_agg(jsonb_build_array(id,"fullName",role) ORDER BY id) FROM "User"),
        'employees',(SELECT jsonb_agg(to_jsonb(e) ORDER BY id) FROM "Employee" e),
        'departments',(SELECT jsonb_agg(to_jsonb(d) ORDER BY id) FROM "Department" d),
        'teams',(SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM "Team" t),
        'accountHistory',(SELECT jsonb_agg(to_jsonb(h) ORDER BY id) FROM "AccountManagementChange" h),
        'workforceHistory',(SELECT jsonb_agg(to_jsonb(h) ORDER BY id) FROM "WorkforceManagementChange" h)
      ) AS state
    `)
      ).rows[0].state
    const create = async (
      tx: Prisma.TransactionClient,
      operation: ReturnType<typeof createManagementOperation>,
      label: string,
    ) => {
      const fields = {
        fullName: "Synthetic Native Employee",
        email: label + "@example.test",
        departmentId: department.id,
        teamId: null,
        contactNumber: "09123456789",
        position: "Synthetic Position",
      }
      const user = await createEmployeeAccount(
        tx,
        fields,
        "synthetic-test-only",
      )
      return createEmployeeWithAttribution(
        tx,
        {
          ...fields,
          userId: user.id,
          employeeId: "EXP-" + label,
          employmentType: "FULL_TIME",
          status: "ACTIVE",
          startDate: new Date("2025-01-01T00:00:00Z"),
        },
        operation,
        "NEW_ACCOUNT",
      )
    }
    const observedHistory = async (actorId: string) =>
      (
        await observer.query<{
          id: string
          operationId: string
          actorRoleAtTime: string
          origin: string
          action: string
        }>(
          `SELECT "id","operationId","actorRoleAtTime","origin"::text AS "origin","action"::text AS "action"
      FROM "WorkforceManagementChange" WHERE "actorAccountId"=$1
      UNION ALL
      SELECT "id","operationId","actorRoleAtTime","origin"::text,"action"::text
      FROM "AccountManagementChange" WHERE "actorAccountId"=$1 ORDER BY id`,
          [actorId],
        )
      ).rows
    const rollbackMarker = new Error("PG041 intentional writer rollback")
    for (const commit of [true, false]) {
      const suffix = commit ? "commit" : "rollback"
      const actor = await account(prisma, "pg041-native-" + suffix)
      const actorSession = await prisma.session.findFirstOrThrow({
        where: { userId: actor.user.id },
      })
      const auth = { user: actor.user, sessionId: actorSession.id }
      const operation = createManagementOperation(auth)
      const secondOperation = createManagementOperation(auth)
      const { operationId } = operation
      const employee = await prisma.$transaction((tx) =>
        create(tx, operation, "pg041-base-" + suffix),
      )
      const subjectId = employee.id
      const initialRows = await observedHistory(actor.user.id)
      assert.deepEqual(initialRows.map(({ action }) => action).sort(), [
        "ASSIGNMENT_CHANGED",
        "CREATED",
        "CREATED",
      ])
      const initialIds = initialRows.map(({ id }) => id).sort()
      const initialState = await snapshot()
      const url =
        origin +
        "/api/people-hr-logs?" +
        new URLSearchParams({ actorId: actor.user.id })
      const barrier = {
        started: deferred(),
        release: deferred(),
        snapshots: [] as { ordinal: number; phase: string; meta: Snapshot }[],
      }
      hold = barrier
      const held = request(origin, reader, url.slice(origin.length)).then(
        (response) => json<History>(response),
      )
      let appendedId = ""
      let afterWriter: unknown
      try {
        await Promise.race([
          barrier.started.promise,
          held.then(() => {
            throw new Error("Reader returned before the hold point")
          }),
        ])
        hold = undefined
        const write = prisma.$transaction(async (tx) => {
          const [writer] = await tx.$queryRaw<
            Identity[]
          >`SELECT pg_backend_pid() AS pid`
          assert.notEqual(writer.pid, barrier.snapshots[0].meta.pid)
          assert.notEqual(writer.pid, observed.pid)
          await tx.user.update({
            where: { id: actor.user.id },
            data: { fullName: "Renamed " + suffix },
          })
          const extra = await writeWorkforceManagementChange(tx, operation, {
            subjectId,
            subjectType: "EMPLOYEE",
            action: "PROFILE_UPDATED",
            origin: "EMPLOYEE_MANAGEMENT",
            changedFields: ["fullName"],
            changes: {},
          })
          appendedId = extra.id
          await create(tx, secondOperation, "pg041-writer-" + suffix)
          if (!commit) throw rollbackMarker
        })
        if (commit) await write
        else await assert.rejects(write, (error) => error === rollbackMarker)
        const seen = await observedHistory(actor.user.id)
        assert.deepEqual(
          seen
            .filter((row) => row.operationId === operationId)
            .map(({ id }) => id)
            .sort(),
          (commit ? [...initialIds, appendedId] : initialIds).sort(),
        )
        assert.deepEqual(
          seen
            .filter((row) => row.operationId === secondOperation.operationId)
            .map(({ action }) => action)
            .sort(),
          commit ? ["ASSIGNMENT_CHANGED", "CREATED", "CREATED"] : [],
        )
        assert.ok(
          seen.every(
            (row) =>
              row.actorRoleAtTime === "ADMIN" &&
              row.origin === "EMPLOYEE_MANAGEMENT",
          ),
        )
        afterWriter = await snapshot()
        if (!commit) assert.deepEqual(afterWriter, initialState)
        const state = await observer.query<{ fullName: string }>(
          'SELECT "fullName" FROM "User" WHERE id=$1',
          [actor.user.id],
        )
        assert.equal(
          state.rows[0].fullName,
          commit ? "Renamed " + suffix : actor.user.fullName,
        )
      } finally {
        hold = undefined
        barrier.release.resolve()
      }
      const first = await held
      const fresh = await request(
        origin,
        reader,
        url.slice(origin.length),
      ).then((response) => json<History>(response))
      assert.deepEqual(
        barrier.snapshots.map(({ phase }) => phase),
        ["matched", "expanded"],
      )
      assert.equal(barrier.snapshots[0].ordinal, barrier.snapshots[1].ordinal)
      assert.deepEqual(barrier.snapshots[0].meta, barrier.snapshots[1].meta)
      assert.equal(barrier.snapshots[0].meta.level, "repeatable read")
      assert.equal(first.total, 1)
      assert.equal(first.page, 1)
      assert.equal(first.events[0].operationId, operationId)
      assert.equal(first.events[0].actor.name, actor.user.fullName)
      assert.deepEqual(
        first.events[0].effects.map(({ id }) => id).sort(),
        initialIds,
      )
      assert.equal(fresh.total, commit ? 2 : 1)
      assert.deepEqual(
        fresh.events.map((event) => event.operationId).sort(),
        (commit
          ? [operationId, secondOperation.operationId]
          : [operationId]
        ).sort(),
      )
      const freshPrimary = fresh.events.find(
        (event) => event.operationId === operationId,
      )
      assert.ok(freshPrimary)
      assert.equal(
        freshPrimary.actor.name,
        commit ? "Renamed " + suffix : actor.user.fullName,
      )
      assert.equal(freshPrimary.actor.role, "ADMIN")
      assert.deepEqual(
        freshPrimary.effects.map(({ id }) => id).sort(),
        (commit ? [...initialIds, appendedId] : initialIds).sort(),
      )
      assert.deepEqual(await snapshot(), afterWriter)
    }
    const empty = {
      started: deferred(),
      release: deferred(),
      snapshots: [] as { ordinal: number; phase: string; meta: Snapshot }[],
    }
    hold = empty
    empty.release.resolve()
    try {
      const page = await json<History>(
        await request(
          origin,
          reader,
          "/api/people-hr-logs?operationId=00000000-0000-4000-8000-000000000000",
        ),
      )
      assert.equal(page.total, 0)
      assert.deepEqual(page.events, [])
      assert.deepEqual(
        empty.snapshots.map(({ phase }) => phase),
        ["matched"],
      )
    } finally {
      hold = undefined
    }
  },
)
