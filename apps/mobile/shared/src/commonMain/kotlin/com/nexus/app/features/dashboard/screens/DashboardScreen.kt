package com.nexus.app.features.dashboard.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowForward
import androidx.compose.material.icons.outlined.ChatBubbleOutline
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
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
import com.nexus.app.core.theme.NexusCardShape
import com.nexus.app.core.theme.NexusColors
import com.nexus.app.core.theme.NexusCompactButtonHeight
import com.nexus.app.features.booking.model.RequestRecord
import com.nexus.app.features.dashboard.model.DashboardState
import com.nexus.app.features.dashboard.viewmodel.DashboardViewModel
import com.nexus.app.features.projects.model.*
import kotlin.time.Clock
import kotlin.time.Instant
import org.koin.compose.viewmodel.koinViewModel

private val Ink = Color(0xFF1A2233)
private val Muted = Color(0xFF5A687E)
private val Blue = NexusColors.ConverynBlue
private val Hairline = NexusCollectionStyle.Divider

@Composable
fun DashboardScreen(
    modifier: Modifier = Modifier, accountName: String? = null,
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
    if (!state.loaded) { NexusSkeletonPage(SkeletonLayout.DASHBOARD, modifier); return }
    val name = accountName?.trim()?.split(Regex("\\s+"))?.firstOrNull()?.takeIf { it.isNotBlank() }
    var requestTab by rememberSaveable { mutableStateOf("") }
    val requestTabs = listOf("" to "All", "SUBMITTED" to "Pending", "UNDER_REVIEW" to "In review", "CLOSED" to "Closed")
    var pageName by rememberSaveable { mutableStateOf(DashboardPage.Overview.name) }
    val page = DashboardPage.valueOf(pageName)

    Column(modifier.fillMaxSize().background(Color.White)) {
        key(page) {
            Column(
                Modifier.fillMaxSize().verticalScroll(rememberScrollState())
                    .padding(start = 20.dp, end = 20.dp, top = 24.dp, bottom = 24.dp + LocalNexusBottomPadding.current),
                verticalArrangement = Arrangement.spacedBy(22.dp),
            ) {
                if (page == DashboardPage.Overview) {
                    SplitHero(if (name == null) "Welcome back!" else "Welcome back, $name!",
                        when {
                            "actions" in state.errors -> "Some updates couldn't be loaded."
                            state.actionCount == 0 -> "You're all caught up."
                            state.actionCount == 1 -> "1 item needs your response."
                            else -> "${state.actionCount} items need your response."
                        }) {
                        NexusButton("New request", onNewRequest, fillWidth = false)
                    }
                    state.activeProjects.firstOrNull()?.let { project ->
                        Surface(onClick = { onProject(project.id) }, modifier = Modifier.fillMaxWidth(),
                            shape = NexusCardShape, color = NexusColors.ConverynBlue, contentColor = Color.White) {
                            Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                                Column(Modifier.weight(1f)) {
                                    Text(project.name, fontSize = 13.sp)
                                    Text("Open project", style = MaterialTheme.typography.titleLarge, color = Color.White)
                                }
                                Icon(Icons.AutoMirrored.Outlined.ArrowForward, null)
                            }
                        }
                    }
                }
                TabRow(selectedTabIndex = page.ordinal, containerColor = Color.White, contentColor = Blue) {
                    DashboardPage.entries.forEach { destination ->
                        Tab(selected = page == destination, onClick = { pageName = destination.name },
                            selectedContentColor = Blue, unselectedContentColor = Muted,
                            text = { Text(destination.name, fontWeight = FontWeight.SemiBold) })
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
                        onInbox, onDeliverable, onWorkflow, onRequest, onConversation,)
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
    state: DashboardState, onCalendar: () -> Unit,
    onRequests: () -> Unit, onProjects: () -> Unit, onInbox: () -> Unit, onDeliverable: (String) -> Unit,
    onWorkflow: (String, Boolean) -> Unit, onRequest: (String) -> Unit, onConversation: (String, Boolean) -> Unit,
) {
    val next = state.events.filter { it.type in setOf("consultation", "meeting") && !it.completed && !it.pending &&
        runCatching { Instant.parse(it.startsAt) >= Clock.System.now() }.getOrDefault(false) }.minByOrNull { it.startsAt }
    if (state.actions.isNotEmpty() || "actions" in state.errors) {
        DashboardSection(
            title = "Needs Your Input",
            subtitle = if ("actions" in state.errors) "Some updates unavailable"
                else "${state.actionCount} ${if (state.actionCount == 1) "action" else "actions"}",
        ) {
            if (state.actions.isEmpty()) {
                EmptySection(true, "No items need your response right now.")
            } else {
                state.actions.take(3).forEachIndexed { index, action ->
                    if (index > 0) HorizontalDivider(color = Hairline)
                    Column(
                        Modifier.fillMaxWidth().padding(vertical = 10.dp),
                        verticalArrangement = Arrangement.spacedBy(4.dp),
                    ) {
                        Heading(action.title, 14)
                        Copy(action.context, 12)
                        TextButton(
                            onClick = {
                                when {
                                    action.projectId != null -> onDeliverable(action.projectId)
                                    action.workflowId != null -> onWorkflow(action.workflowId, action.documents)
                                    action.requestId != null -> onRequest(action.requestId)
                                }
                            },
                            modifier = Modifier.align(Alignment.Start),
                            contentPadding = PaddingValues(0.dp),
                            shape = NexusButtonShape,
                        ) {
                            Text("${action.action}  ›", fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = Blue)
                        }
                    }
                }
                if (state.actionCount > state.actions.take(3).size) {
                    HorizontalDivider(color = Hairline)
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        TextButton(onClick = onProjects, contentPadding = PaddingValues(0.dp), shape = NexusButtonShape) {
                            Text("All projects", color = Blue, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                        }
                        TextButton(onClick = onRequests, contentPadding = PaddingValues(0.dp), shape = NexusButtonShape) {
                            Text("All requests", color = Blue, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                        }
                    }
                }
            }
        }
    }
    DashboardSection(title = "Next appointment", onViewAll = onCalendar, viewLabel = "View Calendar") {
        when {
            next != null -> {
                Heading(next.title)
                Copy(displayDate(next.startsAt) + " · " + calendarTime(next.startsAt) + " PHT")
            }
            "calendar" in state.errors -> Heading("Schedule unavailable")
            else -> EmptySection(failed = false, empty = "No upcoming appointments")
        }
    }
    DashboardSection(
        title = "From Your Team",
        onViewAll = onInbox,
        viewLabel = "View inbox",
        icon = Icons.Outlined.ChatBubbleOutline,
    ) {
        val messages = state.messages.sortedByDescending { it.createdAt }.take(2)
        if (messages.isEmpty()) {
            EmptySection(state.errors.any { it == "team messages" || it == "project team" }, "No messages from your team yet.")
        } else {
            messages.forEachIndexed { index, message ->
                if (index > 0) HorizontalDivider(color = Hairline)
                Row(
                    Modifier
                        .fillMaxWidth()
                        .clickable { onConversation(message.id, message.project) }
                        .padding(vertical = 12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Initials(message.initials, Modifier.size(36.dp))
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            Box(Modifier.weight(1f)) { Heading(message.title, 14) }
                            Copy(displayDate(message.createdAt), 11)
                        }
                        Text(
                            message.preview,
                            color = Muted,
                            fontSize = 12.sp,
                            lineHeight = 17.sp,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                    if (message.unread > 0) {
                        Badge(containerColor = Blue) {
                            Text(if (message.unread > 99) "99+" else message.unread.toString(), color = Color.White)
                        }
                    }
                    Text("›", color = Muted, fontSize = 16.sp)
                }
            }
        }
    }
}

@Composable
private fun DashboardProjects(
    state: DashboardState, onProjects: () -> Unit, onProject: (String) -> Unit,
) {
    PageHeading("Project overview", "Progress across your active projects")
    SummaryStrip("Active projects", state.activeProjects.size, "On hold",
        state.activeProjects.count { it.status == "ON_HOLD" }, "projects" in state.errors)
    DashboardSection(
        title = "Active Projects",
        subtitle = if ("projects" in state.errors) "Updates unavailable"
            else null,
        onViewAll = onProjects,
    ) {
        if (state.activeProjects.isEmpty()) {
            EmptySection("projects" in state.errors, "No active projects yet. Your activated services will appear here.")
        } else {
            state.activeProjects.take(2).forEachIndexed { index, project ->
                if (index > 0) HorizontalDivider(color = Hairline)
                Column(
                    Modifier
                        .fillMaxWidth()
                        .clickable { onProject(project.id) }
                        .padding(vertical = 12.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    TitleStatus(project.request?.service?.name ?: "Project", project.status)
                    Heading(project.name, 15)
                    val progress = progressFraction(project.completedTasks, project.taskCount)
                    Row(verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text("${(progress * 100).toInt()}%", fontSize = 22.sp, fontWeight = FontWeight.Bold, color = Blue)
                        Copy("complete", 12)
                        Spacer(Modifier.weight(1f))
                        Copy("${project.completedTasks} of ${project.taskCount} tasks", 12)
                    }
                    LinearProgressIndicator(
                        progress = { progress },
                        modifier = Modifier.fillMaxWidth().height(6.dp).clip(RoundedCornerShape(3.dp)),
                        color = Blue,
                        trackColor = Hairline,
                    )
                    val team = state.teams[project.id].orEmpty()
                    if (team.isNotEmpty()) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            team.take(3).forEach { initials -> Initials(initials, Modifier.padding(end = 4.dp).size(24.dp)) }
                            if (team.size > 3) Text("+${team.size - 3}", fontSize = 11.sp, color = Muted)
                            Spacer(Modifier.weight(1f))
                            Text("View project  ›", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = Blue)
                        }
                    }
                }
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
        Text(title, style = MaterialTheme.typography.headlineLarge, color = Ink)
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
    icon: ImageVector? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    Column(Modifier.fillMaxWidth()) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            if (icon != null) {
                Icon(icon, null, Modifier.size(18.dp), tint = Blue)
                Spacer(Modifier.width(8.dp))
            }
            Column(Modifier.weight(1f)) {
                Heading(title, 19)
                subtitle?.let { Copy(it, 12) }
            }
            onViewAll?.let {
                TextButton(onClick = it) { Text(viewLabel, color = Blue) }
            }
        }
        Spacer(Modifier.height(8.dp))
        HorizontalDivider(color = Hairline)
        content()
    }
}

@Composable
private fun TitleStatus(title: String, status: String) {
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.Top) {
        Text(title, Modifier.weight(1f), fontSize = 12.sp, lineHeight = 17.sp, color = Muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
        DashboardStatus(status)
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
    light: Boolean = false,
    compact: Boolean = false,
) {
    Button(
        onClick,
        modifier.heightIn(min = if (compact) NexusCompactButtonHeight else NexusButtonHeight),
        shape = NexusButtonShape,
        colors = ButtonDefaults.buttonColors(
            containerColor = if (light) Color.White else Blue,
            contentColor = if (light) Blue else Color.White,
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
