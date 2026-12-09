package com.nexus.app.core.config

import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import com.nexus.app.core.storage.AndroidContextHolder

actual object BuildInfo {
    actual val apiOrigin: String
        get() {
            val context = AndroidContextHolder.context
            val info = context.packageManager.getApplicationInfo(context.packageName, PackageManager.GET_META_DATA)
            return resolveApiOrigin(info.metaData?.getString("com.nexus.app.API_ORIGIN"), isDebug)
        }

    actual val supportEmail: String
        get() {
            val configured = runCatching {
                val context = AndroidContextHolder.context
                val info = context.packageManager.getApplicationInfo(context.packageName, PackageManager.GET_META_DATA)
                info.metaData?.getString("com.nexus.app.SUPPORT_EMAIL")
            }.getOrNull()
            return resolveSupportEmail(configured, isDebug)
        }

    // Returns false when no Application context exists (e.g. unit tests).
    actual val isDebug: Boolean
        get() = runCatching {
            (AndroidContextHolder.context.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0
        }.getOrDefault(false)
}
