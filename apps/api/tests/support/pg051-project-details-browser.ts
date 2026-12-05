import assert from "node:assert/strict"
import { once } from "node:events"
import { test } from "node:test"
import express from "express"
import { createApp } from "../../src/app.js"
import { closeServer } from "./pglite-app.js"
import { embedded, fixture, snapshot, target } from "./pg051-project-details.js"

const key = process.env.PG051_BROWSER_KEY ?? ""
assert.match(key, /^[a-f0-9]{32}$/)
assert.equal(process.env.PG051_MODE, "integration")
assert.equal(process.env.PG051_ORIGIN, "http://127.0.0.1:31768")
assert.equal(process.env.API_PROXY_TARGET, "http://127.0.0.1:31769")
test("PG051 owned Express fixture", { timeout: 600000 }, async (t) => {
  const { prisma, beforeShutdown } = await embedded(t)
  const actors = await fixture(prisma)
  await prisma.projectChangeRequest.createMany({
    data: [
      {
        id: "pg051-ca",
        projectId: "p2",
        requestedById: actors.a.user.id,
        details: "Synthetic linked change",
        status: "ACCEPTED",
      },
      {
        id: "pg051-cb",
        projectId: "p9",
        requestedById: actors.b.user.id,
        details: "Synthetic foreign change",
        status: "ACCEPTED",
      },
    ],
  })
  const receipts: object[] = []
  const app = express()
  app.use("/__pg051", (req, res, next) => {
    if (req.get("x-pg051-key") !== key) {
      res.sendStatus(404)
      return
    }
    res.set("Cache-Control", "no-store")
    next()
  })
  app.get("/__pg051/session/:actor", (req, res) => {
    const lane = req.params.actor
    if (
      lane !== "a" &&
      lane !== "b" &&
      lane !== "staff" &&
      lane !== "head" &&
      lane !== "otherHead" &&
      lane !== "member" &&
      lane !== "admin"
    ) {
      res.sendStatus(404)
      return
    }
    const { user, token, refreshToken } = actors[lane]
    res.json({ id: user.id, token, refreshToken })
  })
  app.get("/__pg051/state", async (_req, res) => {
    const sessions = await prisma.session.findMany({
      orderBy: { id: "asc" },
      select: { id: true, userId: true, lastActiveAt: true },
    })
    res.json({ domain: await snapshot(prisma), sessions, receipts })
  })
  let finish!: () => void
  const done = new Promise<void>((resolve) => {
    finish = resolve
  })
  app.post("/__pg051/shutdown", (_req, res) => {
    res.once("finish", finish)
    res.sendStatus(204)
  })
  app.use((req, res, next) => {
    const { path, method } = req
    if (path.startsWith(target) || path === "/api/projects/p9")
      res.once("finish", () =>
        receipts.push({
          path,
          method,
          status: res.statusCode,
          actor: req.auth?.user.id ?? null,
          correlationId: res.getHeader("X-Correlation-ID"),
        }),
      )
    next()
  })
  app.use(createApp())
  const server = app.listen(31769, "127.0.0.1")
  beforeShutdown(() => closeServer(server))
  await once(server, "listening")
  console.log("PG051 owned Express ready")
  await done
})
