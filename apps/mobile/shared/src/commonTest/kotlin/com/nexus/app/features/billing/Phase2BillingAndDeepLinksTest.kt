package com.nexus.app.features.billing

import androidx.lifecycle.viewModelScope
import com.nexus.app.InMemorySettings
import com.nexus.app.core.files.PlatformFiles
import com.nexus.app.core.files.SelectedFile
import com.nexus.app.core.session.SessionManager
import com.nexus.app.features.auth.model.AuthUser
import com.nexus.app.features.billing.api.BillingRepository
import com.nexus.app.features.billing.model.CheckoutRecoveryStore
import com.nexus.app.features.billing.model.InvoiceFilter
import com.nexus.app.features.billing.model.PendingCheckoutKind
import com.nexus.app.features.billing.model.PendingCheckoutRecord
import com.nexus.app.features.billing.viewmodel.BillingViewModel
import com.nexus.app.navigation.DeepLinkTarget
import com.nexus.app.navigation.DeepLinks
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
import kotlinx.coroutines.cancel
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
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

@OptIn(ExperimentalCoroutinesApi::class)
class Phase2BillingAndDeepLinksTest {
    @BeforeTest
    fun setUp() {
        Dispatchers.setMain(UnconfinedTestDispatcher())
    }

    @AfterTest
    fun tearDown() {
        Dispatchers.resetMain()
    }

    private fun jsonClient(handler: suspend (String) -> Pair<HttpStatusCode, String>): HttpClient {
        val engine = MockEngine { req ->
            val (status, payload) = handler(req.url.encodedPath)
            respond(
                content = payload,
                status = status,
                headers = headersOf(HttpHeaders.ContentType, ContentType.Application.Json.toString())
            )
        }
        return HttpClient(engine) {
            install(ContentNegotiation) { json(Json { ignoreUnknownKeys = true }) }
        }
    }

    @Test
    fun invoiceDetailDecodesItemizationLedgerAndReconcilesAfterProcessDeath() = runTest {
        var checkCalls = 0
        val client = jsonClient { path ->
            when (path) {
                "/api/request-workflows/billing" -> HttpStatusCode.OK to "[]"
                "/api/request-workflows/billing/invoices" -> HttpStatusCode.OK to """
                    [{"id":"inv_001","invoiceNumber":"INV-2026-001","description":"Website retainer","total":"1120.00","collected":"0.00","outstanding":"1120.00","displayStatus":"ISSUED","status":"ISSUED","dueDate":"2026-12-31","currency":"PHP"}]
                """.trimIndent()
                "/api/request-workflows/billing/invoices/inv_001" -> HttpStatusCode.OK to """
                    {
                      "id":"inv_001","invoiceNumber":"INV-2026-001","description":"Website retainer",
                      "itemization":{"items":[{"description":"Design sprint","quantity":1,"unitPrice":"1000.00","lineTotal":"1000.00"}],"subtotal":"1000.00","discount":"0.00","taxRate":"12","tax":"120.00","total":"1120.00"},
                      "issueDate":"2026-12-01","dueDate":"2026-12-31","total":"1120.00","collected":"0.00","outstanding":"1120.00","displayStatus":"ISSUED","status":"ISSUED","currency":"PHP",
                      "payments":[{"amount":"-100.00","paidAt":"2026-12-02","source":"Commencement refund","method":"Xendit","reference":"rfd-1"}],
                      "checkoutEnabled":true,"checkoutMode":"xendit-test",
                      "checkouts":[{"reference":"INVOICE-1","amount":"1120.00","status":"PENDING","isTest":true,"hosted":true}]
                    }
                """.trimIndent()
                "/api/request-workflows/billing/invoices/inv_001/checkout" -> {
                    checkCalls++
                    HttpStatusCode.OK to """{"status":"verified"}"""
                }
                else -> HttpStatusCode.NotFound to """{"error":"Not found"}"""
            }
        }
        val store = CheckoutRecoveryStore(InMemorySettings())
        val session = SessionManager()
        session.setUser(AuthUser(id = "user_1", email = "client@example.test", fullName = "Client", role = "USER", isActive = true))
        store.save("user_1", PendingCheckoutRecord(PendingCheckoutKind.INVOICE, "inv_001"))

        val vm = BillingViewModel(BillingRepository(client), store, session)
        try {
            vm.load()
            vm.state.first { !it.loading && it.selectedInvoice != null && it.checkoutNotice != null }

            assertEquals(1, checkCalls)
            assertNull(store.read("user_1"))
            val detail = vm.state.value.selectedInvoice
            assertNotNull(detail)
            assertEquals("1000.00", detail.itemization?.subtotal)
            assertEquals("120.00", detail.itemization?.tax)
            assertEquals(1, detail.payments.size)
            assertTrue(vm.state.value.checkoutNotice?.contains("Test mode") == true)

            vm.setInvoiceFilter(InvoiceFilter.PAID)
            assertEquals(0, vm.state.value.filteredInvoices.size)
            vm.setInvoiceFilter(InvoiceFilter.ISSUED)
            assertEquals(1, vm.state.value.filteredInvoices.size)
        } finally {
            vm.viewModelScope.cancel()
            client.close()
        }
    }

    @Test
    fun invoicePdfDownloadSavesAuthenticatedPdf() = runTest {
        val savedFiles = mutableListOf<SelectedFile>()
        val fakeFiles = object : PlatformFiles {
            override suspend fun select(): SelectedFile? = null
            override suspend fun selectImage(): SelectedFile? = null
            override suspend fun save(file: SelectedFile) { savedFiles.add(file) }
            override suspend fun preview(file: SelectedFile) {}
        }
        val engine = MockEngine { req ->
            when (req.url.encodedPath) {
                "/api/request-workflows/billing/invoices/inv_pdf" -> respond(
                    content = """{"id":"inv_pdf","invoiceNumber":"INV-99","total":"500.00","collected":"0.00","outstanding":"500.00"}""",
                    status = HttpStatusCode.OK,
                    headers = headersOf(HttpHeaders.ContentType, ContentType.Application.Json.toString())
                )
                "/api/request-workflows/billing/invoices/inv_pdf/pdf" -> respond(
                    content = "%PDF-1.4 mock",
                    status = HttpStatusCode.OK,
                    headers = headersOf(HttpHeaders.ContentType, "application/pdf")
                )
                else -> respond("{}", HttpStatusCode.NotFound)
            }
        }
        val client = HttpClient(engine) {
            install(ContentNegotiation) { json(Json { ignoreUnknownKeys = true }) }
        }
        val vm = BillingViewModel(BillingRepository(client))
        try {
            vm.openInvoice("inv_pdf")
            vm.state.first { it.selectedInvoice?.id == "inv_pdf" }
            vm.downloadInvoicePdf(fakeFiles)
            vm.state.first { !it.pdfDownloading && it.checkoutNotice == "Invoice PDF saved." }

            assertEquals(1, savedFiles.size)
            assertEquals("INV-99.pdf", savedFiles.first().name)
            assertEquals("application/pdf", savedFiles.first().mimeType)
        } finally {
            vm.viewModelScope.cancel()
            client.close()
        }
    }

    @Test
    fun deepLinksParsePaymentReturnsAndEntityRoutesSafely() {
        assertEquals(DeepLinkTarget.InvoiceReturn("inv_12345"), DeepLinks.parse("nexus://payment-return?kind=invoice&invoice=inv_12345"))
        assertEquals(DeepLinkTarget.WorkflowReturn("req_98765", "cancelled"), DeepLinks.parse("nexus://payment-return?kind=workflow&request=req_98765&result=cancelled"))
        assertEquals(DeepLinkTarget.ProjectDetail("proj_1234", "mile_5678"), DeepLinks.parse("nexus://projects/proj_1234/deliverables/mile_5678"))
        assertNull(DeepLinks.parse("nexus://payment-return?kind=invoice&invoice=bad/../../id"))
        assertNull(DeepLinks.parse("https://evil.example/payment-return"))
    }
}
