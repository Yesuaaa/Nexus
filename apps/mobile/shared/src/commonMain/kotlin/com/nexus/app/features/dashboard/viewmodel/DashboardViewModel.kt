package com.nexus.app.features.dashboard.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.nexus.app.features.booked_requests.api.BookedRequestsRepository
import com.nexus.app.features.booking.model.RequestFilters
import com.nexus.app.features.conversations.api.ClientCommunicationRepository
import com.nexus.app.features.dashboard.model.*
import com.nexus.app.features.projects.api.ProjectsRepository
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit

/** Composes the same client endpoints used by the other mobile pages. */
class DashboardViewModel(
    private val projects: ProjectsRepository,
    private val requests: BookedRequestsRepository,
    private val communication: ClientCommunicationRepository,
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
                    val limit = Semaphore(3)
                    val reviews = values.filter { it.status in setOf("IN_PROGRESS", "ON_HOLD") && it.deliverableCount > 0 }
                        .map { summary -> async { limit.withPermit {
                            read("deliverables") {
                                val detail = projects.get(summary.id)
                                detail.deliverables.filter { deliverable ->
                                    deliverable.clientReviews.firstOrNull()?.takeIf { it.workflowFileId == deliverable.workflowFile.id } == null
                                }.map { deliverable -> DashboardAction("Review your deliverable", "${detail.name} · ${deliverable.title}", "Open deliverable", projectId = detail.id) }
                            }.orEmpty()
                        } } }.awaitAll().flatten()
                    mutable.update { it.copy(deliverables = reviews) }
                } }
                val calendar = async { read("calendar") {
                    val values = projects.calendar()
                    mutable.update { it.copy(events = values) }
                } }
                val bookings = async { read("requests") {
                    val values = requests.getClientRequests().getOrThrow()
                    mutable.update { it.copy(requests = values) }
                } }
                val input = async { read("needs input") {
                    val values = requests.getClientRequests(RequestFilters(status = "AWAITING_CLIENT_INFO")).getOrThrow()
                    mutable.update { it.copy(inputRequests = values.requests, inputRequestCount = values.total) }
                } }
                val inbox = async { read("team messages") {
                    val values = communication.conversations(false)
                    val messages = values.conversations.mapNotNull { row -> row.lastMessage?.takeIf { it.deletedAt == null }?.let { message ->
                        val title = row.acceptedDepartment?.head?.fullName ?: row.acceptedDepartment?.name ?: row.title
                        DashboardMessage(row.id, false, title, message.body ?: "Shared an attachment", message.createdAt,
                            row.unreadCount, initials(title))
                    } }
                    mutable.update { it.copy(messages = it.messages.filter { message -> message.project } + messages) }
                } }
                val team = async { read("project team") {
                    val values = communication.projectConversations()
                    val messages = values.conversations.mapNotNull { row -> row.lastMessage?.let { message ->
                        DashboardMessage(row.id, true, row.name, message.body ?: "Shared a deliverable", message.createdAt,
                            row.unreadCount, initials(row.name))
                    } }
                    mutable.update { it.copy(teams = values.conversations.associate { row -> row.id to row.participants.mapNotNull { person -> person.fullName?.let(::initials) } },
                        messages = it.messages.filter { message -> !message.project } + messages) }
                } }
                awaitAll(list, calendar, bookings, input, inbox, team)
            }
            mutable.update { it.copy(loading = false, loaded = true) }
        }
    }

    private suspend fun <T> read(section: String, block: suspend () -> T): T? = try { block() }
    catch (error: CancellationException) { throw error }
    catch (_: Exception) { mutable.update { it.copy(errors = it.errors + section) }; null }
}

private fun initials(name: String): String = name.trim().split(Regex("\\s+"))
    .take(2).mapNotNull { it.firstOrNull()?.uppercaseChar() }.joinToString("")
