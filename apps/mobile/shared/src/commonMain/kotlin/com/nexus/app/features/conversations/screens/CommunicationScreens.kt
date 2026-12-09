package com.nexus.app.features.conversations.screens

import com.nexus.app.core.components.SplitHero
import com.nexus.app.core.theme.NexusButtonHeight

import com.nexus.app.core.theme.NexusCardShape

import com.nexus.app.core.components.LocalNexusBottomPadding
import com.nexus.app.core.components.NexusSkeletonPage
import com.nexus.app.core.components.NexusSkeletonContent
import com.nexus.app.core.components.SkeletonLayout
import com.nexus.app.core.theme.NexusButtonShape
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.automirrored.outlined.Send
import androidx.compose.material.icons.outlined.*
import androidx.compose.foundation.border
import com.nexus.app.features.conversations.components.*
import com.nexus.app.features.workflow.viewmodel.WorkflowViewModel
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.draw.clip
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.Alignment
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.repeatOnLifecycle
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import com.nexus.app.core.theme.NexusColors
import com.nexus.app.features.conversations.viewmodel.ConversationsViewModel
import com.nexus.app.features.notifications.viewmodel.NotificationsViewModel
import com.nexus.app.features.notifications.model.projectId
import com.nexus.app.features.notifications.model.routingKey
import org.koin.compose.viewmodel.koinViewModel
import com.nexus.app.features.conversations.model.ConversationBooking
import com.nexus.app.features.conversations.model.conversationTimeline
import com.nexus.app.features.projects.model.ProjectChatMessage
import com.nexus.app.features.projects.model.ProjectConversationRow
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import kotlinx.datetime.toLocalDateTime
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.isActive

@Composable
fun NotificationsScreen(
    onRequest: (String) -> Unit,
    onProject: (String) -> Unit = {},
    viewModel: NotificationsViewModel = koinViewModel(),
    conversationsViewModel: ConversationsViewModel = koinViewModel()
) {
    val state by viewModel.state.collectAsState()
    val conversations by conversationsViewModel.state.collectAsState()
    val bookings = conversations.page.conversations.flatMap { it.bookings }.associateBy { it.id }
    val groups = remember(state.feed.notifications) {
        state.feed.notifications.groupBy { it.routingKey }.values
            .map { it.sortedByDescending { notice -> notice.createdAt } }
            .sortedByDescending { it.first().createdAt }
    }
    var expanded by rememberSaveable { mutableStateOf<String?>(null) }
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) { viewModel.refresh() }
    if (state.loading && groups.isEmpty()) { NexusSkeletonPage(SkeletonLayout.NOTIFICATIONS); return }
    LazyColumn(Modifier.fillMaxSize().background(Color(0xFFF1F4FC)).padding(horizontal = 20.dp),
        contentPadding = PaddingValues(bottom = LocalNexusBottomPadding.current),
        verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item {
            Row(Modifier.fillMaxWidth().padding(vertical = 8.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text("Unread", fontSize = 14.sp, color = NexusColors.TextSecondary)
                    Surface(color = NexusColors.PrimaryBlue, shape = RoundedCornerShape(50)) {
                        Text(state.feed.unreadCount.toString(), Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                            fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = Color.White)
                    }
                    IconButton(onClick = viewModel::refresh, modifier = Modifier.size(40.dp)) {
                        Icon(Icons.Outlined.Refresh, "Refresh notifications", tint = NexusColors.PrimaryBlue, modifier = Modifier.size(18.dp))
                    }
                }
                TextButton(shape = NexusButtonShape, onClick = viewModel::readAll,
                    enabled = state.feed.unreadCount > 0,
                    contentPadding = PaddingValues(0.dp)) {
                    Icon(Icons.Outlined.DoneAll, null, Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Mark all as read", fontSize = 13.sp)
                }
            }
        }
        state.error?.let { error ->
            item { Text(error, color = NexusColors.ErrorRed, modifier = Modifier.padding(vertical = 12.dp)) }
        }
        if (!state.loading && groups.isEmpty()) item { Text("You're all caught up.", Modifier.padding(16.dp)) }
        items(groups, key = { it.first().routingKey }) { updates ->
            val latest = updates.first()
            val groupKey = latest.routingKey
            val unread = updates.any { it.readAt == null }
            val booking = latest.requestId?.let(bookings::get)
            Surface(color = if (unread) Color(0xFFEAF0FF) else Color.White, shape = NexusCardShape,
                border = androidx.compose.foundation.BorderStroke(1.dp, if (unread) Color(0xFFD3DFFA) else NexusColors.Border)) {
                Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Column(Modifier.fillMaxWidth().clickable {
                        viewModel.openGroup(updates, onProject = onProject, onRequest = onRequest)
                    },
                        verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                            if (unread) Icon(Icons.Outlined.Circle, "Unread notification", tint = NexusColors.PrimaryBlue,
                                modifier = Modifier.size(8.dp).background(NexusColors.PrimaryBlue, RoundedCornerShape(50)))
                            Text(if (latest.projectId != null) "Project updates" else
                                booking?.title?.takeIf { it.isNotBlank() } ?: booking?.serviceName?.takeIf { it.isNotBlank() }
                                ?: "Service updates", fontSize = 14.sp, lineHeight = 20.sp,
                                fontWeight = FontWeight.SemiBold, color = NexusColors.PrimaryBlue)
                        }
                        booking?.referenceNumber?.let { Text(it, fontSize = 11.sp, color = NexusColors.TextSecondary) }
                        Text(latest.summary, fontSize = 14.sp, lineHeight = 21.sp,
                            fontWeight = if (unread) FontWeight.SemiBold else FontWeight.Normal,
                            color = if (unread) NexusColors.TextPrimary else NexusColors.TextSecondary)
                        Text(displayTime(latest.createdAt), fontSize = 12.sp, color = NexusColors.TextSecondary)
                    }
                    if (updates.size > 1) {
                        TextButton(onClick = { expanded = if (expanded == groupKey) null else groupKey },
                            contentPadding = PaddingValues(0.dp), shape = NexusButtonShape) {
                            Text(if (expanded == groupKey) "Hide updates" else "${updates.size} updates - View all", fontSize = 12.sp)
                        }
                        if (expanded == groupKey) updates.drop(1).forEach { notification ->
                            HorizontalDivider(color = NexusColors.Border)
                            Column(Modifier.fillMaxWidth().clickable {
                                viewModel.open(notification, onProject = onProject, onRequest = onRequest)
                            }.padding(vertical = 6.dp)) {
                                Text(notification.summary, fontSize = 13.sp,
                                    fontWeight = if (notification.readAt == null) FontWeight.SemiBold else FontWeight.Normal)
                                Text(displayTime(notification.createdAt), fontSize = 11.sp, color = NexusColors.TextSecondary)
                            }
                        }
                    }
                }
            }
        }
        item { Spacer(Modifier.height(20.dp)) }
    }
}

private data class InboxConversation(
    val key: String, val id: String, val project: Boolean, val title: String,
    val subtitle: String, val preview: String, val updatedAt: String, val unreadCount: Int,
    val searchText: String, val imageUrl: String? = null,
)

@Composable
fun MessagesScreen(
    onConversation: (String) -> Unit,
    onProjectConversation: (String) -> Unit = {},
    currentUserId: String = "",
    viewModel: ConversationsViewModel = koinViewModel(),
) {
    val state by viewModel.state.collectAsState()
    var search by rememberSaveable { mutableStateOf("") }
    var searchFocused by remember { mutableStateOf(false) }
    val rows = remember(state.page, state.projectPage, state.archived, search) {
        fun preview(message: com.nexus.app.features.conversations.model.ChatMessage?): String =
            message?.let { if (it.deletedAt != null) "Message deleted" else it.body.orEmpty() } ?: "Start a conversation"
        val requests = state.page.conversations.filter { (it.status == "ARCHIVED") == state.archived }.map { row ->
            val title = row.acceptedDepartment?.head?.fullName ?: row.acceptedDepartment?.name ?: row.title
            val subtitle = row.service.name + if (row.bookings.size > 1) " - ${row.bookings.size} bookings" else ""
            InboxConversation("request-${row.id}", row.id, false, title, subtitle, preview(row.lastMessage),
                row.updatedAt, row.unreadCount,
                listOfNotNull(title, subtitle, row.client.fullName, row.title, row.referenceNumber,
                    row.acceptedDepartment?.name, preview(row.lastMessage)).plus(row.bookings.flatMap {
                    listOfNotNull(it.title, it.serviceName, it.referenceNumber)
                }).joinToString(" "), row.acceptedDepartment?.head?.imageUrl)
        }
        fun projectPreview(message: com.nexus.app.features.projects.model.ProjectChatMessage?): String =
            message?.body ?: "Start a conversation"
        val projects = state.projectPage.conversations.filter { it.archived == state.archived }.map { row ->
            InboxConversation("project-${row.id}", row.id, true, row.name, "Project team", projectPreview(row.lastMessage),
                row.updatedAt, row.unreadCount,
                (listOf(row.name, projectPreview(row.lastMessage)) + row.participants.mapNotNull { it.fullName }).joinToString(" "))
        }
        val terms = search.trim().split(Regex("\\s+")).filter { it.isNotEmpty() }
        (requests + projects).filter { row -> terms.all { row.searchText.contains(it, ignoreCase = true) } }
            .sortedWith(compareByDescending<InboxConversation> {
                runCatching { kotlinx.datetime.Instant.parse(it.updatedAt).toEpochMilliseconds() }.getOrDefault(Long.MIN_VALUE)
            }.thenBy { it.key })
    }
    val lifecycle = androidx.lifecycle.compose.LocalLifecycleOwner.current.lifecycle
    LaunchedEffect(viewModel, lifecycle) {
        lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            while (kotlinx.coroutines.currentCoroutineContext().isActive) {
                viewModel.refresh()
                delay(15_000)
            }
        }
    }
    val requestConversations = state.page.conversations.associateBy { it.id }
    val projectConversations = state.projectPage.conversations.associateBy { it.id }
    val hasMore = state.page.nextCursor != null || state.projectPage.nextCursor != null

    if (state.loading && state.page.conversations.isEmpty() && state.projectPage.conversations.isEmpty()) {
        NexusSkeletonPage(SkeletonLayout.INBOX)
        return
    }

    LazyColumn(
        Modifier.fillMaxSize().background(ConversationStyle.Background).padding(horizontal = 16.dp),
        contentPadding = PaddingValues(top = 20.dp, bottom = 20.dp + LocalNexusBottomPadding.current),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item { SplitHero(if (state.archived) "Archived messages" else "Messages") }
        if (state.archived) item {
            TextButton(onClick = { viewModel.setArchived(false) }, contentPadding = PaddingValues(0.dp), shape = NexusButtonShape) {
                Icon(Icons.AutoMirrored.Outlined.ArrowBack, null, Modifier.size(18.dp))
                Spacer(Modifier.width(8.dp))
                Text("Back to conversations", fontSize = 13.sp)
            }
        }
        item {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                androidx.compose.foundation.text.BasicTextField(
                    value = search,
                    onValueChange = { search = it },
                    modifier = Modifier.weight(1f).height(44.dp).onFocusChanged { searchFocused = it.isFocused },
                    singleLine = true,
                    textStyle = androidx.compose.ui.text.TextStyle(fontSize = 14.sp, color = ConversationStyle.Ink),
                    cursorBrush = androidx.compose.ui.graphics.SolidColor(ConversationStyle.Navy),
                    decorationBox = { input ->
                        Surface(Modifier.fillMaxSize(), shape = NexusButtonShape, color = Color.White,
                            border = androidx.compose.foundation.BorderStroke(if (searchFocused) 1.5.dp else 1.dp,
                                if (searchFocused) ConversationStyle.Navy else NexusColors.Border)) {
                            Row(Modifier.fillMaxSize().padding(horizontal = 12.dp),
                                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                Icon(Icons.Outlined.Search, null, Modifier.size(18.dp), tint = ConversationStyle.Navy)
                                Box(Modifier.weight(1f), contentAlignment = Alignment.CenterStart) {
                                    if (search.isEmpty()) Text("Search conversations…", fontSize = 14.sp, color = ConversationStyle.Muted)
                                    input()
                                }
                                if (search.isNotEmpty()) IconButton(onClick = { search = "" }, modifier = Modifier.size(32.dp)) {
                                    Icon(Icons.Outlined.Close, "Clear search", Modifier.size(18.dp), tint = ConversationStyle.Navy)
                                }
                            }
                        }
                    },
                )
                OutlinedIconButton(onClick = { viewModel.setArchived(!state.archived) }, enabled = !state.loading,
                    shape = NexusButtonShape, colors = IconButtonDefaults.outlinedIconButtonColors(
                        containerColor = if (state.archived) ConversationStyle.Navy else Color.White,
                        contentColor = if (state.archived) Color.White else ConversationStyle.Navy)) {
                    Icon(Icons.Outlined.Archive, if (state.archived) "Show all conversations" else "Show archived conversations", Modifier.size(20.dp))
                }
            }
        }
        item {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(if (state.archived) "Archived conversations" else "Conversations", fontSize = 19.sp,
                    fontWeight = FontWeight.Bold, color = ConversationStyle.Ink)
                Badge(containerColor = ConversationStyle.Navy, contentColor = Color.White) { Text(rows.size.toString(), fontSize = 10.sp) }
            }
        }
        item {
            state.error?.let {
                Text("Unable to load conversations. Please try again.", color = NexusColors.ErrorRed)
                TextButton(
                    shape = NexusButtonShape,
                    onClick = { viewModel.refresh(state.archived) },
                    enabled = !state.loading,
                ) { Text("Retry") }
            }
        }
        if (!state.loading && state.error == null && rows.isEmpty()) {
            item {
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(
                        text = if (search.isNotBlank()) "No conversations found." else if (state.archived) "No archived conversations" else "No conversations yet.",
                        color = if (state.archived) ConversationStyle.Ink else NexusColors.TextSecondary,
                        fontWeight = if (state.archived) FontWeight.SemiBold else FontWeight.Normal,
                        fontSize = 14.sp,
                    )
                    if (state.archived && search.isBlank()) {
                        Text(
                            text = "Completed project chats will appear here.",
                            color = NexusColors.TextSecondary,
                            fontSize = 12.sp,
                        )
                    }
                }
            }
        }
        items(rows, key = { it.key }) { entry ->
            if (entry.project) {
                val project = projectConversations[entry.id] ?: return@items
                ProjectConversationCard(
                    project = project,
                    currentUserId = currentUserId,
                    onClick = { onProjectConversation(project.id) },
                )
            } else {
                val row = requestConversations[entry.id] ?: return@items
                val highlighted = row.unreadCount > 0
                val ink = if (highlighted) Color.White else ConversationStyle.Ink
                val muted = if (highlighted) Color.White.copy(alpha = .8f) else ConversationStyle.Muted
                Card(
                    onClick = { onConversation(row.id) },
                    shape = NexusCardShape,
                    elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
                    colors = CardDefaults.cardColors(containerColor = if (highlighted) ConversationStyle.Navy else Color.White),
                ) {
                    Row(Modifier.fillMaxWidth().padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                        ChatAvatar(entry.title, row.acceptedDepartment?.head?.imageUrl)
                        Spacer(Modifier.width(12.dp))
                        Column(Modifier.weight(1f)) {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                Text(
                                    row.acceptedDepartment?.head?.fullName ?: row.acceptedDepartment?.name ?: row.title,
                                    fontSize = 14.sp,
                                    fontWeight = if (row.unreadCount > 0) FontWeight.Bold else FontWeight.Medium,
                                    color = ink,
                                    modifier = Modifier.weight(1f),
                                    maxLines = 1,
                                    overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis,
                                )
                                Text(entry.updatedAt.take(10), fontSize = 9.sp, color = muted)
                            }
                            Text(
                                row.service.name + if (row.bookings.size > 1) " - ${row.bookings.size} bookings" else "",
                                fontSize = 12.sp,
                                color = muted,
                                maxLines = 1, overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis,
                            )
                            Text(
                                row.lastMessage?.let { if (it.deletedAt != null) "Message deleted" else it.body.orEmpty() }
                                    ?: "Start a conversation",
                                maxLines = 1,
                                fontSize = 12.sp,
                                lineHeight = 18.sp,
                                color = muted,
                                overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis,
                            )
                        }
                        ConversationUnreadCount(row.unreadCount, highlighted)
                    }
                }
            }
        }
        if (hasMore) {
            item {
                TextButton(
                    shape = NexusButtonShape,
                    onClick = { viewModel.refresh(more = true) },
                    enabled = !state.loading,
                ) { Text("Load more") }
            }
        }
    }
}

@Composable
private fun ConversationUnreadCount(count: Int, inverse: Boolean = false) {
    Box(Modifier.padding(start = 14.dp, end = 4.dp).widthIn(min = 20.dp), contentAlignment = Alignment.Center) {
        if (count > 0) Badge(containerColor = if (inverse) Color.White else NexusColors.PrimaryBlue,
            contentColor = if (inverse) ConversationStyle.Navy else Color.White) {
            Text(if (count > 99) "99+" else count.toString(), fontSize = 10.sp)
        }
    }
}

@Composable
private fun ProjectConversationCard(
    project: ProjectConversationRow,
    currentUserId: String,
    onClick: () -> Unit,
) {
    val members = project.participants
        .filter { currentUserId.isEmpty() || it.id != currentUserId }
        .mapNotNull { it.fullName?.takeIf(String::isNotBlank) }
        .joinToString(", ")
        .ifEmpty { "Awaiting staff assignment" }
    val prefix = when {
        project.archived -> "Archived project"
        project.isGroup -> "Project group"
        else -> "Project"
    }
    val preview = project.lastMessage?.let { msg ->
        msg.body?.takeIf { it.isNotBlank() }
            ?: msg.deliverable?.let { "Shared deliverable: ${it.title}" }
            ?: "Start a conversation"
    } ?: "Start a conversation"

    val highlighted = project.unreadCount > 0
    val ink = if (highlighted) Color.White else ConversationStyle.Ink
    val muted = if (highlighted) Color.White.copy(alpha = .8f) else ConversationStyle.Muted
    Card(
        onClick = onClick,
        shape = NexusCardShape,
        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
        colors = CardDefaults.cardColors(containerColor = if (highlighted) ConversationStyle.Navy else Color.White),
    ) {
        Row(Modifier.fillMaxWidth().padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
            ChatAvatar(project.name.ifBlank { "Project" })
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(
                    text = project.name.ifBlank { "Project chat" },
                    fontSize = 14.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = ink, modifier = Modifier.weight(1f),
                    maxLines = 1, overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis,
                )
                Text(project.updatedAt.take(10), fontSize = 9.sp, color = muted)
                }
                Text(
                    text = "$prefix \u00B7 $members",
                    fontSize = 12.sp,
                    color = muted,
                    maxLines = 1,
                    overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis,
                )
                Text(
                    text = preview,
                    maxLines = 1,
                    overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis,
                    fontSize = 12.sp,
                    lineHeight = 18.sp,
                    color = muted,
                )
            }
            ConversationUnreadCount(project.unreadCount, highlighted)
        }
    }
}

@Composable
fun ChatScreen(
    id: String,
    userId: String,
    onBack: () -> Unit,
    onDetails: (String) -> Unit,
    onBooking: (String) -> Unit = onDetails,
    viewModel: ConversationsViewModel = koinViewModel(),
    selectedBookingId: String? = null,
    onOpenProject: ((String) -> Unit)? = null,
) {
    val state by viewModel.state.collectAsState()
    val workflowViewModel: WorkflowViewModel = koinViewModel()
    val workflowState by workflowViewModel.state.collectAsState()
    val files = com.nexus.app.core.files.LocalPlatformFiles.current
    var draft by rememberSaveable(id, state.selectedBookingId) { mutableStateOf("") }
    var tools by remember(id) { mutableStateOf(false) }
    var attachmentChooser by remember(id) { mutableStateOf(false) }
    var chooser by remember(id) { mutableStateOf(false) }
    val visibleMessages = state.messages.filter { it.booking == null || it.booking.id == state.selectedBookingId }
    val visiblePending = state.pending.filter { it.bookingId == null || it.bookingId == state.selectedBookingId }
    val timeline = remember(visibleMessages, state.attachments) { conversationTimeline(visibleMessages, state.attachments) }
    val list = key(state.selectedBookingId) { rememberLazyListState() }
    val conversation = state.history?.conversation
    val workflow = workflowState.workflow?.takeIf { it.request.id == state.selectedBookingId }
    val selectedBooking = conversation?.bookings?.find { it.id == state.selectedBookingId }
    fun openDetails() { state.history?.selectedBookingId?.let(onDetails) }

    LaunchedEffect(id, selectedBookingId) {
        viewModel.open(id)
        selectedBookingId?.let(viewModel::selectBooking)
        viewModel.foreground(true)
    }
    LaunchedEffect(state.selectedBookingId, state.selectedWorkflow?.version) {
        state.history?.selectedBookingId?.let { workflowViewModel.open(it) }
    }
    LaunchedEffect(workflowState.selectedFileId) {
        if (workflowState.selectedFileId != null) viewModel.refreshAttachments()
    }
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) {
        viewModel.foreground(true)
        state.selectedBookingId?.let(workflowViewModel::open)
    }
    LifecycleEventEffect(Lifecycle.Event.ON_PAUSE) { viewModel.foreground(false) }
    DisposableEffect(id) { onDispose { viewModel.foreground(false) } }
    LaunchedEffect(state.selectedBookingId, timeline.lastOrNull()?.id, visiblePending.size) {
        if (timeline.isNotEmpty() || visiblePending.isNotEmpty()) {
            snapshotFlow { list.layoutInfo.totalItemsCount }.first { it > 0 }
            list.scrollToItem(list.layoutInfo.totalItemsCount - 1)
        }
    }


    if (state.loading && state.history == null) { NexusSkeletonPage(SkeletonLayout.CHAT); return }
    Column(Modifier.fillMaxSize().imePadding().background(ConversationStyle.Background)) {
        Row(Modifier.fillMaxWidth().height(60.dp).background(Color.White).padding(horizontal = 12.dp),
            verticalAlignment = Alignment.CenterVertically) {
            IconButton(onClick = onBack, modifier = Modifier.size(32.dp)) {
                Icon(Icons.AutoMirrored.Outlined.ArrowBack, "Back to messages", Modifier.size(20.dp), tint = ConversationStyle.Navy)
            }
            ChatAvatar(conversation?.head?.fullName ?: "CV", modifier = Modifier.size(36.dp))
            Spacer(Modifier.width(10.dp))
            Column(Modifier.weight(1f)) {
                Text(conversation?.head?.fullName ?: "Conversation", fontSize = 15.sp, lineHeight = 20.sp,
                    fontWeight = FontWeight.SemiBold, color = ConversationStyle.Ink, maxLines = 1, overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis)
                Text("${conversation?.department?.name.orEmpty()} \u00B7 ${conversation?.bookings?.size ?: 0} bookings", fontSize = 11.sp, lineHeight = 16.sp, color = ConversationStyle.Muted, maxLines = 1)
            }
            IconButton(onClick = viewModel::profile, enabled = conversation?.head != null, modifier = Modifier.size(36.dp)) {
                Icon(Icons.Outlined.PersonOutline, "View specialist profile", Modifier.size(20.dp), tint = ConversationStyle.Navy)
            }
            IconButton(onClick = ::openDetails, modifier = Modifier.size(36.dp)) {
                Icon(Icons.Outlined.Info, "Conversation details", Modifier.size(20.dp), tint = ConversationStyle.Navy)
            }
        }
        selectedBooking?.let { booking ->
            Text(booking.title, Modifier.fillMaxWidth().background(Color.White).padding(horizontal = 20.dp, vertical = 8.dp),
                fontSize = 12.sp, color = ConversationStyle.Muted)
        }
        HorizontalDivider(color = ConversationStyle.Divider)
        LazyColumn(Modifier.weight(1f).fillMaxWidth(), state = list, contentPadding = PaddingValues(14.dp), verticalArrangement = Arrangement.spacedBy(14.dp, Alignment.Bottom)) {
            if (state.reconnecting) item { Text("Reconnecting...", fontSize = 12.sp, color = ConversationStyle.Muted) }
            state.error?.let { error -> item { Text(error, color = NexusColors.ErrorRed, fontSize = 12.sp) } }
            items(state.history?.meetings.orEmpty().filter { it.status == "SCHEDULED" }, key = { "meeting-${it.id}" }) { meeting ->
                ConversationMeetingCard(meeting, state.history?.canSend == true && state.history?.archived != true,
                    state.meetingBusy, state.meetingError, viewModel::clearMeetingError,
                    viewModel::requestMeetingReschedule)
            }
            workflow?.let { workflow ->
                item { Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
                    ChatWorkflowForms(workflow, workflowState.busy, workflowState.selectedFileId,
                        workflowViewModel::action, onDetails = { onDetails(workflow.request.id) },
                        onDocuments = { onBooking(workflow.request.id) },
                        onFile = { file -> files?.let { workflowViewModel.file(it, file, false) } },
                        onOpenProject = onOpenProject,
                        onUpload = files?.let { platform -> { workflowViewModel.upload(platform, workflow.request.id) } })
                } }
                items(workflow.events.takeLast(3), key = { "event-${it.id}" }) { event ->
                    SystemEventRow(event.summary, event.summary.contains("verified", ignoreCase = true))
                }
            }
            if (state.history?.nextCursor != null) item { TextButton(shape = NexusButtonShape, onClick = viewModel::older) { Text("Load earlier messages", fontSize = 12.sp) } }
            state.attachmentError?.let { error -> item {
                Text(error, color = NexusColors.ErrorRed, fontSize = 12.sp)
                TextButton(shape = NexusButtonShape, onClick = viewModel::refreshAttachments) { Text("Retry attachments") }
            } }
            items(timeline, key = { it.id }) { entry ->
                val attachment = entry.attachment
                if (attachment != null) {
                    ConversationAttachmentCard(attachment, attachment.file.uploaderId == userId,
                        load = { viewModel.attachmentContent(attachment) })
                    return@items
                }
                val message = entry.message ?: return@items
                val own = message.sender.id == userId
                Column(Modifier.fillMaxWidth(), horizontalAlignment = if (own) Alignment.End else Alignment.Start) {
                    ChatMessageBubble(own, deleted = message.deletedAt != null) {
                        Text(if (message.deletedAt != null) "Message deleted" else message.body.orEmpty())
                    }
                    if (message.booking == null && conversation?.bookings.orEmpty().size > 1) {
                        Text("Shared conversation", fontSize = 10.sp, color = ConversationStyle.Muted)
                    }
                    Text(displayTime(message.createdAt) + if (message.editedAt != null) " - Edited" else "", Modifier.padding(top = 4.dp), fontSize = 10.sp, color = ConversationStyle.Muted)
                }
            }
            items(visiblePending, key = { it.clientMessageId }) { pending ->
                Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.End) {
                    Surface(shape = NexusCardShape, color = ConversationStyle.Notice) { Text(pending.body, Modifier.padding(12.dp), fontSize = 14.sp) }
                    if (pending.failed) {
                        pending.failureReason?.let { Text(it, color = NexusColors.ErrorRed, fontSize = 12.sp) }
                        TextButton(shape = NexusButtonShape, onClick = { viewModel.retry(pending) }) { Text("Send failed - Retry", fontSize = 12.sp) }
                    }
                    else Text("Sending...", fontSize = 11.sp, color = ConversationStyle.Muted)
                }
            }
        }
        HorizontalDivider(color = ConversationStyle.Divider)
        Column(Modifier.fillMaxWidth().background(Color.White).padding(start = 12.dp, end = 12.dp, top = 10.dp, bottom = 12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            if (tools) Surface(modifier = Modifier.widthIn(max = 285.dp).fillMaxWidth(), color = Color.White,
                shape = NexusCardShape, border = androidx.compose.foundation.BorderStroke(1.dp, ConversationStyle.Border)) {
                Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text("Conversation tools", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = ConversationStyle.Muted)
                    ConversationTool(Icons.Outlined.AttachFile, "Attach file", enabled = !workflowState.busy && state.history?.canSend == true) {
                        tools = false
                        attachmentChooser = true
                        workflowViewModel.loadAttachmentOptions(conversation?.bookings.orEmpty().filter { it.status !in listOf("CLOSED", "CANCELLED") }.map { it.id })
                    }
                    ConversationTool(Icons.Outlined.AssignmentTurnedIn, "Agreement and payment") { tools = false; chooser = true }
                }
            }
            workflowState.uploadProgress?.let { LinearProgressIndicator(progress = { it }, modifier = Modifier.fillMaxWidth(), color = ConversationStyle.Navy) }
            if (workflowState.busy) LinearProgressIndicator(Modifier.fillMaxWidth(), color = ConversationStyle.Navy)
            workflowState.error?.let {
                Text(it, color = NexusColors.ErrorRed, fontSize = 12.sp)
                TextButton(shape = NexusButtonShape, enabled = !workflowState.busy,
                    onClick = { state.selectedBookingId?.let(workflowViewModel::open) }) { Text("Retry booking forms") }
            }
            if (workflowState.pendingAction && !workflowState.busy) {
                TextButton(shape = NexusButtonShape, onClick = workflowViewModel::retryAction) { Text("Confirm previous action") }
            }
            if (state.history?.canSend == true) {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    SquareChatAction(Icons.Outlined.Add, "Conversation tools", { tools = !tools })
                    Box(Modifier.weight(1f).heightIn(min = 48.dp).clip(NexusCardShape).background(ConversationStyle.Notice).padding(12.dp), contentAlignment = Alignment.CenterStart) {
                        androidx.compose.foundation.text.BasicTextField(value = draft, onValueChange = { if (it.length <= 4000) draft = it },
                            modifier = Modifier.fillMaxWidth(), maxLines = 4, textStyle = androidx.compose.ui.text.TextStyle(fontSize = 14.sp, color = ConversationStyle.Ink),
                            decorationBox = { input -> if (draft.isEmpty()) Text("Write a message...", color = ConversationStyle.Muted, fontSize = 14.sp); input() })
                    }
                    SquareChatAction(Icons.AutoMirrored.Outlined.Send, "Send message", { viewModel.send(draft); draft = "" }, draft.isNotBlank())
                }
                Text("0/4000 \u00B7 Attachments up to 5 MB".replace("0/4000", "${draft.length}/4000"), fontSize = 11.sp, lineHeight = 18.sp, color = ConversationStyle.Muted)
            } else Text(if (state.history?.archived == true) "This conversation is read only." else "Messaging is unavailable.", fontSize = 12.sp, color = ConversationStyle.Muted)
        }
    }
    if (attachmentChooser) ConversationBookingSheet(
        workflowState.attachmentOptions.map { option -> ConversationBooking(
            id = option.request.id, title = option.request.title, serviceName = option.request.serviceName,
            referenceNumber = option.request.referenceNumber, workflowState = option.state,
        ) },
        onDismiss = { attachmentChooser = false },
        onContinue = { bookingId ->
            attachmentChooser = false
            if (files != null) workflowViewModel.upload(files, bookingId)
        },
        attachment = true,
        loading = workflowState.busy,
        error = workflowState.error,
        onRetry = { workflowViewModel.loadAttachmentOptions(conversation?.bookings.orEmpty().filter { it.status !in listOf("CLOSED", "CANCELLED") }.map { it.id }) },
    )
    if (chooser) ConversationBookingSheet(conversation?.bookings.orEmpty(), onDismiss = { chooser = false }, onContinue = { chooser = false; onBooking(it) })
    state.profile?.let { profile -> SpecialistProfileSheet(profile, conversation?.department?.name.orEmpty(), viewModel::closeProfile, state.profileLoading, state.profileError, viewModel::profile) }
}

@Composable
private fun ConversationTool(icon: androidx.compose.ui.graphics.vector.ImageVector, title: String, enabled: Boolean = true, onClick: () -> Unit) {
    Row(Modifier.fillMaxWidth().height(44.dp).clickable(enabled = enabled, onClick = onClick), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        Icon(icon, null, Modifier.size(18.dp), tint = ConversationStyle.Navy)
        Text(title, fontSize = 14.sp, color = ConversationStyle.Ink)
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun ConversationBookingSheet(bookings: List<ConversationBooking>, onDismiss: () -> Unit, onContinue: (String) -> Unit, attachment: Boolean = false, loading: Boolean = false, error: String? = null, onRetry: () -> Unit = {}) {
    var selected by remember { mutableStateOf<String?>(null) }
    ModalBottomSheet(onDismissRequest = onDismiss, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = Color.White, scrimColor = ConversationStyle.Ink.copy(alpha = .4f), shape = RoundedCornerShape(topStart = 16.dp, topEnd = 16.dp), dragHandle = null) {
        Column(Modifier.fillMaxWidth().padding(start = 20.dp, end = 20.dp, top = 20.dp, bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(24.dp)) {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Row(verticalAlignment = Alignment.Top) {
                    Text(if (attachment) "Attach file:\nchoose a booking" else "Agreement and payment:\nchoose a booking", Modifier.weight(1f), fontSize = 22.sp, lineHeight = 28.sp, fontWeight = FontWeight.SemiBold, color = ConversationStyle.Ink)
                    IconButton(onClick = onDismiss, modifier = Modifier.size(32.dp)) { Icon(Icons.Outlined.Close, "Close booking chooser", Modifier.size(20.dp), tint = ConversationStyle.Muted) }
                }
                Text(if (attachment) "Share a brief, reference, or document for an eligible booking." else "Review a booking's agreement, signed documents, and payment requirements before work begins.", fontSize = 14.sp, lineHeight = 21.sp, color = ConversationStyle.Muted)
            }
            Column(Modifier.heightIn(max = 300.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text("Choose the service this tool applies to.", fontSize = 14.sp, color = ConversationStyle.Ink)
                if (loading) NexusSkeletonContent(SkeletonLayout.SPECIALISTS)
                if (error != null) {
                    Text(error, color = NexusColors.ErrorRed, fontSize = 12.sp)
                    TextButton(shape = NexusButtonShape, onClick = onRetry, enabled = !loading) { Text("Retry booking options") }
                } else if (attachment && !loading && bookings.isEmpty()) {
                    Text("No eligible bookings for attachments at the current stage.", fontSize = 14.sp, color = ConversationStyle.Muted)
                }
                bookings.forEach { booking -> BookingOption(booking, selected == booking.id, { selected = booking.id }) }
            }
        }
        HorizontalDivider(color = ConversationStyle.Divider)
        Row(Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 16.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            OutlinedButton(onClick = onDismiss, modifier = Modifier.weight(1f).height(NexusButtonHeight), shape = NexusButtonShape, border = androidx.compose.foundation.BorderStroke(1.dp, ConversationStyle.Border)) { Text("Cancel", color = ConversationStyle.Navy, fontSize = 14.sp) }
            Button(onClick = { selected?.let(onContinue) }, enabled = !loading && error == null && bookings.any { it.id == selected }, modifier = Modifier.weight(1f).height(NexusButtonHeight), shape = NexusButtonShape,
                colors = ButtonDefaults.buttonColors(containerColor = ConversationStyle.Navy, disabledContainerColor = Color(0xFFE5E8EE), disabledContentColor = Color(0xFF9AA4B4))) { Text("Continue", fontSize = 14.sp) }
        }
    }
}

private fun displayTime(value: String): String = try {
    kotlinx.datetime.Instant.parse(value).toLocalDateTime(kotlinx.datetime.TimeZone.currentSystemDefault()).let {
        "${it.date} ${it.hour.toString().padStart(2, '0')}:${it.minute.toString().padStart(2, '0')}"
    }
} catch (_: IllegalArgumentException) { value }

@Composable
fun ProjectConversationScreen(
    projectId: String,
    userId: String,
    onBack: () -> Unit,
    onDeliverables: () -> Unit = {},
    viewModel: ConversationsViewModel = koinViewModel(),
) {
    val state by viewModel.state.collectAsState()
    var draft by rememberSaveable(projectId) { mutableStateOf("") }
    val list = rememberLazyListState()
    val history = state.projectHistory
    val title = history?.project?.name?.takeIf { it.isNotBlank() }
        ?: history?.conversation?.fullName?.takeIf { it.isNotBlank() }
        ?: "Project chat"
    val subtitle = history?.participants
        ?.mapNotNull { it.fullName?.takeIf(String::isNotBlank) }
        ?.takeIf { it.isNotEmpty() }
        ?.joinToString(", ")
        ?: history?.conversation?.position
        ?: "Project chat"

    LaunchedEffect(projectId) {
        viewModel.openProject(projectId)
        while (isActive) {
            delay(15_000)
            viewModel.refreshProject(projectId)
        }
    }
    DisposableEffect(projectId) {
        onDispose { viewModel.closeProject() }
    }
    LaunchedEffect(state.projectMessages.size, state.projectPending.size) {
        val total = state.projectMessages.size + state.projectPending.size
        if (total > 0) {
            list.animateScrollToItem(total - 1)
        }
    }

    if (state.projectLoading && history == null) { NexusSkeletonPage(SkeletonLayout.CHAT); return }

    Column(Modifier.fillMaxSize().imePadding().background(ConversationStyle.Background)) {
        Row(
            Modifier.fillMaxWidth().height(60.dp).background(Color.White).padding(horizontal = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            IconButton(onClick = onBack, modifier = Modifier.size(32.dp)) {
                Icon(
                    Icons.AutoMirrored.Outlined.ArrowBack,
                    "Back to messages",
                    Modifier.size(20.dp),
                    tint = ConversationStyle.Navy,
                )
            }
            ChatAvatar(title, modifier = Modifier.size(36.dp))
            Spacer(Modifier.width(10.dp))
            Column(Modifier.weight(1f)) {
                Text(
                    text = title,
                    fontSize = 18.sp,
                    lineHeight = 22.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = ConversationStyle.Ink,
                    maxLines = 1,
                    overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis,
                )
                Text(
                    text = subtitle,
                    fontSize = 12.sp,
                    lineHeight = 18.sp,
                    color = ConversationStyle.Muted,
                    maxLines = 1,
                    overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis,
                )
            }
            if (history?.archived == true) {
                WorkflowPill("Archived", complete = false)
            }
        }
        HorizontalDivider(color = ConversationStyle.Divider)
        LazyColumn(
            Modifier.weight(1f).fillMaxWidth(),
            state = list,
            contentPadding = PaddingValues(20.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp, Alignment.Bottom),
        ) {
            state.projectError?.let { error ->
                item {
                    Text(error, color = NexusColors.ErrorRed, fontSize = 12.sp)
                    TextButton(
                        shape = NexusButtonShape,
                        onClick = { viewModel.refreshProject(projectId) },
                        enabled = !state.projectLoading,
                    ) { Text("Refresh messages", fontSize = 12.sp) }
                }
            }
            if (history?.nextCursor != null) {
                item {
                    TextButton(
                        shape = NexusButtonShape,
                        onClick = { viewModel.refreshProject(projectId, older = true) },
                        enabled = !state.projectLoading,
                    ) { Text("Load older messages", fontSize = 12.sp) }
                }
            }
            if (history != null && state.projectMessages.isEmpty() && state.projectPending.isEmpty()) {
                item {
                    Text(
                        "No messages yet. Start a conversation with your project team.",
                        fontSize = 12.sp,
                        color = ConversationStyle.Muted,
                    )
                }
            }
            items(state.projectMessages, key = { it.id }) { message ->
                ProjectMessageItem(
                    message = message,
                    own = message.sender.id == userId,
                    onDeliverables = onDeliverables,
                )
            }
            items(state.projectPending, key = { it.clientMessageId }) { pending ->
                Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.End) {
                    Surface(shape = NexusCardShape, color = ConversationStyle.Notice) {
                        Text(pending.body, Modifier.padding(12.dp), fontSize = 14.sp)
                    }
                    if (pending.failed) {
                        pending.failureReason?.let { Text(it, color = NexusColors.ErrorRed, fontSize = 12.sp) }
                        TextButton(
                            shape = NexusButtonShape,
                            onClick = { viewModel.retryProject(pending) },
                        ) { Text("Send failed - Retry", fontSize = 12.sp) }
                    } else {
                        Text("Sending...", fontSize = 11.sp, color = ConversationStyle.Muted)
                    }
                }
            }
        }
        HorizontalDivider(color = ConversationStyle.Divider)
        Column(
            Modifier.fillMaxWidth().background(Color.White).padding(start = 20.dp, end = 20.dp, top = 12.dp, bottom = 16.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            if (history?.canSend == true) {
                Row(
                    Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Box(
                        Modifier.weight(1f)
                            .heightIn(min = 48.dp)
                            .clip(NexusCardShape)
                            .background(Color(0xFFFAFAF9))
                            .border(1.dp, Color(0xFFE8E9EB), NexusCardShape)
                            .padding(12.dp),
                        contentAlignment = Alignment.CenterStart,
                    ) {
                        androidx.compose.foundation.text.BasicTextField(
                            value = draft,
                            onValueChange = { if (it.length <= 4000) draft = it },
                            modifier = Modifier.fillMaxWidth(),
                            maxLines = 4,
                            textStyle = androidx.compose.ui.text.TextStyle(fontSize = 14.sp, color = ConversationStyle.Ink),
                            decorationBox = { input ->
                                if (draft.isEmpty()) Text("Message your project team", color = ConversationStyle.Muted, fontSize = 14.sp)
                                input()
                            },
                        )
                    }
                    SquareChatAction(
                        Icons.AutoMirrored.Outlined.Send,
                        "Send message",
                        {
                            viewModel.sendProject(draft)
                            draft = ""
                        },
                        draft.isNotBlank(),
                    )
                }
            } else if (history != null) {
                Text(
                    if (history.archived) "This project chat is archived and read-only."
                    else "Messaging is available once staff are assigned to your project.",
                    fontSize = 12.sp,
                    color = ConversationStyle.Muted,
                )
            }
        }
    }
}

@Composable
private fun ProjectMessageItem(
    message: ProjectChatMessage,
    own: Boolean,
    onDeliverables: () -> Unit,
) {
    Column(
        Modifier.fillMaxWidth(),
        horizontalAlignment = if (own) Alignment.End else Alignment.Start,
    ) {
        Text(
            text = message.sender.fullName ?: "Project team",
            fontSize = 11.sp,
            color = ConversationStyle.Muted,
            modifier = Modifier.padding(bottom = 4.dp),
        )
        Surface(
            shape = RoundedCornerShape(
                topStart = 16.dp,
                topEnd = 16.dp,
                bottomEnd = if (own) 6.dp else 16.dp,
                bottomStart = if (own) 16.dp else 6.dp,
            ),
            color = if (own) ConversationStyle.Navy else Color(0xFFDFE4EB),
        ) {
            Column(
                Modifier.widthIn(max = 300.dp).padding(12.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                message.body?.takeIf { it.isNotBlank() }?.let {
                    Text(
                        text = it,
                        fontSize = 14.sp,
                        lineHeight = 21.sp,
                        color = if (own) Color.White else ConversationStyle.Ink,
                    )
                }
                message.deliverable?.let { attachment ->
                    Surface(
                        shape = NexusCardShape,
                        color = Color.White,
                        border = androidx.compose.foundation.BorderStroke(1.dp, ConversationStyle.Border),
                    ) {
                        Column(
                            Modifier.fillMaxWidth().padding(10.dp),
                            verticalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            Text(
                                text = attachment.title,
                                fontSize = 13.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = ConversationStyle.Ink,
                            )
                            Text(
                                text = attachment.fileName,
                                fontSize = 12.sp,
                                color = ConversationStyle.Muted,
                            )
                            TextButton(
                                shape = NexusButtonShape,
                                onClick = onDeliverables,
                                contentPadding = PaddingValues(0.dp),
                            ) {
                                Text("View deliverables", fontSize = 12.sp, color = ConversationStyle.Navy)
                            }
                        }
                    }
                }
            }
        }
        Text(
            text = displayTime(message.createdAt),
            modifier = Modifier.padding(top = 4.dp),
            fontSize = 10.sp,
            color = ConversationStyle.Muted,
        )
    }
}
