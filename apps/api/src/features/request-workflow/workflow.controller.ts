import { fail } from "../../shared/http-error.js"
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
import {
  listClientInvoices,
  readIssuedInvoice,
} from "../billing/client-invoices.js"
import { readInvoiceDocument } from "../billing/invoice-document.js"
import { renderInvoicePdf } from "../billing/invoice-pdf.js"
import {
  invoicePaymentAcknowledgment,
  paymentAcknowledgment,
} from "../billing/payment-acknowledgment.js"
import {
  actOnXenditInvoice,
  invoiceXenditReturn,
} from "../billing/invoice-xendit.js"
import { xenditCheckoutConfig } from "./xendit-client.js"
import { processSandboxPayrollWebhook } from "../payroll/payroll-xendit-payout.js"

import {
  actOnInvoiceCheckout,
  clientInvoiceCheckouts,
  invoiceSimulatorEnabled,
} from "../billing/invoice-checkout.js"
import {
  checkXenditCheckout,
  processXenditWebhook,
  startXenditCheckout,
  xenditMessagesReturn,
} from "./workflow.xendit.js"

export const xenditWebhookRouter = Router()
xenditWebhookRouter.post(
  "/payroll-test",
  json({ limit: "128kb", inflate: false }),
  async (request, response) => {
    await processSandboxPayrollWebhook(
      request.body,
      request.get("x-callback-token"),
    )
    response.json({ received: true })
  },
)
xenditWebhookRouter.post(
  "/test",
  json({ limit: "128kb", inflate: false }),
  async (request, response) => {
    await processXenditWebhook(
      request.body,
      request.get("x-callback-token"),
      "test",
    )
    response.json({ received: true })
  },
)
xenditWebhookRouter.post(
  "/",
  json({ limit: "128kb", inflate: false }),
  async (request, response) => {
    await processXenditWebhook(request.body, request.get("x-callback-token"))
    response.json({ received: true })
  },
)
function parseReturnTarget(value: unknown): "web" | "mobile" {
  if (value === undefined || value === "web") return "web"
  if (value === "mobile") return "mobile"
  fail(400, "Invalid checkout return target")
}

xenditWebhookRouter.param("id", recordIdParam("Invalid record ID"))
xenditWebhookRouter.get("/invoice-return/:id", (request, response) => {
  response.redirect(
    303,
    invoiceXenditReturn(
      request.params.id,
      request.query.project,
      request.query.target === "mobile" ? "mobile" : "web",
    ),
  )
})
xenditWebhookRouter.get("/return/:id/:result", (request, response) => {
  response.redirect(
    303,
    xenditMessagesReturn(
      request.params.id,
      request.params.result,
      request.query.target === "mobile" ? "mobile" : "web",
    ),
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
requestWorkflowRouter.get(
  "/billing/invoices/:id/payments/:paymentId/acknowledgment",
  async (request, response) => {
    const user = request.auth!.user
    if (user.role !== "USER")
      return response
        .status(403)
        .json({ error: "Billing Logs are available to clients" })
    const pdf = await invoicePaymentAcknowledgment({
      paymentId: String(request.params.paymentId),
      invoiceId: String(request.params.id),
      clientId: user.id,
    })
    response.set({
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    })
    return response
      .attachment("payment-acknowledgment.pdf")
      .type("application/pdf")
      .send(Buffer.from(pdf))
  },
)
requestWorkflowRouter.get(
  "/billing/invoices/:id/payment-acknowledgment",
  async (request, response) => {
    const user = request.auth!.user
    if (user.role !== "USER")
      return response
        .status(403)
        .json({ error: "Billing Logs are available to clients" })
    const pdf = await paymentAcknowledgment({
      invoiceId: String(request.params.id),
      clientId: user.id,
    })
    response.set({
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    })
    return response
      .attachment("payment-acknowledgment.pdf")
      .type("application/pdf")
      .send(Buffer.from(pdf))
  },
)
requestWorkflowRouter.get(
  "/billing/invoices/:id{/:format}",
  async (request, response) => {
    const user = request.auth!.user
    if (user.role !== "USER")
      return response
        .status(403)
        .json({ error: "Billing Logs are available to clients" })
    if (request.params.format && request.params.format !== "pdf")
      return response.status(404).json({ error: "Invoice format not found" })
    response.set("Cache-Control", "private, no-store")
    if (request.params.format === "pdf") {
      const invoice = await readInvoiceDocument(
        String(request.params.id),
        user.id,
      )
      return response
        .attachment(invoice.invoiceNumber + ".pdf")
        .type("application/pdf")
        .send(Buffer.from(renderInvoicePdf(invoice)))
    }
    const invoice = await readIssuedInvoice(String(request.params.id), user.id)
    const cardPayable =
      invoice.currency === "PHP" &&
      !invoice.currencyOnHold &&
      !invoice.bookingClosed
    const config = cardPayable ? xenditCheckoutConfig(user.id) : null
    const checkoutEnabled =
      cardPayable && (Boolean(config) || invoiceSimulatorEnabled())
    return response.json({
      ...invoice,
      checkoutEnabled,
      checkoutMode: config
        ? config.isTest
          ? "xendit-test"
          : "xendit-live"
        : checkoutEnabled
          ? "local-simulator"
          : null,
      checkouts: checkoutEnabled
        ? await clientInvoiceCheckouts(invoice.id)
        : [],
    })
  },
)
requestWorkflowRouter.post(
  "/billing/invoices/:id/checkout",
  json({ limit: "2kb" }),
  async (request, response) => {
    const user = request.auth!.user
    if (user.role !== "USER")
      return response.status(403).json({ error: "Client access required" })
    const { action, reference, fromProjectMessages } = request.body ?? {}
    const returnTarget = parseReturnTarget(request.body?.returnTarget)
    const config = xenditCheckoutConfig(user.id)
    response.set("Cache-Control", "private, no-store")
    if (config) {
      if (action !== "start" && action !== "check")
        return response
          .status(400)
          .json({ error: "Invalid Xendit checkout action" })
      return response.json(
        await actOnXenditInvoice(
          String(request.params.id),
          user.id,
          action,
          config,
          fromProjectMessages === true,
          returnTarget,
        ),
      )
    }
    if (
      !["start", "succeed", "fail"].includes(action) ||
      (action !== "start" &&
        (typeof reference !== "string" || reference.length > 64))
    )
      return response
        .status(400)
        .json({ error: "Invalid sandbox checkout action" })
    return response.json(
      await actOnInvoiceCheckout(
        String(request.params.id),
        user.id,
        action,
        reference,
      ),
    )
  },
)
requestWorkflowRouter.get("/notifications", async (request, response) => {
  response.json(
    await listWorkflowNotifications(
      request.auth!.user.id,
      request.query.unread === "true",
      request.query.cursor,
      request.query.size,
    ),
  )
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
  json({ limit: "2kb" }),
  async (request, response) => {
    response.json(
      await startXenditCheckout(
        request.auth!.user.id,
        String(request.params.id),
        parseReturnTarget(request.body?.returnTarget),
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
