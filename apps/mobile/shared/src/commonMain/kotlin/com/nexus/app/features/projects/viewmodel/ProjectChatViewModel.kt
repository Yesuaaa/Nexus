package com.nexus.app.features.projects.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.nexus.app.features.booking.model.newSubmissionKey
import com.nexus.app.features.conversations.api.CommunicationException
import com.nexus.app.features.conversations.model.MessageActionRules
import com.nexus.app.features.conversations.model.PendingMessage
import com.nexus.app.features.conversations.model.ReplyPreview
import com.nexus.app.features.projects.api.ProjectsRepository
import com.nexus.app.features.projects.model.*
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlin.random.Random
import kotlin.time.Clock

data class ProjectChatState(
    val projectId: String? = null,
    val history: ProjectChatHistory? = null,
    val pending: List<PendingMessage> = emptyList(),
    val replyingTo: ProjectChatMessage? = null,
    val editingMessage: ProjectChatMessage? = null,
    val loading: Boolean = false,
    val actionBusy: Boolean = false,
    val otherTyping: Boolean = false,
    val reconnecting: Boolean = false,
    val error: String? = null,
    val sentCount: Int = 0,
)

class ProjectChatViewModel(private val repository: ProjectsRepository) : ViewModel() {
    private val mutable = MutableStateFlow(ProjectChatState())
    val state = mutable.asStateFlow()

    private val mutex = Mutex()
    private var streamJob: Job? = null
    private var reconcileTickerJob: Job? = null
    private var typingExpiryJob: Job? = null
    private var activeProjectId: String? = null
    private var activeSessionGeneration: Long? = null
    private var foreground = false
    private var lastTypingSentMs = 0L

    fun open(id: String, sessionGeneration: Long? = null) {
        if (activeProjectId != id || (sessionGeneration != null && activeSessionGeneration != null && activeSessionGeneration != sessionGeneration)) {
            stopRealtime()
            activeProjectId = id
            activeSessionGeneration = sessionGeneration
            mutable.value = ProjectChatState(projectId = id)
        } else if (sessionGeneration != null) {
            activeSessionGeneration = sessionGeneration
        }
        if (foreground) connect(id)
    }

    fun onSessionChanged(sessionGeneration: Long) {
        if (activeSessionGeneration != null && activeSessionGeneration != sessionGeneration) {
            stopRealtime()
            activeProjectId = null
            activeSessionGeneration = sessionGeneration
            mutable.value = ProjectChatState()
        }
    }

    fun foreground(id: String, active: Boolean, sessionGeneration: Long? = null) {
        foreground = active
        if (sessionGeneration != null && activeSessionGeneration != null && activeSessionGeneration != sessionGeneration) {
            onSessionChanged(sessionGeneration)
        }
        if (active) {
            open(id, sessionGeneration)
            connect(id)
        } else {
            stopRealtime()
        }
    }

    fun refresh(id: String, older: Boolean = false) {
        viewModelScope.launch {
            try {
                reconcile(id, older)
            } catch (e: CancellationException) {
                throw e
            } catch (e: CommunicationException) {
                if (e.status in setOf(401, 403, 404)) {
                    handleAccessRevoked(e.message)
                } else {
                    mutable.update { it.copy(error = e.message) }
                }
            } catch (e: Exception) {
                mutable.update { it.copy(error = e.message ?: "Unable to load messages") }
            }
        }
    }

    fun startReply(message: ProjectChatMessage) {
        if (message.deletedAt != null || !message.canReply || state.value.history?.canSend != true) return
        mutable.update { it.copy(replyingTo = message, editingMessage = null) }
    }

    fun startEdit(message: ProjectChatMessage) {
        if (message.deletedAt != null || message.deliverable != null || state.value.history?.canSend != true) return
        mutable.update { it.copy(editingMessage = message, replyingTo = null) }
    }

    fun clearComposerMode() {
        mutable.update { it.copy(replyingTo = null, editingMessage = null) }
    }

    fun submitEdit(id: String, newBody: String) {
        val current = state.value
        val target = current.editingMessage ?: return
        val trimmed = newBody.trim()
        if (trimmed.isBlank() || trimmed.length > 4000 || '\u0000' in trimmed || current.actionBusy) return
        mutable.update { it.copy(actionBusy = true, error = null) }
        viewModelScope.launch {
            try {
                val updated = repository.editMessage(id, target.id, trimmed)
                if (activeProjectId == id) {
                    mutable.update { st ->
                        val messages = mergeProjectMessages(st.history?.messages.orEmpty(), listOf(updated))
                        st.copy(
                            history = st.history?.copy(messages = messages),
                            editingMessage = null,
                            actionBusy = false
                        )
                    }
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                mutable.update { it.copy(actionBusy = false, error = e.message ?: "Unable to edit message.") }
            }
        }
    }

    fun unsendMessage(id: String, message: ProjectChatMessage) {
        val current = state.value
        if (current.actionBusy || message.deletedAt != null || message.deliverable != null) return
        mutable.update { it.copy(actionBusy = true, error = null) }
        viewModelScope.launch {
            try {
                val updated = repository.deleteMessage(id, message.id)
                if (activeProjectId == id) {
                    mutable.update { st ->
                        val messages = mergeProjectMessages(st.history?.messages.orEmpty(), listOf(updated))
                        st.copy(
                            history = st.history?.copy(messages = messages),
                            replyingTo = if (st.replyingTo?.id == message.id) null else st.replyingTo,
                            editingMessage = if (st.editingMessage?.id == message.id) null else st.editingMessage,
                            actionBusy = false
                        )
                    }
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                mutable.update { it.copy(actionBusy = false, error = e.message ?: "Unable to unsend message.") }
            }
        }
    }

    fun onDraftChanged(id: String, text: String) {
        if (text.isBlank() || state.value.history?.canSend != true) return
        val now = Clock.System.now().toEpochMilliseconds()
        if (now - lastTypingSentMs < MessageActionRules.TYPING_OUTBOUND_THROTTLE_MS) return
        lastTypingSentMs = now
        viewModelScope.launch {
            runCatching { repository.sendTyping(id) }
        }
    }

    fun send(id: String, text: String) {
        val current = state.value
        if (current.history?.canSend != true) return
        val body = text.trim()
        if (body.isBlank() || body.length > 4000 || '\u0000' in body) return
        val replyTarget = current.replyingTo
        val pending = PendingMessage(
            clientMessageId = newSubmissionKey(),
            body = body,
            replyToId = replyTarget?.id,
            replyToPreview = replyTarget?.let {
                ReplyPreview(id = it.id, body = it.body, deletedAt = it.deletedAt, sender = it.sender)
            }
        )
        mutable.update { it.copy(pending = it.pending + pending, replyingTo = null, error = null) }
        deliver(id, pending)
    }

    fun retry(id: String, pending: PendingMessage) {
        if (pending.failed && state.value.history?.canSend == true) {
            deliver(id, pending)
        }
    }

    private fun deliver(id: String, pending: PendingMessage) {
        mutable.update { st ->
            st.copy(
                pending = st.pending.map { row ->
                    if (row.clientMessageId == pending.clientMessageId) row.copy(failed = false, failureReason = null) else row
                }
            )
        }
        viewModelScope.launch {
            try {
                val message = repository.send(id, pending.body, pending.clientMessageId, pending.replyToId)
                if (activeProjectId == id || state.value.projectId == id || activeProjectId == null) {
                    mutable.update { current ->
                        val messages = mergeProjectMessages(current.history?.messages.orEmpty(), listOf(message))
                        current.copy(
                            history = current.history?.copy(messages = messages),
                            pending = reconcileProjectPending(current.pending, messages),
                            sentCount = current.sentCount + 1
                        )
                    }
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                mutable.update { current ->
                    val disableSend = e is CommunicationException && (e.status == 403 || e.status == 409)
                    current.copy(
                        history = if (disableSend) current.history?.copy(canSend = false) else current.history,
                        pending = current.pending.map { row ->
                            if (row.clientMessageId == pending.clientMessageId) {
                                row.copy(
                                    failed = true,
                                    failureReason = (e as? CommunicationException)?.message
                                        ?: "Message could not be sent. Retry to confirm delivery."
                                )
                            } else row
                        }
                    )
                }
            }
        }
    }

    private fun handleInboundTyping() {
        mutable.update { it.copy(otherTyping = true) }
        typingExpiryJob?.cancel()
        typingExpiryJob = viewModelScope.launch {
            delay(MessageActionRules.TYPING_INBOUND_EXPIRY_MS)
            mutable.update { it.copy(otherTyping = false) }
        }
    }

    private fun stopRealtime() {
        streamJob?.cancel()
        streamJob = null
        reconcileTickerJob?.cancel()
        reconcileTickerJob = null
        typingExpiryJob?.cancel()
        typingExpiryJob = null
    }

    private fun connect(id: String) {
        stopRealtime()
        reconcileTickerJob = viewModelScope.launch {
            while (isActive) {
                kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.Default) {
                    delay(MessageActionRules.SSE_RECONCILE_INTERVAL_MS)
                }
                if (activeProjectId != id) break
                try {
                    reconcile(id, older = false)
                } catch (e: CancellationException) {
                    throw e
                } catch (e: CommunicationException) {
                    if (e.status in setOf(401, 403, 404)) {
                        handleAccessRevoked(e.message)
                        break
                    }
                } catch (_: Exception) {
                    // Handled by stream reconnect loop.
                }
            }
        }
        streamJob = viewModelScope.launch {
            var attempt = 0
            while (isActive) {
                try {
                    reconcile(id, older = false)
                    mutable.update { it.copy(reconnecting = false, error = null) }
                    attempt = 0
                    repository.events(
                        id = id,
                        onTyping = { handleInboundTyping() }
                    ) {
                        reconcile(id, older = false)
                        mutable.update { it.copy(reconnecting = false) }
                        attempt = 0
                    }
                } catch (e: CancellationException) {
                    throw e
                } catch (e: Exception) {
                    if (e is CommunicationException && e.status in setOf(401, 403, 404)) {
                        handleAccessRevoked(e.message)
                        return@launch
                    }
                    mutable.update { it.copy(error = "Connection interrupted. Retrying...") }
                }
                mutable.update { it.copy(reconnecting = true) }
                val delayMs = MessageActionRules.computeReconnectDelayMs(attempt, Random.nextDouble())
                attempt++
                delay(delayMs)
            }
        }
    }

    private fun handleAccessRevoked(message: String?) {
        stopRealtime()
        mutable.update {
            it.copy(
                history = null,
                pending = emptyList(),
                replyingTo = null,
                editingMessage = null,
                otherTyping = false,
                reconnecting = false,
                error = message ?: "Conversation access ended"
            )
        }
    }

    private suspend fun reconcile(id: String, older: Boolean) = mutex.withLock {
        val currentState = state.value
        val previousVersion = currentState.history?.messageHistoryVersion
        val cachedIds = currentState.history?.messages.orEmpty().map { it.id }
        val cursor = if (older) currentState.history?.nextCursor ?: return@withLock else null
        mutable.update { it.copy(loading = true) }
        try {
            val history = repository.history(id, cursor)
            val refreshedOlder = if (!older && previousVersion != null && history.messageHistoryVersion > previousVersion && cachedIds.isNotEmpty()) {
                val incomingIds = history.messages.map { it.id }.toSet()
                val staleIds = cachedIds.filterNot { it in incomingIds }
                if (staleIds.isNotEmpty()) {
                    runCatching { repository.refreshMessages(id, staleIds) }.getOrDefault(emptyList())
                } else emptyList()
            } else emptyList()

            mutable.update { current ->
                val messages = mergeProjectMessages(current.history?.messages.orEmpty(), history.messages + refreshedOlder)
                current.copy(
                    projectId = id,
                    history = history.copy(
                        messages = messages,
                        nextCursor = if (older || current.history == null) history.nextCursor else current.history.nextCursor
                    ),
                    pending = reconcileProjectPending(current.pending, messages),
                    error = null
                )
            }
            if (!older) {
                runCatching { repository.markRead(id) }
            }
        } finally {
            mutable.update { it.copy(loading = false) }
        }
    }
}
