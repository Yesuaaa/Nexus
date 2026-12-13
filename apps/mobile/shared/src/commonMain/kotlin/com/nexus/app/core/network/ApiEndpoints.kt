package com.nexus.app.core.network

object ApiEndpoints {
    // Local loopback; Android devices require adb reverse (pnpm dev:mobile).
    val DEFAULT_BASE_URL: String get() = com.nexus.app.core.config.BuildInfo.apiOrigin

    // Auth
    const val AUTH_LOGIN = "/api/auth/login"
    const val AUTH_REGISTER = "/api/auth/register"
    const val AUTH_ME = "/api/auth/me"
    const val AUTH_REFRESH = "/api/auth/refresh"
    const val AUTH_LOGOUT = "/api/auth/logout"
    const val AUTH_PROFILE = "/api/auth/profile"
    const val AUTH_PROFILE_IMAGES = "/api/auth/profile/images"
    const val AUTH_CHANGE_PASSWORD = "/api/auth/change-password"

    // Client Services
    const val CLIENT_SERVICES = "/api/client/services"
    fun clientServiceDetails(id: String) = "/api/client/services/$id"
    fun clientServiceSpecialists(id: String) = "/api/client/services/$id/specialists"

    // Client Service Requests
    const val CLIENT_SERVICE_REQUESTS = "/api/client/service-requests"
    fun cancelServiceRequest(id: String) = "/api/client/service-requests/$id/cancel"

    // Request Conversations & Chat
    const val CONVERSATIONS = "/api/request-conversations"
    fun conversationMessages(id: String) = "/api/request-conversations/$id"
    fun conversationMessagesBatch(id: String) = "/api/request-conversations/$id/messages"
    fun sendConversationMessage(id: String) = "/api/request-conversations/$id/messages"
    fun conversationMessage(id: String, messageId: String) = "/api/request-conversations/$id/messages/$messageId"
    fun markConversationRead(id: String) = "/api/request-conversations/$id/read"
    fun conversationTyping(id: String) = "/api/request-conversations/$id/typing"
    fun conversationStream(id: String) = "/api/request-conversations/$id/events"
    fun deleteArchivedConversation(id: String) = "/api/request-conversations/$id"

    // Project Conversations & Chat
    const val PROJECT_CONVERSATIONS = "/api/project-conversations"
    fun projectConversationMessages(id: String) = "/api/project-conversations/$id"
    fun projectConversationMessagesBatch(id: String) = "/api/project-conversations/$id/messages"
    fun sendProjectConversationMessage(id: String) = "/api/project-conversations/$id/messages"
    fun projectConversationMessage(id: String, messageId: String) = "/api/project-conversations/$id/messages/$messageId"
    fun markProjectConversationRead(id: String) = "/api/project-conversations/$id/read"
    fun projectConversationTyping(id: String) = "/api/project-conversations/$id/typing"
    fun projectConversationStream(id: String) = "/api/project-conversations/$id/events"

    // Projects
    const val CLIENT_PROJECTS = "/api/projects"
    const val CLIENT_CALENDAR = "/api/projects/calendar"
    fun projectWorkspace(id: String) = "/api/projects/$id"

    // Request Workflows & Billing
    const val OUTSTANDING_ACTIONS = "/api/request-workflows/outstanding-actions"
    const val BILLING_LOGS = "/api/request-workflows/billing"
    const val BILLING_INVOICES = "/api/request-workflows/billing/invoices"
    fun billingInvoice(id: String) = "/api/request-workflows/billing/invoices/$id"
    fun billingInvoicePdf(id: String) = "/api/request-workflows/billing/invoices/$id/pdf"
    fun billingInvoiceCheckout(id: String) = "/api/request-workflows/billing/invoices/$id/checkout"
    fun workflowXenditCheckout(requestId: String) = "/api/request-workflows/$requestId/xendit/checkout"
    fun workflowXenditCheck(requestId: String) = "/api/request-workflows/$requestId/xendit/check"
    fun workflowFileDownload(requestId: String, fileId: String) =
        "/api/request-workflows/$requestId/files/$fileId"

    // System Health
    const val HEALTH = "/api/health"
}

