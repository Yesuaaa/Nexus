import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { setTimeout as delay } from "node:timers/promises"
import { test, type TestContext } from "node:test"
import pg from "pg"
import { createApp } from "../../../src/app.js"
import { disconnectPrisma, getPrisma } from "../../../src/lib/db.js"
import { closeServer, listen } from "../../support/pglite-app.js"
import {
  account,
  domainState,
  error,
  json,
  request,
  requirePg036Isolation,
  seedRun,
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
  const password = process.env.PG037_NATIVE_PASSWORD ?? ""
  assert.match(password, /^[a-f0-9]{32}$/)
  const uri =
    "postgresql://pg037_owner:" +
    password +
    "@127.0.0.1:55437/pg037_disposable?sslmode=disable"
  assert.equal(
    process.env.PG037_NATIVE_OWNED === "1" &&
      process.env.DATABASE_URL === uri &&
      process.env.DIRECT_URL === uri &&
      process.env.DATABASE_POOL_MAX === "4",
    true,
    "PG-037 native requires both exact owned targets",
  )
  const address = process.env.PG037_NATIVE_ADDRESS ?? ""
  assert.match(
    address,
    /^(172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3})$/,
  )
  return { uri, address }
}

function verifyIdentity(t: TestContext, identity: Identity, address: string) {
  assert.deepEqual(
    [identity.db, identity.role, identity.address],
    ["pg037_disposable", "pg037_owner", address],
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

type Run = Awaited<ReturnType<typeof setup>>
type ServerClient = Awaited<ReturnType<typeof connect>>
function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((finish) => {
    resolve = finish
  })
  return { promise, resolve }
}
async function waitFor<T>(
  read: () => T | Promise<T>,
  done: (result: T) => boolean,
  message: string,
) {
  const deadline = performance.now() + 4000
  for (;;) {
    const result = await read()
    if (done(result)) return result
    if (performance.now() > deadline) throw Error(message)
    await delay(20)
  }
}

async function observedPair(
  t: TestContext,
  holder: ServerClient,
  observer: ServerClient,
  namespace: number,
  id: string,
  first: () => Promise<Response>,
  second: () => Promise<Response>,
) {
  const fetches: Promise<Response>[] = []
  const activeWaiters = async () => {
    const db = await observer.client.query<{ pid: number }>(
      "SELECT pid FROM pg_locks WHERE locktype='advisory' AND classid=$1 AND objid=(hashtext($2)::bigint & 4294967295)::oid AND NOT granted ORDER BY pid",
      [namespace, id],
    )
    return db.rows.map((x) => x.pid)
  }
  await holder.client.query("BEGIN")
  try {
    await holder.client.query(
      "SELECT pg_advisory_xact_lock($1::int,hashtext($2))",
      [namespace, id],
    )
    fetches.push(first())
    void fetches[0]!.catch(() => {})
    const firstPid = (
      await waitFor(
        activeWaiters,
        (pids) => pids.length === 1,
        "First actual transaction did not queue",
      )
    )[0]!
    fetches.push(second())
    void fetches[1]!.catch(() => {})
    const pids = await waitFor(
      activeWaiters,
      (pids) => pids.length === 2,
      "Second actual transaction did not queue",
    )
    assert.equal(
      new Set([holder.identity.pid, observer.identity.pid, ...pids]).size,
      4,
    )
    assert.ok(pids.includes(firstPid))
    const identities = await observer.client.query<{
      pid: number
      datname: string
      usename: string
    }>(
      "SELECT pid,datname,usename FROM pg_stat_activity WHERE pid = ANY($1::int[]) ORDER BY pid",
      [pids],
    )
    assert.deepEqual(
      identities.rows,
      pids.map((pid) => ({
        pid,
        datname: "pg037_disposable",
        usename: "pg037_owner",
      })),
    )
    t.diagnostic(
      JSON.stringify({
        namespace,
        holder: holder.identity.pid,
        observer: observer.identity.pid,
        firstWaiter: firstPid,
        waiters: pids,
      }),
    )
  } finally {
    await holder.client.query("ROLLBACK")
  }
  const [one, two] = await Promise.all(fetches)
  t.diagnostic(
    "Native operation order returned HTTP " + one!.status + "/" + two!.status,
  )
  return [one!, two!] as const
}

async function verifyVariants(
  variants: readonly string[],
  assertion: (variant: string) => Promise<void>,
) {
  const failures: unknown[] = []
  for (const variant of variants) {
    try {
      await assertion(variant)
    } catch (cause) {
      failures.push(new Error(variant, { cause }))
    }
  }
  if (failures.length) throw new AggregateError(failures)
}

const originalQuery = pg.Client.prototype.query
const executeQuery = originalQuery as unknown as (
  this: pg.Client,
  ...args: unknown[]
) => unknown
function queryInfo(client: pg.Client, arg: unknown) {
  const text =
    typeof arg === "string"
      ? arg
      : arg && typeof arg === "object"
        ? Reflect.get(arg, "text")
        : ""
  const pid: unknown = Reflect.get(client, "processID")
  return {
    text: typeof text === "string" ? text : "",
    pid: typeof pid === "number" ? pid : -1,
  }
}
async function payout(run: Run, label: string, failed = false) {
  const { prisma, first, second, base } = run
  const source = await seedRun(prisma, first.user.id, second.user.id, label, [
    { snapshot: "Synthetic native payout", amount: "0.10" },
  ])
  const subject = source.items[0]!.id
  const batch = await prisma.payrollDisbursementBatch.create({
    data: { calculationId: source.calculation.id, createdBy: first.user.id },
  })
  const item = await prisma.payrollDisbursementItem.create({
    data: {
      batchId: batch.id,
      payrollItemId: subject,
      amount: source.items[0]!.netAmount!,
      destination: {
        create: {
          kind: "TEST_BANK",
          lastFour: "0000",
          createdBy: first.user.id,
        },
      },
      attempt: failed
        ? {
            create: {
              outcome: "FAILED",
              idempotencyKey: randomUUID(),
              createdBy: first.user.id,
            },
          }
        : undefined,
    },
  })
  const path = "/payroll/runs/" + source.run.id + "/reconciliation"
  const where = {
    calculationId: source.calculation.id,
    category: "FAILED_PAYOUT",
    subjectId: subject,
  }
  const observe = () => request(base, second, path + "/observations", "POST")
  const decide = (version = 0) =>
    request(base, second, path + "/decisions", "POST", {
      category: where.category,
      subjectId: subject,
      version,
      action: "START_REVIEW",
      reason: "Investigate the synthetic attempt",
      requestId: randomUUID(),
    })
  const simulationKey = randomUUID()
  const simulate = () =>
    request(
      base,
      first,
      "/payroll/disbursements/" + batch.id + "/items/" + item.id + "/simulate",
      "POST",
      {
        outcome: "FAILED",
        idempotencyKey: simulationKey,
      },
    )
  return {
    source,
    subject,
    batch,
    item,
    where,
    path,
    observe,
    decide,
    simulate,
    simulationKey,
  }
}

function localSimulation(t: TestContext) {
  const previous = [
    process.env.NODE_ENV,
    process.env.PAYROLL_LOCAL_SIMULATOR,
  ] as const
  t.after(() => {
    process.env.NODE_ENV = previous[0]!
    process.env.PAYROLL_LOCAL_SIMULATOR = previous[1]!
  })
  process.env.NODE_ENV = "development"
  process.env.PAYROLL_LOCAL_SIMULATOR = "true"
}

test(
  "PG-037-F005-A021-T021 orders observation and changing evidence at the actual payout batch lock",
  testOptions,
  async (t) => {
    const run = await setup(t, "observation-race")
    const holder = await connect(t)
    const observer = await connect(t)
    localSimulation(t)
    await verifyVariants(
      ["simulation-first", "observation-first"],
      async (order) => {
        const fixture = await payout(run, order)
        const simulationFirst = order === "simulation-first"
        const [first, second] = await observedPair(
          t,
          holder,
          observer,
          848228,
          fixture.batch.id,
          simulationFirst ? fixture.simulate : fixture.observe,
          simulationFirst ? fixture.observe : fixture.simulate,
        )
        const [simulation, observation] = simulationFirst
          ? [first, second]
          : [second, first]
        const initial =
          await run.prisma.payrollReconciliationException.findMany({
            where: fixture.where,
          })
        const attempts = await run.prisma.payrollTransferAttempt.findMany({
          where: { idempotencyKey: fixture.simulationKey },
        })
        assert.deepEqual(
          attempts.map(({ outcome, createdBy }) => [outcome, createdBy]),
          [["FAILED", run.first.user.id]],
        )
        assert.equal(simulation.status, 200)
        assert.deepEqual(await json(observation), {
          observed: simulationFirst ? 1 : 0,
        })
        assert.equal(initial.length, simulationFirst ? 1 : 0)
        if (!simulationFirst) {
          await error(
            await fixture.decide(),
            404,
            "Record observations before reviewing this exception",
          )
          assert.equal(
            await run.prisma.payrollReconciliationDecision.count({
              where: fixture.where,
            }),
            0,
          )
          assert.deepEqual(await json(await fixture.observe()), { observed: 1 })
        }
        const saved = await run.prisma.payrollReconciliationException.findMany({
          where: fixture.where,
        })
        assert.deepEqual(
          saved.map(({ status, version, observed }) => [
            status,
            version,
            observed,
          ]),
          [["OPEN", 0, true]],
        )
        assert.deepEqual(saved[0]?.firstEvidence, saved[0]?.lastEvidence)
      },
    )
  },
)

test(
  "PG-037-F005-A022-T022 rolls back provisional observation and decision when native audit insertion fails",
  testOptions,
  async (t) => {
    const run = await setup(t, "audit-failure")
    const { client } = await connect(t)
    await verifyVariants(["OBSERVED", "DECIDED"], async (activityName) => {
      const fixture = await payout(run, "audit-" + activityName, true)
      const observation = activityName === "OBSERVED"
      if (!observation) assert.equal((await fixture.observe()).status, 200)
      const state = async () => ({
        domain: await domainState(run.prisma),
        exceptions: await run.prisma.payrollReconciliationException.findMany({
          where: fixture.where,
        }),
        decisions: await run.prisma.payrollReconciliationDecision.findMany({
          where: fixture.where,
        }),
      })
      const before = await state()
      const subject = fixture.source.run.id
      assert.match(subject, /^[a-z0-9-]+$/)
      await client.query(`
      CREATE FUNCTION pg037_fail_audit() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF NEW."subjectId" = '${subject}' AND NEW.changes->>'activity' = 'RECONCILIATION_${activityName}'
          AND EXISTS (SELECT 1 FROM "PayrollReconciliationException" WHERE "calculationId" = NEW.changes->>'calculationId' AND version = ${observation ? 0 : 1})
        THEN RAISE EXCEPTION 'PG037 provisional write audit fault' USING ERRCODE = 'P0001';
        END IF;
        RETURN NEW;
      END $$;
      CREATE TRIGGER pg037_fail_audit BEFORE INSERT ON "WorkforceManagementChange"
      FOR EACH ROW EXECUTE FUNCTION pg037_fail_audit();
    `)
      const codes: string[] = []
      pg.Client.prototype.query = function (
        this: pg.Client,
        ...args: unknown[]
      ) {
        const result = executeQuery.call(this, ...args)
        if (result instanceof Promise) {
          return result.catch((failure: unknown) => {
            if (
              failure &&
              typeof failure === "object" &&
              Reflect.get(failure, "code") === "P0001"
            )
              codes.push("P0001")
            throw failure
          })
        }
        return result
      } as typeof originalQuery
      const operate = observation ? fixture.observe : () => fixture.decide()
      let status: number
      try {
        status = (await operate()).status
      } finally {
        pg.Client.prototype.query = originalQuery
        await client.query(
          'DROP TRIGGER pg037_fail_audit ON "WorkforceManagementChange"; DROP FUNCTION pg037_fail_audit()',
        )
      }
      assert.deepEqual(await state(), before)
      assert.equal(status, 500)
      assert.deepEqual(codes, ["P0001"])
      assert.equal((await operate()).status, 200)
      const committed = await state()
      assert.deepEqual(committed.domain.upstream, before.domain.upstream)
      assert.deepEqual(
        committed.exceptions.map(({ status, version }) => [status, version]),
        [[observation ? "OPEN" : "UNDER_REVIEW", observation ? 0 : 1]],
      )
      assert.deepEqual(
        committed.decisions.map(({ actorId }) => actorId),
        observation ? [] : [run.second.user.id],
      )
      assert.deepEqual(
        committed.domain.audit
          .filter(
            (row) => !before.domain.audit.some((entry) => entry.id === row.id),
          )
          .map(({ actorAccountId }) => actorAccountId),
        [run.second.user.id],
      )
    })
  },
)

test(
  "PG-037-F005-A023-T023 retains the production payout and history snapshot across a committed writer",
  testOptions,
  async (t) => {
    const run = await setup(t, "read-snapshot")
    localSimulation(t)
    const fixture = await payout(run, "read-snapshot")
    const entered = deferred<number>()
    const release = deferred<void>()
    const payoutPids = new Set<number>()
    const repeatableReadPids = new Set<number>()
    let held = false
    pg.Client.prototype.query = function (this: pg.Client, ...args: unknown[]) {
      const { text, pid } = queryInfo(this, args[0])
      if (/SET TRANSACTION ISOLATION LEVEL REPEATABLE READ/i.test(text))
        repeatableReadPids.add(pid)
      if (/^SELECT/i.test(text) && text.includes('"PayrollDisbursementItem"'))
        payoutPids.add(pid)
      if (
        !held &&
        /^SELECT/i.test(text) &&
        text.includes('"PayrollReconciliationException"') &&
        payoutPids.has(pid)
      ) {
        held = true
        entered.resolve(pid)
        return release.promise.then(() => executeQuery.call(this, ...args))
      }
      return executeQuery.call(this, ...args)
    } as typeof originalQuery
    const result = request(run.base, run.reader, fixture.path)
    void result.catch(() => {})
    try {
      const pid = await Promise.race([
        entered.promise,
        delay(4000).then(() => {
          throw Error(
            "Production history read was not held after payout lookup",
          )
        }),
      ])
      assert.ok(pid > 0)
      assert.ok(
        repeatableReadPids.has(pid),
        "The held history read belongs to the Repeatable Read backend",
      )
      assert.equal((await fixture.simulate()).status, 200)
      assert.deepEqual(await json(await fixture.observe()), { observed: 1 })
      assert.equal(
        await run.prisma.payrollTransferAttempt.count({
          where: {
            idempotencyKey: fixture.simulationKey,
            outcome: "FAILED",
            createdBy: run.first.user.id,
          },
        }),
        1,
      )
      assert.equal(
        await run.prisma.payrollReconciliationException.count({
          where: fixture.where,
        }),
        1,
      )
    } finally {
      pg.Client.prototype.query = originalQuery
      release.resolve()
      await result.catch(() => {})
    }
    type View = {
      amounts: { realPaid: string }
      employees: {
        total: number
        rows: { payrollItemId: string; attempt: { outcome: string } | null }[]
      }
      exceptions: {
        total: number
        rows: {
          subjectId: string
          observation: string
          lifecycle: string
          version: number
        }[]
      }
    }
    const snapshot = await json<View>(await result)
    const fresh = await json<View>(
      await request(run.base, run.reader, fixture.path),
    )
    const secondPage = await json<View>(
      await request(
        run.base,
        run.reader,
        fixture.path + "?page=2&exceptionPage=2",
      ),
    )
    assert.equal(snapshot.employees.total, fresh.employees.total)
    assert.deepEqual(
      snapshot.employees.rows.find(
        ({ payrollItemId }) => payrollItemId === fixture.subject,
      )?.attempt,
      null,
    )
    assert.deepEqual(snapshot.exceptions.rows, [])
    assert.equal(snapshot.exceptions.total, 0)
    assert.equal(
      fresh.employees.rows.find(
        ({ payrollItemId }) => payrollItemId === fixture.subject,
      )?.attempt?.outcome,
      "FAILED",
    )
    assert.deepEqual(
      fresh.exceptions.rows.map(
        ({ subjectId, observation, lifecycle, version }) => [
          subjectId,
          observation,
          lifecycle,
          version,
        ],
      ),
      [[fixture.subject, "CURRENT", "OPEN", 0]],
    )
    assert.equal(fresh.exceptions.total, 1)
    assert.deepEqual(
      [secondPage.employees.rows, secondPage.exceptions.rows],
      [[], []],
    )
    assert.deepEqual(
      [secondPage.employees.total, secondPage.exceptions.total],
      [1, 1],
    )
    assert.equal(snapshot.amounts.realPaid, "0.00")
    assert.equal(fresh.amounts.realPaid, "0.00")
  },
)
