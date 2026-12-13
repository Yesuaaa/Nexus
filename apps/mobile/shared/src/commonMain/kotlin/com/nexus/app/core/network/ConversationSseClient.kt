package com.nexus.app.core.network

import com.nexus.app.features.conversations.api.CommunicationException
import io.ktor.client.HttpClient
import io.ktor.client.plugins.timeout
import io.ktor.client.request.accept
import io.ktor.client.request.prepareGet
import io.ktor.client.statement.bodyAsChannel
import io.ktor.http.ContentType
import io.ktor.http.isSuccess
import io.ktor.utils.io.readUTF8Line

enum class ConversationSseEvent {
    CONNECTED,
    MESSAGES_CHANGED,
    TYPING,
    RECONNECTING,
    ACCESS_REVOKED
}

/**
 * Shared SSE stream consumer for request and project conversations.
 * Carries invalidation and generic typing signals (never sender identity or message bodies).
 */
suspend fun consumeConversationSse(
    client: HttpClient,
    url: String,
    onEvent: suspend (ConversationSseEvent) -> Unit
) {
    client.prepareGet(url) {
        timeout {
            requestTimeoutMillis = 70_000
            socketTimeoutMillis = 35_000
        }
        accept(ContentType.Text.EventStream)
    }.execute { response ->
        if (!response.status.isSuccess()) {
            throw CommunicationException(response.status.value, "Conversation unavailable")
        }
        val channel = response.bodyAsChannel()
        while (!channel.isClosedForRead) {
            val line = channel.readUTF8Line() ?: break
            when (line.trim()) {
                "event: access-revoked" -> {
                    onEvent(ConversationSseEvent.ACCESS_REVOKED)
                    throw CommunicationException(403, "Conversation access ended")
                }
                "event: reconnecting" -> {
                    onEvent(ConversationSseEvent.RECONNECTING)
                    return@execute
                }
                "event: connected" -> onEvent(ConversationSseEvent.CONNECTED)
                "event: messages-changed" -> onEvent(ConversationSseEvent.MESSAGES_CHANGED)
                "event: typing" -> onEvent(ConversationSseEvent.TYPING)
            }
        }
    }
}
