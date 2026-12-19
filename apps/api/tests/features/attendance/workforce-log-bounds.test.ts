import assert from "node:assert/strict"
import { test, type TestContext } from "node:test"
import { issueSession } from "../../../src/features/auth/auth.service.js"
import { startPgliteApp } from "../../support/pglite-app.js"
import {
  assertError,
  auditRow,
  endpoint,
  history,
  observe,
} from "../../support/pg032-logs.js"

async function fixture(t: TestContext) {
  const { prisma, base } = await startPgliteApp(t)
  const account = await prisma.user.create({
    data: {
      role: "SUPERADMIN",
      email: "pg032-reader@example.test",
      fullName: "Log Reader",
      passwordHash: "synthetic",
    },
  })
  const { token } = await issueSession(account)
  async function get(query: Record<string, string> = {}) {
    return observe(
      await fetch(base + endpoint + "?" + new URLSearchParams(query), {
        headers: { authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(30_000),
      }),
    )
  }
  function ids(result: Awaited<ReturnType<typeof get>>) {
    assert.equal(result.status, 200)
    return (result.body.events as { id: string }[]).map(({ id }) => id)
  }
  return { prisma, get, ids }
}

test(
  "PG-032-F004-A001-T004 exact elapsed range and cutoff",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, get, ids } = await fixture(t)
    const day = 86_400_000
    const cutoff = Date.now() - 60_000
    const from = cutoff - 1000
    const iso = (time: number) => new Date(time).toISOString()
    const seed = [
      ["below", from - 1],
      ["from", from],
      ["before", cutoff - 1],
      ["cutoff", cutoff],
      ["after", cutoff + 1],
      ["one-out", cutoff - day - 1],
      ["one", cutoff - day],
      ["seven-out", cutoff - 7 * day - 1],
      ["seven", cutoff - 7 * day],
      ["thirty-out", cutoff - 30 * day - 1],
      ["thirty", cutoff - 30 * day],
    ] as const
    await prisma.attendanceAudit.createMany({
      data: seed.map(([id, ms]) => auditRow(id, new Date(ms))),
    })
    const before = await history(prisma)
    const asOf = iso(cutoff)
    const result = await get({ asOf, from: iso(from), to: asOf })
    assert.deepEqual(ids(result), ["attendance:before", "attendance:from"])
    assert.deepEqual(ids(await get({ asOf, from: iso(from), to: iso(from) })), [
      "attendance:from",
    ])
    const offset = iso(from + 8 * 3600_000).replace("Z", "+08:00")
    assert.deepEqual(
      ids(await get({ asOf, from: offset, to: asOf })),
      ids(result),
    )
    assert.equal(
      (await get({ asOf, from: iso(cutoff - 366 * day) })).status,
      200,
    )
    for (const boundary of [cutoff - 366 * day - 1, cutoff + 1])
      assertError(
        await get({ asOf, from: iso(boundary) }),
        400,
        "Choose a log range of at most 366 days",
      )
    for (const [range, expected] of [
      ["24h", ["before", "from", "below", "one"]],
      ["7d", ["before", "from", "below", "one", "one-out", "seven"]],
      [
        "",
        [
          "before",
          "from",
          "below",
          "one",
          "one-out",
          "seven",
          "seven-out",
          "thirty",
        ],
      ],
    ] as const)
      assert.deepEqual(
        ids(await get({ asOf, ...(range ? { range } : {}) })),
        expected.map((id) => `attendance:${id}`),
      )
    assert.deepEqual(await history(prisma), before)
  },
)

test(
  "PG-032-F011-A001-T011 search cap and persisted window expiration",
  { timeout: 180_000 },
  async (t) => {
    await t.test("10,000 and 10,001 matching groups", async (sub) => {
      const { prisma, get, ids } = await fixture(sub)
      const stamp = new Date(Date.now() - 60_000)
      for (let offset = 0; offset < 10_000; offset += 500)
        await prisma.attendanceAudit.createMany({
          data: Array.from({ length: 500 }, (_, i) =>
            auditRow(`cap-${offset + i}`, stamp),
          ),
        })
      const initial = await get({ search: "cap-" })
      assert.equal(ids(initial).length, 25)
      assert.equal(initial.body.total, 10_000)
      await prisma.attendanceAudit.create({
        data: auditRow("cap-only-extra", stamp),
      })
      const before = await history(prisma)
      const over = await get({ search: "cap-" })
      const narrow = await get({ search: "cap-only-extra" })
      assert.deepEqual(await history(prisma), before)
      assertError(
        over,
        422,
        "Too many logs match. Narrow your search or choose a shorter time range.",
      )
      assert.deepEqual(ids(narrow), ["attendance:cap-only-extra"])
    })
    await t.test(
      "live windows remain available until expiration",
      async (sub) => {
        const { prisma, get } = await fixture(sub)
        const before = await history(prisma)
        const oldest = await get()
        assert.equal(oldest.status, 200)
        const reuse = (row: typeof oldest) =>
          get({
            asOf: String(row.body.asOf),
            snapshot: String(row.body.snapshot),
          })
        for (let i = 1; i < 64; i++) assert.equal((await get()).status, 200)
        assert.equal((await reuse(oldest)).status, 200)
        const extra = await get()
        assert.equal(extra.status, 200)
        assert.equal((await reuse(oldest)).status, 200)
        await prisma.workforceLogWindow.update({
          where: { id: String(oldest.body.snapshot) },
          data: { expiresAt: new Date(0) },
        })
        const expired = await reuse(oldest)
        const newest = await reuse(extra)
        assert.deepEqual(await history(prisma), before)
        assertError(
          expired,
          409,
          "This log window is no longer available. Refresh logs to start again.",
        )
        assert.equal(newest.status, 200)
      },
    )
  },
)
