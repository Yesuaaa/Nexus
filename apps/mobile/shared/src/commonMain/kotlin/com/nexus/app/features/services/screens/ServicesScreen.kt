package com.nexus.app.features.services.screens

import com.nexus.app.core.theme.NexusButtonHeight

import com.nexus.app.core.theme.NexusCardShape

import com.nexus.app.core.components.NexusEmptyState
import nexusmobile.shared.generated.resources.Res
import nexusmobile.shared.generated.resources.empty_services_catalog
import nexusmobile.shared.generated.resources.empty_services_search
import nexusmobile.shared.generated.resources.empty_services_category

import com.nexus.app.core.components.LocalNexusBottomPadding
import com.nexus.app.core.components.NexusSearchField
import com.nexus.app.core.components.NexusSkeletonPage
import com.nexus.app.core.components.NexusSkeletonContent
import com.nexus.app.core.components.SkeletonLayout
import com.nexus.app.core.components.NexusCollectionStyle
import com.nexus.app.core.components.NexusDialogButton
import com.nexus.app.core.components.NexusAlertDialog
import com.nexus.app.core.theme.NexusButtonShape
import androidx.compose.foundation.background
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.ArrowBack
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.ReceiptLong
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.nexus.app.core.components.LocalNexusToast
import com.nexus.app.core.components.NexusButton
import com.nexus.app.core.components.NexusButtonVariant
import com.nexus.app.core.theme.NexusColors
import com.nexus.app.features.booking.components.*
import com.nexus.app.features.booking.model.*
import com.nexus.app.features.booking.viewmodel.BookingViewModel
import com.nexus.app.features.services.components.ServiceIcons
import com.nexus.app.features.services.components.ServicesHero
import com.nexus.app.features.services.components.ServiceCardArtwork
import com.nexus.app.features.conversations.components.SpecialistProfileSheet
import org.koin.compose.viewmodel.koinViewModel

private const val SERVICES_PAGE_SIZE = 8

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ServicesScreen(
    onBookedRequests: () -> Unit = {},
    onRequestCreated: (String) -> Unit = {},
    modifier: Modifier = Modifier,
    initialServiceId: String? = null,
    viewModel: BookingViewModel = koinViewModel()
) {
    val state by viewModel.state.collectAsState()
    val toast = LocalNexusToast.current
    var currentPage by rememberSaveable(state.search, state.department) { mutableStateOf(1) }
    var pendingService by remember { mutableStateOf<CatalogService?>(null) }
    var showDrafts by remember { mutableStateOf(false) }
    var specialistSearch by rememberSaveable(state.service?.id) { mutableStateOf("") }
    LaunchedEffect(viewModel) {
        viewModel.toasts.collect { toast.show(it.title, it.message, it.kind) }
    }
    val savedDrafts by viewModel.savedDrafts.collectAsState()
    LaunchedEffect(viewModel) { viewModel.refreshDrafts() }
    val service = state.service
    val currentOnly = service != null && state.receipt == null && savedDrafts.none { it.draft.serviceId == service.id }
    val selectedPackage = service?.packages?.find { it.id == state.draft.packageId }
    val locked = state.submitting || state.pendingSubmission != null
    val selectedPrice = selectedPackage?.price() ?: service?.price().orEmpty()
    val filteredServices = remember(state.services, state.search, state.department) {
        state.services.filter {
            (state.search.isBlank() || it.name.contains(state.search, true) || it.description.contains(state.search, true) ||
                it.departments.any { d -> d.name.contains(state.search, true) }) &&
                (state.department.isBlank() || it.departments.any { d -> d.id == state.department })
        }
    }
    val pageCount = maxOf(1, (filteredServices.size + SERVICES_PAGE_SIZE - 1) / SERVICES_PAGE_SIZE)
    val safePage = currentPage.coerceIn(1, pageCount)
    val pageStart = (safePage - 1) * SERVICES_PAGE_SIZE
    val visibleServices = filteredServices.drop(pageStart).take(SERVICES_PAGE_SIZE)
    val firstVisible = if (filteredServices.isEmpty()) 0 else pageStart + 1
    val lastVisible = minOf(pageStart + SERVICES_PAGE_SIZE, filteredServices.size)

    fun exploreService(target: CatalogService) {
        val hasDraftRequirements = listOf(
            state.draft.goals,
            state.draft.requirements,
            state.draft.expectedTimeline,
            state.draft.additionalDetails,
        ).any { it.isNotBlank() }
        if (service != null && service.id != target.id && hasDraftRequirements) {
            viewModel.closeDetails()
            pendingService = target
        } else {
            viewModel.chooseService(target)
        }
    }
    var openedInitialService by rememberSaveable(initialServiceId) { mutableStateOf(false) }
    LaunchedEffect(initialServiceId, state.loading, state.services) {
        if (!openedInitialService && initialServiceId != null && !state.loading) {
            state.services.find { it.id == initialServiceId }?.let { target ->
                openedInitialService = true
                exploreService(target)
            }
        }
    }
    if (state.loading && state.services.isEmpty()) {
        NexusSkeletonPage(SkeletonLayout.SERVICES, modifier)
        return
    }
    LazyColumn(
        modifier.fillMaxSize().background(NexusCollectionStyle.Background).imePadding(),
        contentPadding = PaddingValues(start = if (state.step in 2..4) 12.dp else 24.dp, end = if (state.step in 2..4) 12.dp else 24.dp,
            top = when {
                state.receipt != null -> 24.dp
                state.step > 1 -> 0.dp
                else -> 20.dp
            }, bottom = 20.dp + LocalNexusBottomPadding.current),
        verticalArrangement = Arrangement.spacedBy(if (state.step in 2..4) 14.dp else 20.dp)
    ) {
        if (state.receipt != null) {
            val receipt = state.receipt!!
            item { PageHeading("Request submitted", "Your project is ready for the department to review.") }
            item { BookingPanel("Your request") {
                InfoLine("Reference", receipt.referenceNumber ?: receipt.id)
                InfoLine("Status", statusLabel(receipt.status))
                InfoLine("Submitted", receipt.createdAt.take(10))
            } }
            item { NexusButton("View request", { onRequestCreated(receipt.id) }) }
            item {
                NexusButton("Start another request", viewModel::newRequest,
                    variant = NexusButtonVariant.OUTLINE)
            }
        } else if (state.step == 1) {
            item { ServicesHero(onBookedRequests, { showDrafts = true }, savedDrafts.size + if (currentOnly) 1 else 0) }
            item { NexusSearchField(state.search, viewModel::search, "Search services") }
            item {
                val departments = state.services.flatMap { it.departments }.distinctBy { it.id }
                val allLabel = if (state.services.isNotEmpty()) "All services (${state.services.size})" else "All services"
                FilterMenu(departments.find { it.id == state.department }?.name ?: allLabel,
                    listOf("" to allLabel) + departments.map { it.id to it.name },
                    modifier = Modifier.width(224.dp), onSelect = viewModel::department)
            }
            state.error?.let { item { RetryNotice(it, viewModel::loadCatalog) } }
            if (!state.loading && state.error == null && filteredServices.isEmpty()) item {
                BookingPanel("No services found") {
                    NexusEmptyState(
                        illustration = when {
                            state.services.isEmpty() -> Res.drawable.empty_services_catalog
                            state.search.isNotBlank() -> Res.drawable.empty_services_search
                            else -> Res.drawable.empty_services_category
                        },
                        description = if (state.services.isEmpty()) "No active services are available yet. Please check again later."
                            else "Try another search or department.",
                    )
                    TextButton(shape = NexusButtonShape, onClick = { viewModel.search(""); viewModel.department(""); viewModel.loadCatalog() }) { Text("Reset and refresh") }
                }
            }
            items(visibleServices.chunked(2), key = { it.first().id }) { row ->
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(20.dp)) {
                    row.forEach { item ->
                        Card(onClick = { viewModel.showDetails(item) }, modifier = Modifier.weight(1f),
                            shape = NexusCardShape,
                            border = BorderStroke(1.dp, Color.White.copy(alpha = .18f)),
                            colors = CardDefaults.cardColors(containerColor = NexusColors.ServiceCardNavy)) {
                            Box(Modifier.fillMaxWidth().height(160.dp)) {
                                ServiceCardArtwork(item, Modifier.matchParentSize())
                                Column(Modifier.fillMaxSize().padding(12.dp)) {
                                    Surface(shape = NexusCardShape,
                                        color = Color.White.copy(alpha = .06f),
                                        border = BorderStroke(1.dp, Color.White.copy(alpha = .65f))) {
                                        Box(Modifier.size(36.dp), contentAlignment = Alignment.Center) {
                                            Icon(ServiceIcons.forService(item.name, item.iconKey), null, Modifier.size(22.dp), tint = Color.White)
                                        }
                                    }
                                    Spacer(Modifier.weight(1f))
                                    Text(item.name, fontSize = 13.sp, lineHeight = 17.sp,
                                        maxLines = 2, overflow = TextOverflow.Ellipsis,
                                        fontWeight = FontWeight.SemiBold, color = Color.White)
                                    Spacer(Modifier.height(10.dp))
                                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                        Text("Request service", Modifier.weight(1f), fontSize = 11.sp, lineHeight = 16.sp,
                                            maxLines = 1, color = Color.White.copy(alpha = .9f))
                                        Surface(shape = CircleShape, color = Color.Transparent,
                                            border = BorderStroke(1.dp, Color.White.copy(alpha = .8f))) {
                                            Box(Modifier.size(24.dp), contentAlignment = Alignment.Center) {
                                                Icon(Icons.Outlined.Add, null, Modifier.size(18.dp), tint = Color.White)
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                    if (row.size == 1) Spacer(Modifier.weight(1f))
                }
            }
            if (!state.loading && state.error == null && filteredServices.isNotEmpty()) {
                item {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(
                            "Showing $firstVisible–$lastVisible of ${filteredServices.size} services",
                            fontSize = 12.sp,
                            color = NexusColors.TextSecondary,
                        )
                        if (pageCount > 1) {
                            Row(
                                Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                TextButton(
                                    shape = NexusButtonShape,
                                    onClick = { currentPage = (safePage - 1).coerceAtLeast(1) },
                                    enabled = safePage > 1,
                                ) { Text("Previous") }
                                Text("$safePage / $pageCount", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = NexusColors.PrimaryBlue)
                                TextButton(
                                    shape = NexusButtonShape,
                                    onClick = { currentPage = (safePage + 1).coerceAtMost(pageCount) },
                                    enabled = safePage < pageCount,
                                ) { Text("Next") }
                            }
                        }
                    }
                }
            }
        } else {
            item {
                TextButton(shape = NexusButtonShape, onClick = { viewModel.goTo(state.step - 1) }, enabled = !locked,
                    contentPadding = PaddingValues(0.dp)) {
                    Icon(Icons.Outlined.ArrowBack, null, Modifier.size(16.dp))
                    Text(if (state.step == 2) " Back to services" else " Back to packages")
                }
            }
            item { ServicesHero(step = state.step) }
            if (state.step == 2 && service != null) {
                if (service.packages.none { it.isActive }) {
                    item { PackageOption("Standard service", service.description, service.price(),
                        emptyList(), state.packageSelected && state.draft.packageId == null) { viewModel.choosePackage(null) } }
                } else {
                    items(service.packages.filter { it.isActive }.sortedBy { it.displayOrder }, key = { it.id }) { pkg ->
                        PackageOption(pkg.name,
                            pkg.description, pkg.price(), pkg.includedFeatures,
                            state.packageSelected && state.draft.packageId == pkg.id, pkg.isRecommended) { viewModel.choosePackage(pkg.id) }
                    }
                }
                if (service.requiresConsultation) item { BookingPanel("Consultation required") {
                    Text(service.consultationNotes ?: "We'll confirm the scope, requirements, and pricing during consultation.",
                        fontSize = 13.sp, color = NexusColors.TextSecondary)
                } }
                item { BookingPanel("Request summary") {
                    RequestSummaryRow("Service", service.name)
                    RequestSummaryRow("Department", service.departments.joinToString(" · ") { it.name }.ifBlank { "Assigned on review" })
                    RequestSummaryRow("Package", if (state.packageSelected) selectedPackage?.name ?: "Standard service" else "Choose a package")
                    selectedPackage?.let { RequestSummaryRow("Deliverables", "${it.includedFeatures.size} included") }
                    PackagePrice(selectedPrice)
                    NexusButton("Continue to requirements  →", { viewModel.goTo(3) }, enabled = state.packageSelected && !locked)
                    Text("Next: Share your project requirements.", fontSize = 11.sp, color = NexusColors.TextSecondary)
                } }
            }
            if (state.step == 3 && service != null) {
                item { RequirementSummary(service, selectedPackage, selectedPrice,
                    state.specialists.find { it.id == state.draft.preferredSpecialistId }?.fullName ?: "Department to assign") }
                item { BookingPanel("Tell us about your project") {
                    Text("Fields marked with an asterisk are required.", fontSize = 12.sp, lineHeight = 18.sp, color = NexusColors.TextSecondary)
                    RequirementField("Project goals", "What do you want to achieve?", state.draft.goals, 2000,
                        state.fieldErrors["goals"], !locked) { viewModel.updateField("goals", it) }
                    RequirementField("Project requirements", "Describe the deliverables, features, or support you need.", state.draft.requirements, 5000,
                        state.fieldErrors["requirements"], !locked) { viewModel.updateField("requirements", it) }
                    RequirementField("Expected timeline", "For example: within six weeks, with a launch in January.", state.draft.expectedTimeline, 300,
                        state.fieldErrors["expectedTimeline"], !locked) { viewModel.updateField("expectedTimeline", it) }
                    RequirementField("Additional details (optional)", "Add any useful context.", state.draft.additionalDetails, 5000,
                        state.fieldErrors["additionalDetails"], !locked, required = false) { viewModel.updateField("additionalDetails", it) }
                } }
                item { BookingPanel("Preferred specialist (optional)") {
                    Text("The department confirms who will work on your request.", fontSize = 12.sp, lineHeight = 18.sp, color = NexusColors.TextSecondary)
                    SpecialistOption("Let the department assign a specialist", "No preference",
                        state.draft.preferredSpecialistId == null, !locked) { viewModel.chooseSpecialist(null) }
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text("Or choose a specialist", fontSize = 12.sp, color = NexusColors.HeaderDarkNavy)
                        Text("${state.specialists.size} specialists", fontSize = 11.sp, color = NexusColors.TextSecondary)
                    }
                    NexusSearchField(specialistSearch, { specialistSearch = it }, "Search by name or role")
                    if (state.specialistsLoading) NexusSkeletonContent(SkeletonLayout.SPECIALISTS)
                    state.specialistError?.let { RetryNotice(it, viewModel::loadSpecialists) }
                    val specialists = state.specialists.filter {
                        specialistSearch.isBlank() || it.fullName.contains(specialistSearch, true) || it.position.orEmpty().contains(specialistSearch, true)
                    }
                    specialists.forEach { specialist ->
                        Surface(shape = NexusCardShape, border = BorderStroke(1.dp,
                            if (state.draft.preferredSpecialistId == specialist.id) NexusColors.PrimaryBlue else NexusColors.Border), color = Color.White) {
                            Row(Modifier.fillMaxWidth().padding(8.dp), verticalAlignment = Alignment.CenterVertically) {
                                RadioButton(state.draft.preferredSpecialistId == specialist.id,
                                    { viewModel.chooseSpecialist(specialist.id) }, enabled = !locked)
                                ServiceImage(specialist.imageUrl, specialist.fullName, Modifier.size(36.dp).clip(CircleShape))
                                Column(Modifier.weight(1f).padding(horizontal = 8.dp)) {
                                    Text(specialist.fullName, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = NexusColors.HeaderDarkNavy)
                                    Text(specialist.position ?: "Specialist", fontSize = 10.sp, color = NexusColors.TextSecondary)
                                }
                                TextButton(onClick = { viewModel.showProfile(specialist.id) }, enabled = !state.profileLoading,
                                    contentPadding = PaddingValues(4.dp), shape = NexusButtonShape) { Text("View profile", fontSize = 10.sp) }
                            }
                        }
                    }
                    if (!state.specialistsLoading && state.specialistError == null && specialists.isEmpty()) {
                        Text(if (specialistSearch.isBlank()) "The department can assign a specialist for you." else "No matching specialists.", fontSize = 12.sp, color = NexusColors.TextSecondary)
                    }
                } }
                item { BookingPanel("What we'll need") {
                    Text("Keep these requirements in mind when describing your project.", fontSize = 12.sp, color = NexusColors.TextSecondary)
                    (service.clientRequirements.ifEmpty { listOf("Project brief", "Brand guidelines", "Preferred timeline") }).forEach {
                        Text("• $it", fontSize = 12.sp, color = NexusColors.HeaderDarkNavy)
                    }
                } }
                item { PackagePrice(selectedPrice) }
                state.error?.let { item { Text(it, color = NexusColors.ErrorRed, fontSize = 13.sp) } }
                if (state.pendingSubmission != null && !state.submitting) item {
                    Text("Your draft is safe. Retry the same submission to confirm its result before making edits.", fontSize = 12.sp, color = NexusColors.TextSecondary)
                }
                item { Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    NexusButton(if (state.pendingSubmission != null) "Retry submission" else "Submit request  →",
                        viewModel::submit, loading = state.submitting)
                    OutlinedButton(onClick = viewModel::saveRequirements,
                        enabled = !locked, shape = NexusButtonShape,
                        border = BorderStroke(1.dp, NexusColors.PrimaryBlue),
                        colors = ButtonDefaults.outlinedButtonColors(contentColor = NexusColors.PrimaryBlue),
                        modifier = Modifier.fillMaxWidth().heightIn(min = NexusButtonHeight)) { Text("Save requirements") }
                    Text("Review your project details and package before submitting.", fontSize = 11.sp, color = NexusColors.TextSecondary)
                } }
            }
        }
    }
    state.details?.let { details ->
        ModalBottomSheet(onDismissRequest = viewModel::closeDetails,
            sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
            containerColor = Color.White) {
            BoxWithConstraints(Modifier.fillMaxWidth()) {
                val sheetMaxHeight = maxHeight * 0.9f
                Column(
                    Modifier.fillMaxWidth().heightIn(max = sheetMaxHeight)
                        .verticalScroll(rememberScrollState()).padding(20.dp),
                    verticalArrangement = Arrangement.spacedBy(16.dp)
                ) {
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                        Text("Service details", modifier = Modifier.weight(1f),
                            fontWeight = FontWeight.SemiBold)
                        IconButton(onClick = viewModel::closeDetails, modifier = Modifier.size(40.dp)) {
                            Icon(Icons.Outlined.Close, "Close service details")
                        }
                    }
                    ServiceCardArtwork(details, Modifier.fillMaxWidth()
                        .height(220.dp.coerceAtMost(sheetMaxHeight * 0.35f)).clip(NexusCardShape),
                        darkened = false, contentDescription = details.imageAltText ?: details.name)
                    PageHeading(details.name, details.description)
                    InfoLine("Pricing", details.price())
                    details.keyBenefits.forEach { benefit ->
                        BookingPanel(benefit.title) {
                            Text(benefit.description, fontSize = 13.sp, color = NexusColors.TextSecondary)
                        }
                    }
                    if (details.clientRequirements.isNotEmpty()) {
                        BookingPanel("What we'll need") {
                            details.clientRequirements.forEach { Text("\u2022 $it", fontSize = 13.sp) }
                        }
                    }
                    BookingContinueButton(onClick = { exploreService(details) },
                        enabled = !locked, modifier = Modifier.fillMaxWidth())
                }
            }
        }
    }

    if (showDrafts) ModalBottomSheet(onDismissRequest = { showDrafts = false }, containerColor = Color.White) {
        Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(20.dp).navigationBarsPadding(), verticalArrangement = Arrangement.spacedBy(16.dp)) {
            PageHeading("Your drafts")
            if (!currentOnly && savedDrafts.isEmpty()) Text("No drafts yet. Choose a service to start a request.", color = NexusColors.TextSecondary)
            if (currentOnly && service != null) BookingPanel(service.name) {
                Text(selectedPackage?.name ?: "Standard service", color = NexusColors.TextSecondary)
                Text(state.draft.goals.ifBlank { "Continue your service request." }, maxLines = 3, overflow = TextOverflow.Ellipsis)
                NexusButton("Continue draft", {
                    showDrafts = false
                    viewModel.goTo(if (!state.packageSelected) 2 else 3)
                })
            }
            savedDrafts.forEach { entry ->
                BookingPanel(entry.serviceName) {
                    Text(entry.packageName, color = NexusColors.TextSecondary)
                    Text(entry.draft.goals.ifBlank { "Continue your service request." }, maxLines = 3, overflow = TextOverflow.Ellipsis)
                    NexusButton("Continue draft", {
                        if (viewModel.resumeDraft(entry)) showDrafts = false
                    }, enabled = !locked)
                }
            }
            TextButton(onClick = { showDrafts = false }, shape = NexusButtonShape) { Text("Close") }
        }
    }

    pendingService?.let { pending ->
        NexusAlertDialog(
            onDismissRequest = { pendingService = null },
            title = { Text("Start with a different service?") },
            text = {
                Text("Changing to ${pending.name} will clear the package, project details, and specialist preference in your current draft.")
            },
            confirmButton = {
                NexusDialogButton(onClick = {
                    viewModel.chooseService(pending)
                    pendingService = null
                }) { Text("Change service") }
            },
            dismissButton = {
                NexusDialogButton(onClick = { pendingService = null }) { Text("Keep current draft") }
            },
        )
    }

    state.profile?.let { profile ->
        SpecialistProfileSheet(
            profile = profile,
            department = profile.department?.name ?: service?.departments?.firstOrNull()?.name.orEmpty(),
            onClose = viewModel::closeProfile,
            loading = state.profileLoading,
            allowSelection = !locked,
            selected = state.draft.preferredSpecialistId == profile.id,
            onChoose = { viewModel.chooseSpecialist(profile.id) },
        )
    }
}

@Composable
private fun PackageOption(name: String, description: String, price: String, features: List<String>,
    selected: Boolean, recommended: Boolean = false, onSelect: () -> Unit) {
    val foreground = if (selected) Color.White else NexusColors.HeaderDarkNavy
    val secondary = if (selected) Color.White.copy(alpha = 0.85f) else NexusColors.TextSecondary
    Card(
        onClick = onSelect,
        modifier = Modifier.fillMaxWidth(),
        shape = NexusCardShape,
        elevation = CardDefaults.cardElevation(defaultElevation = 3.dp),
        colors = CardDefaults.cardColors(
            containerColor = if (selected) NexusColors.PrimaryBlue else Color.White,
            contentColor = foreground
        ),
        border = androidx.compose.foundation.BorderStroke(1.dp,
            if (selected) NexusColors.PrimaryBlue else NexusColors.Border)
    ) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Text(name, Modifier.weight(1f), fontSize = 17.sp, fontWeight = FontWeight.Bold, color = foreground)
                if (recommended) Surface(color = if (selected) Color.White else NexusColors.SurfaceHover, shape = RoundedCornerShape(4.dp)) {
                    Text("Recommended", Modifier.padding(horizontal = 7.dp, vertical = 5.dp), fontSize = 9.sp, color = NexusColors.PrimaryBlue)
                }
            }
            Text(packagePriceLabel(price), fontSize = 27.sp, lineHeight = 32.sp, fontWeight = FontWeight.ExtraBold, color = foreground)
            Text(description, fontSize = 13.sp, lineHeight = 20.sp, color = secondary)
            features.forEach { Text("✓  $it", fontSize = 12.sp, lineHeight = 18.sp, color = secondary) }
            OutlinedButton(
                onClick = onSelect, modifier = Modifier.fillMaxWidth().heightIn(min = NexusButtonHeight),
                shape = NexusButtonShape,
                border = androidx.compose.foundation.BorderStroke(1.dp,
                    if (selected) Color.White.copy(alpha = 0.65f) else NexusColors.Border),
                colors = ButtonDefaults.outlinedButtonColors(
                    containerColor = if (selected) Color.White else NexusColors.PrimaryBlue,
                    contentColor = if (selected) NexusColors.PrimaryBlue else Color.White)
            ) {
                Text(if (selected) "✓  Selected" else "Select $name  →", fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
            }
        }
    }
}

@Composable
private fun SpecialistOption(title: String, description: String, selected: Boolean, enabled: Boolean, onSelect: () -> Unit) {
    Card(onClick = onSelect, enabled = enabled, colors = CardDefaults.cardColors(
        containerColor = if (selected) NexusColors.SurfaceHover else Color.White),
        shape = NexusCardShape,
        border = androidx.compose.foundation.BorderStroke(1.dp, if (selected) NexusColors.PrimaryBlue else NexusColors.Border)) {
        Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
            RadioButton(selected, onClick = onSelect, enabled = enabled)
            Column(Modifier.weight(1f)) {
                Text(title, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                Text(description, fontSize = 12.sp, color = NexusColors.TextSecondary)
            }
        }
    }
}
@Composable
private fun RequirementField(label: String, hint: String, value: String, limit: Int, error: String?,
    enabled: Boolean, required: Boolean = true, onChange: (String) -> Unit) {
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Row { Text(label, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = NexusColors.HeaderDarkNavy)
            if (required) Text(" *", color = NexusColors.ErrorRed, fontSize = 13.sp) }
        Text(hint, fontSize = 11.sp, lineHeight = 16.sp, color = NexusColors.TextSecondary)
        OutlinedTextField(value, onChange, modifier = Modifier.fillMaxWidth().heightIn(min = if (limit == 300) 56.dp else 132.dp), enabled = enabled,
            minLines = if (limit == 300) 2 else 5, maxLines = 8,
            placeholder = { Text(when (label) {
                "Project goals" -> "e.g. Reduce onboarding delays and make the process easier to follow."
                "Project requirements" -> "e.g. A clear project plan, updated reference materials, and a handoff guide."
                "Expected timeline" -> "e.g. Begin in six weeks and complete within two months."
                else -> "Add relevant background, preferences, constraints, or links here."
            }, fontSize = 12.sp, lineHeight = 18.sp, color = NexusColors.TextMuted) },
            isError = error != null, shape = NexusButtonShape,
            textStyle = androidx.compose.ui.text.TextStyle(fontSize = 13.sp, color = NexusColors.HeaderDarkNavy),
            colors = OutlinedTextFieldDefaults.colors(focusedContainerColor = NexusCollectionStyle.Background,
                unfocusedContainerColor = NexusCollectionStyle.Background, disabledContainerColor = NexusCollectionStyle.Background,
                focusedBorderColor = NexusColors.PrimaryBlue, unfocusedBorderColor = Color.Transparent))
        error?.let { Text(it, fontSize = 11.sp, color = NexusColors.ErrorRed) }
        Text("${value.length} / $limit", modifier = Modifier.align(Alignment.End), fontSize = 10.sp, color = NexusColors.TextSecondary)
    }
}

private fun packagePriceLabel(price: String): String = price.replace("PHP ", "₱")
    .replace(Regex("₱([0-9]+)(\\.[0-9]+)?")) { match ->
        val amount = match.groupValues[1].reversed().chunked(3).joinToString(",").reversed()
        "₱" + amount + match.groupValues[2].takeUnless { it == ".00" }.orEmpty()
    }

@Composable
private fun RequestSummaryRow(label: String, value: String, inverse: Boolean = false) {
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.Top) {
        Text(label, Modifier.weight(.8f), fontSize = 11.sp, lineHeight = 17.sp,
            color = if (inverse) Color.White.copy(alpha = .75f) else NexusColors.TextSecondary)
        Text(value, Modifier.weight(1.2f), fontSize = 11.sp, lineHeight = 17.sp, fontWeight = FontWeight.SemiBold,
            textAlign = androidx.compose.ui.text.style.TextAlign.End, color = if (inverse) Color.White else NexusColors.HeaderDarkNavy)
    }
}

@Composable
private fun PackagePrice(price: String) {
    Surface(Modifier.fillMaxWidth(), color = NexusCollectionStyle.Background, shape = NexusCardShape) {
        Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Icon(Icons.Outlined.ReceiptLong, null, Modifier.size(20.dp), tint = NexusColors.PrimaryBlue)
            Column {
                Text("Package price", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = NexusColors.HeaderDarkNavy)
                Text(packagePriceLabel(price), fontSize = 12.sp, color = NexusColors.TextSecondary)
            }
        }
    }
}

@Composable
private fun RequirementSummary(service: CatalogService, pkg: ServicePackage?, price: String, specialist: String) {
    Surface(Modifier.fillMaxWidth(), color = NexusColors.PrimaryBlue, shape = NexusCardShape, shadowElevation = 2.dp) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text("Request summary", color = Color.White.copy(alpha = .8f), fontSize = 10.sp)
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.Top) {
                Text(pkg?.name ?: "Standard service", Modifier.weight(1f), color = Color.White, fontWeight = FontWeight.Bold, fontSize = 21.sp)
                Text(packagePriceLabel(price), Modifier.weight(1f), textAlign = androidx.compose.ui.text.style.TextAlign.End,
                    color = Color.White, fontWeight = FontWeight.Bold, fontSize = 21.sp)
            }
            (pkg?.description ?: service.description).takeIf { it.isNotBlank() }?.let {
                Text(it, color = Color.White.copy(alpha = .9f), fontSize = 12.sp, lineHeight = 18.sp)
            }
            HorizontalDivider(color = Color.White.copy(alpha = .2f))
            RequestSummaryRow("Service", service.name, true)
            RequestSummaryRow("Department", service.departments.joinToString(" · ") { it.name }.ifBlank { "Assigned on review" }, true)
            RequestSummaryRow("Preferred specialist", specialist, true)
        }
    }
}
