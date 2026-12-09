package com.nexus.app.features.profile

import com.nexus.app.core.config.resolveSupportEmail
import com.nexus.app.core.formatting.UserDateTimeFormatter
import com.nexus.app.features.auth.model.AuthLanguage
import com.nexus.app.features.auth.model.authCopyFor
import com.nexus.app.features.booking.model.BookingDraft
import com.nexus.app.features.booking.model.BookingDraftEnvelope
import com.nexus.app.features.booking.model.BookingDraftStore
import com.nexus.app.features.booking.model.SavedBookingDraft
import com.nexus.app.features.profile.api.ProfileRepository
import com.nexus.app.features.profile.model.Preferences
import com.nexus.app.features.projects.model.ClientProject
import com.nexus.app.InMemorySettings
import io.ktor.client.HttpClient
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.respond
import io.ktor.client.plugins.contentnegotiation.ContentNegotiation
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.headersOf
import io.ktor.serialization.kotlinx.json.json
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertTrue

class Phase4WorkspaceAndPlatformTest {
    private val json = Json { ignoreUnknownKeys = true }

    @Test
    fun clientProjectDecodesApprovedNotesAndSafeTeamSummary() {
        val raw = """
            {
              "id": "proj-1",
              "name": "Brand Refresh",
              "status": "IN_PROGRESS",
              "createdAt": "2026-12-01T00:00:00Z",
              "notes": [
                {"id": "n1", "content": "Approved milestone notes", "submittedAt": "2026-12-02T00:00:00Z", "author": {"fullName": "Alex Rivera"}}
              ],
              "team": {
                "memberCount": 4,
                "memberInitials": ["AR", "JL", "MK"],
                "leadInitials": "AR"
              }
            }
        """.trimIndent()
        val project = json.decodeFromString<ClientProject>(raw)
        assertEquals(1, project.notes.size)
        assertEquals("Approved milestone notes", project.notes.single().content)
        assertEquals("Alex Rivera", project.notes.single().author.fullName)
        assertEquals(4, project.team.memberCount)
        assertEquals("AR", project.team.leadInitials)
        assertEquals(listOf("AR", "JL", "MK"), project.team.memberInitials)
    }

    @Test
    fun dateTimeFormatterRespectsPreferencesAndPreservesInvoiceDateOnly() {
        val utcPrefs = Preferences(timeZone = "UTC", dateFormat = "YYYY-MM-DD", timeFormat = "24h")
        val manilaPrefs = Preferences(timeZone = "Asia/Manila", dateFormat = "DD/MM/YYYY", timeFormat = "12h")

        // 2026-12-09T23:30:00Z is Dec 9 in UTC, Dec 10 07:30 AM in Asia/Manila
        assertEquals("2026-12-09", UserDateTimeFormatter.formatDate("2026-12-09T23:30:00Z", utcPrefs))
        assertEquals("23:30", UserDateTimeFormatter.formatTime("2026-12-09T23:30:00Z", utcPrefs))
        assertEquals("10/12/2026", UserDateTimeFormatter.formatDate("2026-12-09T23:30:00Z", manilaPrefs))
        assertEquals("7:30 AM", UserDateTimeFormatter.formatTime("2026-12-09T23:30:00Z", manilaPrefs))

        // Invoice date-only semantics must never shift calendar days across timezones
        assertEquals("2026-12-31", UserDateTimeFormatter.formatDateOnly("2026-12-31T00:00:00.000Z", "YYYY-MM-DD"))
        assertEquals("31/12/2026", UserDateTimeFormatter.formatDateOnly("2026-12-31", "DD/MM/YYYY"))
    }

    @Test
    fun profileAboutAndAppearanceUseSeparateEndpointsAndPayloads() = runTest {
        val bodies = mutableListOf<String>()
        val engine = MockEngine { req ->
            bodies.add(req.body.toString())
            val headers = headersOf(HttpHeaders.ContentType, ContentType.Application.Json.toString())
            when (req.url.encodedPath) {
                "/api/auth/profile" -> respond(
                    """{"user":{"id":"u1","email":"c@example.test","fullName":"Client","role":"USER","isActive":true},"about":"Hello world"}""",
                    HttpStatusCode.OK, headers
                )
                "/api/auth/settings" -> respond(
                    """{"timeZone":"Asia/Manila","dateFormat":"MM/DD/YYYY","timeFormat":"12h","workflowNotifications":true,"appearance":"dark"}""",
                    HttpStatusCode.OK, headers
                )
                else -> respond("{}", HttpStatusCode.OK, headers)
            }
        }
        val client = HttpClient(engine) {
            install(ContentNegotiation) { json(json) }
        }
        val repo = ProfileRepository(client)
        val updatedProfile = repo.saveAbout("Hello world")
        assertEquals("Hello world", updatedProfile.about)
        val updatedAppearance = repo.saveAppearance("dark")
        assertEquals("dark", updatedAppearance.appearance)
        assertFailsWith<IllegalArgumentException> {
            repo.saveAbout("x".repeat(2001))
        }
        client.close()
    }

    @Test
    fun bookingDraftStoreUsesVersionedAccountScopedEnvelopeAndCleansCorruptData() {
        val settings = InMemorySettings()
        val storeA = BookingDraftStore(settings, "acct-a")
        val storeB = BookingDraftStore(settings, "acct-b")

        val entry = SavedBookingDraft(
            serviceName = "Web Dev",
            packageName = "Starter",
            draft = BookingDraft(serviceId = "svc-1", submissionKey = "key-1"),
            wizardStep = 2
        )
        storeA.save(entry)
        assertEquals(1, storeA.list().size)
        assertEquals(2, storeA.list().single().wizardStep)
        assertTrue(storeB.list().isEmpty())

        // Corrupt or incompatible schema version cleans up safely
        settings.putString("nexus.booking.drafts.acct-a", """{"schemaVersion":999,"drafts":[]}""")
        assertTrue(storeA.list().isEmpty())
    }

    @Test
    fun authCopySupportsEnAndFilAndSupportEmailValidatesRelease() {
        assertEquals("Sign In", authCopyFor(AuthLanguage.EN).signInButton)
        assertEquals("Mag-sign In", authCopyFor(AuthLanguage.FIL).signInButton)

        assertEquals("support@converyn.test", resolveSupportEmail(null, isDebug = true))
        assertEquals("support@converyn.ph", resolveSupportEmail("support@converyn.ph", isDebug = false))
        assertFailsWith<IllegalArgumentException> { resolveSupportEmail("", isDebug = false) }
        assertFailsWith<IllegalArgumentException> { resolveSupportEmail("support@converyn.test", isDebug = false) }
    }
}
