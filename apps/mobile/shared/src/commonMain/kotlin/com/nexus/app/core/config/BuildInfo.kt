package com.nexus.app.core.config

expect object BuildInfo {
    val isDebug: Boolean
    val apiOrigin: String
    val supportEmail: String
}

private val SIMPLE_EMAIL = Regex("^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$")

fun resolveSupportEmail(configured: String?, isDebug: Boolean): String {
    val value = configured?.trim().orEmpty()
    if (isDebug && value.isBlank()) return "support@converyn.test"
    require(SIMPLE_EMAIL.matches(value)) {
        "NEXUS_SUPPORT_EMAIL must be a valid email address for Release"
    }
    if (!isDebug) {
        val domain = value.substringAfter('@').lowercase()
        val invalidReleaseDomain = domain.endsWith(".test") ||
            domain.endsWith(".localhost") ||
            domain.endsWith(".local") ||
            domain.endsWith(".invalid") ||
            domain == "example.com" ||
            domain == "example.org"
        require(!invalidReleaseDomain) {
            "NEXUS_SUPPORT_EMAIL must use a real support domain for Release (got '$value')"
        }
    }
    return value
}
