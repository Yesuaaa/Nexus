package com.nexus.app.navigation

import kotlin.test.*

class DeepLinkEntityTest {
    @AfterTest fun reset() { DeepLinks.consume() }
    @Test fun entityAndPaymentDestinations() {
        assertEquals("projects/p1/overview", DeepLinks.routeFor("nexus://projects/p1"))
        assertEquals("projects/p1/chat", DeepLinks.routeFor("nexus://projects/p1/chat"))
        assertEquals("chat/c1", DeepLinks.routeFor("nexus://chat/c1"))
        assertEquals("billing_logs/invoice/i1", DeepLinks.routeFor("nexus://billing-logs?invoice=i1"))
        assertEquals("workflow/r1?documents=true", DeepLinks.routeFor("nexus://requests/r1?checkout=return"))
    }
    @Test fun malformedLinksDoNotBecomePending() {
        for(uri in listOf("https://projects/p1", "nexus://projects/../secret", "nexus://chat/a%2Fb", "nexus://billing-logs?invoice=i1&invoice=i2", "nexus://evil/id", "nexus://user:password@chat/id")) {
            assertNull(DeepLinks.routeFor(uri), uri)
            DeepLinks.offer(uri)
            assertNull(DeepLinks.pending.value)
        }
        DeepLinks.offer("nexus://requests/r1")
        assertEquals("nexus://requests/r1", DeepLinks.pending.value)
    }
}
