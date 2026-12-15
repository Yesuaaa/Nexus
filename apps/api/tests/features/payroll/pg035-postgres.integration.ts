import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { setTimeout as delay } from "node:timers/promises"
import { test, type TestContext } from "node:test"
import pg from "pg"
import { createApp } from "../../../src/app.js"
import { getPrisma, disconnectPrisma } from "../../../src/lib/db.js"
import { livePayrollDisbursements } from "../../../src/features/payroll/payroll-xendit-payout.js"
import { closeServer, listen } from "../../support/pglite-app.js"
import {
  actor,
  assertError,
  call,
  enableSimulator,
  itemAction,
  payload,
  seedBatch,
  snapshot,
  sourceRun,
  testDestination,
  upstream,
} from "../../support/pg035-disbursements.js"

function target() {
  const password = process.env.PG035_NATIVE_PASSWORD ?? ""
  assert.match(password, /^[a-f0-9]{32}$/)
  const url =
    "postgresql://pg035_owner:" +
    password +
    "@127.0.0.1:55435/pg035_disposable?sslmode=disable"
  assert.equal(
    process.env.PG035_NATIVE_OWNED === "1" &&
      process.env.DATABASE_URL === url &&
      process.env.DIRECT_URL === url,
    true,
    "Expected both verified native datasource bindings",
  )
  const address = process.env.PG035_NATIVE_ADDRESS ?? ""
  assert.match(
    address,
    /^(172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3})$/,
  )
  assert.equal(livePayrollDisbursements.enabled, false)
  return { url, address }
}
const identitySql =
  "SELECT current_database() AS db,current_user AS role,host(inet_server_addr()) AS address,pg_backend_pid() AS pid,current_setting('server_version') AS version"
type Identity = {
  db: string
  role: string
  address: string
  pid: number
  version: string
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
  const { rows } = await client.query<Identity>(identitySql)
  const identity = rows[0]!
  assert.deepEqual(
    [identity.db, identity.role, identity.address],
    ["pg035_disposable", "pg035_owner", address],
  )
  t.diagnostic("Verified native SQL identity " + JSON.stringify(identity))
  return { client, pid: identity.pid }
}
async function setup(t: TestContext, label: string) {
  const { address } = target()
  const prisma = getPrisma()!
  t.after(disconnectPrisma)
  const [identity] = await prisma.$queryRawUnsafe<Identity[]>(identitySql)
  assert.deepEqual(
    [identity?.db, identity?.role, identity?.address],
    ["pg035_disposable", "pg035_owner", address],
  )
  enableSimulator(t)
  const owner = await actor(prisma, label + "-first")
  const second = await actor(prisma, label + "-second")
  const { server, origin } = await listen(createApp())
  t.after(() => closeServer(server))
  const source = (name: string, items?: Parameters<typeof sourceRun>[4]) =>
    sourceRun(prisma, owner.user.id, second.user.id, name, items)
  const seed = async (
    name: string,
    items?: Parameters<typeof sourceRun>[4],
    createdAt?: Date,
  ) =>
    seedBatch(
      prisma,
      await source(name, items),
      owner.user.id,
      name,
      "DRAFT",
      createdAt,
    )
  return { prisma, owner, second, base: origin + "/api", seed, source }
}
async function until<T>(
  read: () => Promise<T>,
  ready: (value: T) => boolean,
  message: string,
) {
  const deadline = performance.now() + 5000
  for (;;) {
    const value = await read()
    if (ready(value)) return value
    if (performance.now() >= deadline) throw new Error(message)
    await delay(25)
  }
}

test(
  "PG-035-F008-A001-T029 native cancel versus sandbox writes",
  { timeout: 90000 },
  async (t) => {
    const { prisma, owner, second, base, seed } = await setup(t, "contend")
    const holder = await sqlClient(t)
    const observer = await sqlClient(t)
    const defects: unknown[] = []
    for (const operation of ["destination", "simulate"] as const) {
      for (const cancelFirst of [true, false]) {
        try {
          const label =
            operation + (cancelFirst ? "-cancel-first" : "-write-first")
          const batch = await seed(label)
          const item = batch.items[0]!
          if (operation === "simulate")
            await testDestination(prisma, item.id, owner.user.id)
          const before = await snapshot(prisma)
          const key = randomUUID()
          const cancel = () =>
            call(base, owner.headers, "/" + batch.id + "/cancel", {})
          const mutate = () =>
            call(
              base,
              second.headers,
              itemAction(batch.id, item.id, operation),
              operation === "destination"
                ? { kind: "TEST_EWALLET" }
                : payload("SUCCEEDED", key),
            )
          const pending: ReturnType<typeof call>[] = []
          const waiting = async () => {
            const { rows } = await observer.client.query<{ pid: number }>(
              "SELECT DISTINCT pid FROM pg_locks WHERE NOT granted AND locktype='advisory' AND classid=848228 AND $1::int=ANY(pg_blocking_pids(pid)) AND objid=hashtext($2)::oid",
              [holder.pid, batch.id],
            )
            return rows.map(({ pid }) => pid)
          }
          let pids: number[]
          await holder.client.query("BEGIN")
          try {
            await holder.client.query(
              "SELECT pg_advisory_xact_lock(848228,hashtext($1))",
              [batch.id],
            )
            pending.push((cancelFirst ? cancel : mutate)())
            void pending[0]!.catch(() => {})
            const initial = await until(
              waiting,
              (p) => p.length === 1,
              label + ": first waiter absent",
            )
            pending.push((cancelFirst ? mutate : cancel)())
            void pending[1]!.catch(() => {})
            pids = await until(
              waiting,
              (p) => p.length === 2,
              label + ": second waiter absent",
            )
            assert.ok(pids.includes(initial[0]!))
          } finally {
            await holder.client.query("ROLLBACK")
          }
          const results = await Promise.all(pending)
          const after = await snapshot(prisma)
          const actual = results.map(({ status }) => status)
          t.diagnostic(
            JSON.stringify({
              label,
              pids,
              responses: actual,
              end: after.batches.find(({ id }) => id === batch.id)?.status,
            }),
          )
          assert.deepEqual(upstream(after), upstream(before))
          assert.deepEqual(after.items, before.items)
          assert.deepEqual(
            after.batches.filter(({ id }) => id !== batch.id),
            before.batches.filter(({ id }) => id !== batch.id),
          )
          assert.equal(
            after.batches.find(({ id }) => id === batch.id)?.status,
            "CANCELLED",
          )
          const destination = after.destinations.find(
            ({ itemId }) => itemId === item.id,
          )
          const attempt = after.attempts.find(
            ({ itemId }) => itemId === item.id,
          )
          if (operation === "destination") {
            assert.deepEqual(
              [destination?.kind, destination?.createdBy],
              cancelFirst
                ? [undefined, undefined]
                : ["TEST_EWALLET", second.user.id],
            )
            assert.equal(attempt, undefined)
          } else {
            assert.deepEqual(
              destination,
              before.destinations.find(({ itemId }) => itemId === item.id),
            )
            assert.deepEqual(
              [attempt?.outcome, attempt?.idempotencyKey, attempt?.createdBy],
              cancelFirst
                ? [undefined, undefined, undefined]
                : ["SUCCEEDED", key, second.user.id],
            )
          }
          const audits = after.audit
            .filter(({ id }) => !before.audit.some((row) => row.id === id))
            .sort(
              (a, b) =>
                a.createdAt.getTime() - b.createdAt.getTime() ||
                a.id.localeCompare(b.id),
            )
          const writes =
            operation === "destination"
              ? "DISBURSEMENT_TEST_DESTINATION"
              : "DISBURSEMENT_SIMULATED"
          const expected = cancelFirst
            ? [[owner.user.id, "DISBURSEMENT_CANCELLED"]]
            : [
                [second.user.id, writes],
                [owner.user.id, "DISBURSEMENT_CANCELLED"],
              ]
          assert.deepEqual(
            audits.map(({ actorAccountId, changes, subjectId }) => {
              const fields = changes as {
                activity: string
                batchId: string
                calculationId: string
              }
              assert.deepEqual(
                [fields.batchId, fields.calculationId, subjectId],
                [batch.id, batch.calculationId, "pg035-run-" + label],
              )
              return [actorAccountId, fields.activity]
            }),
            expected,
          )
          assert.deepEqual(actual, cancelFirst ? [200, 409] : [200, 200])
          if (cancelFirst)
            assertError(
              results[1]!,
              409,
              operation === "destination"
                ? "This destination cannot be replaced"
                : "This item cannot be simulated",
            )
        } catch (error) {
          defects.push(error)
        }
      }
    }
    if (defects.length)
      throw new AggregateError(
        defects,
        "PG-035 native contention variants failed",
      )
  },
)

test(
  "PG-035-F008-A002-T030 native audit faults roll back each operation",
  { timeout: 90000 },
  async (t) => {
    const { prisma, owner, base, seed, source } = await setup(t, "rollback")
    const observer = await sqlClient(t)
    const defects: unknown[] = []
    for (const operation of [
      "prepare",
      "validate",
      "cancel",
      "destination",
      "simulate",
    ] as const) {
      try {
        const label = "rollback-" + operation
        const prepared =
          operation === "prepare"
            ? await source(label, [{ amount: "18.05" }, { amount: "0.00" }])
            : null
        const batch = prepared ? null : await seed(label)
        const item = batch?.items[0]
        if (operation === "simulate")
          await testDestination(prisma, item!.id, owner.user.id)
        const key = randomUUID()
        const run = prepared?.run.id ?? "pg035-run-" + label
        const calculation = prepared?.revision.id ?? batch!.calculationId
        const activity = {
          prepare: "DISBURSEMENT_PREPARED",
          validate: "DISBURSEMENT_VALIDATED",
          cancel: "DISBURSEMENT_CANCELLED",
          destination: "DISBURSEMENT_TEST_DESTINATION",
          simulate: "DISBURSEMENT_SIMULATED",
        }[operation]
        const write = () => {
          if (prepared)
            return call(base, owner.headers, "", { runId: prepared.run.id })
          if (operation === "validate" || operation === "cancel")
            return call(
              base,
              owner.headers,
              "/" + batch!.id + "/" + operation,
              {},
            )
          return call(
            base,
            owner.headers,
            itemAction(
              batch!.id,
              item!.id,
              operation === "destination" ? "destination" : "simulate",
            ),
            operation === "destination"
              ? { kind: "TEST_BANK" }
              : payload("PENDING", key),
          )
        }
        const observe = {
          prepare: `(SELECT count(*) FROM "PayrollDisbursementItem" i JOIN "PayrollDisbursementBatch" b ON b.id=i."batchId" WHERE b.id=NEW.changes->>'batchId' AND b.status='DRAFT' AND b."calculationId"=NEW.changes->>'calculationId' AND i.amount IN (18.05,0))=2`,
          validate: `EXISTS(SELECT 1 FROM "PayrollDisbursementBatch" WHERE id=NEW.changes->>'batchId' AND status='BLOCKED')`,
          cancel: `EXISTS(SELECT 1 FROM "PayrollDisbursementBatch" WHERE id=NEW.changes->>'batchId' AND status='CANCELLED')`,
          destination: `EXISTS(SELECT 1 FROM "PayrollSandboxDestination" d JOIN "PayrollDisbursementItem" i ON i.id=d."itemId" WHERE i."batchId"=NEW.changes->>'batchId' AND d.kind='TEST_BANK')`,
          simulate: `EXISTS(SELECT 1 FROM "PayrollTransferAttempt" a JOIN "PayrollDisbursementItem" i ON i.id=a."itemId" WHERE i."batchId"=NEW.changes->>'batchId' AND a.outcome='PENDING')`,
        }[operation]
        const before = await snapshot(prisma)
        await observer.client.query(`
        CREATE FUNCTION pg035_check_audit() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
          IF NEW.changes->>'activity' = '${activity}' THEN
            IF NOT (${observe}) THEN RAISE EXCEPTION 'PG035 provisional write missing' USING ERRCODE='P0002'; END IF;
            RAISE EXCEPTION 'PG035 provisional write observed at audit' USING ERRCODE='P0001';
          END IF;
          RETURN NEW;
        END $$;
        CREATE TRIGGER pg035_check_audit BEFORE INSERT ON "WorkforceManagementChange"
          FOR EACH ROW EXECUTE FUNCTION pg035_check_audit();
      `)
        let failed
        let rolled
        try {
          failed = await write()
          rolled = await snapshot(prisma)
        } finally {
          await observer.client.query(
            'DROP TRIGGER pg035_check_audit ON "WorkforceManagementChange"; DROP FUNCTION pg035_check_audit()',
          )
        }
        const retried = await write()
        const after = await snapshot(prisma)
        const saved = after.batches.find(
          ({ calculationId }) => calculationId === calculation,
        )
        t.diagnostic(
          JSON.stringify({
            operation,
            response: failed.status,
            retry: retried.status,
            provisionalSeen: JSON.stringify(failed.json.details).includes(
              "PG035 provisional write observed at audit",
            ),
          }),
        )
        assert.deepEqual(rolled, before)
        assert.deepEqual(upstream(after), upstream(before))
        assert.equal(failed.status, 500)
        assert.equal(failed.json.error, "Internal server error")
        assert.match(
          String(failed.json.details),
          /PG035 provisional write observed at audit/,
        )
        assert.equal(retried.status, 200)
        assert.equal(
          saved?.status,
          operation === "validate"
            ? "BLOCKED"
            : operation === "cancel"
              ? "CANCELLED"
              : "DRAFT",
        )
        const audits = after.audit.filter(
          ({ id }) => !before.audit.some((row) => row.id === id),
        )
        assert.deepEqual(
          audits.map(({ actorAccountId, subjectId, changes }) => [
            actorAccountId,
            subjectId,
            changes,
          ]),
          [
            [
              owner.user.id,
              run,
              { activity, calculationId: calculation, batchId: saved?.id },
            ],
          ],
        )
        if (prepared)
          assert.deepEqual(
            after.items
              .filter(({ batchId }) => batchId === saved?.id)
              .map(({ payrollItemId, amount }) => [
                payrollItemId,
                amount.toFixed(2),
              ])
              .sort(),
            prepared.items
              .map(({ id, netAmount }) => [id, netAmount?.toFixed(2)])
              .sort(),
          )
        else assert.deepEqual(after.items, before.items)
        if (operation === "destination")
          assert.deepEqual(
            after.destinations
              .filter(
                ({ id }) => !before.destinations.some((row) => row.id === id),
              )
              .map(({ itemId, kind, createdBy }) => [itemId, kind, createdBy]),
            [[item?.id, "TEST_BANK", owner.user.id]],
          )
        else assert.deepEqual(after.destinations, before.destinations)
        if (operation === "simulate")
          assert.deepEqual(
            after.attempts
              .filter(({ id }) => !before.attempts.some((row) => row.id === id))
              .map(({ itemId, outcome, idempotencyKey, createdBy }) => [
                itemId,
                outcome,
                idempotencyKey,
                createdBy,
              ]),
            [[item?.id, "PENDING", key, owner.user.id]],
          )
        else assert.deepEqual(after.attempts, before.attempts)
      } catch (error) {
        defects.push(error)
      }
    }
    if (defects.length)
      throw new AggregateError(
        defects,
        "PG-035 native audit rollback variants failed",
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
  "PG-035-F008-A003-T031 actual list and payout rows-count interleave",
  { timeout: 90000 },
  async (t) => {
    const { prisma, owner, second, base, seed } = await setup(t, "interleave")
    const observer = await sqlClient(t)
    const list: Awaited<ReturnType<typeof seed>>[] = []
    for (let n = 1; n <= 12; n++) {
      const id = "interleave-list-" + String(n).padStart(2, "0")
      list.push(await seed(id, undefined, new Date(Date.UTC(2071, 0, 13 - n))))
    }
    const payout = await seed(
      "interleave-payout",
      Array.from({ length: 11 }, (_, n) => ({
        amount: "3.01",
        name: "Synthetic Payee " + String(n + 1).padStart(2, "0"),
      })),
    )
    for (const row of payout.items.slice(0, 10)) {
      await testDestination(prisma, row.id, owner.user.id)
      await prisma.payrollTransferAttempt.create({
        data: {
          itemId: row.id,
          outcome: "SUCCEEDED",
          idempotencyKey: randomUUID(),
          createdBy: owner.user.id,
        },
      })
    }
    const last = payout.items[10]!
    await testDestination(prisma, last.id, owner.user.id)
    const defects: unknown[] = []
    for (const mode of ["directory", "payout"] as const) {
      try {
        const gate = latch()
        const events: { kind: string; pid: number }[] = []
        const readers = new Set<number>()
        let pinned: number | undefined
        let observerCommit = false
        const original = pg.Client.prototype.query
        const invoke = original as unknown as (
          this: pg.Client,
          ...args: unknown[]
        ) => unknown
        const table =
          mode === "directory"
            ? "PayrollDisbursementBatch"
            : "PayrollDisbursementItem"
        const adapted = function (this: pg.Client, ...args: unknown[]) {
          const candidate = args[0]
          const sql =
            typeof candidate === "string"
              ? candidate
              : typeof candidate === "object" && candidate
                ? Reflect.get(candidate, "text")
                : ""
          const pid: unknown = Reflect.get(this, "processID")
          if (typeof sql !== "string" || typeof pid !== "number")
            return invoke.apply(this, args)
          if (/^BEGIN\b/i.test(sql)) events.push({ kind: "begin", pid })
          if (/^SET TRANSACTION ISOLATION LEVEL REPEATABLE READ/i.test(sql)) {
            readers.add(pid)
            events.push({ kind: "repeatable-read", pid })
          }
          if (/^COMMIT\b/i.test(sql) && pid === pinned)
            events.push({ kind: "commit-dispatched", pid })
          const matched =
            /^SELECT\b/i.test(sql) && sql.includes('"' + table + '"')
          if (matched && /\bcount\s*\(/i.test(sql) && pid === pinned) {
            events.push({ kind: "count-held", pid })
            return gate.promise.then(async () => {
              assert.equal(observerCommit, true)
              events.push({ kind: "count-dispatched", pid })
              const result = await invoke.apply(this, args)
              events.push({ kind: "count-resolved", pid })
              return result
            })
          }
          if (
            matched &&
            !/\bcount\s*\(/i.test(sql) &&
            pinned === undefined &&
            readers.has(pid)
          ) {
            pinned = pid
            return Promise.resolve(invoke.apply(this, args)).then((result) => {
              events.push({ kind: "rows-resolved", pid })
              return result
            })
          }
          return invoke.apply(this, args)
        }
        const prefix =
          mode === "directory"
            ? "?status=DRAFT&search=interleave-list"
            : "/" + payout.id + "?status=SUCCEEDED"
        const key = randomUUID()
        let held: Awaited<ReturnType<typeof call>>
        let wrote: Awaited<ReturnType<typeof call>>
        pg.Client.prototype.query = adapted as typeof original
        const pending = call(base, owner.headers, prefix)
        void pending.catch(() => {})
        try {
          await until(
            async () => events,
            (rows) => rows.some(({ kind }) => kind === "count-held"),
            "Actual production count was not held",
          )
          wrote =
            mode === "directory"
              ? await call(
                  base,
                  second.headers,
                  "/" + list[0]!.id + "/cancel",
                  {},
                )
              : await call(
                  base,
                  second.headers,
                  itemAction(payout.id, last.id, "simulate"),
                  payload("SUCCEEDED", key),
                )
          if (mode === "directory") {
            const seen: pg.QueryResult<{ status: string }> =
              await observer.client.query<{ status: string }>(
                'SELECT status FROM "PayrollDisbursementBatch" WHERE id=$1',
                [list[0]!.id],
              )
            assert.equal(seen.rows[0]?.status, "CANCELLED")
          } else {
            const seen = await observer.client.query<{
              createdBy: string
              outcome: string
            }>(
              'SELECT "createdBy",outcome FROM "PayrollTransferAttempt" WHERE "itemId"=$1 AND "idempotencyKey"=$2',
              [last.id, key],
            )
            assert.deepEqual(seen.rows, [
              { createdBy: second.user.id, outcome: "SUCCEEDED" },
            ])
          }
          observerCommit = true
          events.push({ kind: "independent-commit-visible", pid: observer.pid })
        } finally {
          gate.release()
          try {
            held = await pending
          } finally {
            pg.Client.prototype.query = original
          }
        }
        const fresh = await call(base, owner.headers, prefix)
        const page2 = await call(base, owner.headers, prefix + "&page=2")
        const empty = await call(base, owner.headers, prefix + "&page=3")
        function view(result: Awaited<ReturnType<typeof call>>) {
          const selected = (
            mode === "directory" ? result.json.rows : result.json.items
          ) as { id: string }[]
          const meta =
            mode === "directory"
              ? result.json
              : (result.json.itemsPage as { total: number })
          return [selected.map(({ id }) => id), meta.total]
        }
        const ids: string[] = (mode === "directory" ? list : payout.items).map(
          ({ id }) => id,
        )
        const totals = mode === "directory" ? [12, 11] : [10, 11]
        const expected: string[][] =
          mode === "directory"
            ? [ids.slice(0, 10), ids.slice(1, 11), ids.slice(11)]
            : [ids.slice(0, 10), ids.slice(0, 10), ids.slice(10)]
        t.diagnostic(
          JSON.stringify({
            mode,
            events,
            totals: [view(held)[1], view(fresh)[1], view(page2)[1]],
            writerStatus: wrote.status,
          }),
        )
        assert.deepEqual(
          [held.status, fresh.status, page2.status, empty.status, wrote.status],
          [200, 200, 200, 200, 200],
        )
        assert.deepEqual(view(held), [expected[0], totals[0]])
        assert.deepEqual(view(fresh), [expected[1], totals[1]])
        assert.deepEqual(view(page2), [expected[2], totals[1]])
        assert.deepEqual(view(empty), [[], totals[1]])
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
        const writer = events.find(
          ({ kind, pid }, i) =>
            kind === "begin" &&
            pid !== pinned &&
            i > events.findIndex(({ kind }) => kind === "count-held"),
        )
        assert.ok(writer)
        assert.notEqual(writer.pid, observer.pid)
        assert.notEqual(observer.pid, pinned)
        assert.ok(
          events.findIndex(
            ({ kind }) => kind === "independent-commit-visible",
          ) < events.findIndex(({ kind }) => kind === "count-dispatched"),
        )
      } catch (error) {
        defects.push(error)
      }
    }
    if (defects.length)
      throw new AggregateError(
        defects,
        "PG-035 native rows/count variants failed",
      )
  },
)

// These tests use the established PG035 disposable PostgreSQL binding and
// identity checks above. The embedded tests do not cover PostgreSQL lock waits.
test(
  "native bank allocations serialize preparation, replay, Finance and provider claims",
  { timeout: 90_000 },
  async (t) => {
    const { prisma, owner, second, base, source } = await setup(
      t,
      "bank-exclusive",
    )
    const holder = await sqlClient(t)
    const observer = await sqlClient(t)
    for (const [key, value] of Object.entries({
      NODE_ENV: "test",
      PAYROLL_XENDIT_TEST_ENABLED: "true",
      PAYROLL_XENDIT_PAUSE_NEW_DISPATCH: "false",
      PAYROLL_XENDIT_TEST_WALLET: "09000000000",
      XENDIT_TEST_SECRET_KEY: "xnd_development_mock",
      XENDIT_TEST_WEBHOOK_TOKEN: "fixture-token",
    })) {
      const previous = process.env[key]
      process.env[key] = value
      t.after(() => {
        if (previous === undefined) delete process.env[key]
        else process.env[key] = previous
      })
    }
    for (const race of ["bank", "replay", "manual", "provider"] as const) {
      const label = "bank-exclusive-" + race
      const payroll = await source(label, [{ amount: "10000.00" }])
      const parent = await seedBatch(
        prisma,
        payroll,
        owner.user.id,
        label,
        "BLOCKED",
      )
      const item = parent.items[0]!
      const obligation = payroll.items[0]!
      const destination = await prisma.payrollEmployeeDestination.create({
        data: {
          id: randomUUID(),
          employeeId: obligation.employeeId,
          environment: "REAL",
          status: "APPROVED",
          channel: "BANK_TRANSFER",
          holderName: "Synthetic",
          masked: "**** 0001",
          ciphertext: "fixture",
          nonce: "fixture",
          tag: "fixture",
          submittedBy: owner.user.id,
          reviewedBy: second.user.id,
        },
      })
      if (race === "provider") {
        await prisma.payrollEmployeeDestination.create({
          data: {
            id: randomUUID(),
            employeeId: obligation.employeeId,
            environment: "XENDIT_TEST",
            status: "APPROVED",
            channel: "PH_BPI",
            holderName: "Synthetic",
            masked: "**** 0001",
            ciphertext: "fixture",
            nonce: "fixture",
            tag: "fixture",
            submittedBy: owner.user.id,
            reviewedBy: second.user.id,
          },
        })
      }
      const request = {
        requestId: randomUUID(),
        items: [
          {
            payoutItemId: item.id,
            destinationId: destination.id,
            amount: "10000.00",
            expectedAvailable: "10000.00",
          },
        ],
      }
      const prepare = (body: typeof request) =>
        call(base, owner.headers, "/" + parent.id + "/bank-batches", body)
      const manual = async () => {
        const response = await fetch(
          base +
            "/payroll/runs/" +
            payroll.run.id +
            "/reconciliation/verified-settlements",
          {
            method: "POST",
            headers: { ...second.headers, "Content-Type": "application/json" },
            body: JSON.stringify({
              itemId: obligation.id,
              amount: "10000.00",
              reference: randomUUID(),
              evidence: "Synthetic settlement",
              reason: "Synthetic settlement review",
              method: "BANK_TRANSFER",
              paymentDate: "2026-01-01",
              confirmedLive: true,
            }),
          },
        )
        return {
          status: response.status,
          json: (await response.json()) as unknown,
        }
      }

      await holder.client.query("BEGIN")
      await holder.client.query(
        "SELECT pg_advisory_xact_lock(848225, hashtext($1))",
        [payroll.run.id],
      )
      let first: ReturnType<typeof prepare> | undefined
      let secondRequest: Promise<{ status: number; json: unknown }> | undefined
      try {
        first = prepare(request)
        await until(
          () =>
            observer.client.query<{ waiting: boolean }>(
              "SELECT EXISTS(SELECT FROM pg_locks WHERE locktype='advisory' AND classid=848225 AND NOT granted) AS waiting",
            ),
          ({ rows }) => rows[0]?.waiting === true,
          "Bank preparation did not wait on the existing Payroll run lock",
        )
        if (race === "manual") secondRequest = manual()
        else if (race === "provider")
          secondRequest = call(
            base,
            second.headers,
            "/" + parent.id + "/submit",
            {},
          )
        else
          secondRequest = prepare(
            race === "replay"
              ? request
              : { ...request, requestId: randomUUID() },
          )
      } finally {
        await holder.client.query("ROLLBACK")
      }
      const [left, right] = await Promise.all([first, secondRequest])
      assert.ok(left && right)
      assert.deepEqual(
        [left.status, right.status].sort(),
        race === "replay" ? [200, 201] : [201, 409],
      )
      if (race === "replay") assert.deepEqual(left.json, right.json)
      const instructions = await prisma.payrollBankPaymentInstruction.findMany({
        where: { payoutItemId: item.id },
      })
      const settlements = await prisma.payrollVerifiedSettlement.findMany({
        where: { itemId: obligation.id },
      })
      const providerAttempts = await prisma.payrollXenditAttempt.count({
        where: { payout: { itemId: item.id } },
      })
      assert.equal(providerAttempts, 0)
      assert.equal(instructions.length + settlements.length, 1)
      assert.equal(
        (instructions[0]?.amount ?? settlements[0]?.amount)?.toFixed(2),
        "10000.00",
      )
    }
  },
)
