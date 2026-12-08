package com.nexus.app.features.booking

import com.nexus.app.core.session.SessionManager
import com.nexus.app.features.auth.model.AuthUser
import com.nexus.app.features.booking.api.BookingGateway
import com.nexus.app.features.booking.model.*
import com.nexus.app.features.booking.viewmodel.BookingViewModel
import kotlinx.coroutines.*
import kotlinx.coroutines.test.*
import kotlin.test.*

private class MemoryDrafts : BookingDraftStore {
    val values = mutableMapOf<String, StoredBookingDraft>()
    override fun read(userId: String) = values[userId]
    override fun save(userId: String, value: StoredBookingDraft) { values[userId] = value }
    override fun clear(userId: String) { values.remove(userId) }
}

@OptIn(ExperimentalCoroutinesApi::class)
class BookingDraftRecoveryTest {
    @BeforeTest fun setup() = Dispatchers.setMain(UnconfinedTestDispatcher())
    @AfterTest fun teardown() = Dispatchers.resetMain()
    private fun session(id: String = "owner") = SessionManager().apply {
        updateUser(AuthUser(id, "$id@example.com", role = "USER", isActive = true))
    }
    private val payload get() = BookingDraft(serviceId = "service", packageId = "pkg",
        goals = "Grow the business", requirements = "Brand identity", expectedTimeline = "Six weeks")

    @Test fun restartedWizardRestoresFieldsAndSubmissionIdentity() = runTest {
        val drafts = MemoryDrafts()
        val repo = FakeBookingGateway()
        val account = session()
        val vm = BookingViewModel(repo, drafts, account)
        vm.chooseService(repo.service); vm.choosePackage("pkg")
        vm.updateField("goals", "Keep this draft")
        vm.goTo(3)
        val saved = assertNotNull(drafts.read("owner"))
        val restored = BookingViewModel(repo, drafts, account).state.value
        assertEquals(3, restored.step)
        assertEquals(saved.draft, restored.draft)
        assertTrue(restored.packageSelected)
        assertNull(BookingViewModel(repo, drafts, session("other")).state.value.service)
    }

    @Test fun ambiguousSubmissionRestoresExactFrozenPayloadAndClearsAfterReceipt() = runTest {
        val drafts = MemoryDrafts()
        val frozen = payload.normalized()
        drafts.save("owner", StoredBookingDraft(serviceName = "Design", step = 4,
            packageSelected = true, draft = frozen, pendingSubmission = frozen))
        val repo = FakeBookingGateway()
        val vm = BookingViewModel(repo, drafts, session())
        vm.updateField("goals", "Must not change")
        vm.submit()
        assertEquals(listOf(frozen), repo.submissions)
        assertNotNull(vm.state.value.receipt)
        assertNull(drafts.read("owner"))
    }

    @Test fun unavailablePackageRequiresReselectionWithoutLosingText() = runTest {
        val drafts = MemoryDrafts()
        drafts.save("owner", StoredBookingDraft(step = 4, packageSelected = true,
            draft = payload.copy(packageId = "retired-package")))
        val vm = BookingViewModel(FakeBookingGateway(), drafts, session())
        assertEquals(2, vm.state.value.step)
        assertFalse(vm.state.value.packageSelected)
        assertNull(vm.state.value.draft.packageId)
        assertEquals("Grow the business", vm.state.value.draft.goals)
    }

    @Test fun lateRequestCannotRecreateDraftAfterSignOut() = runTest {
        val drafts = MemoryDrafts()
        val loading = CompletableDeferred<List<CatalogService>>()
        val fake = FakeBookingGateway()
        val repo = object : BookingGateway by fake {
            override suspend fun services() = loading.await()
        }
        val account = session()
        drafts.save("owner", StoredBookingDraft(step = 3, packageSelected = true, draft = payload))
        BookingViewModel(repo, drafts, account)
        account.clear()
        drafts.clear("owner")
        loading.complete(listOf(fake.service))
        assertNull(drafts.read("owner"))
    }
}
