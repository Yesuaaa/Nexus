package com.nexus.app.features.billing.api

import com.nexus.app.core.files.SelectedFile
import com.nexus.app.core.network.ApiEndpoints
import com.nexus.app.features.billing.model.BillingPayment
import com.nexus.app.features.billing.model.BillingProofFile
import com.nexus.app.features.conversations.api.CommunicationException
import io.ktor.client.HttpClient
import io.ktor.client.call.body
import io.ktor.client.request.*
import com.nexus.app.features.billing.model.*
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsBytes
import io.ktor.http.isSuccess
import kotlinx.serialization.Serializable

@Serializable
private data class BillingErrorBody(val error: String = "Could not load billing records.")

class BillingRepository(private val client: HttpClient) {
    private suspend inline fun <reified T> HttpResponse.checked(): T {
        if (!status.isSuccess()) {
            val message = try {
                body<BillingErrorBody>().error
            } catch (e: kotlinx.coroutines.CancellationException) {
                throw e
            } catch (_: Exception) {
                "Could not load billing records."
            }
            throw CommunicationException(status.value, message)
        }
        return body()
    }

    suspend fun getInvoices(): List<ClientInvoiceSummary> = client.get("/api/request-workflows/billing/invoices").checked()
    suspend fun getInvoiceDetail(id: String): IssuedInvoiceDetail = client.get("/api/request-workflows/billing/invoices/$id").checked()
    suspend fun actOnInvoiceCheckout(id: String, action: String, reference: String?): CheckoutActionResponse = client.post("/api/request-workflows/billing/invoices/$id/checkout") {
        setBody(buildJsonObject { put("action", action); put("returnTarget", "mobile"); reference?.let { put("reference", it) } })
    }.checked()
    suspend fun downloadInvoicePdf(id: String, invoiceNumber: String): SelectedFile {
        val response = client.get("/api/request-workflows/billing/invoices/$id/pdf")
        if(!response.status.isSuccess()) throw CommunicationException(response.status.value, "Could not download invoice PDF.")
        val name = invoiceNumber.filter { it.isLetterOrDigit() || it in "-_" }.take(100).ifBlank { "invoice" }
        return SelectedFile("$name.pdf", "application/pdf", response.bodyAsBytes())
    }
    suspend fun getBillingLogs(): List<BillingPayment> =
        client.get(ApiEndpoints.BILLING_LOGS).checked()

    suspend fun downloadProofFile(requestId: String, file: BillingProofFile): SelectedFile {
        val response = client.get(ApiEndpoints.workflowFileDownload(requestId, file.id))
        if (!response.status.isSuccess()) {
            throw CommunicationException(response.status.value, "Could not download the file.")
        }
        return SelectedFile(file.name, file.mimeType, response.bodyAsBytes())
    }
}
