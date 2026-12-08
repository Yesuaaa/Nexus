import assert from "node:assert/strict"
import { randomBytes } from "node:crypto"
import { test } from "node:test"
import pg from "pg"
import { PrismaPg } from "@prisma/adapter-pg"
import { createApp } from "../../../src/app.js"
import { getPrisma, disconnectPrisma } from "../../../src/lib/db.js"
import { listen, closeServer } from "../../support/pglite-app.js"
import { requirePg036Isolation } from "../../support/pg036-payroll-documents.js"
import {
  dept,
  directory,
  domain,
  fixture,
  expected,
} from "../../support/pg047-directory.js"

function latch() {
  let release!: () => void
  const ready = new Promise<void>((resolve) => {
    release = resolve
  })
  return { ready, release }
}
function target() {
  requirePg036Isolation()
  assert.equal(process.env.PG047_NATIVE_OWNED, "1")
  assert.match(process.env.PG047_NATIVE_PASSWORD ?? "", /^[a-f0-9]{32}$/)
  assert.equal(process.env.PG047_NATIVE_PORT, "35747")
  const uri =
    "postgresql://pg047_owner:" +
    process.env.PG047_NATIVE_PASSWORD +
    "@127.0.0.1:35747/pg047_disposable?sslmode=disable"
  assert.ok(
    process.env.DATABASE_URL === uri && process.env.DIRECT_URL === uri,
    "Native target must match verified ownership",
  )
  assert.equal(process.env.SHADOW_DATABASE_URL, undefined)
  return uri
}
type Summary = {
  id: string
  name: string
  memberCount: number
  projectCount: number
  members?: { id: string }[]
}
type Query = { sql: string; args: unknown[] }
type Control = {
  kind: "list" | "detail"
  metadata: ReturnType<typeof latch>
  count: ReturnType<typeof latch>
  release: ReturnType<typeof latch>
  queries: Query[]
  startedTransactions: number
}
const countQuery = (sql: string) =>
  sql.includes("COUNT(DISTINCT p.id)") && sql.includes('"acceptedDepartmentId"')

test(
  "PG-047-T023 characterizes independent native metadata and aggregate reads",
  { timeout: 90000 },
  async (t) => {
    const connectionString = target()
    process.env.JWT_SECRET = randomBytes(32).toString("base64url")
    const observer = new pg.Client({
      connectionString,
      statement_timeout: 3000,
    })
    const writer = new pg.Client({ connectionString, statement_timeout: 3000 })
    await observer.connect()
    t.after(() => observer.end())
    await writer.connect()
    t.after(() => writer.end())
    const identity = async (client: pg.Client) =>
      (
        await client.query(
          "SELECT current_database() AS db,current_user AS actor,pg_backend_pid() AS pid,current_setting('transaction_isolation') AS isolation,host(inet_server_addr()) AS address",
        )
      ).rows[0]
    const observerIdentity = await identity(observer),
      writerIdentity = await identity(writer)
    for (const id of [observerIdentity, writerIdentity]) {
      assert.equal(id.db, "pg047_disposable")
      assert.equal(id.actor, "pg047_owner")
      assert.equal(id.address, process.env.PG047_NATIVE_ADDRESS)
    }
    assert.notEqual(observerIdentity.pid, writerIdentity.pid)
    let active: Control | undefined
    const connect = PrismaPg.prototype.connect
    PrismaPg.prototype.connect = async function () {
      const adapter = await connect.call(this)
      const transaction = adapter.startTransaction.bind(adapter)
      adapter.startTransaction = async (...args) => {
        if (active) active.startedTransactions++
        return transaction(...args)
      }
      const query = adapter.queryRaw.bind(adapter)
      adapter.queryRaw = async (input) => {
        const context = active
        if (!context) return query(input)
        if (countQuery(input.sql)) {
          context.queries.push({ sql: input.sql, args: input.args })
          context.count.release()
          if (context.kind === "detail") await context.release.ready
          return query(input)
        }
        const result = await query(input)
        if (
          /FROM\s+(?:"public"\.)?"Department"/i.test(input.sql) &&
          input.sql.includes('"description"')
        ) {
          context.queries.push({ sql: input.sql, args: input.args })
          context.metadata.release()
          if (context.kind === "list") await context.release.ready
        }
        return result
      }
      return adapter
    }
    t.after(async () => {
      PrismaPg.prototype.connect = connect
      await disconnectPrisma()
    })
    const prisma = getPrisma()!
    const { root, requests } = await fixture(prisma)
    const { server, origin } = await listen(createApp())
    t.after(() => closeServer(server))
    const read = (kind: Control["kind"]) =>
      fetch(origin + directory + (kind === "detail" ? "/" + dept.a : ""), {
        headers: { Authorization: "Bearer " + root.token },
      })
    const counts = async (
      kind: Control["kind"],
      response: Response,
      commit: boolean,
    ) => {
      assert.equal(response.status, 200)
      const body = (await response.json()) as {
        departments: Summary[]
        department: Summary
      }
      const rows = kind === "detail" ? [body.department] : body.departments
      const result = expected.map((row, index) => ({
        ...row,
        projectCount:
          commit && index < 2 ? (index === 0 ? 3 : 3) : row.projectCount,
      }))
      assert.deepEqual(
        rows.map(({ id, name, memberCount, projectCount }) => ({
          id,
          name,
          memberCount,
          projectCount,
        })),
        kind === "detail" ? result.slice(0, 1) : result,
      )
      if (kind === "detail")
        assert.deepEqual(
          rows[0].members?.map((row) => row.id),
          ["pg047-head-emp", "pg047-tie-a", "pg047-tie-z"],
        )
    }
    const getOwner = async () =>
      (
        await observer.query(
          'SELECT "acceptedDepartmentId" AS owner FROM "ServiceRequest" WHERE id=$1',
          [requests[2].id],
        )
      ).rows[0].owner
    const before = await domain(prisma)
    for (const kind of ["list", "detail"] as const) {
      for (const commit of [false, true]) {
        assert.equal(await getOwner(), dept.a)
        const control: Control = {
          kind,
          metadata: latch(),
          count: latch(),
          release: latch(),
          queries: [],
          startedTransactions: 0,
        }
        active = control
        const held = read(kind)
        try {
          const premature = held.then((response) => {
            throw new Error(
              "Response before expected query hold: " + response.status,
            )
          })
          await Promise.race([control.metadata.ready, premature])
          if (kind === "detail")
            await Promise.race([control.count.ready, premature])
          else
            assert.equal(
              control.queries.some((q) => countQuery(q.sql)),
              false,
            )
          await writer.query("BEGIN")
          let observed
          try {
            assert.equal(
              (
                await writer.query(
                  'UPDATE "ServiceRequest" SET "acceptedDepartmentId"=$2 WHERE id=$1',
                  [requests[2].id, dept.b],
                )
              ).rowCount,
              1,
            )
            observed = (
              await writer.query(
                "SELECT pg_current_xact_id()::text AS xid,pg_current_snapshot()::text AS snapshot,pg_backend_pid() AS pid,current_setting('transaction_isolation') AS isolation",
              )
            ).rows[0]
            assert.match(observed.xid, /^\d+$/)
            assert.equal(observed.pid, writerIdentity.pid)
            assert.equal(await getOwner(), dept.a)
            await writer.query(commit ? "COMMIT" : "ROLLBACK")
          } catch (error) {
            await writer.query("ROLLBACK")
            throw error
          }
          assert.equal(await getOwner(), commit ? dept.b : dept.a)
          t.diagnostic(
            JSON.stringify({
              kind,
              commit,
              writer: observed,
              observer: observerIdentity.pid,
            }),
          )
        } finally {
          control.release.release()
        }
        try {
          await counts(kind, await held, commit)
          assert.equal(control.startedTransactions, 0)
          const aggregate = control.queries.find((q) => countQuery(q.sql))
          assert.ok(aggregate)
          assert.deepEqual(
            aggregate.args,
            kind === "list" ? [dept.a, dept.b, dept.c] : [dept.a],
          )
          t.diagnostic(
            JSON.stringify({ kind, commit, queries: control.queries }),
          )
        } finally {
          active = undefined
        }
        await counts(kind, await read(kind), commit)
        await counts("list", await read("list"), commit)
        if (commit)
          await writer.query(
            'UPDATE "ServiceRequest" SET "acceptedDepartmentId"=$2 WHERE id=$1',
            [requests[2].id, dept.a],
          )
        assert.deepEqual(await domain(prisma), before)
      }
    }
  },
)
