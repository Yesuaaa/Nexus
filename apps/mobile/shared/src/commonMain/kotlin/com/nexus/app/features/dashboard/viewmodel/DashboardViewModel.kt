package com.nexus.app.features.dashboard.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.nexus.app.features.booked_requests.api.BookedRequestsRepository
import com.nexus.app.features.conversations.api.ClientCommunicationRepository
import com.nexus.app.features.dashboard.model.*
import com.nexus.app.features.projects.api.ProjectsRepository
import com.nexus.app.features.workflow.api.WorkflowRepository
import com.nexus.app.features.workflow.model.ClientOutstandingAction
import io.ktor.http.decodeURLPart
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.*

/** Composes the same client endpoints used by the other mobile pages. */
class DashboardViewModel(
    private val projects: ProjectsRepository,
    private val requests: BookedRequestsRepository,
    private val communication: ClientCommunicationRepository,
    private val workflows: WorkflowRepository,
) : ViewModel() {
    private val mutable = MutableStateFlow(DashboardState())
    val state = mutable.asStateFlow()
    private var refresh: Job? = null

    fun load() {
        if (refresh?.isActive == true) return
        refresh = viewModelScope.launch {
            mutable.update { it.copy(loading = true, errors = emptySet()) }
            supervisorScope {
                val list = async { read("projects") {
                    val values = projects.listClientProjects()
                    mutable.update { it.copy(projects = values) }
                } }
                val calendar = async { read("calendar") {
                    val values = projects.calendar()
                    mutable.update { it.copy(events = values) }
                } }
                val bookings = async { read("requests") {
                    val values = requests.getClientRequests().getOrThrow()
                    mutable.update { it.copy(requests = values) }
                } }
                val actions = async { read("actions") {
                    val page = workflows.outstandingActions(1)
                    mutable.update { it.copy(actions = page.actions.map(::toDashboardAction), actionCount = page.total) }
                } }
                val inbox = async { read("team messages") {
                    val values = communication.conversations(false)
                    val messages = values.conversations.mapNotNull { row -> row.lastMessage?.takeIf { it.deletedAt == null }?.let { message ->
                        val title = row.acceptedDepartment?.head?.fullName ?: row.acceptedDepartment?.name ?: row.title
                        val sender = message.sender.fullName?.takeIf { it.isNotBlank() }
                        DashboardMessage(row.id, false, title, message.body ?: "Shared an attachment", message.createdAt,
                            row.unreadCount, initials(sender ?: title), sender)
                    } }
                    mutable.update { it.copy(messages = it.messages.filter { message -> message.project } + messages) }
                } }
                val team = async { read("project team") {
                    val values = communication.projectConversations()
                    val messages = values.conversations.mapNotNull { row -> row.lastMessage?.takeIf { it.deletedAt == null }?.let { message ->
                        val sender = message.sender.fullName?.takeIf { it.isNotBlank() }
                        DashboardMessage(row.id, true, row.name, message.body ?: if (message.deliverable != null) "Shared a deliverable" else "Shared an attachment", message.createdAt,
                            row.unreadCount, initials(sender ?: row.name), sender)
                    } }
                    mutable.update { it.copy(teams = values.conversations.associate { row -> row.id to row.participants.mapNotNull { person -> person.fullName?.let(::initials) } },
                        messages = it.messages.filter { message -> !message.project } + messages) }
                } }
                awaitAll(list, calendar, bookings, actions, inbox, team)
            }
            mutable.update { it.copy(loading = false, loaded = true) }
        }
    }

    private suspend fun <T> read(section: String, block: suspend () -> T): T? = try { block() }
    catch (error: CancellationException) { throw error }
    catch (_: Exception) { mutable.update { it.copy(errors = it.errors + section) }; null }
}

internal fun toDashboardAction(item: ClientOutstandingAction): DashboardAction {
    val context = listOfNotNull(
        item.service.takeIf { it.isNotBlank() },
        item.reference?.takeIf { it.isNotBlank() },
        item.reason.takeIf { it.isNotBlank() },
    ).joinToString(" · ")
    val deliverableProjectId = item.destination
        ?.takeIf { it.startsWith("/projects/") }
        ?.removePrefix("/projects/")
        ?.substringBefore("/")
        ?.let { runCatching { it.decodeURLPart() }.getOrDefault(it) }
        ?.takeIf { it.matches(Regex("[A-Za-z0-9_-]{1,80}")) }
    if (deliverableProjectId != null) {
        return DashboardAction(
            id = item.id,
            title = item.title.ifBlank { "Review your deliverable" },
            context = context,
            action = "Open deliverable",
            projectId = deliverableProjectId,
        )
    }
    if (item.id.startsWith("info:")) {
        return DashboardAction(
            id = item.id,
            title = item.title.ifBlank { "Provide the requested information" },
            context = context,
            action = "Review request",
            requestId = item.requestId,
        )
    }
    val (cta, docs) = when {
        item.id.startsWith("quotation:") -> "Review quotation" to true
        item.id.startsWith("agreement:") -> "Sign agreement" to true
        item.id.startsWith("payment:") -> "Complete payment" to true
        else -> "Provide details" to false
    }
    return DashboardAction(
        id = item.id,
        title = item.title.ifBlank { "Action required" },
        context = context,
        action = cta,
        workflowId = item.requestId,
        documents = docs,
    )
}

internal fun initials(name: String): String = name.trim().split(Regex("\\s+"))
    .take(2).mapNotNull { it.firstOrNull()?.uppercaseChar() }.joinToString("")
