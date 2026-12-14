package com.nexus.app.navigation

import com.nexus.app.core.theme.NexusButtonShape
import androidx.compose.animation.EnterTransition
import androidx.compose.animation.ExitTransition
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.material3.TopAppBarState
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import com.nexus.app.features.conversations.viewmodel.ConversationsViewModel
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.runtime.CompositionLocalProvider
import com.nexus.app.core.components.LocalNexusBottomPadding
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Button
import androidx.compose.material3.Text
import androidx.compose.material3.Scaffold
import androidx.compose.material3.ScaffoldDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.navigation.NavType
import androidx.navigation.navArgument
import androidx.navigation.NavController
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import com.nexus.app.core.components.LocalNexusToast
import com.nexus.app.core.components.NexusBottomBar
import com.nexus.app.core.components.NexusTopAppBar
import com.nexus.app.core.components.ToastKind
import com.nexus.app.core.session.SessionManager
import com.nexus.app.core.theme.NexusColors
import com.nexus.app.features.auth.api.AuthRepository
import com.nexus.app.features.auth.api.SessionRestoration
import com.nexus.app.features.auth.components.ConverynSplashScreen
import com.nexus.app.features.auth.screens.LandingScreen
import com.nexus.app.features.auth.screens.LegalScreen
import com.nexus.app.features.auth.model.LegalDocumentKind
import com.nexus.app.features.auth.screens.LoginScreen
import com.nexus.app.features.auth.screens.RegisterScreen
import com.nexus.app.features.booked_requests.screens.BookedRequestsScreen
import com.nexus.app.features.booking.model.BookingDraftStore
import com.nexus.app.features.dashboard.screens.DashboardScreen
import com.nexus.app.features.help.screens.HelpScreen
import com.nexus.app.features.profile.screens.ProfileScreen
import com.nexus.app.features.services.screens.ServicesScreen
import kotlinx.coroutines.launch
import kotlinx.coroutines.awaitCancellation
import org.koin.compose.koinInject
import org.koin.core.parameter.parametersOf

import com.nexus.app.features.conversations.screens.*
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import org.koin.compose.viewmodel.koinViewModel
import com.nexus.app.features.notifications.viewmodel.NotificationsViewModel
import com.nexus.app.features.notifications.model.routingKey

import com.nexus.app.features.projects.screens.*

object Routes {
    const val BILLING_LOGS = "billing_logs?invoice={invoice}&reconcile={reconcile}"
    const val BILLING_LOGS_BASE = "billing_logs"
    const val CHECKING = "checking"
    const val LANDING = "landing"
    const val LOGIN = "login"
    const val REGISTER = "register"
    const val PRIVACY_POLICY = "privacy_policy"
    const val TERMS_OF_USE = "terms_of_use"
    const val DASHBOARD = "dashboard"
    const val SERVICES = "services"
    const val BOOK_SERVICE = "services/book/{serviceId}"
    const val BOOKED_REQUESTS = "booked_requests"
    const val CALENDAR = "calendar"
    const val PROJECTS = "projects"
    const val PROJECT_DETAILS = "projects/{projectId}/details"
    const val PROJECT_OVERVIEW = "projects/{projectId}/overview?tab={tab}"
    const val PROJECT_BRIEF = "projects/{projectId}/brief"
    const val PROJECT_REQUEST = "projects/{projectId}/request"
    const val PROJECT_CHAT = "projects/{projectId}/chat"
    const val NOTIFICATIONS = "notifications"
    const val MESSAGES = "messages"
    const val CHAT = "chat/{conversationId}"
    const val WORKFLOW = "workflow/{requestId}?conversationId={conversationId}&documents={documents}&reconcile={reconcile}"
    const val PROFILE = "profile"
    const val SETTINGS = "settings"
    const val HELP = "help"
    const val REQUEST_DETAIL = "request/{requestId}"

    val publicRoutes = setOf(LANDING, LOGIN, REGISTER, PRIVACY_POLICY, TERMS_OF_USE)

    val main = setOf(BILLING_LOGS, NOTIFICATIONS, MESSAGES, CHAT, WORKFLOW, DASHBOARD, SERVICES, BOOK_SERVICE, BOOKED_REQUESTS, PROFILE, SETTINGS, HELP, REQUEST_DETAIL, CALENDAR, PROJECTS, PROJECT_DETAILS, PROJECT_OVERVIEW, PROJECT_BRIEF, PROJECT_REQUEST, PROJECT_CHAT)
}

private fun BottomTab.route() = when (this) {
    BottomTab.DASHBOARD -> Routes.DASHBOARD
    BottomTab.SERVICES -> Routes.SERVICES
    BottomTab.CALENDAR -> Routes.CALENDAR
    BottomTab.BOOKED_REQUESTS -> Routes.BOOKED_REQUESTS
    BottomTab.PROJECTS -> Routes.PROJECTS
}

private fun routeToTab(route: String?): BottomTab? = when (route) {
    Routes.DASHBOARD -> BottomTab.DASHBOARD
    Routes.SERVICES, Routes.BOOK_SERVICE -> BottomTab.SERVICES
    Routes.CALENDAR -> BottomTab.CALENDAR
    Routes.BOOKED_REQUESTS, Routes.REQUEST_DETAIL -> BottomTab.BOOKED_REQUESTS
    Routes.PROJECTS, Routes.PROJECT_DETAILS, Routes.PROJECT_OVERVIEW, Routes.PROJECT_BRIEF, Routes.PROJECT_REQUEST, Routes.PROJECT_CHAT -> BottomTab.PROJECTS
    else -> null
}

/** Session boundaries discard active entries and every independently saved tab stack. */
internal fun NavController.resetTo(route: String) {
    if (route == Routes.LOGIN || route == Routes.DASHBOARD) {
        Routes.main.forEach { clearBackStack(it) }
    }
    navigate(route) {
        popUpTo(graph.id) { inclusive = true }
        launchSingleTop = true
    }
}

internal fun NavController.switchTab(route: String) {
    navigate(route) {
        popUpTo(Routes.DASHBOARD) { saveState = true }
        launchSingleTop = true
        restoreState = true
    }
}

/** A transient connection error keeps the existing account's destinations underneath Retry. */
internal fun NavController.restoreAuthenticatedDestination() {
    if (currentBackStackEntry?.destination?.route in Routes.main) return
    if (previousBackStackEntry?.destination?.route in Routes.main) {
        popBackStack()
    } else {
        resetTo(Routes.DASHBOARD)
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AppNavHost(modifier: Modifier = Modifier) {
    val authRepository = koinInject<AuthRepository>()
    val session = koinInject<SessionManager>()
    val navController = rememberNavController()
    val coroutineScope = rememberCoroutineScope()
    val toast = LocalNexusToast.current

    val sessionState by session.state.collectAsState()
    val notificationViewModel: NotificationsViewModel = koinViewModel(key = "notifications-${sessionState.generation}")
    val notificationState by notificationViewModel.state.collectAsState()
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    val conversationsViewModel: ConversationsViewModel = koinViewModel(key = "header-conversations-${sessionState.generation}")
    val conversationsState by conversationsViewModel.state.collectAsState()
    val user = sessionState.user
    val draftStore = user?.let { account ->
        key(account.id, sessionState.generation) {
            koinInject<BookingDraftStore>(parameters = remember { parametersOf(account.id) })
        }
    }
    LaunchedEffect(user?.id, sessionState.generation, lifecycle) {
        notificationViewModel.reset()
        if (user != null) lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            while (isActive) { notificationViewModel.refresh(); conversationsViewModel.refresh(); delay(30_000) }
        }
    }
    val notice = sessionState.notice
    val pendingLink by DeepLinks.pending.collectAsState()
    var restorationAttempt by rememberSaveable { mutableStateOf(0) }
    var restorationError by remember { mutableStateOf<String?>(null) }
    var splashCompleted by rememberSaveable { mutableStateOf(false) }
    var pendingRestoration by remember { mutableStateOf<SessionRestoration?>(null) }
    var loggingOut by rememberSaveable { mutableStateOf(false) }
    var editingAccount by remember { mutableStateOf(false) }
    var accountMenuOpen by remember { mutableStateOf(false) }
    var lastTab by remember { mutableStateOf(BottomTab.DASHBOARD) }

    val backStackEntry by navController.currentBackStackEntryAsState()
    val route = backStackEntry?.destination?.route
    var profileOriginEntry by rememberSaveable(user?.id, sessionState.generation) { mutableStateOf<String?>(null) }
    val appBarState = remember(route) { TopAppBarState(-Float.MAX_VALUE, 0f, 0f) }
    val appBarScroll = TopAppBarDefaults.pinnedScrollBehavior(appBarState)
    LaunchedEffect(route) {
        if (user != null && route in Routes.main) conversationsViewModel.refresh()
    }
    routeToTab(route)?.let { lastTab = it }

    // Revalidate on every resume and explicit retry. Cancellation never discards credentials.
    LaunchedEffect(restorationAttempt, lifecycle) {
        lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            restorationError = null
            pendingRestoration = authRepository.restoreClientSession()
            awaitCancellation()
        }
    }

    // Apply the restoration outcome once the app-open logo animation has finished.
    LaunchedEffect(pendingRestoration, splashCompleted) {
        val result = pendingRestoration ?: return@LaunchedEffect
        if (!splashCompleted) return@LaunchedEffect
        when (result) {
            SessionRestoration.SignedOut -> {
                if (session.state.value.signedOut && route !in Routes.publicRoutes) {
                    navController.resetTo(if (route == Routes.CHECKING) Routes.LANDING else Routes.LOGIN)
                }
            }
            is SessionRestoration.VerifiedClient, is SessionRestoration.CachedOfflineClient -> {
                if (session.state.value.user != null) navController.restoreAuthenticatedDestination()
            }
            is SessionRestoration.TemporarilyUnavailable -> {
                restorationError = "Can't restore your session right now. Check your connection and retry."
                navController.navigate(Routes.CHECKING) { launchSingleTop = true }
            }
        }
    }

    // Deep links: defer across authentication until the user is signed in, then route cleanly.
    LaunchedEffect(pendingLink, user, route) {
        val link = pendingLink ?: return@LaunchedEffect
        if (user == null || route !in Routes.main) return@LaunchedEffect
        val target = DeepLinks.parse(link)
        DeepLinks.consume()
        when (target) {
            is DeepLinkTarget.Tab -> if (target.route != route) navController.switchTab(target.route)
            is DeepLinkTarget.HeaderRoute -> {
                val dest = if (target.route == Routes.BILLING_LOGS) Routes.BILLING_LOGS_BASE else target.route
                navController.navigate(dest) { launchSingleTop = true }
            }
            is DeepLinkTarget.InvoiceReturn -> {
                navController.navigate("${Routes.BILLING_LOGS_BASE}?invoice=${target.invoiceId}&reconcile=true") {
                    launchSingleTop = true
                }
            }
            is DeepLinkTarget.InvoiceDetail -> {
                navController.navigate("${Routes.BILLING_LOGS_BASE}?invoice=${target.invoiceId}&reconcile=false") {
                    launchSingleTop = true
                }
            }
            is DeepLinkTarget.WorkflowReturn -> {
                navController.navigate("workflow/${target.requestId}?documents=true&reconcile=true") {
                    launchSingleTop = true
                }
            }
            is DeepLinkTarget.WorkflowDetail -> {
                navController.navigate("workflow/${target.requestId}?documents=false&reconcile=false") {
                    launchSingleTop = true
                }
            }
            is DeepLinkTarget.ProjectDetail -> {
                val tab = if (target.milestoneId != null) "DELIVERABLES" else "OVERVIEW"
                navController.navigate("projects/${target.projectId}/overview?tab=$tab") {
                    launchSingleTop = true
                }
            }
            is DeepLinkTarget.RequestChat -> {
                navController.navigate("chat/${target.conversationId}") { launchSingleTop = true }
            }
            is DeepLinkTarget.ProjectChat -> {
                navController.navigate("projects/${target.projectId}/chat") { launchSingleTop = true }
            }
            null -> {
                toast.show(
                    "Link unavailable",
                    "This Converyn link could not be opened.",
                    ToastKind.INFO
                )
            }
        }
    }

    // Durable state also handles expiry while no event collector is present.
    LaunchedEffect(sessionState.signedOut, sessionState.generation, route, splashCompleted) {
        if (splashCompleted && sessionState.signedOut && route !in Routes.publicRoutes) {
            navController.resetTo(if (route == Routes.CHECKING) Routes.LANDING else Routes.LOGIN)
        }
    }

    fun signedIn() {
        if (session.state.value.user != null && !session.state.value.signedOut) {
            navController.resetTo(Routes.DASHBOARD)
        }
    }

    fun logout() {
        if (loggingOut) return
        loggingOut = true
        coroutineScope.launch {
            try {
                val result = authRepository.logout()
                if (session.state.value.signedOut) toast.show(
                    if (result.isSuccess) "Signed out" else "Signed out on this device",
                    if (result.isSuccess) "You can sign in again at any time." else "Server sign-out could not be confirmed.",
                    if (result.isSuccess) ToastKind.SUCCESS else ToastKind.INFO
                )
            } finally {
                loggingOut = false
            }
        }
    }

    fun closeHeaderPage() {
        if (!navController.popBackStack()) navController.switchTab(lastTab.route())
    }

    fun toggleHeaderPage(target: String) {
        if (route == target) closeHeaderPage()
        else navController.navigate(target) { launchSingleTop = true }
    }

    var accountTitle by remember(route) {
        mutableStateOf(if (route == Routes.SETTINGS) "Settings" else "Profile")
    }
    val pageTitle = when (route) {
        Routes.BILLING_LOGS -> "Billing Logs"
        Routes.DASHBOARD -> "Dashboard"
        Routes.SERVICES, Routes.BOOK_SERVICE -> "Services"
        Routes.BOOKED_REQUESTS -> "Booked Requests"
        Routes.CALENDAR -> "Calendar"
        Routes.PROJECTS -> "My Projects"
        Routes.PROJECT_DETAILS -> "Project details"
        Routes.PROJECT_OVERVIEW -> "Project overview"
        Routes.PROJECT_BRIEF -> "Edit project brief"
        Routes.PROJECT_REQUEST -> "Project change"
        Routes.PROJECT_CHAT -> "Project chat"
        Routes.REQUEST_DETAIL -> "Request details"
        Routes.NOTIFICATIONS -> "Notifications"
        Routes.MESSAGES -> "Messages"
        Routes.CHAT -> "Chat"
        Routes.WORKFLOW -> "Message details"
        Routes.HELP -> "Help & Support"
        Routes.PROFILE, Routes.SETTINGS -> accountTitle
        else -> ""
    }
    val showBars = user != null && !sessionState.signedOut && route in Routes.main

    val showBottomBar = showBars && !editingAccount && route !in setOf(Routes.CHAT, Routes.WORKFLOW, Routes.PROJECT_CHAT)
    val showFloatingBar = showBottomBar
    val isClientTabRoot = BottomTab.entries.any { it.route() == route }
    val usesDashboardHeader = isClientTabRoot || route in setOf(
        Routes.BILLING_LOGS, Routes.MESSAGES, Routes.HELP,
        Routes.PROJECT_DETAILS, Routes.PROJECT_OVERVIEW,
    )
    val activeTab = if (accountMenuOpen) null else routeToTab(route)
    val selectTab: (BottomTab) -> Unit = { tab ->
        if (!loggingOut) {
            navController.navigate(tab.route()) {
                popUpTo(Routes.DASHBOARD)
                launchSingleTop = true
            }
        }
    }
    var floatingBarHeightPx by remember { mutableStateOf(0) }
    val density = LocalDensity.current
    val navigationInset = WindowInsets.navigationBars.asPaddingValues().calculateBottomPadding()
    // Scaffold already reserves the system inset; only clear the floating bar itself.
    val floatingBarPadding = if (showFloatingBar) {
        (with(density) { floatingBarHeightPx.toDp() } - navigationInset).coerceAtLeast(0.dp)
    } else 0.dp
    CompositionLocalProvider(LocalNexusBottomPadding provides floatingBarPadding) {
    Box(modifier.fillMaxSize()) {
    Scaffold(
        topBar = {
            if (showBars && route !in setOf(Routes.CHAT, Routes.PROJECT_CHAT)) {
                NexusTopAppBar(
                    title = pageTitle,
                    onNotificationClick = { toggleHeaderPage(Routes.NOTIFICATIONS) },
                    onChatClick = { toggleHeaderPage(Routes.MESSAGES) },
                    onProfileClick = {
                        if (route !in setOf(Routes.PROFILE, Routes.SETTINGS)) {
                            profileOriginEntry = backStackEntry?.id
                            navController.navigate(Routes.PROFILE) { launchSingleTop = true }
                        }
                    },
                    onSettingsClick = { if (route != Routes.SETTINGS) navController.navigate(Routes.SETTINGS) { launchSingleTop = true } },
                    onBillingLogsClick = { if (route != Routes.BILLING_LOGS) navController.navigate(Routes.BILLING_LOGS_BASE) { launchSingleTop = true } },
                    onHelpClick = { if (route != Routes.HELP) navController.navigate(Routes.HELP) { launchSingleTop = true } },
                    onLogoutClick = { logout() },
                    accountName = user.fullName?.takeIf { it.isNotBlank() } ?: "Your account",
                    accountEmail = user.email,
                    accountPageOpen = route in setOf(Routes.PROFILE, Routes.SETTINGS, Routes.BILLING_LOGS),
                    onCloseAccountPage = {
                        if (route == Routes.BILLING_LOGS) {
                            closeHeaderPage()
                        } else if (route == Routes.PROFILE && accountTitle == "Profile" &&
                            profileOriginEntry != null && navController.previousBackStackEntry?.id == profileOriginEntry) {
                            profileOriginEntry = null
                            closeHeaderPage()
                        }
                    },
                    scrolled = appBarState.contentOffset < -1f,
                    chatUnread = conversationsState.page.unreadCount,
                    onAccountMenuChange = { accountMenuOpen = it },
                    notificationUnread = notificationState.feed.notifications.filter { it.readAt == null }.map { it.routingKey }.distinct().size,
                    accountActionsEnabled = !loggingOut,
                    dashboardHeader = usesDashboardHeader,
                )
            }
        },
        // Public auth screens paint edge to edge and handle safe drawing / keyboard insets themselves.
        contentWindowInsets = if (route in Routes.publicRoutes) WindowInsets(0, 0, 0, 0) else ScaffoldDefaults.contentWindowInsets,
        containerColor = if (usesDashboardHeader) com.nexus.app.core.theme.NexusDashboardCanvas else NexusColors.SurfaceLight,
        modifier = Modifier.fillMaxSize().nestedScroll(appBarScroll.nestedScrollConnection)
    ) { paddingValues ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(paddingValues)
                .background(NexusColors.SurfaceLight),
            contentAlignment = Alignment.TopCenter
        ) {
            Column(Modifier.widthIn(max = 1120.dp).fillMaxSize()) {
                if (sessionState.offline && route in Routes.main) {
                    Column(Modifier.padding(horizontal = 16.dp, vertical = 8.dp)) {
                        Text("Offline session. Your identity was previously verified. Connect to refresh your session.", color = NexusColors.TextSecondary)
                        Button(shape = NexusButtonShape, onClick = { restorationAttempt++ }) { Text("Retry connection") }
                    }
                }
                NavHost(
                    navController = navController,
                    modifier = Modifier.weight(1f),
                    startDestination = Routes.CHECKING,
                    enterTransition = { EnterTransition.None },
                    exitTransition = { ExitTransition.None },
                    popEnterTransition = { EnterTransition.None },
                    popExitTransition = { ExitTransition.None }
                ) {
                    composable(Routes.CHECKING) {
                        ConverynSplashScreen(
                            restorationError = restorationError,
                            onRetry = { restorationAttempt++ },
                            skipAnimation = splashCompleted,
                            onAnimationFinished = { splashCompleted = true }
                        )
                    }
                    composable(Routes.LANDING) {
                        LandingScreen(
                            onNavigateToLogin = { navController.navigate(Routes.LOGIN) },
                            onNavigateToRegister = { navController.navigate(Routes.REGISTER) }
                        )
                    }
                    composable(Routes.LOGIN) {
                        LoginScreen(
                            onLoggedIn = {
                                signedIn()
                                toast.show("Signed in", "Welcome back to Converyn.", ToastKind.SUCCESS)
                            },
                            onNavigateToRegister = { navController.navigate(Routes.REGISTER) },
                            onPrivacyPolicy = { navController.navigate(Routes.PRIVACY_POLICY) },
                            onTermsOfUse = { navController.navigate(Routes.TERMS_OF_USE) },
                            sessionNotice = notice
                        )
                    }
                    composable(Routes.REGISTER) {
                        RegisterScreen(
                            onRegistered = {
                                signedIn()
                                toast.show("Account created", "Welcome to your client portal.", ToastKind.SUCCESS)
                            },
                            onNavigateToLogin = {
                                if (!navController.popBackStack(Routes.LOGIN, false)) navController.resetTo(Routes.LOGIN)
                            },
                            onPrivacyPolicy = { navController.navigate(Routes.PRIVACY_POLICY) },
                            onTermsOfUse = { navController.navigate(Routes.TERMS_OF_USE) }
                        )
                    }
                    listOf(
                        Routes.PRIVACY_POLICY to LegalDocumentKind.PRIVACY_POLICY,
                        Routes.TERMS_OF_USE to LegalDocumentKind.TERMS_OF_USE,
                    ).forEach { (legalRoute, kind) ->
                        composable(legalRoute) {
                            LegalScreen(
                                kind = kind,
                                onBack = { navController.popBackStack() },
                                onSignIn = { navController.resetTo(Routes.LOGIN) },
                                onRegister = { navController.resetTo(Routes.REGISTER) },
                            )
                        }
                    }
                    composable(Routes.NOTIFICATIONS) {
                        NotificationsScreen(
                            onRequest = { navController.navigate("workflow/$it") },
                            onProject = { navController.navigate("projects/$it/overview") },
                            viewModel = notificationViewModel,
                            conversationsViewModel = conversationsViewModel,
                        )
                    }
                    composable(Routes.MESSAGES) {
                        MessagesScreen(
                            onConversation = { navController.navigate("chat/$it") },
                            onProjectConversation = { navController.navigate("projects/$it/chat") },
                            currentUserId = user?.id.orEmpty(),
                            viewModel = conversationsViewModel,
                        )
                    }
                    composable(Routes.HELP) {
                        HelpScreen(
                            onOpenMessages = { navController.navigate(Routes.MESSAGES) { launchSingleTop = true } },
                        )
                    }
                    composable(Routes.CHAT) { entry ->
                        val id = entry.arguments?.getString("conversationId") ?: return@composable
                        val selectedBookingId by entry.savedStateHandle.getStateFlow<String?>("selectedBookingId", null).collectAsState()
                        ChatScreen(id, user?.id ?: "", selectedBookingId = selectedBookingId, onBack = { navController.popBackStack() },
                            onDetails = { bookingId -> navController.navigate("workflow/$bookingId?conversationId=$id") },
                            onBooking = { navController.navigate("workflow/$it?conversationId=$id&documents=true") },
                            onOpenProject = { navController.navigate("projects/$it/overview") })
                    }
                    composable(Routes.WORKFLOW, arguments = listOf(navArgument("conversationId") { nullable = true; defaultValue = null }, navArgument("documents") { type = NavType.BoolType; defaultValue = false })) { entry ->
                        val id = entry.arguments?.getString("requestId") ?: return@composable
                        val conversationId = entry.arguments?.getString("conversationId")
                        val chatRoute = "chat/${conversationId ?: id}"
                        var selectedBookingId by remember(id) { mutableStateOf(id) }
                        fun returnToChat(bookingId: String = selectedBookingId) {
                            val chatEntry = runCatching { navController.getBackStackEntry(chatRoute) }.getOrNull()
                            if (chatEntry != null) {
                                chatEntry.savedStateHandle["selectedBookingId"] = bookingId
                                navController.popBackStack(chatRoute, inclusive = false)
                            } else {
                                navController.navigate(chatRoute) {
                                    popUpTo(Routes.WORKFLOW) { inclusive = true }
                                    launchSingleTop = true
                                }
                                navController.currentBackStackEntry?.savedStateHandle?.set("selectedBookingId", bookingId)
                            }
                        }
                        com.nexus.app.features.workflow.screens.WorkflowScreen(
                            id,
                            onBack = { returnToChat() },
                            conversationId = conversationId,
                            initialDocuments = entry.arguments?.getBoolean("documents") ?: false,
                            reconcileCheckout = entry.arguments?.getBoolean("reconcile") ?: false,
                            onOpenThread = { returnToChat(it) },
                            onBookingSelected = { bookingId ->
                                selectedBookingId = bookingId
                                navController.previousBackStackEntry?.takeIf { it.destination.route == Routes.CHAT }
                                    ?.savedStateHandle?.set("selectedBookingId", bookingId)
                            }
                        )
                    }
                    composable(Routes.CALENDAR) {
                        CalendarScreen(
                            onBooking = { navController.switchTab(Routes.SERVICES) },
                            onEvent = { event ->
                                val path = event.href.substringBefore('?').substringBefore('#').trimEnd('/')
                                val targetId = if (path == "/messages") {
                                    io.ktor.http.parseQueryString(event.href.substringAfter('?', "").substringBefore('#'))["request"].orEmpty()
                                } else path.substringAfterLast('/')
                                if (targetId.matches(Regex("[A-Za-z0-9_-]{1,80}"))) {
                                    when (event.type) {
                                        "milestone" -> navController.navigate("projects/$targetId/overview")
                                        "meeting" -> navController.navigate("chat/$targetId")
                                        else -> navController.navigate("workflow/$targetId")
                                    }
                                }
                            }
                        )
                    }
                    composable(Routes.PROJECTS) {
                        com.nexus.app.features.projects.screens.ClientProjectsScreen(
                            onNewRequest = { navController.switchTab(Routes.SERVICES) },
                            onOpenProject = { navController.navigate("projects/$it/details") },
                            onProjectChat = { navController.navigate("projects/$it/chat") },
                            viewModel = koinViewModel(key = "client-projects-${sessionState.generation}"),
                        )
                    }
                    composable(Routes.PROJECT_DETAILS) { entry ->
                        val id = entry.arguments?.getString("projectId") ?: return@composable
                        ProjectScreen(id, overview = false,
                            onBack = { navController.popBackStack() },
                            onOpen = { navController.navigate("projects/$id/overview") },
                            onEdit = { navController.navigate("projects/$id/brief") },
                            onRequest = { navController.navigate("projects/$id/request") },
                            onChat = { navController.navigate("projects/$id/chat") })
                    }
                    composable(Routes.PROJECT_OVERVIEW, arguments = listOf(navArgument("tab") { defaultValue = "OVERVIEW" })) { entry ->
                        val id = entry.arguments?.getString("projectId") ?: return@composable
                        ProjectScreen(id, overview = true,
                            onBack = { navController.navigate(Routes.PROJECTS) { popUpTo(Routes.DASHBOARD); launchSingleTop = true } },
                            onOpen = {},
                            onEdit = { navController.navigate("projects/$id/brief") },
                            onRequest = { navController.navigate("projects/$id/request") },
                            onChat = { navController.navigate("projects/$id/chat") },
                            initialTab = entry.arguments?.getString("tab") ?: "OVERVIEW")
                    }
                    composable(Routes.PROJECT_BRIEF) { entry ->
                        val id = entry.arguments?.getString("projectId") ?: return@composable
                        ProjectFormScreen(id, edit = true, onBack = { navController.popBackStack() })
                    }
                    composable(Routes.PROJECT_REQUEST) { entry ->
                        val id = entry.arguments?.getString("projectId") ?: return@composable
                        ProjectFormScreen(id, edit = false, onBack = { navController.popBackStack() })
                    }
                    composable(Routes.PROJECT_CHAT) { entry ->
                        val id = entry.arguments?.getString("projectId") ?: return@composable
                        ProjectChatScreen(id, user?.id.orEmpty(), onBack = { navController.popBackStack() },
                            onDeliverables = { navController.navigate("projects/$id/overview?tab=DELIVERABLES") },
                            onOpenProject = { navController.navigate("projects/$it/overview") })
                    }
                    composable(Routes.DASHBOARD) {
                        DashboardScreen(
                            clientName = user?.fullName.orEmpty(),
                            onRequests = { navController.switchTab(Routes.BOOKED_REQUESTS) },
                            onNewRequest = { navController.switchTab(Routes.SERVICES) },
                            onProjects = { navController.switchTab(Routes.PROJECTS) },
                            onCalendar = { navController.switchTab(Routes.CALENDAR) },
                            onInbox = { navController.navigate(Routes.MESSAGES) },
                            onProject = { navController.navigate("projects/$it/overview") },
                            onDeliverable = { navController.navigate("projects/$it/overview?tab=DELIVERABLES") },
                            onRequest = { navController.navigate("request/$it") },
                            onWorkflow = { id, docs -> navController.navigate("workflow/$id?documents=$docs") },
                            onConversation = { id, project -> navController.navigate(if (project) "projects/$id/chat" else "chat/$id") },
                            onBookService = { navController.navigate("services/book/$it") },
                            viewModel = koinViewModel(key = "dashboard-${sessionState.generation}"),
                        )
                    }
                    composable(Routes.SERVICES) {
                        val drafts = draftStore ?: return@composable
                        ServicesScreen(
                            onBookedRequests = { navController.switchTab(Routes.BOOKED_REQUESTS) },
                            onRequestCreated = { id -> navController.navigate("request/$id") },
                            viewModel = koinViewModel(key = "services-${user?.id}-${sessionState.generation}") { parametersOf(drafts) },
                        )
                    }
                    composable(Routes.BOOK_SERVICE) { entry ->
                        val drafts = draftStore ?: return@composable
                        ServicesScreen(
                            initialServiceId = entry.arguments?.getString("serviceId"),
                            onBookedRequests = { navController.switchTab(Routes.BOOKED_REQUESTS) },
                            onRequestCreated = { id -> navController.navigate("request/$id") },
                            viewModel = koinViewModel(key = "book-service-${user?.id}-${sessionState.generation}") { parametersOf(drafts) },
                        )
                    }
                    composable(Routes.BOOKED_REQUESTS) {
                        BookedRequestsScreen(
                            onNewRequestClick = { navController.switchTab(Routes.SERVICES) },
                            onOpenMessages = { navController.navigate("chat/$it") },
                            viewModel = koinViewModel(key = "booked-requests-${sessionState.generation}"),
                        )
                    }
                    composable(Routes.REQUEST_DETAIL) { entry ->
                        BookedRequestsScreen(
                            onNewRequestClick = { navController.switchTab(Routes.SERVICES) },
                            initialRequestId = entry.arguments?.getString("requestId"),
                            onBackFromDetails = { navController.popBackStack() },
                            onOpenMessages = { navController.navigate("chat/$it") },
                            viewModel = koinViewModel(key = "request-detail-${sessionState.generation}"),
                        )
                    }
                    composable(
                        route = Routes.BILLING_LOGS,
                        arguments = listOf(
                            navArgument("invoice") { type = NavType.StringType; nullable = true; defaultValue = null },
                            navArgument("reconcile") { type = NavType.BoolType; defaultValue = false }
                        )
                    ) { entry ->
                        com.nexus.app.features.billing.screens.BillingLogsScreen(
                            onGoToChats = { navController.navigate("chat/$it") },
                            onPay = { navController.navigate("workflow/$it?documents=true") },
                            initialInvoiceId = entry.arguments?.getString("invoice"),
                            reconcileInvoice = entry.arguments?.getBoolean("reconcile") ?: false,
                        )
                    }
                    composable(Routes.SETTINGS) {
                        user?.let { current -> ProfileScreen(current, initialSettings = true, onEditingChange = { editingAccount = it }, onTitleChange = { accountTitle = it }) }
                    }
                    composable(Routes.PROFILE) {
                        val current = user
                        if (current == null) {
                            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                                CircularProgressIndicator(color = NexusColors.PrimaryBlue)
                            }
                        } else {
                            ProfileScreen(
                                user = current,
                                onTitleChange = { accountTitle = it },
                                onEditingChange = { editingAccount = it }
                            )
                        }
                    }
                }
            }
        }
    }
        if (showFloatingBar) {
            NexusBottomBar(
                currentTab = activeTab,
                modifier = Modifier.align(Alignment.BottomCenter).onSizeChanged { floatingBarHeightPx = it.height },
                onTabSelected = selectTab,
            )
        }
    }
    }

}
