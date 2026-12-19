import { createHash, randomUUID } from "node:crypto"
import { Prisma } from "../../generated/prisma/client.js"
import { getPrisma } from "../../lib/db.js"
import { fail } from "../../shared/http-error.js"
import { createManagementOperation } from "../../shared/management-history.js"
import { isPlainObject, isRecordId } from "../../shared/validation.js"
import type { AuthContext } from "../auth/auth.middleware.js"
import { writeWorkforceManagementChange } from "../employees/workforce-management-history.js"
import { lockBankParent } from "./payroll-bank-allocations.js"
import { parseBankCsv } from "./payroll-bank-csv.js"
import { readCipher } from "./payroll-bank-files.js"
import {
  parseResponseFormat,
  readBankResponseRows,
} from "./payroll-bank-response-csv.js"
import {
  decryptPayrollDestination,
  encryptPayrollDestination,
} from "./payroll-destination-encryption.js"
import { bankInstructionBalance } from "./payroll-payment-allocation.js"

const db = () => getPrisma()!
const digest = (bytes: Buffer) =>
  createHash("sha256").update(bytes).digest("hex")
const money = (value: string) => new Prisma.Decimal(value)
const success = (classification: string) =>
  classification === "SUCCESS" || classification === "PARTIAL_SUCCESS"
const unverifiedOriginal =
  "Original payment reference is not verified for this export"
const missingReturnSettlement =
  "Find the original verified settlement before reviewing this return"
const history = {
  id: true,
  fileName: true,
  checksum: true,
  size: true,
  summary: true,
  createdAt: true,
  createdBy: true,
  format: { select: { id: true, version: true } },
} satisfies Prisma.PayrollBankResponseImportSelect
const settlement = {
  select: { id: true, reference: true, amount: true, reversesId: true },
} as const
const exportsScope = {
  id: true,
  instructionCount: true,
  version: {
    select: { profileId: true, institution: true, configuration: true },
  },
  bankBatch: {
    select: {
      batchId: true,
      preparedById: true,
      batch: {
        select: {
          calculationId: true,
          calculation: {
            select: { run: { select: { id: true, reference: true } } },
          },
        },
      },
      instructions: { select: { id: true, amount: true, currency: true } },
    },
  },
} satisfies Prisma.PayrollBankFileExportSelect

async function scope(
  tx: Prisma.TransactionClient,
  batchId: string,
  bankBatchId: string,
  exportId: string,
) {
  const result = await tx.payrollBankFileExport.findFirst({
    where: { id: exportId, bankBatchId, bankBatch: { batchId } },
    select: exportsScope,
  })
  if (!result) fail(404, "Bank file export not found")
  return result
}

export function listResponseFormats(profileId: string) {
  return db().payrollBankResponseFormat.findMany({
    where: { profileId },
    orderBy: { version: "desc" },
  })
}

export async function saveResponseFormat(
  auth: AuthContext,
  profileId: string,
  body: unknown,
) {
  const configuration = parseResponseFormat(body)
  return db().$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(848260, hashtext(${profileId}))`
    if (
      !(await tx.payrollBankFormatProfile.count({ where: { id: profileId } }))
    )
      fail(404, "Bank format profile not found")
    const latest = await tx.payrollBankResponseFormat.findFirst({
      where: { profileId },
      orderBy: { version: "desc" },
    })
    return tx.payrollBankResponseFormat.create({
      data: {
        profileId,
        version: (latest?.version ?? 0) + 1,
        configuration,
        createdBy: auth.user.id,
      },
    })
  })
}

async function auditResponse(
  tx: Prisma.TransactionClient,
  auth: AuthContext,
  exportRecord: Prisma.PayrollBankFileExportGetPayload<{
    select: typeof exportsScope
  }>,
  bankBatchId: string,
  responseImportId: string,
  activity:
    | "DISBURSEMENT_RESPONSE_IMPORTED"
    | "DISBURSEMENT_RESPONSE_REPLAYED"
    | "DISBURSEMENT_RESPONSE_REVIEWED",
  responseRowId?: string,
) {
  const { bankBatch } = exportRecord
  await writeWorkforceManagementChange(tx, createManagementOperation(auth), {
    action: "PAYROLL_DOCUMENT_ACTIVITY",
    subjectType: "PAYROLL_RUN",
    origin: "PAYROLL_MANAGEMENT",
    subjectId: bankBatch.batch.calculation.run.id,
    changedFields: [],
    changes: {
      activity,
      calculationId: bankBatch.batch.calculationId,
      batchId: bankBatch.batchId,
      bankBatchId,
      exportId: exportRecord.id,
      responseImportId,
      ...(responseRowId && { responseRowId }),
    },
  })
}

type ParsedRow = ReturnType<typeof readBankResponseRows>[number]

async function classifyBankResponse(
  tx: Prisma.TransactionClient,
  record: Prisma.PayrollBankFileExportGetPayload<{
    select: typeof exportsScope
  }>,
  parsed: ParsedRow[],
) {
  const instructions = new Map(
    record.bankBatch.instructions.map((instruction) => [
      instruction.id,
      instruction,
    ]),
  )
  const carriesInstruction = parseBankCsv(
    record.version.configuration,
  ).columns.some((column) => column.field === "instructionReference")
  const priorRows = await tx.payrollBankResponseRow.findMany({
    where: {
      OR: [
        {
          bankReference: {
            in: parsed.flatMap((row) =>
              row.bankReference ? [row.bankReference] : [],
            ),
          },
        },
        { instructionId: { in: [...instructions.keys()] } },
        {
          reviews: {
            some: { correctedInstructionId: { in: [...instructions.keys()] } },
          },
        },
      ],
      import: {
        export: {
          version: {
            institution: {
              equals: record.version.institution,
              mode: "insensitive",
            },
          },
        },
      },
      reviews: { none: { decision: "REJECTED" } },
    },
    orderBy: { id: "asc" },
    select: {
      bankReference: true,
      instructionId: true,
      match: true,
      classification: true,
      amount: true,
      transactionDate: true,
      priorSettlementId: true,
      settlement,
      reviews: {
        where: { decision: { in: ["CORRECT_MATCH", "RETURN_REVALIDATED"] } },
        select: {
          decision: true,
          correctedInstructionId: true,
          evidence: true,
        },
        take: 1,
      },
    },
  })
  const previous = priorRows.map((row) => {
    const correction = row.reviews[0]?.correctedInstructionId
    return correction
      ? {
          ...row,
          instructionId: correction,
          match: "EXACT_MATCH",
          priorSettlementId:
            row.reviews[0]?.decision === "RETURN_REVALIDATED"
              ? row.reviews[0].evidence
              : row.priorSettlementId,
        }
      : row
  })
  const originalReferences = [
    ...new Set(
      parsed.flatMap((row) =>
        row.originalPaymentReference ? [row.originalPaymentReference] : [],
      ),
    ),
  ]
  const verified = originalReferences.length
    ? await tx.payrollVerifiedSettlement.findMany({
        where: {
          reference: { in: originalReferences },
          bankInstructionId: { in: [...instructions.keys()] },
          reversesId: null,
        },
        select: {
          id: true,
          reference: true,
          amount: true,
          bankInstructionId: true,
        },
      })
    : []
  const verifiedByReference = new Map(
    verified.map((row) => [row.reference, row]),
  )
  const references = new Map<string, ParsedRow[]>()
  const successesByInstruction = new Map<string, Set<string>>()
  for (const row of parsed) {
    if (!row.bankReference) continue
    const group = references.get(row.bankReference) ?? []
    group.push(row)
    references.set(row.bankReference, group)
    if (
      !row.issue &&
      row.classification === "SUCCESS" &&
      row.instructionReference
    ) {
      const reported =
        successesByInstruction.get(row.instructionReference) ??
        new Set<string>()
      reported.add(row.bankReference)
      successesByInstruction.set(row.instructionReference, reported)
    }
  }
  const classified = parsed.map((entry) => {
    const { batchReference, originalPaymentReference, ...row } = entry
    const linked = previous.filter(
      (entry) =>
        entry.bankReference === row.bankReference &&
        entry.instructionId &&
        entry.match === "EXACT_MATCH",
    )
    const candidates = [...new Set(linked.map((entry) => entry.instructionId!))]
    const direct =
      row.instructionReference && carriesInstruction
        ? instructions.get(row.instructionReference)
        : undefined
    const known =
      candidates.length === 1 ? instructions.get(candidates[0]!) : undefined
    const originalPayment = originalPaymentReference
      ? verifiedByReference.get(originalPaymentReference)
      : undefined
    const verifiedInstruction = originalPayment?.bankInstructionId
      ? instructions.get(originalPayment.bankInstructionId)
      : undefined
    const matchInstruction =
      direct ??
      (!row.instructionReference ? (known ?? verifiedInstruction) : undefined)
    const reported = row.amount ? money(row.amount) : null
    const classification =
      row.classification === "SUCCESS" &&
      reported?.gt(0) &&
      matchInstruction &&
      reported.lt(matchInstruction.amount)
        ? "PARTIAL_SUCCESS"
        : row.classification
    const result = (
      match: string,
      issue = row.issue,
      priorSettlementId?: string,
    ) => ({
      ...row,
      classification,
      match,
      issue,
      instructionId: matchInstruction?.id ?? null,
      priorSettlementId,
    })
    if (row.issue) return result("INVALID_REFERENCE")
    const expectedBatch =
      record.bankBatch.batch.calculation.run.reference ||
      record.bankBatch.batchId
    if (
      batchReference &&
      batchReference !== expectedBatch &&
      batchReference !== record.id
    )
      return result(
        "INVALID_REFERENCE",
        "Reported batch reference differs from the selected export",
      )
    if (candidates.length > 1)
      return result(
        "AMBIGUOUS",
        "Transaction reference has multiple prior associations",
      )
    if (
      candidates.length &&
      (!matchInstruction || candidates[0] !== matchInstruction.id)
    )
      return result(
        "CONFLICTING_REFERENCE",
        "Transaction reference belongs to a different instruction",
      )
    if (originalPaymentReference && !originalPayment)
      return result("INVALID_REFERENCE", unverifiedOriginal)
    if (verifiedInstruction && verifiedInstruction.id !== matchInstruction?.id)
      return result(
        "CONFLICTING_REFERENCE",
        "Original verified payment belongs to a different instruction",
      )
    if (!matchInstruction)
      return result(
        row.instructionReference ? "INVALID_REFERENCE" : "UNMATCHED",
        "No verified instruction reference in this export",
      )
    const group = references.get(row.bankReference!) ?? []
    if (
      group.some(
        (other) =>
          other.instructionReference !== row.instructionReference ||
          other.classification !== row.classification ||
          other.amount !== row.amount ||
          other.currency !== row.currency ||
          other.transactionDate?.getTime() !== row.transactionDate?.getTime() ||
          other.batchReference !== batchReference ||
          Boolean(other.issue) !== Boolean(row.issue) ||
          other.originalPaymentReference !== originalPaymentReference,
      )
    )
      return result(
        "CONFLICTING_REFERENCE",
        "Conflicting rows share a transaction reference",
      )
    if ((successesByInstruction.get(matchInstruction.id)?.size ?? 0) > 1)
      return result(
        "CONFLICTING_REFERENCE",
        "Multiple transactions report success for this instruction in the same file",
      )
    if (group[0]?.rowNumber !== row.rowNumber)
      return result("DUPLICATE", "This file already reports the transaction")
    if (matchInstruction.currency !== row.currency)
      return result(
        "CURRENCY_MISMATCH",
        "Reported currency differs from the instruction",
      )
    if (
      !reported ||
      reported.gt(matchInstruction.amount) ||
      ((success(classification) || classification === "RETURNED") &&
        !reported.gt(0))
    )
      return result(
        "AMOUNT_MISMATCH",
        "Reported amount is outside the instruction amount",
      )
    if (classification === "RETURNED") {
      const original =
        originalPayment ??
        linked.find((entry) => entry.settlement && !entry.settlement.reversesId)
          ?.settlement
      if (!original?.amount.eq(reported))
        return result("AMOUNT_MISMATCH", missingReturnSettlement)
      if (
        previous.some(
          (entry) =>
            entry.classification === "RETURNED" &&
            entry.priorSettlementId === original.id,
        )
      )
        return result(
          "ALREADY_PROCESSED",
          "A return for this transaction was already imported",
        )
      return result("EXACT_MATCH", null, original.id)
    }
    const priorPaid = linked.find((entry) => success(entry.classification))
    if (priorPaid) {
      if (
        !success(classification) ||
        !priorPaid.amount?.eq(reported) ||
        priorPaid.transactionDate?.getTime() !== row.transactionDate?.getTime()
      )
        return result(
          "CONFLICTING_REFERENCE",
          "This result conflicts with a prior bank success",
        )
      return result(
        priorPaid.settlement ? "ALREADY_PROCESSED" : "DUPLICATE",
        "This bank success was already imported",
      )
    }
    if (
      success(classification) &&
      previous.some(
        (entry) =>
          entry.instructionId === matchInstruction.id &&
          entry.match === "EXACT_MATCH" &&
          success(entry.classification),
      )
    )
      return result(
        "CONFLICTING_REFERENCE",
        "A different transaction already reports success for this instruction",
      )
    if (
      linked.some(
        (entry) =>
          entry.classification === classification && entry.amount?.eq(reported),
      )
    )
      return result("DUPLICATE", "This status was already reported")
    return result("EXACT_MATCH")
  })
  const returnClaims = new Map<string, number>()
  for (const row of classified) {
    if (row.priorSettlementId)
      returnClaims.set(
        row.priorSettlementId,
        (returnClaims.get(row.priorSettlementId) ?? 0) + 1,
      )
  }
  return classified.map((row) =>
    row.priorSettlementId && (returnClaims.get(row.priorSettlementId) ?? 0) > 1
      ? {
          ...row,
          match: "CONFLICTING_REFERENCE",
          issue: "Multiple returns claim the same verified settlement",
          priorSettlementId: undefined,
        }
      : row,
  )
}

export async function submitBankResponse(
  auth: AuthContext,
  identifiers: {
    batchId: string
    bankBatchId: string
    exportId: string
    formatId: string
  },
  fileName: string,
  bytes: Buffer,
  preview: boolean,
  reviewedChecksum?: string,
  reviewedClassification?: string,
) {
  const { batchId, bankBatchId, exportId, formatId } = identifiers
  const checksum = digest(bytes)
  if (!preview && reviewedChecksum !== checksum)
    fail(409, "Preview this exact file before importing")
  return db().$transaction(
    async (tx) => {
      await lockBankParent(tx, batchId)
      const record = await scope(tx, batchId, bankBatchId, exportId)
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(848261, hashtext(lower(${record.version.institution})))`
      const format = await tx.payrollBankResponseFormat.findFirst({
        where: { id: formatId, profileId: record.version.profileId },
      })
      if (!format)
        fail(404, "Response format version does not belong to this export")
      const replay = await tx.payrollBankResponseImport.findUnique({
        where: { exportId_checksum: { exportId, checksum } },
        select: {
          ...history,
          rows: {
            select: {
              id: true,
              rowNumber: true,
              classification: true,
              issue: true,
              priorSettlementId: true,
              reviews: {
                where: { decision: { in: ["REJECTED", "RETURN_REVALIDATED"] } },
                select: { decision: true },
                take: 1,
              },
            },
          },
        },
      })
      if (replay && replay.format.id !== formatId)
        fail(
          409,
          "This bank file was imported using a different response format",
        )
      if (record.bankBatch.instructions.length !== record.instructionCount)
        fail(409, "The prepared instructions differ from this export")
      const parsed = readBankResponseRows(
        bytes,
        parseResponseFormat(format.configuration),
      )
      const rows = await classifyBankResponse(tx, record, parsed)
      const { rows: historicalRows = [], ...existing } = replay ?? {}
      const storedByNumber = new Map(
        historicalRows.map((row) => [row.rowNumber, row]),
      )
      const recoverable = rows.flatMap((row) => {
        const stored = storedByNumber.get(row.rowNumber)
        return stored?.classification === "RETURNED" &&
          (stored.issue === unverifiedOriginal ||
            stored.issue === missingReturnSettlement) &&
          !stored.priorSettlementId &&
          !stored.reviews.length &&
          row.match === "EXACT_MATCH" &&
          row.priorSettlementId &&
          row.instructionId
          ? [
              {
                id: stored.id,
                settlementId: row.priorSettlementId,
                instructionId: row.instructionId,
              },
            ]
          : []
      })
      const classificationToken = digest(
        Buffer.from(
          JSON.stringify([
            auth.user.id,
            exportId,
            formatId,
            checksum,
            rows,
            recoverable,
          ]),
        ),
      )
      const statuses: Record<string, number> = {}
      for (const row of rows)
        statuses[row.classification] = (statuses[row.classification] ?? 0) + 1
      const summary = {
        total: rows.length,
        parsed: parsed.filter((row) => !row.issue).length,
        matched: rows.filter((row) => row.match === "EXACT_MATCH").length,
        invalid: rows.filter(
          (row) =>
            ![
              "EXACT_MATCH",
              "UNMATCHED",
              "DUPLICATE",
              "ALREADY_PROCESSED",
            ].includes(row.match),
        ).length,
        duplicates: rows.filter((row) =>
          ["DUPLICATE", "ALREADY_PROCESSED"].includes(row.match),
        ).length,
        unmatched: rows.filter((row) => row.match === "UNMATCHED").length,
        statuses,
      }
      if (preview)
        return {
          checksum,
          classificationToken,
          summary,
          rows,
          alreadyImported: Boolean(replay) && !recoverable.length,
          recoverableReturns: recoverable.length,
        }
      const unresolvedReturn = historicalRows.some(
        (row) =>
          row.classification === "RETURNED" &&
          (row.issue === unverifiedOriginal ||
            row.issue === missingReturnSettlement) &&
          !row.reviews.length,
      )
      if (
        (!replay || unresolvedReturn) &&
        reviewedClassification !== classificationToken
      )
        fail(
          409,
          "Bank response matches changed or were not reviewed. Validate and preview the file again.",
        )
      if (replay) {
        const importedId = replay.id
        for (const recovery of recoverable) {
          await tx.payrollBankResponseReview.create({
            data: {
              rowId: recovery.id,
              decision: "RETURN_REVALIDATED",
              correctedInstructionId: recovery.instructionId,
              evidence: recovery.settlementId,
              reason: "Original settlement verified after bank response import",
              createdBy: auth.user.id,
            },
          })
          await auditResponse(
            tx,
            auth,
            record,
            bankBatchId,
            importedId,
            "DISBURSEMENT_RESPONSE_REVIEWED",
            recovery.id,
          )
        }
        await auditResponse(
          tx,
          auth,
          record,
          bankBatchId,
          importedId,
          "DISBURSEMENT_RESPONSE_REPLAYED",
        )
        return {
          replay: true,
          record: existing,
          checksum,
          revalidated: recoverable.length,
        }
      }
      const id = randomUUID()
      const imported = await tx.payrollBankResponseImport.create({
        data: {
          id,
          exportId,
          formatId,
          fileName,
          checksum,
          size: bytes.length,
          summary,
          createdBy: auth.user.id,
          artifact: encryptPayrollDestination(
            bytes.toString("base64"),
            "bank-response-import",
            id,
          ),
          rows: { createMany: { data: rows } },
        },
        select: history,
      })
      await auditResponse(
        tx,
        auth,
        record,
        bankBatchId,
        id,
        "DISBURSEMENT_RESPONSE_IMPORTED",
      )
      return { replay: false, record: imported, checksum }
    },
    { timeout: 20_000 },
  )
}

export async function listBankResponseImports(
  batchId: string,
  bankBatchId: string,
  exportId: string,
) {
  await scope(db(), batchId, bankBatchId, exportId)
  return db().payrollBankResponseImport.findMany({
    where: { exportId },
    select: history,
    orderBy: { createdAt: "desc" },
  })
}

export async function downloadBankResponse(
  batchId: string,
  bankBatchId: string,
  exportId: string,
  id: string,
) {
  await scope(db(), batchId, bankBatchId, exportId)
  const record = await db().payrollBankResponseImport.findFirst({
    where: { id, exportId },
  })
  if (!record) fail(404, "Bank response import not found")
  const cipher = readCipher(record.artifact)
  if (!cipher) fail(409, "Bank response failed integrity verification")
  let bytes: Buffer
  try {
    bytes = Buffer.from(
      decryptPayrollDestination(cipher, "bank-response-import", id),
      "base64",
    )
  } catch {
    fail(409, "Bank response failed integrity verification")
  }
  if (bytes.length !== record.size || digest(bytes) !== record.checksum)
    fail(409, "Bank response failed integrity verification")
  return { bytes, fileName: record.fileName }
}

export async function downloadReconciliationResponse(
  runId: string,
  rowId: string,
) {
  const row = await db().payrollBankResponseRow.findFirst({
    where: {
      id: rowId,
      import: { export: { bankBatch: { batch: { calculation: { runId } } } } },
    },
    select: {
      import: {
        select: {
          id: true,
          export: {
            select: {
              id: true,
              bankBatchId: true,
              bankBatch: { select: { batchId: true } },
            },
          },
        },
      },
    },
  })
  if (!row) fail(404, "Bank response row not found")
  const { id, export: file } = row.import
  return downloadBankResponse(
    file.bankBatch.batchId,
    file.bankBatchId,
    file.id,
    id,
  )
}

const visibleInstruction = {
  id: true,
  amount: true,
  approvedAmount: true,
  releasedAmount: true,
  payoutItem: {
    select: {
      payrollItemId: true,
      payrollItem: { select: { employeeNameSnapshot: true } },
    },
  },
  settlements: {
    select: {
      id: true,
      amount: true,
      reversesId: true,
      bankInstructionId: true,
    },
  },
} satisfies Prisma.PayrollBankPaymentInstructionSelect
const visibleResponse = {
  id: true,
  rowNumber: true,
  bankReference: true,
  amount: true,
  currency: true,
  transactionDate: true,
  classification: true,
  match: true,
  resultCode: true,
  issue: true,
  priorSettlementId: true,
  settlement: {
    select: { ...settlement.select, evidenceFile: { select: { name: true } } },
  },
  reviews: {
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 10,
    select: {
      id: true,
      decision: true,
      reason: true,
      evidence: true,
      createdAt: true,
      createdBy: true,
      correctedInstructionId: true,
    },
  },
  instruction: { select: visibleInstruction },
  import: {
    select: {
      ...history,
      export: {
        select: {
          id: true,
          bankBatchId: true,
          version: { select: { institution: true } },
          bankBatch: { select: { batchId: true } },
        },
      },
    },
  },
} satisfies Prisma.PayrollBankResponseRowSelect

export async function listBankResponseRows(
  runId: string,
  exceptions: boolean,
  page: number,
  itemId?: string,
) {
  const where: Prisma.PayrollBankResponseRowWhereInput = {
    import: { export: { bankBatch: { batch: { calculation: { runId } } } } },
    ...(exceptions
      ? {
          OR: [
            { match: { not: "EXACT_MATCH" } },
            {
              classification: {
                notIn: ["SUCCESS", "PARTIAL_SUCCESS", "PENDING"],
              },
            },
          ],
        }
      : {
          OR: [
            { instructionId: { not: null } },
            { reviews: { some: { correctedInstructionId: { not: null } } } },
          ],
        }),
    ...(itemId && {
      AND: [
        {
          OR: [
            { instruction: { payoutItem: { payrollItemId: itemId } } },
            {
              reviews: {
                some: {
                  correctedInstruction: {
                    payoutItem: { payrollItemId: itemId },
                  },
                },
              },
            },
          ],
        },
      ],
    }),
  }
  const [rows, total] = await db().$transaction([
    db().payrollBankResponseRow.findMany({
      where,
      select: visibleResponse,
      orderBy: [{ import: { createdAt: "desc" } }, { id: "desc" }],
      take: 25,
      skip: (page - 1) * 25,
    }),
    db().payrollBankResponseRow.count({ where }),
  ])
  const corrections = await db().payrollBankResponseReview.findMany({
    where: {
      rowId: { in: rows.map((row) => row.id) },
      decision: { in: ["CORRECT_MATCH", "RETURN_REVALIDATED"] },
    },
    select: {
      rowId: true,
      decision: true,
      evidence: true,
      correctedInstruction: { select: visibleInstruction },
    },
  })
  const corrected = new Map(corrections.map((review) => [review.rowId, review]))
  return {
    total,
    rows: rows.map((row) => {
      const correction = corrected.get(row.id)
      const instruction = correction?.correctedInstruction ?? row.instruction
      const effectiveMatch = correction ? "MANUALLY_MATCHED" : row.match
      if (!instruction) return { ...row, effectiveMatch }
      let reserved: string | null = null
      try {
        reserved = bankInstructionBalance(
          instruction,
          instruction.settlements,
        ).reserved.toFixed(2)
      } catch {
        // Keep inconsistent records visible with a Finance review state.
      }
      const classification =
        correction &&
        row.classification === "SUCCESS" &&
        row.amount?.lt(instruction.amount)
          ? "PARTIAL_SUCCESS"
          : row.classification
      return {
        ...row,
        classification,
        effectiveMatch,
        priorSettlementId:
          correction?.decision === "RETURN_REVALIDATED"
            ? correction.evidence
            : row.priorSettlementId,
        instruction: { ...instruction, reserved },
      }
    }),
  }
}

export async function reviewBankResponse(
  auth: AuthContext,
  runId: string,
  rowId: string,
  body: unknown,
) {
  if (
    !isPlainObject(body) ||
    !["ACKNOWLEDGED", "REJECTED", "CORRECT_MATCH", "CLOSED_NO_TRANSFER"].some(
      (decision) => decision === body.decision,
    ) ||
    typeof body.reason !== "string" ||
    body.reason.trim().length < 3 ||
    body.reason.length > 500 ||
    typeof body.evidence !== "string" ||
    body.evidence.trim().length < 3 ||
    body.evidence.length > 500
  )
    fail(
      400,
      "Provide an investigation decision, reason and evidence reference",
    )
  const { decision, reason, evidence, correctedInstructionId } = body
  if (typeof decision !== "string") fail(400, "Invalid review decision")
  if (decision === "CORRECT_MATCH" && !isRecordId(correctedInstructionId))
    fail(400, "Provide the verified payment instruction reference")
  return db().$transaction(async (tx) => {
    const row = await tx.payrollBankResponseRow.findFirst({
      where: {
        id: rowId,
        import: {
          export: { bankBatch: { batch: { calculation: { runId } } } },
        },
      },
      select: {
        import: {
          select: {
            id: true,
            createdBy: true,
            export: {
              select: { bankBatchId: true, createdBy: true, ...exportsScope },
            },
          },
        },
      },
    })
    if (!row) fail(404, "Bank response row not found")
    const record = row.import.export
    await lockBankParent(tx, record.bankBatch.batchId)
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(848261, hashtext(lower(${record.version.institution})))`
    if (
      ["REJECTED", "CLOSED_NO_TRANSFER"].includes(decision) &&
      [
        row.import.createdBy,
        record.createdBy,
        record.bankBatch.preparedById,
      ].includes(auth.user.id)
    )
      fail(403, "An independent Finance reviewer must resolve bank evidence")
    const current = await tx.payrollBankResponseRow.findUniqueOrThrow({
      where: { id: rowId },
      select: {
        bankReference: true,
        instructionReference: true,
        amount: true,
        currency: true,
        match: true,
        classification: true,
        settlement,
        reviews: {
          where: {
            decision: {
              in: ["CORRECT_MATCH", "REJECTED", "CLOSED_NO_TRANSFER"],
            },
          },
          select: { decision: true },
        },
      },
    })
    if (decision === "REJECTED" && current.settlement)
      fail(
        409,
        "Use the existing linked reversal workflow for verified payments",
      )
    if (
      decision === "CLOSED_NO_TRANSFER" &&
      (current.match !== "EXACT_MATCH" ||
        !["FAILED", "REJECTED"].includes(current.classification) ||
        current.settlement ||
        current.reviews.length)
    )
      fail(
        409,
        "Only a matched bank failure or rejection can be closed as no transfer",
      )
    if (decision === "CORRECT_MATCH") {
      const target = record.bankBatch.instructions.find(
        (instruction) => instruction.id === correctedInstructionId,
      )
      if (
        !target ||
        current.match !== "UNMATCHED" ||
        current.instructionReference ||
        !current.bankReference ||
        current.classification !== "SUCCESS" ||
        !current.amount?.gt(0) ||
        current.amount.gt(target.amount) ||
        current.currency !== target.currency ||
        current.reviews.length ||
        !parseBankCsv(record.version.configuration).columns.some(
          (column) => column.field === "instructionReference",
        )
      )
        fail(
          409,
          "Only a valid unmatched success can be corrected to an instruction from the original export",
        )
      const conflicting = await tx.payrollBankResponseRow.count({
        where: {
          id: { not: rowId },
          reviews: { none: { decision: "REJECTED" } },
          import: {
            export: {
              version: {
                institution: {
                  equals: record.version.institution,
                  mode: "insensitive",
                },
              },
            },
          },
          OR: [
            {
              bankReference: current.bankReference,
              OR: [
                { match: "EXACT_MATCH" },
                { reviews: { some: { decision: "CORRECT_MATCH" } } },
              ],
            },
            {
              classification: { in: ["SUCCESS", "PARTIAL_SUCCESS"] },
              OR: [
                { instructionId: target.id, match: "EXACT_MATCH" },
                { reviews: { some: { correctedInstructionId: target.id } } },
              ],
            },
          ],
        },
      })
      if (conflicting)
        fail(
          409,
          "A bank reference or payment claim already exists for this instruction",
        )
    }
    const result = await tx.payrollBankResponseReview.create({
      data: {
        rowId,
        decision,
        reason: reason.trim(),
        evidence: evidence.trim(),
        createdBy: auth.user.id,
        ...(decision === "CORRECT_MATCH" &&
        typeof correctedInstructionId === "string"
          ? { correctedInstructionId }
          : {}),
      },
    })
    await auditResponse(
      tx,
      auth,
      record,
      record.bankBatchId,
      row.import.id,
      "DISBURSEMENT_RESPONSE_REVIEWED",
      rowId,
    )
    return result
  })
}

export async function requireBankResponseSettlement(
  tx: Prisma.TransactionClient,
  actorId: string,
  input: {
    rowId: string
    runId: string
    itemId: string
    instructionId: string
    amount: Prisma.Decimal
    reference: string
    paymentDate: Date
    reversalId: string | null
  },
) {
  const row = await tx.payrollBankResponseRow.findFirst({
    where: {
      id: input.rowId,
      OR: [
        {
          instructionId: input.instructionId,
          instruction: { payoutItem: { payrollItemId: input.itemId } },
        },
        {
          reviews: {
            some: {
              correctedInstructionId: input.instructionId,
              correctedInstruction: {
                payoutItem: { payrollItemId: input.itemId },
              },
            },
          },
        },
      ],
      import: {
        export: {
          bankBatch: { batch: { calculation: { runId: input.runId } } },
        },
      },
    },
    select: {
      match: true,
      classification: true,
      amount: true,
      currency: true,
      transactionDate: true,
      bankReference: true,
      priorSettlementId: true,
      settlement,
      reviews: {
        where: {
          decision: { in: ["REJECTED", "CORRECT_MATCH", "RETURN_REVALIDATED"] },
        },
        select: {
          decision: true,
          evidence: true,
          createdBy: true,
          correctedInstructionId: true,
        },
      },
      import: {
        select: {
          createdBy: true,
          export: {
            select: {
              createdBy: true,
              fileName: true,
              version: { select: { institution: true } },
            },
          },
        },
      },
    },
  })
  const correction = row?.reviews.find(
    (entry) => entry.correctedInstructionId === input.instructionId,
  )
  if (
    !row ||
    (row.match !== "EXACT_MATCH" && !correction) ||
    row.currency !== "PHP" ||
    !row.amount?.eq(input.amount) ||
    !row.transactionDate ||
    row.transactionDate.toISOString() !== input.paymentDate.toISOString() ||
    row.settlement ||
    row.reviews.some((entry) => entry.decision === "REJECTED")
  )
    fail(
      409,
      "Bank response is ineligible or differs from the payment being verified",
    )
  if (
    row.import.createdBy === actorId ||
    row.import.export.createdBy === actorId ||
    correction?.createdBy === actorId
  )
    fail(403, "An independent Finance reviewer must verify the bank response")
  const institution = row.import.export.version.institution
  const testOnly = row.import.export.fileName.startsWith("TEST-ONLY_")
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(848261, hashtext(lower(${institution})))`
  if (input.reversalId) {
    if (
      row.classification !== "RETURNED" ||
      (correction?.decision === "RETURN_REVALIDATED"
        ? correction.evidence
        : row.priorSettlementId) !== input.reversalId
    )
      fail(
        409,
        "Bank return does not match the verified settlement being reversed",
      )
    return testOnly
  }
  if (
    !success(row.classification) ||
    !row.bankReference ||
    row.bankReference !== input.reference
  )
    fail(
      409,
      "Bank response must report success and match the external transaction reference",
    )
  const conflict = await tx.payrollBankResponseRow.findFirst({
    where: {
      id: { not: input.rowId },
      OR: [
        { bankReference: row.bankReference, match: "CONFLICTING_REFERENCE" },
        {
          instructionId: input.instructionId,
          match: "CONFLICTING_REFERENCE",
        },
        {
          bankReference: { not: row.bankReference },
          classification: { in: ["SUCCESS", "PARTIAL_SUCCESS"] },
          OR: [
            {
              instructionId: input.instructionId,
              match: "EXACT_MATCH",
            },
            {
              reviews: {
                some: { correctedInstructionId: input.instructionId },
              },
            },
          ],
        },
      ],
      reviews: { none: { decision: "REJECTED" } },
      import: {
        export: {
          version: {
            institution: { equals: institution, mode: "insensitive" },
          },
        },
      },
    },
    select: { id: true },
  })
  if (conflict)
    fail(
      409,
      "Resolve the competing bank response evidence before Finance confirmation",
    )
  return testOnly
}
