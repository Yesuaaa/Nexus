import assert from "node:assert/strict"
import { randomBytes } from "node:crypto"
import { test, type TestContext } from "node:test"
import { PrismaPg } from "@prisma/adapter-pg"
import pg from "pg"
import { createApp } from "../../../src/app.js"
import { disconnectPrisma, getPrisma } from "../../../src/lib/db.js"
import { requirePg036Isolation } from "../../support/pg036-payroll-documents.js"
import { closeServer, listen } from "../../support/pglite-app.js"
import { createHash } from "node:crypto"
import sharp from "sharp"
import { setServiceImageStorageForTests } from "../../../src/features/services/service-image-storage.js"
import { issueSession } from "../../../src/features/auth/auth.service.js"

function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

function ownedTarget() {
  requirePg036Isolation()
  assert.equal(process.env.PG046_NATIVE_OWNED, "1")
  assert.equal(process.env.DATABASE_POOL_MAX, "4")
  assert.match(process.env.PG046_NATIVE_PASSWORD ?? "", /^[a-f0-9]{32}$/)
  assert.match(process.env.PG046_NATIVE_PORT ?? "", /^[1-9]\d{3,4}$/)
  const target =
    "postgresql://pg046_owner:" +
    process.env.PG046_NATIVE_PASSWORD +
    "@127.0.0.1:" +
    process.env.PG046_NATIVE_PORT +
    "/pg046_disposable?sslmode=disable"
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
type Snapshot = {
  pid: number
  level: string
  snapshot: string
  transactionId: string
}

type Query = { sql: string; args: unknown[] }
type Stage = { ordinal: number; sql: string; meta: Snapshot }
type Control = {
  match: (query: Query) => boolean
  hold: (query: Query) => boolean
  stages: Stage[]
  order: string[]
  started: ReturnType<typeof deferred>
  release: ReturnType<typeof deferred>
}
function control(match: Control["match"], hold: Control["hold"]): Control {
  return {
    match,
    hold,
    stages: [],
    order: [],
    started: deferred(),
    release: deferred(),
  }
}

async function setup(t: TestContext, label: string) {
  const connectionString = ownedTarget()
  process.env.JWT_SECRET = randomBytes(32).toString("base64url")
  const options = {
    connectionString,
    connectionTimeoutMillis: 3000,
    statement_timeout: 3000,
  }
  const observer = new pg.Client(options)
  const writer = new pg.Client(options)
  await observer.connect()
  t.after(() => observer.end())
  await writer.connect()
  t.after(() => writer.end())
  const identity =
    "SELECT current_database() AS db,current_user AS role,pg_backend_pid() AS pid,current_setting('server_version') AS version,host(inet_server_addr()) AS address"
  const observed = (await observer.query<Identity>(identity)).rows[0]
  const written = (await writer.query<Identity>(identity)).rows[0]
  assert.deepEqual({ ...written, pid: observed.pid }, observed)
  assert.notEqual(written.pid, observed.pid)
  assert.equal(observed.db, "pg046_disposable")
  assert.equal(observed.role, "pg046_owner")
  assert.match(observed.version, /^16\./)
  assert.equal(observed.address, process.env.PG046_NATIVE_ADDRESS)
  let latch: Control | undefined
  let ordinal = 0
  const connect = PrismaPg.prototype.connect
  PrismaPg.prototype.connect = async function () {
    const adapter = await connect.call(this)
    const rootQuery = adapter.queryRaw.bind(adapter)
    adapter.queryRaw = async (query) => {
      const result = await rootQuery(query)
      if (
        /FROM\s+(?:"public"\.)?"Employee"(?:\s|$)/i.test(query.sql) &&
        query.sql.includes('"userId"')
      )
        latch?.order.push(query.sql)
      return result
    }
    const start = adapter.startTransaction.bind(adapter)
    adapter.startTransaction = async (...args) => {
      const tx = await start(...args)
      const id = ++ordinal
      const raw = tx.queryRaw.bind(tx)
      const execute = tx.executeRaw.bind(tx)
      const active = latch
      async function observe(query: Query) {
        if (!active?.match(query)) return
        const result = await raw({
          sql: "SELECT pg_backend_pid(), current_setting('transaction_isolation'), pg_current_snapshot()::text, pg_current_xact_id_if_assigned()::text",
          args: [],
          argTypes: [],
        })
        const [pid, level, snapshot, transactionId] = result.rows[0]
        active.order.push(/\bCOUNT\s*\(/i.test(query.sql) ? "count" : "rows")
        active.stages.push({
          ordinal: id,
          sql: query.sql,
          meta: {
            pid: Number(pid),
            level: String(level),
            snapshot: String(snapshot),
            transactionId: String(transactionId),
          },
        })
        if (active.hold(query)) {
          active.started.resolve()
          const timeout = AbortSignal.timeout(3000)
          await Promise.race([
            active.release.promise,
            new Promise<never>((_resolve, reject) => {
              timeout.addEventListener("abort", () => reject(timeout.reason), {
                once: true,
              })
            }),
          ])
        }
      }
      tx.queryRaw = async (query) => {
        const result = await raw(query)
        await observe(query)
        return result
      }
      tx.executeRaw = async (query) => {
        const result = await execute(query)
        if (result > 0 || !active?.hold(query)) await observe(query)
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
  const owner = await prisma.user.create({
    data: {
      id: "pg046-" + label,
      role: "STAFF",
      email: label + "@pg046.test",
      fullName: "Synthetic owner",
      passwordHash: "synthetic-unused",
    },
  })
  const member = await prisma.employee.create({
    data: {
      userId: owner.id,
      employeeId: "PG046-" + label,
      fullName: "Synthetic owner",
      updatedAt: new Date("2020-01-01T00:00:00Z"),
    },
  })
  const session = await issueSession(owner)
  const call = (path: string, method: string, body: unknown) =>
    fetch(origin + "/api/auth/profile" + path, {
      method,
      headers: {
        Authorization: "Bearer " + session.token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    })
  return {
    prisma,
    origin,
    owner,
    member,
    call,
    observer,
    writer,
    observed,
    written,
    arm: (next?: Control) => {
      latch = next
    },
  }
}

async function blocked(observer: pg.Client, holder: number) {
  const until = Date.now() + 1600
  while (Date.now() < until) {
    const result = await observer.query<{ pid: number }>(
      "SELECT pid FROM pg_stat_activity WHERE pid<>$1 AND $1=ANY(pg_blocking_pids(pid))",
      [holder],
    )
    if (result.rows[0]) return result.rows[0].pid
    await new Promise((resolve) => setTimeout(resolve, 12))
  }
  throw new Error("No independent PostgreSQL waiter was observed")
}

test(
  "PG-046-T025 observes specialist version contention and child rollback",
  { timeout: 90000 },
  async (t) => {
    const { prisma, observer, writer, owner, member, call, arm } = await setup(
      t,
      "specialist",
    )
    const persisted = async () => ({
      member: (
        await observer.query(
          `SELECT "profileBio", to_char("updatedAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "updatedAt" FROM "Employee" WHERE id=$1`,
          [member.id],
        )
      ).rows[0],
      links: (
        await observer.query(
          'SELECT platform,"displayOrder" FROM "SpecialistSocialLink" WHERE "employeeId"=$1 ORDER BY "displayOrder"',
          [member.id],
        )
      ).rows,
      projects: (
        await observer.query(
          'SELECT title,"displayOrder" FROM "SpecialistPortfolioProject" WHERE "employeeId"=$1 ORDER BY "displayOrder"',
          [member.id],
        )
      ).rows,
    })
    await writer.query(`CREATE FUNCTION pg046_fail_project() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.title='Fault first' THEN RAISE EXCEPTION 'synthetic project fault'; END IF; RETURN NEW; END $$;
    CREATE TRIGGER pg046_fail_project BEFORE INSERT ON "SpecialistPortfolioProject" FOR EACH ROW EXECUTE FUNCTION pg046_fail_project();`)
    try {
      for (const rollback of [false, true]) {
        const before = await persisted()
        const version = String(before.member.updatedAt)
        const save = (label: string) =>
          call("/specialist", "PUT", {
            bio: label,
            imageUrl: "",
            specialties: ["One"],
            updatedAt: version,
            socialLinks: [
              { platform: "Z", url: "https://pg046.test/z" },
              { platform: "A", url: "https://pg046.test/a" },
            ],
            projects: [
              {
                title: label,
                summary: "Synthetic summary",
                contribution: "",
                thumbnailUrl: "",
                projectUrl: "",
                isPublished: true,
              },
              {
                title: "Second project",
                summary: "Synthetic summary",
                contribution: "",
                thumbnailUrl: "",
                projectUrl: "",
                isPublished: false,
              },
            ],
          })
        const versionWrite = (q: Query) =>
          q.sql.includes("UPDATE") &&
          q.sql.includes('"Employee"') &&
          q.sql.includes('"updatedAt"') &&
          q.args.includes(member.id)
        const gate = control(
          (q) =>
            versionWrite(q) ||
            /^(?:DELETE|INSERT) .*"Specialist(?:SocialLink|PortfolioProject)"/i.test(
              q.sql,
            ),
          versionWrite,
        )
        arm(gate)
        const first = save(rollback ? "Fault first" : "First wins")
        let second: Promise<Response> | undefined
        try {
          await Promise.race([
            gate.started.promise,
            first.then(() => {
              throw new Error("Version update hold missed")
            }),
          ])
          arm()
          second = save("Second wins")
          const meta = gate.stages[0].meta
          const waiter = await blocked(observer, meta.pid)
          assert.notEqual(waiter, meta.pid)
          assert.match(meta.transactionId, /^\d+$/)
          assert.deepEqual(await persisted(), before)
          t.diagnostic(
            JSON.stringify({
              rollback,
              holder: meta,
              waiter,
              ordinal: gate.stages[0].ordinal,
              sql: gate.stages[0].sql,
            }),
          )
        } finally {
          arm()
          gate.release.resolve()
          await Promise.allSettled([first, second])
        }
        assert.equal((await first).status, rollback ? 500 : 200)
        const later = await second!
        assert.equal(later.status, rollback ? 200 : 409)
        if (!rollback)
          assert.deepEqual(await later.json(), {
            error: "Your profile changed. Reload the page before saving again",
          })
        const writeOrder = gate.stages.map(({ sql }) => {
          const table = sql.includes('"SpecialistSocialLink"')
            ? "social"
            : sql.includes('"SpecialistPortfolioProject"')
              ? "project"
              : "employee"
          return sql.split(" ")[0] + " " + table
        })
        assert.deepEqual(
          writeOrder,
          rollback
            ? [
                "UPDATE employee",
                "DELETE social",
                "INSERT social",
                "DELETE project",
              ]
            : [
                "UPDATE employee",
                "DELETE social",
                "INSERT social",
                "DELETE project",
                "INSERT project",
              ],
        )
        assert.equal(new Set(gate.stages.map((stage) => stage.ordinal)).size, 1)
        t.diagnostic(JSON.stringify({ rollback, writeOrder }))
        const after = await persisted()
        const winner = rollback ? "Second wins" : "First wins"
        assert.equal(after.member.profileBio, winner)
        assert.notEqual(String(after.member.updatedAt), version)
        assert.deepEqual(after.links, [
          { platform: "Z", displayOrder: 0 },
          { platform: "A", displayOrder: 1 },
        ])
        assert.deepEqual(after.projects, [
          { title: winner, displayOrder: 0 },
          { title: "Second project", displayOrder: 1 },
        ])
        assert.deepEqual(
          await prisma.user.findUniqueOrThrow({ where: { id: owner.id } }),
          owner,
        )
      }
    } finally {
      await writer.query(
        'DROP TRIGGER pg046_fail_project ON "SpecialistPortfolioProject"; DROP FUNCTION pg046_fail_project();',
      )
    }
  },
)

test(
  "PG-046-T026 observes avatar replacement contention and storage compensation",
  { timeout: 90000 },
  async (t) => {
    const { prisma, observer, writer, owner, member, call, arm } = await setup(
      t,
      "avatar",
    )
    const stored = new Map<string, string>()
    const removed: string[] = []
    let uploads = 0
    const root = "profiles/" + owner.id + "/avatar/"
    const existing = root + "original.webp"
    stored.set(existing, "original-fixture")
    const publicUrl = (path: string) => "https://media.pg046.test/" + path
    await prisma.user.update({
      where: { id: owner.id },
      data: { profileImagePath: existing },
    })
    await prisma.employee.update({
      where: { id: member.id },
      data: { profileImageUrl: publicUrl(existing) },
    })
    setServiceImageStorageForTests({
      upload: async () => {
        throw new Error("Unexpected legacy upload")
      },
      uploadWebp: async (bytes, dir) => {
        assert.equal(dir + "/", root)
        const key = root + ++uploads + ".webp"
        stored.set(key, createHash("sha256").update(bytes).digest("hex"))
        return key
      },
      remove: async (key) => {
        removed.push(key)
        stored.delete(key)
      },
      publicUrl,
    })
    t.after(() => setServiceImageStorageForTests(undefined))
    const dataUrl =
      "data:image/png;base64," +
      (
        await sharp({
          create: { width: 16, height: 16, channels: 3, background: "#abc" },
        })
          .png()
          .toBuffer()
      ).toString("base64")
    const state = async () => ({
      user: (
        await observer.query(
          'SELECT "profileImagePath",role,email FROM "User" WHERE id=$1',
          [owner.id],
        )
      ).rows[0],
      employee: (
        await observer.query(
          'SELECT "profileImageUrl","userId" FROM "Employee" WHERE id=$1',
          [member.id],
        )
      ).rows[0],
    })
    await writer.query(`CREATE FUNCTION pg046_fail_avatar() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW."profileImageUrl" LIKE '%/3.webp' THEN RAISE EXCEPTION 'synthetic avatar fault'; END IF; RETURN NEW; END $$;
    CREATE TRIGGER pg046_fail_avatar BEFORE UPDATE ON "Employee" FOR EACH ROW EXECUTE FUNCTION pg046_fail_avatar();`)
    try {
      for (const rollback of [false, true]) {
        const before = await state()
        const avatarWrite = (q: Query) =>
          q.sql.includes("UPDATE") &&
          q.sql.includes('"User"') &&
          q.sql.includes('"profileImagePath"') &&
          q.args.includes(owner.id) &&
          q.args.includes(before.user.profileImagePath)
        const gate = control(
          (q) =>
            avatarWrite(q) ||
            (q.sql.includes("UPDATE") &&
              q.sql.includes('"Employee"') &&
              q.args.includes(owner.id)),
          avatarWrite,
        )
        arm(gate)
        const first = call("/images", "POST", { kind: "avatar", dataUrl })
        let second: Promise<Response> | undefined
        try {
          await Promise.race([
            gate.started.promise,
            first.then(() => {
              throw new Error("Avatar update hold missed")
            }),
          ])
          arm()
          second = call("/images", "POST", { kind: "avatar", dataUrl })
          const meta = gate.stages[0].meta
          const waiter = await blocked(observer, meta.pid)
          assert.notEqual(waiter, meta.pid)
          assert.match(meta.transactionId, /^\d+$/)
          assert.deepEqual(await state(), before)
          t.diagnostic(
            JSON.stringify({
              rollback,
              holder: meta,
              waiter,
              ordinal: gate.stages[0].ordinal,
              sql: gate.stages[0].sql,
            }),
          )
        } finally {
          arm()
          gate.release.resolve()
          await Promise.allSettled([first, second])
        }
        assert.equal((await first).status, rollback ? 500 : 201)
        assert.equal((await second!).status, rollback ? 201 : 409)
        const writeOrder = gate.stages.map(({ sql }) =>
          sql.includes('"Employee"') ? "Employee" : "User",
        )
        assert.deepEqual(writeOrder, rollback ? ["User"] : ["User", "Employee"])
        assert.equal(new Set(gate.stages.map((stage) => stage.ordinal)).size, 1)
        t.diagnostic(JSON.stringify({ rollback, writeOrder }))
        const winner = root + (rollback ? "4" : "1") + ".webp"
        assert.deepEqual(await state(), {
          user: { ...before.user, profileImagePath: winner },
          employee: { ...before.employee, profileImageUrl: publicUrl(winner) },
        })
        assert.deepEqual([...stored.keys()], [winner])
        assert.match(stored.get(winner) ?? "", /^[0-9a-f]{64}$/)
        assert.ok(removed.includes(before.user.profileImagePath))
        assert.ok(removed.includes(root + (rollback ? "3" : "2") + ".webp"))
      }
    } finally {
      await writer.query(
        'DROP TRIGGER pg046_fail_avatar ON "Employee"; DROP FUNCTION pg046_fail_avatar();',
      )
    }
  },
)
