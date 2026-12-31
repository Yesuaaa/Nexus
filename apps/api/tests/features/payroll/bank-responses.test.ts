import assert from "node:assert/strict"
import { createHash, randomUUID } from "node:crypto"
import { test, type TestContext } from "node:test"
import { billingPayrollReport } from "../../../src/features/billing/billing-payroll-report.js"
import { billingCashPlanning } from "../../../src/features/billing/billing-cash-planning.js"
import {
  parseResponseFormat,
  readBankResponseRows,
  bankResponseLimit,
} from "../../../src/features/payroll/payroll-bank-response-csv.js"
import { encryptPayrollDestination } from "../../../src/features/payroll/payroll-destination-encryption.js"
import {
  actor,
  call,
  seedBatch,
  sourceRun,
  startDisbursements,
  withRejectedBankAudit,
} from "../../support/pg035-disbursements.js"
import { startNativePayrollQa } from "../../support/payroll-native-qa.js"

const responseFormat = {
  delimiter: ";",
  dateFormat: "YYYY-MM-DD",
  amountFormat: "DECIMAL_2",
  columns: {
    bankReference: "ref",
    instructionReference: "instruction",
    amount: "amount",
    currency: "currency",
    transactionDate: "day",
    status: "status",
    account: "account",
    reason: "memo",
    originalPaymentReference: "original",
  },
  statuses: {
    PAID: "SUCCESS",
    DONE: "SUCCESS",
    FAIL: "FAILED",
    WAIT: "PENDING",
    DENIED: "REJECTED",
    BACK: "RETURNED",
  },
}
const header =
  "ref;instruction;amount;currency;day;status;account;memo;original\r\n"

test("bank response CSV validates file structure and normalizes controlled statuses", () => {
  const format = parseResponseFormat(responseFormat)
  const bad = (bytes: Buffer) =>
    assert.throws(() => readBankResponseRows(bytes, format))
  for (const input of [
    Buffer.alloc(0),
    Buffer.alloc(bankResponseLimit + 1),
    Buffer.from([0xff, 0xfe]),
    Buffer.from("not a csv"),
    Buffer.from(header + '"unclosed'),
    Buffer.from(
      header.replace("currency", "ref") + "t;i;1.00;PHP;2026-01-01;PAID;;\n",
    ),
    Buffer.from(
      header.replace("currency", "unknown") +
        "t;i;1.00;PHP;2026-01-01;PAID;;\n",
    ),
    Buffer.from(header + "t;i;1.00;PHP;2026-01-01;PAID;\0;\n"),
  ])
    bad(input)
  const rows = readBankResponseRows(
    Buffer.from(
      "\uFEFF" +
        header +
        ["PAID", "DONE", "FAIL", "WAIT", "DENIED", "BACK", "new-code"]
          .map(
            (code, index) =>
              `txn-${index};id;6000.01;PHP;2026-01-01;${code};00003450001;"Return; ""details""\r\nnext";\r\n`,
          )
          .join(""),
    ),
    format,
  )
  assert.deepEqual(
    rows.map((row) => row.classification),
    [
      "SUCCESS",
      "SUCCESS",
      "FAILED",
      "PENDING",
      "REJECTED",
      "RETURNED",
      "UNKNOWN",
    ],
  )
  assert.equal(rows[0]?.amount, "6000.01")
  assert.doesNotMatch(JSON.stringify(rows), /00003450001/)
  assert.ok(
    readBankResponseRows(Buffer.from(header + "bad;data"), format)[0]?.issue,
  )
  assert.ok(
    readBankResponseRows(
      Buffer.from(header + "a;i;1.001;PHP;2026-02-29;PAID;;"),
      format,
    )[0]?.issue,
  )
})

function bankResponseWorkflow(
  synthetic: boolean,
  start: (
    t: TestContext,
  ) => Promise<
    Pick<Awaited<ReturnType<typeof startDisbursements>>, "prisma" | "base">
  > = startDisbursements,
) {
  return async (t: TestContext) => {
    const previous = process.env.PAYROLL_DESTINATION_ENCRYPTION_KEY
    process.env.PAYROLL_DESTINATION_ENCRYPTION_KEY = "42".repeat(32)
    t.after(() => {
      if (previous === undefined)
        delete process.env.PAYROLL_DESTINATION_ENCRYPTION_KEY
      else process.env.PAYROLL_DESTINATION_ENCRYPTION_KEY = previous
    })
    const { prisma, base } = await start(t)
    const maker = await actor(prisma, "response-maker")
    const finance = await actor(prisma, "response-finance")
    const investigator = await actor(prisma, "response-investigator")
    const supervisor = await actor(prisma, "response-superadmin", "SUPERADMIN")
    const originalFetch = globalThis.fetch
    t.mock.method(
      globalThis,
      "fetch",
      (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
        assert.equal(new URL(String(input)).hostname, "127.0.0.1")
        return originalFetch(input, init)
      },
    )
    const draft = await call(base, maker.headers, "/bank-formats", {
      institution: "Synthetic bank",
      name: "Response fixture",
      description: "",
      currency: "PHP",
      configuration: {
        delimiter: ",",
        lineEnding: "CRLF",
        bom: false,
        header: true,
        dateFormat: "YYYY-MM-DD",
        amountFormat: "DECIMAL_2",
        columns: [
          "accountNumber",
          "accountHolder",
          "amount",
          "instructionReference",
        ].map((field) => ({ field, header: field, required: true })),
      },
    })
    assert.equal(draft.status, 201)
    const profilePath = `/bank-formats/${draft.json.profileId}`
    const format = await call(
      base,
      maker.headers,
      profilePath + "/response-formats",
      responseFormat,
    )
    assert.equal(format.status, 201, JSON.stringify(format.json))
    assert.equal(
      (
        await call(
          base,
          supervisor.headers,
          profilePath + "/response-formats",
          responseFormat,
        )
      ).status,
      403,
    )
    assert.equal(
      (
        await call(
          base,
          maker.headers,
          `${profilePath}/versions/${draft.json.id}/activate`,
          {},
        )
      ).status,
      200,
    )
    const pay = await sourceRun(
      prisma,
      maker.user.id,
      finance.user.id,
      "response-test",
      [{ amount: "10000.00" }, { amount: "5000.00" }],
    )
    const batch = await seedBatch(
      prisma,
      pay,
      maker.user.id,
      "response-test",
      "BLOCKED",
    )
    const itemId = pay.items[0]!.id
    const account = synthetic ? "0000000001" : "00003450001"
    const items: {
      payoutItemId: string
      destinationId: string
      amount: string
      expectedAvailable: string
    }[] = []
    for (const [index, item] of pay.items.entries()) {
      const destinationId = randomUUID()
      const { version, ...cipher } = encryptPayrollDestination(
        synthetic ? "TEST-BPI-0001" : account,
        item.employeeId,
        destinationId,
      )
      await prisma.payrollEmployeeDestination.create({
        data: {
          id: destinationId,
          employeeId: item.employeeId,
          environment: synthetic ? "XENDIT_TEST" : "REAL",
          channel: synthetic ? "PH_BPI" : "BANK_TRANSFER",
          status: "APPROVED",
          holderName: "Synthetic employee",
          masked: "**** 0001",
          keyVersion: version,
          submittedBy: maker.user.id,
          ...cipher,
        },
      })
      const amount = index ? "5000.00" : "10000.00"
      items.push({
        payoutItemId: batch.items.find(
          (payout) => payout.payrollItemId === item.id,
        )!.id,
        destinationId,
        amount,
        expectedAvailable: amount,
      })
    }
    const bank = await call(base, maker.headers, `/${batch.id}/bank-batches`, {
      requestId: randomUUID(),
      items,
    })
    assert.equal(bank.status, 201)
    const instruction = await prisma.payrollBankPaymentInstruction.findFirst({
      where: { payoutItem: { payrollItemId: itemId } },
    })
    assert.ok(instruction)
    const exportPath = `/${batch.id}/bank-batches/${bank.json.id}/exports`
    const exportRequest = {
      versionId: draft.json.id,
      requestId: randomUUID(),
    }
    const exported = await call(base, maker.headers, exportPath, exportRequest)
    assert.equal(exported.status, 201)
    assert.equal(
      String(exported.json.fileName).startsWith("TEST-ONLY_"),
      synthetic,
    )
    const path =
      base +
      "/payroll/disbursements" +
      exportPath +
      `/${exported.json.id}/responses`
    const reconciliation = `${base}/payroll/runs/${pay.run.id}/reconciliation`
    const csv = (
      ref: string,
      status: string,
      amount = "6000.00",
      currency = "PHP",
      instructionId = instruction.id,
      original = "",
    ) =>
      Buffer.from(
        header +
          `${ref};${instructionId};${amount};${currency};2026-01-01;${status};${account};private bank description;${original}\r\n`,
      )
    const previewTokens = new Map<string, string>()
    const previewResult = async (response: Response) =>
      (await response.json()) as {
        summary: { matched: number; invalid: number }
        recoverableReturns: number
      }
    const upload = async (
      bytes: Buffer,
      preview: boolean,
      filename = "bank-response.csv",
      headers = maker.headers,
    ) => {
      const checksum = createHash("sha256").update(bytes).digest("hex")
      const token = previewTokens.get(checksum)
      const response = await fetch(path + (preview ? "/preview" : ""), {
        method: "POST",
        body: new Uint8Array(bytes),
        headers: {
          ...headers,
          "Content-Type": "text/csv",
          "X-Bank-Response-Filename": filename,
          "X-Bank-Response-Format": String(format.json.id),
          "X-Bank-Response-Checksum": checksum,
          ...(token && { "X-Bank-Response-Classification": token }),
        },
      })
      if (preview && response.ok) {
        const { classificationToken } = (await response.clone().json()) as {
          classificationToken: string
        }
        previewTokens.set(checksum, classificationToken)
      }
      return response
    }
    const submit = async (bytes: Buffer) => {
      assert.equal((await upload(bytes, true)).status, 200)
      const response = await upload(bytes, false)
      assert.equal(response.status, 201, await response.clone().text())
      return (await response.json()) as {
        record: { id: string; checksum: string }
      }
    }
    const readBalances = async () => {
      const range = { from: "2070-01-01", to: "2070-12-31" }
      const report = await billingPayrollReport({ ...range, asOf: range.to })
      const cash = await billingCashPlanning({
        ...range,
        search: "",
        type: "",
        direction: "",
        status: "",
        sortBy: "",
        sortOrder: "",
      })
      const allocation = await call(
        base,
        maker.headers,
        `/${batch.id}/items/${items[0]!.payoutItemId}/bank-allocations`,
      )
      return {
        report: report.rows[0]?.payroll,
        cash: cash.rows,
        allocation: allocation.json.allocation,
        settlementCount: await prisma.payrollVerifiedSettlement.count(),
        providerCount: await prisma.payrollXenditAttempt.count(),
      }
    }
    const opening = await readBalances()
    assert.equal(opening.report?.outstanding, "15000.00")
    assert.equal(
      (await upload(csv("txn-1", "WAIT"), true, "wrong.exe")).status,
      415,
    )
    assert.equal(
      (
        await upload(
          csv("txn-1", "WAIT"),
          false,
          "fixture.csv",
          supervisor.headers,
        )
      ).status,
      403,
    )
    const pendingBytes = csv("txn-1", "WAIT")
    assert.equal((await upload(pendingBytes, false)).status, 409)
    assert.equal((await upload(pendingBytes, true)).status, 200)
    assert.equal(
      (
        await withRejectedBankAudit(
          prisma,
          "DISBURSEMENT_RESPONSE_IMPORTED",
          () => upload(pendingBytes, false),
        )
      ).status,
      500,
    )
    assert.equal(await prisma.payrollBankResponseImport.count(), 0)
    assert.equal(await prisma.payrollBankResponseRow.count(), 0)
    await submit(pendingBytes)
    assert.equal(
      (
        await withRejectedBankAudit(
          prisma,
          "DISBURSEMENT_RESPONSE_REPLAYED",
          () => upload(pendingBytes, false),
        )
      ).status,
      500,
    )
    assert.equal(await prisma.payrollBankResponseImport.count(), 1)
    assert.equal(await prisma.payrollBankResponseRow.count(), 1)
    assert.equal(
      (await call(base, maker.headers, `${exportPath}/preview`, exportRequest))
        .status,
      409,
    )
    assert.equal(
      (
        await call(base, maker.headers, exportPath, {
          ...exportRequest,
          requestId: randomUUID(),
          confirmReexport: true,
        })
      ).status,
      409,
    )
    const exportReplay = await call(
      base,
      maker.headers,
      exportPath,
      exportRequest,
    )
    assert.equal(exportReplay.status, 200)
    assert.equal(exportReplay.json.id, exported.json.id)
    assert.equal(
      (
        await fetch(
          `${base}/payroll/disbursements${exportPath}/${exported.json.id}/download`,
          {
            headers: maker.headers,
          },
        )
      ).status,
      200,
    )
    assert.equal(
      (
        await call(
          base,
          finance.headers,
          `/${batch.id}/bank-instructions/${instruction.id}/release`,
          {
            reason: "NO_PAYMENT_VERIFIED",
            expectedReserved: "10000.00",
            evidenceId: randomUUID(),
            confirmedNoOutstandingTransfer: true,
          },
        )
      ).status,
      409,
    )
    for (const mismatch of [
      csv("txn-wrong", "PAID", "10000.01"),
      csv("txn-currency", "PAID", "6000.00", "USD"),
    ]) {
      const preview = await upload(mismatch, true)
      assert.equal((await previewResult(preview)).summary.invalid, 1)
      await submit(mismatch)
    }
    const dated = csv("txn-dates", "PAID").toString()
    const conflictingDates = Buffer.from(
      dated + dated.slice(header.length).replace("2026-01-01", "2026-01-02"),
    )
    const datePreview = await upload(conflictingDates, true)
    assert.equal((await previewResult(datePreview)).summary.invalid, 2)
    await submit(csv("txn-unmatched", "UNKNOWN", "0.00", "PHP", ""))
    await submit(csv("txn-failed", "FAIL", "0.00"))
    const bytes = csv("txn-1", "PAID", "6000.00", "PHP", "")
    const competingBytes = csv("txn-competing", "PAID", "6000.01")
    const competingPreview = await upload(competingBytes, true)
    assert.equal((await previewResult(competingPreview)).summary.matched, 1)
    const imported = await submit(bytes)
    assert.equal((await upload(competingBytes, false)).status, 409)
    const conflicting = await submit(competingBytes)
    assert.equal((await upload(bytes, false, "different-name.csv")).status, 200)
    assert.deepEqual(await readBalances(), opening)
    const evidence = await fetch(
      reconciliation + "/bank-responses?exceptions=true",
      { headers: supervisor.headers },
    )
    assert.equal(evidence.status, 200)
    const projected = await evidence.json()
    assert.doesNotMatch(
      JSON.stringify(projected),
      /00003450001|private bank description/,
    )
    assert.match(JSON.stringify(projected), /CURRENCY_MISMATCH/)
    assert.match(JSON.stringify(projected), /AMOUNT_MISMATCH/)
    assert.match(JSON.stringify(projected), /UNMATCHED/)
    const successRow = await prisma.payrollBankResponseRow.findFirstOrThrow({
      where: { importId: imported.record.id },
    })
    assert.equal(successRow.classification, "PARTIAL_SUCCESS")
    assert.equal(successRow.match, "EXACT_MATCH")
    assert.equal(
      imported.record.checksum,
      createHash("sha256").update(bytes).digest("hex"),
    )
    const downloadPath = `${reconciliation}/bank-responses/${successRow.id}/download`
    assert.equal(
      (await fetch(downloadPath, { headers: supervisor.headers })).status,
      403,
    )
    const saved = await fetch(downloadPath, { headers: finance.headers })
    assert.equal(saved.status, 200)
    assert.match(saved.headers.get("cache-control") ?? "", /no-store/)
    assert.deepEqual(Buffer.from(await saved.arrayBuffer()), bytes)
    const receipt = Buffer.from(
      "%PDF-1.4\n" + "Synthetic receipt\n".repeat(1200),
    )
    const payload = {
      itemId,
      bankInstructionId: instruction.id,
      bankResponseRowId: successRow.id,
      amount: "6000.00",
      currency: "PHP",
      paymentDate: "2026-01-01",
      method: "BANK_TRANSFER",
      reference: "txn-1",
      evidence: "Synthetic bank receipt",
      reason: "Independently verified amount",
      confirmedLive: true,
    }
    const attachmentPayload = {
      ...payload,
      evidence: undefined,
      evidenceFile: {
        name: "synthetic-receipt.pdf",
        mimeType: "application/pdf",
        uploadId: randomUUID(),
        content: receipt.toString("base64"),
      },
    }
    const confirm = (body: object, headers = finance.headers) =>
      fetch(reconciliation + "/verified-settlements", {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
    assert.equal((await confirm(payload, maker.headers)).status, 403)
    assert.equal((await confirm(payload, supervisor.headers)).status, 403)
    assert.equal(
      (
        await confirm({
          ...attachmentPayload,
          evidenceFile: {
            ...attachmentPayload.evidenceFile,
            content: "YQ==",
          },
        })
      ).status,
      400,
    )
    assert.equal((await confirm({ ...payload, amount: "6000.01" })).status, 409)
    assert.equal((await confirm({ ...payload, currency: "USD" })).status, 400)
    assert.equal(
      (await confirm({ ...payload, itemId: pay.items[1]!.id })).status,
      409,
    )
    assert.equal((await confirm(payload)).status, 409)
    assert.equal(
      (await confirm({ ...payload, bankResponseRowId: null })).status,
      409,
    )
    assert.deepEqual(await readBalances(), opening)
    const conflictRow = await prisma.payrollBankResponseRow.findFirstOrThrow({
      where: { importId: conflicting.record.id },
    })
    assert.equal(conflictRow.instructionId, instruction.id)
    const rejectConflict = () =>
      fetch(`${reconciliation}/bank-responses/${conflictRow.id}/review`, {
        method: "POST",
        headers: {
          ...investigator.headers,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          decision: "REJECTED",
          reason: "Conflicting amount ruled out",
          evidence: "Synthetic bank verification",
        }),
      })
    assert.equal(
      (
        await withRejectedBankAudit(
          prisma,
          "DISBURSEMENT_RESPONSE_REVIEWED",
          rejectConflict,
        )
      ).status,
      500,
    )
    assert.equal(await prisma.payrollBankResponseReview.count(), 0)
    const reject = await rejectConflict()
    assert.equal(reject.status, 201, await reject.clone().text())
    const returnBytes = csv("txn-return", "BACK", "6000.00", "PHP", "", "txn-1")
    const returned = await submit(returnBytes)
    const returnRow = await prisma.payrollBankResponseRow.findFirstOrThrow({
      where: { importId: returned.record.id },
    })
    assert.equal(returnRow.match, "INVALID_REFERENCE")
    assert.equal(returnRow.priorSettlementId, null)
    if (synthetic) {
      const previousMode = process.env.NODE_ENV
      t.after(() => {
        if (previousMode === undefined) delete process.env.NODE_ENV
        else process.env.NODE_ENV = previousMode
      })
      const local = new URL(process.env.DATABASE_URL!)
      local.pathname = "/nexus_dev"
      process.env.DATABASE_URL = local.href
      process.env.NODE_ENV = "production"
      const blocked = await confirm(attachmentPayload)
      assert.equal(blocked.status, 409)
      assert.match(
        await blocked.text(),
        /only be confirmed in local development/,
      )
      process.env.NODE_ENV = "development"
      process.env.DATABASE_URL = new URL(
        "/postgres?sslmode=disable",
        local,
      ).href
      assert.equal((await confirm(attachmentPayload)).status, 409)
      assert.deepEqual(await readBalances(), opening)
      process.env.DATABASE_URL = local.href
    }
    assert.equal(
      (
        await withRejectedBankAudit(prisma, "DISBURSEMENT_BANK_CONSUMED", () =>
          confirm(attachmentPayload),
        )
      ).status,
      500,
    )
    assert.deepEqual(await readBalances(), opening)
    assert.equal(await prisma.payrollSettlementEvidenceFile.count(), 0)
    const confirmed = await Promise.all([
      confirm(attachmentPayload),
      confirm(attachmentPayload),
    ])
    assert.deepEqual(
      confirmed.map((response) => response.status).sort(),
      [201, 409],
    )
    const payment = await prisma.payrollVerifiedSettlement.findFirstOrThrow()
    assert.equal(payment.bankResponseRowId, successRow.id)
    assert.equal(payment.evidence, "synthetic-receipt.pdf")
    assert.equal(await prisma.payrollSettlementEvidenceFile.count(), 1)
    const receiptPath =
      reconciliation + "/verified-settlements/" + payment.id + "/evidence"
    assert.equal(
      (await fetch(receiptPath, { headers: supervisor.headers })).status,
      403,
    )
    const receiptResponse = await fetch(receiptPath, {
      headers: finance.headers,
    })
    assert.equal(receiptResponse.status, 200)
    assert.match(
      receiptResponse.headers.get("content-disposition") ?? "",
      /attachment;.*synthetic-receipt.pdf/,
    )
    assert.deepEqual(Buffer.from(await receiptResponse.arrayBuffer()), receipt)
    const partial = await readBalances()
    assert.equal(partial.report?.outstanding, "9000.00")
    assert.match(JSON.stringify(partial.allocation), /"bankReserved":"4000"/)
    const otherInstruction =
      await prisma.payrollBankPaymentInstruction.findFirstOrThrow({
        where: { payoutItem: { payrollItemId: pay.items[1]!.id } },
      })
    const rejectedClaim = await submit(
      csv("txn-rejected-claim", "PAID", "5000.00", "PHP", otherInstruction.id),
    )
    const rejectedClaimRow =
      await prisma.payrollBankResponseRow.findFirstOrThrow({
        where: { importId: rejectedClaim.record.id },
      })
    const rejectedClaimReview = await fetch(
      `${reconciliation}/bank-responses/${rejectedClaimRow.id}/review`,
      {
        method: "POST",
        headers: {
          ...investigator.headers,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          decision: "REJECTED",
          reason: "Earlier claim was not a payment",
          evidence: "Synthetic bank evidence",
        }),
      },
    )
    assert.equal(rejectedClaimReview.status, 201)
    const corrected = await submit(
      csv("txn-corrected", "PAID", "5000.00", "PHP", ""),
    )
    const correctedRow = await prisma.payrollBankResponseRow.findFirstOrThrow({
      where: { importId: corrected.record.id },
    })
    const correction = await fetch(
      `${reconciliation}/bank-responses/${correctedRow.id}/review`,
      {
        method: "POST",
        headers: {
          ...investigator.headers,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          decision: "CORRECT_MATCH",
          correctedInstructionId: otherInstruction.id,
          reason: "Verified original export reference",
          evidence: "Synthetic supporting bank receipt",
        }),
      },
    )
    assert.equal(correction.status, 201, await correction.clone().text())
    assert.equal(
      (
        await prisma.payrollBankResponseRow.findUniqueOrThrow({
          where: { id: correctedRow.id },
        })
      ).match,
      "UNMATCHED",
    )
    const correctedPayment = {
      ...payload,
      itemId: pay.items[1]!.id,
      bankInstructionId: otherInstruction.id,
      bankResponseRowId: correctedRow.id,
      reference: "txn-corrected",
      amount: "5000.00",
    }
    assert.equal(
      (await confirm(correctedPayment, investigator.headers)).status,
      403,
    )
    assert.equal((await confirm(correctedPayment)).status, 201)
    const returnPreview = await upload(returnBytes, true)
    assert.equal((await previewResult(returnPreview)).recoverableReturns, 1)
    const reimports = await Promise.all([
      upload(returnBytes, false),
      upload(returnBytes, false),
    ])
    assert.deepEqual(
      (
        await Promise.all(
          reimports.map(async (response) => {
            assert.equal(response.status, 200)
            return ((await response.json()) as { revalidated: number })
              .revalidated
          }),
        )
      ).sort(),
      [0, 1],
    )
    assert.deepEqual(
      await prisma.payrollBankResponseRow.findUnique({
        where: { id: returnRow.id },
      }),
      returnRow,
    )
    const reversalPayload = {
      ...payload,
      bankInstructionId: null,
      bankResponseRowId: returnRow.id,
      reference: "bank-return-txn-1",
      reversesId: payment.id,
    }
    const beforeReversal = await readBalances()
    assert.equal(
      (await confirm({ ...reversalPayload, bankResponseRowId: null })).status,
      409,
    )
    assert.deepEqual(await readBalances(), beforeReversal)
    assert.equal(
      (
        await withRejectedBankAudit(prisma, "DISBURSEMENT_BANK_REOPENED", () =>
          confirm(reversalPayload),
        )
      ).status,
      500,
    )
    assert.deepEqual(await readBalances(), beforeReversal)
    const reversal = await confirm(reversalPayload)
    assert.equal(reversal.status, 201, await reversal.clone().text())
    const after = await readBalances()
    assert.equal(after.report?.outstanding, "10000.00")
    assert.match(JSON.stringify(after.allocation), /"bankReserved":"10000"/)
    assert.equal(after.providerCount, 0)
    assert.equal(await prisma.payrollBankResponseImport.count(), 10)
  }
}

test(
  "bank response import preserves the ledger until independent settlement and linked reversal",
  { timeout: 90_000 },
  bankResponseWorkflow(false),
)
test(
  "TEST-ONLY bank responses settle only in local development",
  { timeout: 90_000 },
  bankResponseWorkflow(true),
)
if (process.env.PAYROLL_BANK_NATIVE_URL) {
  test(
    "native bank response import, independent settlement and linked reversal",
    { timeout: 180_000 },
    bankResponseWorkflow(false, startNativePayrollQa),
  )
}
