package com.nexus.app.features.projects.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.nexus.app.features.booking.model.newSubmissionKey
import com.nexus.app.features.conversations.api.CommunicationException
import com.nexus.app.features.projects.api.ProjectsRepository
import com.nexus.app.features.projects.model.*
import kotlinx.coroutines.*
import com.nexus.app.features.conversations.model.*
import kotlinx.coroutines.launch
import kotlinx.coroutines.flow.*

data class ProjectChatState(
    val replying: ReplyReference? = null, val actionBusy: Boolean = false,
    val history: ProjectChatHistory? = null, val loading: Boolean = false, val sending: Boolean = false,
    val error: String? = null, val pendingBody: String? = null, val sentCount: Int = 0,
)
class ProjectChatViewModel(private val repository: ProjectsRepository) : ViewModel() {
    private val mutable = MutableStateFlow(ProjectChatState())
    val state = mutable.asStateFlow()
    private var pendingKey: String? = null
    private var pendingReply: String? = null
    private var activeId: String? = null
    private var foreground = false
    val typing = ChatTyping(viewModelScope, { repository.actions.typing(it) })
    fun typed(id: String) { typing.outbound(id, foreground && state.value.history?.canSend == true) }
    fun reply(message: ProjectChatMessage?) { mutable.update { it.copy(replying = message?.let { row -> ReplyReference(row.id, row.body, row.deletedAt, row.sender) }) } }
    fun change(id: String, messageId: String, body: String?, done: () -> Unit = {}) {
        if(state.value.actionBusy || state.value.history?.canSend != true) return
        mutable.update { it.copy(actionBusy = true) }
        viewModelScope.launch {
            try {
                val message = repository.actions.changeProject(id, messageId, body)
                if(activeId == id) { mutable.update { it.copy(history = it.history?.copy(messages = mergeProjectMessages(it.history.messages, listOf(message)))) }; done() }
            } catch(e: CancellationException) {throw e}
            catch(e: Exception) {mutable.update {it.copy(error = e.message)}}
            finally {mutable.update {it.copy(actionBusy = false)}}
        }
    }
    suspend fun observe(id: String) = coroutineScope {
        if(activeId != id) { mutable.value = ProjectChatState(); pendingKey = null; pendingReply = null; typing.clear() }
        activeId = id
        foreground = true
        refresh(id)
        try {
            launch { while(isActive) { delay(30_000); refresh(id) } }
            var backoff = 1_000L
            while(isActive) {
                try {
                    repository.actions.events(id) { event ->
                        if(event == "typing") typing.received() else refresh(id)
                        backoff = 1_000L
                    }
                } catch(e: CancellationException) {throw e}
                catch(e: CommunicationException) {
                    if(e.status in setOf(401,403,404)) { mutable.update { it.copy(history = null, pendingBody = null, replying = null, error = e.message) }; cancel(); return@coroutineScope }
                }
                catch(_: Exception) { mutable.update { it.copy(error = "Connection interrupted. Reconnecting…") } }
                delay(backoff + kotlin.random.Random.nextLong(0,250))
                backoff = (backoff * 2).coerceAtMost(30_000)
            }
        } finally { foreground = false; typing.clear() }
    }
    fun refresh(id: String, older: Boolean = false) {
        if(activeId == null) activeId = id
        if(activeId != id) { activeId = id; mutable.value = ProjectChatState(); pendingKey = null; pendingReply = null; typing.clear() }
        if (mutable.value.loading || mutable.value.sending) return
        val cursor = if (older) mutable.value.history?.nextCursor ?: return else null
        mutable.update { it.copy(loading = true, error = null) }
        viewModelScope.launch {
            try {
                val history = repository.history(id, cursor)
                val cachedIds = if(older) emptyList() else state.value.history?.messages.orEmpty().map { it.id }
                val updates = repository.actions.refreshProject(id, cachedIds)
                if(activeId != id) return@launch
                mutable.update { current ->
                    val messages = (current.history?.messages.orEmpty().filter { it.id !in cachedIds || updates.any { updated -> updated.id == it.id } } + history.messages + updates).associateBy { it.id }.values.sortedWith(compareBy<ProjectChatMessage> { it.createdAt }.thenBy { it.id })
                    current.copy(history = history.copy(messages = messages, nextCursor = if (older || current.history == null) history.nextCursor else current.history.nextCursor))
                }
                if (!older) repository.markRead(id)
            } catch (e: CancellationException) { throw e }
            catch (e: CommunicationException) {
                mutable.update { it.copy(history = if (e.status in setOf(401, 403, 404)) null else it.history, error = e.message) }
            }
            catch (e: Exception) { mutable.update { it.copy(error = e.message ?: "Unable to load messages") } }
            finally { mutable.update { it.copy(loading = false) } }
        }
    }
    fun send(id: String, text: String) {
        if (mutable.value.loading || mutable.value.sending || mutable.value.history?.canSend != true) return
        val body = mutable.value.pendingBody ?: text.trim()
        if (body.isBlank() || body.length > 4000) return
        val key = pendingKey ?: newSubmissionKey().also { pendingKey = it; pendingReply = state.value.replying?.id }
        mutable.update { it.copy(sending = true, error = null, pendingBody = body) }
        viewModelScope.launch {
            try {
                val message = repository.send(id, body, key, pendingReply)
                pendingKey = null
                pendingReply = null
                if(activeId != id) return@launch
                mutable.update { current ->
                    val history = current.history
                    val messages = (history?.messages.orEmpty() + message).distinctBy { it.id }.sortedWith(compareBy<ProjectChatMessage> { it.createdAt }.thenBy { it.id })
                    current.copy(history = history?.copy(messages = messages), pendingBody = null, replying = null, sentCount = current.sentCount + 1)
                }
            } catch (e: CancellationException) { throw e }
            catch (e: CommunicationException) {
                if (e.status in 400..499) {
                    pendingKey = null
                    mutable.update { it.copy(pendingBody = null, history = it.history?.copy(canSend = false)) }
                }
                mutable.update { it.copy(error = e.message) }
            }
            catch (e: Exception) { mutable.update { it.copy(error = e.message ?: "Message could not be sent. Retry to confirm delivery.") } }
            finally { mutable.update { it.copy(sending = false) } }
        }
    }
}
