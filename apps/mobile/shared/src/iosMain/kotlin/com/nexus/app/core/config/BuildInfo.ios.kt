package com.nexus.app.core.config

import kotlin.experimental.ExperimentalNativeApi
import kotlin.native.Platform

@OptIn(ExperimentalNativeApi::class)
actual object BuildInfo {
    actual val apiBaseUrl: String get() = resolveApiBaseUrl(platform.Foundation.NSBundle.mainBundle.objectForInfoDictionaryKey("NEXUS_API_BASE_URL") as? String, isDebug)
    actual val supportEmail: String get() = resolveSupportEmail(platform.Foundation.NSBundle.mainBundle.objectForInfoDictionaryKey("NEXUS_SUPPORT_EMAIL") as? String, isDebug)

    actual val isDebug: Boolean get() = Platform.isDebugBinary
}