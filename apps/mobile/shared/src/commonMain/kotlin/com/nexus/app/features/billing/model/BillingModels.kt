package com.nexus.app.features.billing.model

import kotlinx.serialization.Serializable

@Serializable
data class BillingLineItem(
    val description: String,
    val quantity: Int,
    val unitPrice: String
)

@Serializable
data class BillingProofFile(
    val id: String,
    val name: String,
    val mimeType: String
)

@Serializable
data class BillingPayment(
    val id: String,
    val requestId: String,
    val serviceName: String,
    val amount: String,
    val refundedAmount: String = "0.00",
    val status: String,
    val currency: String = "PHP",
    val bookingReference: String? = null,
    val reference: String? = null,
    val approvedAt: String? = null,
    val lineItems: List<BillingLineItem>? = null,
    val verifiedAt: String? = null,
    val submittedAt: String? = null,
    val sandbox: Boolean = false,
    val proofFile: BillingProofFile? = null
)

@Serializable
data class InvoiceLineItem(
    val description: String = "",
    val quantity: Int = 1,
    val unitPrice: String = "0.00",
    val lineTotal: String = "0.00"
)

@Serializable
data class InvoiceItemization(
    val items: List<InvoiceLineItem> = emptyList(),
    val subtotal: String = "0.00",
    val discount: String = "0.00",
    val taxRate: String = "0",
    val tax: String = "0.00",
    val total: String = "0.00"
)

@Serializable
data class ClientInvoiceSummary(
    val id: String,
    val invoiceNumber: String,
    val description: String = "",
    val itemization: InvoiceItemization? = null,
    val total: String = "0.00",
    val collected: String = "0.00",
    val outstanding: String = "0.00",
    val displayStatus: String = "ISSUED",
    val status: String = "ISSUED",
    val dueDate: String? = null,
    val currency: String = "PHP"
)

@Serializable
data class InvoiceLedgerEntry(
    val amount: String,
    val paidAt: String? = null,
    val source: String = "",
    val method: String? = null,
    val reference: String? = null
)

@Serializable
data class InvoiceCheckoutAttempt(
    val reference: String,
    val amount: String = "0.00",
    val exception: String? = null,
    val status: String = "PENDING",
    val isTest: Boolean = false,
    val hosted: Boolean = false
)

@Serializable
data class InvoiceServiceRef(
    val id: String = "",
    val name: String = ""
)

@Serializable
data class InvoiceRequestRef(
    val id: String = "",
    val title: String = "",
    val referenceNumber: String? = null
)

@Serializable
data class ClientInvoiceDetail(
    val id: String,
    val invoiceNumber: String,
    val clientName: String = "",
    val description: String = "",
    val itemization: InvoiceItemization? = null,
    val service: InvoiceServiceRef? = null,
    val request: InvoiceRequestRef? = null,
    val issueDate: String? = null,
    val dueDate: String? = null,
    val paymentTerms: String? = null,
    val total: String = "0.00",
    val collected: String = "0.00",
    val outstanding: String = "0.00",
    val displayStatus: String = "ISSUED",
    val status: String = "ISSUED",
    val currency: String = "PHP",
    val payments: List<InvoiceLedgerEntry> = emptyList(),
    val checkoutEnabled: Boolean = false,
    val checkoutMode: String? = null,
    val checkouts: List<InvoiceCheckoutAttempt> = emptyList()
)

@Serializable
data class InvoiceCheckoutRequest(
    val action: String,
    val reference: String? = null,
    val returnTarget: String? = null
)

@Serializable
data class InvoiceCheckoutResponse(
    val status: String = "",
    val checkoutUrl: String? = null,
    val reference: String? = null,
    val amount: String? = null,
    val exception: String? = null,
    val message: String? = null
)

enum class InvoiceFilter(val label: String) {
    ALL("All"),
    ISSUED("Issued"),
    PARTIALLY_PAID("Partial"),
    OVERDUE("Overdue"),
    PAID("Paid")
}

@Serializable
enum class PendingCheckoutKind {
    INVOICE,
    WORKFLOW
}

@Serializable
data class PendingCheckoutRecord(
    val kind: PendingCheckoutKind,
    val targetId: String,
    val reference: String? = null,
    val checkoutUrl: String? = null
)
