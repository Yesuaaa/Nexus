package com.nexus.app.features.projects

import com.nexus.app.features.projects.api.ProjectsRepository
import com.nexus.app.features.projects.viewmodel.ClientProjectsViewModel
import io.ktor.client.HttpClient
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.respond
import io.ktor.client.plugins.contentnegotiation.ContentNegotiation
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.headersOf
import io.ktor.serialization.kotlinx.json.json
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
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
import kotlin.test.assertNull
import kotlin.test.assertTrue

@OptIn(ExperimentalCoroutinesApi::class)
class ClientProjectsViewModelTest {
    @BeforeTest
    fun setup() {
        Dispatchers.setMain(UnconfinedTestDispatcher())
    }

    @AfterTest
    fun cleanup() {
        Dispatchers.resetMain()
    }

    private fun buildProjectsJson(count: Int): String =
        (1..count).joinToString(prefix = "[", postfix = "]") { idx ->
            val status = when {
                idx % 3 == 0 -> "COMPLETED"
                idx % 2 == 0 -> "ON_HOLD"
                else -> "IN_PROGRESS"
            }
            val deliverables = if (idx <= 2) idx else 0
            val day = idx.toString().padStart(2, '0')
            val ref = idx.toString().padStart(3, '0')
            """{
                "id":"proj-$idx",
                "name":"Project $idx",
                "status":"$status",
                "updatedAt":"2026-11-${day}T10:00:00Z",
                "completedTasks":1,
                "taskCount":4,
                "deliverableCount":$deliverables,
                "request":{"id":"req-$idx","referenceNumber":"SR-$ref","service":{"name":"${if (idx == 1) "SEO Audit" else "Web Build"}"}}
            }"""
        }

    @Test
    fun filtersSearchSortingAndPaginationResetStayConsistent() = runTest {
        val jsonHeaders = headersOf(HttpHeaders.ContentType, ContentType.Application.Json.toString())
        val client = HttpClient(MockEngine {
            respond(buildProjectsJson(12), HttpStatusCode.OK, jsonHeaders)
        }) {
            install(ContentNegotiation) { json(Json { ignoreUnknownKeys = true }) }
        }
        try {
            val vm = ClientProjectsViewModel(ProjectsRepository(client))
            val initial = vm.state.first { !it.loading }
            assertEquals(8, initial.activeCount)
            assertEquals(4, initial.completedCount)
            assertEquals(3, initial.deliverableCount)
            assertEquals(2, initial.totalPages)
            assertEquals(10, initial.paginatedProjects.size)
            assertEquals("proj-12", initial.paginatedProjects.first().id)

            vm.onPageChange(2)
            assertEquals(2, vm.state.value.currentPage)
            assertEquals(11, vm.state.value.fromItem)
            assertEquals(12, vm.state.value.toItem)

            // Changing filter resets page to 1
            vm.onFilterChange("SHARED")
            assertEquals(1, vm.state.value.currentPage)
            assertEquals(listOf("proj-2", "proj-1"), vm.state.value.visibleProjects.map { it.id })

            vm.onSortChange("OLDEST")
            assertEquals(listOf("proj-1", "proj-2"), vm.state.value.visibleProjects.map { it.id })

            vm.onFilterChange("ALL")
            vm.onQueryChange("  sr-001 ")
            assertEquals(listOf("proj-1"), vm.state.value.visibleProjects.map { it.id })
        } finally {
            client.close()
        }
    }

    @Test
    fun loadErrorSurfacesAndRetryRecovers() = runTest {
        var shouldFail = true
        val jsonHeaders = headersOf(HttpHeaders.ContentType, ContentType.Application.Json.toString())
        val client = HttpClient(MockEngine {
            if (shouldFail) respond("""{"error":"Database offline"}""", HttpStatusCode.ServiceUnavailable, jsonHeaders)
            else respond(buildProjectsJson(1), HttpStatusCode.OK, jsonHeaders)
        }) {
            install(ContentNegotiation) { json(Json { ignoreUnknownKeys = true }) }
        }
        try {
            val vm = ClientProjectsViewModel(ProjectsRepository(client))
            val failed = vm.state.first { !it.loading }
            assertTrue(failed.error?.contains("Database offline") == true)

            shouldFail = false
            vm.load()
            val recovered = vm.state.first { !it.loading && it.error == null }
            assertNull(recovered.error)
            assertEquals(1, recovered.rawProjects.size)
        } finally {
            client.close()
        }
    }
}
