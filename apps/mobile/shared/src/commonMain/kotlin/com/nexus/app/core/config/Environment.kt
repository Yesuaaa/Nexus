package com.nexus.app.core.config

import io.ktor.http.URLProtocol
import io.ktor.http.Url

fun resolveApiBaseUrl(configured: String?, debug: Boolean): String {
    val value = configured?.trim().orEmpty().ifBlank {
        check(debug) { "NEXUS_API_BASE_URL is required for release." }
        "http://localhost:3001"
    }
    val url = Url(value)
    require(url.protocol == URLProtocol.HTTPS || (debug && url.protocol == URLProtocol.HTTP)) { "Use an HTTPS API origin." }
    require(url.encodedPath in listOf("", "/") && url.parameters.isEmpty() && url.fragment.isEmpty() && url.user.isNullOrEmpty() && url.password.isNullOrEmpty()) { "Configure an API origin without a path, credentials, query, or fragment." }
    require(debug || (url.host !in setOf("localhost", "127.0.0.1", "10.0.2.2", "::1") && !url.host.endsWith(".localhost"))) { "Release API origin must be a remote HTTPS server." }
    return value.trimEnd('/')
}

fun resolveSupportEmail(configured: String?, debug: Boolean): String {
    val email = configured?.trim().orEmpty().ifBlank { if (debug) "support@exp.test" else "" }
    require(Regex("""^[^\s@]+@[^\s@]+\.[^\s@]+$""").matches(email)) { "NEXUS_SUPPORT_EMAIL is required." }
    require(debug || (!email.endsWith(".test") && !email.endsWith(".example") && !email.endsWith("@example.com"))) { "Configure a production support inbox." }
    return email
}
