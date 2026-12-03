package com.nexus.app.features.dashboard.model

import com.nexus.app.features.booked_requests.model.BookedRequestsResponse
import com.nexus.app.features.booking.model.RequestRecord
import com.nexus.app.features.projects.model.*

data class DashboardAction(val title: String, val context: String, val action: String,
    val projectId: String? = null, val requestId: String? = null)

data class DashboardMessage(val id: String, val project: Boolean, val title: String,
    val preview: String, val createdAt: String, val unread: Int, val initials: String)

data class DashboardState(
    val loading: Boolean = true, val loaded: Boolean = false,
    val projects: List<ClientProjectSummary> = emptyList(),
    val events: List<CalendarEvent> = emptyList(),
    val requests: BookedRequestsResponse = BookedRequestsResponse(),
    val inputRequests: List<RequestRecord> = emptyList(), val inputRequestCount: Int = 0,
    val deliverables: List<DashboardAction> = emptyList(),
    val messages: List<DashboardMessage> = emptyList(),
    val teams: Map<String, List<String>> = emptyMap(),
    val errors: Set<String> = emptySet(),
) {
    val activeProjects get() = projects.filter { it.status in setOf("IN_PROGRESS", "ON_HOLD") }
    val actions get() = deliverables + inputRequests.map {
        DashboardAction("Your information is needed", it.title.ifBlank { it.service.name }, "Review request", requestId = it.id)
    }
    val actionCount get() = deliverables.size + inputRequestCount
}
