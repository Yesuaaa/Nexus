import assert from "node:assert/strict"
import { once } from "node:events"
import { test } from "node:test"
import express from "express"
import { createApp } from "../../src/app.js"
import { issueSession } from "../../src/features/auth/auth.service.js"
import { seedPg055 } from "./pg055-overview.js"
import { closeServer, startPgliteDatabase } from "./pglite-app.js"

const key = process.env.PG055_BROWSER_KEY ?? ""
assert.match(key, /^[a-f0-9]{32}$/)
assert.equal(process.env.PG055_MODE, "integration")
assert.equal(process.env.API_PROXY_TARGET, "http://127.0.0.1:31858")
for (const name of ["DATABASE_URL", "DIRECT_URL", "SHADOW_DATABASE_URL"]) {
  assert.equal(process.env[name], undefined, name)
}

test(
  "PG-055 owned Express rewrite fixture",
  { timeout: 600_000 },
  async (t) => {
    const { prisma, db, beforeShutdown } = await startPgliteDatabase(t, {
      imageStorage: {
        async upload() {
          throw new Error("Storage disabled")
        },
        async uploadWebp() {
          throw new Error("Storage disabled")
        },
        async remove() {
          throw new Error("Storage disabled")
        },
        publicUrl() {
          return "http://127.0.0.1:1/disabled"
        },
      },
    })

    const seeds = await seedPg055(prisma, "pg055-rewrite")
    const empty = await prisma.user.create({
      data: {
        id: "pg055-rewrite-empty",
        email: "pg055-rewrite-empty@example.test",
        role: "STAFF",
        passwordHash: "test-only",
      },
    })
    await prisma.department.create({
      data: {
        id: "pg055-rewrite-empty-dept",
        name: "Synthetic empty department",
        headId: empty.id,
      },
    })
    const emptySession = await issueSession(empty)
    seeds.sessions.set(empty.id, emptySession.token)
    seeds.refreshTokens.set(empty.id, emptySession.refreshToken)
    const app = express()
    const receipts: unknown[] = []
    app.use("/__pg055", (req, res, next) => {
      if (req.get("x-pg055-key") !== key) {
        res.sendStatus(404)
        return
      }
      res.set("Cache-Control", "no-store")
      next()
    })

    app.get("/__pg055/session/:lane", (req, res) => {
      const { lane } = req.params
      if (
        lane !== "headA" &&
        lane !== "headB" &&
        lane !== "staffA" &&
        lane !== "empty" &&
        lane !== "client" &&
        lane !== "admin" &&
        lane !== "superadmin"
      ) {
        res.sendStatus(404)
        return
      }
      const actor = lane === "empty" ? empty : seeds[lane]
      res.json({
        id: actor.id,
        token: seeds.sessions.get(actor.id),
        refreshToken: seeds.refreshTokens.get(actor.id),
      })
    })
    app.get("/__pg055/state", async (_req, res) => {
      const tables = await db.query<{ table_name: string }>(
        "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name",
      )
      const state: Record<string, unknown[]> = {}
      for (const { table_name: name } of tables.rows) {
        assert.match(name, /^[a-zA-Z_][a-zA-Z0-9_]*$/)
        // Keep complete row-comparison evidence without exporting credentials.
        const projection =
          name === "Session"
            ? "to_jsonb(md5((to_jsonb(r) - 'lastActiveAt')::text))"
            : name === "User"
              ? "to_jsonb(md5(to_jsonb(r)::text))"
              : "to_jsonb(r)"
        state[name] = (
          await db.query<{ record: unknown }>(
            `SELECT ${projection} AS record FROM "${name}" r ORDER BY 1`,
          )
        ).rows.map(({ record }) => record)
      }
      res.json({ receipts, state })
    })

    let finish!: () => void
    const done = new Promise<void>((resolve) => {
      finish = resolve
    })
    app.post("/__pg055/shutdown", (_req, res) => {
      res.once("finish", finish)
      res.sendStatus(204)
    })
    app.use((req, res, next) => {
      const { path, method } = req
      if (path === "/api/project-workspace/overview") {
        res.once("finish", () =>
          receipts.push({
            path,
            method,
            actor: req.auth?.user.id,
            status: res.statusCode,
            correlationId: res.getHeader("X-Correlation-ID"),
          }),
        )
      }
      next()
    })
    app.use(createApp())
    const server = app.listen(31858, "127.0.0.1")
    beforeShutdown(() => closeServer(server))
    await once(server, "listening")
    console.log("PG-055 owned Express ready")
    await done
  },
)
