package com.nexus.app.features.booked_requests.screens

import com.nexus.app.core.components.NexusEmptyState
import nexusmobile.shared.generated.resources.Res
import nexusmobile.shared.generated.resources.empty_requests_list
import nexusmobile.shared.generated.resources.empty_requests_search

import com.nexus.app.core.components.LocalNexusBottomPadding
import com.nexus.app.core.components.NexusDialogButton
import com.nexus.app.core.components.NexusAlertDialog
import com.nexus.app.core.theme.NexusButtonShape
import androidx.compose.foundation.background
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material3.*
import com.nexus.app.core.components.NexusSearchField
import com.nexus.app.core.components.NexusSkeletonPage
import com.nexus.app.core.components.*
import androidx.compose.material.icons.outlined.Assignment
import com.nexus.app.core.components.SkeletonLayout
import androidx.compose.ui.Alignment
import androidx.compose.material3.pulltorefresh.PullToRefreshDefaults
import androidx.compose.material3.pulltorefresh.rememberPullToRefreshState
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.nexus.app.core.components.LocalNexusToast
import com.nexus.app.core.components.NexusButton
import com.nexus.app.core.components.NexusButtonVariant
import com.nexus.app.core.components.StatusBadge
import com.nexus.app.core.theme.NexusColors
import com.nexus.app.features.booking.components.*
import com.nexus.app.features.booking.model.*
import com.nexus.app.features.booked_requests.viewmodel.RequestsViewModel
import org.koin.compose.viewmodel.koinViewModel

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun BookedRequestsScreen(
    onNewRequestClick: () -> Unit = {},
    initialRequestId: String? = null,
    onBackFromDetails: (() -> Unit)? = null,
    onOpenMessages: (String) -> Unit = {},
    modifier: Modifier = Modifier,
    viewModel: RequestsViewModel = koinViewModel()
) {
    val state by viewModel.state.collectAsState()
    val toast = LocalNexusToast.current
    var confirmCancellation by remember { mutableStateOf(false) }
    LaunchedEffect(viewModel) { viewModel.toasts.collect { toast.show(it.title, it.message, it.kind) } }
    LaunchedEffect(initialRequestId) {
        if (initialRequestId == null) viewModel.refresh() else viewModel.open(initialRequestId)
    }
    fun closeDetails() {
        if (state.cancelling) return
        confirmCancellation = false
        viewModel.close()
        onBackFromDetails?.invoke()
    }

    if (state.detailLoading && state.detail == null) {
        NexusSkeletonPage(SkeletonLayout.DETAIL, modifier)
        return
    }
    if (state.loading && state.detailId == null && !state.loaded) {
        NexusSkeletonPage(SkeletonLayout.REQUESTS, modifier)
        return
    }

    if (state.detailId != null) {
        val detail = state.detail
        LazyColumn(modifier.fillMaxSize().background(com.nexus.app.core.theme.NexusColors.SurfaceLight),
            contentPadding = PaddingValues(start = 20.dp, end = 20.dp, top = 0.dp, bottom = 8.dp + LocalNexusBottomPadding.current),
            verticalArrangement = Arrangement.spacedBy(16.dp)) {
            item { TextButton(shape = NexusButtonShape, onClick = { closeDetails() }, enabled = !state.cancelling,
                contentPadding = PaddingValues(0.dp)) { Text("←  Back to booked requests") } }
            item { PageHeading("Request details", detail?.referenceNumber ?: state.detailId.orEmpty()) }
            state.detailError?.let { item { RetryNotice(it) { viewModel.open(state.detailId!!) } } }
            if (detail != null) {
                item { BookingPanel(detail.title.ifBlank { detail.service.name }) {
                    StatusBadge(detail.status)
                    InfoLine("Reference", detail.referenceNumber ?: detail.id)
                    InfoLine("Service", detail.service.name)
                    InfoLine("Package", detail.packageName ?: "Standard service")
                    InfoLine("Preferred specialist", detail.preferredSpecialistName
                        ?: detail.preferredSpecialist?.fullName ?: "Department assignment")
                } }
                item { BookingPanel("Project requirements") {
                    InfoLine("Goals", detail.projectGoals)
                    InfoLine("Requirements", detail.projectRequirements)
                    InfoLine("Expected timeline", detail.expectedTimeline)
                    if (!detail.additionalDetails.isNullOrBlank()) InfoLine("Additional details", detail.additionalDetails)
                } }
                item { BookingPanel("Pricing & dates") {
                    InfoLine("Pricing at submission", detail.price())
                    InfoLine("Submitted", com.nexus.app.core.config.formatUserDate(detail.createdAt))
                    InfoLine("Last updated", com.nexus.app.core.config.formatUserDate(detail.updatedAt))
                } }
                item {
                    NexusButton(
                        text = "Open in Messages",
                        onClick = { onOpenMessages(detail.id) },
                        variant = NexusButtonVariant.OUTLINE,
                    )
                }
                if (detail.canCancel) item {
                    Button(onClick = { confirmCancellation = true },
                        shape = NexusButtonShape,
                        enabled = !state.cancelling && !state.detailLoading,
                        modifier = Modifier.fillMaxWidth(),
                        colors = ButtonDefaults.buttonColors(containerColor = NexusColors.ErrorRed, contentColor = Color.White, disabledContainerColor = NexusColors.ErrorRed.copy(alpha = 0.5f), disabledContentColor = Color.White.copy(alpha = 0.7f))) {
                        Text(if (state.cancelling) "Cancelling..." else "Cancel request")
                    }
                }
            }
        }
        if (confirmCancellation && detail != null) {
            NexusAlertDialog(onDismissRequest = { if (!state.cancelling) confirmCancellation = false },
                title = { Text("Cancel this request?") },
                text = { Text(if (detail.acceptedDepartmentId == null)
                    "This request has not been accepted by a department. It will be cancelled directly."
                    else "This will cancel the accepted request through its department workflow.") },
                confirmButton = { NexusDialogButton(onClick = { confirmCancellation = false; viewModel.cancel() }, enabled = !state.cancelling, destructive = true) { Text("Cancel request", maxLines = 1, softWrap = false) } },
                dismissButton = { NexusDialogButton(onClick = { confirmCancellation = false }) { Text("Keep request") } })
        }
    } else {
        val refreshState = rememberPullToRefreshState()
        PullToRefreshBox(isRefreshing = state.loading, onRefresh = { viewModel.refresh() },
            state = refreshState,
            indicator = {
                PullToRefreshDefaults.Indicator(state = refreshState, isRefreshing = state.loading,
                    modifier = Modifier.align(Alignment.TopCenter), containerColor = com.nexus.app.core.theme.NexusColors.Background, color = NexusColors.LinkBlue)
            },
            modifier = modifier.fillMaxSize().background(NexusCollectionStyle.Background)) {
            LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 16.dp, bottom = 16.dp + LocalNexusBottomPadding.current),
                verticalArrangement = Arrangement.spacedBy(16.dp)) {
                item { Text("Track your requests, review project details, and follow their progress.", fontSize = 13.sp,
                    lineHeight = 20.sp, color = NexusCollectionStyle.Muted) }
                item { NexusButton("+  New Service Request", onNewRequestClick) }
                item {
                    val summary = state.result.summary
                    NexusCollectionStats(listOf(summary.total to "Total requests", summary.pending to "Pending review",
                        summary.inProgress to "In progress", summary.completed to "Concluded"))
                }
                item { NexusSearchField(state.filters.search, viewModel::search, "Search reference, service, or package", soft = true) }
                item { NexusFilterTabs(listOf("" to "All", "SUBMITTED" to "Pending", "UNDER_REVIEW" to "In review", "CONCLUDED" to "Concluded"),
                    state.filters.status, viewModel::status) }
                item { Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically) {
                    NexusCollectionMenu(listOf("" to "All statuses") + listOf("SUBMITTED", "UNDER_REVIEW", "AWAITING_CLIENT_INFO",
                        "READY_FOR_QUOTATION", "ACTIVATED", "CONCLUDED", "CLOSED", "CANCELLED").map { it to statusLabel(it) },
                        state.filters.status, viewModel::status, Modifier.weight(1f), plain = true)
                    NexusCollectionMenu(listOf("desc" to "Newest first", "asc" to "Oldest first"),
                        state.filters.sortOrder, viewModel::sort)
                } }
                state.error?.let { item { RetryNotice(it) { viewModel.refresh() } } }
                if (!state.loading && state.error == null && state.result.requests.isEmpty()) item {
                    BookingPanel("No requests found") {
                        val unfiltered = state.filters.search.isBlank() && state.filters.status.isBlank()
                        NexusEmptyState(
                            illustration = if (unfiltered) Res.drawable.empty_requests_list else Res.drawable.empty_requests_search,
                            description = if (unfiltered) "Your service requests will appear here after you submit a booking."
                                else "Try a different search or status filter.",
                        )
                    }
                }
                items(state.result.requests, key = { it.id }) { request ->
                    Card(onClick = { viewModel.open(request.id) }, enabled = !state.loading,
                        modifier = Modifier.fillMaxWidth(),
                        colors = CardDefaults.cardColors(containerColor = com.nexus.app.core.theme.NexusColors.Background),
                        shape = RoundedCornerShape(18.dp), elevation = CardDefaults.cardElevation(defaultElevation = 3.dp)) {
                        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                Text(request.title.ifBlank { request.service.name }, modifier = Modifier.weight(1f),
                                    fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = NexusColors.HeaderDarkNavy)
                                Text("View", fontSize = 12.sp, color = NexusColors.LinkBlue)
                            }
                            Text(request.service.name + " · " + (request.packageName ?: "Standard service"),
                                fontSize = 12.sp, color = NexusColors.TextSecondary)
                            request.referenceNumber?.let { Text(it, fontSize = 11.sp, color = NexusColors.TextSecondary) }
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                StatusBadge(request.status)
                                Text(com.nexus.app.core.config.formatUserDate(request.createdAt), fontSize = 11.sp, color = NexusColors.TextSecondary)
                            }
                        }
                    }
                }
                if (state.error == null && state.result.requests.isNotEmpty()) item {
                    NexusCollectionPagination("${state.result.total} results", state.filters.page, state.result.pages,
                        !state.loading, viewModel::page)
                }
            }
        }
    }
}
