package com.nexus.app.features.services

import com.nexus.app.features.services.components.ServiceIcons
import kotlin.test.Test
import kotlin.test.assertEquals

class ServiceIconsTest {
    @Test
    fun seededServicesUseIconsThatMatchTheirWork() {
        val expected = mapOf(
            "Business Development" to "handshake",
            "Corporate Events Management" to "calendar-days",
            "Customer Service" to "headset",
            "Digital Printing" to "printer",
            "Ecommerce Management" to "shopping-cart",
            "Email Marketing" to "mail",
            "Product Photography" to "camera",
        )
        expected.forEach { (name, iconName) ->
            assertEquals(iconName, ServiceIcons.forService(name, "sparkles").name)
        }
        assertEquals("palette", ServiceIcons.forService("Graphic Design", "design").name)
        assertEquals("share-2", ServiceIcons.forService("Community Management", "social").name)
        assertEquals("sparkles", ServiceIcons.forService("Custom Service", "sparkles").name)
    }
}
