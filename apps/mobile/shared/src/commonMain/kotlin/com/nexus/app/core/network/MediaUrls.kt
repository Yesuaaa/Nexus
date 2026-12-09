package com.nexus.app.core.network

/** Protocol-relative and local-file URLs are never valid remote media. */
fun resolveMediaUrl(raw: String?, origin: () -> String = { ApiEndpoints.DEFAULT_BASE_URL }): String? {
    val value = raw?.trim()?.takeIf { it.isNotEmpty() } ?: return null
    if (value.startsWith("/") && !value.startsWith("//") && !value.contains('\\')) return origin() + value
    val lower = value.lowercase()
    return value.takeIf { lower.startsWith("https://") || lower.startsWith("http://") }
}
