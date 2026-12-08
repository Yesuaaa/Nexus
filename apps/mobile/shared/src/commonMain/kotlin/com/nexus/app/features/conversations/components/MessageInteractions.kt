package com.nexus.app.features.conversations.components

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import com.nexus.app.core.components.NexusAlertDialog
import com.nexus.app.core.components.NexusDialogButton
import com.nexus.app.features.conversations.model.ReplyReference
import kotlinx.datetime.Clock
import kotlinx.datetime.Instant

fun canChangeMessage(createdAt: String, windowMinutes: Int, now: Instant = Clock.System.now()): Boolean = runCatching {
    val elapsed = now.toEpochMilliseconds() - Instant.parse(createdAt).toEpochMilliseconds()
    elapsed >= 0 && elapsed < windowMinutes * 60_000L
}.getOrDefault(false)

@Composable fun QuotedMessage(reply: ReplyReference) {
    Text("${reply.sender.fullName ?: "Participant"}: ${if(reply.deletedAt != null) "Message unsent" else reply.body.orEmpty()}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
}

@Composable fun MessageInteractions(mine: Boolean, createdAt: String, deleted: Boolean, canSend: Boolean, reply: () -> Unit, edit: () -> Unit, unsend: () -> Unit) {
    var menu by remember { mutableStateOf(false) }
    var confirmation by remember { mutableStateOf(false) }
    if(!deleted && canSend) Box {
        TextButton(onClick = { menu = true }) { Text("Message actions") }
        DropdownMenu(expanded = menu, onDismissRequest = { menu = false }) {
            DropdownMenuItem(text = { Text("Reply") }, onClick = { menu = false; reply() })
            if(mine && canChangeMessage(createdAt, 15)) DropdownMenuItem(text = { Text("Edit") }, onClick = { menu = false; edit() })
            if(mine && canChangeMessage(createdAt, 2)) DropdownMenuItem(text = { Text("Unsend") }, onClick = { menu = false; confirmation = true })
        }
    }
    if(confirmation) NexusAlertDialog(onDismissRequest = {confirmation = false}, title = {Text("Unsend message?")}, text = {Text("This message will be removed for participants.")}, confirmButton = {NexusDialogButton(onClick = {confirmation = false; unsend()}) {Text("Unsend")}}, dismissButton = {NexusDialogButton(onClick = {confirmation = false}) {Text("Cancel")}})
}
