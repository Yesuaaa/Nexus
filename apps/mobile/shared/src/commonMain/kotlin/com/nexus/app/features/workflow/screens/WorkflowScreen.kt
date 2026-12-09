package com.nexus.app.features.workflow.screens

import com.nexus.app.core.theme.NexusButtonHeight

import com.nexus.app.core.theme.NexusCardShape

import com.nexus.app.core.components.NexusDialogButton
import com.nexus.app.core.components.NexusAlertDialog
import com.nexus.app.core.theme.NexusButtonShape
import com.nexus.app.core.theme.NexusColors
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import com.nexus.app.core.components.NexusButton
import com.nexus.app.core.components.NexusSlidingContent
import com.nexus.app.core.components.NexusSkeletonPage
import com.nexus.app.core.components.SkeletonLayout
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.platform.LocalUriHandler
import com.nexus.app.core.files.LocalPlatformFiles
import com.nexus.app.features.conversations.api.ClientCommunicationRepository
import com.nexus.app.features.conversations.components.*
import com.nexus.app.features.conversations.model.History
import com.nexus.app.features.workflow.model.*
import com.nexus.app.features.workflow.viewmodel.WorkflowViewModel
import kotlinx.coroutines.CancellationException
import kotlin.time.Clock
import kotlinx.datetime.*
import org.koin.compose.koinInject
import org.koin.compose.viewmodel.koinViewModel

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun WorkflowScreen(id: String, onBack: () -> Unit, conversationId: String? = null, initialDocuments: Boolean = false,
    reconcileCheckout: Boolean = false,
    viewModel: WorkflowViewModel = koinViewModel(), onBookingSelected: (String) -> Unit = {}, onOpenThread: ((String) -> Unit)? = null,
    repository: ClientCommunicationRepository = koinInject()) {
    val state by viewModel.state.collectAsState()
    val platformFiles = LocalPlatformFiles.current
    val uriHandler = LocalUriHandler.current
    var history by remember(conversationId) { mutableStateOf<History?>(null) }
    var selectedBooking by remember(id) { mutableStateOf(id) }
    var cancellationNote by remember(selectedBooking) { mutableStateOf("") }
    var decisionNote by remember(selectedBooking) { mutableStateOf("") }
    var paymentReference by remember(selectedBooking) { mutableStateOf("") }
    var confirmed by remember(selectedBooking) { mutableStateOf(false) }
    var cancelConfirm by remember { mutableStateOf(false) }
    var documents by remember { mutableStateOf(initialDocuments) }
    var proposedTime by remember { mutableStateOf("") }
    var rescheduleNote by remember { mutableStateOf("") }
    var scheduleError by remember { mutableStateOf<String?>(null) }
    var consultationDetails by remember { mutableStateOf<Consultation?>(null) }
    var selectedTab by rememberSaveable(conversationId) { mutableStateOf(0) }
    var mediaTab by rememberSaveable(selectedBooking) { mutableStateOf(false) }
    val detailList = rememberLazyListState()
    LaunchedEffect(selectedTab) { detailList.scrollToItem(0) }
    LaunchedEffect(selectedBooking, reconcileCheckout) {
        onBookingSelected(selectedBooking)
        viewModel.open(selectedBooking, reconcileCheckout = reconcileCheckout)
    }
    LaunchedEffect(conversationId, id) {
        try { history = repository.history(conversationId ?: id) }
        catch (error: CancellationException) { throw error }
        catch (_: Exception) { history = null }
    }
    val conversation = history?.conversation
    val workflow = state.workflow?.takeIf { it.request.id == selectedBooking }
    if (state.busy && workflow == null) { NexusSkeletonPage(SkeletonLayout.DETAIL); return }
    LazyColumn(Modifier.fillMaxSize().background(ConversationStyle.Background), state = detailList,
        contentPadding = PaddingValues(start = 14.dp, end = 14.dp, top = 6.dp, bottom = 14.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item {
            Column(Modifier.fillMaxWidth()) {
                Row(Modifier.padding(start = 12.dp, end = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(conversation?.head?.fullName ?: "Your conversation", fontSize = 16.sp, lineHeight = 22.sp,
                            fontWeight = FontWeight.Medium, color = ConversationStyle.Ink)
                    }
                    IconButton(onClick = onBack) { Icon(Icons.Outlined.Close, "Close message details", tint = ConversationStyle.Navy) }
                }
                TabRow(selectedTabIndex = selectedTab, containerColor = Color.Transparent, contentColor = ConversationStyle.Navy) {
                    listOf("Conversation info", "Booked services", "Files and media").forEachIndexed { index, label ->
                        Tab(selected = selectedTab == index, onClick = { selectedTab = index }, modifier = Modifier.heightIn(min = 48.dp)) {
                            Text(label, Modifier.padding(horizontal = 4.dp, vertical = 14.dp),
                                fontSize = 12.sp, lineHeight = 18.sp, maxLines = 1, softWrap = false)
                        }
                    }
                }
            }
        }
        if (state.busy) item { LinearProgressIndicator(Modifier.fillMaxWidth(), color = ConversationStyle.Navy) }
        state.error?.let { error -> item {
            Text(error, color = MaterialTheme.colorScheme.error, fontSize = 12.sp)
            TextButton(shape = NexusButtonShape, onClick = { viewModel.open(selectedBooking) }, enabled = !state.busy) { Text("Refresh details") }
        } }
        if (state.pendingAction && !state.busy) item { TextButton(shape = NexusButtonShape, onClick = viewModel::retryAction) { Text("Confirm previous action") } }
        if (workflow != null) {
            item { NexusSlidingContent(selectedTab, { it }) { visibleTab ->
                if (visibleTab == 0) {
                    Box { DetailSection {
                        Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(12.dp)) {
                            ChatAvatar(conversation?.head?.fullName ?: workflow.request.department?.name ?: "EXP", conversation?.head?.imageUrl, Modifier.size(80.dp))
                            Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Text(conversation?.head?.fullName ?: workflow.request.department?.name ?: "Department", fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = ConversationStyle.Ink)
                                Text("Department head", fontSize = 12.sp, color = ConversationStyle.Muted)
                            }
                            OutlinedButton(onClick = onBack, shape = NexusButtonShape, contentPadding = PaddingValues(horizontal = 20.dp, vertical = 4.dp)) { Text("Messages", fontSize = 12.sp) }
                        }
                    } }
                    Box { DetailSection("Conversation info") {
                        HorizontalDivider(color = ConversationStyle.Divider)
                        MetadataRow("Client", "You")
                        MetadataRow("Department", conversation?.department?.name ?: workflow.request.department?.name ?: "Not assigned")
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text("Status", Modifier.width(100.dp), fontSize = 12.sp, color = ConversationStyle.Muted)
                            WorkflowPill("Active", true)
                        }
                        MetadataRow("Account manager", conversation?.head?.fullName ?: "Department head")
                        MetadataRow("Active bookings", (conversation?.bookings?.count { it.status !in setOf("CLOSED", "CANCELLED", "CONCLUDED") } ?: 1).toString())
                    } }
                    Box { DetailSection("Requirements - ${workflow.requirements.count { it.status == "COMPLETED" }}/${workflow.requirements.size}") {
                        if (workflow.requirements.isEmpty()) Text("No additional requirements requested.", fontSize = 12.sp, lineHeight = 18.sp, color = ConversationStyle.Muted)
                        workflow.requirements.forEach { requirement ->
                            var submission by remember(requirement.id, requirement.submission) { mutableStateOf(requirement.submission.orEmpty()) }
                            Text(requirement.title, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = ConversationStyle.Ink)
                            if (!requirement.details.isNullOrBlank()) Text(requirement.details.orEmpty(), fontSize = 12.sp, lineHeight = 18.sp, color = ConversationStyle.Muted)
                            WorkflowPill(humanStatus(requirement.status), requirement.status == "COMPLETED")
                            if (workflow.state !in setOf("PENDING_REVIEW", "CANCELLED", "DECLINED", "ACTIVE_PROJECT", "ON_HOLD") && requirement.status !in setOf("COMPLETED", "SUBMITTED")) {
                                OutlinedTextField(submission, { submission = it.take(4000) }, Modifier.fillMaxWidth(), placeholder = { Text("Your response", fontSize = 14.sp) }, shape = NexusButtonShape)
                                Button(colors = ButtonDefaults.buttonColors(containerColor = NexusColors.PrimaryBlue, contentColor = Color.White, disabledContainerColor = NexusColors.PrimaryBlue.copy(alpha = 0.5f), disabledContentColor = Color.White.copy(alpha = 0.7f)), onClick = { viewModel.action("SUBMIT_REQUIREMENT", buildMap { put("requirementId", requirement.id); put("submission", submission); state.selectedFileId?.let { put("fileId", it) } }) }, enabled = !state.busy && (submission.isNotBlank() || state.selectedFileId != null), shape = NexusButtonShape) { Text("Submit requirement", fontSize = 12.sp) }
                            } else requirement.submission?.let { Text(it, fontSize = 14.sp, lineHeight = 21.sp) }
                        }
                    } }
                }
                if (visibleTab == 1) {
                    Box { Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("Booked services", fontSize = 16.sp, lineHeight = 24.sp, fontWeight = FontWeight.SemiBold, color = ConversationStyle.Ink)
                        Text("Tap to choose a booking. The details below apply to it.", fontSize = 12.sp, lineHeight = 18.sp, color = ConversationStyle.Muted)
                        val bookings = conversation?.bookings.orEmpty()
                        if (bookings.isEmpty()) BookingOption(com.nexus.app.features.conversations.model.ConversationBooking(workflow.request.id, workflow.request.title,
                            workflow.request.serviceName, workflow.state, workflow.request.referenceNumber, workflow.state), true, {}, true)
                        else bookings.forEach { booking ->
                            BookingOption(if (booking.id == selectedBooking) booking.copy(workflowState = workflow.state) else booking,
                                selectedBooking == booking.id, { if (!state.busy) selectedBooking = booking.id })
                        }
                    } }
                    Box { BookingOption(com.nexus.app.features.conversations.model.ConversationBooking(
                        workflow.request.id, workflow.request.title, workflow.request.serviceName, workflow.state,
                        workflow.request.referenceNumber, workflow.state), true, { onOpenThread?.invoke(selectedBooking) }, true) }
                    Box { DetailSection("Service details") {
                        DetailValue("Service", workflow.request.serviceName)
                        DetailValue("Package", workflow.request.packageName ?: "Standard service")
                        DetailValue("Request reference", workflow.request.referenceNumber ?: workflow.request.id)
                        HorizontalDivider(color = ConversationStyle.Divider)
                        DetailValue("Project goals", workflow.request.goals)
                        DetailValue("Submitted requirements", workflow.request.requirements)
                        DetailValue("Expected timeline", workflow.request.expectedTimeline.ifBlank { "Not specified" })
                    } }
                    Box { DetailSection("Commencement checklist") {
                        val approved = workflow.state in setOf("AGREEMENT_PAYMENT_PENDING", "READY_FOR_ACTIVATION", "ACTIVE_PROJECT") || workflow.quotations.any { it.status == "ACCEPTED" }
                        ChecklistRow("Client approval", if (approved) "Completed" else "Pending", approved)
                        workflow.agreement?.let { agreement -> ChecklistRow("Agreement *", if (agreement.status == "APPROVED") "Completed" else humanStatus(agreement.status), agreement.status == "APPROVED") { documents = true } }
                        workflow.payment?.let { payment -> ChecklistRow("Payment *", when (payment.status) { "VERIFIED" -> "Verified"; "SUBMITTED" -> "Pending review"; else -> "Pending" }, payment.status == "VERIFIED") { documents = true } }
                        Text(workflow.nextAction, fontSize = 12.sp, lineHeight = 18.sp, color = ConversationStyle.Muted)
                    } }
                    if (workflow.state == "CLIENT_APPROVAL") workflow.quotations.takeLast(1).forEach { quote ->
                        var quoteConfirmed by remember(quote.id) { mutableStateOf(true) }
                        DetailSection("Quotation v${quote.version}") {
                            Text(quote.currency + " " + quote.total, fontSize = 22.sp, color = ConversationStyle.Navy, fontWeight = FontWeight.SemiBold)
                            Text(quote.scope, fontSize = 14.sp, lineHeight = 21.sp)
                            quote.deliverables.forEach { Text("- $it", fontSize = 14.sp) }
                            if (quote.lineItems.isNotEmpty()) {
                                HorizontalDivider(color = ConversationStyle.Divider)
                                quote.lineItems.forEach { item ->
                                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                        Text("${item.description} (x${item.quantity})", Modifier.weight(1f), fontSize = 12.sp, color = ConversationStyle.Ink)
                                        Text("${quote.currency} ${displayAmount(item.unitPrice)}", fontSize = 12.sp, color = ConversationStyle.Ink)
                                    }
                                }
                                HorizontalDivider(color = ConversationStyle.Divider)
                            }
                            Text(quote.timeline, fontSize = 12.sp, color = ConversationStyle.Muted)
                            Text(quote.paymentTerms, fontSize = 12.sp, color = ConversationStyle.Muted)
                            if (quote.paymentDue.isNotBlank()) {
                                Text("Due before commencement: ${quote.currency} ${displayAmount(quote.paymentDue)}", fontSize = 12.sp, color = ConversationStyle.Ink)
                            }
                            quote.decisionNote?.takeIf { it.isNotBlank() }?.let { Text(it, fontSize = 12.sp, color = ConversationStyle.Muted) }
                            OutlinedTextField(decisionNote, { decisionNote = it.take(2000) }, label = { Text("Decision note") }, modifier = Modifier.fillMaxWidth())
                            Row(verticalAlignment = Alignment.Top) {
                                Checkbox(quoteConfirmed, { quoteConfirmed = it }, colors = CheckboxDefaults.colors(checkedColor = ConversationStyle.Navy))
                                Text("I have reviewed this quotation and confirm my selected decision.", Modifier.padding(top = 8.dp), fontSize = 12.sp, color = ConversationStyle.Muted)
                            }
                            Row { listOf("ACCEPT", "REVISE", "DECLINE").forEach { decision ->
                                TextButton(shape = NexusButtonShape, onClick = { viewModel.action("RESPOND_QUOTATION", mapOf("quotationId" to quote.id, "decision" to decision, "note" to decisionNote)) }, enabled = !state.busy && quoteConfirmed && (decision == "ACCEPT" || decisionNote.isNotBlank())) { Text(humanStatus(decision), fontSize = 12.sp) }
                            } }
                        }
                    }
                    if (workflow.consultations.isNotEmpty()) Box { Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        Text("Scheduled consultation", fontSize = 16.sp, lineHeight = 24.sp, fontWeight = FontWeight.SemiBold, color = ConversationStyle.Ink)
                        workflow.consultations.forEach { consultation -> ConsultationCard(consultation) { consultationDetails = consultation } }
                    } }
                    state.project?.let { project -> Box { DetailSection(project.name) {
                        Text(humanStatus(project.status), fontSize = 14.sp, color = ConversationStyle.Muted)
                        val progress = project.progress
                        if (progress != null && progress.total > 0) {
                            Text("${progress.completed}/${progress.total} tasks complete", fontSize = 12.sp, color = ConversationStyle.Ink)
                        } else if (project.milestones.isNotEmpty()) {
                            Text("${project.milestones.count { it.completedAt != null }}/${project.milestones.size} milestones complete", fontSize = 12.sp)
                            project.milestones.forEach { ChecklistRow(it.title, if (it.completedAt != null) "Completed" else "Pending", it.completedAt != null) }
                        } else {
                            Text("Open the project workspace to view progress and deliverables.", fontSize = 12.sp, color = ConversationStyle.Muted)
                        }
                    } } }
                    if (workflow.state !in setOf("CANCELLED", "DECLINED", "ACTIVE_PROJECT", "PENDING_REVIEW")) Box { DetailSection("Booking controls") {
                        Text("Cancellation reason", fontSize = 14.sp, color = ConversationStyle.Ink)
                        OutlinedTextField(cancellationNote, { cancellationNote = it.take(2000) }, modifier = Modifier.fillMaxWidth().heightIn(min = 112.dp), shape = NexusButtonShape)
                        Row(verticalAlignment = Alignment.Top) {
                            Checkbox(confirmed, { confirmed = it }, modifier = Modifier.size(36.dp), colors = CheckboxDefaults.colors(checkedColor = ConversationStyle.Navy))
                            Text("I confirm this cancellation will end the request workflow.", Modifier.padding(top = 4.dp), fontSize = 12.sp, lineHeight = 18.sp, color = ConversationStyle.Muted)
                        }
                        Button(onClick = { cancelConfirm = true }, enabled = !state.busy && confirmed && cancellationNote.isNotBlank(), modifier = Modifier.fillMaxWidth().height(NexusButtonHeight), shape = NexusButtonShape, colors = ButtonDefaults.buttonColors(containerColor = NexusColors.ErrorRed, contentColor = Color.White, disabledContainerColor = NexusColors.ErrorRed.copy(alpha = 0.5f), disabledContentColor = Color.White.copy(alpha = 0.7f))) { Text("Cancel request", fontSize = 14.sp) }
                    } }
                }
                if (visibleTab == 2) {
                    Box { BookingOption(com.nexus.app.features.conversations.model.ConversationBooking(
                        workflow.request.id, workflow.request.title, workflow.request.serviceName, workflow.state,
                        workflow.request.referenceNumber, workflow.state), true, { selectedTab = 1 }, true) }
                    Box { DetailSection("Files and media") {
                        Text("Files for the selected booking.", fontSize = 12.sp, color = ConversationStyle.Muted)
                        val media = workflow.files.filter { it.mimeType.startsWith("image/") || it.mimeType.startsWith("video/") }
                        val documents = workflow.files.filterNot { it in media }
                        Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                            TextButton(onClick = { mediaTab = false }, contentPadding = PaddingValues(0.dp), shape = NexusButtonShape) {
                                Text("Files (${documents.size})", fontSize = 12.sp, fontWeight = if (!mediaTab) FontWeight.Bold else FontWeight.Normal)
                            }
                            TextButton(onClick = { mediaTab = true }, contentPadding = PaddingValues(0.dp), shape = NexusButtonShape) {
                                Text("Media (${media.size})", fontSize = 12.sp, fontWeight = if (mediaTab) FontWeight.Bold else FontWeight.Normal)
                            }
                        }
                        HorizontalDivider(color = ConversationStyle.Divider)
                        NexusSlidingContent(mediaTab, { if (it) 1 else 0 }) { visibleMedia ->
                            val visible = if (visibleMedia) media else documents
                            if (visible.isEmpty()) Text(if (visibleMedia) "No media for this booking." else "No files for this booking.", fontSize = 12.sp, color = ConversationStyle.Muted)
                            visible.forEach { file -> FileAttachmentCard(file) { platformFiles?.let { viewModel.file(it, file, false) } } }
                        }
                    } }
                }
            } }
        }
    }
    if (cancelConfirm) NexusAlertDialog(onDismissRequest = { cancelConfirm = false }, title = { Text("Cancel this request?") }, text = { Text("This ends the selected request workflow.") },
        confirmButton = { NexusDialogButton(onClick = { cancelConfirm = false; viewModel.action("CANCEL", mapOf("note" to cancellationNote)) }, destructive = true) { Text("Cancel request", maxLines = 1, softWrap = false) } },
        dismissButton = { NexusDialogButton(onClick = { cancelConfirm = false }) { Text("Keep request") } })
    consultationDetails?.let { consultation -> NexusAlertDialog(onDismissRequest = { consultationDetails = null }, title = { Text("Consultation appointment") },
        text = { Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(appointmentDate(consultation.startsAt)); Text(consultation.location)
            consultation.notes?.takeIf { it.isNotBlank() }?.let { Text(it) }
            if (consultation.status == "SCHEDULED") {
                OutlinedTextField(proposedTime, { proposedTime = it }, label = { Text("Proposed date and time") }, placeholder = { Text("2026-11-06 09:00") })
                OutlinedTextField(rescheduleNote, { rescheduleNote = it.take(2000) }, label = { Text("Reason for rescheduling") })
                scheduleError?.let { Text(it, color = MaterialTheme.colorScheme.error, fontSize = 12.sp) }
            }
        } },
        confirmButton = {
            if (consultation.status == "SCHEDULED") NexusDialogButton(onClick = {
                val startsAt = runCatching { LocalDateTime.parse(proposedTime.trim().replace(' ', 'T')).toInstant(TimeZone.currentSystemDefault()).toString() }.getOrNull()
                if (startsAt == null) scheduleError = "Enter a valid date and time."
                else { viewModel.action("REQUEST_CONSULTATION_RESCHEDULE", mapOf("consultationId" to consultation.id, "startsAt" to startsAt, "note" to rescheduleNote)); consultationDetails = null }
            }, enabled = !state.busy && proposedTime.isNotBlank() && rescheduleNote.isNotBlank()) { Text("Request reschedule") }
        }, dismissButton = { NexusDialogButton(onClick = { consultationDetails = null }) { Text("Close") } }) }
    if (documents && workflow != null) ModalBottomSheet(onDismissRequest = { documents = false }, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = MaterialTheme.colorScheme.surface, dragHandle = null) {
        val payment = workflow.payment
        val paymentStage = workflow.state in setOf("AGREEMENT_PAYMENT_PENDING", "READY_FOR_ACTIVATION")
        val paymentPending = workflow.permissions.isClient && payment?.status == "PENDING" && paymentStage
        val isHostedCheckout = paymentPending && workflow.checkoutMode in setOf("xendit-test", "xendit-live")
        val isSimulatorCheckout = paymentPending && workflow.checkoutMode == "local-simulator"
        var manualProof by remember(workflow.request.id, payment?.status) { mutableStateOf(false) }
        val signingAgreement = workflow.agreement?.let {
            it.documentFileId != null && it.status == "PENDING" && paymentStage
        } == true
        val showAttachmentControls = (!isHostedCheckout && !isSimulatorCheckout) || manualProof || signingAgreement
        Column(Modifier.fillMaxWidth().imePadding().heightIn(max = 640.dp).padding(20.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Agreement and payment", Modifier.weight(1f), fontSize = 22.sp, fontWeight = FontWeight.SemiBold, color = ConversationStyle.Ink)
                IconButton(onClick = { documents = false }) { Icon(Icons.Outlined.Close, "Close documents") }
            }
            Column(Modifier.fillMaxWidth().weight(1f, fill = false).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(16.dp)) {
                Text(workflow.request.serviceName, fontSize = 14.sp, color = ConversationStyle.Muted)
                WorkflowDocumentCards(workflow) { file -> platformFiles?.let { viewModel.file(it, file, false) } }
                state.checkoutNotice?.let { notice ->
                    Surface(color = ConversationStyle.Notice, shape = NexusCardShape) {
                        Text(notice, Modifier.fillMaxWidth().padding(12.dp), fontSize = 12.sp, lineHeight = 18.sp, color = ConversationStyle.Navy)
                    }
                }
                state.error?.let { Text(it, color = MaterialTheme.colorScheme.error, fontSize = 12.sp) }
                if (state.pendingAction && !state.busy) {
                    TextButton(shape = NexusButtonShape, onClick = viewModel::retryAction) { Text("Confirm previous action") }
                }
                if (isHostedCheckout && payment != null) {
                    if (!manualProof) {
                        HostedXenditCheckoutCard(
                            payment = payment,
                            isTestMode = workflow.checkoutMode == "xendit-test",
                            busy = state.busy,
                            onPay = { viewModel.startHostedCheckout { url -> runCatching { uriHandler.openUri(url) } } },
                            onCheckStatus = { viewModel.checkHostedCheckout() },
                            onManualProof = { manualProof = true }
                        )
                    } else {
                        TextButton(shape = NexusButtonShape, enabled = !state.busy, onClick = { manualProof = false }) {
                            Text("Use Xendit checkout instead")
                        }
                    }
                } else if (isSimulatorCheckout && payment != null) {
                    if (!manualProof) key(workflow.request.id) {
                        SandboxCardPaymentForm(payment, state.busy, state.pendingAction,
                            onPay = { viewModel.action("COMPLETE_SANDBOX_PAYMENT") },
                            onManualProof = { manualProof = true })
                    } else TextButton(shape = NexusButtonShape, enabled = !state.busy && !state.pendingAction,
                        onClick = { manualProof = false }) { Text("Use local simulator checkout instead") }
                }
                state.uploadProgress?.let { LinearProgressIndicator(progress = { it }, modifier = Modifier.fillMaxWidth()) }
                if (showAttachmentControls) {
                    if (platformFiles != null && workflow.state !in setOf("PENDING_REVIEW", "CANCELLED", "DECLINED", "ON_HOLD")) OutlinedButton(onClick = { viewModel.upload(platformFiles) }, enabled = !state.busy, modifier = Modifier.fillMaxWidth().heightIn(min = NexusButtonHeight), shape = NexusButtonShape) { Text("Attach signed agreement or payment evidence", fontSize = 12.sp) }
                    workflow.files.forEach { file ->
                        Row(Modifier.fillMaxWidth().clickable { viewModel.selectFile(file.id) }, verticalAlignment = Alignment.CenterVertically) {
                            RadioButton(state.selectedFileId == file.id, { viewModel.selectFile(file.id) })
                            Text(file.name, Modifier.weight(1f), fontSize = 12.sp)
                            if (platformFiles != null) IconButton(onClick = { viewModel.file(platformFiles, file, true) }, enabled = !state.busy) { Icon(Icons.Outlined.OpenInNew, "Preview ${file.name}", Modifier.size(18.dp)) }
                        }
                    }
                }
                workflow.agreement?.let { agreement -> if (agreement.documentFileId != null && agreement.status == "PENDING" && workflow.state in setOf("AGREEMENT_PAYMENT_PENDING", "READY_FOR_ACTIVATION"))
                    Button(onClick = { state.selectedFileId?.let { viewModel.action("SIGN_AGREEMENT", mapOf("fileId" to it)) } }, enabled = !state.busy && state.selectedFileId != null, modifier = Modifier.fillMaxWidth().heightIn(min = NexusButtonHeight), shape = NexusButtonShape) { Text("Submit signed agreement") }
                }
                workflow.payment?.let { payment -> if (((!isHostedCheckout && !isSimulatorCheckout) || manualProof) && payment.status !in setOf("VERIFIED", "SUBMITTED") && workflow.state in setOf("AGREEMENT_PAYMENT_PENDING", "READY_FOR_ACTIVATION")) {
                    OutlinedTextField(paymentReference, { paymentReference = it.take(200) }, label = { Text("Payment reference") }, modifier = Modifier.fillMaxWidth())
                    Button(onClick = { state.selectedFileId?.let { viewModel.action("SUBMIT_PAYMENT", mapOf("fileId" to it, "reference" to paymentReference)) } }, enabled = !state.busy && state.selectedFileId != null && paymentReference.isNotBlank(), modifier = Modifier.fillMaxWidth().heightIn(min = NexusButtonHeight), shape = NexusButtonShape) { Text("Submit payment evidence") }
                } }
            }
        }
    }
}

@Composable
private fun DetailSection(title: String? = null, content: @Composable ColumnScope.() -> Unit) {
    var expanded by remember(title) { mutableStateOf(true) }
    Surface(color = Color.White, border = BorderStroke(1.dp, ConversationStyle.Divider), shape = NexusCardShape) {
        Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            if (title != null) Row(Modifier.fillMaxWidth().clickable { expanded = !expanded }, verticalAlignment = Alignment.CenterVertically) {
                Text(title, Modifier.weight(1f), fontSize = 14.sp, lineHeight = 21.sp, fontWeight = FontWeight.SemiBold, color = ConversationStyle.Ink)
                Icon(if (expanded) Icons.Outlined.KeyboardArrowUp else Icons.Outlined.KeyboardArrowDown, if (expanded) "Collapse $title" else "Expand $title", Modifier.size(16.dp), tint = ConversationStyle.Muted)
            }
            if (expanded) content()
        }
    }
}

@Composable
private fun MetadataRow(label: String, value: String) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.Top, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(label, Modifier.weight(1f), fontSize = 11.sp, lineHeight = 18.sp, color = ConversationStyle.Muted)
        Text(value, Modifier.weight(1.2f), fontSize = 12.sp, lineHeight = 18.sp, color = ConversationStyle.Navy,
            textAlign = androidx.compose.ui.text.style.TextAlign.End)
    }
}

@Composable
private fun DetailValue(label: String, value: String) {
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(label, fontSize = 12.sp, lineHeight = 18.sp, color = ConversationStyle.Muted)
        Text(value.ifBlank { "Not specified" }, fontSize = 14.sp, lineHeight = 21.sp, color = ConversationStyle.Ink)
    }
}

@Composable
private fun ChecklistRow(label: String, status: String, complete: Boolean, onClick: (() -> Unit)? = null) {
    Row(Modifier.fillMaxWidth().then(if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier).padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        Icon(if (complete) Icons.Outlined.CheckCircle else Icons.Outlined.Schedule, null, Modifier.size(18.dp), tint = if (complete) Color(0xFF27815B) else Color(0xFFB48432))
        Text(label, Modifier.weight(1f), fontSize = 14.sp, color = ConversationStyle.Ink)
        WorkflowPill(status, complete)
    }
}

@Composable
private fun ConsultationCard(consultation: Consultation, onDetails: () -> Unit) {
    Column(Modifier.fillMaxWidth().background(ConversationStyle.Navy, NexusCardShape).padding(16.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Icon(Icons.Outlined.Event, null, Modifier.size(20.dp), tint = Color.White)
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text("Consultation appointment", fontSize = 16.sp, lineHeight = 24.sp, fontWeight = FontWeight.SemiBold, color = Color.White)
                Text("Confirmed schedule", fontSize = 12.sp, color = Color.White.copy(alpha = .8f))
            }
        }
        Surface(color = Color.White.copy(alpha = .12f), border = BorderStroke(1.dp, Color.White.copy(alpha = .35f)), shape = NexusCardShape) {
            Text(consultation.status, Modifier.padding(horizontal = 10.dp, vertical = 4.dp), fontSize = 11.sp, color = Color.White)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Icon(Icons.Outlined.CalendarToday, null, Modifier.size(18.dp), tint = Color.White)
            Text(appointmentDate(consultation.startsAt) + "\n" + appointmentTime(consultation.startsAt) + " - " + appointmentTime(consultation.endsAt), fontSize = 14.sp, lineHeight = 21.sp, color = Color.White)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Icon(Icons.Outlined.LocationOn, null, Modifier.size(18.dp), tint = Color.White)
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text("Location", fontSize = 12.sp, color = Color.White.copy(alpha = .8f))
                Text(consultation.location, fontSize = 14.sp, color = Color.White)
            }
        }
        Button(onClick = onDetails, modifier = Modifier.fillMaxWidth().height(NexusButtonHeight), colors = ButtonDefaults.buttonColors(containerColor = Color.White, contentColor = ConversationStyle.Navy), shape = NexusButtonShape) {
            Icon(Icons.Outlined.Videocam, null, Modifier.size(16.dp)); Spacer(Modifier.width(8.dp)); Text("View details and reschedule", fontSize = 14.sp)
        }
    }
}
private fun appointmentDate(value: String): String = try { Instant.parse(value).toLocalDateTime(TimeZone.currentSystemDefault()).date.toString() } catch (_: IllegalArgumentException) { value.take(10) }
private fun appointmentTime(value: String): String = try { Instant.parse(value).toLocalDateTime(TimeZone.currentSystemDefault()).let { "${it.hour.toString().padStart(2, '0')}:${it.minute.toString().padStart(2, '0')}" } } catch (_: IllegalArgumentException) { value }


@Composable
private fun HostedXenditCheckoutCard(
    payment: Payment,
    isTestMode: Boolean,
    busy: Boolean,
    onPay: () -> Unit,
    onCheckStatus: () -> Unit,
    onManualProof: () -> Unit,
) {
    Surface(color = MaterialTheme.colorScheme.surface, border = BorderStroke(1.dp, ConversationStyle.Border), shape = NexusCardShape) {
        Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Row(verticalAlignment = Alignment.Top, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Icon(Icons.Outlined.CreditCard, null, Modifier.size(20.dp), tint = ConversationStyle.Navy)
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text("Pay with Xendit", fontSize = 16.sp, fontWeight = FontWeight.SemiBold, color = ConversationStyle.Ink)
                    Text(
                        if (isTestMode) "Xendit test checkout · no real charge will be made"
                        else "Hosted card checkout powered by Xendit",
                        fontSize = 11.sp,
                        lineHeight = 16.sp,
                        color = ConversationStyle.Muted
                    )
                }
                if (isTestMode) {
                    Surface(color = ConversationStyle.Notice, shape = NexusCardShape) {
                        Text("Test mode", Modifier.padding(horizontal = 8.dp, vertical = 4.dp), fontSize = 10.sp, color = ConversationStyle.Navy)
                    }
                }
            }
            Text("${payment.currency} ${displayAmount(payment.amount)}", fontSize = 16.sp, fontWeight = FontWeight.SemiBold, color = ConversationStyle.Ink)
            NexusButton(
                text = if (busy) "Opening checkout…" else "Pay ${payment.currency} ${displayAmount(payment.amount)}",
                onClick = onPay,
                enabled = !busy
            )
            OutlinedButton(
                onClick = onCheckStatus,
                enabled = !busy,
                modifier = Modifier.fillMaxWidth().heightIn(min = NexusButtonHeight),
                shape = NexusButtonShape
            ) {
                Text("Check payment status", fontSize = 13.sp)
            }
            TextButton(shape = NexusButtonShape, onClick = onManualProof, enabled = !busy) {
                Text("Submit payment proof instead", fontSize = 12.sp)
            }
        }
    }
}

@Composable
private fun SandboxCardPaymentForm(
    payment: Payment,
    busy: Boolean,
    pendingAction: Boolean,
    onPay: () -> Unit,
    onManualProof: () -> Unit,
) {
    // Prototype inputs stay in memory; the action sends no card details.
    var cardholder by remember { mutableStateOf("Nexus Test Customer") }
    var cardNumber by remember { mutableStateOf("4000 0000 0000 0002") }
    var expiry by remember { mutableStateOf("12/30") }
    var cvc by remember { mutableStateOf("123") }
    var submitted by remember { mutableStateOf(false) }
    val enabled = !busy && !pendingAction
    val nameError = if (cardholder.isBlank()) "Enter the cardholder name." else null
    val numberError = if (cardNumber.filter { it in '0'..'9' } != SANDBOX_CARD_NUMBER)
        "Use the prefilled sandbox card number for this prototype." else null
    val today = Clock.System.now().toLocalDateTime(TimeZone.currentSystemDefault()).date
    val expiryError = when {
        !Regex("^(0[1-9]|1[0-2])/[0-9]{2}$").matches(expiry) -> "Enter a valid expiry date in MM/YY format."
        else -> {
            val month = expiry.take(2).toInt()
            val year = 2000 + expiry.takeLast(2).toInt()
            if (year < today.year || (year == today.year && month < today.monthNumber))
                "Enter a future expiry date." else null
        }
    }
    val cvcError = if (!Regex("^[0-9]{3}$").matches(cvc)) "Enter the 3-digit sandbox security code." else null
    val validationError = validateSandboxCard(cardholder, cardNumber, expiry, cvc, today.year, today.monthNumber)
    Surface(color = Color.White, border = BorderStroke(1.dp, ConversationStyle.Border), shape = NexusCardShape) {
        Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Row(verticalAlignment = Alignment.Top, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Icon(Icons.Outlined.CreditCard, null, Modifier.size(20.dp), tint = ConversationStyle.Navy)
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text("Pay securely", fontSize = 16.sp, fontWeight = FontWeight.SemiBold, color = ConversationStyle.Ink)
                    Text("Xendit sandbox prototype · no real charge will be made", fontSize = 11.sp,
                        lineHeight = 16.sp, color = ConversationStyle.Muted)
                }
                Surface(color = ConversationStyle.Notice, shape = NexusCardShape) {
                    Text("Test mode", Modifier.padding(horizontal = 8.dp, vertical = 4.dp), fontSize = 10.sp, color = ConversationStyle.Navy)
                }
            }
            Text("${payment.currency} ${displayAmount(payment.amount)}", fontSize = 16.sp,
                fontWeight = FontWeight.SemiBold, color = ConversationStyle.Ink)
            OutlinedTextField(cardholder, { cardholder = it.take(100) }, Modifier.fillMaxWidth(),
                label = { Text("Cardholder name") }, enabled = enabled, singleLine = true, shape = NexusButtonShape,
                isError = submitted && nameError != null,
                supportingText = { if (submitted && nameError != null) Text(nameError) })
            OutlinedTextField(cardNumber, {
                cardNumber = formatSandboxCardNumber(it)
            }, Modifier.fillMaxWidth(), label = { Text("Card number") }, enabled = enabled, singleLine = true,
                shape = NexusButtonShape, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                isError = submitted && numberError != null,
                supportingText = { if (submitted && numberError != null) Text(numberError) })
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.Top) {
                OutlinedTextField(expiry, {
                    expiry = formatSandboxExpiry(it)
                }, Modifier.weight(1f), label = { Text("Expiry") }, placeholder = { Text("MM/YY") },
                    enabled = enabled, singleLine = true, shape = NexusButtonShape,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    isError = submitted && expiryError != null,
                    supportingText = { if (submitted && expiryError != null) Text(expiryError) })
                OutlinedTextField(cvc, { cvc = it.filter { char -> char in '0'..'9' }.take(3) }, Modifier.weight(1f),
                    label = { Text("CVC") }, enabled = enabled, singleLine = true, shape = NexusButtonShape,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                    visualTransformation = PasswordVisualTransformation(),
                    isError = submitted && cvcError != null,
                    supportingText = { if (submitted && cvcError != null) Text(cvcError) })
            }
            NexusButton(if (busy) "Processing payment…" else "Pay ${payment.currency} ${displayAmount(payment.amount)}",
                onClick = {
                    submitted = true
                    if (validationError == null) onPay()
                }, enabled = enabled)
            Text("Prototype card: 4000 0000 0000 0002 · any future MM/YY · CVC 123",
                fontSize = 10.sp, lineHeight = 16.sp, color = ConversationStyle.Muted)
            TextButton(shape = NexusButtonShape, onClick = onManualProof, enabled = enabled) {
                Text("Submit payment proof instead", fontSize = 12.sp)
            }
        }
    }
}
