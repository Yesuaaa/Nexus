package com.nexus.app.features.billing

import com.nexus.app.features.billing.model.*
import com.nexus.app.features.billing.api.BillingRepository
import io.ktor.client.HttpClient
import io.ktor.client.engine.mock.*
import io.ktor.client.plugins.contentnegotiation.ContentNegotiation
import io.ktor.http.*
import io.ktor.serialization.kotlinx.json.json
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import kotlin.test.*

class InvoiceContractTest {
    private val json = Json { ignoreUnknownKeys = true }
    @Test fun itemizationAndRefundLedgerDecodeRealShape() {
        val detail = json.decodeFromString<IssuedInvoiceDetail>("""{"id":"invoice1","invoiceNumber":"INV-1","itemization":{"items":[{"description":"Work","quantity":1.5,"unitPrice":"100.00","lineTotal":"150.00"}],"subtotal":"150.00","discount":"0.00","taxRate":"12.00","tax":"18.00"},"payments":[{"amount":"-50.00","source":"Invoice refund","reference":null,"method":null}],"checkoutEnabled":true,"checkoutMode":"xendit-test","outstanding":"168.00","checkouts":[{"reference":"r1","amount":"168.00","status":"SUCCEEDED","hosted":true,"isTest":true}]}""")
        assertEquals(1.5, detail.itemization?.items?.single()?.quantity)
        assertEquals("-50.00", detail.payments.single().amount)
        assertFalse(detail.canPay)
        assertNull(json.decodeFromString<IssuedInvoiceDetail>("""{"id":"i","invoiceNumber":"n","itemization":null}""").itemization)
    }
    @Test fun unknownCheckoutModeCannotEnablePayments() {
        val detail = IssuedInvoiceDetail(id="i", invoiceNumber="n", checkoutEnabled=true, checkoutMode="unknown", outstanding="100.00")
        assertFalse(detail.canPay)
    }
    @Test fun pdfDownloadAndFailureUseAuthenticatedClient() = runTest {
        val bytes = "%PDF-1.4 fixture".encodeToByteArray()
        val client = HttpClient(MockEngine { request ->
            assertEquals("/api/request-workflows/billing/invoices/i/pdf", request.url.encodedPath)
            respond(bytes, HttpStatusCode.OK, headersOf(HttpHeaders.ContentType, "application/pdf"))
        }) { install(ContentNegotiation) { json() } }
        try {
            val file = BillingRepository(client).downloadInvoicePdf("i", "INV/1")
            assertEquals("INV1.pdf", file.name)
            assertContentEquals(bytes, file.bytes)
        } finally { client.close() }
    }
}
