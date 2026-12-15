import { Router } from "express"
import { fail } from "../../shared/http-error.js"
import { isRecordId, isUuidV4, recordIdParam } from "../../shared/validation.js"
import { requireAdminPage } from "../auth/admin-page.middleware.js"
import { requirePermission } from "../auth/auth.middleware.js"
import { Permission } from "../auth/auth.permissions.js"
import {
  changeBankFormat,
  downloadBankFile,
  generateBankFile,
  listBankFileBatches,
  listBankFormats,
  previewBankFile,
  saveBankFormat,
} from "./payroll-bank-files.js"

export const bankFilesRouter = Router()
const read = requirePermission(Permission.PAYROLL_READ)
const manage = requirePermission(Permission.PAYROLL_MANAGE)
const formats = "/disbursements/bank-formats"
const batches = "/disbursements/:batchId/bank-batches"
const exports = batches + "/:bankBatchId/exports"

for (const parameter of ["profileId", "batchId", "bankBatchId"]) {
  bankFilesRouter.param(parameter, recordIdParam("Invalid bank file reference"))
}

bankFilesRouter.get(formats, read, async (_req, res) => {
  res.json(await listBankFormats())
})
bankFilesRouter.post(formats, manage, async (req, res) => {
  res.status(201).json(await saveBankFormat(req.auth!, req.body))
})
bankFilesRouter.post(
  formats + "/:profileId/versions",
  manage,
  async (req, res) => {
    res
      .status(201)
      .json(
        await saveBankFormat(req.auth!, req.body, String(req.params.profileId)),
      )
  },
)
bankFilesRouter.post(
  formats + "/:profileId/versions/:versionId/activate",
  manage,
  async (req, res) => {
    if (!isRecordId(req.params.versionId))
      fail(400, "Invalid version reference")
    res.json(
      await changeBankFormat(
        req.auth!,
        String(req.params.profileId),
        req.params.versionId,
      ),
    )
  },
)
bankFilesRouter.post(
  formats + "/:profileId/retire",
  manage,
  async (req, res) => {
    res.json(await changeBankFormat(req.auth!, String(req.params.profileId)))
  },
)
bankFilesRouter.get(batches, read, async (req, res) => {
  res.json(await listBankFileBatches(String(req.params.batchId)))
})
bankFilesRouter.post(exports + "/preview", manage, async (req, res) => {
  res.json(
    await previewBankFile(
      String(req.params.batchId),
      String(req.params.bankBatchId),
      req.body,
    ),
  )
})
bankFilesRouter.post(exports, manage, async (req, res) => {
  const result = await generateBankFile(
    req.auth!,
    String(req.params.batchId),
    String(req.params.bankBatchId),
    req.body,
  )
  if ("review" in result) {
    const review = result.review!
    const invalid = review.results.find((row) => row.issues.length)
    res.status(422).json({
      error: invalid
        ? `${invalid.masked}: ${invalid.issues.join(". ")}`
        : "The batch has no payment instructions",
      review,
    })
    return
  }
  res.status(result.replayed ? 200 : 201).json(result.export)
})
bankFilesRouter.get(
  exports + "/:exportId/download",
  manage,
  requireAdminPage("payroll-disbursements", "edit"),
  async (req, res) => {
    if (!isUuidV4(req.params.exportId)) fail(400, "Invalid export reference")
    const file = await downloadBankFile(
      String(req.params.batchId),
      String(req.params.bankBatchId),
      req.params.exportId,
    )
    res
      .set("Cache-Control", "private, no-store")
      .set("X-Content-Type-Options", "nosniff")
      .attachment(file.fileName)
      .type(file.mimeType)
      .send(file.bytes)
  },
)
