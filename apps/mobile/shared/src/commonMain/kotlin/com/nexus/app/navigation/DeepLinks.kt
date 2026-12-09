package com.nexus.app.navigation

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

sealed interface DeepLinkTarget {
    data class Tab(val route: String) : DeepLinkTarget
    data class InvoiceReturn(val invoiceId: String) : DeepLinkTarget
    data class WorkflowReturn(val requestId: String, val result: String) : DeepLinkTarget
    data class InvoiceDetail(val invoiceId: String) : DeepLinkTarget
    data class ProjectDetail(val projectId: String, val milestoneId: String? = null) : DeepLinkTarget
    data class WorkflowDetail(val requestId: String) : DeepLinkTarget
    data class RequestChat(val conversationId: String) : DeepLinkTarget
    data class ProjectChat(val projectId: String) : DeepLinkTarget
    data class HeaderRoute(val route: String) : DeepLinkTarget
}

/**
 * Platform-neutral deep link inbox. Android's MainActivity and iOS's iOSApp
 * call [offer]; AppNavHost resolves and consumes the link once authenticated.
 */
object DeepLinks {
    private val safeId = Regex("^[a-zA-Z0-9_-]{4,64}$")
    private val _pending = MutableStateFlow<String?>(null)
    val pending: StateFlow<String?> = _pending.asStateFlow()

    fun offer(uri: String?) {
        if (!uri.isNullOrBlank()) {
            _pending.value = uri.trim()
        }
    }

    fun consume() {
        _pending.value = null
    }

    fun parse(uri: String): DeepLinkTarget? {
        if (!uri.startsWith("nexus://")) return null
        val withoutScheme = uri.removePrefix("nexus://")
        val pathPart = withoutScheme.substringBefore('?').trimEnd('/')
        val queryPart = withoutScheme.substringAfter('?', "")
        val segments = pathPart.split('/').filter { it.isNotBlank() }
        if (segments.isEmpty()) return null
        val host = segments.first()
        val query = parseQuery(queryPart)

        return when (host) {
            "dashboard" -> DeepLinkTarget.Tab(Routes.DASHBOARD)
            "services" -> DeepLinkTarget.Tab(Routes.SERVICES)
            "booked-requests" -> DeepLinkTarget.Tab(Routes.BOOKED_REQUESTS)
            "calendar" -> DeepLinkTarget.Tab(Routes.CALENDAR)
            "projects" -> {
                val projectId = segments.getOrNull(1)?.takeIf { safeId.matches(it) }
                val milestoneId = if (segments.getOrNull(2) == "deliverables") {
                    segments.getOrNull(3)?.takeIf { safeId.matches(it) }
                } else null
                if (projectId != null) DeepLinkTarget.ProjectDetail(projectId, milestoneId)
                else DeepLinkTarget.Tab(Routes.PROJECTS)
            }
            "billing", "billing-logs" -> {
                val invoiceId = query["invoice"]?.takeIf { safeId.matches(it) }
                if (invoiceId != null) DeepLinkTarget.InvoiceDetail(invoiceId)
                else DeepLinkTarget.HeaderRoute(Routes.BILLING_LOGS)
            }
            "invoices" -> {
                val invoiceId = segments.getOrNull(1)?.takeIf { safeId.matches(it) }
                if (invoiceId != null) DeepLinkTarget.InvoiceDetail(invoiceId)
                else DeepLinkTarget.HeaderRoute(Routes.BILLING_LOGS)
            }
            "workflow" -> {
                val requestId = segments.getOrNull(1)?.takeIf { safeId.matches(it) } ?: return null
                DeepLinkTarget.WorkflowDetail(requestId)
            }
            "chat" -> {
                val conversationId = segments.getOrNull(1)?.takeIf { safeId.matches(it) } ?: return null
                DeepLinkTarget.RequestChat(conversationId)
            }
            "project-chat" -> {
                val projectId = segments.getOrNull(1)?.takeIf { safeId.matches(it) } ?: return null
                DeepLinkTarget.ProjectChat(projectId)
            }
            "messages" -> DeepLinkTarget.HeaderRoute(Routes.MESSAGES)
            "notifications" -> DeepLinkTarget.HeaderRoute(Routes.NOTIFICATIONS)
            "profile" -> DeepLinkTarget.HeaderRoute(Routes.PROFILE)
            "settings" -> DeepLinkTarget.HeaderRoute(Routes.SETTINGS)
            "help" -> DeepLinkTarget.HeaderRoute(Routes.HELP)
            "payment-return" -> {
                when (query["kind"]) {
                    "invoice" -> {
                        val invoiceId = query["invoice"]?.takeIf { safeId.matches(it) } ?: return null
                        DeepLinkTarget.InvoiceReturn(invoiceId)
                    }
                    "workflow" -> {
                        val requestId = query["request"]?.takeIf { safeId.matches(it) } ?: return null
                        val result = query["result"]?.takeIf { it == "success" || it == "cancelled" } ?: "return"
                        DeepLinkTarget.WorkflowReturn(requestId, result)
                    }
                    else -> null
                }
            }
            else -> null
        }
    }

    /** Backwards-compatible helper for top-level tab hosts only. */
    fun routeFor(uri: String): String? = when (val target = parse(uri)) {
        is DeepLinkTarget.Tab -> target.route
        else -> null
    }

    private fun parseQuery(query: String): Map<String, String> {
        if (query.isBlank()) return emptyMap()
        return query.split('&')
            .mapNotNull { pair ->
                val idx = pair.indexOf('=')
                if (idx <= 0) null
                else pair.substring(0, idx) to decodePercent(pair.substring(idx + 1))
            }
            .toMap()
    }

    private fun decodePercent(value: String): String {
        val sb = StringBuilder(value.length)
        var i = 0
        while (i < value.length) {
            val ch = value[i]
            if (ch == '%' && i + 2 < value.length) {
                val hex = value.substring(i + 1, i + 3).toIntOrNull(16)
                if (hex != null) {
                    sb.append(hex.toChar())
                    i += 3
                    continue
                }
            }
            sb.append(if (ch == '+') ' ' else ch)
            i++
        }
        return sb.toString()
    }
}
