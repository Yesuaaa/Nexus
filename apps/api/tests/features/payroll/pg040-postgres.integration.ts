import assert from "node:assert/strict"
import { randomBytes, randomUUID } from "node:crypto"

import { setTimeout as delay } from "node:timers/promises"
import { test, type TestContext } from "node:test"
import pg from "pg"
import { createApp } from "../../../src/app.js"
import { disconnectPrisma, getPrisma } from "../../../src/lib/db.js"
import { closeServer, listen } from "../../support/pglite-app.js"
import {
  account,
  request,
  requirePg036Isolation,
} from "../../support/pg036-payroll-documents.js"

const testOptions = { timeout: 90000 }
const identitySql =
  "SELECT current_database() AS db,current_user AS role,host(inet_server_addr()) AS address,pg_backend_pid() AS pid,current_setting('server_version') AS version"
type Identity = {
  db: string
  role: string
  address: string
  pid: number
  version: string
}

function target() {
  requirePg036Isolation()
  const password = process.env.PG040_NATIVE_PASSWORD ?? ""
  assert.match(password, /^[a-f0-9]{32}$/)
  const uri =
    "postgresql://pg040_owner:" +
    password +
    "@127.0.0.1:55440/pg040_disposable?sslmode=disable"
  assert.equal(
    process.env.PG040_NATIVE_OWNED === "1" &&
      process.env.DATABASE_URL === uri &&
      process.env.DIRECT_URL === uri &&
      process.env.DATABASE_POOL_MAX === "4",
    true,
    "PG-040 native requires both exact owned targets",
  )
  const address = process.env.PG040_NATIVE_ADDRESS ?? ""
  assert.match(
    address,
    /^(172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3})$/,
  )
  return { uri, address }
}

function verifyIdentity(t: TestContext, identity: Identity, address: string) {
  assert.deepEqual(
    [identity.db, identity.role, identity.address],
    ["pg040_disposable", "pg040_owner", address],
  )
  assert.match(identity.version, /^16\./)
  t.diagnostic(JSON.stringify({ native: identity }))
}

async function connect(t: TestContext) {
  const { uri, address } = target()
  const client = new pg.Client({
    connectionString: uri,
    connectionTimeoutMillis: 3000,
    statement_timeout: 9000,
  })
  await client.connect()
  t.after(() => client.end())
  const result = await client.query<Identity>(identitySql)
  const identity = result.rows[0]!
  verifyIdentity(t, identity, address)
  return { client, identity }
}

async function setup(t: TestContext, label: string) {
  const { address } = target()
  process.env.JWT_SECRET = randomBytes(32).toString("base64url")
  label += "-" + randomUUID().slice(0, 8)
  const prisma = getPrisma()!
  t.after(disconnectPrisma)
  const [identity] = await prisma.$queryRawUnsafe<Identity[]>(identitySql)
  verifyIdentity(t, identity!, address)
  const { server, origin } = await listen(createApp())
  t.after(() => closeServer(server))
  const first = await account(prisma, label + "-first")
  const second = await account(prisma, label + "-second")
  const reader = await account(prisma, label + "-reader", "SUPERADMIN")
  return { prisma, first, second, reader, base: origin + "/api" }
}

const settings = "/payroll/settings"
const defaults = {
  revision: 0,
  showCompanyLogo: true,
  showEmployeeId: true,
  requirePublicationConfirmation: true,
  requireSimulationConfirmation: false,
}

test(
  "[PG-040-F001-A018-T018] Production audit rows and count share a snapshot",
  testOptions,
  async (t) => {
    const { prisma, first, reader, base } = await setup(
      t,
      "pg040-audit-snapshot",
    )
    const observer = await connect(t)
    const ids = Array.from(
      { length: 10 },
      (_, index) => "pg040-audit-window-" + String(index).padStart(2, "0"),
    )
    const inserted = "pg040-audit-window-new"
    for (const id of ids) {
      await prisma.workforceManagementChange.create({
        data: {
          id,
          operationId: randomUUID(),
          actorAccountId: first.user.id,
          actorRoleAtTime: "ADMIN",
          subjectType: "PAYROLL_PERIOD",
          subjectId: id,
          action: "VERSION_CREATED",
          origin: "PAYROLL_MANAGEMENT",
          changedFields: [],
          changes: {},
          createdAt: new Date("2026-01-01T00:00:00Z"),
        },
      })
    }
    const read = (page: number) =>
      request(
        base,
        reader,
        settings + "/audit?subject=PAYROLL_PERIOD&page=" + page,
      )
    let release!: () => void
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const original = pg.Client.prototype.query
    const execute = original as unknown as (
      this: pg.Client,
      ...args: unknown[]
    ) => unknown
    const transactionPids = new Set<number>()
    const sequence: string[] = []
    let transactionPid = -1
    pg.Client.prototype.query = function (this: pg.Client, ...args: unknown[]) {
      const query = args[0]
      const text: unknown =
        typeof query === "string"
          ? query
          : query && typeof query === "object"
            ? Reflect.get(query, "text")
            : ""
      const pid: unknown = Reflect.get(this, "processID")
      if (typeof text !== "string" || typeof pid !== "number")
        return execute.apply(this, args)
      if (/^SET TRANSACTION ISOLATION LEVEL REPEATABLE READ/i.test(text))
        transactionPids.add(pid)
      if (/^(COMMIT|ROLLBACK)\b/i.test(text)) {
        transactionPids.delete(pid)
        if (pid === transactionPid) sequence.push(text.toUpperCase())
      }
      if (
        /^SELECT\b/i.test(text) &&
        text.includes('"WorkforceManagementChange"') &&
        transactionPids.has(pid)
      ) {
        if (transactionPid === -1 && !/\bcount\s*\(/i.test(text)) {
          transactionPid = pid
          return Promise.resolve(execute.apply(this, args)).then((value) => {
            sequence.push("rows completed")
            return value
          })
        }
        if (pid === transactionPid && /\bcount\s*\(/i.test(text)) {
          sequence.push("count held")
          return gate.then(() => {
            sequence.push("count dispatched")
            return execute.apply(this, args)
          })
        }
      }
      if (
        pid === transactionPid &&
        transactionPids.has(pid) &&
        /^SELECT\b/i.test(text) &&
        text.includes('"User"')
      )
        sequence.push("actors dispatched")
      return execute.apply(this, args)
    } as typeof original
    const pending = read(1)
    void pending.catch(() => undefined)
    let held: Response
    try {
      const deadline = Date.now() + 5000
      while (!sequence.includes("count held") && Date.now() < deadline)
        await delay(25)
      assert.deepEqual(sequence, ["rows completed", "count held"])
      assert.notEqual(transactionPid, observer.identity.pid)
      await observer.client.query(
        `INSERT INTO "WorkforceManagementChange" ("id", "operationId", "actorAccountId", "actorRoleAtTime", "subjectType", "subjectId", "action", "origin", "changedFields", "changes", "createdAt")
       VALUES ($1::text,$2,$3,'ADMIN','PAYROLL_PERIOD',$1::varchar,'VERSION_CREATED','PAYROLL_MANAGEMENT',ARRAY[]::text[],'{}'::jsonb,'2026-01-02T00:00:00Z')`,
        [inserted, randomUUID(), first.user.id],
      )
      assert.equal(
        (
          await observer.client.query(
            'SELECT id FROM "WorkforceManagementChange" WHERE id=$1',
            [inserted],
          )
        ).rowCount,
        1,
      )
      sequence.push("independent commit observed")
    } finally {
      release()
      try {
        held = await pending
      } finally {
        pg.Client.prototype.query = original
      }
    }
    const fresh = await read(1)
    const second = await read(2)
    const ordered = [...ids].reverse()
    const responses = [held, fresh, second]
    const bodies = (await Promise.all(
      responses.map((response) => response.json()),
    )) as { total: number; rows: { id: string; actorName: string }[] }[]
    t.diagnostic(
      JSON.stringify({
        transactionPid,
        observerPid: observer.identity.pid,
        sequence,
      }),
    )
    assert.deepEqual(
      responses.map(({ status }) => status),
      [200, 200, 200],
    )
    assert.deepEqual(sequence, [
      "rows completed",
      "count held",
      "independent commit observed",
      "count dispatched",
      "actors dispatched",
      "COMMIT",
    ])
    assert.deepEqual(
      bodies.map(({ total, rows }) => ({
        total,
        ids: rows.map(({ id }) => id),
      })),
      [
        { total: 10, ids: ordered },
        { total: 11, ids: [inserted, ...ordered.slice(0, 9)] },
        { total: 11, ids: ordered.slice(9) },
      ],
    )
    assert.ok(
      bodies.every(({ rows }) =>
        rows.every(({ actorName }) => actorName === first.user.fullName),
      ),
    )
  },
)

async function overlap(
  t: TestContext,
  lock: number,
  requests: () => Promise<Response>[],
) {
  const holder = await connect(t)
  const observer = await connect(t)
  assert.notEqual(holder.identity.pid, observer.identity.pid)
  await holder.client.query("BEGIN")
  let pending: Promise<PromiseSettledResult<Response>[]> | undefined
  try {
    await holder.client.query("SELECT pg_advisory_xact_lock($1, 1)", [lock])
    pending = Promise.allSettled(requests())
    const deadline = Date.now() + 5000
    let waiters: number[] = []
    while (Date.now() < deadline) {
      const result = await observer.client.query<{ pid: number }>(
        "SELECT DISTINCT l.pid FROM pg_locks l JOIN pg_stat_activity a USING(pid) WHERE l.locktype='advisory' AND l.classid=$1::oid AND l.objid=1 AND l.objsubid=2 AND NOT l.granted AND a.datname=current_database() AND a.usename=current_user AND $2=ANY(pg_blocking_pids(l.pid))",
        [lock, holder.identity.pid],
      )
      waiters = result.rows.map(({ pid }) => pid)
      if (waiters.length === 2) break
      await delay(25)
    }
    assert.equal(waiters.length, 2)
    assert.ok(
      waiters.every(
        (pid) => pid !== holder.identity.pid && pid !== observer.identity.pid,
      ),
    )
    t.diagnostic(JSON.stringify({ lock, waiters }))
  } finally {
    await holder.client.query("ROLLBACK")
    if (pending) await pending
  }
  assert.ok(pending)
  const responses = await pending
  return responses.map((result) => {
    if (result.status === "rejected") throw result.reason
    return result.value
  })
}

test(
  "[PG-040-F001-A016-T016] Schedule writers contend and commit one attributed successor",
  testOptions,
  async (t) => {
    const { prisma, first, second, base } = await setup(
      t,
      "pg040-schedule-lock",
    )
    assert.equal(await prisma.payrollConfiguration.count(), 0)
    const previous = await prisma.payrollConfiguration.create({
      data: {
        frequency: "MONTHLY",
        effectiveFrom: new Date("2080-01-01"),
        changeReason: "Synthetic predecessor schedule",
        createdById: first.user.id,
      },
    })
    const actors = [first, second]
    const inputs = actors.map((_, index) => ({
      frequency: "MONTHLY",
      currency: "PHP",
      firstCutoffDay: null,
      effectiveFrom: index ? "2081-02-01" : "2081-01-01",
      expectedLatestId: previous.id,
      changeReason: index
        ? "Synthetic second schedule"
        : "Synthetic first schedule",
    }))
    const responses = await overlap(t, 848222, () =>
      actors.map((actor, index) =>
        request(base, actor, settings + "/versions", "POST", inputs[index]),
      ),
    )
    const versions = await prisma.payrollConfiguration.findMany({
      orderBy: { effectiveFrom: "asc" },
    })
    const [closed, successor] = versions
    const audit = await prisma.workforceManagementChange.findMany({
      where: { subjectType: "PAYROLL_CONFIGURATION" },
    })
    assert.deepEqual(responses.map(({ status }) => status).sort(), [201, 409])
    const winner = responses.findIndex(({ status }) => status === 201)
    const input = inputs[winner]!
    const dayBefore = new Date(input.effectiveFrom)
    dayBefore.setUTCDate(dayBefore.getUTCDate() - 1)
    assert.equal(versions.length, 2)
    assert.deepEqual(closed, {
      ...previous,
      effectiveTo: dayBefore,
      updatedAt: closed?.updatedAt,
    })
    assert.ok(closed && closed.updatedAt >= previous.updatedAt)
    assert.equal(
      successor?.effectiveFrom.toISOString().slice(0, 10),
      input.effectiveFrom,
    )
    assert.equal(successor?.changeReason, input.changeReason)
    assert.equal(successor?.createdById, actors[winner]?.user.id)
    assert.equal(audit.length, 1)
    assert.equal(audit[0]?.subjectId, successor?.id)
    assert.equal(audit[0]?.actorAccountId, actors[winner]?.user.id)
    assert.deepEqual(audit[0]?.changes, {
      previousVersionId: previous.id,
      versionId: successor?.id,
      reason: input.changeReason,
    })
    assert.equal(await prisma.payrollPeriod.count(), 0)
    assert.equal(await prisma.payrollPreferences.count(), 0)
  },
)

test(
  "[PG-040-F001-A017-T017] Preference writers contend and increment one revision",
  testOptions,
  async (t) => {
    const { prisma, first, second, base } = await setup(
      t,
      "pg040-preference-lock",
    )
    assert.equal(await prisma.payrollPreferences.count(), 0)
    const actors = [first, second]
    const keys = ["showCompanyLogo", "showEmployeeId"] as const
    const schedules = await prisma.payrollConfiguration.findMany({
      orderBy: { id: "asc" },
    })
    const responses = await overlap(t, 848230, () =>
      actors.map((actor, index) =>
        request(base, actor, settings + "/preferences", "PUT", {
          ...defaults,
          [keys[index]!]: false,
        }),
      ),
    )
    const preferences = await prisma.payrollPreferences.findMany()
    const audit = await prisma.workforceManagementChange.findMany({
      where: { action: "PAYROLL_PREFERENCES_UPDATED" },
    })
    assert.deepEqual(responses.map(({ status }) => status).sort(), [200, 409])
    const winner = responses.findIndex(({ status }) => status === 200)
    const key = keys[winner]!
    assert.deepEqual(preferences, [
      { id: "payroll-preferences", ...defaults, revision: 1, [key]: false },
    ])
    assert.equal(audit.length, 1)
    assert.equal(audit[0]?.actorAccountId, actors[winner]?.user.id)
    assert.deepEqual(audit[0]?.changedFields, [key])
    assert.deepEqual(audit[0]?.changes, {
      [key]: { before: true, after: false },
    })
    assert.deepEqual(
      await prisma.payrollConfiguration.findMany({ orderBy: { id: "asc" } }),
      schedules,
    )
  },
)

test(
  "[PG-040-F001-A019-T019] Audit insertion failure rolls back both Settings transactions",
  testOptions,
  async (t) => {
    const { prisma, first, base } = await setup(t, "pg040-audit-rollback")
    const observer = await connect(t)
    const control = await prisma.workforceManagementChange.create({
      data: {
        operationId: randomUUID(),
        actorAccountId: first.user.id,
        actorRoleAtTime: "ADMIN",
        subjectType: "PAYROLL_RUN",
        subjectId: "pg040-independent-control",
        action: "VERSION_CREATED",
        origin: "PAYROLL_MANAGEMENT",
        changedFields: [],
        changes: {},
      },
    })
    const snapshot = async () => ({
      schedules: await prisma.payrollConfiguration.findMany({
        orderBy: { id: "asc" },
      }),
      preferences: await prisma.payrollPreferences.findMany(),
      history: await prisma.workforceManagementChange.findMany({
        orderBy: { id: "asc" },
      }),
      periods: await prisma.payrollPeriod.findMany({ orderBy: { id: "asc" } }),
    })
    let prior = await prisma.payrollConfiguration.findFirst({
      orderBy: { effectiveFrom: "desc" },
    })
    prior ??= await prisma.payrollConfiguration.create({
      data: {
        frequency: "MONTHLY",
        effectiveFrom: new Date("2080-01-01"),
        createdById: first.user.id,
        changeReason: "Synthetic rollback predecessor",
      },
    })
    const preference = (await snapshot()).preferences[0] ?? defaults
    const {
      revision,
      showCompanyLogo,
      showEmployeeId,
      requirePublicationConfirmation,
      requireSimulationConfirmation,
    } = preference
    const plan = [
      {
        method: "POST",
        path: "/versions",
        action: "VERSION_CREATED",
        subjectId: null,
        status: 201,
        input: {
          frequency: "MONTHLY",
          effectiveFrom: "2085-01-01",
          expectedLatestId: prior.id,
          changeReason: "Synthetic rollback successor",
          currency: "PHP",
          firstCutoffDay: null,
        },
      },
      {
        method: "PUT",
        path: "/preferences",
        action: "PAYROLL_PREFERENCES_UPDATED",
        subjectId: "payroll-preferences",
        status: 200,
        input: {
          revision,
          showCompanyLogo: !showCompanyLogo,
          showEmployeeId,
          requirePublicationConfirmation,
          requireSimulationConfirmation,
        },
      },
    ] as const
    const evidence = []
    for (const lane of plan) {
      const before = await snapshot()
      assert.match(first.user.id, /^[a-z0-9-]+$/)
      await observer.client.query(
        `CREATE FUNCTION pg040_fail_settings_audit() RETURNS trigger LANGUAGE plpgsql AS $$
       BEGIN
         IF NEW."actorAccountId" = '${first.user.id}'
           AND NEW."subjectType" = 'PAYROLL_CONFIGURATION'
           AND NEW."action" = '${lane.action}' THEN
           RAISE EXCEPTION 'PG040 synthetic audit failure';
         END IF;
         RETURN NEW;
       END $$`,
      )
      let failed: Response
      let rolledBack: Awaited<ReturnType<typeof snapshot>>
      try {
        await observer.client.query(
          'CREATE TRIGGER pg040_fail_settings_audit BEFORE INSERT ON "WorkforceManagementChange" FOR EACH ROW EXECUTE FUNCTION pg040_fail_settings_audit()',
        )
        failed = await request(
          base,
          first,
          settings + lane.path,
          lane.method,
          lane.input,
        )
        rolledBack = await snapshot()
      } finally {
        await observer.client.query(
          'DROP TRIGGER IF EXISTS pg040_fail_settings_audit ON "WorkforceManagementChange"',
        )
        await observer.client.query("DROP FUNCTION pg040_fail_settings_audit()")
      }
      const retry = await request(
        base,
        first,
        settings + lane.path,
        lane.method,
        lane.input,
      )
      const after = await snapshot()
      evidence.push({ lane, before, failed, rolledBack, retry, after })
    }
    for (const { lane, before, failed, rolledBack, retry, after } of evidence) {
      assert.equal(failed.status, 500)
      assert.deepEqual(rolledBack, before)
      assert.equal(retry.status, lane.status)
      assert.deepEqual(after.periods, before.periods)
      assert.deepEqual(
        after.history.find(({ id }) => id === control.id),
        control,
      )
      const events = after.history.filter(
        ({ id }) => !before.history.some((row) => row.id === id),
      )
      assert.equal(events.length, 1)
      assert.equal(events[0]?.action, lane.action)
      assert.equal(events[0]?.actorAccountId, first.user.id)
      if (lane.path === "/versions") {
        const successor = after.schedules.find(
          ({ effectiveFrom }) =>
            effectiveFrom.toISOString() === "2085-01-01T00:00:00.000Z",
        )
        assert.equal(after.schedules.length, before.schedules.length + 1)
        assert.equal(successor?.createdById, first.user.id)
        assert.equal(
          after.schedules
            .find(({ id }) => id === prior.id)
            ?.effectiveTo?.toISOString(),
          "2084-12-31T00:00:00.000Z",
        )
        assert.equal(events[0]?.subjectId, successor?.id)
        assert.deepEqual(after.preferences, before.preferences)
      } else {
        assert.deepEqual(after.schedules, before.schedules)
        assert.deepEqual(after.preferences, [
          { id: "payroll-preferences", ...lane.input, revision: revision + 1 },
        ])
        assert.equal(events[0]?.subjectId, lane.subjectId)
      }
    }
  },
)
