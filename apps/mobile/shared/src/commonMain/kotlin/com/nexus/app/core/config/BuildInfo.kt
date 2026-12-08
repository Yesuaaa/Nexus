package com.nexus.app.core.config

expect object BuildInfo {
    val isDebug: Boolean
    val apiOrigin: String
}