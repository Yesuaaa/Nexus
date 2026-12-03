import assert from "node:assert/strict"
import type { TestContext } from "node:test"
import type { PrismaClient } from "../../src/generated/prisma/client.js"
import {
  account,
  digest,
  domainState,
  seedRun,
  seedSlip,
} from "./pg036-payroll-documents.js"

export async function verifyPg036NativeRetention(
  t: TestContext,
  prisma: PrismaClient,
) {
  const actor = await account(prisma, "native-retention-writer")
  const approver = await account(prisma, "native-retention-approver")
  const run = await seedRun(
    prisma,
    actor.user.id,
    approver.user.id,
    "native-retention",
    [
      { snapshot: "Synthetic retained draft", amount: "0.10" },
      { snapshot: "Synthetic distinct item", amount: "0.20" },
    ],
    "approved",
    false,
    2199,
  )
  // This retained parent runs other payroll calculation scenarios after this child.
  await prisma.employee.updateMany({
    where: { id: { in: run.items.map((item) => item.employeeId) } },
    data: { status: "INACTIVE", startDate: run.period.startDate },
  })
  const draft = await seedSlip(
    prisma,
    run.items[0]!.id,
    actor.user.id,
    "native-retention-draft",
  )
  const before = await domainState(prisma)
  const deny = (action: () => Promise<unknown>, diagnostic: RegExp) =>
    assert.rejects(action, diagnostic)
  await deny(
    () =>
      prisma.$transaction(
        (tx) =>
          tx.$executeRaw`DELETE FROM "PayrollPayslip" WHERE id=${draft.id}`,
      ),
    /Payslips are retained for payroll history/,
  )
  await deny(
    () =>
      prisma.$transaction(
        (tx) =>
          tx.$executeRaw`UPDATE "PayrollPayslip" SET reference='pg036-replacement' WHERE id=${draft.id}`,
      ),
    /Payslip documents are immutable/,
  )
  await deny(
    () =>
      prisma.$transaction(
        (tx) =>
          tx.$executeRaw`UPDATE "PayrollPayslip" SET "itemId"=${run.items[1]!.id} WHERE id=${draft.id}`,
      ),
    /Payslip documents are immutable/,
  )
  await deny(
    () =>
      prisma.$transaction(
        (tx) =>
          tx.$executeRaw`UPDATE "PayrollPayslip" SET "publishedBy"=${actor.user.id} WHERE id=${draft.id}`,
      ),
    /Payslip documents are immutable/,
  )
  assert.deepEqual(await domainState(prisma), before)
  const bytes = Buffer.from("%PDF-1.4\nPG036 retained draft edit\n%%EOF\n")
  const date = new Date("2071-04-02")
  await prisma.$executeRaw`UPDATE "PayrollPayslip" SET document=${bytes}, "generatedAt"=${date} WHERE id=${draft.id}`
  const saved = await prisma.payrollPayslip.findUniqueOrThrow({
    where: { id: draft.id },
  })
  assert.deepEqual(
    { ...saved, document: draft.document, generatedAt: draft.generatedAt },
    draft,
  )
  assert.deepEqual(
    [digest(saved.document), saved.generatedAt],
    [digest(bytes), date],
  )
  await prisma.$executeRaw`UPDATE "PayrollPayslip" SET "publishedAt"=${date}, "publishedBy"=${actor.user.id} WHERE id=${draft.id}`
  const published = await domainState(prisma)
  assert.deepEqual(published.upstream, before.upstream)
  assert.deepEqual(
    published.slips.find((row) => row.id === draft.id),
    {
      id: draft.id,
      itemId: draft.itemId,
      reference: draft.reference,
      generatedAt: date,
      generatedBy: actor.user.id,
      publishedAt: date,
      publishedBy: actor.user.id,
      sha256: digest(bytes),
    },
  )
  await deny(
    () =>
      prisma.$transaction(
        (tx) =>
          tx.$executeRaw`UPDATE "PayrollPayslip" SET document=${draft.document} WHERE id=${draft.id}`,
      ),
    /Payslip documents are immutable/,
  )
  await deny(
    () =>
      prisma.$transaction(
        (tx) =>
          tx.$executeRaw`DELETE FROM "PayrollPayslip" WHERE id=${draft.id}`,
      ),
    /Payslips are retained for payroll history/,
  )
  await deny(
    () =>
      prisma.$transaction(
        (tx) =>
          tx.$executeRaw`UPDATE "PayrollPayslip" SET "publishedAt"=NULL,"publishedBy"=NULL WHERE id=${draft.id}`,
      ),
    /Payslip documents are immutable/,
  )
  assert.deepEqual(await domainState(prisma), published)
  t.diagnostic(
    "PG-036-F006-A002-T023 observed denied native mutations, committed editable draft, and immutable publication",
  )
}
