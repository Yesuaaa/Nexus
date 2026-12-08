package com.nexus.app.features.conversations

import com.nexus.app.features.conversations.api.ChatActionsRepository
import com.nexus.app.features.conversations.components.canChangeMessage
import com.nexus.app.features.conversations.model.ChatTyping
import io.ktor.client.HttpClient
import io.ktor.client.engine.mock.*
import io.ktor.client.plugins.contentnegotiation.ContentNegotiation
import io.ktor.http.*
import io.ktor.serialization.kotlinx.json.json
import kotlinx.coroutines.test.*
import kotlinx.datetime.Instant
import kotlin.test.*

class MessageActionsTest {
    @Test fun actionWindowsMatchServerBoundaries() {
        val created = "2026-12-08T00:00:00Z"
        assertTrue(canChangeMessage(created, 2, Instant.parse("2026-12-08T00:01:59.999Z")))
        assertFalse(canChangeMessage(created, 2, Instant.parse("2026-12-08T00:02:00Z")))
        assertTrue(canChangeMessage(created, 15, Instant.parse("2026-12-08T00:14:59.999Z")))
        assertFalse(canChangeMessage(created, 15, Instant.parse("2026-12-08T00:15:00Z")))
    }
    @OptIn(kotlinx.coroutines.ExperimentalCoroutinesApi::class)
    @Test fun typingIsThrottledExpiresAndClears() = runTest {
        val sent = mutableListOf<String>()
        val typing = ChatTyping(backgroundScope, { sent.add(it) }, {testScheduler.currentTime})
        typing.outbound("a", true); runCurrent()
        typing.outbound("a", true); runCurrent()
        assertEquals(listOf("a"), sent)
        advanceTimeBy(3000); typing.outbound("a", true); runCurrent()
        assertEquals(2, sent.size)
        typing.received(); assertTrue(typing.visible.value)
        advanceTimeBy(5000); runCurrent(); assertFalse(typing.visible.value)
        typing.received(); typing.clear(); assertFalse(typing.visible.value)
        typing.outbound("b", false); runCurrent(); assertEquals(2, sent.size)
    }
    @Test fun cachedMessageRefreshIsBatchedAndSseCarriesInvalidations() = runTest {
        val batchSizes = mutableListOf<Int>()
        val events = mutableListOf<String>()
        val client = HttpClient(MockEngine { request ->
            if(request.url.encodedPath.endsWith("/events")) respond("event: connected\ndata: {}\n\nevent: typing\ndata: {}\n\nevent: messages-changed\ndata: {}\n\n", headers = headersOf(HttpHeaders.ContentType, "text/event-stream"))
            else {
                batchSizes.add(request.url.parameters["ids"]!!.split(',').size)
                respond("""{"messages":[]}""", headers = headersOf(HttpHeaders.ContentType, "application/json"))
            }
        }) {install(ContentNegotiation) {json()}}
        try {
            val repository = ChatActionsRepository(client, "/api/request-conversations")
            repository.refreshRequest("thread", (1..101).map {"m$it"})
            assertEquals(listOf(50,50,1), batchSizes)
            repository.events("thread") {events.add(it)}
            assertEquals(listOf("connected", "typing", "messages-changed"), events)
        } finally {client.close()}
    }
}
