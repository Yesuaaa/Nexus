import { parsePage } from "../../shared/query/pagination.js"
import { listClientOutstandingActions } from "./workflow.client-actions.js"
import { json, Router } from "express"
import { recordIdParam } from "../../shared/validation.js"
import { requireAuth } from "../auth/auth.middleware.js"
import { uploadWorkflowFile, downloadWorkflowFile } from "./workflow.files.js"
import {
  listWorkflowApprovals,
  listWorkflowNotifications,
  readAllWorkflowNotifications,
  readWorkflowNotification,
} from "./workflow.notifications.js"
import { actOnWorkflow } from "./workflow.service.js"
import { getWorkflow } from "./workflow.snapshot.js"
import { listClientBillingPayments } from "./workflow.billing.js"
import { listClientInvoices } from "../billing/client-invoices.js"
import {
  checkXenditCheckout,
  processXenditWebhook,
  startXenditCheckout,
  xenditMessagesReturn,
} from "./workflow.xendit.js"

export const xenditWebhookRouter = Router()
xenditWebhookRouter.post(
  "/",
  json({ limit: "128kb", inflate: false }),
  async (request, response) => {
    await processXenditWebhook(request.body, request.get("x-callback-token"))
    response.json({ received: true })
  },
)
xenditWebhookRouter.param("id", recordIdParam("Invalid record ID"))
xenditWebhookRouter.get("/return/:id/:result", (request, response) => {
  response.redirect(
    303,
    xenditMessagesReturn(request.params.id, request.params.result),
  )
})

export const requestWorkflowRouter = Router()
requestWorkflowRouter.use(requireAuth)
requestWorkflowRouter.get("/outstanding-actions", async (request, response) => {
  const user = request.auth!.user
  if (user.role !== "USER") {
    response.status(403).json({ error: "Client access required" })
    return
  }
  const page = parsePage(request.query.page)
  if (page === null) {
    response.status(400).json({ error: "Invalid page" })
    return
  }
  response.json(await listClientOutstandingActions(user.id, page))
})
requestWorkflowRouter.get("/billing", async (request, response) => {
  if (request.auth!.user.role !== "USER")
    return response
      .status(403)
      .json({ error: "Billing Logs are available to clients" })
  response.json(await listClientBillingPayments(request.auth!.user.id))
})
requestWorkflowRouter.get("/billing/invoices", async (request, response) => {
  if (request.auth!.user.role !== "USER")
    return response
      .status(403)
      .json({ error: "Billing Logs are available to clients" })
  response.set("Cache-Control", "private, no-store")
  return response.json(await listClientInvoices(request.auth!.user.id))
})
requestWorkflowRouter.get("/notifications", async (request, response) => {
  response.json(await listWorkflowNotifications(request.auth!.user.id))
})
requestWorkflowRouter.patch(
  "/notifications/read-all",
  async (request, response) => {
    response.json(await readAllWorkflowNotifications(request.auth!.user.id))
  },
)
requestWorkflowRouter.patch(
  "/notifications/:id/read",
  async (request, response) => {
    response.json(
      await readWorkflowNotification(
        request.auth!.user.id,
        String(request.params.id),
      ),
    )
  },
)
requestWorkflowRouter.get("/approvals", async (request, response) => {
  response.json(await listWorkflowApprovals(request.auth!.user.id))
})
for (const param of ["id", "fileId"])
  requestWorkflowRouter.param(param, recordIdParam("Invalid record ID"))
requestWorkflowRouter.get("/:id", async (request, response) => {
  response.json(
    await getWorkflow(request.auth!.user.id, String(request.params.id)),
  )
})
requestWorkflowRouter.post(
  "/:id/xendit/checkout",
  async (request, response) => {
    response.json(
      await startXenditCheckout(
        request.auth!.user.id,
        String(request.params.id),
      ),
    )
  },
)
requestWorkflowRouter.post("/:id/xendit/check", async (request, response) => {
  response.json(
    await checkXenditCheckout(request.auth!.user.id, String(request.params.id)),
  )
})
requestWorkflowRouter.post(
  "/:id/actions",
  json({ limit: "64kb" }),
  async (request, response) => {
    response.json(
      await actOnWorkflow(
        request.auth!.user.id,
        String(request.params.id),
        request.body,
      ),
    )
  },
)
requestWorkflowRouter.post(
  "/:id/files",
  json({ limit: "7mb" }),
  async (request, response) => {
    response.status(201).json({
      file: await uploadWorkflowFile(
        request.auth!.user.id,
        String(request.params.id),
        request.body,
      ),
    })
  },
)
requestWorkflowRouter.get("/:id/files/:fileId", async (request, response) => {
  const file = await downloadWorkflowFile(
    request.auth!.user.id,
    String(request.params.id),
    String(request.params.fileId),
  )
  response.set({
    "Content-Type": file.mimeType,
    "Content-Disposition": `attachment; filename="download${file.mimeType === "application/pdf" ? ".pdf" : file.mimeType === "text/plain" ? ".txt" : file.mimeType === "image/png" ? ".png" : ".jpg"}"; filename*=UTF-8''${encodeURIComponent(file.name).replace(/['()]/g, (character) => `%${character.charCodeAt(0).toString(16)}`)}`,
    "Content-Length": String(file.size),
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "sandbox; default-src 'none'",
  })
  response.send(Buffer.from(file.data))
})
