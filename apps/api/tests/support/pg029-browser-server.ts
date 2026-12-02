import { once } from "node:events"
import { test } from "node:test"
import express from "express"
import { createApp } from "../../src/app.js"
import { issueSession } from "../../src/features/auth/auth.service.js"
import { closeServer, startPgliteDatabase } from "./pglite-app.js"
import { oversight, seedOversight } from "./pg029-fixture.js"

test("PG-029 owned oversight upstream", { timeout: 1_800_000 }, async (t) => {
  const { prisma, beforeShutdown } = await startPgliteDatabase(t)
  const f = await seedOversight(prisma)
  const denied = await issueSession(f.denied)
  const app = express()
  const receipts: { path: string; status: number; actor: string | null }[] = []
  app.get("/__pg029", async (_req, res) =>
    res.json({
      thread: f.thread.id,
      project: f.project.id,
      reader: f.reader.id,
      denied: f.denied.id,
      receipts,
      state: await f.snapshot(),
    }),
  )
  app.get("/__pg029/session/:actor", (req, res) => {
    const actor = req.params.actor
    if (actor !== "reader" && actor !== "denied") return res.sendStatus(404)
    const { token, refreshToken } = actor === "reader" ? f.session : denied
    return res.set("Cache-Control", "no-store").json({ token, refreshToken })
  })
  app.use((req, res, next) => {
    if (
      req.path.startsWith(oversight) ||
      /\/api\/(?:request|project|internal)-conversations\//.test(req.path)
    ) {
      const path = req.method + " " + req.path
      res.once("finish", () =>
        receipts.push({
          path,
          status: res.statusCode,
          actor: req.auth?.user.id ?? null,
        }),
      )
    }
    next()
  })
  app.use(createApp())
  const server = app.listen(5302, "127.0.0.1")
  beforeShutdown(() => closeServer(server))
  await once(server, "listening")
  await new Promise<void>((resolve) => process.once("SIGTERM", resolve))
})
