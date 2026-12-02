import assert from "node:assert/strict"
import { test, type TestContext } from "node:test"
import { issueSession } from "../../../src/features/auth/auth.service.js"
import {
  signAccessToken,
  verifyAccessToken,
} from "../../../src/features/auth/auth.jwt.js"
import { startPgliteApp } from "../../support/pglite-app.js"
import { moduleRegistry } from "../../../src/features/modules/modules.service.js"

async function fixture(t: TestContext) {
  const { prisma, base } = await startPgliteApp(t)
  const actor = await prisma.user.create({
    data: {
      email: "selector@example.test",
      role: "SUPERADMIN",
      passwordHash: "synthetic",
    },
  })
  await prisma.user.create({
    data: {
      email: "private-sentinel@example.test",
      passwordHash: "synthetic",
      role: "USER",
    },
  })
  await prisma.department.create({ data: { name: "Synthetic department" } })
  const snapshot = async () => ({
    users: await prisma.user.findMany({ orderBy: { id: "asc" } }),
    employees: await prisma.employee.findMany({ orderBy: { id: "asc" } }),
    departments: await prisma.department.findMany({ orderBy: { id: "asc" } }),
    projects: await prisma.project.findMany({ orderBy: { id: "asc" } }),
    requests: await prisma.serviceRequest.findMany({ orderBy: { id: "asc" } }),
  })
  const get = (token: string, suffix = "") =>
    fetch(base + "/modules" + suffix, {
      headers: { authorization: "Bearer " + token },
      signal: AbortSignal.timeout(15_000),
    })
  return { actor, prisma, snapshot, get }
}

test(
  "PG-030-F013-A001-T013 explicit module projection and no domain writes",
  { timeout: 120_000 },
  async (t) => {
    const f = await fixture(t)
    const { token } = await issueSession(f.actor)
    const before = await f.snapshot()
    const ids = [
      "service-operations",
      "project-management",
      "people-hr",
      "attendance-monitoring",
      "administration",
      "billing-finance",
    ] as const
    const expected = ids.map((id) => ({
      id,
      title: moduleRegistry[id].title,
      description: moduleRegistry[id].description,
      href: moduleRegistry[id].administrativePath,
    }))
    const responses = []
    for (const suffix of ["", ...ids.map((id) => "/" + id), ""]) {
      const response = await f.get(token, suffix)
      responses.push({
        status: response.status,
        body: (await response.json()) as unknown,
      })
    }
    assert.deepEqual(await f.snapshot(), before)
    assert.deepEqual(responses, [
      { status: 200, body: { modules: expected } },
      ...expected.map((module) => ({ status: 200, body: { module } })),
      { status: 200, body: { modules: expected } },
    ])
  },
)

test(
  "PG-030-F014-A001-T014 expired and revoked module sessions",
  { timeout: 120_000 },
  async (t) => {
    const f = await fixture(t)
    const first = await issueSession(f.actor)
    const second = await issueSession(f.actor)
    const firstId = (await verifyAccessToken(first.token)).sessionId
    const secondId = (await verifyAccessToken(second.token)).sessionId
    const before = await f.snapshot()
    assert.equal((await f.get(first.token)).status, 200)
    assert.equal((await f.get(second.token, "/administration")).status, 200)
    const jwt = await signAccessToken(f.actor.id, firstId, new Date(0))
    const observations = []
    for (const suffix of ["", "/administration"]) {
      const response = await f.get(jwt.token, suffix)
      observations.push({
        status: response.status,
        body: (await response.json()) as unknown,
        jwt: true,
      })
    }
    await f.prisma.session.update({
      where: { id: firstId },
      data: { expiresAt: new Date(0) },
    })
    await f.prisma.session.delete({ where: { id: secondId } })
    for (const token of [first.token, second.token])
      for (const suffix of ["", "/administration"]) {
        const response = await f.get(token, suffix)
        observations.push({
          status: response.status,
          body: (await response.json()) as unknown,
          jwt: false,
        })
      }
    assert.deepEqual(await f.snapshot(), before)
    for (const observed of observations) {
      assert.equal(observed.status, 401)
      assert.deepEqual(observed.body, {
        error: "Invalid or expired session",
        ...(observed.jwt ? { code: "ACCESS_TOKEN_EXPIRED" } : {}),
      })
    }
  },
)
