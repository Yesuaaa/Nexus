package com.nexus.app.features.conversations.api

import com.nexus.app.features.conversations.model.ChatMessage
import com.nexus.app.features.projects.model.ProjectChatMessage
import io.ktor.client.HttpClient
import io.ktor.client.call.body
import io.ktor.client.plugins.timeout
import io.ktor.client.request.*
import io.ktor.client.statement.*
import io.ktor.http.*
import io.ktor.utils.io.*
import kotlinx.serialization.json.*

class ChatActionsRepository(private val client: HttpClient, private val path: String) {
    private val json = Json { ignoreUnknownKeys = true }
    private suspend fun HttpResponse.checked(): JsonObject {
        if(!status.isSuccess()) {
            val message = try { body<JsonObject>()["error"]?.jsonPrimitive?.content }
                catch (error: kotlinx.coroutines.CancellationException) { throw error }
                catch (_: Exception) { null }
            throw CommunicationException(status.value, message ?: "Conversation unavailable.")
        }
        return body()
    }
    private suspend inline fun <reified T> refresh(id: String, ids: List<String>): List<T> = ids.distinct().chunked(50).flatMap { batch ->
        val result = client.get("$path/$id/messages") { parameter("ids", batch.joinToString(",")) }.checked()
        json.decodeFromJsonElement<List<T>>(result.getValue("messages"))
    }
    suspend fun refreshRequest(id: String, ids: List<String>): List<ChatMessage> = refresh(id, ids)
    suspend fun refreshProject(id: String, ids: List<String>): List<ProjectChatMessage> = refresh(id, ids)
    private suspend inline fun <reified T> change(id: String, messageId: String, body: String?): T {
        val response = if(body == null) client.delete("$path/$id/messages/$messageId") else client.patch("$path/$id/messages/$messageId") { setBody(buildJsonObject { put("body", body.trim()) }) }
        return json.decodeFromJsonElement(response.checked().getValue("message"))
    }
    suspend fun changeRequest(id: String, messageId: String, body: String?): ChatMessage = change(id, messageId, body)
    suspend fun changeProject(id: String, messageId: String, body: String?): ProjectChatMessage = change(id, messageId, body)
    suspend fun typing(id: String) { client.post("$path/$id/typing").checked() }
    suspend fun hide(id: String) { client.delete("$path/$id").checked() }

    suspend fun events(id: String, event: suspend (String) -> Unit) {
        client.prepareGet("$path/$id/events") {
            timeout { requestTimeoutMillis = 70_000; socketTimeoutMillis = 35_000 }
            accept(ContentType.Text.EventStream)
        }.execute { response ->
            if(!response.status.isSuccess()) throw CommunicationException(response.status.value, "Conversation unavailable.")
            val channel = response.bodyAsChannel()
            var name = ""
            while(!channel.isClosedForRead) {
                val line = channel.readUTF8Line() ?: break
                if(line.startsWith("event:")) name = line.substringAfter(':').trim()
                if(line.isEmpty()) {
                    when(name) {
                        "access-revoked" -> throw CommunicationException(403, "Conversation access ended.")
                        "reconnecting" -> return@execute
                        "connected", "messages-changed", "typing" -> event(name)
                    }
                    name = ""
                }
            }
        }
    }
}
