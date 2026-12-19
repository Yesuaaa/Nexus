package com.nexus.app.features.conversations.viewmodel

import com.nexus.app.features.workflow.api.WorkflowRepository
import com.nexus.app.core.files.SelectedFile
import com.nexus.app.features.booking.api.BookingGateway
import com.nexus.app.features.booking.model.SpecialistProfile
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.nexus.app.features.booking.model.newSubmissionKey
import com.nexus.app.features.conversations.api.*
import com.nexus.app.features.conversations.model.*
import com.nexus.app.features.projects.model.ProjectConversationPage
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlin.random.Random
import kotlin.time.Clock

data class ConversationsState(
    val archived: Boolean = false,
    val page: ConversationPage = ConversationPage(),
    val meetingBusy: Boolean = false,
    val meetingError: String? = null,
    val selectedBookingId: String? = null,
    val selectedWorkflow: com.nexus.app.features.workflow.model.ClientWorkflow? = null,
    val loading: Boolean = false,
    val error: String? = null,
    val id: String? = null,
    val attachments: List<ConversationAttachment> = emptyList(),
    val attachmentError: String? = null,
    val history: History? = null,
    val messages: List<ChatMessage> = emptyList(),
    val pending: List<PendingMessage> = emptyList(),
    val replyingTo: ChatMessage? = null,
    val editingMessage: ChatMessage? = null,
    val actionBusy: Boolean = false,
    val otherTyping: Boolean = false,
    val reconnecting: Boolean = false,
    val profile: SpecialistProfile? = null,
    val profileLoading: Boolean = false,
    val profileError: String? = null,
    val projectPage: ProjectConversationPage = ProjectConversationPage(),
)

class ConversationsViewModel(
    private val repository: ClientCommunicationRepository,
    private val booking: BookingGateway? = null,
    private val workflows: WorkflowRepository? = null
) : ViewModel() {
    private val mutable = MutableStateFlow(ConversationsState())
    val state = mutable.asStateFlow()
    private var listJob: Job? = null
    private var streamJob: Job? = null
    private var reconcileTickerJob: Job? = null
    private var typingExpiryJob: Job? = null
    private val historyMutex = Mutex()
    private var foreground = false
    private var lastTypingSentMs = 0L

    fun closeProfile() { mutable.update { it.copy(profile = null, profileLoading = false, profileError = null) } }

    fun profile() {
        val current = state.value
        val id = current.id ?: return
        val head = current.history?.conversation?.head ?: return
        mutable.update {
            it.copy(
                profile = SpecialistProfile(head.specialistId ?: head.id, head.fullName ?: "Department head", imageUrl = head.imageUrl),
                profileLoading = true,
                profileError = null
            )
        }
        val specialistId = head.specialistId
        val gateway = booking
        if (specialistId == null || gateway == null) {
            mutable.update { it.copy(profileLoading = false, profileError = "This specialist's public profile is not available yet.") }
            return
        }
        viewModelScope.launch {
            try {
                val request = gateway.request(current.history.selectedBookingId ?: id)
                val profile = gateway.specialistProfile(request.service.id, specialistId)
                if (state.value.id == id && state.value.profile != null) mutable.update { it.copy(profile = profile, profileLoading = false) }
            } catch (error: CancellationException) {
                throw error
            } catch (_: Exception) {
                if (state.value.id == id && state.value.profile != null) {
                    mutable.update { it.copy(profileLoading = false, profileError = "Couldn't load this profile. Please try again.") }
                }
            }
        }
    }

    fun setArchived(archived: Boolean) {
        refresh(archived = archived, more = false)
    }

    fun refresh(archived: Boolean = state.value.archived, more: Boolean = false) {
        val hasMoreRequests = state.value.page.nextCursor != null
        val hasMoreProjects = state.value.projectPage.nextCursor != null
        if (more && (state.value.loading || (!hasMoreRequests && !hasMoreProjects))) return
        listJob?.cancel()
        val reqBefore = if (more) state.value.page.nextCursor else null
        val projBefore = if (more) state.value.projectPage.nextCursor else null
        mutable.update { it.copy(archived = archived, loading = true, error = null) }
        listJob = viewModelScope.launch {
            try {
                coroutineScope {
                    val reqDeferred = if (!more || hasMoreRequests) {
                        async { repository.conversations(archived, reqBefore) }
                    } else null
                    val projDeferred = if (!more || hasMoreProjects) {
                        async { repository.projectConversations(archived, projBefore) }
                    } else null

                    val reqPage = reqDeferred?.await()
                    val projPage = projDeferred?.await()
                    mutable.update { current ->
                        val nextReqPage = if (reqPage != null) {
                            if (more) reqPage.copy(conversations = (current.page.conversations + reqPage.conversations).distinctBy { row -> row.id })
                            else reqPage
                        } else current.page
                        val nextProjPage = if (projPage != null) {
                            if (more) projPage.copy(conversations = (current.projectPage.conversations + projPage.conversations).distinctBy { row -> row.id })
                            else projPage
                        } else current.projectPage
                        current.copy(page = nextReqPage, projectPage = nextProjPage, loading = false)
                    }
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                mutable.update { it.copy(loading = false, error = e.message ?: "Unable to load conversations. Please try again.") }
            }
        }
    }

    fun hideArchivedConversation(conversationId: String) {
        viewModelScope.launch {
            try {
                repository.hideArchivedConversation(conversationId)
                mutable.update { current ->
                    current.copy(
                        page = current.page.copy(
                            conversations = current.page.conversations.filterNot { it.id == conversationId }
                        ),
                        error = null
                    )
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                mutable.update { it.copy(error = e.message ?: "Unable to hide this conversation.") }
            }
        }
    }

    fun clearMeetingError() { mutable.update { it.copy(meetingError = null) } }

    suspend fun requestMeetingReschedule(meeting: ConversationMeeting, startsAt: String, note: String): Boolean {
        val current = state.value
        val id = current.id ?: return false
        val history = current.history ?: return false
        if (current.meetingBusy || !history.canSend || history.archived || meeting.status != "SCHEDULED" || meeting.proposedStartsAt != null) return false
        mutable.update { it.copy(meetingBusy = true, meetingError = null) }
        return try {
            val saved = repository.requestMeetingReschedule(id, meeting, startsAt, note)
            if (state.value.id == id) mutable.update { latest ->
                latest.copy(history = latest.history?.let { loaded ->
                    loaded.copy(meetings = loaded.meetings.map { row -> if (row.id == saved.id) saved else row })
                })
            }
            true
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            if (state.value.id == id) mutable.update { it.copy(meetingError = e.message ?: "Unable to request a reschedule. Please retry.") }
            false
        } finally {
            if (state.value.id == id) mutable.update { it.copy(meetingBusy = false) }
        }
    }

    fun open(id: String) {
        stopRealtime()
        mutable.update {
            if (it.id == id) it
            else it.copy(
                id = id,
                meetingBusy = false,
                meetingError = null,
                selectedBookingId = null,
                selectedWorkflow = null,
                reconnecting = false,
                history = null,
                attachments = emptyList(),
                attachmentError = null,
                messages = emptyList(),
                pending = emptyList(),
                replyingTo = null,
                editingMessage = null,
                otherTyping = false,
                error = null
            )
        }
        if (foreground) connect()
    }

    fun selectBooking(bookingId: String) {
        if (state.value.selectedBookingId == bookingId) return
        mutable.update {
            it.copy(
                selectedBookingId = bookingId,
                selectedWorkflow = null,
                history = it.history?.copy(selectedBookingId = bookingId),
                attachments = emptyList(),
                attachmentError = null
            )
        }
        refreshAttachments()
    }

    fun foreground(active: Boolean) {
        foreground = active
        stopRealtime()
        if (active && state.value.id != null) connect()
        else if (active) refresh()
    }

    fun close() {
        stopRealtime()
        mutable.update {
            it.copy(
                id = null,
                history = null,
                attachments = emptyList(),
                attachmentError = null,
                messages = emptyList(),
                pending = emptyList(),
                replyingTo = null,
                editingMessage = null,
                otherTyping = false
            )
        }
        refresh()
    }

    fun startReply(message: ChatMessage) {
        if (message.deletedAt != null || state.value.history?.canSend != true) return
        mutable.update { it.copy(replyingTo = message, editingMessage = null) }
    }

    fun startEdit(message: ChatMessage) {
        if (message.deletedAt != null || state.value.history?.canSend != true) return
        mutable.update { it.copy(editingMessage = message, replyingTo = null) }
    }

    fun clearComposerMode() {
        mutable.update { it.copy(replyingTo = null, editingMessage = null) }
    }

    fun submitEdit(newBody: String) {
        val current = state.value
        val conversationId = current.id ?: return
        val target = current.editingMessage ?: return
        val trimmed = newBody.trim()
        if (trimmed.isBlank() || trimmed.length > 4000 || '\u0000' in trimmed || current.actionBusy) return
        mutable.update { it.copy(actionBusy = true, error = null) }
        viewModelScope.launch {
            try {
                val updated = repository.editMessage(conversationId, target.id, trimmed)
                if (state.value.id == conversationId) {
                    mutable.update { st ->
                        val merged = mergeMessages(st.messages, listOf(updated))
                        st.copy(
                            messages = merged,
                            editingMessage = null,
                            actionBusy = false,
                            page = updateInboxLastMessage(st.page, conversationId, updated)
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

    fun unsendMessage(message: ChatMessage) {
        val current = state.value
        val conversationId = current.id ?: return
        if (current.actionBusy || message.deletedAt != null) return
        mutable.update { it.copy(actionBusy = true, error = null) }
        viewModelScope.launch {
            try {
                val updated = repository.deleteMessage(conversationId, message.id)
                if (state.value.id == conversationId) {
                    mutable.update { st ->
                        val merged = mergeMessages(st.messages, listOf(updated))
                        st.copy(
                            messages = merged,
                            replyingTo = if (st.replyingTo?.id == message.id) null else st.replyingTo,
                            editingMessage = if (st.editingMessage?.id == message.id) null else st.editingMessage,
                            actionBusy = false,
                            page = updateInboxLastMessage(st.page, conversationId, updated)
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

    fun onDraftChanged(text: String) {
        val current = state.value
        val conversationId = current.id ?: return
        if (text.isBlank() || current.history?.canSend != true) return
        val now = Clock.System.now().toEpochMilliseconds()
        if (now - lastTypingSentMs < MessageActionRules.TYPING_OUTBOUND_THROTTLE_MS) return
        lastTypingSentMs = now
        viewModelScope.launch {
            runCatching { repository.sendTyping(conversationId) }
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

    private fun connect() {
        val id = state.value.id ?: return
        reconcileTickerJob = viewModelScope.launch {
            while (isActive) {
                withContext(Dispatchers.Default) {
                    delay(MessageActionRules.SSE_RECONCILE_INTERVAL_MS)
                }
                if (state.value.id != id) break
                try {
                    reconcile(id)
                } catch (e: CancellationException) {
                    throw e
                } catch (e: CommunicationException) {
                    if (e.status in setOf(401, 403, 404)) {
                        handleAccessRevoked(e.message)
                        break
                    }
                } catch (_: Exception) {
                    // Stream reconnect loop handles transient connectivity errors.
                }
            }
        }
        streamJob = viewModelScope.launch {
            var attempt = 0
            while (isActive) {
                try {
                    reconcile(id)
                    mutable.update { it.copy(reconnecting = false, error = null) }
                    attempt = 0
                    repository.events(
                        id = id,
                        onTyping = { handleInboundTyping() }
                    ) {
                        reconcile(id)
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
                attachments = emptyList(),
                attachmentError = null,
                messages = emptyList(),
                pending = emptyList(),
                replyingTo = null,
                editingMessage = null,
                otherTyping = false,
                reconnecting = false,
                error = message
            )
        }
    }

    private suspend fun reconcile(id: String, older: Boolean = false) = historyMutex.withLock {
        val previousVersion = state.value.history?.messageHistoryVersion
        val cachedIds = state.value.messages.map { it.id }
        val before = if (older) state.value.history?.nextCursor ?: return@withLock else null
        val history = repository.history(id, before, state.value.selectedBookingId)
        if (state.value.id != id) return@withLock
        var incoming = history.messages
        var cursor = history.nextCursor
        val oldestKnown = state.value.messages.firstOrNull()?.id
        while (!older && cursor != null && oldestKnown != null && incoming.none { it.id == oldestKnown }) {
            val page = repository.history(id, cursor, state.value.selectedBookingId)
            incoming = page.messages + incoming
            cursor = page.nextCursor
        }
        // If messageHistoryVersion advanced, batch-refresh older cached messages (<= 50 per request)
        // so edits and tombstones on earlier pages stay in sync.
        val refreshedOlder = if (!older && previousVersion != null && history.messageHistoryVersion > previousVersion && cachedIds.isNotEmpty()) {
            val incomingIds = incoming.map { it.id }.toSet()
            val staleIds = cachedIds.filterNot { it in incomingIds }
            if (staleIds.isNotEmpty()) {
                runCatching { repository.refreshMessages(id, staleIds) }.getOrDefault(emptyList())
            } else emptyList()
        } else emptyList()

        mutable.update {
            val messages = mergeMessages(it.messages, incoming + refreshedOlder)
            val selected = it.selectedBookingId?.takeIf { selected ->
                history.conversation?.bookings?.any { booking -> booking.id == selected } == true
            } ?: history.selectedBookingId
            val lastMsg = messages.lastOrNull()
            it.copy(
                selectedBookingId = selected,
                history = history.copy(
                    selectedBookingId = selected,
                    nextCursor = if (older) history.nextCursor else if (it.history != null) it.history.nextCursor else cursor
                ),
                messages = messages,
                pending = reconcilePending(it.pending, messages),
                page = if (lastMsg != null) updateInboxLastMessage(it.page, id, lastMsg) else it.page,
                error = null
            )
        }
        refreshAttachments(id, state.value.history ?: history)
        try {
            repository.read(id)
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            // Read receipts must not turn successfully loaded messages into a connection error.
        }
    }

    private fun updateInboxLastMessage(page: ConversationPage, conversationId: String, message: ChatMessage): ConversationPage =
        page.copy(
            conversations = page.conversations.map { row ->
                if (row.id == conversationId && (row.lastMessage == null || row.lastMessage.id == message.id || message.createdAt >= row.updatedAt)) {
                    row.copy(lastMessage = message, updatedAt = maxOf(row.updatedAt, message.createdAt))
                } else row
            }
        )

    private suspend fun refreshAttachments(conversationId: String, history: History) {
        val gateway = workflows ?: return
        val selectedBookingId = state.value.selectedBookingId ?: history.selectedBookingId
        val ids = listOfNotNull(selectedBookingId)
        var selectedWorkflow: com.nexus.app.features.workflow.model.ClientWorkflow? = null
        val attachments = mutableListOf<ConversationAttachment>()
        var failed = false
        for (requestId in ids.distinct()) {
            try {
                val workflow = gateway.get(requestId)
                selectedWorkflow = workflow
                attachments += workflow.files.map { ConversationAttachment(requestId, workflow.request.serviceName, it) }
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                failed = true
            }
        }
        if (state.value.id == conversationId && state.value.selectedBookingId == selectedBookingId) {
            mutable.update {
                it.copy(
                    selectedWorkflow = if (failed) it.selectedWorkflow else selectedWorkflow,
                    attachments = if (failed) it.attachments else attachments,
                    attachmentError = if (failed) "Couldn't load attachments for this booking. Please retry." else null
                )
            }
        }
    }

    fun refreshAttachments() {
        val current = state.value
        val conversationId = current.id ?: return
        val history = current.history ?: return
        viewModelScope.launch { historyMutex.withLock { refreshAttachments(conversationId, history) } }
    }

    suspend fun attachmentContent(attachment: ConversationAttachment): SelectedFile =
        requireNotNull(workflows).download(attachment.requestId, attachment.file)

    fun older() {
        val id = state.value.id ?: return
        viewModelScope.launch { attempt { reconcile(id, true) } }
    }

    fun send(body: String) {
        if (body.isBlank() || body.length > 4000 || '\u0000' in body || state.value.history?.canSend != true) return
        val replyTarget = state.value.replyingTo
        val pending = PendingMessage(
            clientMessageId = newSubmissionKey(),
            body = body.trim(),
            bookingId = state.value.selectedBookingId,
            replyToId = replyTarget?.id,
            replyToPreview = replyTarget?.let {
                ReplyPreview(id = it.id, body = it.body, deletedAt = it.deletedAt, sender = it.sender)
            }
        )
        mutable.update { it.copy(pending = it.pending + pending, replyingTo = null) }
        deliver(pending)
    }

    fun retry(pending: PendingMessage) {
        if (pending.failed && state.value.history?.canSend == true) deliver(pending)
    }

    private fun deliver(pending: PendingMessage) {
        val id = state.value.id ?: return
        mutable.update {
            it.copy(
                pending = it.pending.map { row ->
                    if (row.clientMessageId == pending.clientMessageId) row.copy(failed = false, failureReason = null) else row
                }
            )
        }
        viewModelScope.launch {
            try {
                val message = repository.send(
                    id,
                    SendMessage(
                        body = pending.body,
                        clientMessageId = pending.clientMessageId,
                        bookingId = pending.bookingId,
                        replyToId = pending.replyToId
                    )
                )
                if (state.value.id == id) {
                    mutable.update {
                        val messages = mergeMessages(it.messages, listOf(message))
                        it.copy(
                            messages = messages,
                            pending = reconcilePending(it.pending, messages),
                            page = updateInboxLastMessage(it.page, id, message)
                        )
                    }
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                if (state.value.id == id) {
                    mutable.update {
                        it.copy(
                            pending = it.pending.map { row ->
                                if (row.clientMessageId == pending.clientMessageId) {
                                    row.copy(
                                        failed = true,
                                        failureReason = (e as? CommunicationException)?.message
                                            ?: "Couldn't reach the server. Check your connection and retry.",
                                    )
                                } else row
                            }
                        )
                    }
                }
            }
        }
    }

    private suspend fun attempt(block: suspend () -> Unit) {
        try {
            block()
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            mutable.update { it.copy(error = e.message) }
        }
    }
}
