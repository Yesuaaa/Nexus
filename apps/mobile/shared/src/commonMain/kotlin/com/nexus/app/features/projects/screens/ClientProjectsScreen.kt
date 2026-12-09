package com.nexus.app.features.projects.screens

import com.nexus.app.core.theme.NexusButtonShape

import com.nexus.app.core.theme.NexusCardShape

import com.nexus.app.core.components.LocalNexusBottomPadding
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.material3.pulltorefresh.PullToRefreshDefaults
import androidx.compose.material3.pulltorefresh.rememberPullToRefreshState
import androidx.compose.runtime.*
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.nexus.app.core.components.*
import com.nexus.app.core.theme.NexusColors
import com.nexus.app.features.projects.components.ClientProjectDetailsSheet
import com.nexus.app.features.projects.components.ProjectStatusPill
import com.nexus.app.features.projects.model.displayDate
import com.nexus.app.features.projects.viewmodel.ClientProjectsViewModel
import org.koin.compose.viewmodel.koinViewModel
import nexusmobile.shared.generated.resources.Res
import nexusmobile.shared.generated.resources.empty_projects_list
import nexusmobile.shared.generated.resources.empty_projects_search
import nexusmobile.shared.generated.resources.empty_projects_active
import nexusmobile.shared.generated.resources.empty_projects_completed

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ClientProjectsScreen(
    onNewRequest: () -> Unit,
    onOpenProject: (String) -> Unit,
    onProjectChat: (String) -> Unit,
    modifier: Modifier = Modifier,
    viewModel: ClientProjectsViewModel = koinViewModel()
) {
    val state by viewModel.state.collectAsState()
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    LaunchedEffect(viewModel, lifecycle) {
        lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) { viewModel.load() }
    }
    val scrollState = rememberScrollState()
    if (state.loading && state.rawProjects.isEmpty()) {
        NexusSkeletonPage(SkeletonLayout.PROJECTS, modifier)
        return
    }

    val statusOptions = listOf("ALL" to "All Statuses", "ACTIVE" to "Active", "COMPLETED" to "Completed", "SHARED" to "Shared")
    val sortOptions = listOf("NEWEST" to "Latest", "OLDEST" to "Oldest")
    val refreshState = rememberPullToRefreshState()
    PullToRefreshBox(
        isRefreshing = state.loading,
        onRefresh = viewModel::load,
        state = refreshState,
        indicator = {
            PullToRefreshDefaults.Indicator(
                state = refreshState,
                isRefreshing = state.loading,
                modifier = Modifier.align(Alignment.TopCenter),
                containerColor = Color.White,
                color = NexusColors.PrimaryBlue,
            )
        },
        modifier = modifier.fillMaxSize().background(NexusCollectionStyle.Background),
    ) {
    Column(
        modifier = Modifier.fillMaxSize().imePadding()
            .verticalScroll(scrollState)
            .padding(start = 16.dp, end = 16.dp, top = 16.dp, bottom = 16.dp + LocalNexusBottomPadding.current),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        Text("Follow project progress and review work shared with you.", fontSize = 13.sp,
            lineHeight = 20.sp, color = NexusCollectionStyle.Muted)
        NexusCollectionStats(listOf(state.activeCount to "Active projects", state.completedCount to "Completed",
            state.deliverableCount to "Shared deliverables"))
        NexusSearchField(state.query, viewModel::onQueryChange, "Search project, service or reference", soft = true)
        NexusFilterTabs(statusOptions, state.filter, viewModel::onFilterChange)
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween) {
            Text("${state.visibleProjects.size} projects", fontSize = 11.sp, color = NexusCollectionStyle.Muted)
            NexusCollectionMenu(sortOptions, state.sort, viewModel::onSortChange)
        }

        // Error Banner
        state.error?.let { err ->
            Surface(
                modifier = Modifier.fillMaxWidth(),
                color = Color(0xFFFEE2E2),
                shape = NexusCardShape,
                border = BorderStroke(1.dp, Color(0xFFFECACA))
            ) {
                Row(
                    modifier = Modifier.padding(14.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = err,
                        color = Color(0xFF991B1B),
                        fontSize = 13.sp,
                        modifier = Modifier.weight(1f)
                    )
                    TextButton(onClick = viewModel::load, shape = NexusButtonShape) {
                        Text("Retry", color = NexusColors.PrimaryBlue)
                    }
                }
            }
        }

        NexusSlidingContent(state, { value -> statusOptions.indexOfFirst { it.first == value.filter } }) { visible ->
            val state = visible
            // Empty State: No projects at all
            if (!state.loading && state.error == null && state.rawProjects.isEmpty()) {
                Surface(
                    modifier = Modifier.fillMaxWidth(),
                    shape = NexusCardShape,
                    color = Color.White,
                    border = BorderStroke(1.dp, Color(0xFFE2E8F0))
                ) {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        NexusEmptyState(
                            illustration = Res.drawable.empty_projects_list,
                            title = "No projects yet",
                            description = "Once a booked service is activated, it will appear here with its progress and shared deliverables.",
                        )
                        NexusButton(
                            text = "Book a service",
                            onClick = onNewRequest,
                            modifier = Modifier.padding(top = 6.dp)
                        )
                    }
                }
            }

            // Empty State: Search / Filter matches nothing
            if (!state.loading && state.error == null && state.rawProjects.isNotEmpty() && state.visibleProjects.isEmpty()) {
                Surface(
                    modifier = Modifier.fillMaxWidth(),
                    shape = NexusCardShape,
                    color = Color.White,
                    border = BorderStroke(1.dp, Color(0xFFE2E8F0))
                ) {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        val statusOnly = state.query.isBlank()
                        NexusEmptyState(
                            illustration = when {
                                statusOnly && state.filter == "ACTIVE" -> Res.drawable.empty_projects_active
                                statusOnly && state.filter == "COMPLETED" -> Res.drawable.empty_projects_completed
                                else -> Res.drawable.empty_projects_search
                            },
                            title = when {
                                statusOnly && state.filter == "ACTIVE" -> "No active projects"
                                statusOnly && state.filter == "COMPLETED" -> "No completed projects yet"
                                else -> "No projects match"
                            },
                            description = "Try another search or status filter.",
                        )
                        TextButton(onClick = { viewModel.onQueryChange(""); viewModel.onFilterChange("ALL") }, shape = NexusButtonShape) {
                            Text("Clear filters")
                        }
                    }
                }
            }

            // Project List Cards
            state.paginatedProjects.forEach { project ->
                val fraction = if (project.taskCount > 0) {
                    (project.completedTasks.toFloat() / project.taskCount).coerceIn(0f, 1f)
                } else 0f
                val percent = (fraction * 100).toInt()

                Surface(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { viewModel.selectProject(project) },
                    shape = NexusCardShape,
                    color = Color.White,
                    shadowElevation = 3.dp
                ) {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = project.name,
                                fontSize = 16.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = NexusColors.TextPrimary,
                                modifier = Modifier.weight(1f).padding(end = 8.dp)
                            )
                            ProjectStatusPill(project.status)
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = project.request?.service?.name ?: "Service Project",
                                modifier = Modifier.weight(1f).padding(end = 8.dp),
                                maxLines = 2,
                                overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis,
                                fontSize = 13.sp,
                                fontWeight = FontWeight.Medium,
                                color = NexusColors.PrimaryBlue
                            )
                            Text(
                                text = project.request?.referenceNumber ?: project.id,
                                modifier = Modifier.weight(1f),
                                maxLines = 2,
                                overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis,
                                fontSize = 12.sp,
                                color = NexusColors.TextSecondary
                            )
                        }

                        Surface(
                            color = Color(0xFFF1F5F9),
                            shape = RoundedCornerShape(4.dp)
                        ) {
                            Text(
                                text = "${project.deliverableCount} shared deliverable${if (project.deliverableCount == 1) "" else "s"}",
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Medium,
                                color = Color(0xFF475569),
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                            )
                        }

                        // Progress bar
                        Column(Modifier.fillMaxWidth().background(Color(0xFFE2ECFF), NexusCardShape).padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Text(
                                    text = "Progress",
                                    fontSize = 11.sp,
                                    color = NexusColors.TextSecondary
                                )
                                Text(
                                    text = "$percent%",
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = NexusColors.PrimaryBlue
                                )
                            }
                            NexusProgressBar(fraction)
                            Text(
                                text = "${project.completedTasks} of ${project.taskCount} tasks complete",
                                fontSize = 10.sp,
                                color = NexusColors.TextSecondary
                            )
                        }

                        Text(
                            text = "Updated ${displayDate(project.updatedAt)}",
                            fontSize = 11.sp,
                            color = NexusColors.TextSecondary
                        )

                        NexusButton(
                            text = "View details  ›",
                            onClick = { viewModel.selectProject(project) },
                            variant = NexusButtonVariant.PRIMARY,
                            compact = true,
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                }
            }

        }

        if (state.visibleProjects.isNotEmpty()) {
            NexusCollectionPagination("Showing ${state.fromItem}–${state.toItem} of ${state.visibleProjects.size}",
                state.currentPage, state.totalPages, !state.loading, viewModel::onPageChange)
        }
    }
    }

    // Quick-View Drawer / Bottom Sheet
    state.selectedProject?.let { selected ->
        ClientProjectDetailsSheet(
            project = selected,
            onDismiss = { viewModel.selectProject(null) },
            onOpenProject = onOpenProject,
            onProjectChat = onProjectChat
        )
    }
}

