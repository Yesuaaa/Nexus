import assert from "node:assert/strict"
import { createHash, randomUUID } from "node:crypto"
import { test } from "node:test"
import { billingCashPlanning } from "../../../src/features/billing/billing-cash-planning.js"
import { billingPayrollReport } from "../../../src/features/billing/billing-payroll-report.js"
import { encryptPayrollDestination } from "../../../src/features/payroll/payroll-destination-encryption.js"
import {
  isBankCsvValue,
  parseBankCsv,
  renderBankCsv,
} from "../../../src/features/payroll/payroll-bank-csv.js"
import {
  actor,
  call,
  seedBatch,
  sourceRun,
  startDisbursements,
  withRejectedBankAudit,
} from "../../support/pg035-disbursements.js"

const configuration = {
  delimiter: ";",
  header: true,
  bom: true,
  lineEnding: "CRLF",
  dateFormat: "YYYYMMDD",
  amountFormat: "MINOR_UNITS",
  columns: [
    { field: "accountHolder", header: "Holder", required: true },
    {
      field: "accountNumber",
      header: "Account",
      required: true,
      maxLength: 12,
    },
    { field: "amount", header: "Amount", required: true },
    { field: "static", header: "Type", required: true, value: "PAY;\nROLL" },
    { field: "preparedDate", header: "Date", required: true },
  ],
}

test("generic bank CSV preserves UTF-8, quotes, delimiters, leading zeros and decimal digits", () => {
  const config = parseBankCsv(configuration)
  const rows = [
    ['Peña, "Mia"', "000012345601", "10.01", "PAY;\nROLL", "20261215"],
  ]
  assert.equal(
    renderBankCsv(config, rows).toString("utf8"),
    '\uFEFF"Holder";"Account";"Amount";"Type";"Date"\r\n"Peña, ""Mia""";"000012345601";"10.01";"PAY;\nROLL";"20261215"\r\n',
  )
  assert.deepEqual(renderBankCsv(config, rows), renderBankCsv(config, rows))
  assert.equal(
    renderBankCsv({ ...config, bom: false, header: false, lineEnding: "LF" }, [
      ["", "0"],
    ]).toString(),
    '"";"0"\n',
  )
  assert.throws(() => parseBankCsv({ ...configuration, delimiter: "!" }))
  assert.throws(() =>
    parseBankCsv({ ...configuration, columns: configuration.columns.slice(2) }),
  )
  assert.throws(() =>
    parseBankCsv({
      ...configuration,
      columns: configuration.columns.map((column) =>
        column.field === "static" ? { ...column, value: "=5" } : column,
      ),
    }),
  )
  assert.equal(isBankCsvValue("\ud800"), false)
  assert.equal(isBankCsvValue("José 😀"), true)
})

test(
  "Express versioning and encrypted bank-file exports preserve settlement and allocation state",
  { timeout: 90_000 },
  async (t) => {
    const previous = process.env.PAYROLL_DESTINATION_ENCRYPTION_KEY
    process.env.PAYROLL_DESTINATION_ENCRYPTION_KEY = "21".repeat(32)
    t.after(() => {
      if (previous === undefined)
        delete process.env.PAYROLL_DESTINATION_ENCRYPTION_KEY
      else process.env.PAYROLL_DESTINATION_ENCRYPTION_KEY = previous
    })
    const { prisma, base } = await startDisbursements(t)
    const admin = await actor(prisma, "bank-file-admin")
    const reviewer = await actor(prisma, "bank-file-reviewer")
    const observer = await actor(prisma, "bank-file-observer", "SUPERADMIN")
    const readOnlyAdmin = await actor(prisma, "bank-file-readonly")
    await prisma.user.update({
      where: { id: readOnlyAdmin.user.id },
      data: { adminPageAccess: ["payroll-disbursements:read"] },
    })
    const staff = await actor(prisma, "bank-file-staff", "STAFF")
    const client = await actor(prisma, "bank-file-client", "USER")
    const originalFetch = globalThis.fetch
    t.mock.method(
      globalThis,
      "fetch",
      (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
        assert.equal(new URL(String(input)).hostname, "127.0.0.1")
        return originalFetch(input, init)
      },
    )
    const fileFormat = {
      institution: "Synthetic Institution",
      name: "Generic payroll",
      description: "",
      currency: "PHP",
      configuration,
    }
    const formats = "/bank-formats"
    for (const identity of [observer, readOnlyAdmin, staff, client])
      assert.equal(
        (await call(base, identity.headers, formats, fileFormat)).status,
        403,
      )
    const draft = await call(base, admin.headers, formats, fileFormat)
    assert.equal(draft.status, 201, JSON.stringify(draft.json))
    const profile = `${formats}/${draft.json.profileId}`
    const versionId = String(draft.json.id)
    assert.equal(draft.json.active, false)
    assert.equal(
      (
        await call(
          base,
          admin.headers,
          `${profile}/versions/${versionId}/activate`,
          {},
        )
      ).status,
      200,
    )

    const obligation = await sourceRun(
      prisma,
      admin.user.id,
      reviewer.user.id,
      "bank-file",
      [{ amount: "10000.01" }],
    )
    const batch = await seedBatch(
      prisma,
      obligation,
      admin.user.id,
      "bank-file",
      "BLOCKED",
    )
    const employeeId = obligation.items[0]!.employeeId
    const payoutItemId = batch.items[0]!.id
    const destinationId = randomUUID()
    const account = "000012345601"
    const { version, ...cipher } = encryptPayrollDestination(
      account,
      employeeId,
      destinationId,
    )
    await prisma.payrollEmployeeDestination.create({
      data: {
        id: destinationId,
        employeeId,
        environment: "REAL",
        channel: "BANK_TRANSFER",
        holderName: 'Peña, "Mia"',
        masked: "**** 5601",
        status: "APPROVED",
        submittedBy: admin.user.id,
        reviewedBy: reviewer.user.id,
        keyVersion: version,
        ...cipher,
      },
    })
    const bank = await call(base, admin.headers, `/${batch.id}/bank-batches`, {
      requestId: randomUUID(),
      items: [
        {
          payoutItemId,
          destinationId,
          amount: "10000.01",
          expectedAvailable: "10000.01",
        },
      ],
    })
    assert.equal(bank.status, 201, JSON.stringify(bank.json))
    const path = `/${batch.id}/bank-batches/${bank.json.id}/exports`
    const dateRange = { from: "2070-01-01", to: "2070-12-31" }
    async function reconciliationAmounts() {
      const response = await fetch(
        `${base}/payroll/runs/${obligation.run.id}/reconciliation`,
        { headers: admin.headers },
      )
      assert.equal(response.status, 200)
      const body = (await response.json()) as {
        amounts: Record<string, unknown>
      }
      assert.ok(body.amounts)
      return body.amounts
    }
    const readFinancials = async () => ({
      reconciliation: await reconciliationAmounts(),
      allocations: (
        await call(
          base,
          admin.headers,
          `/${batch.id}/items/${payoutItemId}/bank-allocations`,
        )
      ).json,
      settlements: await prisma.payrollVerifiedSettlement.count(),
      attempts: await prisma.payrollXenditAttempt.count(),
      instructions: await prisma.payrollBankPaymentInstruction.count(),
      report: await billingPayrollReport({ ...dateRange, asOf: dateRange.to }),
      cash: await billingCashPlanning({
        ...dateRange,
        search: "",
        type: "",
        direction: "",
        status: "",
        sortBy: "",
        sortOrder: "",
      }),
    })
    const before = await readFinancials()
    assert.equal(before.report.rows[0]?.payroll.outstanding, "10000.01")
    const preview = await call(base, admin.headers, path + "/preview", {
      versionId,
    })
    assert.equal(preview.status, 200)
    assert.equal(preview.json.valid, true)
    assert.doesNotMatch(JSON.stringify(preview.json), /000012345601|Peña/)
    const select = { requestId: randomUUID(), versionId }
    for (const identity of [observer, readOnlyAdmin, staff, client])
      assert.equal(
        (await call(base, identity.headers, path, select)).status,
        403,
      )
    assert.equal(
      (
        await withRejectedBankAudit(prisma, "DISBURSEMENT_FILE_EXPORTED", () =>
          call(base, admin.headers, path, select),
        )
      ).status,
      500,
    )
    assert.equal(await prisma.payrollBankFileExport.count(), 0)
    const file = await call(base, admin.headers, path, select)
    assert.equal(file.status, 201, JSON.stringify(file.json))
    assert.equal(file.json.total, "10000.01")
    assert.ok(String(file.json.fileName).startsWith(`${draft.json.profileId}_`))
    assert.equal("artifact" in file.json, false)
    const filePath =
      base + "/payroll/disbursements" + path + `/${file.json.id}/download`
    for (const identity of [observer, readOnlyAdmin, staff, client])
      assert.equal(
        (await fetch(filePath, { headers: identity.headers })).status,
        403,
      )
    const download = await fetch(filePath, { headers: admin.headers })
    assert.equal(download.status, 200)
    assert.match(download.headers.get("cache-control") ?? "", /no-store/)
    assert.match(
      download.headers.get("content-disposition") ?? "",
      /^attachment;/,
    )
    const bytes = Buffer.from(await download.arrayBuffer())
    assert.match(bytes.toString(), /"Peña, ""Mia""";"000012345601";"1000001"/)
    assert.equal(
      createHash("sha256").update(bytes).digest("hex"),
      file.json.checksum,
    )
    assert.equal(bytes.length, file.json.size)
    const replay = await call(base, admin.headers, path, select)
    assert.equal(replay.status, 200)
    assert.deepEqual(replay.json, file.json)
    assert.equal(
      (
        await call(base, admin.headers, path, {
          ...select,
          requestId: randomUUID(),
        })
      ).status,
      409,
    )
    const second = await call(base, admin.headers, path, {
      ...select,
      requestId: randomUUID(),
      confirmReexport: true,
    })
    assert.equal(second.status, 201)
    assert.notEqual(second.json.id, file.json.id)
    assert.equal(second.json.checksum, file.json.checksum)

    const badConfig = {
      ...configuration,
      columns: configuration.columns.map((column) =>
        column.field === "accountNumber" ? { ...column, maxLength: 5 } : column,
      ),
    }
    const revision = await call(base, admin.headers, profile + "/versions", {
      ...fileFormat,
      currency: "USD",
    })
    assert.equal(revision.status, 201)
    assert.equal(revision.json.version, 2)
    assert.equal(
      (
        await call(
          base,
          admin.headers,
          `${profile}/versions/${revision.json.id}/activate`,
          {},
        )
      ).status,
      200,
    )
    assert.equal(
      (
        await call(base, admin.headers, path, {
          requestId: randomUUID(),
          versionId: revision.json.id,
          confirmReexport: true,
        })
      ).status,
      422,
    )
    const limited = await call(base, admin.headers, profile + "/versions", {
      ...fileFormat,
      configuration: badConfig,
    })
    assert.equal(limited.status, 201)
    assert.equal(
      (
        await call(
          base,
          admin.headers,
          `${profile}/versions/${limited.json.id}/activate`,
          {},
        )
      ).status,
      200,
    )
    const failed = await call(base, admin.headers, path, {
      requestId: randomUUID(),
      versionId: limited.json.id,
      confirmReexport: true,
    })
    assert.equal(failed.status, 422)
    assert.match(String(failed.json.error), /accountNumber.*length limit/)
    assert.doesNotMatch(JSON.stringify(failed.json), /000012345601/)
    assert.equal(
      (await call(base, admin.headers, profile + "/retire", {})).status,
      200,
    )
    assert.equal(
      (
        await call(base, admin.headers, path, {
          ...select,
          requestId: randomUUID(),
          confirmReexport: true,
        })
      ).status,
      409,
    )
    assert.equal(
      (await call(base, observer.headers, `/${batch.id}/bank-batches`)).status,
      200,
    )
    assert.equal((await call(base, observer.headers, formats)).status, 200)
    assert.deepEqual(
      Buffer.from(
        await (await fetch(filePath, { headers: admin.headers })).arrayBuffer(),
      ),
      bytes,
    )
    const exports = await prisma.payrollBankFileExport.findMany()
    assert.equal(exports.length, 2)
    assert.ok(exports.every((entry) => entry.versionId === versionId))
    assert.doesNotMatch(JSON.stringify(exports), /000012345601|Peña/)
    assert.equal(
      await prisma.workforceManagementChange.count({
        where: {
          changes: { path: ["activity"], equals: "DISBURSEMENT_FILE_EXPORTED" },
        },
      }),
      2,
    )
    await assert.rejects(
      prisma.payrollBankFileExport.update({
        where: { id: String(file.json.id) },
        data: { fileName: "changed.csv" },
      }),
    )
    await assert.rejects(
      prisma.payrollBankFormatVersion.update({
        where: { id: versionId },
        data: { name: "changed" },
      }),
    )
    assert.deepEqual(await readFinancials(), before)
  },
)
