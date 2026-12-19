import {
  publicServicesRouter,
  serviceInquiriesRouter,
} from "./features/public-services/public-services.controller.js"
import cors from "cors"
import { serviceLogContext } from "./features/service-operation-logs/log-context.js"
import { serviceLogsRouter } from "./features/service-operation-logs/log-controller.js"
import { projectLogsRouter } from "./features/project-management-logs/controller.js"
import { peopleHrLogsRouter } from "./features/people-hr-logs/controller.js"
import { workforceComplianceLogsRouter } from "./features/workforce-compliance-logs/controller.js"
import { trustedProxyAddresses } from "./features/auth/session-location.js"
import {
  requireAuth,
  requirePermission,
} from "./features/auth/auth.middleware.js"
import {
  BillingCapability,
  hasBillingCapability,
} from "./features/auth/auth.capabilities.js"
import { Permission } from "./features/auth/auth.permissions.js"
import { authRateLimit } from "./features/auth/auth.limiter.js"
import express from "express"
import { localServiceImageDirectory } from "./features/services/service-image-storage.js"
import { authRouter } from "./features/auth/auth.controller.js"
import { departmentsRouter } from "./features/departments/departments.controller.js"
import { employeesRouter } from "./features/employees/employees.controller.js"
import { staffPayrollRouter } from "./features/payroll/payroll-documents.controller.js"
import { payrollRouter } from "./features/payroll/payroll.controller.js"
import { billingRouter } from "./features/billing/billing.controller.js"
import {
  createHealthRouter,
  requireReadyDatabase,
  requirePayrollSchema,
} from "./features/health/health.controller.js"
import { usersRouter } from "./features/users/users.controller.js"
import { servicesRouter } from "./features/services/services.controller.js"
import { clientsRouter } from "./features/clients/clients.controller.js"
import { clientServicesRouter } from "./features/client-services/client-services.controller.js"
import { serviceRequestsRouter } from "./features/service-requests/service-requests.controller.js"
import { requestInboxRouter } from "./features/request-inbox/request-inbox.controller.js"
import { createRequestConversationsRouter } from "./features/request-conversations/request-conversations.controller.js"
import { internalConversationsRouter } from "./features/internal-conversations/internal-conversations.controller.js"
import { createInquiryConversationsRouter } from "./features/inquiry-conversations/inquiry-conversations.controller.js"
import type { ConversationRealtime } from "./features/request-conversations/request-conversations.realtime.js"
import {
  requestWorkflowRouter,
  xenditWebhookRouter,
} from "./features/request-workflow/workflow.controller.js"
import { projectsRouter } from "./features/projects/projects.controller.js"
import {
  projectShowcaseRouter,
  publicProjectShowcaseRouter,
} from "./features/project-showcase/project-showcase.controller.js"
import { projectWorkspaceRouter } from "./features/project-workspace/project-workspace.controller.js"
import { projectManagementRouter } from "./features/admin-project-management/project-management.controller.js"
import { createProjectConversationsRouter } from "./features/project-conversations/project-conversations.controller.js"
import { devErrorInterceptor, handleError } from "./shared/error-handler.js"

import { workloadRouter } from "./features/workload/workload.controller.js"
import { createAttendanceRouter } from "./features/attendance/routes.js"
import { createLeaveRouter } from "./features/leave/routes.js"
import { modulesRouter } from "./features/modules/modules.controller.js"
import { administrativeProjectsRouter } from "./features/projects/administrative-projects.js"
import { administrativeRequestsRouter } from "./features/request-inbox/administrative-requests.js"
import { administrativeWorkloadRouter } from "./features/workload/administrative-workload.controller.js"
import { administrativeConversationsRouter } from "./features/request-conversations/administrative-conversations.controller.js"
import { assistantRouter } from "./features/assistant/assistant.controller.js"

export function createApp(
  options: {
    conversationRealtime?: ConversationRealtime
    attendanceClock?: () => Date
    isShuttingDown?: () => boolean
    requireReadyDatabase?: boolean
  } = {},
) {
  const app = express()
  app.set("trust proxy", trustedProxyAddresses(process.env.TRUST_PROXY))
  app.disable("x-powered-by")
  app.use(securityHeaders)
  app.use(cors({ origin: process.env.WEB_ORIGIN || "http://localhost:5173" }))
  app.use(
    "/api/service-images",
    express.static(localServiceImageDirectory, {
      fallthrough: false,
      dotfiles: "deny",
      index: false,
    }),
  )
  app.use("/api", noStore)
  app.use("/api", createHealthRouter(options.isShuttingDown))
  if (options.requireReadyDatabase) {
    app.use(
      "/api",
      requireReadyDatabase(options.isShuttingDown ?? (() => false)),
    )
    app.use(
      [
        "/api/payroll",
        "/api/staff/my-payroll",
        "/api/billing/overview/payroll-summary",
        "/api/billing/reports/payroll",
        "/api/billing/reports/cash-planning",
        "/api/webhooks/xendit/payroll-test",
      ],
      requirePayrollSchema,
    )
  }
  app.use(devErrorInterceptor)
  app.use("/api/webhooks/xendit", xenditWebhookRouter)
  app.use("/api/public/projects", publicProjectShowcaseRouter)
  app.use("/api/project-showcase", projectShowcaseRouter)
  app.use("/api/public", publicServicesRouter)
  app.use("/api/service-inquiries", serviceInquiriesRouter)
  app.use(serviceLogContext)
  app.use("/api/service-operation-logs", serviceLogsRouter)
  app.use("/api/project-management-logs", projectLogsRouter)
  app.use("/api/people-hr-logs", peopleHrLogsRouter)
  app.use("/api/workforce-compliance-logs", workforceComplianceLogsRouter)
  app.use("/api/services", servicesRouter)
  app.use(
    "/api/service-requests",
    express.json({ limit: "64kb" }),
    serviceRequestsRouter,
  )
  app.use("/api/client", express.json({ limit: "64kb" }), clientServicesRouter)
  // Chat history exceeds the default 16kb body limit.
  app.use("/api/assistant", express.json({ limit: "128kb" }), assistantRouter)
  app.use("/api/request-workflows", requestWorkflowRouter)
  app.use(
    "/api/auth/profile/images",
    requireAuth,
    authRateLimit(20),
    express.json({ limit: "3mb" }),
  )
  app.use(
    "/api/auth/profile/specialist",
    requireAuth,
    express.json({ limit: "128kb" }),
  )
  // A 6,000-character brief can exceed 16kb in scripts such as Thai or Hindi.
  app.use("/api/projects/:id/brief", express.json({ limit: "64kb" }))
  app.use((request, response, next) => {
    const path = request.originalUrl
    if (
      (/^\/api\/billing\/expenses(?:\/[^/?]+)?(?:\?.*)?$/.test(path) ||
        /^\/api\/billing\/vendor-bills(?:\/[^/?]+(?:\/payments)?)?(?:\?.*)?$/.test(
          path,
        )) &&
      ["POST", "PATCH"].includes(request.method)
    )
      return requireAuth(request, response, (error?: unknown) => {
        if (error) return next(error)
        if (
          !request.auth ||
          !hasBillingCapability(request.auth.user, BillingCapability.MANAGE)
        )
          return response
            .status(403)
            .json({ error: "Billing management access is required" })
        return express.json({ limit: "7mb" })(request, response, next)
      })
    // 30 items with full descriptions exceed the default 16kb body limit.
    if (
      /^\/api\/billing\/(?:invoices|recurring)(?:\/[^/?]+)?(?:\?.*)?$/.test(
        path,
      ) &&
      ["POST", "PATCH"].includes(request.method)
    )
      return express.json({ limit: "64kb" })(request, response, next)
    if (
      request.method === "POST" &&
      /^\/api\/payroll\/runs\/[^/?]+\/(?:benefits\/[^/?]+|reconciliation\/verified-settlements)(?:\?.*)?$/.test(
        path,
      )
    ) {
      return requireAuth(request, response, (error?: unknown) => {
        if (error) return next(error)
        return requirePermission(Permission.PAYROLL_MANAGE)(
          request,
          response,
          (permissionError?: unknown) =>
            permissionError
              ? next(permissionError)
              : express.json({ limit: "7mb" })(request, response, next),
        )
      })
    }
    const isDeliverableUpload =
      request.method === "POST" &&
      /^\/api\/project-workspace\/[^/]+\/projects\/[^/]+\/deliverables\/[^/]+\/attachment(?:\?.*)?$/.test(
        path,
      )
    const isDeliverableRejection =
      request.method === "POST" &&
      /^\/api\/project-workspace\/[^/]+\/projects\/[^/]+\/deliverables\/[^/]+\/reject(?:\?.*)?$/.test(
        path,
      )
    const isProjectMessageUpload =
      request.method === "POST" &&
      /^\/api\/project-conversations\/[^/?]+\/attachments(?:\?.*)?$/.test(path)
    const isNewDeliverable =
      request.method === "POST" &&
      /^\/api\/project-workspace\/[^/?]+\/projects\/[^/?]+\/deliverables(?:\?.*)?$/.test(
        path,
      )
    if (isProjectMessageUpload || isNewDeliverable)
      return requireAuth(request, response, (error?: unknown) =>
        error
          ? next(error)
          : express.json({ limit: "7mb" })(request, response, next),
      )
    if (isDeliverableUpload)
      return express.json({ limit: "7mb" })(request, response, next)
    if (isDeliverableRejection)
      return express.json({ limit: "8kb" })(request, response, next)
    next()
  })
  app.use(express.json({ limit: "16kb" }))
  app.use("/api/auth", authRouter)
  app.use("/api/users", usersRouter)
  app.use("/api/modules", modulesRouter)
  app.use("/api/administrative-projects", administrativeProjectsRouter)
  app.use("/api/administrative-requests", administrativeRequestsRouter)
  app.use("/api/administrative-workload", administrativeWorkloadRouter)
  app.use(
    "/api/administrative-conversations",
    administrativeConversationsRouter,
  )
  app.use("/api/departments", departmentsRouter)
  app.use("/api/employees", employeesRouter)
  app.use("/api/payroll", payrollRouter)
  app.use("/api/billing", billingRouter)
  app.use("/api/staff/my-payroll", staffPayrollRouter)
  app.use("/api/clients", clientsRouter)
  app.use("/api/request-inbox", requestInboxRouter)
  app.use("/api/projects", projectsRouter)
  app.use("/api/project-workspace", projectWorkspaceRouter)
  app.use("/api/project-management", projectManagementRouter)
  app.use(
    "/api/project-conversations",
    createProjectConversationsRouter(options.conversationRealtime),
  )
  app.use("/api/workload", workloadRouter)
  app.use("/api/attendance", createAttendanceRouter(options.attendanceClock))
  app.use("/api/leave", createLeaveRouter(options.attendanceClock))
  app.use(
    "/api/request-conversations",
    createRequestConversationsRouter(options.conversationRealtime),
  )
  app.use(
    "/api/internal-conversations",
    express.json({ limit: "16kb" }),
    internalConversationsRouter,
  )
  app.use(
    "/api/inquiry-conversations",
    createInquiryConversationsRouter(options.conversationRealtime),
  )
  app.use("/api", (_request, response) => {
    response.setHeader(
      "Content-Security-Policy",
      "default-src 'none'; frame-ancestors 'none'; form-action 'none'",
    )
    response.status(404).json({ error: "Route not found" })
  })
  app.use(handleError)
  return app
}

const securityHeaders: express.RequestHandler = (_request, response, next) => {
  response.setHeader("X-Content-Type-Options", "nosniff")
  next()
}

const noStore: express.RequestHandler = (_request, response, next) => {
  response.setHeader("Cache-Control", "no-store")
  next()
}
