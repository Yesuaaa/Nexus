package com.nexus.app.features.dashboard.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowForwardIos
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import com.nexus.app.core.theme.NexusClientCardShape
import com.nexus.app.core.theme.NexusFeaturedBlue
import androidx.compose.material.icons.outlined.*
import com.nexus.app.core.theme.NexusDashboardCanvas
import com.nexus.app.core.theme.NexusDashboardGradient
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import com.nexus.app.core.components.*
import com.nexus.app.core.theme.NexusButtonHeight
import com.nexus.app.core.theme.NexusButtonShape
import com.nexus.app.core.theme.NexusColors
import com.nexus.app.core.theme.NexusCompactButtonHeight
import com.nexus.app.features.booking.model.RequestRecord
import com.nexus.app.features.dashboard.model.DashboardState
import com.nexus.app.features.dashboard.viewmodel.DashboardViewModel
import com.nexus.app.features.projects.model.*
import kotlin.time.Clock
import kotlin.time.Instant
import org.koin.compose.viewmodel.koinViewModel

private val Ink = NexusColors.TextPrimary
private val Muted = NexusColors.TextSecondary
private val Blue = NexusColors.ConverynBlue
private val Hairline = NexusCollectionStyle.Divider

@Composable
fun DashboardScreen(
    clientName: String = "",
    modifier: Modifier = Modifier,
    onRequests: () -> Unit = {},
    onNewRequest: () -> Unit = onRequests,
    onProjects: () -> Unit = {}, onCalendar: () -> Unit = {}, onInbox: () -> Unit = {},
    onProject: (String) -> Unit = {}, onDeliverable: (String) -> Unit = {},
    onRequest: (String) -> Unit = {}, onWorkflow: (String, Boolean) -> Unit = { _, _ -> },
    onConversation: (String, Boolean) -> Unit = { _, _ -> },
    onBookService: (String) -> Unit = {}, viewModel: DashboardViewModel = koinViewModel(),
) {
    val state by viewModel.state.collectAsState()
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    LaunchedEffect(viewModel, lifecycle) {
        lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) { viewModel.load() }
    }
    if (!state.loaded) {
        Box(modifier.fillMaxSize().background(NexusDashboardCanvas), contentAlignment = Alignment.TopCenter) {
            NexusSkeletonPage(SkeletonLayout.DASHBOARD, Modifier.widthIn(max = 600.dp))
        }
        return
    }
    var requestTab by rememberSaveable { mutableStateOf("") }
    val requestTabs = listOf("" to "All", "SUBMITTED" to "Pending", "UNDER_REVIEW" to "In review", "CLOSED" to "Closed")
    var pageName by rememberSaveable { mutableStateOf(DashboardPage.Overview.name) }
    val page = DashboardPage.valueOf(pageName)

    val layout = LocalNexusLayout.current
    Box(modifier.fillMaxSize().background(NexusDashboardCanvas), contentAlignment = Alignment.TopCenter) {
        key(page) {
            Column(
                Modifier.widthIn(max = 600.dp).fillMaxSize().verticalScroll(rememberScrollState())
                    .padding(start = layout.gutter, end = layout.gutter, top = 12.dp, bottom = 20.dp + LocalNexusBottomPadding.current),
                verticalArrangement = Arrangement.spacedBy(16.dp),
            ) {
                if (page == DashboardPage.Overview) {
                    Heading(clientName.trim().substringBefore(' ').takeIf { it.isNotEmpty() }
                        ?.let { "Welcome back, $it" } ?: "Welcome back", 20)
                } else {
                    SecondaryTabRow(selectedTabIndex = page.ordinal, containerColor = Color.White, contentColor = Blue) {
                        DashboardPage.entries.forEach { destination ->
                            Tab(selected = page == destination, onClick = { pageName = destination.name },
                                selectedContentColor = Blue, unselectedContentColor = Muted,
                                text = { Text(destination.name, fontWeight = FontWeight.SemiBold) })
                        }
                    }
                }
                if (state.errors.isNotEmpty()) {
                    DashboardPanel {
                        Copy("Couldn't refresh: ${state.errors.sorted().joinToString()}. Your other sections are still available.")
                        TextButton(
                            onClick = viewModel::load,
                            enabled = !state.loading,
                            contentPadding = PaddingValues(0.dp),
                            shape = NexusButtonShape,
                        ) {
                            Text(if (state.loading) "Refreshing…" else "Retry loading updates", color = Blue, fontWeight = FontWeight.SemiBold)
                        }
                    }
                }
                when (page) {
                    DashboardPage.Overview -> DashboardOverview(state, onCalendar, onRequests, onProjects,
                        onInbox, onProject, onDeliverable, onWorkflow, onRequest, onConversation,
                        onNewRequest = onNewRequest,
                        onProjectSummary = { pageName = DashboardPage.Projects.name },
                        onRequestSummary = { filter ->
                            requestTab = filter
                            pageName = DashboardPage.Requests.name
                        },
                    )
                    DashboardPage.Projects -> DashboardProjects(state, onProjects, onProject)
                    DashboardPage.Requests -> DashboardRequests(state, requestTab, requestTabs, { requestTab = it },
                        onNewRequest, onRequests, onRequest, onBookService,)
                }
            }
        }
    }
}

@Composable
private fun DashboardOverview(
    state: DashboardState,
    onCalendar: () -> Unit,
    onRequests: () -> Unit,
    onProjects: () -> Unit,
    onInbox: () -> Unit,
    onProject: (String) -> Unit,
    onDeliverable: (String) -> Unit,
    onWorkflow: (String, Boolean) -> Unit,
    onRequest: (String) -> Unit,
    onConversation: (String, Boolean) -> Unit,
    onNewRequest: () -> Unit,
    onProjectSummary: () -> Unit,
    onRequestSummary: (String) -> Unit,
) {
    ActiveProjects(state, previewCount = 1, onViewAll = onProjectSummary, onProject = onProject)
    var expanded by rememberSaveable { mutableStateOf(false) }
    if (state.actions.isNotEmpty() || "actions" in state.errors) {
        DashboardSection(title = "Needs your attention",
            onViewAll = if (state.actions.size > 1) ({ expanded = !expanded }) else null,
            viewLabel = if (expanded) "Show less" else "View all") {
            if (state.actions.isEmpty()) {
                EmptySection(true, "")
            }
            state.actions.take(if (expanded) state.actions.size else 1).forEachIndexed { index, action ->
                if (index > 0) HorizontalDivider(color = Hairline)
                val clickable = action.projectId != null || action.workflowId != null || action.requestId != null
                Row(
                    Modifier.fillMaxWidth().heightIn(min = 72.dp)
                        .clickable(enabled = clickable, role = Role.Button, onClickLabel = action.action) {
                            when {
                                action.projectId != null -> onDeliverable(action.projectId)
                                action.workflowId != null -> onWorkflow(action.workflowId, action.documents)
                                action.requestId != null -> onRequest(action.requestId)
                            }
                        }
                        .padding(vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Column(Modifier.weight(1f)) {
                        Heading(action.title, 15)
                        if (action.context.isNotBlank()) {
                            Text(action.context, color = Muted, style = MaterialTheme.typography.bodySmall,
                                maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                    }
                    if (clickable) Text("Review", Modifier.background(Blue, RoundedCornerShape(50))
                        .padding(horizontal = 16.dp, vertical = 10.dp), color = Color.White,
                        style = MaterialTheme.typography.labelLarge)
                }
            }
            if (state.actionCount > state.actions.size) {
                HorizontalDivider(color = Hairline)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    TextButton(onClick = onProjects) { Text("All projects", color = Blue) }
                    TextButton(onClick = onRequests) { Text("All requests", color = Blue) }
                }
            }
        }
    }

    if ("requests" !in state.errors && state.requests.summary.pending > 0) {
        DashboardSection("Waiting for updates") {
            Row(Modifier.fillMaxWidth().clickable(role = Role.Button) { onRequestSummary("SUBMITTED") }
                .heightIn(min = 72.dp).padding(vertical = 12.dp),
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Column(Modifier.weight(1f)) {
                    Heading("Requests awaiting review", 15)
                    Copy("With the department head", 12)
                }
                Text(state.requests.summary.pending.toString(), color = Blue,
                    fontSize = 26.sp, fontWeight = FontWeight.SemiBold)
                Chevron()
            }
        }
    }

    DashboardSection(title = "From your team", onViewAll = onInbox, viewLabel = "View inbox") {
        val messages = state.messages.sortedByDescending { it.createdAt }.take(2)
        if (messages.isEmpty()) {
            EmptySection(state.errors.any { it == "team messages" || it == "project team" }, "No messages from your team yet.")
        }
        messages.forEachIndexed { index, message ->
            if (index > 0) HorizontalDivider(color = Hairline)
            Row(
                Modifier.fillMaxWidth().heightIn(min = 56.dp)
                    .clickable(role = Role.Button, onClickLabel = "Open conversation") {
                        onConversation(message.id, message.project)
                    }
                    .padding(vertical = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Initials(message.initials, Modifier.size(36.dp))
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Heading(message.sender ?: message.title, 14)
                    if (message.sender != null && message.sender != message.title) {
                        Text(message.title, color = Muted, style = MaterialTheme.typography.bodySmall,
                            maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                    Text(message.preview + " · " + displayDate(message.createdAt), color = Muted,
                        style = MaterialTheme.typography.bodySmall, maxLines = 2, overflow = TextOverflow.Ellipsis)
                }
                if (message.unread > 0) {
                    Badge(
                        modifier = Modifier.clearAndSetSemantics { contentDescription = "${message.unread} unread messages" },
                        containerColor = Blue,
                    ) {
                        Text(if (message.unread > 99) "99+" else message.unread.toString(), color = Color.White)
                    }
                }
                Chevron()
            }
        }
    }

    val now = Clock.System.now()
    val next = state.events.asSequence()
        .filter { it.type in setOf("consultation", "meeting") && !it.completed && !it.pending }
        .mapNotNull { event ->
            runCatching { Instant.parse(event.startsAt) }.getOrNull()
                ?.takeIf { it >= now }?.let { event to it }
        }
        .minByOrNull { it.second }?.first
    if (next != null) {
        Surface(
            shape = RoundedCornerShape(19.dp),
            shadowElevation = 4.dp,
            color = Blue,
        ) {
            Column(Modifier.fillMaxWidth().background(NexusDashboardGradient).padding(14.dp)) {
                Text("Next up", color = Color(0xFFE4EBFF), style = MaterialTheme.typography.labelLarge)
                Text(next.title, color = Color.White, style = MaterialTheme.typography.titleMedium, maxLines = 2, overflow = TextOverflow.Ellipsis)
                Text(displayDate(next.startsAt) + " · " + calendarTime(next.startsAt), color = Color(0xFFE4EBFF), style = MaterialTheme.typography.bodySmall)
                next.location?.takeIf { it.isNotBlank() }?.let {
                    Text(it, color = Color(0xFFE4EBFF), style = MaterialTheme.typography.bodySmall)
                }
                TextButton(onClick = onCalendar, modifier = Modifier.align(Alignment.End)) { Text("Calendar", color = Color.White) }
            }
        }
    } else Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Heading("Next up", 16)
            Copy(if ("calendar" in state.errors) "Calendar unavailable" else "No upcoming appointments")
        }
        OutlinedButton(onClick = onCalendar, shape = RoundedCornerShape(14.dp)) {
            Icon(Icons.Outlined.DateRange, null, Modifier.size(18.dp), tint = Blue)
            Spacer(Modifier.width(8.dp))
            Text("Calendar", color = Blue)
        }
    }
    TextButton(onClick = onNewRequest) { Text("New request", color = Blue) }
}

@Composable
private fun Chevron() {
    Icon(Icons.AutoMirrored.Filled.ArrowForwardIos, null, Modifier.size(14.dp), tint = Muted)
}

@Composable
private fun DashboardProjects(
    state: DashboardState, onProjects: () -> Unit, onProject: (String) -> Unit,
) {
    PageHeading("Project overview", "Progress across your active projects")
    SummaryStrip("Active projects", state.activeProjects.size, "On hold",
        state.activeProjects.count { it.status == "ON_HOLD" }, "projects" in state.errors)
    ActiveProjects(state, previewCount = 2, onViewAll = onProjects, onProject = onProject)
}

@Composable
private fun ActiveProjects(
    state: DashboardState,
    previewCount: Int,
    onViewAll: () -> Unit,
    onProject: (String) -> Unit,
) {
    val title = if ("projects" in state.errors) "Active projects" else "Active projects (${state.activeProjects.size})"
    DashboardSection(title = title, onViewAll = onViewAll, grouped = false) {
        if (state.activeProjects.isEmpty()) {
            EmptySection("projects" in state.errors, "No active projects yet. Your activated services will appear here.")
        } else {
            Column(Modifier.padding(top = 8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                state.activeProjects.take(previewCount).forEach { project ->
                    DashboardProjectCard(
                        project,
                        state.teams[project.id],
                        reviews = state.actions.count { it.projectId == project.id },
                        teamUnavailable = "project team" in state.errors,
                        onClick = { onProject(project.id) },
                    )
                }
            }
        }
    }
}

@Composable
private fun DashboardProjectCard(
    project: ClientProjectSummary,
    team: List<String>?,
    reviews: Int,
    teamUnavailable: Boolean,
    onClick: () -> Unit,
) {
    val progress = progressFraction(project.completedTasks, project.taskCount)
    val remaining = (project.taskCount - project.completedTasks).coerceAtLeast(0)
    Surface(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(26.dp),
        color = NexusFeaturedBlue,
        shadowElevation = 5.dp,
    ) {
        Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            FlowRow(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween,
                verticalArrangement = Arrangement.spacedBy(4.dp)) {
                if (reviews > 0) {
                    Text("●  $reviews to review", Modifier.background(Color.White, RoundedCornerShape(50))
                        .padding(horizontal = 10.dp, vertical = 4.dp), color = Blue, style = MaterialTheme.typography.labelSmall)
                } else Spacer(Modifier.width(1.dp))
                Row(Modifier.background(Color.White.copy(alpha = .16f), RoundedCornerShape(50))
                    .padding(horizontal = 10.dp, vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.size(7.dp).background(Color(0xFFFFCB63), RoundedCornerShape(50)))
                    Spacer(Modifier.width(5.dp))
                    Text(statusLabel(project.status), color = Color.White, style = MaterialTheme.typography.labelSmall)
                }
            }
            Text(project.name, fontWeight = FontWeight.Bold, fontSize = 21.sp, lineHeight = 24.sp,
                color = Color.White, maxLines = 3, overflow = TextOverflow.Ellipsis)
            (project.request?.service?.name ?: project.description)?.takeIf { it.isNotBlank() }?.let {
                Text(it, color = Color.White, style = MaterialTheme.typography.bodySmall,
                    maxLines = 2, overflow = TextOverflow.Ellipsis)
            }
            FlowRow(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween,
                itemVerticalAlignment = Alignment.Bottom) {
                Row(verticalAlignment = Alignment.Bottom) {
                    Text("${(progress * 100).toInt()}%", color = Color.White, fontSize = 46.sp,
                        lineHeight = 50.sp, fontWeight = FontWeight.Bold)
                    Text("complete", Modifier.padding(start = 6.dp, bottom = 5.dp), color = Color.White, fontSize = 13.sp)
                }
                Text("${project.taskCount} total tasks", Modifier.padding(bottom = 5.dp), color = Color.White, fontSize = 12.sp)
            }
            NexusProgressBar(progress, trackColor = Color.White.copy(alpha = .25f), segments = 24,
                segmentFill = androidx.compose.ui.graphics.SolidColor(Color.White))
            FlowRow(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                Text("■  ${project.completedTasks} completed", color = Color.White, fontSize = 12.sp)
                Text("□  $remaining remaining", color = Color.White, fontSize = 12.sp)
            }
            HorizontalDivider(color = Color.White.copy(alpha = .2f))
            FlowRow(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = if (team != null || teamUnavailable) Arrangement.SpaceBetween else Arrangement.End,
                verticalArrangement = Arrangement.spacedBy(4.dp),
                itemVerticalAlignment = Alignment.CenterVertically,
            ) {
                if (teamUnavailable) {
                    Text("Team unavailable", color = Color.White, fontSize = 12.sp)
                } else if (team != null) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        team.take(3).forEach { Initials(it, Modifier.size(24.dp)) }
                        Text(if (team.size == 1) "1 member" else "${team.size} members", color = Color.White, fontSize = 12.sp)
                    }
                }
                Button(onClick = onClick, colors = ButtonDefaults.buttonColors(
                    containerColor = Color(0xFFE6EEFF), contentColor = Blue)) { Text("View project") }
            }
        }
    }
}

@Composable
private fun DashboardRequests(
    state: DashboardState, requestTab: String, requestTabs: List<Pair<String, String>>, onFilter: (String) -> Unit,
    onNewRequest: () -> Unit, onRequests: () -> Unit, onRequest: (String) -> Unit, onBookService: (String) -> Unit,
) {
    PageHeading("Request overview", "Your bookings and review status")
    SummaryStrip("Booked requests", state.requests.total, "Pending review",
        state.requests.summary.pending, "requests" in state.errors)
    DashboardButton("New request", onNewRequest)
    DashboardSection(
        title = "Booked Requests",
        subtitle = if ("requests" in state.errors) "Updates unavailable"
            else null,
        onViewAll = onRequests,
    ) {
        if (state.requests.requests.isEmpty()) {
            EmptySection("requests" in state.errors, "No booked requests yet. Start by exploring our services.")
        } else {
            Spacer(Modifier.height(4.dp))
            NexusFilterTabs(requestTabs, requestTab, onFilter)
            NexusSlidingContent(requestTab, { value -> requestTabs.indexOfFirst { it.first == value } }) { visibleTab ->
                val requests = state.requests.requests.filter { visibleTab.isBlank() || it.status == visibleTab }
                Column(Modifier.fillMaxWidth()) {
                    if (requests.isEmpty()) {
                        EmptySection(false, "No requests in this category.")
                    } else {
                        requests.take(3).forEachIndexed { index, request ->
                            if (index > 0) HorizontalDivider(color = Hairline)
                            BookedRequestRow(request) { onRequest(request.id) }
                        }
                    }
                }
            }
        }
    }
    val last = state.requests.requests.maxByOrNull { it.createdAt }
    if (last != null) {
        DashboardPanel {
            Row(
                Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(
                        "RECENTLY BOOKED",
                        fontSize = 11.sp,
                        letterSpacing = 0.6.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = Muted,
                    )
                    Heading(last.service.name, 15)
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Copy(displayDate(last.createdAt), 12)
                        DashboardStatus(last.status)
                    }
                }
                DashboardButton("Book Again  ›", { onBookService(last.service.id) }, compact = true)
            }
        }
    }
}

private enum class DashboardPage { Overview, Projects, Requests }

@Composable
private fun PageHeading(title: String, detail: String) {
    Column(verticalArrangement = Arrangement.spacedBy(5.dp)) {
        Text(title, Modifier.semantics { heading() }, style = MaterialTheme.typography.headlineSmall, color = Ink)
        Copy(detail, 14)
    }
}

@Composable
private fun SummaryStrip(first: String, count: Int, second: String, otherCount: Int, unavailable: Boolean) {
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(16.dp)) {
        listOf(first to count, second to otherCount).forEach { (label, value) ->
            Column(Modifier.weight(1f)) {
                Text(if (unavailable) "\u2014" else value.toString(), color = Blue, fontSize = 36.sp,
                    lineHeight = 42.sp, fontWeight = FontWeight.Medium)
                Copy(label)
            }
        }
    }
}

@Composable
private fun BookedRequestRow(request: RequestRecord, onClick: () -> Unit) {
    Column(
        Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick)
            .padding(vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Row(
            Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Text(
                request.title.ifBlank { request.service.name },
                Modifier.weight(1f),
                fontSize = 14.sp,
                lineHeight = 20.sp,
                fontWeight = FontWeight.SemiBold,
                color = Ink,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            Text("View  ›", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = Blue)
        }
        Text(
            request.service.name + " · " + (request.packageName ?: "Standard service"),
            fontSize = 12.sp,
            lineHeight = 17.sp,
            color = Muted,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
        Row(
            Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            DashboardStatus(request.status)
            Text(request.createdAt.take(10), fontSize = 11.sp, color = Muted)
        }
    }
}

@Composable
private fun DashboardPanel(content: @Composable ColumnScope.() -> Unit) {
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        HorizontalDivider(color = Hairline)
        content()
    }
}

@Composable
private fun DashboardSection(
    title: String,
    subtitle: String? = null,
    onViewAll: (() -> Unit)? = null,
    viewLabel: String = "View all",
    grouped: Boolean = true,
    content: @Composable ColumnScope.() -> Unit,
) {
    Column(Modifier.fillMaxWidth()) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(title, Modifier.semantics { heading() }, style = MaterialTheme.typography.titleMedium, color = Ink, fontWeight = FontWeight.SemiBold)
                subtitle?.let { Copy(it, 12) }
            }
            onViewAll?.let {
                TextButton(onClick = it) { Text(viewLabel, color = Blue) }
            }
        }
        if (grouped) {
            Spacer(Modifier.height(6.dp))
            Surface(Modifier.fillMaxWidth(), shape = NexusClientCardShape, color = Color.White, shadowElevation = 1.dp) {
                Column(Modifier.padding(horizontal = 16.dp), content = content)
            }
        } else content()
    }
}

@Composable
private fun DashboardStatus(status: String) {
    val active = status in setOf("IN_PROGRESS", "ACTIVATED")
    val hold = status == "ON_HOLD"
    val label = when (status) {
        "SUBMITTED" -> "Pending"
        "UNDER_REVIEW", "AWAITING_CLIENT_INFO", "READY_FOR_QUOTATION" -> "Under Consultation"
        else -> statusLabel(status)
    }
    Surface(
        color = if (active) Color(0xFFDFF2E8) else if (hold) Color(0xFFFFF2D8) else Color(0xFFEDF1FB),
        shape = RoundedCornerShape(6.dp),
    ) {
        Text(
            label,
            Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
            fontSize = 11.sp,
            fontWeight = FontWeight.Medium,
            color = if (active) Color(0xFF247654) else if (hold) Color(0xFF986100) else Blue,
        )
    }
}

@Composable
private fun DashboardButton(
    label: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    compact: Boolean = false,
) {
    Button(
        onClick,
        modifier.heightIn(min = if (compact) NexusCompactButtonHeight else NexusButtonHeight),
        shape = NexusButtonShape,
        colors = ButtonDefaults.buttonColors(
            containerColor = Blue,
            contentColor = Color.White,
        ),
        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 9.dp),
    ) {
        Text(label, fontSize = 13.sp, lineHeight = 18.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, softWrap = false)
    }
}

@Composable
private fun Initials(text: String, modifier: Modifier) {
    Surface(modifier, shape = RoundedCornerShape(50), color = Color(0xFFEBF0FF)) {
        Box(contentAlignment = Alignment.Center) {
            Text(text, fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = Blue)
        }
    }
}

@Composable
private fun Heading(text: String, size: Int = 15) {
    Text(
        text,
        fontSize = size.coerceAtLeast(14).sp,
        lineHeight = (size.coerceAtLeast(14) + 5).sp,
        color = Ink,
        fontWeight = FontWeight.SemiBold,
        maxLines = 2,
        overflow = TextOverflow.Ellipsis,
    )
}

@Composable
private fun Copy(text: String, size: Int = 13) {
    Text(text, fontSize = size.coerceAtLeast(12).sp, lineHeight = (size.coerceAtLeast(12) + 5).sp, color = Muted)
}

@Composable
private fun EmptySection(failed: Boolean, empty: String) {
    Box(Modifier.fillMaxWidth().padding(vertical = 16.dp)) {
        Copy(if (failed) "This section couldn't be loaded. Use Retry above to refresh." else empty, 13)
    }
}
