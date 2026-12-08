package com.nexus.app.features.billing.model

import kotlinx.serialization.Serializable

@Serializable data class InvoiceItem(val description: String = "", val quantity: Double = 0.0, val unitPrice: String = "0.00", val lineTotal: String = "0.00")
@Serializable data class InvoiceItemization(val items: List<InvoiceItem> = emptyList(), val subtotal: String = "0.00", val discount: String = "0.00", val taxRate: String = "0.00", val tax: String = "0.00")
@Serializable data class ClientInvoiceSummary(val id: String, val invoiceNumber: String, val description: String = "", val currency: String = "PHP", val total: String, val collected: String = "0.00", val outstanding: String = "0.00", val dueDate: String = "", val displayStatus: String = "", val itemization: InvoiceItemization? = null)
@Serializable data class InvoicePaymentEntry(val amount: String, val paidAt: String = "", val source: String = "", val method: String? = null, val reference: String? = null)
@Serializable data class InvoiceCheckoutAttempt(val reference: String, val amount: String, val status: String, val exception: String? = null, val hosted: Boolean = false, val isTest: Boolean = false)
@Serializable data class IssuedInvoiceDetail(val id: String, val invoiceNumber: String, val currency: String = "PHP", val clientName: String = "", val service: String = "", val request: String = "", val description: String = "", val issueDate: String = "", val dueDate: String = "", val paymentTerms: String = "", val total: String = "0.00", val collected: String = "0.00", val outstanding: String = "0.00", val displayStatus: String = "", val itemization: InvoiceItemization? = null, val payments: List<InvoicePaymentEntry> = emptyList(), val checkoutEnabled: Boolean = false, val checkoutMode: String? = null, val checkouts: List<InvoiceCheckoutAttempt> = emptyList()) {
    val hosted get() = checkoutMode in setOf("xendit-test", "xendit-live")
    val simulator get() = checkoutMode == "local-simulator"
    val matchingAttempts get() = checkouts.filter { it.hosted == hosted && (!hosted || it.isTest == (checkoutMode == "xendit-test")) }
    val pending get() = matchingAttempts.firstOrNull { it.status == "PENDING" }
    val canPay get() = checkoutEnabled && (hosted || simulator) && (outstanding.toDoubleOrNull() ?: 0.0) > 0 && matchingAttempts.firstOrNull()?.status != "EXCEPTION" && !(checkoutMode == "xendit-test" && matchingAttempts.firstOrNull()?.status == "SUCCEEDED")
}
@Serializable data class CheckoutActionResponse(val checkoutUrl: String? = null, val status: String = "", val reference: String? = null)
@Serializable data class CheckoutVerification(val verified: Boolean = false)
