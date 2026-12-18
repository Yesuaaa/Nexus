import { createHash, randomUUID } from "node:crypto"
import { Prisma } from "../../generated/prisma/client.js"
import { getPrisma } from "../../lib/db.js"
import { manilaCalendarDay } from "../../shared/calendar-date.js"
import { fail } from "../../shared/http-error.js"
import { createManagementOperation } from "../../shared/management-history.js"
import { isPlainObject, isRecordId, isUuidV4 } from "../../shared/validation.js"
import type { AuthContext } from "../auth/auth.middleware.js"
import { writeWorkforceManagementChange } from "../employees/workforce-management-history.js"
import { lockBankParent } from "./payroll-bank-allocations.js"
import {
  isBankCsvValue,
  parseBankCsv,
  renderBankCsv,
} from "./payroll-bank-csv.js"
import {
  decryptPayrollDestination,
  encryptPayrollDestination,
  requirePayrollDestinationEncryption,
} from "./payroll-destination-encryption.js"
import { bankInstructionBalance } from "./payroll-payment-allocation.js"

const database = () => getPrisma()!
const mimeType = "text/csv; charset=utf-8"
const historySelect = {
  id: true,
  bankBatchId: true,
  fileName: true,
  size: true,
  checksum: true,
  instructionCount: true,
  total: true,
  currency: true,
  createdBy: true,
  createdAt: true,
  version: {
    select: {
      id: true,
      profileId: true,
      version: true,
      institution: true,
      name: true,
    },
  },
} satisfies Prisma.PayrollBankFileExportSelect

export function listBankFormats() {
  return database().payrollBankFormatProfile.findMany({
    orderBy: { createdAt: "desc" },
    include: { versions: { orderBy: { version: "desc" } } },
  })
}

async function lockBankFormat(tx: Prisma.TransactionClient, profileId: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(848260, hashtext(${profileId}))`
  const profile = await tx.payrollBankFormatProfile.findUnique({
    where: { id: profileId },
  })
  if (!profile) fail(404, "Bank format profile not found")
  if (profile.retiredAt) fail(409, "Bank format profile is retired")
}

export async function saveBankFormat(
  auth: AuthContext,
  body: unknown,
  profileId?: string,
) {
  if (
    !isPlainObject(body) ||
    typeof body.institution !== "string" ||
    !body.institution.trim() ||
    body.institution.length > 100 ||
    typeof body.name !== "string" ||
    !body.name.trim() ||
    body.name.length > 100 ||
    typeof body.description !== "string" ||
    body.description.length > 500 ||
    typeof body.currency !== "string" ||
    !/^[A-Z]{3}$/.test(body.currency)
  )
    fail(
      400,
      "Enter an institution, profile name, description and three-letter currency",
    )
  const draft = {
    institution: body.institution.trim(),
    name: body.name.trim(),
    description: body.description.trim(),
    currency: body.currency,
    configuration: parseBankCsv(body.configuration),
    createdBy: auth.user.id,
  }
  return database().$transaction(async (tx) => {
    if (profileId) await lockBankFormat(tx, profileId)
    const id =
      profileId ??
      (
        await tx.payrollBankFormatProfile.create({
          data: { createdBy: auth.user.id },
        })
      ).id
    const latest = await tx.payrollBankFormatVersion.findFirst({
      where: { profileId: id },
      orderBy: { version: "desc" },
      select: { version: true },
    })
    return tx.payrollBankFormatVersion.create({
      data: { ...draft, profileId: id, version: (latest?.version ?? 0) + 1 },
    })
  })
}

export async function changeBankFormat(
  auth: AuthContext,
  profileId: string,
  versionId?: string,
) {
  return database().$transaction(async (tx) => {
    await lockBankFormat(tx, profileId)
    if (!versionId) {
      await tx.payrollBankFormatVersion.updateMany({
        where: { profileId, active: true },
        data: { active: false },
      })
      return tx.payrollBankFormatProfile.update({
        where: { id: profileId },
        data: { retiredAt: new Date(), retiredBy: auth.user.id },
      })
    }
    const version = await tx.payrollBankFormatVersion.findFirst({
      where: { id: versionId, profileId },
    })
    if (!version) fail(404, "Bank format version not found")
    if (version.active) return version
    if (version.activatedAt)
      fail(409, "Create a draft to activate a previous configuration")
    await tx.payrollBankFormatVersion.updateMany({
      where: { profileId, active: true },
      data: { active: false },
    })
    return tx.payrollBankFormatVersion.update({
      where: { id: versionId },
      data: {
        active: true,
        activatedAt: new Date(),
        activatedBy: auth.user.id,
      },
    })
  })
}

export async function listBankFileBatches(batchId: string) {
  return database().payrollBankTransferBatch.findMany({
    where: { batchId },
    orderBy: { preparedAt: "desc" },
    select: {
      id: true,
      preparedAt: true,
      preparedById: true,
      _count: { select: { instructions: true } },
      exports: {
        select: historySelect,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      },
    },
  })
}

function readSelection(body: unknown) {
  if (!isPlainObject(body) || !isRecordId(body.versionId))
    fail(400, "Select a bank format version")
  return body.versionId
}

export function readCipher(value: unknown) {
  if (!isPlainObject(value)) return
  const version = value.version ?? value.keyVersion
  const { ciphertext, nonce, tag } = value
  if (
    version !== 1 ||
    typeof ciphertext !== "string" ||
    !ciphertext ||
    typeof nonce !== "string" ||
    Buffer.from(nonce, "base64").length !== 12 ||
    typeof tag !== "string" ||
    Buffer.from(tag, "base64").length !== 16
  )
    return
  return { version, ciphertext, nonce, tag }
}

async function inspectBankFile(
  tx: Prisma.TransactionClient,
  bankBatchId: string,
  batchId: string,
  versionId: string,
  generate: boolean,
) {
  const batch = await tx.payrollBankTransferBatch.findFirst({
    where: { id: bankBatchId, batchId },
    select: {
      preparedAt: true,
      batch: {
        select: {
          calculation: { select: { run: { select: { reference: true } } } },
        },
      },
      instructions: {
        orderBy: { id: "asc" },
        include: {
          settlements: {
            select: {
              id: true,
              reversesId: true,
              amount: true,
              bankInstructionId: true,
            },
          },
          payoutItem: {
            select: {
              payrollItem: { select: { employeeNumberSnapshot: true } },
            },
          },
        },
      },
      _count: { select: { exports: true } },
    },
  })
  if (!batch) fail(404, "Prepared bank transfer batch not found")
  if (
    await tx.payrollBankResponseImport.findFirst({
      where: { export: { bankBatchId } },
      select: { id: true },
    })
  )
    fail(
      409,
      "This bank batch has response evidence. Review it in Reconciliation before preparing another payment",
    )
  const active = await tx.payrollBankFormatVersion.findFirst({
    where: { id: versionId, active: true, profile: { retiredAt: null } },
  })
  if (!active) fail(409, "Select a currently active bank format version")
  const config = parseBankCsv(active.configuration)
  const reference = batch.batch.calculation.run.reference || batchId
  const date = manilaCalendarDay(batch.preparedAt).toISOString().slice(0, 10)
  const [year, month, day] = date.split("-")
  requirePayrollDestinationEncryption()
  const rows: string[][] = []
  let syntheticCount = 0
  const results = batch.instructions.map((instruction) => {
    const issues: string[] = []
    const snapshot = isPlainObject(instruction.destinationSnapshot)
      ? instruction.destinationSnapshot
      : {}
    const cipher = readCipher(snapshot)
    const masked =
      typeof snapshot.masked === "string" &&
      /^[^0-9]*\d{4}$/.test(snapshot.masked)
        ? "•••• " + snapshot.masked.slice(-4)
        : "••••"
    if (!cipher) issues.push("Invalid encrypted account snapshot")
    if (instruction.currency !== active.currency)
      issues.push("Instruction currency differs from profile currency")
    if (!instruction.amount.gt(0) || instruction.amount.decimalPlaces() > 2)
      issues.push("Amount must be positive with at most two decimal places")
    const balance = bankInstructionBalance(instruction, instruction.settlements)
    if (balance.reversed)
      issues.push(
        "Resolve the returned bank instruction before preparing another payment",
      )
    else if (!balance.reserved.eq(instruction.amount))
      issues.push("Original amount is no longer fully reserved")
    let account = ""
    if (cipher) {
      try {
        account = decryptPayrollDestination(
          cipher,
          instruction.employeeId,
          instruction.destinationId,
        )
        if (snapshot.environment === "XENDIT_TEST") {
          syntheticCount++
          const suffix = /^TEST-BPI-(\d{4})$/.exec(account)?.[1]
          if (
            ["development", "test"].includes(process.env.NODE_ENV ?? "") &&
            snapshot.channel === "PH_BPI" &&
            suffix
          ) {
            account = "000000" + suffix
          } else {
            issues.push(
              "Synthetic bank account is only supported for local test exports",
            )
            account = ""
          }
        } else if (!/^\d+$/.test(account)) {
          issues.push("Account number must contain digits")
        }
      } catch {
        issues.push("Account snapshot could not be decrypted")
      }
    }
    const values = {
      accountNumber: account,
      accountHolder:
        typeof snapshot.holderName === "string" ? snapshot.holderName : "",
      amount:
        config.amountFormat === "MINOR_UNITS"
          ? instruction.amount.mul(100).toFixed(0)
          : instruction.amount.toFixed(2),
      currency: instruction.currency,
      instructionReference: instruction.id,
      batchReference: reference,
      preparedDate:
        config.dateFormat === "YYYYMMDD"
          ? year + month + day
          : config.dateFormat === "DD/MM/YYYY"
            ? [day, month, year].join("/")
            : date,
      employeeReference:
        instruction.payoutItem.payrollItem.employeeNumberSnapshot ?? "",
    }
    const cells = config.columns.map((column, index) => {
      const value =
        column.field === "static" ? (column.value ?? "") : values[column.field]
      if (account || column.field !== "accountNumber") {
        if (column.required && !value.trim())
          issues.push(`Column ${index + 1} (${column.field}) is required`)
        if (column.maxLength && [...value].length > column.maxLength)
          issues.push(
            `Column ${index + 1} (${column.field}) exceeds its length limit`,
          )
        if (!isBankCsvValue(value))
          issues.push(
            `Column ${index + 1} (${column.field}) contains unsupported characters`,
          )
      }
      return value
    })
    if (generate) rows.push(cells)
    return {
      id: instruction.id,
      amount: instruction.amount.toFixed(2),
      masked,
      issues,
      cells: cells.map((value, index) => {
        const field = config.columns[index]?.field
        return field === "accountNumber"
          ? masked
          : field === "accountHolder"
            ? "••••"
            : value
      }),
    }
  })
  if (syntheticCount && syntheticCount !== results.length) {
    for (const row of results)
      row.issues.push(
        "Prepare separate files for synthetic and real bank accounts",
      )
  }
  return {
    config,
    rows,
    synthetic: syntheticCount > 0,
    active,
    reference,
    review: {
      institution: active.institution,
      name: active.name,
      version: active.version,
      currency: batch.instructions[0]?.currency ?? active.currency,
      count: results.length,
      exports: batch._count.exports,
      total: batch.instructions
        .reduce((total, row) => total.plus(row.amount), new Prisma.Decimal(0))
        .toFixed(2),
      valid: results.length > 0 && results.every((row) => !row.issues.length),
      columns: config.columns.map(({ header, field }) => header || field),
      results,
    },
  }
}

export async function previewBankFile(
  batchId: string,
  bankBatchId: string,
  body: unknown,
) {
  const versionId = readSelection(body)
  return database().$transaction(async (tx) => {
    const parent = await lockBankParent(tx, batchId)
    if (parent.status !== "BLOCKED")
      fail(409, "Bank transfer batch is no longer eligible for export")
    return (await inspectBankFile(tx, bankBatchId, batchId, versionId, false))
      .review
  })
}

export async function generateBankFile(
  auth: AuthContext,
  batchId: string,
  bankBatchId: string,
  body: unknown,
) {
  const versionId = readSelection(body)
  if (!isPlainObject(body) || !isUuidV4(body.requestId))
    fail(400, "Provide a valid export request ID")
  const requestId = body.requestId.toLowerCase()
  return database().$transaction(
    async (tx) => {
      const parent = await lockBankParent(tx, batchId)
      if (
        !(await tx.payrollBankTransferBatch.count({
          where: { id: bankBatchId, batchId },
        }))
      )
        fail(404, "Prepared bank transfer batch not found")
      const replay = await tx.payrollBankFileExport.findUnique({
        where: { bankBatchId_requestId: { bankBatchId, requestId } },
        select: historySelect,
      })
      if (replay) {
        if (
          replay.version.id !== versionId ||
          replay.createdBy !== auth.user.id
        )
          fail(409, "This export request ID was already used")
        return { replayed: true, export: replay }
      }
      if (parent.status !== "BLOCKED")
        fail(409, "Bank transfer batch is no longer eligible for export")
      const version = await tx.payrollBankFormatVersion.findUnique({
        where: { id: versionId },
        select: { profileId: true },
      })
      if (!version) fail(404, "Bank format version not found")
      await lockBankFormat(tx, version.profileId)
      const { review, config, rows, reference, synthetic } =
        await inspectBankFile(tx, bankBatchId, batchId, versionId, true)
      if (!review.valid) return { review }
      if (review.exports && body.confirmReexport !== true)
        fail(409, "Confirm the batch re-export")
      const bytes = renderBankCsv(config, rows)
      const id = randomUUID()
      const slug = (value: string) =>
        value
          .toLowerCase()
          .replace(/[^a-z0-9-]+/g, "-")
          .slice(0, 50) || "bank"
      const fileName =
        [
          ...(synthetic ? ["TEST-ONLY"] : []),
          slug(version.profileId),
          slug(reference),
          manilaCalendarDay().toISOString().slice(0, 10),
          id,
        ].join("_") + ".csv"
      const result = await tx.payrollBankFileExport.create({
        data: {
          id,
          bankBatchId,
          versionId,
          requestId,
          fileName,
          mimeType,
          size: bytes.length,
          checksum: createHash("sha256").update(bytes).digest("hex"),
          instructionCount: review.count,
          total: review.total,
          currency: review.currency,
          createdBy: auth.user.id,
          artifact: encryptPayrollDestination(
            bytes.toString("base64"),
            "bank-file-export",
            id,
          ),
        },
        select: historySelect,
      })
      await writeWorkforceManagementChange(
        tx,
        createManagementOperation(auth),
        {
          action: "PAYROLL_DOCUMENT_ACTIVITY",
          subjectType: "PAYROLL_RUN",
          subjectId: parent.calculation.runId,
          origin: "PAYROLL_MANAGEMENT",
          changedFields: [],
          changes: {
            activity: "DISBURSEMENT_FILE_EXPORTED",
            batchId,
            bankBatchId,
            calculationId: parent.calculationId,
            exportId: id,
            formatVersionId: versionId,
          },
        },
      )
      return { replayed: false, export: result }
    },
    { timeout: 20_000 },
  )
}

export async function downloadBankFile(
  batchId: string,
  bankBatchId: string,
  exportId: string,
) {
  const file = await database().payrollBankFileExport.findFirst({
    where: { id: exportId, bankBatchId, bankBatch: { batchId } },
    select: {
      id: true,
      fileName: true,
      mimeType: true,
      size: true,
      checksum: true,
      artifact: true,
    },
  })
  if (!file) fail(404, "Bank file export not found")
  const cipher = readCipher(file.artifact)
  if (!cipher) fail(409, "Stored bank file failed integrity verification")
  let bytes: Buffer
  try {
    bytes = Buffer.from(
      decryptPayrollDestination(cipher, "bank-file-export", file.id),
      "base64",
    )
  } catch {
    fail(409, "Stored bank file failed integrity verification")
  }
  if (
    bytes.length !== file.size ||
    createHash("sha256").update(bytes).digest("hex") !== file.checksum
  )
    fail(409, "Stored bank file failed integrity verification")
  return { fileName: file.fileName, mimeType: file.mimeType, bytes }
}
