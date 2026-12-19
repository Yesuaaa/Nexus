import express, { Router } from "express"
import { fail } from "../../shared/http-error.js"
import { isRecordId, isUuidV4, recordIdParam } from "../../shared/validation.js"
import { requireAdminPage } from "../auth/admin-page.middleware.js"
import { requirePermission } from "../auth/auth.middleware.js"
import { Permission } from "../auth/auth.permissions.js"
import { bankResponseLimit } from "./payroll-bank-response-csv.js"
import {
  downloadBankResponse,
  downloadReconciliationResponse,
  listBankResponseImports,
  listBankResponseRows,
  listResponseFormats,
  reviewBankResponse,
  saveResponseFormat,
  submitBankResponse,
} from "./payroll-bank-responses.js"

export const bankResponsesRouter = Router()
const read = requirePermission(Permission.PAYROLL_READ)
const manage = requirePermission(Permission.PAYROLL_MANAGE)
const formats = "/disbursements/bank-formats/:profileId/response-formats"
const responses =
  "/disbursements/:batchId/bank-batches/:bankBatchId/exports/:exportId/responses"
const reconciliation = "/runs/:runId/reconciliation/bank-responses"
const noStore = "private, no-store"

for (const param of ["profileId", "batchId", "bankBatchId", "runId", "rowId"]) {
  bankResponsesRouter.param(
    param,
    recordIdParam("Invalid bank response reference"),
  )
}

bankResponsesRouter.get(formats, read, async (req, res) => {
  res
    .set("Cache-Control", noStore)
    .json(await listResponseFormats(String(req.params.profileId)))
})
bankResponsesRouter.post(formats, manage, async (req, res) => {
  res
    .status(201)
    .set("Cache-Control", noStore)
    .json(
      await saveResponseFormat(
        req.auth!,
        String(req.params.profileId),
        req.body,
      ),
    )
})
bankResponsesRouter.get(responses, read, async (req, res) => {
  if (!isUuidV4(req.params.exportId))
    fail(400, "Invalid payroll export reference")
  res
    .set("Cache-Control", noStore)
    .json(
      await listBankResponseImports(
        String(req.params.batchId),
        String(req.params.bankBatchId),
        req.params.exportId,
      ),
    )
})

for (const preview of [true, false]) {
  bankResponsesRouter.post(
    responses + (preview ? "/preview" : ""),
    manage,
    express.raw({
      type: ["text/csv", "application/csv", "application/octet-stream"],
      limit: bankResponseLimit,
      inflate: false,
    }),
    async (req, res) => {
      const exportId = req.params.exportId
      const formatId = req.get("X-Bank-Response-Format")
      const fileName = req.get("X-Bank-Response-Filename")
      if (!isUuidV4(exportId) || !isRecordId(formatId))
        fail(400, "Select an export and response format version")
      if (
        !Buffer.isBuffer(req.body) ||
        !fileName ||
        !/^[A-Za-z0-9][A-Za-z0-9_. -]{0,120}\.csv$/i.test(fileName)
      )
        fail(415, "Upload a CSV with a valid filename and content type")
      const result = await submitBankResponse(
        req.auth!,
        {
          batchId: String(req.params.batchId),
          bankBatchId: String(req.params.bankBatchId),
          exportId,
          formatId,
        },
        fileName,
        req.body,
        preview,
        req.get("X-Bank-Response-Checksum"),
        req.get("X-Bank-Response-Classification"),
      )
      res
        .status(!preview && "replay" in result && !result.replay ? 201 : 200)
        .set("Cache-Control", noStore)
        .json(result)
    },
  )
}

bankResponsesRouter.get(
  responses + "/:importId/download",
  manage,
  requireAdminPage("payroll-disbursements", "edit"),
  async (req, res) => {
    const { exportId, importId } = req.params
    if (!isUuidV4(exportId) || !isUuidV4(importId))
      fail(400, "Invalid import download reference")
    const file = await downloadBankResponse(
      String(req.params.batchId),
      String(req.params.bankBatchId),
      exportId,
      importId,
    )
    res
      .set("Cache-Control", noStore)
      .set("X-Content-Type-Options", "nosniff")
      .attachment(file.fileName)
      .type("application/octet-stream")
      .send(file.bytes)
  },
)
bankResponsesRouter.get(reconciliation, read, async (req, res) => {
  const page = Number(req.query.page ?? 1)
  const itemId = req.query.itemId
  if (
    !Number.isInteger(page) ||
    page < 1 ||
    page > 10000 ||
    (itemId !== undefined && !isRecordId(itemId))
  )
    fail(400, "Invalid bank response filters")
  res
    .set("Cache-Control", noStore)
    .json(
      await listBankResponseRows(
        String(req.params.runId),
        req.query.exceptions === "true",
        page,
        typeof itemId === "string" ? itemId : undefined,
      ),
    )
})
bankResponsesRouter.post(
  reconciliation + "/:rowId/review",
  manage,
  async (req, res) => {
    res
      .status(201)
      .set("Cache-Control", noStore)
      .json(
        await reviewBankResponse(
          req.auth!,
          String(req.params.runId),
          String(req.params.rowId),
          req.body,
        ),
      )
  },
)
bankResponsesRouter.get(
  reconciliation + "/:rowId/download",
  manage,
  requireAdminPage("payroll-reconciliation", "edit"),
  async (req, res) => {
    const file = await downloadReconciliationResponse(
      String(req.params.runId),
      String(req.params.rowId),
    )
    res
      .set("Cache-Control", noStore)
      .set("X-Content-Type-Options", "nosniff")
      .attachment(file.fileName)
      .type("application/octet-stream")
      .send(file.bytes)
  },
)
