package com.nexus.app.features.projects.screens

import com.nexus.app.core.theme.NexusButtonShape
import com.nexus.app.core.theme.NexusCardShape
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material3.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import com.nexus.app.features.conversations.components.ChatAvatar
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.Info
import com.nexus.app.features.conversations.components.ProjectConversationContext
import com.nexus.app.features.conversations.components.ChatMessageBubble
import com.nexus.app.features.conversations.components.ConversationStyle
import com.nexus.app.features.conversations.model.MessageActionRules
import kotlinx.coroutines.flow.first
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.nexus.app.core.components.NexusButton
import com.nexus.app.core.components.NexusButtonVariant
import com.nexus.app.core.components.NexusSkeletonPage
import com.nexus.app.core.components.SkeletonLayout
import com.nexus.app.core.theme.NexusColors
import com.nexus.app.features.projects.model.*
import com.nexus.app.features.projects.viewmodel.ProjectChatViewModel
import org.koin.compose.viewmodel.koinViewModel

@Composable
fun ProjectChatScreen(
    id: String,
    userId: String,
    onBack: () -> Unit,
    onDeliverables: () -> Unit,
    viewModel: ProjectChatViewModel = koinViewModel(),
    onOpenProject: (String) -> Unit = { onBack() }
) {
    val state by viewModel.state.collectAsState()
    var text by rememberSaveable(id) { mutableStateOf("") }
    var showDetails by rememberSaveable(id) { mutableStateOf(false) }
    val list = rememberLazyListState()
    val lifecycle = LocalLifecycleOwner.current.lifecycle

    LaunchedEffect(state.editingMessage?.id) {
        state.editingMessage?.body?.let { text = it }
    }

    DisposableEffect(id, lifecycle) {
        viewModel.open(id)
        val observer = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_RESUME -> viewModel.foreground(id, true)
                Lifecycle.Event.ON_PAUSE -> viewModel.foreground(id, false)
                else -> Unit
            }
        }
        lifecycle.addObserver(observer)
        if (lifecycle.currentState.isAtLeast(Lifecycle.State.RESUMED)) {
            viewModel.foreground(id, true)
        }
        onDispose {
            lifecycle.removeObserver(observer)
            viewModel.foreground(id, false)
        }
    }

    LaunchedEffect(state.sentCount) { if (state.sentCount > 0) text = "" }
    LaunchedEffect(id, state.history?.messages?.lastOrNull()?.id, state.pending.size) {
        val count = (state.history?.messages?.size ?: 0) + state.pending.size
        if (count > 0) {
            snapshotFlow { list.layoutInfo.totalItemsCount }.first { it >= count + 1 }
            list.scrollToItem(count)
        }
    }
    if (state.loading && state.history == null) { NexusSkeletonPage(SkeletonLayout.CHAT); return }
    val canSend = state.history?.canSend == true

    val projectTitle = state.history?.project?.name?.takeIf { it.isNotBlank() }
        ?: state.history?.conversation?.fullName?.takeIf { it.isNotBlank() }
        ?: "Project chat"
    val serviceName = state.history?.project?.serviceName?.takeIf { it.isNotBlank() }

    Column(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background).imePadding()) {
        Row(
            Modifier.fillMaxWidth().background(ConversationStyle.Background)
                .heightIn(min = 64.dp).padding(horizontal = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            IconButton(onClick = onBack) {
                Icon(Icons.AutoMirrored.Outlined.ArrowBack, "Back to project", Modifier.size(20.dp), tint = ConversationStyle.Navy)
            }
            ChatAvatar(projectTitle, modifier = Modifier.size(36.dp))
            Column(Modifier.weight(1f).padding(start = 10.dp)) {
                Text(projectTitle, fontSize = 15.sp, fontWeight = FontWeight.SemiBold,
                    color = ConversationStyle.Ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                if (serviceName != null) {
                    Text(serviceName, fontSize = 12.sp, color = ConversationStyle.Muted,
                        maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
            }
            IconButton(onClick = { showDetails = true }, enabled = state.history?.project != null) {
                Icon(Icons.Outlined.Info, "Show project details", Modifier.size(20.dp), tint = ConversationStyle.Navy)
            }
        }
        Column(Modifier.weight(1f).padding(horizontal = 20.dp)) {
            if (state.reconnecting) {
                Text("Reconnecting...", fontSize = 12.sp, color = ConversationStyle.Muted)
            }
            state.error?.let {
                Text(it, fontSize = 13.sp, color = NexusColors.ErrorRed)
                TextButton({ viewModel.refresh(id) }, enabled = !state.loading, shape = NexusButtonShape) {
                    Text("Refresh messages")
                }
            }
            LazyColumn(
                Modifier.weight(1f).fillMaxWidth(),
                state = list,
                verticalArrangement = Arrangement.spacedBy(16.dp, Alignment.Bottom),
                contentPadding = PaddingValues(vertical = 16.dp)
            ) {
                item {
                    if (state.history?.nextCursor != null) {
                        TextButton({ viewModel.refresh(id, true) }, enabled = !state.loading, shape = NexusButtonShape) {
                            Text("Load older messages")
                        }
                    }
                    if (state.history?.messages?.isEmpty() == true && state.pending.isEmpty()) {
                        ProjectCopy("No messages yet. Start a conversation with your project team.")
                    }
                }
                items(state.history?.messages.orEmpty(), key = { it.id }) { message ->
                    val mine = message.sender.id == userId
                    val isDeleted = message.deletedAt != null
                    val canEdit = MessageActionRules.canEditMessage(
                        senderId = message.sender.id,
                        currentUserId = userId,
                        createdAtIso = message.createdAt,
                        deletedAt = message.deletedAt,
                        hasDeliverable = message.deliverable != null,
                        canSend = canSend
                    )
                    val canUnsend = MessageActionRules.canUnsendMessage(
                        senderId = message.sender.id,
                        currentUserId = userId,
                        createdAtIso = message.createdAt,
                        deletedAt = message.deletedAt,
                        hasDeliverable = message.deliverable != null,
                        canSend = canSend
                    )
                    Column(Modifier.fillMaxWidth(), horizontalAlignment = if (mine) Alignment.End else Alignment.Start) {
                        Text(
                            message.sender.fullName ?: "Project team",
                            Modifier.padding(bottom = 4.dp),
                            fontSize = 11.sp,
                            color = ConversationStyle.Muted
                        )
                        ChatMessageBubble(own = mine, deleted = isDeleted) {
                            message.replyTo?.let { reply ->
                                Surface(color = ConversationStyle.Notice, shape = NexusCardShape) {
                                    Column(Modifier.padding(8.dp)) {
                                        Text(
                                            text = reply.sender.fullName ?: "Message",
                                            fontSize = 10.sp,
                                            fontWeight = FontWeight.SemiBold,
                                            color = ConversationStyle.Navy
                                        )
                                        Text(
                                            text = if (reply.deletedAt != null) "Message deleted" else reply.body.orEmpty(),
                                            fontSize = 11.sp,
                                            maxLines = 2,
                                            overflow = TextOverflow.Ellipsis,
                                            color = ConversationStyle.Muted
                                        )
                                    }
                                }
                                Spacer(Modifier.height(6.dp))
                            }
                            if (isDeleted) {
                                Text("Message deleted")
                            } else {
                                message.body?.let { Text(it) }
                                message.deliverable?.let { attachment ->
                                    Surface(color = ConversationStyle.Notice, contentColor = ConversationStyle.Ink, shape = NexusCardShape) {
                                        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                            ProjectTitle(attachment.title)
                                            ProjectCopy(attachment.fileName)
                                            NexusButton("View deliverables", onDeliverables, variant = NexusButtonVariant.OUTLINE)
                                        }
                                    }
                                }
                            }
                        }
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Text(
                                "${displayDate(message.createdAt)} · ${calendarTime(message.createdAt)}" +
                                    if (message.editedAt != null && !isDeleted) " · Edited" else "",
                                Modifier.padding(top = 4.dp),
                                fontSize = 10.sp,
                                color = ConversationStyle.Muted
                            )
                            if (canSend && !isDeleted && message.canReply) {
                                TextButton(
                                    onClick = { viewModel.startReply(message) },
                                    contentPadding = PaddingValues(horizontal = 4.dp, vertical = 0.dp)
                                ) { Text("Reply", fontSize = 10.sp) }
                            }
                            if (canEdit) {
                                TextButton(
                                    onClick = { viewModel.startEdit(message) },
                                    contentPadding = PaddingValues(horizontal = 4.dp, vertical = 0.dp)
                                ) { Text("Edit", fontSize = 10.sp) }
                            }
                            if (canUnsend) {
                                TextButton(
                                    onClick = { viewModel.unsendMessage(id, message) },
                                    enabled = !state.actionBusy,
                                    contentPadding = PaddingValues(horizontal = 4.dp, vertical = 0.dp)
                                ) { Text("Unsend", fontSize = 10.sp, color = NexusColors.ErrorRed) }
                            }
                        }
                    }
                }
                items(state.pending, key = { it.clientMessageId }) { pending ->
                    Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.End) {
                        Surface(shape = NexusCardShape, color = ConversationStyle.Notice) {
                            Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                pending.replyToPreview?.let { reply ->
                                    Text(
                                        "Replying to ${reply.sender.fullName ?: "message"}",
                                        fontSize = 10.sp,
                                        color = ConversationStyle.Muted
                                    )
                                }
                                Text(pending.body, fontSize = 14.sp)
                            }
                        }
                        if (pending.failed) {
                            pending.failureReason?.let { Text(it, color = NexusColors.ErrorRed, fontSize = 12.sp) }
                            TextButton(shape = NexusButtonShape, onClick = { viewModel.retry(id, pending) }) {
                                Text("Send failed · Retry", fontSize = 12.sp)
                            }
                        } else {
                            Text("Sending...", fontSize = 11.sp, color = ConversationStyle.Muted)
                        }
                    }
                }
            }
            if (state.otherTyping) {
                Text(
                    text = "Someone is typing…",
                    modifier = Modifier.padding(bottom = 4.dp),
                    fontSize = 12.sp,
                    color = ConversationStyle.Muted
                )
            }
            if (canSend) {
                val activeReply = state.replyingTo
                val activeEdit = state.editingMessage
                if (activeReply != null || activeEdit != null) {
                    Surface(color = ConversationStyle.Notice, shape = NexusCardShape, modifier = Modifier.fillMaxWidth().padding(bottom = 6.dp)) {
                        Row(Modifier.padding(horizontal = 12.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text(
                                    text = if (activeEdit != null) "Editing message" else "Replying to ${activeReply?.sender?.fullName ?: "message"}",
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = ConversationStyle.Navy
                                )
                                Text(
                                    text = (activeEdit?.body ?: activeReply?.body).orEmpty(),
                                    fontSize = 11.sp,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                    color = ConversationStyle.Muted
                                )
                            }
                            IconButton(onClick = { viewModel.clearComposerMode(); if (activeEdit != null) text = "" }, modifier = Modifier.size(28.dp)) {
                                Icon(Icons.Outlined.Close, "Cancel", Modifier.size(16.dp))
                            }
                        }
                    }
                }
                OutlinedTextField(
                    value = text,
                    onValueChange = {
                        if (it.length <= 4000) {
                            text = it
                            viewModel.onDraftChanged(id, it)
                        }
                    },
                    modifier = Modifier.fillMaxWidth(),
                    placeholder = { Text(if (activeEdit != null) "Edit message" else "Message your project team") },
                    maxLines = 5,
                    enabled = !state.actionBusy
                )
                NexusButton(
                    text = if (activeEdit != null) "Save edit" else "Send",
                    onClick = {
                        if (activeEdit != null) {
                            viewModel.submitEdit(id, text)
                            text = ""
                        } else {
                            viewModel.send(id, text)
                            text = ""
                        }
                    },
                    modifier = Modifier.padding(vertical = 10.dp),
                    enabled = !state.loading && !state.actionBusy && text.isNotBlank(),
                    loading = state.actionBusy
                )
            } else if (state.history != null) {
                ProjectCopy(
                    if (state.history?.archived == true) "This project chat is archived and read-only."
                    else "Messaging is available once staff are assigned to your project."
                )
            }
        }
    }
    if (showDetails) state.history?.let { history ->
        history.project?.let { project ->
            ProjectConversationContext(
                project,
                history.participants,
                userId,
                onDismiss = { showDetails = false },
                onOpenProject = onOpenProject
            )
        }
    }
}
