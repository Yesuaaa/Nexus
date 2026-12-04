import assert from "node:assert/strict"
import { randomBytes } from "node:crypto"
import { test } from "node:test"
import { PrismaPg } from "@prisma/adapter-pg"
import pg from "pg"
import { createApp } from "../../../src/app.js"
import { disconnectPrisma, getPrisma } from "../../../src/lib/db.js"
import {
  json,
  request,
  requirePg036Isolation,
} from "../../support/pg036-payroll-documents.js"
import { closeServer, listen } from "../../support/pglite-app.js"
import {
  calendarFixture,
  endpoint,
  policy,
  protectedState,
  seedWorkload,
  week,
} from "../../support/pg044-workload.js"

function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

function ownedTarget() {
  requirePg036Isolation()
  assert.equal(process.env.PG044_NATIVE_OWNED, "1")
  assert.equal(process.env.DATABASE_POOL_MAX, "4")
  assert.match(process.env.PG044_NATIVE_PASSWORD ?? "", /^[a-f0-9]{32}$/)
  assert.match(process.env.PG044_NATIVE_PORT ?? "", /^[1-9]\d{3,4}$/)
  const target =
    "postgresql://pg044_owner:" +
    process.env.PG044_NATIVE_PASSWORD +
    "@127.0.0.1:" +
    process.env.PG044_NATIVE_PORT +
    "/pg044_disposable?sslmode=disable"
  assert.ok(
    process.env.DATABASE_URL === target && process.env.DIRECT_URL === target,
    "Native targets must match the verified owned URI",
  )
  assert.equal(process.env.SHADOW_DATABASE_URL, undefined)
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
type Roster = {
  departments: { id: string; name: string }[]
  week: string
  staff: {
    id: string
    fullName: string
    department: { id: string; name: string } | null
    assignments: { id: string; weeklyHours: number | null }[]
    capacity: { scheduledHours: number; timeOffHours: number } | null
    planning: { commitments: { title: string }[] }
  }[]
}

test(
  "PG-044-T024 production weekly snapshot survives independent capacity commit and rollback",
  { timeout: 90000 },
  async (t) => {
    const target = ownedTarget()
    process.env.JWT_SECRET = randomBytes(32).toString("base64url")
    const options = {
      connectionString: target,
      connectionTimeoutMillis: 3000,
      statement_timeout: 3000,
    }
    const observer = new pg.Client(options)
    const writer = new pg.Client(options)
    await observer.connect()
    t.after(() => observer.end())
    await writer.connect()
    t.after(() => writer.end())
    const identitySql =
      "SELECT current_database() AS db,current_user AS role,pg_backend_pid() AS pid,current_setting('server_version') AS version,host(inet_server_addr()) AS address"
    const observerIdentity = (await observer.query<Identity>(identitySql))
      .rows[0]
    const writerIdentity = (await writer.query<Identity>(identitySql)).rows[0]
    assert.equal(observerIdentity.db, "pg044_disposable")
    assert.equal(observerIdentity.role, "pg044_owner")
    assert.match(observerIdentity.version, /^16\./)
    assert.equal(observerIdentity.address, process.env.PG044_NATIVE_ADDRESS)
    assert.deepEqual(
      { ...writerIdentity, pid: observerIdentity.pid },
      observerIdentity,
    )
    assert.notEqual(writerIdentity.pid, observerIdentity.pid)
    type Stage = { ordinal: number; phase: string; meta?: Snapshot }
    let latch:
      | {
          started: ReturnType<typeof deferred>
          release: ReturnType<typeof deferred>
          stages: Stage[]
        }
      | undefined
    let transactionOrdinal = 0
    const connect = PrismaPg.prototype.connect
    PrismaPg.prototype.connect = async function () {
      const adapter = await connect.call(this)
      const start = adapter.startTransaction.bind(adapter)
      adapter.startTransaction = async (...args) => {
        const tx = await start(...args)
        const ordinal = ++transactionOrdinal
        const raw = tx.queryRaw.bind(tx)
        const active = latch
        tx.queryRaw = async (query) => {
          const phase = /\bFROM\s+(?:"public"\.)?"([^"]+)"/i.exec(
            query.sql,
          )?.[1]
          if (!active || !phase) return raw(query)
          const stage: Stage = { ordinal, phase }
          const firstEmployee =
            phase === "Employee" &&
            !active.stages.some((entry) => entry.phase === "Employee")
          active.stages.push(stage)
          const result = await raw(query)
          const response = await raw({
            sql: "SELECT pg_backend_pid() AS pid,current_setting('transaction_isolation') AS level,pg_current_snapshot()::text AS snapshot",
            args: [],
            argTypes: [],
          })
          const [pid, level, snapshot] = response.rows[0]
          stage.meta = {
            pid: Number(pid),
            level: String(level),
            snapshot: String(snapshot),
          }
          if (firstEmployee) {
            active.started.resolve()
            const timer = AbortSignal.timeout(2500)
            await Promise.race([
              active.release.promise,
              new Promise<never>((_resolve, reject) =>
                timer.addEventListener("abort", () => reject(timer.reason), {
                  once: true,
                }),
              ),
            ])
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
    const seed = await seedWorkload(prisma)
    const empty = await prisma.department.create({ data: { name: "Bravo" } })
    await calendarFixture(prisma, seed)
    const schedule = await policy(prisma, "Native policy", 360)
    await prisma.attendancePolicyAssignment.create({
      data: {
        employeeId: seed.staff.id,
        policyId: schedule.id,
        effectiveFrom: new Date("2026-01-01"),
      },
    })
    const read = async () =>
      json<Roster>(await request(origin, seed.reader, endpoint))
    function verify(result: Roster, scheduledHours: number) {
      assert.equal(result.week, week)
      assert.deepEqual(result.departments, [
        { id: seed.department.id, name: "Alpha" },
        { id: empty.id, name: "Bravo" },
      ])
      assert.deepEqual(
        result.staff.map(({ id, fullName, department }) => [
          id,
          fullName,
          department?.id,
        ]),
        [
          [seed.staff.id, "Alice", seed.department.id],
          [seed.lead.id, "Head", seed.department.id],
        ],
      )
      assert.deepEqual(result.staff[0].capacity, {
        scheduledHours,
        timeOffHours: 8,
      })
      assert.equal(result.staff[1].capacity, null)
      assert.deepEqual(
        result.staff[0].assignments.map(({ id, weeklyHours }) => [
          id,
          weeklyHours,
        ]),
        [[seed.allocation.id, 36]],
      )
      assert.deepEqual(result.staff[0].planning.commitments, [])
      assert.deepEqual(
        result.staff[1].planning.commitments.map(({ title }) => title),
        ["Service meeting", "Service meeting", "Service meeting"],
      )
    }
    const independent = async () =>
      (
        await observer.query(
          'SELECT "scheduledHours","timeOffHours" FROM "WorkloadCapacity" WHERE id=$1',
          [seed.capacity.id],
        )
      ).rows
    const original = await protectedState(prisma)
    const base = await read()
    verify(base, 40)
    for (const commit of [false, true]) {
      const control = {
        started: deferred(),
        release: deferred(),
        stages: [] as Stage[],
      }
      latch = control
      const held = read()
      try {
        await Promise.race([
          control.started.promise,
          held.then(() => {
            throw new Error("Reader returned before Employee latch")
          }),
        ])
        latch = undefined
        await writer.query("BEGIN")
        try {
          const update = await writer.query(
            'UPDATE "WorkloadCapacity" SET "scheduledHours"=56 WHERE id=$1',
            [seed.capacity.id],
          )
          assert.equal(update.rowCount, 1)
          await writer.query(commit ? "COMMIT" : "ROLLBACK")
        } catch (error) {
          await writer.query("ROLLBACK")
          throw error
        }
        assert.deepEqual(await independent(), [
          { scheduledHours: commit ? 56 : 40, timeOffHours: 8 },
        ])
      } finally {
        latch = undefined
        control.release.resolve()
        await held.catch(() => undefined)
      }
      const first = await held
      verify(first, 40)
      assert.deepEqual(first, base)
      const fresh = await read()
      verify(fresh, commit ? 56 : 40)
      assert.deepEqual(fresh, {
        ...base,
        staff: base.staff.map((row, index) =>
          index === 0 && commit
            ? { ...row, capacity: { scheduledHours: 56, timeOffHours: 8 } }
            : row,
        ),
      })
      const sequence = control.stages.map(({ phase }) => phase)
      assert.deepEqual(sequence.slice(0, 2), ["Department", "Employee"])
      for (const phase of [
        "ProjectStaff",
        "AttendancePolicyAssignment",
        "WorkflowConsultation",
        "ConversationMeeting",
        "LeaveRequestDay",
        "WorkloadCapacity",
      ]) {
        assert.ok(
          sequence.includes(phase),
          `Missing observed ${phase}: ${sequence.join(",")}`,
        )
      }
      const grouped = sequence
        .map((name, index) => (name === "Employee" ? index : -1))
        .filter((index) => index !== -1)
      assert.equal(grouped.length, 3)
      assert.ok(sequence.indexOf("WorkloadCapacity") < grouped[1])
      assert.equal(
        sequence.filter((phase) => phase === "ConversationMeeting").length,
        1,
      )
      const initial = control.stages[0]
      assert.ok(initial.meta)
      assert.equal(initial.meta.level, "repeatable read")
      assert.notEqual(initial.meta.pid, writerIdentity.pid)
      assert.notEqual(initial.meta.pid, observerIdentity.pid)
      for (const stage of control.stages) {
        assert.equal(stage.ordinal, initial.ordinal)
        assert.deepEqual(stage.meta, initial.meta)
      }
      const after = await protectedState(prisma)
      assert.deepEqual(after, {
        ...original,
        capacity: original.capacity.map((capacity) =>
          capacity.id === seed.capacity.id && commit
            ? { ...capacity, scheduledHours: 56 }
            : capacity,
        ),
      })
      t.diagnostic(
        JSON.stringify({
          commit,
          sequence,
          ordinal: initial.ordinal,
          snapshot: initial.meta,
          writerPid: writerIdentity.pid,
          observerPid: observerIdentity.pid,
          held: 40,
          fresh: commit ? 56 : 40,
        }),
      )
    }
  },
)
