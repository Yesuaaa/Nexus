package com.nexus.app.features.dashboard.screens

import com.nexus.app.core.theme.NexusCompactButtonHeight

import com.nexus.app.core.theme.NexusButtonHeight

import com.nexus.app.core.theme.NexusButtonShape

import com.nexus.app.core.theme.NexusCardShape

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowForward
import androidx.compose.material.icons.outlined.CalendarMonth
import androidx.compose.material.icons.outlined.ChatBubbleOutline
import androidx.compose.material.icons.outlined.Assignment
import androidx.compose.material.icons.outlined.PersonOutline
import androidx.compose.material.icons.outlined.NotificationsNone
import androidx.compose.material.icons.outlined.FolderOpen
import androidx.compose.material.icons.outlined.Schedule
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import com.nexus.app.core.components.*
import com.nexus.app.core.theme.NexusColors
import com.nexus.app.features.dashboard.viewmodel.DashboardViewModel
import com.nexus.app.features.booked_requests.components.BookedRequestCard
import com.nexus.app.features.projects.model.*
import kotlinx.datetime.Clock
import kotlinx.datetime.Instant
import org.koin.compose.viewmodel.koinViewModel
import org.jetbrains.compose.resources.painterResource
import nexusmobile.shared.generated.resources.Res
import nexusmobile.shared.generated.resources.empty_dashboard_welcome

private val Ink = Color(0xFF1A2233)
private val Muted = Color(0xFF52627A)
private val Blue = NexusColors.PrimaryBlue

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
    val next = state.events.filter { it.type in setOf("consultation", "meeting") && !it.completed && !it.pending &&
        runCatching { Instant.parse(it.startsAt) >= Clock.System.now() }.getOrDefault(false) }.minByOrNull { it.startsAt }
    val name = accountName?.trim()?.split(Regex("\\s+"))?.firstOrNull()?.takeIf { it.isNotBlank() }
    var requestTab by remember { mutableStateOf("") }
    val requestTabs = listOf("" to "All", "SUBMITTED" to "Pending", "UNDER_REVIEW" to "In review", "CLOSED" to "Closed")
    Column(modifier.fillMaxSize().background(NexusCollectionStyle.Background).verticalScroll(rememberScrollState())
        .padding(start = 16.dp, end = 16.dp, top = 22.dp, bottom = 24.dp + LocalNexusBottomPadding.current),
        verticalArrangement = Arrangement.spacedBy(16.dp)) {
        DashboardPanel {
            Text(if (name == null) "WELCOME BACK!" else "WELCOME BACK,\n${name.uppercase()}!", fontSize = 28.sp,
                lineHeight = 30.sp, fontWeight = FontWeight.ExtraBold, color = Ink)
            Copy(when {
                "actions" in state.errors -> "Some updates couldn't be loaded."
                state.actionCount == 0 -> "You're all caught up."
                state.actionCount == 1 -> "1 item needs your response."
                else -> "${state.actionCount} items need your response."
            }, 12)
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.Bottom) {
                DashboardButton("New Request  →", onNewRequest)
                Spacer(Modifier.weight(1f))
                Image(painterResource(Res.drawable.empty_dashboard_welcome), null, Modifier.size(110.dp))
            }
        }
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Row(Modifier.height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                DashboardMetric(state.actionCount, "Needs attention", "Outstanding actions", Icons.Outlined.NotificationsNone, onRequests, Modifier.weight(1f).fillMaxHeight())
                DashboardMetric(state.activeProjects.size, "Active projects", "In progress or on hold", Icons.Outlined.FolderOpen, onProjects, Modifier.weight(1f).fillMaxHeight())
            }
            Row(Modifier.height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                DashboardMetric(state.requests.total, "Booked requests", "Total service requests", Icons.Outlined.Assignment, onRequests, Modifier.weight(1f).fillMaxHeight())
                DashboardMetric(state.requests.summary.pending, "Pending requests", "Waiting for department review", Icons.Outlined.Schedule, onRequests, Modifier.weight(1f).fillMaxHeight())
            }
        }
        if (state.errors.isEmpty() && state.actionCount == 0 && state.activeProjects.isEmpty() && state.requests.requests.isEmpty() &&
            state.messages.isEmpty() && state.events.isEmpty()) {
            DashboardPanel {
                NexusEmptyState(
                    illustration = Res.drawable.empty_dashboard_welcome,
                    description = "Your services, requests, projects, and appointments will appear here as you get started.",
                    compact = true,
                )
            }
        }
        if (state.errors.isNotEmpty()) DashboardPanel {
            Copy("Couldn't refresh: ${state.errors.sorted().joinToString()}. Your other sections are still available.")
            TextButton(onClick = viewModel::load, enabled = !state.loading, contentPadding = PaddingValues(0.dp), shape = NexusButtonShape) {
                Text(if (state.loading) "Refreshing…" else "Retry loading updates", color = Blue)
            }
        }
        DashboardPanel {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                Surface(color = Color(0xFFE5ECFF), shape = NexusCardShape) {
                    Icon(Icons.Outlined.Assignment, null, Modifier.padding(9.dp).size(18.dp), tint = Blue)
                }
                Column {
<<<<<<< HEAD
                    Heading("Needs Your Input")
                    Copy(if ("actions" in state.errors) "Some updates unavailable"
=======
                    Heading("Needs Your Attention")
                    Copy(if (state.errors.any { it in setOf("projects", "needs input", "deliverables") }) "Some updates unavailable"
>>>>>>> origin/mobdev-dev-branch
                        else "${state.actionCount} ${if (state.actionCount == 1) "action" else "actions"}")
                }
            }
            if (state.actions.isEmpty()) Copy(if ("actions" in state.errors)
                "Your action items couldn't be fully loaded." else "No items need your response right now.")
            state.actions.take(3).forEach { action ->
                Surface(color = NexusCollectionStyle.Background, shape = NexusCardShape) {
                    Column(Modifier.fillMaxWidth().padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Heading(action.title, 14); Copy(action.context)
                        TextButton(onClick = {
                            when {
                                action.projectId != null -> onDeliverable(action.projectId)
                                action.workflowId != null -> onWorkflow(action.workflowId, action.documents)
                                action.requestId != null -> onRequest(action.requestId)
                            }
                        },
                            modifier = Modifier.align(Alignment.Start), contentPadding = PaddingValues(0.dp), shape = NexusButtonShape) {
                            Text("${action.action}  ›", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = Blue)
                        }
                    }
                }
            }
            if (state.actionCount > state.actions.take(3).size) {
                Row {
                    TextButton(onClick = onProjects, shape = NexusButtonShape) { Text("All projects", color = Blue, fontSize = 12.sp) }
                    TextButton(onClick = onRequests, shape = NexusButtonShape) { Text("All requests", color = Blue, fontSize = 12.sp) }
                }
            }
        }
        Column(Modifier.fillMaxWidth().background(Blue, NexusCardShape)
            .padding(18.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Surface(color = Color.White, shape = NexusCardShape) {
                    Icon(Icons.Outlined.CalendarMonth, null, Modifier.padding(10.dp).size(26.dp), tint = Blue)
                }
                DashboardSectionLabel("Next Up", Color.White)
            }
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(next?.title ?: if ("calendar" in state.errors) "Schedule unavailable" else "No upcoming appointments",
                        fontSize = 24.sp, lineHeight = 29.sp, color = Color.White, fontWeight = FontWeight.Bold)
                    next?.let { Text("${displayDate(it.startsAt)} · ${calendarTime(it.startsAt)} PHT", color = Color.White.copy(alpha = .85f), fontSize = 11.sp) }
                }
                Button(onClick = onCalendar, modifier = Modifier.heightIn(min = 44.dp), shape = NexusButtonShape,
                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 10.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = Color.White, contentColor = Blue)) {
                    Text("View Calendar", fontSize = 13.sp, maxLines = 1, softWrap = false, fontWeight = FontWeight.Medium)
                    Spacer(Modifier.width(4.dp))
                    Icon(Icons.AutoMirrored.Outlined.ArrowForward, null, Modifier.size(16.dp))
                }
            }
        }
        DashboardSection("Active Projects", if ("projects" in state.errors) "Updates unavailable" else "${state.activeProjects.size} projects · ${state.activeProjects.count { it.status == "ON_HOLD" }} on hold", onProjects) {
            if (state.activeProjects.isEmpty()) EmptySection("projects" in state.errors, "No active projects yet. Your activated services will appear here.")
            state.activeProjects.take(2).forEach { project -> DashboardRow({ onProject(project.id) }) {
                TitleStatus(project.request?.service?.name ?: "Project", project.status)
                Heading(project.name, 14)
                val progress = progressFraction(project.completedTasks, project.taskCount)
                Row(verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("${(progress * 100).toInt()}%", fontSize = 28.sp, fontWeight = FontWeight.Bold, color = Blue)
                    Copy("complete", 11)
                }
                LinearProgressIndicator(progress = { progress }, modifier = Modifier.fillMaxWidth().height(6.dp).clip(RoundedCornerShape(3.dp)), color = Blue, trackColor = NexusColors.Border)
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Copy("${project.completedTasks} of ${project.taskCount} tasks done", 11); Spacer(Modifier.weight(1f))
                    val team = state.teams[project.id].orEmpty()
                    team.take(3).forEach { initials -> Initials(initials, Modifier.padding(start = 4.dp).size(25.dp)) }
                    if (team.size > 3) Text(" +${team.size - 3}", fontSize = 10.sp, color = Muted)
                }
                DashboardButton("View project  →", { onProject(project.id) }, Modifier.fillMaxWidth())
            } }
        }
        DashboardSection("Booked Requests", if ("requests" in state.errors) "Updates unavailable" else "${state.requests.total} requests · ${state.requests.summary.pending} pending", onRequests) {
            if (state.requests.requests.isEmpty()) EmptySection("requests" in state.errors, "No booked requests yet. Start by exploring our services.")
            NexusFilterTabs(requestTabs, requestTab, { requestTab = it })
            NexusSlidingContent(requestTab, { value -> requestTabs.indexOfFirst { it.first == value } }) { visibleTab ->
                val requests = state.requests.requests.filter { visibleTab.isBlank() || it.status == visibleTab }
                if (requests.isEmpty() && state.requests.requests.isNotEmpty()) Copy("No requests in this category.")
                requests.take(3).forEach { request -> BookedRequestCard(request, { onRequest(request.id) }) }
            }
        }
        DashboardPanel {
            val last = state.requests.requests.maxByOrNull { it.createdAt }
            if (last == null) EmptySection("requests" in state.errors, "Your most recently booked service will appear here.")
            else Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Heading(last.service.name, 14)
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Copy(displayDate(last.createdAt), 11); DashboardStatus(last.status)
                    }
                }
                DashboardButton("Book Again  ›", { onBookService(last.service.id) }, Modifier.widthIn(max = 135.dp), compact = true)
            }
        }
        DashboardSection("From Your Team", onViewAll = onInbox, viewLabel = "View inbox", messageIcon = true) {
            val messages = state.messages.sortedByDescending { it.createdAt }.take(2)
            if (messages.isEmpty()) EmptySection(state.errors.any { it in setOf("team messages", "project team") }, "Messages from your team will appear here.")
            messages.forEach { message -> DashboardRow({ onConversation(message.id, message.project) }, grouped = true) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    Initials(message.initials, Modifier.size(34.dp))
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            Box(Modifier.weight(1f)) { Heading(message.title, 12) }; Copy(displayDate(message.createdAt), 9)
                        }
                        Text(message.preview, color = Muted, fontSize = 12.sp, lineHeight = 17.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
                    }
                    if (message.unread > 0) Badge(containerColor = Blue) { Text(if (message.unread > 99) "99+" else message.unread.toString(), color = Color.White) }
                    Text("›", color = Blue)
                }
            } }
        }
    }
}

@Composable
private fun DashboardPanel(container: Color = Color.White, content: @Composable ColumnScope.() -> Unit) {
    Surface(Modifier.fillMaxWidth(), color = container, shape = NexusCardShape, border = BorderStroke(1.dp, Color(0xFFDDE4EE))) {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(12.dp), content = content)
    }
}

@Composable
private fun DashboardSection(title: String, subtitle: String? = null, onViewAll: (() -> Unit)? = null,
    viewLabel: String = "View all", messageIcon: Boolean = false, content: @Composable ColumnScope.() -> Unit) {
    val body: @Composable ColumnScope.() -> Unit = {
            Row(Modifier.fillMaxWidth().padding(vertical = if (messageIcon) 0.dp else 8.dp), verticalAlignment = Alignment.CenterVertically) {
                if (messageIcon) { Icon(Icons.Outlined.ChatBubbleOutline, null, Modifier.size(16.dp), tint = Blue); Spacer(Modifier.width(8.dp)) }
                Column(Modifier.weight(1f)) {
                    DashboardSectionLabel(title)
                    subtitle?.let { Copy(it, 12) }
                }
                onViewAll?.let { Text("$viewLabel  ›", Modifier.clickable(onClick = it).padding(vertical = 8.dp), color = Blue, fontSize = 12.sp) }
            }
            if (messageIcon) HorizontalDivider(color = NexusColors.Border)
            content()
    }
    if (messageIcon) DashboardPanel(content = body)
    else Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(10.dp), content = body)
}

@Composable
private fun DashboardSectionLabel(title: String, color: Color = Blue) {
    Text(title.uppercase(), color = color, fontSize = 14.sp, lineHeight = 20.sp,
        letterSpacing = 0.sp, fontWeight = FontWeight.Medium)
}

@Composable
private fun DashboardRow(onClick: () -> Unit, grouped: Boolean = false, content: @Composable ColumnScope.() -> Unit) {
    Surface(onClick = onClick, color = Color.White, shape = NexusCardShape, shadowElevation = if (grouped) 0.dp else 2.dp) {
        Column(Modifier.fillMaxWidth().padding(horizontal = if (grouped) 0.dp else 14.dp, vertical = 14.dp), verticalArrangement = Arrangement.spacedBy(8.dp), content = content)
    }
    if (grouped) HorizontalDivider(color = NexusColors.Border.copy(alpha = .7f))
}

@Composable
private fun TitleStatus(title: String, status: String) {
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.Top) {
        Text(title, Modifier.weight(1f), fontSize = 12.sp, lineHeight = 17.sp, color = Muted, maxLines = 2, overflow = TextOverflow.Ellipsis)
        DashboardStatus(status)
    }
}

@Composable
private fun DashboardStatus(status: String) {
    val active = status in setOf("IN_PROGRESS", "ACTIVATED")
    val hold = status == "ON_HOLD"
    Surface(color = if (active) Color(0xFFDFF2E8) else if (hold) Color(0xFFFFF2D8) else Color(0xFFEDF1FB), shape = RoundedCornerShape(4.dp)) {
        Text("● " + if (status == "SUBMITTED") "Pending" else statusLabel(status), Modifier.padding(horizontal = 6.dp, vertical = 4.dp), fontSize = 11.sp,
            color = if (active) Color(0xFF247654) else if (hold) Color(0xFF986100) else Blue)
    }
}

@Composable private fun Metadata(icon: androidx.compose.ui.graphics.vector.ImageVector, text: String) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
        Icon(icon, null, Modifier.size(12.dp), tint = Muted); Copy(text, 10)
    }
}

@Composable
private fun DashboardButton(label: String, onClick: () -> Unit, modifier: Modifier = Modifier,
    light: Boolean = false, compact: Boolean = false) {
    Button(onClick, modifier.heightIn(min = if (compact) NexusCompactButtonHeight else NexusButtonHeight), shape = NexusButtonShape,
        colors = ButtonDefaults.buttonColors(containerColor = if (light) Color.White else Blue, contentColor = if (light) Blue else Color.White),
        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 9.dp)) {
        Text(label, fontSize = 14.sp, lineHeight = 19.sp, fontWeight = FontWeight.SemiBold)
    }
}

@Composable private fun Initials(text: String, modifier: Modifier) {
    Surface(modifier, shape = RoundedCornerShape(50), color = Color(0xFFEBF0FF)) {
        Box(contentAlignment = Alignment.Center) { Text(text, fontSize = 9.sp, color = Blue) }
    }
}
@Composable private fun Heading(text: String, size: Int = 16) { Text(text, fontSize = size.coerceAtLeast(14).sp, lineHeight = (size.coerceAtLeast(14) + 5).sp, color = Ink, fontWeight = FontWeight.SemiBold) }
@Composable private fun Copy(text: String, size: Int = 13) { Text(text, fontSize = size.coerceAtLeast(12).sp, lineHeight = (size.coerceAtLeast(12) + 6).sp, color = Muted) }
@Composable private fun EmptySection(failed: Boolean, empty: String) {
    Box(Modifier.padding(16.dp)) { Copy(if (failed) "This section couldn't be loaded. Use Retry above to refresh." else empty) }
}

@Composable
private fun DashboardMetric(value: Int, title: String, subtitle: String, icon: androidx.compose.ui.graphics.vector.ImageVector,
    onClick: () -> Unit, modifier: Modifier = Modifier) {
    Surface(onClick = onClick, modifier = modifier, color = Blue, shape = NexusCardShape) {
        Column(Modifier.padding(14.dp).heightIn(min = 112.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Icon(icon, null, Modifier.size(18.dp), tint = Color.White)
            NexusCountUp(value, fontSize = 30.sp, lineHeight = 36.sp, fontWeight = FontWeight.Bold, color = Color.White)
            Text(title, fontSize = 14.sp, lineHeight = 20.sp, fontWeight = FontWeight.SemiBold, color = Color.White)
            Text(subtitle, fontSize = 12.sp, lineHeight = 17.sp, color = Color.White.copy(alpha = .8f))
        }
    }
}
