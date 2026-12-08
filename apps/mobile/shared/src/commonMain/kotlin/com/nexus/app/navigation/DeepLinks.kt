package com.nexus.app.navigation

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import io.ktor.http.Url

/**
 * Platform-neutral deep link inbox. Android's MainActivity (and later an iOS entry point)
 * calls [offer]; AppNavHost consumes the link once the user is signed in.
 */
object DeepLinks {
    private val _pending = MutableStateFlow<String?>(null)
    val pending: StateFlow<String?> = _pending.asStateFlow()

    fun offer(uri: String?) {
        if (uri != null && routeFor(uri) != null) _pending.value = uri
    }

    fun consume() {
        _pending.value = null
    }

    private fun validId(value: String?) = value != null && Regex("^[A-Za-z0-9][A-Za-z0-9_-]{0,159}$").matches(value)

    fun routeFor(uri: String): String? = runCatching {
        val url = Url(uri)
        if (url.protocol.name != "nexus" || !url.user.isNullOrEmpty() || !url.password.isNullOrEmpty() || url.fragment.isNotEmpty()) return null
        val parts = url.encodedPath.trim('/').split('/').filter { it.isNotEmpty() }
        val id = parts.firstOrNull()
        when (url.host) {
            "dashboard" -> Routes.DASHBOARD.takeIf { parts.isEmpty() }
            "services" -> Routes.SERVICES.takeIf { parts.isEmpty() }
            "booked-requests" -> Routes.BOOKED_REQUESTS.takeIf { parts.isEmpty() }
            "calendar" -> Routes.CALENDAR.takeIf { parts.isEmpty() }
            "notifications" -> Routes.NOTIFICATIONS.takeIf { parts.isEmpty() }
            "projects" -> when {
                parts.isEmpty() -> Routes.PROJECTS
                validId(id) && parts.size == 1 -> "projects/$id/overview"
                validId(id) && parts.size == 2 && parts[1] == "chat" -> "projects/$id/chat"
                else -> null
            }
            "chat" -> if (validId(id) && parts.size == 1) "chat/$id" else null
            "requests" -> if (validId(id) && parts.size == 1) {
                if (url.parameters["checkout"] == "return") "workflow/$id?documents=true" else "request/$id"
            } else null
            "billing-logs" -> if (parts.isNotEmpty()) null else {
                val invoice = url.parameters.getAll("invoice")
                when {
                    invoice == null -> Routes.BILLING_LOGS
                    invoice.size == 1 && validId(invoice[0]) -> "billing_logs/invoice/${invoice[0]}"
                    else -> null
                }
            }
            else -> null
        }
    }.getOrNull()
}
