package com.nexus.app.core.config

/** One origin for native API requests and relative media. Fail closed in Release. */
fun resolveApiOrigin(configured: String?, isDebug: Boolean): String {
    val value = configured?.takeIf { it.isNotBlank() }
        ?: if (isDebug) "http://localhost:3001" else error("NEXUS_API_BASE_URL is required for Release")
    require(value == value.trim()) { "API origin must not contain whitespace" }
    val match = Regex("^(https?)://([A-Za-z0-9.-]+)(?::([0-9]{1,5}))?/?$").matchEntire(value)
        ?: error("API origin must be an HTTP(S) origin without credentials, path, query or fragment")
    val (scheme, rawHost, port) = match.destructured
    val host = rawHost.lowercase().trimEnd('.')
    require(host.isNotEmpty() && host.split('.').all { it.isNotEmpty() && !it.startsWith('-') && !it.endsWith('-') })
    require(port.isEmpty() || port.toInt() in 1..65535) { "Invalid API port" }
    val octets = host.split('.').mapNotNull { it.toIntOrNull() }
    val numeric = host.all { it.isDigit() || it == '.' } || host.startsWith("0x")
    val local = !host.contains('.') || host == "localhost" || host.endsWith(".localhost") ||
        host.endsWith(".local") || host.endsWith(".internal") ||
        (numeric && (octets.size != 4 || octets.any { it !in 0..255 } || octets.joinToString(".") != host ||
            octets[0] in listOf(0, 10, 127) || octets[0] >= 224 ||
            (octets[0] == 169 && octets[1] == 254) ||
            (octets[0] == 172 && octets[1] in 16..31) ||
            (octets[0] == 192 && octets[1] == 168)))
    require(isDebug || (scheme == "https" && !local)) { "Release requires a remote HTTPS API origin" }
    return value.trimEnd('/')
}
