package com.nexus.app.core.config

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith

class ApiOriginTest {
    @Test fun debugDefaultAndRemoteOrigin() {
        assertEquals("http://localhost:3001", resolveApiOrigin(null, true))
        assertEquals("http://10.0.2.2:3001", resolveApiOrigin("http://10.0.2.2:3001/", true))
        assertEquals("https://api.example.com", resolveApiOrigin("https://api.example.com/", false))
        assertEquals("https://api.example.com:8443", resolveApiOrigin("https://api.example.com:8443", false))
    }

    @Test fun relativeMediaUsesTheConfiguredOrigin() {
        assertEquals("https://api.example.com/media/photo.webp",
            com.nexus.app.core.network.resolveMediaUrl("/media/photo.webp") { resolveApiOrigin("https://api.example.com", false) })
        assertEquals(null, com.nexus.app.core.network.resolveMediaUrl("//foreign.example/photo.webp"))
        assertEquals(null, com.nexus.app.core.network.resolveMediaUrl("/\\foreign.example/photo.webp"))
    }

    @Test fun releaseRejectsUnsafeConfiguration() {
        listOf(null, "", "$(NEXUS_API_BASE_URL)", "http://api.example.com", "https://localhost",
            "https://127.0.0.1", "https://10.0.2.2", "https://192.168.1.1", "https://172.16.1.1",
            "https://api.local", "https://localhost.", "https://127.1", "https://0177.0.0.1", "https://2130706433",
            "https://[::1]", "https://user:password@api.example.com", "https://api.example.com/api",
            "https://api.example.com?x=1", "https://api.example.com#fragment", " https://api.example.com",
            "https://api.example.com:0", "https://api.example.com:65536", "https://api..example.com"
        ).forEach { value -> assertFailsWith<Exception>(value ?: "missing") { resolveApiOrigin(value, false) } }
    }
}
