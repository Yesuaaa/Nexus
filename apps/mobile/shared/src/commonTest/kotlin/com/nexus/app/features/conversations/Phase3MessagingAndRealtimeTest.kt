package com.nexus.app.features.conversations

import androidx.lifecycle.viewModelScope
import com.nexus.app.features.conversations.api.ClientCommunicationRepository
import com.nexus.app.features.conversations.model.ConversationBooking
import com.nexus.app.features.conversations.model.MessageActionRules
import com.nexus.app.features.conversations.viewmodel.ConversationsViewModel
import com.nexus.app.features.projects.api.ProjectsRepository
import com.nexus.app.features.projects.viewmodel.ProjectChatViewModel
import io.ktor.client.HttpClient
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.respond
import io.ktor.client.plugins.contentnegotiation.ContentNegotiation
import io.ktor.client.plugins.defaultRequest
import io.ktor.http.ContentType
import io.ktor.http.contentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpMethod
import io.ktor.http.HttpStatusCode
import io.ktor.http.headersOf
import io.ktor.serialization.kotlinx.json.json
import kotlinx.coroutines.Job
import kotlinx.coroutines.cancelAndJoin
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import kotlinx.serialization.json.Json
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue
import kotlin.time.Instant

@OptIn(ExperimentalCoroutinesApi::class)
class Phase3MessagingAndRealtimeTest {
    @BeforeTest
    fun setUp() {
        Dispatchers.setMain(UnconfinedTestDispatcher())
    }

    @AfterTest
    fun tearDown() {
        Dispatchers.resetMain()
    }

    @Test
    fun messageActionRulesEnforce15MinEdit2MinUnsendAndChunk50() {
        val created = "2026-12-09T10:00:00Z"
        val createdMs = Instant.parse(created).toEpochMilliseconds()

        assertTrue(MessageActionRules.canEditMessage("u1", "u1", created, null, false, true, createdMs + 60_000L))
        assertTrue(MessageActionRules.canUnsendMessage("u1", "u1", created, null, false, true, createdMs + 60_000L))

        assertTrue(MessageActionRules.canEditMessage("u1", "u1", created, null, false, true, createdMs + 5 * 60_000L))
        assertFalse(MessageActionRules.canUnsendMessage("u1", "u1", created, null, false, true, createdMs + 5 * 60_000L))

        assertFalse(MessageActionRules.canEditMessage("u1", "u1", created, null, false, true, createdMs + 16 * 60_000L))

        assertFalse(MessageActionRules.canEditMessage("u2", "u1", created, null, false, true, createdMs + 10_000L))
        assertFalse(MessageActionRules.canEditMessage("u1", "u1", created, null, true, true, createdMs + 10_000L))
        assertFalse(MessageActionRules.canEditMessage("u1", "u1", created, "2026-12-09T10:00:30Z", false, true, createdMs + 10_000L))
        assertFalse(MessageActionRules.canEditMessage("u1", "u1", created, null, false, false, createdMs + 10_000L))

        val ids = (1..125).map { "msg-$it" }
        val chunks = MessageActionRules.chunkIdsForRefresh(ids)
        assertEquals(3, chunks.size)
        assertEquals(50, chunks[0].size)
        assertEquals(50, chunks[1].size)
        assertEquals(25, chunks[2].size)

        val d0 = MessageActionRules.computeReconnectDelayMs(0, 0.5)
        val d10 = MessageActionRules.computeReconnectDelayMs(10, 1.0)
        assertTrue(d0 in 800L..1200L)
        assertTrue(d10 in 24_000L..30_000L)

        assertTrue(MessageActionRules.isConversationArchived(listOf(ConversationBooking("b1", status = "CONCLUDED"))))
        assertFalse(MessageActionRules.isConversationArchived(listOf(ConversationBooking("b1", status = "ACTIVE"))))
    }

    @Test
    fun projectChatPreservesRetryIdentityAndReplyTargetAndHandlesEditUnsend() = runTest {
        var sendAttempts = 0
        val engine = MockEngine { req ->
            val path = req.url.encodedPath
            val jsonHeaders = headersOf(HttpHeaders.ContentType, ContentType.Application.Json.toString())
            when {
                req.method == HttpMethod.Get && path == "/api/project-conversations/proj-1" -> respond(
                    """{"messages":[{"id":"m1","body":"Original","createdAt":"2026-12-09T10:00:00Z","sender":{"id":"u1","fullName":"Client"}}],"canSend":true,"archived":false,"messageHistoryVersion":1}""",
                    HttpStatusCode.OK, jsonHeaders
                )
                req.method == HttpMethod.Patch && path == "/api/project-conversations/proj-1/read" -> respond("{}", HttpStatusCode.OK, jsonHeaders)
                req.method == HttpMethod.Post && path == "/api/project-conversations/proj-1/messages" -> {
                    sendAttempts++
                    if (sendAttempts == 1) {
                        respond("""{"error":"Temporary failure"}""", HttpStatusCode.ServiceUnavailable, jsonHeaders)
                    } else {
                        respond(
                            """{"message":{"id":"m2","body":"Reply text","clientMessageId":"k-ok","createdAt":"2026-12-09T10:01:00Z","sender":{"id":"u1","fullName":"Client"},"replyTo":{"id":"m1","body":"Original","sender":{"id":"u1","fullName":"Client"}}}}""",
                            HttpStatusCode.Created, jsonHeaders
                        )
                    }
                }
                req.method == HttpMethod.Patch && path == "/api/project-conversations/proj-1/messages/m1" -> respond(
                    """{"message":{"id":"m1","body":"Edited text","createdAt":"2026-12-09T10:00:00Z","editedAt":"2026-12-09T10:01:30Z","sender":{"id":"u1","fullName":"Client"}}}""",
                    HttpStatusCode.OK, jsonHeaders
                )
                req.method == HttpMethod.Delete && path == "/api/project-conversations/proj-1/messages/m1" -> respond(
                    """{"message":{"id":"m1","body":null,"createdAt":"2026-12-09T10:00:00Z","deletedAt":"2026-12-09T10:01:45Z","sender":{"id":"u1","fullName":"Client"}}}""",
                    HttpStatusCode.OK, jsonHeaders
                )
                else -> respond("{}", HttpStatusCode.NotFound, jsonHeaders)
            }
        }
        val client = HttpClient(engine) {
            install(ContentNegotiation) { json(Json { ignoreUnknownKeys = true }) }
            defaultRequest { contentType(ContentType.Application.Json) }
        }
        val vm = ProjectChatViewModel(ProjectsRepository(client))
        try {
            vm.open("proj-1", sessionGeneration = 1L)
            vm.refresh("proj-1")
            vm.state.first { it.history != null && !it.loading }

            val firstMsg = vm.state.value.history!!.messages.single()
            vm.startReply(firstMsg)
            vm.send("proj-1", "Reply text")
            vm.state.first { it.pending.any { p -> p.failed } }

            val failedPending = vm.state.value.pending.single()
            assertTrue(failedPending.failed)
            assertEquals("m1", failedPending.replyToId)

            vm.retry("proj-1", failedPending)
            vm.state.first { it.history?.messages?.any { m -> m.id == "m2" } == true }
            assertEquals(2, sendAttempts)

            vm.startEdit(firstMsg)
            vm.submitEdit("proj-1", "Edited text")
            vm.state.first { it.history?.messages?.firstOrNull { m -> m.id == "m1" }?.body == "Edited text" }

            vm.unsendMessage("proj-1", vm.state.value.history!!.messages.first { it.id == "m1" })
            vm.state.first { it.history?.messages?.firstOrNull { m -> m.id == "m1" }?.deletedAt != null }

            vm.onSessionChanged(2L)
            assertEquals(null, vm.state.value.history)
        } finally {
            vm.viewModelScope.coroutineContext[Job]?.cancelAndJoin()
            client.close()
        }
    }

    @Test
    fun hideArchivedConversationCallsDeleteAndRemovesRow() = runTest {
        var deletedPath = ""
        val engine = MockEngine { req ->
            val jsonHeaders = headersOf(HttpHeaders.ContentType, ContentType.Application.Json.toString())
            when {
                req.method == HttpMethod.Delete && req.url.encodedPath == "/api/request-conversations/conv-old" -> {
                    deletedPath = req.url.encodedPath
                    respond("""{"ok":true,"conversationId":"conv-old"}""", HttpStatusCode.OK, jsonHeaders)
                }
                req.url.encodedPath == "/api/project-conversations" ->
                    respond("""{"conversations":[]}""", HttpStatusCode.OK, jsonHeaders)
                else ->
                    respond("""{"conversations":[{"id":"conv-old","title":"Old","bookings":[{"id":"b1","status":"CONCLUDED"}]}]}""", HttpStatusCode.OK, jsonHeaders)
            }
        }
        val client = HttpClient(engine) {
            install(ContentNegotiation) { json(Json { ignoreUnknownKeys = true }) }
            defaultRequest { contentType(ContentType.Application.Json) }
        }
        val vm = ConversationsViewModel(ClientCommunicationRepository(client))
        try {
            vm.refresh(archived = true)
            vm.state.first { !it.loading && it.page.conversations.size == 1 }

            vm.hideArchivedConversation("conv-old")
            vm.state.first { it.page.conversations.isEmpty() }
            assertEquals("/api/request-conversations/conv-old", deletedPath)
        } finally {
            vm.viewModelScope.coroutineContext[Job]?.cancelAndJoin()
            client.close()
        }
    }
}
