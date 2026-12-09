package com.nexus.app.features.projects.screens

import com.nexus.app.core.theme.NexusButtonHeight

import com.nexus.app.core.theme.NexusCardShape

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.*
import androidx.compose.material.icons.Icons
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.nexus.app.core.components.*
import com.nexus.app.core.files.LocalPlatformFiles
import com.nexus.app.core.theme.NexusColors
import com.nexus.app.core.theme.NexusButtonShape
import com.nexus.app.features.projects.model.*
import com.nexus.app.features.projects.viewmodel.ProjectsViewModel
import org.koin.compose.viewmodel.koinViewModel
import nexusmobile.shared.generated.resources.Res
import nexusmobile.shared.generated.resources.empty_projects_deliverables

@Composable
fun MyProjectsScreen(onNewRequest: () -> Unit, onProject: (String) -> Unit, viewModel: ProjectsViewModel = koinViewModel()) {
    val state by viewModel.state.collectAsState()
    var query by rememberSaveable { mutableStateOf("") }
    var status by rememberSaveable { mutableStateOf("ALL") }
    var sort by rememberSaveable { mutableStateOf("UPDATED") }
    var page by rememberSaveable { mutableStateOf(0) }
    ProjectLoadEffect("projects", viewModel::list)
    if (state.loading && state.projects.isEmpty()) { NexusSkeletonPage(SkeletonLayout.PROJECTS); return }
    val statuses = listOf("ALL" to "All Statuses", "IN_PROGRESS" to "In progress", "ON_HOLD" to "On hold", "COMPLETED" to "Completed", "CANCELLED" to "Cancelled")
    val filtered = state.projects.filter { project ->
        (status == "ALL" || project.status == status) && listOf(project.name, project.request?.service?.name.orEmpty(), project.request?.referenceNumber.orEmpty()).any { it.contains(query.trim(), true) }
    }.let { projects -> if (sort == "NAME") projects.sortedBy { it.name.lowercase() } else projects.sortedByDescending { it.updatedAt } }
    val lastPage = ((filtered.size - 1) / 5).coerceAtLeast(0)
    val currentPage = page.coerceAtMost(lastPage)
    ProjectPage {
        ProjectCopy("Follow project progress and review work shared with you.")
        NexusButton("+  New Service Request", onNewRequest)
        Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf(
                Triple(state.projects.count { it.status in setOf("IN_PROGRESS", "ON_HOLD") }, "Active projects", "Currently underway"),
                Triple(state.projects.count { it.status == "COMPLETED" }, "Completed", "Finished projects"),
                Triple(state.projects.sumOf { it.deliverableCount }, "Shared deliverables", "Ready for your review"),
            ).forEach { (count, label, hint) ->
                Surface(Modifier.weight(1f).fillMaxHeight(), color = NexusColors.PrimaryBlue, shape = NexusCardShape) {
                    Column(Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                        NexusCountUp(count, color = Color.White, fontSize = 26.sp, lineHeight = 30.sp, fontWeight = FontWeight.SemiBold)
                        Text(label, color = Color.White, fontSize = 13.sp, lineHeight = 17.sp, fontWeight = FontWeight.Medium)
                        Text(hint, modifier = Modifier.padding(top = 3.dp), color = Color.White, fontSize = 12.sp, lineHeight = 16.sp)
                    }
                }
            }
        }
        NexusSearchField(query, { query = it; page = 0 }, "Search project, service or reference")
        NexusDropdown(statuses.first { it.first == status }.second, statuses, status, { status = it; page = 0 }, scrollable = false)
        NexusDropdown(if (sort == "NAME") "Project name" else "Latest", listOf("UPDATED" to "Latest", "NAME" to "Project name"), sort, { sort = it; page = 0 })
        ProjectFeedback(state, viewModel::list)
        if (!state.loading && state.error == null && filtered.isEmpty()) ProjectCard {
            ProjectTitle(if (state.projects.isEmpty()) "No projects yet" else "No matching projects")
            ProjectCopy(if (state.projects.isEmpty()) "Your projects will appear here once work begins." else "Try another search or status filter.")
        }
        filtered.drop(currentPage * 5).take(5).forEach { project ->
            ProjectCard {
                ProjectTitle(project.name)
                ProjectStatus(project.status)
                ProjectCopy(project.request?.referenceNumber ?: project.id)
                Text(project.request?.service?.name ?: "Project", fontSize = 14.sp, color = NexusColors.PrimaryBlue)
                ProjectCopy("${project.deliverableCount} shared deliverable${if (project.deliverableCount == 1) "" else "s"}")
                ProjectProgressBar(project.completedTasks, project.taskCount)
                ProjectCopy("Updated ${displayDate(project.updatedAt)}")
                NexusButton("View project  ›", { onProject(project.id) }, variant = NexusButtonVariant.OUTLINE, compact = true)
            }
        }
        if (filtered.isNotEmpty()) {
            ProjectCopy("Showing ${currentPage * 5 + 1}–${minOf((currentPage + 1) * 5, filtered.size)} of ${filtered.size}")
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                TextButton({ page = currentPage - 1 }, enabled = currentPage > 0, shape = NexusButtonShape) { Text("Prev") }
                Text("${currentPage + 1}", color = NexusColors.PrimaryBlue)
                TextButton({ page = currentPage + 1 }, enabled = currentPage < lastPage, shape = NexusButtonShape) { Text("Next") }
            }
        }
    }
}

@Composable
fun ProjectScreen(id: String, overview: Boolean, onBack: () -> Unit, onOpen: () -> Unit, onEdit: () -> Unit,
    onRequest: () -> Unit, onChat: () -> Unit, initialTab: String = "OVERVIEW", viewModel: ProjectsViewModel = koinViewModel()) {
    val state by viewModel.state.collectAsState()
    val tabs = listOf(
        "OVERVIEW" to "Overview",
        "DELIVERABLES" to "Deliverables",
        "NOTES" to "Notes",
        "TEAM" to "Team",
    )
    var tab by rememberSaveable(initialTab) {
        val normalized = initialTab.uppercase()
        mutableStateOf(if (tabs.any { it.first == normalized }) normalized else "OVERVIEW")
    }
    val toast = LocalNexusToast.current
    LaunchedEffect(state.success) {
        state.success?.let { toast.show(it, "", ToastKind.SUCCESS); viewModel.clearFeedback() }
    }
    ProjectLoadEffect(id) { viewModel.open(id) }
    if (state.loading && state.project == null) { NexusSkeletonPage(SkeletonLayout.DETAIL); return }
    ProjectPage {
        ProjectBack("Back to My Projects", onBack)
        ProjectFeedback(state) { viewModel.open(id) }
        state.project?.let { project ->
            ProjectHeading(project.name)
            ProjectStatus(project.status)
            if (overview) {
                ProjectCopy(listOfNotNull(project.request?.service?.name, project.request?.referenceNumber).joinToString(" · "))
                OutlinedButton(
                    onClick = onEdit, modifier = Modifier.fillMaxWidth().heightIn(min = NexusButtonHeight), shape = NexusButtonShape,
                    border = BorderStroke(1.dp, NexusColors.PrimaryBlue),
                    colors = ButtonDefaults.outlinedButtonColors(containerColor = Color.Transparent, contentColor = NexusColors.PrimaryBlue),
                ) { Text("Edit brief", fontSize = 15.sp, fontWeight = FontWeight.SemiBold) }
                NexusButton("+  New project request", onRequest, enabled = project.editable)
                if (project.cancellationPending) ProjectCopy("Updates are paused while your cancellation request is under review.")
                val selectedIndex = tabs.indexOfFirst { it.first == tab }.coerceAtLeast(0)
                PrimaryTabRow(selectedTabIndex = selectedIndex, containerColor = Color.Transparent, contentColor = NexusColors.PrimaryBlue) {
                    tabs.forEach { (value, label) ->
                        Tab(selected = tab == value, onClick = { tab = value }, modifier = Modifier.heightIn(min = 56.dp)) {
                            Text(label, Modifier.padding(vertical = 16.dp), fontSize = 13.sp,
                                lineHeight = 19.sp, maxLines = 1, softWrap = false)
                        }
                    }
                }
            } else ProjectProgressBar(project.progress.completed, project.progress.total)
            NexusSlidingContent(tab, { value -> tabs.indexOfFirst { it.first == value } }) { visibleTab ->
                when {
                    !overview || visibleTab == "OVERVIEW" -> {
                        ProjectCard {
                            if (overview) ProjectTitle("Project details")
                            ProjectField("Service", project.request?.service?.name ?: "—")
                            ProjectField("Request reference", project.request?.referenceNumber ?: project.request?.id ?: "—")
                            ProjectField("Status", statusLabel(project.status))
                            if (!overview) ProjectField("Deliverables", "${project.deliverables.size} shared deliverables")
                            ProjectField("Started", displayDate(project.startDate))
                            if (overview) ProjectProgressBar(project.progress.completed, project.progress.total)
                        }
                        ProjectCard { ProjectTitle("Project brief"); ProjectCopy(project.description?.takeIf { it.isNotBlank() } ?: "No project brief added yet.") }
                        if (overview) {
                            ProjectCard {
                                ProjectTitle("Project requests")
                                ProjectCopy("Track scope changes and cancellation requests.")
                                if (project.changeRequests.isEmpty()) ProjectCopy("No project requests yet. Use ‘New project request’ above to ask the Department Head for a scope change or cancellation.")
                                project.changeRequests.forEach { request ->
                                    HorizontalDivider(color = NexusColors.Border)
                                    ProjectTitle(if (request.kind == "CANCELLATION") "Cancellation request" else "Change request")
                                    ProjectStatus(request.status)
                                    ProjectCopy(request.details)
                                    ProjectCopy(displayDate(request.createdAt))
                                    request.responseNote?.let { ProjectField("Department Head response", it) }
                                }
                            }
                            ProjectCard {
                                ProjectTitle("Latest notes")
                                val latestNote = project.notes.firstOrNull()
                                if (latestNote != null) {
                                    Text(latestNote.content, fontSize = 13.sp, lineHeight = 20.sp, color = MaterialTheme.colorScheme.onSurface)
                                    Text(
                                        "${latestNote.author.fullName ?: "Project team"} · ${displayDate(latestNote.reviewedAt ?: latestNote.submittedAt)}",
                                        fontSize = 11.sp,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                } else {
                                    ProjectCopy("No shared notes yet.")
                                }
                            }
                            ProjectCard {
                                ProjectTitle("Project team")
                                ProjectField("Team members", if (project.team.memberCount > 0) "${project.team.memberCount} assigned" else "No team assigned yet.")
                                project.team.leadInitials?.let { lead ->
                                    ProjectField("Team lead", lead)
                                }
                                if (project.team.memberInitials.isNotEmpty()) {
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        project.team.memberInitials.forEach { initials ->
                                            Surface(color = NexusColors.PrimaryBlue, shape = androidx.compose.foundation.shape.CircleShape) {
                                                Text(initials, Modifier.padding(horizontal = 10.dp, vertical = 6.dp), color = Color.White, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
                                            }
                                        }
                                        val overflow = (project.team.memberCount - project.team.memberInitials.size).coerceAtLeast(0)
                                        if (overflow > 0) {
                                            Surface(color = MaterialTheme.colorScheme.surfaceVariant, shape = androidx.compose.foundation.shape.CircleShape) {
                                                Text("+$overflow", Modifier.padding(horizontal = 10.dp, vertical = 6.dp), fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                    visibleTab == "NOTES" -> {
                        ProjectCard {
                            ProjectTitle("Project notes")
                            ProjectCopy("Approved notes shared with you by your project team.")
                            if (project.notes.isEmpty()) {
                                ProjectCopy("No shared notes yet.")
                            } else {
                                project.notes.forEach { note ->
                                    HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                        Text(note.content, fontSize = 14.sp, lineHeight = 20.sp, color = MaterialTheme.colorScheme.onSurface)
                                        Text(
                                            "${note.author.fullName ?: "Project team"} · ${displayDate(note.reviewedAt ?: note.submittedAt)}",
                                            fontSize = 11.sp,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                    }
                                }
                            }
                        }
                    }
                    visibleTab == "TEAM" -> {
                        ProjectCard {
                            ProjectTitle("Project team")
                            ProjectCopy("Safe summary of staff assigned to this project.")
                            ProjectField("Team lead", project.team.leadInitials ?: "No team lead assigned.")
                            HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                            ProjectField(
                                "Team members",
                                if (project.team.memberCount > 0) "${project.team.memberCount} assigned" else "No team member assigned yet."
                            )
                            if (project.team.memberInitials.isNotEmpty()) {
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    project.team.memberInitials.forEach { initials ->
                                        Surface(color = NexusColors.PrimaryBlue, shape = androidx.compose.foundation.shape.CircleShape) {
                                            Text(initials, Modifier.padding(horizontal = 10.dp, vertical = 6.dp), color = Color.White, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
                                        }
                                    }
                                    val overflow = (project.team.memberCount - project.team.memberInitials.size).coerceAtLeast(0)
                                    if (overflow > 0) {
                                        Surface(color = MaterialTheme.colorScheme.surfaceVariant, shape = androidx.compose.foundation.shape.CircleShape) {
                                            Text("+$overflow", Modifier.padding(horizontal = 10.dp, vertical = 6.dp), fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
                                        }
                                    }
                                }
                            }
                        }
                    }
                    else -> {
                        if (!state.loading && state.error == null && project.deliverables.isEmpty()) ProjectCard {
                            NexusEmptyState(
                                illustration = Res.drawable.empty_projects_deliverables,
                                title = "No shared deliverables yet",
                                description = "Work shared by your project team will appear here.",
                            )
                        }
                        project.deliverables.forEach { deliverable -> DeliverableCard(project, deliverable, viewModel, state.saving) }
                    }
                }
            }
            NexusButton("Project chat", onChat, variant = NexusButtonVariant.OUTLINE)
            if (!overview) NexusButton("Open project  ›", onOpen)
        }
    }
}

private fun formatDeliverableSize(bytes: Int): String =
    if (bytes < 1024 * 1024) "${maxOf(1, (bytes + 512) / 1024)} KB"
    else "${((bytes * 10) / (1024 * 1024)) / 10.0} MB"

private fun fileExtensionLabel(fileName: String): String {
    val dotIndex = fileName.lastIndexOf('.')
    return if (dotIndex >= 0 && dotIndex < fileName.lastIndex) fileName.substring(dotIndex) else "No extension"
}

@Composable
private fun DeliverableCard(project: ClientProject, deliverable: ClientDeliverable, viewModel: ProjectsViewModel, busy: Boolean) {
    val platform = LocalPlatformFiles.current
    var note by rememberSaveable(deliverable.id) { mutableStateOf("") }
    var showDetails by rememberSaveable(deliverable.id) { mutableStateOf(false) }
    var confirmApproval by rememberSaveable(project.id, deliverable.id, deliverable.workflowFile.id) { mutableStateOf(false) }
    val review = deliverable.clientReviews.firstOrNull()?.takeIf { it.workflowFileId == deliverable.workflowFile.id }
    val reviewStatusLabel = when (review?.status) {
        "APPROVED" -> "Approved"
        "REVISION_REQUESTED" -> "Revision requested"
        else -> "Awaiting your review"
    }
    ProjectCard {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.Top) {
            Text(deliverable.title, Modifier.weight(1f).padding(end = 8.dp), fontSize = 16.sp, fontWeight = FontWeight.SemiBold,
                color = NexusColors.TextPrimary, maxLines = 3, overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis)
            ProjectStatus(review?.status ?: "PENDING")
        }
        deliverable.description?.let { ProjectCopy(it) }
        Text("${deliverable.workflowFile.name} · ${formatDeliverableSize(deliverable.workflowFile.size)}", Modifier.fillMaxWidth(), fontSize = 13.sp,
            color = NexusColors.TextSecondary, maxLines = 2, overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis)
        ProjectCopy("Shared ${displayDate(deliverable.sentToClientAt)} · $reviewStatusLabel")
        TextButton(
            onClick = { showDetails = !showDetails },
            shape = NexusButtonShape,
            contentPadding = PaddingValues(0.dp),
        ) {
            Text(if (showDetails) "Hide deliverable details" else "View deliverable details", fontSize = 12.sp, color = NexusColors.PrimaryBlue)
        }
        if (showDetails) {
            HorizontalDivider(color = NexusColors.Border)
            ProjectField("Project", project.name)
            ProjectField("File name", deliverable.workflowFile.name)
            ProjectField("File extension", fileExtensionLabel(deliverable.workflowFile.name))
            ProjectField("Shared", displayDate(deliverable.sentToClientAt))
            ProjectField("File type", deliverable.workflowFile.mimeType)
            ProjectField("File size", formatDeliverableSize(deliverable.workflowFile.size))
            deliverable.description?.takeIf { it.isNotBlank() }?.let { ProjectField("Description", it) }
            HorizontalDivider(color = NexusColors.Border)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            NexusButton("Preview", { platform?.let { viewModel.file(project.id, deliverable, it, true) } }, Modifier.widthIn(min = 110.dp),
                variant = NexusButtonVariant.OUTLINE, enabled = platform != null && !busy, compact = true, fillWidth = false)
            NexusButton("Download", { platform?.let { viewModel.file(project.id, deliverable, it, false) } }, Modifier.widthIn(min = 110.dp),
                variant = NexusButtonVariant.OUTLINE, enabled = platform != null && !busy, compact = true, fillWidth = false)
        }
        if (review != null) {
            ProjectStatus(review.status)
            review.note?.takeIf { it.isNotBlank() }?.let {
                ProjectCopy("Your revision note: $it")
            }
            ProjectCopy(
                when (review.status) {
                    "APPROVED" -> "You approved this version."
                    "REVISION_REQUESTED" -> "Your revision request was sent to the project team."
                    else -> "This project is not accepting deliverable reviews right now."
                }
            )
        } else if (project.status != "CANCELLED") {
            NexusTextField(note, { if (it.length <= 2000) note = it }, "Review note", "Describe any revisions needed", singleLine = false, maxLines = 5, enabled = !busy)
            NexusButton("Approve deliverable", { confirmApproval = true }, enabled = !busy)
            NexusButton("Request revision", { viewModel.review(project.id, deliverable.id, "REVISION_REQUESTED", note) }, variant = NexusButtonVariant.OUTLINE, enabled = !busy && note.trim().length >= 3)
        }
    }
    if (confirmApproval && review == null && project.status != "CANCELLED") {
        NexusAlertDialog(
            onDismissRequest = { if (!busy) confirmApproval = false },
            title = { Text("Approve this deliverable?") },
            text = { Text("This confirms that “${deliverable.title}” meets the agreed expectations.") },
            confirmButton = {
                NexusDialogButton(enabled = !busy, onClick = {
                    confirmApproval = false
                    viewModel.review(project.id, deliverable.id, "APPROVED", note)
                }) { Text("Approve deliverable") }
            },
            dismissButton = {
                NexusDialogButton(enabled = !busy, onClick = { confirmApproval = false }) { Text("Cancel") }
            },
        )
    }

}

@Composable
fun ProjectFormScreen(id: String, edit: Boolean, onBack: () -> Unit, viewModel: ProjectsViewModel = koinViewModel()) {
    val state by viewModel.state.collectAsState()
    var name by rememberSaveable(id) { mutableStateOf<String?>(null) }
    var brief by rememberSaveable(id) { mutableStateOf<String?>(null) }
    var details by rememberSaveable(id) { mutableStateOf("") }
    var kind by rememberSaveable(id) { mutableStateOf("CHANGE") }
    val toast = LocalNexusToast.current
    ProjectLoadEffect(id) { viewModel.open(id) }
    LaunchedEffect(state.success) {
        state.success?.let { toast.show(it, "", ToastKind.SUCCESS); viewModel.clearFeedback(); onBack() }
    }
    if (state.loading && state.project == null) { NexusSkeletonPage(SkeletonLayout.FORM); return }
    ProjectPage {
        ProjectBack("Back to project", onBack, !state.saving)
        ProjectHeading(if (edit) "Edit project brief" else "Request a project change")
        ProjectCopy(if (edit) "Keep the project name and goals up to date." else "Tell the Department Head what should change. They'll review it and respond here.")
        ProjectFeedback(state) { viewModel.open(id) }
        state.project?.let { project ->
            val currentName = name ?: project.name
            val currentBrief = brief ?: project.description.orEmpty()
            val pending = project.changeRequests.any { it.kind == kind && it.status == "PENDING" }
            val detailsLimit = if (kind == "CANCELLATION") 2000 else 4000
            if (!project.editable) ProjectCopy(
                when {
                    project.cancellationPending -> "This brief is read-only while your cancellation request is under review."
                    project.status == "COMPLETED" -> "This project is completed. Its brief is read-only. Briefs can only be edited while a project is in progress or on hold."
                    project.status == "CANCELLED" -> "This project is cancelled. Its brief is read-only."
                    else -> "This brief is read-only. Briefs can only be edited while a project is in progress or on hold."
                }
            )
            if (edit) {
                NexusTextField(currentName, { if (it.length <= 160) name = it }, "Project name", enabled = !state.saving && project.editable)
                ProjectTextArea(currentBrief, { if (it.length <= 6000) brief = it }, "Project brief", enabled = !state.saving && project.editable)
                ProjectCopy("${currentBrief.length}/6,000")
                NexusButton("Cancel", onBack, variant = NexusButtonVariant.OUTLINE, enabled = !state.saving)
                NexusButton("Save brief", { viewModel.brief(id, currentName, currentBrief) }, enabled = !state.loading && project.editable && currentName.trim().length in 2..160 && currentBrief.length <= 6000, loading = state.saving)
            } else {
                ProjectCard {
                    ProjectField("Request type", "Choose what you need")
                    NexusDropdown(if (kind == "CHANGE") "Request a change" else "Request cancellation", listOf("CHANGE" to "Request a change", "CANCELLATION" to "Request cancellation"), kind, { kind = it }, enabled = !state.saving && project.editable)
                    if (pending) ProjectCopy("You already have this type of request under review.")
                    ProjectTextArea(details, { if (it.length <= detailsLimit) details = it }, if (kind == "CHANGE") "What needs to change?" else "Why do you need to cancel?", "Describe your request and why it is needed.", enabled = !state.saving && project.editable && !pending, isError = details.length > detailsLimit)
                    ProjectCopy("${details.length}/$detailsLimit · Minimum 10 characters")
                }
                NexusButton("Keep project", onBack, variant = NexusButtonVariant.OUTLINE, enabled = !state.saving)
                NexusButton(if (kind == "CHANGE") "Send change request" else "Send cancellation request", { viewModel.request(id, kind == "CANCELLATION", details) }, enabled = !state.loading && project.editable && !pending && details.trim().length in 10..detailsLimit, loading = state.saving)
            }
        }
    }
}
