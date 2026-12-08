package com.nexus.app.core.config

import android.content.pm.ApplicationInfo
import com.nexus.app.core.storage.AndroidContextHolder

actual object BuildInfo {
    private val hasContext: Boolean get() = runCatching { AndroidContextHolder.context }.isSuccess
    private fun resource(name: String): String? = runCatching {
        val context = AndroidContextHolder.context
        val id = context.resources.getIdentifier(name, "string", context.packageName)
        if (id == 0) null else context.getString(id)
    }.getOrNull()
    // Host tests have no Application; a running release must never default missing resources.
    actual val apiBaseUrl: String get() = resolveApiBaseUrl(resource("nexus_api_base_url"), isDebug || !hasContext)
    actual val supportEmail: String get() = resolveSupportEmail(resource("nexus_support_email"), isDebug || !hasContext)

    // Returns false when no Application context exists (e.g. unit tests).
    actual val isDebug: Boolean
        get() = runCatching {
            (AndroidContextHolder.context.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0
        }.getOrDefault(false)
}
