package com.nexus.app.features.billing.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.nexus.app.core.files.PlatformFiles
import com.nexus.app.core.files.SelectedFile
import com.nexus.app.core.session.SessionManager
import com.nexus.app.features.billing.api.BillingRepository
import com.nexus.app.features.billing.model.*
import com.nexus.app.features.conversations.api.CommunicationException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class BillingUiState(
    val loading: Boolean = true,
    val error: String? = null,
    val due: List<BillingPayment> = emptyList(),
    val history: List<BillingPayment> = emptyList(),
    val invoices: List<ClientInvoiceSummary> = emptyList(),
    val invoiceFilter: InvoiceFilter = InvoiceFilter.ALL,
    val selectedPayment: BillingPayment? = null,
    val selectedInvoice: ClientInvoiceDetail? = null,
    val invoiceDetailLoading: Boolean = false,
    val invoiceDetailError: String? = null,
    val checkoutBusy: Boolean = false,
    val checkoutNotice: String? = null,
    val checkoutError: String? = null,
    val simulatorReference: String? = null,
    val pdfDownloading: Boolean = false,
    val proofPreview: SelectedFile? = null,
    val proofPreviewLoading: Boolean = false,
    val proofPreviewError: String? = null,
    val proofExpanded: Boolean = false,
    val downloading: Boolean = false,
    val downloadError: String? = null
) {
    val filteredInvoices: List<ClientInvoiceSummary>
        get() = when (invoiceFilter) {
            InvoiceFilter.ALL -> invoices
            else -> invoices.filter { it.displayStatus == invoiceFilter.name }
        }
}

class BillingViewModel(
    private val repository: BillingRepository,
    private val recoveryStore: CheckoutRecoveryStore? = null,
    private val sessionManager: SessionManager? = null
) : ViewModel() {
    private val mutable = MutableStateFlow(BillingUiState())
    val state = mutable.asStateFlow()

    private var loadJob: Job? = null
    private var previewJob: Job? = null
    private var invoiceJob: Job? = null
    private var checkoutJob: Job? = null

    private fun currentAccountId(): String? = sessionManager?.state?.value?.user?.id

    fun load() {
        loadJob?.cancel()
        mutable.update { it.copy(loading = true, error = null) }
        loadJob = viewModelScope.launch {
            try {
                val payments = repository.getBillingLogs()
                val invoices = runCatching { repository.getInvoices() }.getOrElse { e ->
                    if (e is CancellationException) throw e
                    emptyList()
                }
                val due = payments.filter { it.status == "PENDING" }.sortedBy { it.approvedAt ?: "" }
                val history = payments.filter { it.status != "PENDING" }
                mutable.update {
                    it.copy(loading = false, error = null, due = due, history = history, invoices = invoices)
                }
                recoverPendingInvoiceCheckoutIfNeeded()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                mutable.update { it.copy(loading = false, error = e.message ?: "Could not load billing records.") }
            }
        }
    }

    fun setInvoiceFilter(filter: InvoiceFilter) { mutable.update { it.copy(invoiceFilter = filter) } }

    fun openInvoice(invoiceId: String, reconcileAfterOpen: Boolean = false) {
        invoiceJob?.cancel()
        mutable.update {
            it.copy(
                invoiceDetailLoading = true,
                invoiceDetailError = null,
                checkoutNotice = null,
                checkoutError = null,
                simulatorReference = null
            )
        }
        invoiceJob = viewModelScope.launch {
            try {
                val detail = repository.getInvoice(invoiceId)
                val pendingSimRef = if (detail.checkoutMode == "local-simulator") {
                    detail.checkouts.firstOrNull { it.status == "PENDING" && !it.hosted }?.reference
                } else null
                mutable.update {
                    it.copy(
                        selectedInvoice = detail,
                        invoiceDetailLoading = false,
                        invoiceDetailError = null,
                        simulatorReference = pendingSimRef
                    )
                }
                if (reconcileAfterOpen && detail.checkoutMode != null && detail.checkoutMode != "local-simulator") {
                    checkInvoiceCheckout(invoiceId)
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                mutable.update {
                    it.copy(invoiceDetailLoading = false, invoiceDetailError = e.message ?: "Could not load invoice details.")
                }
            }
        }
    }

    fun dismissInvoiceDialog() {
        if (state.value.pdfDownloading || state.value.checkoutBusy) return
        invoiceJob?.cancel()
        mutable.update {
            it.copy(
                selectedInvoice = null,
                invoiceDetailLoading = false,
                invoiceDetailError = null,
                checkoutNotice = null,
                checkoutError = null,
                simulatorReference = null
            )
        }
    }

    fun downloadInvoicePdf(platformFiles: PlatformFiles) {
        val invoice = state.value.selectedInvoice ?: return
        if (state.value.pdfDownloading) return
        mutable.update { it.copy(pdfDownloading = true, checkoutError = null) }
        viewModelScope.launch {
            try {
                val pdf = repository.downloadInvoicePdf(invoice.id, invoice.invoiceNumber)
                platformFiles.save(pdf)
                mutable.update { it.copy(pdfDownloading = false, checkoutNotice = "Invoice PDF saved.") }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                mutable.update { it.copy(pdfDownloading = false, checkoutError = e.message ?: "Could not download invoice PDF.") }
            }
        }
    }

    fun startInvoiceCheckout(onOpenHostedUrl: (String) -> Unit) {
        val invoice = state.value.selectedInvoice ?: return
        if (state.value.checkoutBusy || !invoice.checkoutEnabled || invoice.checkoutMode == null) return
        checkoutJob?.cancel()
        mutable.update { it.copy(checkoutBusy = true, checkoutError = null, checkoutNotice = null) }
        checkoutJob = viewModelScope.launch {
            try {
                val response = repository.actOnInvoiceCheckout(invoice.id, "start", returnTarget = "mobile")
                if (invoice.checkoutMode == "local-simulator") {
                    val refreshed = runCatching { repository.getInvoice(invoice.id) }.getOrNull()
                    mutable.update {
                        it.copy(
                            checkoutBusy = false,
                            selectedInvoice = refreshed ?: it.selectedInvoice,
                            simulatorReference = response.reference,
                            checkoutNotice = "Simulator checkout started. Choose Succeed or Fail to test settlement."
                        )
                    }
                    return@launch
                }
                handleHostedCheckoutOutcome(invoice.id, response, onOpenHostedUrl)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                mutable.update { it.copy(checkoutBusy = false, checkoutError = e.message ?: "Could not start invoice checkout.") }
            }
        }
    }

    fun completeSimulatorCheckout(action: String) {
        val invoice = state.value.selectedInvoice ?: return
        val reference = state.value.simulatorReference ?: return
        if (state.value.checkoutBusy || invoice.checkoutMode != "local-simulator") return
        if (action != "succeed" && action != "fail") return
        checkoutJob?.cancel()
        mutable.update { it.copy(checkoutBusy = true, checkoutError = null, checkoutNotice = null) }
        checkoutJob = viewModelScope.launch {
            try {
                val response = repository.actOnInvoiceCheckout(invoice.id, action, reference = reference, returnTarget = "mobile")
                val refreshed = repository.getInvoice(invoice.id)
                val invoices = runCatching { repository.getInvoices() }.getOrNull()
                val notice = when (response.status) {
                    "SUCCEEDED" -> "Simulator attempt succeeded (sandbox only; no real settlement)."
                    "FAILED" -> "Simulator attempt marked failed."
                    "EXCEPTION" -> response.exception ?: "Simulator checkout flagged for manual review."
                    else -> "Simulator checkout status: ${response.status}"
                }
                mutable.update {
                    it.copy(
                        checkoutBusy = false,
                        selectedInvoice = refreshed,
                        invoices = invoices ?: it.invoices,
                        simulatorReference = null,
                        checkoutNotice = notice
                    )
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                mutable.update { it.copy(checkoutBusy = false, checkoutError = e.message ?: "Could not complete simulator checkout.") }
            }
        }
    }

    fun checkInvoiceCheckout(invoiceId: String? = state.value.selectedInvoice?.id) {
        val id = invoiceId ?: return
        if (state.value.checkoutBusy) return
        checkoutJob?.cancel()
        mutable.update { it.copy(checkoutBusy = true, checkoutError = null) }
        checkoutJob = viewModelScope.launch {
            try {
                val response = repository.actOnInvoiceCheckout(id, "check", returnTarget = "mobile")
                handleHostedCheckoutOutcome(id, response, onOpenHostedUrl = null)
            } catch (e: CancellationException) {
                throw e
            } catch (e: CommunicationException) {
                if (e.status == 403 || e.status == 404) {
                    currentAccountId()?.let { recoveryStore?.clearMatching(it, PendingCheckoutKind.INVOICE, id) }
                }
                mutable.update { it.copy(checkoutBusy = false, checkoutError = e.message) }
            } catch (e: Exception) {
                mutable.update { it.copy(checkoutBusy = false, checkoutError = e.message ?: "Could not check invoice payment status.") }
            }
        }
    }

    private suspend fun handleHostedCheckoutOutcome(
        invoiceId: String,
        response: InvoiceCheckoutResponse,
        onOpenHostedUrl: ((String) -> Unit)?
    ) {
        val accountId = currentAccountId()
        when (response.status) {
            "checkout" -> {
                val url = response.checkoutUrl
                if (accountId != null && url != null) {
                    recoveryStore?.save(
                        accountId,
                        PendingCheckoutRecord(PendingCheckoutKind.INVOICE, invoiceId, response.reference, url)
                    )
                }
                val refreshed = runCatching { repository.getInvoice(invoiceId) }.getOrNull()
                mutable.update {
                    it.copy(
                        checkoutBusy = false,
                        selectedInvoice = refreshed ?: it.selectedInvoice,
                        checkoutNotice = if (onOpenHostedUrl != null) {
                            "Complete payment in your browser, then return to Converyn to verify."
                        } else {
                            "Checkout session is still active. Complete payment or retry later."
                        }
                    )
                }
                if (url != null && onOpenHostedUrl != null) onOpenHostedUrl(url)
            }
            "confirming" -> {
                val refreshed = runCatching { repository.getInvoice(invoiceId) }.getOrNull()
                mutable.update {
                    it.copy(
                        checkoutBusy = false,
                        selectedInvoice = refreshed ?: it.selectedInvoice,
                        checkoutNotice = "Payment capture is still confirming with Xendit. Check again shortly."
                    )
                }
            }
            "verified" -> {
                if (accountId != null) recoveryStore?.clearMatching(accountId, PendingCheckoutKind.INVOICE, invoiceId)
                val refreshed = runCatching { repository.getInvoice(invoiceId) }.getOrNull()
                val invoices = runCatching { repository.getInvoices() }.getOrNull()
                val testSuffix = if (refreshed?.checkoutMode == "xendit-test") {
                    " (Test mode: invoice balance is not settled.)"
                } else ""
                mutable.update {
                    it.copy(
                        checkoutBusy = false,
                        selectedInvoice = refreshed ?: it.selectedInvoice,
                        invoices = invoices ?: it.invoices,
                        checkoutNotice = "Payment verified.$testSuffix"
                    )
                }
            }
            "review" -> {
                if (accountId != null) recoveryStore?.clearMatching(accountId, PendingCheckoutKind.INVOICE, invoiceId)
                val refreshed = runCatching { repository.getInvoice(invoiceId) }.getOrNull()
                mutable.update {
                    it.copy(
                        checkoutBusy = false,
                        selectedInvoice = refreshed ?: it.selectedInvoice,
                        checkoutNotice = "Payment captured with a balance discrepancy and flagged for billing review."
                    )
                }
            }
            "expired" -> {
                if (accountId != null) recoveryStore?.clearMatching(accountId, PendingCheckoutKind.INVOICE, invoiceId)
                val refreshed = runCatching { repository.getInvoice(invoiceId) }.getOrNull()
                mutable.update {
                    it.copy(
                        checkoutBusy = false,
                        selectedInvoice = refreshed ?: it.selectedInvoice,
                        checkoutNotice = "Checkout session expired or was cancelled. You can start a new attempt."
                    )
                }
            }
            else -> {
                val refreshed = runCatching { repository.getInvoice(invoiceId) }.getOrNull()
                mutable.update {
                    it.copy(
                        checkoutBusy = false,
                        selectedInvoice = refreshed ?: it.selectedInvoice,
                        checkoutNotice = response.message ?: "Payment status checked."
                    )
                }
            }
        }
    }

    private suspend fun recoverPendingInvoiceCheckoutIfNeeded() {
        val accountId = currentAccountId() ?: return
        val pending = recoveryStore?.read(accountId) ?: return
        if (pending.kind != PendingCheckoutKind.INVOICE) return
        val detail = runCatching { repository.getInvoice(pending.targetId) }.getOrElse { e ->
            if (e is CancellationException) throw e
            if (e is CommunicationException && (e.status == 403 || e.status == 404)) {
                recoveryStore.clearMatching(accountId, PendingCheckoutKind.INVOICE, pending.targetId)
            }
            return
        }
        mutable.update { it.copy(selectedInvoice = detail) }
        if (detail.checkoutMode != null && detail.checkoutMode != "local-simulator") {
            val response = runCatching {
                repository.actOnInvoiceCheckout(pending.targetId, "check", returnTarget = "mobile")
            }.getOrNull()
            if (response != null) handleHostedCheckoutOutcome(pending.targetId, response, onOpenHostedUrl = null)
        }
    }

    fun selectPayment(payment: BillingPayment) {
        previewJob?.cancel()
        val file = payment.proofFile
        val shouldLoadImage = file != null && !payment.sandbox && file.mimeType in listOf("image/png", "image/jpeg")
        mutable.update {
            it.copy(
                selectedPayment = payment,
                proofPreview = null,
                proofPreviewLoading = shouldLoadImage,
                proofPreviewError = null,
                proofExpanded = false,
                downloadError = null
            )
        }
        if (shouldLoadImage) {
            previewJob = viewModelScope.launch {
                try {
                    val downloaded = repository.downloadProofFile(payment.requestId, file)
                    mutable.update { current ->
                        if (current.selectedPayment?.id == payment.id) {
                            current.copy(proofPreview = downloaded, proofPreviewLoading = false)
                        } else current
                    }
                } catch (e: CancellationException) {
                    throw e
                } catch (_: Exception) {
                    mutable.update { current ->
                        if (current.selectedPayment?.id == payment.id) {
                            current.copy(proofPreviewLoading = false, proofPreviewError = "Couldn't load image preview.")
                        } else current
                    }
                }
            }
        }
    }

    fun dismissDialog() {
        if (state.value.downloading) return
        previewJob?.cancel()
        mutable.update {
            it.copy(
                selectedPayment = null,
                proofPreview = null,
                proofPreviewLoading = false,
                proofPreviewError = null,
                proofExpanded = false,
                downloadError = null
            )
        }
    }

    fun toggleProofExpanded() { mutable.update { it.copy(proofExpanded = !it.proofExpanded) } }

    fun downloadProof(platformFiles: PlatformFiles) {
        val current = state.value
        val payment = current.selectedPayment ?: return
        val file = payment.proofFile ?: return
        if (current.downloading) return
        mutable.update { it.copy(downloading = true, downloadError = null) }
        viewModelScope.launch {
            try {
                val downloaded = current.proofPreview?.takeIf { it.name == file.name }
                    ?: repository.downloadProofFile(payment.requestId, file)
                platformFiles.save(downloaded)
                mutable.update { it.copy(downloading = false) }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                mutable.update { it.copy(downloading = false, downloadError = e.message ?: "Could not download the file.") }
            }
        }
    }
}
