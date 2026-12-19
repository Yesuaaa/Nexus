package com.nexus.app.features.dashboard

import com.nexus.app.features.booked_requests.api.BookedRequestsRepository
import com.nexus.app.features.booking.components.resolveSafeImageUrl
import com.nexus.app.features.conversations.api.ClientCommunicationRepository
import com.nexus.app.features.dashboard.viewmodel.DashboardViewModel
import com.nexus.app.features.dashboard.viewmodel.initials
import com.nexus.app.features.dashboard.viewmodel.toDashboardAction
import com.nexus.app.features.projects.api.ProjectsRepository
import com.nexus.app.features.workflow.api.WorkflowRepository
import com.nexus.app.features.workflow.model.ClientOutstandingAction
import io.ktor.client.HttpClient
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.respond
import io.ktor.client.plugins.contentnegotiation.ContentNegotiation
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.headersOf
import io.ktor.serialization.kotlinx.json.json
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.Job
import kotlinx.coroutines.cancelAndJoin
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import kotlinx.serialization.json.Json
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

@OptIn(ExperimentalCoroutinesApi::class)
class DashboardViewModelTest {
    @BeforeTest
    fun setup() {
        Dispatchers.setMain(UnconfinedTestDispatcher())
    }

    @AfterTest
    fun cleanup() {
        Dispatchers.resetMain()
    }

    private fun createViewModel(
        failActions: () -> Boolean = { false },
        projectsJson: String = """[
            {"id":"proj-1","name":"Website Redesign","status":"IN_PROGRESS","updatedAt":"2026-12-01T00:00:00Z","completedTasks":3,"taskCount":5,"deliverableCount":1},
            {"id":"proj-2","name":"Completed Campaign","status":"COMPLETED","updatedAt":"2026-11-20T00:00:00Z","completedTasks":4,"taskCount":4,"deliverableCount":0}
        ]""",
        calendarJson: String = """[
            {"id":"evt-1","type":"consultation","title":"Kickoff Call","context":"Web","startsAt":"2099-01-15T06:00:00Z","href":"/messages?request=req-1"}
        ]""",
        requestsJson: String = """{
            "requests":[{"id":"req-1","title":"Brand Audit","status":"SUBMITTED","createdAt":"2026-12-02T08:00:00Z","service":{"id":"svc-1","name":"Branding"}}],
            "total":1,"page":1,"pageSize":10,
            "summary":{"total":1,"pending":1,"inProgress":0,"completed":0,"cancelled":0}
        }""",
        actionsJson: String = """{
            "actions":[
                {"id":"quotation:q-1","requestId":"req-1","reference":"SR-101","service":"Branding","title":"Review your quotation","reason":"Accept or request revisions."},
                {"id":"deliverable:wf-1","requestId":"req-2","service":"Website Redesign","title":"Review your deliverable","reason":"Homepage mockup","destination":"/projects/proj-1/deliverables/ms-1"}
            ],
            "total":2,"page":1,"pageSize":10
        }""",
        conversationsJson: String = """{
            "conversations":[
                {"id":"conv-active","title":"Branding","unreadCount":120,"acceptedDepartment":{"name":"Creative","head":{"fullName":"Maria Clara"}},"lastMessage":{"id":"m-1","body":"Draft attached","createdAt":"2026-12-03T01:00:00Z"}},
                {"id":"conv-deleted","title":"SEO","unreadCount":1,"lastMessage":{"id":"m-2","body":null,"deletedAt":"2026-12-03T02:00:00Z","createdAt":"2026-12-03T02:00:00Z"}}
            ]
        }""",
        projectConversationsJson: String = """{
            "conversations":[
                {"id":"proj-1","name":"Website Redesign","unreadCount":2,"participants":[{"id":"u-1","fullName":"Alex Rivera"},{"id":"u-2","fullName":"Jamie Tan"}],"lastMessage":{"id":"pm-1","body":null,"deliverable":{"id":"milestone-1","title":"Homepage mockup","fileName":"mockup.pdf"},"createdAt":"2026-12-03T03:00:00Z"}},
                {"id":"proj-2","name":"Completed Campaign","unreadCount":0,"participants":[],"lastMessage":{"id":"pm-del","body":"Removed","deletedAt":"2026-12-03T04:00:00Z","createdAt":"2026-12-03T04:00:00Z"}}
            ]
        }""",
    ): Pair<DashboardViewModel, HttpClient> {
        val jsonHeaders = headersOf(HttpHeaders.ContentType, ContentType.Application.Json.toString())
        val client = HttpClient(MockEngine { request ->
            when (request.url.encodedPath) {
                "/api/projects" -> respond(projectsJson, HttpStatusCode.OK, jsonHeaders)
                "/api/projects/calendar" -> respond(calendarJson, HttpStatusCode.OK, jsonHeaders)
                "/api/client/service-requests" -> respond(requestsJson, HttpStatusCode.OK, jsonHeaders)
                "/api/request-workflows/outstanding-actions" ->
                    if (failActions()) respond("""{"error":"Unavailable"}""", HttpStatusCode.ServiceUnavailable, jsonHeaders)
                    else respond(actionsJson, HttpStatusCode.OK, jsonHeaders)
                "/api/request-conversations" -> respond(conversationsJson, HttpStatusCode.OK, jsonHeaders)
                "/api/project-conversations" -> respond(projectConversationsJson, HttpStatusCode.OK, jsonHeaders)
                else -> respond("""{"error":"Not found"}""", HttpStatusCode.NotFound, jsonHeaders)
            }
        }) {
            install(ContentNegotiation) { json(Json { ignoreUnknownKeys = true }) }
        }
        val vm = DashboardViewModel(
            projects = ProjectsRepository(client),
            requests = BookedRequestsRepository(client),
            communication = ClientCommunicationRepository(client),
            workflows = WorkflowRepository(client),
        )
        return vm to client
    }

    @Test
    fun loadAggregatesActiveProjectsOutstandingActionsTeamInitialsAndFiltersDeletedMessages() = runTest {
        val (vm, client) = createViewModel()
        try {
            vm.load()
            val state = vm.state.first { !it.loading && it.loaded }
            assertTrue(state.loaded)
            assertFalse(state.loading)
            assertTrue(state.errors.isEmpty())

            assertEquals(listOf("proj-1"), state.activeProjects.map { it.id })
            assertEquals(2, state.actionCount)
            assertEquals(2, state.actions.size)
            assertEquals("Review quotation", state.actions[0].action)
            assertEquals("req-1", state.actions[0].workflowId)
            assertTrue(state.actions[0].documents)
            assertEquals("Open deliverable", state.actions[1].action)
            assertEquals("proj-1", state.actions[1].projectId)

            assertEquals(listOf("AR", "JT"), state.teams["proj-1"])
            // Deleted messages from both request and project conversations are omitted
            assertEquals(setOf("conv-active", "proj-1"), state.messages.map { it.id }.toSet())
            val projectMsg = state.messages.first { it.project }
            assertEquals("Shared a deliverable", projectMsg.preview)
        } finally {
            vm.viewModelScope.coroutineContext[Job]?.cancelAndJoin()
            client.close()
        }
    }

    @Test
    fun partialFailureIsolatesBrokenSectionAndRecoversOnRetry() = runTest {
        var fail = true
        val (vm, client) = createViewModel(failActions = { fail })
        try {
            vm.load()
            val firstState = vm.state.first { !it.loading && it.loaded }
            assertEquals(setOf("actions"), firstState.errors)
            assertEquals(1, firstState.activeProjects.size)
            assertEquals(1, firstState.requests.total)

            fail = false
            vm.load()
            val recovered = vm.state.first { !it.loading && it.errors.isEmpty() }
            assertTrue(recovered.errors.isEmpty())
            assertEquals(2, recovered.actionCount)
        } finally {
            vm.viewModelScope.coroutineContext[Job]?.cancelAndJoin()
            client.close()
        }
    }

    @Test
    fun actionMappingCoversAllSixBackendKindsAndRejectsMalformedDestinations() {
        val info = toDashboardAction(ClientOutstandingAction(id = "info:req-9", requestId = "req-9", service = "SEO", reason = "Brand assets"))
        assertEquals("Review request", info.action)
        assertEquals("req-9", info.requestId)
        assertNull(info.workflowId)

        val agreement = toDashboardAction(ClientOutstandingAction(id = "agreement:ag-1", requestId = "req-10", service = "Web"))
        assertEquals("Sign agreement", agreement.action)
        assertEquals("req-10", agreement.workflowId)
        assertTrue(agreement.documents)

        val payment = toDashboardAction(ClientOutstandingAction(id = "payment:pay-1", requestId = "req-11", service = "Ads"))
        assertEquals("Complete payment", payment.action)
        assertTrue(payment.documents)

        val requirement = toDashboardAction(ClientOutstandingAction(id = "requirement:r-1", requestId = "req-12", service = "Design"))
        assertEquals("Provide details", requirement.action)
        assertFalse(requirement.documents)

        val unsafeDeliverable = toDashboardAction(
            ClientOutstandingAction(id = "deliverable:wf-9", requestId = "req-13", destination = "/projects/..%2Fadmin/deliverables/m-1")
        )
        assertNull(unsafeDeliverable.projectId)
    }

    @Test
    fun initialsAndSafeImageUrlHandleEdgeAndUntrustedInputs() {
        assertEquals("MC", initials("  maria   clara  santos "))
        assertEquals("A", initials("Alex"))
        assertEquals("", initials("   "))

        assertEquals("http://localhost:3001/uploads/service.webp", resolveSafeImageUrl("/uploads/service.webp") { "http://localhost:3001" })
        assertEquals("https://cdn.converyn.example/banner.jpg", resolveSafeImageUrl("https://cdn.converyn.example/banner.jpg"))
        assertNull(resolveSafeImageUrl("//evil.example.com/spoof.png"))
        assertNull(resolveSafeImageUrl("file:///etc/passwd"))
        assertNull(resolveSafeImageUrl("content://media/external/images/1"))
        assertNull(resolveSafeImageUrl("javascript:alert(1)"))
        assertNull(resolveSafeImageUrl("   "))
        assertNull(resolveSafeImageUrl(null))
    }
}
