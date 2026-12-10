import assert from "node:assert/strict"
import { setTimeout as delay } from "node:timers/promises"
import { test, type TestContext } from "node:test"
import pg from "pg"
import { createApp } from "../../../src/app.js"
import { disconnectPrisma, getPrisma } from "../../../src/lib/db.js"
import { closeServer, listen } from "../../support/pglite-app.js"
import {
  account,
  concernPath,
  digest,
  domainState,
  error,
  generatePath,
  json,
  payroll,
  publishPath,
  request,
  requirePg036Isolation,
  seedConcern,
  seedRun,
  seedSlip,
  selfPayroll,
  slipPath,
  windowIds,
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
type Actor = Awaited<ReturnType<typeof account>>
type State = Awaited<ReturnType<typeof domainState>>

function target() {
  requirePg036Isolation()
  const password = process.env.PG036_NATIVE_PASSWORD ?? ""
  assert.match(password, /^[a-f0-9]{32}$/)
  const uri =
    "postgresql://pg036_owner:" +
    password +
    "@127.0.0.1:55436/pg036_disposable?sslmode=disable"
  assert.equal(
    process.env.PG036_NATIVE_OWNED === "1" &&
      process.env.DATABASE_URL === uri &&
      process.env.DIRECT_URL === uri &&
      process.env.DATABASE_POOL_MAX === "4",
    true,
    "PG-036 native requires both exact owned targets",
  )
  const address = process.env.PG036_NATIVE_ADDRESS ?? ""
  assert.match(
    address,
    /^(172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3})$/,
  )
  return { uri, address }
}

function verifyIdentity(t: TestContext, identity: Identity, address: string) {
  assert.deepEqual(
    [identity.db, identity.role, identity.address],
    ["pg036_disposable", "pg036_owner", address],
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
        datname: "pg036_disposable",
        usename: "pg036_owner",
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
const newAudit = (before: State, after: State) =>
  after.audit.filter((item) => !before.audit.some((old) => old.id === item.id))
const activity = (changes: unknown) =>
  changes && typeof changes === "object"
    ? Reflect.get(changes, "activity")
    : undefined

test(
  "PG-036-F006-A004-T025 overlaps publish and regenerate at the native run lock",
  testOptions,
  async (t) => {
    const { first, second, prisma, base } = await setup(t, "document-race")
    const holder = await connect(t)
    const observer = await connect(t)
    const sibling = await seedRun(
      prisma,
      first.user.id,
      second.user.id,
      "race-sibling",
    )
    await seedSlip(
      prisma,
      sibling.items[0]!.id,
      second.user.id,
      "race-sibling",
      true,
    )
    await verifyVariants(
      ["publish-first", "regenerate-first"],
      async (mode) => {
        const run = await seedRun(
          prisma,
          first.user.id,
          second.user.id,
          "race-" + mode,
        )
        const slip = await seedSlip(
          prisma,
          run.items[0]!.id,
          first.user.id,
          "race-" + mode,
        )
        const before = await domainState(prisma)
        const publish = () =>
          request(base, first, publishPath(run.run.id), "POST")
        const regenerate = () =>
          request(base, second, slipPath(slip.id) + "/regenerate", "POST")
        const publishFirst = mode === "publish-first"
        const [one, two] = await observedPair(
          t,
          holder,
          observer,
          848225,
          run.run.id,
          publishFirst ? publish : regenerate,
          publishFirst ? regenerate : publish,
        )
        const observed = await observer.client.query<{
          document: Buffer
          publishedBy: string
          generatedBy: string
          itemId: string
          reference: string
          publishedAt: Date
          generatedAt: Date
        }>(
          'SELECT document,"publishedBy","generatedBy","itemId",reference,"publishedAt","generatedAt" FROM "PayrollPayslip" WHERE id=$1',
          [slip.id],
        )
        const row = observed.rows[0]!
        const after = await domainState(prisma)
        assert.deepEqual(after.upstream, before.upstream)
        assert.deepEqual(
          after.slips.filter((x) => x.id !== slip.id),
          before.slips.filter((x) => x.id !== slip.id),
        )
        assert.deepEqual(
          [row.itemId, row.reference, row.publishedBy, row.generatedBy],
          [
            slip.itemId,
            slip.reference,
            first.user.id,
            publishFirst ? first.user.id : second.user.id,
          ],
        )
        assert.ok(row.publishedAt instanceof Date)
        assert.deepEqual(
          newAudit(before, after).map((row) => [
            row.actorAccountId,
            row.subjectId,
            activity(row.changes),
          ]),
          publishFirst
            ? [[first.user.id, run.run.id, "PUBLISHED"]]
            : [
                [second.user.id, run.run.id, "REGENERATED"],
                [first.user.id, run.run.id, "PUBLISHED"],
              ],
        )
        if (publishFirst) {
          assert.equal(digest(row.document), digest(slip.document))
          assert.deepEqual(await json(one), { total: 1, changed: 1 })
          await error(two, 409, "Published payslips cannot be regenerated")
        } else {
          assert.notEqual(digest(row.document), digest(slip.document))
          assert.deepEqual(await json(one), {
            id: slip.id,
            reference: slip.reference,
            generatedAt: row.generatedAt.toISOString(),
          })
          assert.deepEqual(await json(two), { total: 1, changed: 1 })
        }
      },
    )
  },
)

async function afterProvisional(
  t: TestContext,
  run: Run,
  observer: ServerClient,
  subject: string,
  event: string,
  condition: string,
  action: () => Promise<Response>,
) {
  assert.match(subject, /^pg036-[a-z0-9-]+$/)
  assert.match(event, /^[A-Z_]+$/)
  const { prisma } = run
  const before = await domainState(prisma)
  const marker = "PG036 provisional write observed at audit"
  const seen: { code: string; message: string; pid: number }[] = []
  await observer.client.query(`
    CREATE FUNCTION pg036_assert_audit() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF NEW."subjectId" = '${subject}' AND NEW.changes->>'activity' = '${event}' THEN
        IF NOT (${condition}) THEN RAISE EXCEPTION 'PG036 provisional write absent' USING ERRCODE='P0002'; END IF;
        RAISE EXCEPTION '${marker}' USING ERRCODE='P0001';
      END IF;
      RETURN NEW;
    END $$;
    CREATE TRIGGER pg036_assert_audit BEFORE INSERT ON "WorkforceManagementChange"
      FOR EACH ROW EXECUTE FUNCTION pg036_assert_audit();
  `)
  pg.Client.prototype.query = function (this: pg.Client, ...args: unknown[]) {
    const info = queryInfo(this, args[0])
    const result = executeQuery.apply(this, args)
    if (!info.text.includes('INSERT INTO "public"."WorkforceManagementChange"'))
      return result
    return Promise.resolve(result).catch((failure: unknown) => {
      if (
        failure instanceof Error &&
        "code" in failure &&
        typeof failure.code === "string"
      ) {
        seen.push({
          code: failure.code,
          message: failure.message,
          pid: info.pid,
        })
      }
      throw failure
    })
  } as typeof originalQuery
  let failed: Response
  let rolled: State
  try {
    failed = await action()
    rolled = await domainState(prisma)
  } finally {
    pg.Client.prototype.query = originalQuery
    await observer.client.query(
      'DROP TRIGGER pg036_assert_audit ON "WorkforceManagementChange"; DROP FUNCTION pg036_assert_audit()',
    )
  }
  const retried = await action()
  const after = await domainState(prisma)
  t.diagnostic(
    JSON.stringify({
      event,
      failed: failed.status,
      retried: retried.status,
      provisional: seen,
    }),
  )
  assert.deepEqual(rolled, before)
  assert.deepEqual(after.upstream, before.upstream)
  assert.equal(seen.length, 1)
  assert.deepEqual([seen[0]!.code, seen[0]!.message], ["P0001", marker])
  assert.notEqual(seen[0]!.pid, observer.identity.pid)
  await error(failed, 500, "Internal server error")
  assert.deepEqual(
    newAudit(before, after).map((x) => [x.subjectId, activity(x.changes)]),
    [[subject, event]],
  )
  return { retried, before, after }
}

test(
  "PG-036-F006-A005-T026 rolls back generate, publish and regenerate after the audit fault",
  testOptions,
  async (t) => {
    const run = await setup(t, "rollback")
    const observer = await connect(t)
    const { first, second, prisma, base } = run
    await verifyVariants(
      ["generate", "publish", "regenerate"],
      async (mode) => {
        const source = await seedRun(
          prisma,
          first.user.id,
          second.user.id,
          "rollback-" + mode,
        )
        const item = source.items[0]!
        const slip =
          mode !== "generate"
            ? await seedSlip(
                prisma,
                item.id,
                second.user.id,
                "rollback-" + mode,
              )
            : null
        const event =
          mode === "generate"
            ? "GENERATED"
            : mode === "publish"
              ? "PUBLISHED"
              : "REGENERATED"
        const path =
          mode === "generate"
            ? generatePath(source.run.id)
            : mode === "publish"
              ? publishPath(source.run.id)
              : slipPath(slip!.id) + "/regenerate"
        const condition =
          mode === "generate"
            ? `"generatedBy" = '${first.user.id}' AND "publishedAt" IS NULL`
            : mode === "publish"
              ? `"publishedBy" = '${first.user.id}' AND "publishedAt" IS NOT NULL`
              : `"generatedBy" = '${first.user.id}' AND "generatedAt" <> '2071-04-01'::timestamp`
        const { retried, before, after } = await afterProvisional(
          t,
          run,
          observer,
          source.run.id,
          event,
          `EXISTS (SELECT 1 FROM "PayrollPayslip" WHERE "itemId" = '${item.id}' AND ${condition})`,
          () => request(base, first, path, "POST"),
        )
        const saved = after.slips.filter((data) => data.itemId === item.id)
        assert.equal(saved.length, 1)
        assert.deepEqual(
          after.slips.filter((row) => row.itemId !== item.id),
          before.slips.filter((row) => row.itemId !== item.id),
        )
        const result = await json(retried)
        assert.equal(newAudit(before, after)[0]?.actorAccountId, first.user.id)
        if (mode === "publish") {
          assert.equal(saved[0]!.publishedBy, first.user.id)
          assert.equal(saved[0]!.sha256, digest(slip!.document))
          assert.deepEqual(result, { total: 1, changed: 1 })
        } else if (mode === "generate") {
          assert.equal(saved[0]!.generatedBy, first.user.id)
          assert.deepEqual(result, { total: 1, changed: 1 })
        } else {
          assert.deepEqual(result, {
            id: slip!.id,
            reference: slip!.reference,
            generatedAt: saved[0]!.generatedAt.toISOString(),
          })
          assert.equal(saved[0]!.generatedBy, first.user.id)
          assert.notEqual(saved[0]!.sha256, digest(slip!.document))
        }
      },
    )
  },
)

function latch() {
  let resolve!: () => void
  const wait = new Promise<void>((done) => {
    resolve = done
  })
  return { wait, resolve }
}

async function interleave(
  t: TestContext,
  run: Run,
  observer: ServerClient,
  table: string,
  writerId: string,
  path: string,
  ids: string[],
  write: () => Promise<Response>,
  verifyCommit: () => Promise<void>,
) {
  const gate = latch()
  const events: [string, number][] = []
  const repeatable = new Set<number>()
  let pinned = -1
  let writer = -1

  const before = await domainState(run.prisma)
  pg.Client.prototype.query = function (this: pg.Client, ...args: unknown[]) {
    const { text, pid } = queryInfo(this, args[0])
    if (/^BEGIN\b/i.test(text)) events.push(["begin", pid])
    if (/^SET TRANSACTION ISOLATION LEVEL REPEATABLE READ/i.test(text)) {
      repeatable.add(pid)
      events.push(["repeatable read", pid])
    }
    const values =
      args[0] && typeof args[0] === "object"
        ? Reflect.get(args[0], "values")
        : args[1]
    if (
      text.includes("pg_advisory_xact_lock") &&
      Array.isArray(values) &&
      values.includes(writerId)
    ) {
      writer = pid
      events.push(["writer actual lock", pid])
    }
    if (/^COMMIT\b/i.test(text) && (pid === pinned || pid === writer))
      events.push(["commit dispatch", pid])
    const selection =
      /^SELECT\b/i.test(text) && text.includes('"' + table + '"')
    const count = /\bcount\s*\(/i.test(text)
    if (selection && count && pid === pinned) {
      events.push(["count held", pid])
      return gate.wait.then(async () => {
        events.push(["count dispatched", pid])
        const result = await executeQuery.apply(this, args)
        events.push(["count resolved", pid])
        return result
      })
    }
    if (selection && !count && pinned === -1 && repeatable.has(pid)) {
      pinned = pid
      return Promise.resolve(executeQuery.apply(this, args)).then((result) => {
        events.push(["rows resolved", pid])
        return result
      })
    }
    return executeQuery.apply(this, args)
  } as typeof originalQuery
  const pending = request(run.base, run.reader, path)
  void pending.catch(() => {})
  let wrote: Response
  let held: Response
  try {
    await waitFor(
      () => events,
      (rows) => rows.some((row) => row[0] === "count held"),
      "Actual production count dispatch was not held",
    )
    wrote = await write()
    await verifyCommit()

    events.push(["independent commit visible", observer.identity.pid])
  } finally {
    gate.resolve()
    try {
      held = await pending
    } finally {
      pg.Client.prototype.query = originalQuery
    }
  }
  const fresh = await request(run.base, run.reader, path)
  const page2 = await request(run.base, run.reader, path + "&page=2")
  const after = await domainState(run.prisma)
  t.diagnostic(
    JSON.stringify({
      table,
      reader: pinned,
      writer,
      observer: observer.identity.pid,
      events,
    }),
  )
  assert.deepEqual(after.upstream, before.upstream)

  assert.equal(new Set([pinned, writer, observer.identity.pid]).size, 3)
  assert.ok(pinned > 0 && writer > 0)
  assert.deepEqual(
    events.filter((row) => row[1] === pinned).map((row) => row[0]),
    [
      "begin",
      "repeatable read",
      "rows resolved",
      "count held",
      "count dispatched",
      "count resolved",
      "commit dispatch",
    ],
  )
  assert.ok(
    events.findIndex((row) => row[0] === "independent commit visible") <
      events.findIndex((row) => row[0] === "count dispatched"),
  )
  assert.ok(
    events.some((row) => row[0] === "commit dispatch" && row[1] === writer),
  )
  await windowIds(held, ids.slice(0, 10), 11)
  await windowIds(fresh, ids.slice(1), 10)
  await windowIds(page2, [], 10, 2)
  t.diagnostic(table + " held 10/11, fresh 10/10, page 2 0/10")
  return { wrote, before, after }
}

test(
  "PG-036-F006-A006-T027 interleaves production payslip rows/count with actual publication",
  testOptions,
  async (t) => {
    const run = await setup(t, "slip-interleave")
    const observer = await connect(t)
    const { prisma, first, second } = run
    const siblings = await seedRun(
      prisma,
      first.user.id,
      second.user.id,
      "PG036SlipWindow older",
      Array.from({ length: 10 }, () => ({
        snapshot: "Synthetic employee window",
        amount: "0.10",
      })),
    )
    const ids: string[] = []
    for (const [i, item] of siblings.items.entries())
      ids.unshift(
        (
          await seedSlip(
            prisma,
            item.id,
            first.user.id,
            "pg036window-" + String(i).padStart(2, "0"),
          )
        ).id,
      )
    const latest = await seedRun(
      prisma,
      first.user.id,
      second.user.id,
      "PG036SlipWindow newer",
    )
    const targetSlip = await seedSlip(
      prisma,
      latest.items[0]!.id,
      first.user.id,
      "pg036window-newest",
    )
    ids.unshift(targetSlip.id)
    const { wrote, before, after } = await interleave(
      t,
      run,
      observer,
      "PayrollPayslip",
      latest.run.id,
      payroll + "/payslips?status=generated&search=PG036SlipWindow",
      ids,
      () => request(run.base, first, publishPath(latest.run.id), "POST"),
      async () => {
        const { rows } = await observer.client.query<{
          publishedBy: string
          document: Buffer
        }>(
          'SELECT "publishedBy",document FROM "PayrollPayslip" WHERE id=$1 AND "publishedAt" IS NOT NULL',
          [targetSlip.id],
        )
        assert.deepEqual(
          rows.map((row) => [row.publishedBy, digest(row.document)]),
          [[first.user.id, digest(targetSlip.document)]],
        )
      },
    )
    assert.deepEqual(await json(wrote), { total: 1, changed: 1 })
    assert.deepEqual(
      after.slips.filter((row) => row.id !== targetSlip.id),
      before.slips.filter((row) => row.id !== targetSlip.id),
    )
    assert.deepEqual(after.messages, before.messages)
    assert.deepEqual(after.concerns, before.concerns)
    assert.deepEqual(
      newAudit(before, after).map((row) => [
        row.subjectId,
        row.actorAccountId,
        activity(row.changes),
      ]),
      [[latest.run.id, first.user.id, "PUBLISHED"]],
    )
  },
)

const respond = (run: Run, actor: Actor, id: string, status: string) =>
  request(run.base, actor, concernPath(id), "PATCH", {
    status,
    message: "Controlled synthetic response",
  })
test(
  "PG-036-F007-A005-T032 orders native administrative and owner operations and rolls back an audit fault",
  testOptions,
  async (t) => {
    const run = await setup(t, "request-race")
    const { prisma, first, second } = run
    const holder = await connect(t)
    const observer = await connect(t)
    const staff = await account(prisma, "request-race-owner", "STAFF")
    const source = await seedRun(
      prisma,
      first.user.id,
      second.user.id,
      "request-race",
    )
    const employeeId = source.items[0]!.employeeId
    await prisma.employee.update({
      where: { id: employeeId },
      data: { userId: staff.user.id },
    })
    await verifyVariants(
      ["terminal", "withdraw-first", "respond-first", "rollback"],
      async (mode) => {
        const concern = await seedConcern(
          prisma,
          employeeId,
          staff.user.id,
          "race-" + mode,
          { status: mode === "terminal" ? "IN_REVIEW" : "OPEN" },
        )
        if (mode === "rollback") {
          const { retried, before, after } = await afterProvisional(
            t,
            run,
            observer,
            concern.id,
            "REQUEST_UPDATED",
            `EXISTS (SELECT 1 FROM "PayrollEmployeeRequest" r JOIN "PayrollRequestMessage" m ON r.id=m."requestId" WHERE r.id=NEW."subjectId" AND r.status='IN_REVIEW' AND m."actorId"='${first.user.id}' AND m."isAdmin")`,
            () => respond(run, first, concern.id, "IN_REVIEW"),
          )
          assert.equal(
            (await json<{ status: string }>(retried)).status,
            "IN_REVIEW",
          )
          assert.equal(
            after.messages.filter((row) => row.requestId === concern.id).length,
            2,
          )
          assert.equal(
            newAudit(before, after)[0]?.actorAccountId,
            first.user.id,
          )
          assert.deepEqual(after.slips, before.slips)
          return
        }
        const before = await domainState(prisma)
        const review = () =>
          respond(
            run,
            first,
            concern.id,
            mode === "terminal" ? "RESOLVED" : "IN_REVIEW",
          )
        const withdraw = () =>
          request(
            run.base,
            staff,
            selfPayroll + "/requests/" + concern.id,
            "DELETE",
          )
        const secondOperation =
          mode === "terminal"
            ? () => respond(run, second, concern.id, "CLOSED")
            : withdraw
        const withdrawFirst = mode === "withdraw-first"
        const [winner, denied] = await observedPair(
          t,
          holder,
          observer,
          848226,
          concern.id,
          withdrawFirst ? withdraw : review,
          withdrawFirst ? review : secondOperation,
        )
        const state = await domainState(prisma)
        const row = state.concerns.find((item) => item.id === concern.id)!
        assert.equal(
          row.status,
          mode === "terminal"
            ? "RESOLVED"
            : withdrawFirst
              ? "CLOSED"
              : "IN_REVIEW",
        )
        assert.equal(row.withdrawnBy, withdrawFirst ? staff.user.id : null)
        assert.equal(Boolean(row.resolvedAt), mode === "terminal")
        assert.deepEqual(
          state.messages
            .filter((row) => row.requestId === concern.id && row.isAdmin)
            .map((row) => row.actorId),
          withdrawFirst ? [] : [first.user.id],
        )
        assert.deepEqual(
          newAudit(before, state).map((row) => [
            row.subjectId,
            row.actorAccountId,
            activity(row.changes),
          ]),
          [
            [
              concern.id,
              withdrawFirst ? staff.user.id : first.user.id,
              withdrawFirst ? "REQUEST_WITHDRAWN" : "REQUEST_UPDATED",
            ],
          ],
        )
        assert.deepEqual(state.upstream, before.upstream)
        assert.deepEqual(state.slips, before.slips)
        assert.equal(winner.status, 200)
        await winner.json()
        await error(
          denied,
          409,
          mode === "terminal"
            ? "This request is closed to updates"
            : withdrawFirst
              ? "This payroll concern was withdrawn"
              : "Only open payroll concerns can be deleted",
        )
      },
    )
  },
)

test(
  "PG-036-F008-A002-T034 interleaves production OPEN request rows/count with actual review",
  testOptions,
  async (t) => {
    const run = await setup(t, "request-interleave")
    const observer = await connect(t)
    const { prisma, first, second } = run
    const source = await seedRun(
      prisma,
      first.user.id,
      second.user.id,
      "request-window",
    )
    const ids: string[] = []
    for (let index = 0; index < 11; ++index) {
      const row = await seedConcern(
        prisma,
        source.items[0]!.employeeId,
        second.user.id,
        "pg036window-" + String(index).padStart(2, "0"),
        { createdAt: new Date(Date.UTC(2071, 1, 1, index)) },
      )
      ids.unshift(row.id)
    }
    const id = ids[0]!
    const { wrote, before, after } = await interleave(
      t,
      run,
      observer,
      "PayrollEmployeeRequest",
      id,
      payroll + "/requests?status=OPEN&search=pg036window",
      ids,
      () => respond(run, first, id, "IN_REVIEW"),
      async () => {
        const { rows } = await observer.client.query<{
          status: string
          actorId: string
        }>(
          'SELECT r.status,m."actorId" FROM "PayrollEmployeeRequest" r JOIN "PayrollRequestMessage" m ON m."requestId"=r.id WHERE r.id=$1 AND m."isAdmin"',
          [id],
        )
        assert.deepEqual(rows, [
          { status: "IN_REVIEW", actorId: first.user.id },
        ])
      },
    )
    assert.deepEqual(
      after.concerns.filter((row) => row.id !== id),
      before.concerns.filter((row) => row.id !== id),
    )
    assert.deepEqual(after.slips, before.slips)
    assert.equal(after.messages.length, before.messages.length + 1)
    assert.deepEqual(
      newAudit(before, after).map((row) => [
        row.subjectId,
        row.actorAccountId,
        activity(row.changes),
      ]),
      [[id, first.user.id, "REQUEST_UPDATED"]],
    )
    assert.equal((await json<{ id: string }>(wrote)).id, id)
  },
)
