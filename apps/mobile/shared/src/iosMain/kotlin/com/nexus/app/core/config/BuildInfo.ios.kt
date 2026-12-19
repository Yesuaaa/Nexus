package com.nexus.app.core.config

import kotlin.experimental.ExperimentalNativeApi
import kotlin.native.Platform
import platform.Foundation.NSBundle

@OptIn(ExperimentalNativeApi::class)
actual object BuildInfo {
    actual val apiOrigin: String
        get() = resolveApiOrigin(NSBundle.mainBundle.objectForInfoDictionaryKey("NEXUS_API_BASE_URL") as? String, isDebug)
    actual val supportEmail: String
        get() = resolveSupportEmail(NSBundle.mainBundle.objectForInfoDictionaryKey("NEXUS_SUPPORT_EMAIL") as? String, isDebug)
    actual val isDebug: Boolean get() = Platform.isDebugBinary
}
