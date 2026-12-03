import assert from "node:assert/strict"
import type { TestContext } from "node:test"
import type { PrismaClient } from "../../src/generated/prisma/client.js"
import { signAccessToken } from "../../src/features/auth/auth.jwt.js"
import {
  account,
  assertPdf,
  concernPath,
  digest,
  domainState,
  error,
  generatePath,
  json,
  payroll,
  publishPath,
  request,
  seedConcern,
  seedRun,
  seedSlip,
  selfPayroll,
  slipPath,
  windowIds,
} from "./pg036-payroll-documents.js"

export async function verifyPg036DocumentAssertions(
  t: TestContext,
  prisma: PrismaClient,
  base: string,
) {
  const admin = await account(prisma, "retained-writer")
  const approver = await account(prisma, "retained-approver")
  const reader = await account(prisma, "retained-reader", "SUPERADMIN")
  const staff = await account(prisma, "retained-staff", "STAFF")
  const other = await account(prisma, "retained-other", "STAFF")
  const unlinked = await account(prisma, "retained-no-employee", "STAFF")
  const run = await seedRun(
    prisma,
    admin.user.id,
    approver.user.id,
    "retained-assets",
    [
      { snapshot: "Synthetic A", amount: "0.10", number: "PG036-FROZEN-A" },
      { snapshot: "Synthetic B", amount: "0.20" },
    ],
  )
  const siblingRun = await seedRun(
    prisma,
    admin.user.id,
    approver.user.id,
    "retained-sibling",
  )
  await prisma.employee.update({
    where: { id: run.items[0]!.employeeId },
    data: { userId: staff.user.id },
  })
  await prisma.employee.update({
    where: { id: run.items[1]!.employeeId },
    data: { userId: other.user.id },
  })
  const first = await seedSlip(
    prisma,
    run.items[0]!.id,
    admin.user.id,
    "retained-draft",
    false,
    "PG036 asset (draft)",
  )
  const second = await seedSlip(
    prisma,
    run.items[1]!.id,
    approver.user.id,
    "retained-published",
    true,
  )
  await seedSlip(
    prisma,
    siblingRun.items[0]!.id,
    admin.user.id,
    "retained-sibling-asset",
  )
  const concern = await seedConcern(
    prisma,
    run.items[0]!.employeeId,
    staff.user.id,
    "retained",
  )

  const failures: Error[] = []
  const verify = async (id: string, assertions: () => Promise<void>) => {
    try {
      await assertions()
      t.diagnostic("PG036 additive " + id + " passed")
    } catch (failure) {
      t.diagnostic("PG036 additive " + id + " failed")
      failures.push(new Error(id, { cause: failure }))
    }
  }

  await verify("PG-036-F001-A003-T003", async () => {
    const client = await account(prisma, "retained-client", "USER")
    const inactive = await account(prisma, "retained-inactive", "ADMIN", {
      isActive: false,
    })
    const deleted = await account(prisma, "retained-deleted", "ADMIN", {
      accountDeletedAt: new Date(),
    })
    const stale = await account(prisma, "retained-stale", "ADMIN")
    const revoked = await account(prisma, "retained-revoked", "ADMIN")
    const old = await account(prisma, "retained-expired-jwt", "ADMIN")
    const oldSession = await prisma.session.findFirstOrThrow({
      where: { userId: old.user.id },
    })
    const expired = await signAccessToken(
      old.user.id,
      oldSession.id,
      new Date(Date.now() - 1000),
    )
    await prisma.session.updateMany({
      where: { userId: stale.user.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    })
    await prisma.session.deleteMany({ where: { userId: revoked.user.id } })
    const before = await domainState(prisma)
    const reads = [
      payroll + "/payslips",
      slipPath(first.id),
      slipPath(first.id) + "/preview",
      slipPath(second.id) + "/download",
      payroll + "/runs/" + run.run.id + "/items",
      payroll + "/requests",
      concernPath(concern.id),
    ]
    const writes = [
      [generatePath(run.run.id), "POST"],
      [publishPath(run.run.id), "POST"],
      [slipPath(first.id) + "/regenerate", "POST"],
      [concernPath(concern.id), "PATCH"],
    ]
    const blocked = [
      { actor: staff, status: 403, message: "Insufficient permissions" },
      { actor: client, status: 403, message: "Insufficient permissions" },
      { actor: undefined, status: 401, message: "Authentication required" },
      ...[inactive, deleted, stale, revoked].map((actor) => ({
        actor,
        status: 401,
        message: "Invalid or expired session",
      })),
      {
        actor: expired,
        status: 401,
        message: "Invalid or expired session",
        code: "ACCESS_TOKEN_EXPIRED",
      },
    ]
    const denied = []
    for (const rule of blocked) {
      for (const path of reads)
        denied.push({ rule, response: await request(base, rule.actor, path) })
      for (const [path, method] of writes)
        denied.push({
          rule,
          response: await request(base, rule.actor, path!, method, {
            message: "Synthetic forbidden",
          }),
        })
    }
    for (const [path, method] of writes)
      denied.push({
        rule: blocked[0]!,
        response: await request(base, reader, path!, method, {
          message: "Synthetic forbidden",
        }),
      })
    const allowed = []
    for (const actor of [admin, reader]) {
      for (const path of reads)
        allowed.push({ path, response: await request(base, actor, path) })
    }
    assert.deepEqual(await domainState(prisma), before)
    const mismatches: unknown[] = []
    for (const { rule, response } of denied) {
      try {
        await error(
          response,
          rule.status,
          rule.message,
          "code" in rule ? rule.code : undefined,
        )
      } catch (failure) {
        mismatches.push(failure)
      }
    }
    for (const { path, response } of allowed) {
      try {
        assert.equal(response.status, 200, path)
        if (!path.includes("/runs/"))
          assert.equal(
            response.headers.get("Cache-Control"),
            "private, no-store",
          )
        await response.arrayBuffer()
      } catch (failure) {
        mismatches.push(failure)
      }
    }
    if (mismatches.length > 0)
      throw new AggregateError(
        mismatches,
        "PG036 per-operation access assertions",
      )
  })

  await verify("PG-036-F003-A002-T010", async () => {
    const before = await domainState(prisma)
    const responses = []
    for (const actor of [admin, reader]) {
      for (const slip of [first, second]) {
        responses.push({
          slip,
          preview: await request(base, actor, slipPath(slip.id) + "/preview"),
          download: await request(base, actor, slipPath(slip.id) + "/download"),
        })
      }
    }
    const denied = await request(base, staff, slipPath(first.id) + "/preview")
    const missing = await request(
      base,
      reader,
      slipPath("pg036-missing") + "/download",
    )
    assert.deepEqual(await domainState(prisma), before)
    for (const { slip, preview, download } of responses) {
      await assertPdf(preview, "inline", slip.reference, slip.document)
      await assertPdf(download, "attachment", slip.reference, slip.document)
    }
    await error(denied, 403, "Insufficient permissions")
    await error(missing, 404, "Payslip not found")
  })

  await verify("PG-036-F005-A001-T018", async () => {
    const source = (
      label: string,
      items?: Parameters<typeof seedRun>[4],
      mode?: Parameters<typeof seedRun>[5],
    ) => seedRun(prisma, admin.user.id, approver.user.id, label, items, mode)
    const draft = await source("generate-draft", undefined, "draft")
    const noEvent = await source("generate-no-event", undefined, "no-event")
    const stale = await source("generate-stale", undefined, "stale")
    const empty = await source("generate-empty", [])
    const noBase = await source("generate-no-base", [
      { snapshot: "Synthetic missing base", amount: "1.00", missingBase: true },
    ])
    const unresolved = await source("generate-unresolved", [
      { snapshot: "Synthetic unresolved", amount: "1.00", unresolved: true },
    ])
    const partial = await source("generate-partial", [
      { snapshot: "First synthetic", amount: "1.00" },
      { snapshot: "Second synthetic", amount: "2.00" },
    ])
    const prefilled = await seedSlip(
      prisma,
      partial.items[0]!.id,
      admin.user.id,
      "generation-prefilled",
    )
    const before = await domainState(prisma)
    const deniedCases: [string, number, string][] = [
      [generatePath("x".repeat(81)), 400, "Invalid payroll reference"],
      [generatePath("pg036-no-run"), 404, "Payroll run not found"],
      [
        generatePath(draft.run.id),
        409,
        "Payslips require an approved payroll run",
      ],
      ...[noEvent, stale, empty].map(
        (row) =>
          [
            generatePath(row.run.id),
            409,
            "The approved calculation has no employee results",
          ] as [string, number, string],
      ),
      ...[noBase, unresolved].map(
        (row) =>
          [
            generatePath(row.run.id),
            409,
            "An approved employee result is missing its financial breakdown",
          ] as [string, number, string],
      ),
      [
        publishPath(partial.run.id),
        409,
        "Generate all payslips before publishing",
      ],
    ]
    const denies = []
    for (const [path] of deniedCases)
      denies.push(await request(base, admin, path, "POST"))
    const afterDenies = await domainState(prisma)
    const generated = await request(
      base,
      admin,
      generatePath(partial.run.id),
      "POST",
    )
    const saved = await domainState(prisma)
    const replay = await request(
      base,
      admin,
      generatePath(partial.run.id),
      "POST",
    )
    assert.deepEqual(await domainState(prisma), saved)
    assert.deepEqual(afterDenies, before)
    assert.deepEqual(saved.upstream, before.upstream)
    assert.equal(saved.audit.length, before.audit.length + 1)
    assert.equal(saved.slips.length, before.slips.length + 1)
    assert.deepEqual(
      saved.slips.filter((row) => row.id === prefilled.id),
      before.slips.filter((row) => row.id === prefilled.id),
    )
    assert.equal(
      saved.slips.find((row) => row.itemId === partial.items[1]!.id)
        ?.generatedBy,
      admin.user.id,
    )
    for (const [i, [, status, message]] of deniedCases.entries())
      await error(denies[i]!, status, message)
    assert.deepEqual(await json(generated), { total: 2, changed: 1 })
    assert.deepEqual(await json(replay), { total: 2, changed: 0 })
  })

  await verify("PG-036-F005-A002-T019", async () => {
    await prisma.payrollPreferences.update({
      where: { id: "payroll-preferences" },
      data: { showEmployeeId: true, showCompanyLogo: false },
    })
    const before = await domainState(prisma)
    const regenerated = await request(
      base,
      approver,
      slipPath(first.id) + "/regenerate",
      "POST",
    )
    const after = await domainState(prisma)
    const row = await prisma.payrollPayslip.findUniqueOrThrow({
      where: { id: first.id },
    })
    assert.deepEqual(after.upstream, before.upstream)
    assert.deepEqual(
      after.slips.filter((row) => row.id !== first.id),
      before.slips.filter((row) => row.id !== first.id),
    )
    assert.deepEqual(
      [row.id, row.itemId, row.reference, row.generatedBy],
      [first.id, first.itemId, first.reference, approver.user.id],
    )
    assert.notEqual(digest(row.document), digest(first.document))
    assert.match(Buffer.from(row.document).toString(), /PG036-FROZEN-A/)
    assert.doesNotMatch(
      Buffer.from(row.document).toString(),
      /\/Subtype \/Image/,
    )
    const audit = after.audit.find(
      (a) => !before.audit.some((b) => a.id === b.id),
    )
    assert.deepEqual(
      [audit?.actorAccountId, audit?.subjectId, audit?.changes],
      [
        approver.user.id,
        run.run.id,
        { activity: "REGENERATED", calculationId: run.calculation.id },
      ],
    )
    assert.deepEqual(await json(regenerated), {
      id: first.id,
      reference: first.reference,
      generatedAt: row.generatedAt.toISOString(),
    })
    const rejected = await request(
      base,
      admin,
      slipPath(second.id) + "/regenerate",
      "POST",
    )
    const missing = await request(
      base,
      admin,
      slipPath("pg036-missing") + "/regenerate",
      "POST",
    )
    assert.deepEqual(await domainState(prisma), after)
    await error(rejected, 409, "Published payslips cannot be regenerated")
    await error(missing, 404, "Payslip not found")
  })

  await verify("PG-036-F005-A003-T020", async () => {
    const missingRun = await seedRun(
      prisma,
      admin.user.id,
      approver.user.id,
      "publish-incomplete",
    )
    const before = await domainState(prisma)
    const rejected = await request(
      base,
      admin,
      publishPath(missingRun.run.id),
      "POST",
    )
    assert.deepEqual(await domainState(prisma), before)
    await error(rejected, 409, "Generate all payslips before publishing")
    const published = await request(
      base,
      admin,
      publishPath(run.run.id),
      "POST",
    )
    const once = await domainState(prisma)
    const replay = await request(
      base,
      approver,
      publishPath(run.run.id),
      "POST",
    )
    assert.deepEqual(await domainState(prisma), once)
    assert.deepEqual(once.upstream, before.upstream)
    assert.deepEqual(
      once.slips.filter((row) => row.id !== first.id),
      before.slips.filter((row) => row.id !== first.id),
    )
    assert.deepEqual(once.audit.length, before.audit.length + 1)
    const row = once.slips.find((row) => row.id === first.id)!
    const old = before.slips.find((row) => row.id === first.id)!
    assert.ok(row.publishedAt)
    assert.equal(row.publishedBy, admin.user.id)
    assert.deepEqual({ ...row, publishedAt: null, publishedBy: null }, old)
    assert.deepEqual(await json(published), { total: 2, changed: 1 })
    assert.deepEqual(await json(replay), { total: 2, changed: 0 })
  })

  await verify("PG-036-F006-A001-T022", async () => {
    const ownership = await seedRun(
      prisma,
      admin.user.id,
      approver.user.id,
      "ownership",
      [{ snapshot: "Own new draft", amount: "1.00" }],
    )
    await prisma.employee.update({
      where: { id: run.items[0]!.employeeId },
      data: { userId: null },
    })
    await prisma.employee.update({
      where: { id: ownership.items[0]!.employeeId },
      data: { userId: staff.user.id },
    })
    const own = await seedSlip(
      prisma,
      ownership.items[0]!.id,
      admin.user.id,
      "owned-transition",
    )
    const path = selfPayroll + "/payslips/"
    const before = await domainState(prisma)
    const rejects = []
    for (const [actor, id] of [
      [staff, own.id],
      [staff, second.id],
      [unlinked, own.id],
      [staff, "pg036-missing"],
    ] as const) {
      for (const suffix of ["", "/preview", "/download"])
        rejects.push(await request(base, actor, path + id + suffix))
    }
    const list = selfPayroll + "/payslips"
    await windowIds(await request(base, staff, list), [], 0)
    await windowIds(await request(base, unlinked, list), [], 0)
    await windowIds(await request(base, other, list), [second.id], 1)
    assert.deepEqual(await domainState(prisma), before)
    for (const response of rejects)
      await error(response, 404, "Payslip not found")
    assert.deepEqual(
      await json(
        await request(base, admin, publishPath(ownership.run.id), "POST"),
      ),
      { total: 1, changed: 1 },
    )
    const published = await domainState(prisma)
    await windowIds(await request(base, staff, list), [own.id], 1)
    await windowIds(await request(base, staff, list + "?page=2"), [], 1, 2)
    await assertPdf(
      await request(base, staff, path + own.id + "/download"),
      "attachment",
      own.reference,
      own.document,
    )
    await assertPdf(
      await request(base, staff, path + own.id + "/preview"),
      "inline",
      own.reference,
      own.document,
    )
    assert.deepEqual(await domainState(prisma), published)
    await prisma.$transaction([
      prisma.employee.update({
        where: { id: run.items[1]!.employeeId },
        data: { userId: null },
      }),
      prisma.employee.update({
        where: { id: ownership.items[0]!.employeeId },
        data: { userId: other.user.id },
      }),
    ])
    await error(
      await request(base, staff, path + own.id),
      404,
      "Payslip not found",
    )
    await windowIds(await request(base, other, list), [own.id], 1)
    await assertPdf(
      await request(base, other, path + own.id + "/download"),
      "attachment",
      own.reference,
      own.document,
    )
  })
  if (failures.length)
    throw new AggregateError(failures, "PG-036 additive assertions")
}
