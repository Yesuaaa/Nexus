import assert from "node:assert/strict"
import { createHmac } from "node:crypto"
import { once } from "node:events"
import { test } from "node:test"
import express from "express"
import { createApp } from "../../src/app.js"
import { closeServer, startPgliteDatabase } from "./pglite-app.js"
import { registrationState } from "./pg056-registration-state.js"
import { mockRegistrationEmail } from "./registration-email.js"

const key = process.env.PG056_OBSERVER_KEY ?? ""
assert.match(key, /^[a-f0-9]{32}$/)
assert.equal(process.env.PG056_MODE, "rewrite")
assert.equal(process.env.SESSION_GEOLOCATION, "disabled")
for (const name of ["DATABASE_URL", "DIRECT_URL", "SHADOW_DATABASE_URL"])
  assert.equal(process.env[name], undefined, name)

test(
  "PG-056 owned Express rewrite fixture",
  { timeout: 300_000 },
  async (t) => {
    const registrationCodes = mockRegistrationEmail(t)
    const { db, prisma, beforeShutdown } = await startPgliteDatabase(t)
    const app = express()
    const receipts: unknown[] = []
    const baseline = await registrationState(db)
    let finish!: () => void
    const done = new Promise<void>((resolve) => {
      finish = resolve
    })
    app.use("/__pg056", (request, response, next) => {
      if (request.get("x-pg056-observer-key") !== key) {
        response.sendStatus(404)
        return
      }
      response.set("Cache-Control", "no-store")
      next()
    })
    app.get("/__pg056/state", async (_request, response) => {
      const state = await registrationState(db)
      const changed = Object.keys(state).filter(
        (table) =>
          JSON.stringify(state[table]) !== JSON.stringify(baseline[table]),
      )
      const users = await prisma.user.findMany({
        where: { email: { startsWith: "pg056-rewrite-" } },
        orderBy: { email: "asc" },
        select: {
          id: true,
          email: true,
          role: true,
          isActive: true,
          sessions: {
            select: { id: true, refreshTokens: { select: { id: true } } },
          },
        },
      })
      const rowSignatures = Object.fromEntries(
        Object.entries(state).map(([table, rows]) => [
          table,
          rows
            .map((row) => {
              const data = (row as { row: Record<string, unknown> }).row
              const projected = { ...data }
              if (table === "Session") delete projected.lastActiveAt
              return createHmac("sha256", key)
                .update(JSON.stringify(projected))
                .digest("hex")
            })
            .sort(),
        ]),
      )
      response.json({
        receipts,
        changed,
        users,
        rowSignatures,
        registrationCodes: Object.fromEntries(registrationCodes),
      })
    })
    app.post("/__pg056/shutdown", (_request, response) => {
      response.once("finish", finish)
      response.sendStatus(204)
    })
    app.use((request, response, next) => {
      const { method, path } = request
      if (path === "/api/auth/register" || path === "/api/auth/me") {
        response.once("finish", () =>
          receipts.push({
            method,
            path,
            status: response.statusCode,
            correlationId: response.getHeader("X-Correlation-ID"),
            actor: request.auth?.user.id ?? null,
          }),
        )
      }
      next()
    })
    app.use(createApp())
    const server = app.listen(31862, "127.0.0.1")
    beforeShutdown(() => closeServer(server))
    await once(server, "listening")
    console.log("PG-056 owned Express ready")
    await done
  },
)
