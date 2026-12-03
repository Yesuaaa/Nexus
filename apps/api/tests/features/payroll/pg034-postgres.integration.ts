import assert from "node:assert/strict"
import { setTimeout as delay } from "node:timers/promises"
import { test, type TestContext } from "node:test"
import pg from "pg"
import { createApp } from "../../../src/app.js"
import { disconnectPrisma, getPrisma } from "../../../src/lib/db.js"
import { closeServer, listen } from "../../support/pglite-app.js"
import {
  actor,
  callCompensation,
  compensationState,
  revision,
  seedVersion,
  writePath,
} from "../../support/pg034-compensation.js"

function target() {
  const password = process.env.PG034_NATIVE_PASSWORD ?? ""
  assert.match(password, /^[a-f0-9]{32}$/)
  const url = `postgresql://pg034_owner:${password}@127.0.0.1:55434/pg034_disposable?sslmode=disable`
  assert.equal(
    process.env.PG034_NATIVE_OWNED === "1" &&
      process.env.DATABASE_URL === url &&
      process.env.DIRECT_URL === url,
    true,
    "Expected the verified native target for both tooling and runtime",
  )
  const address = process.env.PG034_NATIVE_ADDRESS ?? ""
  assert.match(
    address,
    /^(172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3})$/,
  )
  return { url, address }
}
async function sqlClient(t: TestContext) {
  const { url, address } = target()
  const client = new pg.Client({
    connectionString: url,
    connectionTimeoutMillis: 3000,
    statement_timeout: 6000,
  })
  await client.connect()
  t.after(() => client.end())
  const { rows } = await client.query<{
    db: string
    role: string
    address: string
    pid: number
    version: string
  }>(
    "SELECT current_database() AS db,current_user AS role,host(inet_server_addr()) AS address,pg_backend_pid() AS pid,current_setting('server_version') AS version",
  )
  const identity = rows[0]!
  assert.deepEqual(
    [identity.db, identity.role, identity.address],
    ["pg034_disposable", "pg034_owner", address],
  )
  t.diagnostic(`PostgreSQL ${identity.version} PID ${identity.pid}`)
  return { client, pid: identity.pid }
}
async function setup(t: TestContext) {
  target()
  const prisma = getPrisma()!
  t.after(disconnectPrisma)
  const { server, origin } = await listen(createApp())
  t.after(() => closeServer(server))
  const create = (id: string, fullName = id) =>
    prisma.employee.create({
      data: { id, employeeId: id, fullName, status: "ACTIVE" },
    })
  return { prisma, create, base: origin + "/api" }
}

async function waitFor<T>(
  observation: () => Promise<T>,
  ready: (value: T) => boolean,
  label: string,
) {
  const end = performance.now() + 5000
  for (;;) {
    const value = await observation()
    if (ready(value)) return value
    if (performance.now() >= end) throw new Error(label)
    await delay(25)
  }
}

test(
  "PG-034-F009-A001-T025 independent compensation writers and audit rollback",
  { timeout: 90_000 },
  async (t) => {
    const { prisma, base, create } = await setup(t)
    const first = await actor(prisma, "native-first")
    const second = await actor(prisma, "native-second")
    const holder = await sqlClient(t)
    const observer = await sqlClient(t)
    assert.notEqual(holder.pid, observer.pid)
    const conflict = {
      status: 409,
      json: {
        error: "A compensation version already exists on or after this date",
      },
    }
    for (const [key, days, expected] of [
      ["same", ["2099-02-01", "2099-02-01"], [201, 409]],
      ["increasing", ["2099-02-01", "2099-02-02"], [201, 201]],
      ["newer-first", ["2099-02-02", "2099-02-01"], [201, 409]],
    ] as const) {
      const employee = await create("pg034-native-" + key)
      const initial = await seedVersion(
        prisma,
        employee.id,
        first.user.id,
        "2020-01-01",
      )
      const before = await compensationState(prisma)
      const pending: ReturnType<typeof callCompensation>[] = []
      let pids: number[]
      await holder.client.query("BEGIN")
      try {
        await holder.client.query(
          "SELECT pg_advisory_xact_lock(848221,hashtext($1))",
          [employee.id],
        )
        const readWaiters = async () => {
          const { rows } = await observer.client.query<{ pid: number }>(
            "SELECT DISTINCT pid FROM pg_locks WHERE NOT granted AND locktype='advisory' AND classid=848221 AND $1::int=ANY(pg_blocking_pids(pid))",
            [holder.pid],
          )
          return rows.map(({ pid }) => pid)
        }
        const post = (headers: Record<string, string>, day: string) =>
          callCompensation(base, headers, writePath(employee.id), {
            ...revision,
            effectiveFrom: day,
          })
        pending.push(post(first.headers, days[0]))
        void pending[0]!.catch(() => {})
        const firstWaiter = await waitFor(
          readWaiters,
          (waiters) => waiters.length === 1,
          "First compensation writer did not reach the production advisory lock",
        )
        pending.push(post(second.headers, days[1]))
        void pending[1]!.catch(() => {})
        pids = await waitFor(
          readWaiters,
          (waiters) => waiters.length === 2,
          "Second independent writer did not reach the production advisory lock",
        )
        assert.ok(pids.includes(firstWaiter[0]!))
      } finally {
        await holder.client.query("ROLLBACK")
      }
      const responses = await Promise.all(pending)
      const after = await compensationState(prisma)
      const versions = after.versions
        .filter(({ employeeId }) => employeeId === employee.id)
        .sort((a, b) => a.effectiveFrom.getTime() - b.effectiveFrom.getTime())
      const added = versions.filter(({ id }) => id !== initial.id)
      const newAudit = after.audit.filter(
        ({ subjectId }) => subjectId === employee.id,
      )
      t.diagnostic(
        JSON.stringify({
          scenario: key,
          waiters: pids,
          responses: responses.map(({ status }) => status),
          dates: versions.map(({ effectiveFrom, effectiveTo }) => [
            effectiveFrom,
            effectiveTo,
          ]),
        }),
      )
      assert.deepEqual(
        after.versions.filter(({ employeeId }) => employeeId !== employee.id),
        before.versions.filter(({ employeeId }) => employeeId !== employee.id),
      )
      for (const boundary of [
        "employees",
        "departments",
        "runs",
        "calculations",
        "items",
        "itemComponents",
        "payslips",
        "batches",
        "transfers",
      ] as const)
        assert.deepEqual(after[boundary], before[boundary])
      assert.equal(
        versions[0]?.effectiveTo?.toISOString().slice(0, 10),
        key === "newer-first" ? "2099-02-01" : "2099-01-31",
      )
      assert.equal(versions.at(-1)?.effectiveTo, null)
      assert.equal(
        added.length,
        expected.filter((status) => status === 201).length,
      )
      assert.equal(newAudit.length, added.length)
      if (key === "increasing")
        assert.equal(
          added[0]?.effectiveTo?.toISOString().slice(0, 10),
          "2099-02-01",
        )
      for (const [index, version] of added.entries()) {
        assert.equal(
          version.effectiveFrom.toISOString().slice(0, 10),
          days[index],
        )
        const creator =
          key === "same"
            ? responses[0]?.status === 201
              ? first.user.id
              : second.user.id
            : index === 0
              ? first.user.id
              : second.user.id
        assert.equal(version.createdById, creator)
        assert.deepEqual(
          version.components.map(({ type, name, amount, calculationType }) => [
            type,
            name,
            amount.toFixed(2),
            calculationType,
          ]),
          [["ALLOWANCE", "Transport", "1250.05", "FIXED"]],
        )
        const audit = newAudit.find(
          ({ changes }) =>
            (changes as { versionId?: string }).versionId === version.id,
        )
        assert.deepEqual(
          [audit?.actorAccountId, audit?.actorRoleAtTime, audit?.action],
          [creator, "ADMIN", "VERSION_CREATED"],
        )
        assert.deepEqual(audit?.changes, {
          previousVersionId: versions[index]?.id,
          versionId: version.id,
          reason: revision.changeReason,
        })
      }
      if (key === "same") {
        assert.deepEqual(
          responses.map(({ status }) => status).sort(),
          [201, 409],
        )
        assert.deepEqual(
          responses.find(({ status }) => status === 409),
          conflict,
        )
      } else {
        assert.deepEqual(
          responses.map(({ status }) => status),
          expected,
        )
        if (key === "newer-first") assert.deepEqual(responses[1], conflict)
      }
    }
    const employee = await create("pg034-native-rollback")
    const initial = await seedVersion(
      prisma,
      employee.id,
      first.user.id,
      "2020-01-01",
    )
    const before = await compensationState(prisma)
    await observer.client
      .query(`CREATE FUNCTION pg034_fail_audit() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF NEW."subjectId" = 'pg034-native-rollback' AND NEW.action::text = 'VERSION_CREATED'
        AND EXISTS (SELECT 1 FROM "EmployeeCompensation" WHERE "employeeId" = NEW."subjectId" AND "effectiveFrom" = DATE '2099-02-01')
        AND EXISTS (SELECT 1 FROM "EmployeeCompensation" WHERE "employeeId" = NEW."subjectId" AND "effectiveTo" = DATE '2099-01-31')
      THEN RAISE EXCEPTION 'PG-034 synthetic audit failure after both version writes';
      END IF;
      RETURN NEW;
    END $$;
    CREATE TRIGGER pg034_fail_audit BEFORE INSERT ON "WorkforceManagementChange" FOR EACH ROW EXECUTE FUNCTION pg034_fail_audit();`)
    const write = () =>
      callCompensation(base, first.headers, writePath(employee.id), revision)
    let failed
    let rolledBack
    try {
      failed = await write()
      rolledBack = await compensationState(prisma)
    } finally {
      await observer.client.query(
        'DROP TRIGGER pg034_fail_audit ON "WorkforceManagementChange"; DROP FUNCTION pg034_fail_audit()',
      )
    }
    const retry = await write()
    const after = await compensationState(prisma)
    assert.deepEqual(rolledBack, before)
    assert.equal(failed.status, 500)
    assert.equal(retry.status, 201)
    const final = after.versions
      .filter(({ employeeId }) => employeeId === employee.id)
      .sort((a, b) => a.effectiveFrom.getTime() - b.effectiveFrom.getTime())
    assert.deepEqual(
      final.map(({ effectiveFrom, effectiveTo, createdById }) => [
        effectiveFrom.toISOString().slice(0, 10),
        effectiveTo?.toISOString().slice(0, 10) ?? null,
        createdById,
      ]),
      [
        ["2020-01-01", "2099-01-31", first.user.id],
        ["2099-02-01", null, first.user.id],
      ],
    )
    const audit = after.audit.filter(
      ({ subjectId }) => subjectId === employee.id,
    )
    assert.equal(audit.length, 1)
    assert.deepEqual(audit[0]?.changes, {
      previousVersionId: initial.id,
      versionId: final[1]?.id,
      reason: revision.changeReason,
    })
    t.diagnostic(
      "Audit INSERT fault returned 500 after prior closure and new version insertion; snapshot equality and one 201 retry verified",
    )
  },
)

function latch() {
  let release!: () => void
  const promise = new Promise<void>((resolve) => {
    release = resolve
  })
  return { promise, release }
}

test(
  "PG-034-F009-A002-T026 production compensation rows/count overlap",
  { timeout: 90_000 },
  async (t) => {
    t.mock.timers.enable({
      apis: ["Date"],
      now: new Date("2026-01-01T12:00:00.000Z"),
    })
    const { prisma, base, create } = await setup(t)
    const reader = await actor(prisma, "native-reader", "SUPERADMIN")
    const writer = await actor(prisma, "native-directory-writer")
    const observer = await sqlClient(t)
    const expected: string[] = []
    for (let n = 1; n <= 11; n++) {
      const sequence = String(n).padStart(2, "0")
      expected.push(
        (await create("pg034-window-" + sequence, "PG034 Window " + sequence))
          .id,
      )
    }
    const gate = latch()
    const events: { kind: string; pid: number }[] = []
    let pinned: number | undefined
    let observerCommit = false
    let armed = true
    const original = pg.Client.prototype.query
    const invoke = original as unknown as (
      this: pg.Client,
      ...args: unknown[]
    ) => unknown
    const adapted = function (this: pg.Client, ...args: unknown[]) {
      const candidate = args[0]
      const sql =
        typeof candidate === "string"
          ? candidate
          : typeof candidate === "object" && candidate
            ? Reflect.get(candidate, "text")
            : ""
      const pid: unknown = Reflect.get(this, "processID")
      if (!armed || typeof sql !== "string" || typeof pid !== "number")
        return invoke.apply(this, args)
      if (/^BEGIN\b/i.test(sql)) events.push({ kind: "begin", pid })
      if (/^SET TRANSACTION ISOLATION LEVEL REPEATABLE READ/i.test(sql))
        events.push({ kind: "repeatable-read", pid })
      if (/^COMMIT\b/i.test(sql) && pid === pinned)
        events.push({ kind: "commit-dispatched", pid })
      const predicate =
        sql.includes('"Employee"') && sql.includes('"EmployeeCompensation"')
      if (predicate && /\bcount\s*\(/i.test(sql) && pid === pinned) {
        events.push({ kind: "count-held", pid })
        return gate.promise.then(async () => {
          assert.equal(observerCommit, true)
          events.push({ kind: "count-dispatched", pid })
          const actual = await invoke.apply(this, args)
          events.push({ kind: "count-resolved", pid })
          return actual
        })
      }
      if (
        predicate &&
        /^SELECT\b/i.test(sql) &&
        !/\bcount\s*\(/i.test(sql) &&
        pinned === undefined
      ) {
        pinned = pid
        return Promise.resolve(invoke.apply(this, args)).then((actual) => {
          events.push({ kind: "rows-resolved", pid })
          return actual
        })
      }
      return invoke.apply(this, args)
    }
    const baseline = "?status=NOT_CONFIGURED&page=1"
    let pending: ReturnType<typeof callCompensation> | undefined
    let written: Awaited<ReturnType<typeof callCompensation>> | undefined
    let observed: Awaited<ReturnType<typeof callCompensation>> | undefined
    let committedDay: string | undefined
    try {
      pg.Client.prototype.query = adapted as typeof original
      pending = callCompensation(base, reader.headers, baseline)
      void pending.catch(() => {})
      const captured = await waitFor(
        async () => events.find(({ kind }) => kind === "count-held"),
        Boolean,
        "Production count dispatch was not captured",
      )
      assert.ok(captured)
      assert.notEqual(captured.pid, observer.pid)
      assert.deepEqual(
        events
          .filter(({ pid }) => pid === captured.pid)
          .map(({ kind }) => kind),
        ["begin", "repeatable-read", "rows-resolved", "count-held"],
      )
      written = await callCompensation(
        base,
        writer.headers,
        writePath(expected[0]!),
        { ...revision, effectiveFrom: "2026-01-01" },
      )
      const { rows } = await observer.client.query<{
        day: string
        creator: string
      }>(
        'SELECT "effectiveFrom"::text AS day, "createdById" AS creator FROM "EmployeeCompensation" WHERE "employeeId"=$1',
        [expected[0]],
      )
      committedDay = rows[0]?.day
      assert.deepEqual(rows, [{ day: "2026-01-01", creator: writer.user.id }])
      observerCommit = true
      events.push({ kind: "independent-commit-visible", pid: observer.pid })
      gate.release()
      observed = await pending
    } finally {
      gate.release()
      if (pending) await Promise.allSettled([pending])
      armed = false
      pg.Client.prototype.query = original
      t.diagnostic(
        JSON.stringify({
          observedSqlOrder: events,
          writerStatus: written?.status,
          committedDay,
          readerStatus: observed?.status,
        }),
      )
    }
    assert.equal(written?.status, 201)
    const sample = (result: { status: number; json: unknown }) => {
      assert.equal(result.status, 200)
      const data = result.json as {
        total: number
        rows: { employee: { id: string } }[]
      }
      return {
        total: data.total,
        ids: data.rows.map(({ employee }) => employee.id),
      }
    }
    assert.ok(observed)
    assert.deepEqual(sample(observed), {
      total: 11,
      ids: expected.slice(0, 10),
    })
    assert.deepEqual(
      sample(await callCompensation(base, reader.headers, baseline)),
      { total: 10, ids: expected.slice(1) },
    )
    assert.deepEqual(
      sample(
        await callCompensation(
          base,
          reader.headers,
          "?status=NOT_CONFIGURED&page=2",
        ),
      ),
      { total: 10, ids: [] },
    )
    assert.deepEqual(
      events.filter(({ pid }) => pid === pinned).map(({ kind }) => kind),
      [
        "begin",
        "repeatable-read",
        "rows-resolved",
        "count-held",
        "count-dispatched",
        "count-resolved",
        "commit-dispatched",
      ],
    )
  },
)
