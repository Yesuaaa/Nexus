package com.nexus.app.features.conversations.api

import com.nexus.app.core.network.ApiEndpoints
import com.nexus.app.core.network.ConversationSseEvent
import com.nexus.app.core.network.consumeConversationSse
import com.nexus.app.features.conversations.model.*
import com.nexus.app.features.notifications.model.NotificationFeed
import com.nexus.app.features.projects.model.ProjectConversationPage
import io.ktor.client.HttpClient
import io.ktor.client.call.body
import io.ktor.client.request.*
import io.ktor.client.statement.*
import io.ktor.http.*
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.*

class CommunicationException(val status: Int, message: String) : Exception(message)

@Serializable
private data class ErrorBody(val error: String = "Request failed. Please retry.")

class ClientCommunicationRepository(private val client: HttpClient) {
    private suspend inline fun <reified T> HttpResponse.checked(): T {
        if (!status.isSuccess()) {
            val message = try {
                body<ErrorBody>().error
            } catch (e: kotlinx.coroutines.CancellationException) {
                throw e
            } catch (_: Exception) {
                "Request failed. Please retry."
            }
            throw CommunicationException(status.value, message)
        }
        return body()
    }

    suspend fun conversations(archived: Boolean, before: String? = null): ConversationPage =
        client.get(ApiEndpoints.CONVERSATIONS) {
            parameter("view", if (archived) "archived" else "active")
            before?.let { parameter("before", it) }
        }.checked()

    suspend fun hideArchivedConversation(id: String) {
        client.delete(ApiEndpoints.deleteArchivedConversation(id)).checked<JsonObject>()
    }

    suspend fun requestMeetingReschedule(
        id: String,
        meeting: ConversationMeeting,
        startsAt: String,
        note: String
    ): ConversationMeeting =
        client.patch("/api/request-conversations/$id/meetings/${meeting.id}") {
            setBody(buildJsonObject {
                put("type", "REQUEST_RESCHEDULE")
                put("expectedVersion", meeting.version)
                put("startsAt", startsAt)
                put("note", note.trim())
            })
        }.checked<MeetingResponse>().meeting

    suspend fun history(id: String, before: String? = null, bookingId: String? = null): History =
        client.get("/api/request-conversations/$id") {
            before?.let { parameter("before", it) }
            bookingId?.let { parameter("booking", it) }
        }.checked()

    suspend fun refreshMessages(id: String, ids: List<String>): List<ChatMessage> {
        if (ids.isEmpty()) return emptyList()
        val result = mutableListOf<ChatMessage>()
        for (chunk in MessageActionRules.chunkIdsForRefresh(ids)) {
            val response = client.get(ApiEndpoints.conversationMessagesBatch(id)) {
                parameter("ids", chunk.joinToString(","))
            }.checked<MessagesBatchResponse>()
            result += response.messages
        }
        return result
    }

    suspend fun send(id: String, message: SendMessage): ChatMessage =
        client.post(ApiEndpoints.sendConversationMessage(id)) {
            setBody(message)
        }.checked<MessageResponse>().message

    suspend fun editMessage(id: String, messageId: String, body: String): ChatMessage =
        client.patch(ApiEndpoints.conversationMessage(id, messageId)) {
            setBody(EditMessageRequest(body = body.trim()))
        }.checked<MessageResponse>().message

    suspend fun deleteMessage(id: String, messageId: String): ChatMessage =
        client.delete(ApiEndpoints.conversationMessage(id, messageId))
            .checked<MessageResponse>().message

    suspend fun sendTyping(id: String) {
        val response = client.post(ApiEndpoints.conversationTyping(id))
        if (!response.status.isSuccess() && response.status.value != 429) {
            throw CommunicationException(response.status.value, "Unable to send typing status.")
        }
    }

    suspend fun read(id: String) {
        client.patch(ApiEndpoints.markConversationRead(id)).checked<JsonObject>()
    }

    suspend fun projectConversations(archived: Boolean = false, before: String? = null): ProjectConversationPage =
        client.get(ApiEndpoints.PROJECT_CONVERSATIONS) {
            parameter("view", if (archived) "archived" else "active")
            before?.let { parameter("before", it) }
        }.checked()

    suspend fun notifications(): NotificationFeed = client.get("/api/request-workflows/notifications").checked()
    suspend fun readNotification(id: String) { client.patch("/api/request-workflows/notifications/$id/read").checked<JsonObject>() }
    suspend fun readAll() { client.patch("/api/request-workflows/notifications/read-all").checked<JsonObject>() }
    suspend fun checkRequestAccess(id: String) { client.get("/api/request-workflows/$id").checked<JsonObject>() }

    /** The stream carries invalidations and generic typing signals, never message bodies. */
    suspend fun events(
        id: String,
        onTyping: suspend () -> Unit = {},
        changed: suspend () -> Unit
    ) {
        consumeConversationSse(client, ApiEndpoints.conversationStream(id)) { event ->
            when (event) {
                ConversationSseEvent.CONNECTED, ConversationSseEvent.MESSAGES_CHANGED -> changed()
                ConversationSseEvent.TYPING -> onTyping()
                ConversationSseEvent.RECONNECTING, ConversationSseEvent.ACCESS_REVOKED -> Unit
            }
        }
    }
}
