package com.nexus.app.core.config

expect object BuildInfo {
    val isDebug: Boolean
    val apiBaseUrl: String
    val supportEmail: String
}