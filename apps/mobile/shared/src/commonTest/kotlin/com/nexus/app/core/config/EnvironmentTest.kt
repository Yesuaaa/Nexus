package com.nexus.app.core.config

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFails

class EnvironmentTest {
    @Test fun developmentAndReleaseOrigins() {
        assertEquals("http://localhost:3001", resolveApiBaseUrl(null, true))
        assertEquals("https://api.converyn.example", resolveApiBaseUrl("https://api.converyn.example/", false))
        for (value in listOf("", "http://api.example.com", "https://localhost", "https://10.0.2.2", "https://user:password@api.example.com", "https://api.example.com/api", "https://api.example.com/?x=1", "https://api.example.com/#fragment")) {
            assertFails { resolveApiBaseUrl(value, false) }
        }
    }
    @Test fun productionContactCannotBePlaceholder() {
        assertEquals("support@exp.test", resolveSupportEmail(null, true))
        assertFails { resolveSupportEmail("support@exp.test", false) }
    }
}
