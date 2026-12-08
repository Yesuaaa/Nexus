package com.nexus.app.features.billing.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.nexus.app.core.files.PlatformFiles
import com.nexus.app.core.session.SessionManager
import com.nexus.app.core.storage.CheckoutRecovery
import com.nexus.app.features.billing.api.BillingRepository
import com.nexus.app.features.billing.model.*
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class InvoiceState(val invoices: List<ClientInvoiceSummary> = emptyList(), val selectedId: String? = null, val detail: IssuedInvoiceDetail? = null, val loading: Boolean = true, val busy: Boolean = false, val error: String? = null, val message: String? = null)

class InvoiceViewModel(private val repository: BillingRepository, private val session: SessionManager, private val recovery: CheckoutRecovery) : ViewModel() {
    private val mutable = MutableStateFlow(InvoiceState())
    val state = mutable.asStateFlow()
    private val generation = session.generation
    private fun active() = generation == session.generation
    private fun run(block: suspend () -> Unit) {
        if (state.value.busy || !active()) return
        mutable.update { it.copy(busy = true, error = null) }
        viewModelScope.launch {
            try { block() }
            catch (e: CancellationException) { throw e }
            catch (e: Exception) { if (active()) mutable.update { it.copy(error = e.message ?: "Invoice unavailable. Please retry.") } }
            finally { if (active()) mutable.update { it.copy(busy = false, loading = false) } }
        }
    }
    private suspend fun reload() {
        val invoices = repository.getInvoices()
        if (active()) mutable.update { it.copy(invoices = invoices) }
    }
    fun load(initialId: String? = null) = run {
        reload()
        val pending = session.user.value?.id?.let(recovery::read)?.takeIf { it.kind == "invoice" }
        val id = initialId ?: pending?.id
        if (id != null) read(id)
    }
    private suspend fun read(id: String) {
        if (active()) mutable.update { it.copy(selectedId = id, detail = null) }
        val detail = repository.getInvoiceDetail(id)
        if (active()) mutable.update { it.copy(detail = detail) }
    }
    fun open(id: String) = run { read(id) }
    fun close() { if (!state.value.busy) mutable.update { it.copy(selectedId = null, detail = null, error = null, message = null) } }
    fun checkout(action: String, launch: (String) -> Unit, refreshed: () -> Unit) = run {
        val detail = state.value.detail ?: return@run
        val userId = session.user.value?.id ?: return@run
        if (action == "start") recovery.remember(userId, "invoice", detail.id)
        val result = repository.actOnInvoiceCheckout(detail.id, action, detail.pending?.reference)
        if (!active()) return@run
        if (action == "start" && result.status == "checkout" && result.checkoutUrl != null) {
            launch(result.checkoutUrl)
        } else {
            if (result.status in setOf("verified", "review", "expired")) recovery.clear(userId)
            mutable.update { it.copy(message = when(result.status) {
                "verified" -> if(detail.checkoutMode == "xendit-live") "Payment confirmed." else "Test payment confirmed. Your invoice balance is unchanged."
                "confirming" -> "Payment is still being confirmed. Check again shortly."
                "review" -> "Your payment is under review."
                "expired" -> "Checkout expired or was cancelled."
                else -> "Payment is still pending."
            }) }
        }
        val updated = repository.getInvoiceDetail(detail.id)
        if (active()) { mutable.update { it.copy(detail = updated) }; reload(); refreshed() }
    }
    fun resume(launch: (String) -> Unit, refreshed: () -> Unit) {
        val detail = state.value.detail ?: return
        if (detail.hosted && (detail.pending != null || session.user.value?.id?.let(recovery::read)?.id == detail.id)) checkout("check", launch, refreshed)
    }
    fun pdf(files: PlatformFiles) = run {
        val detail = state.value.detail ?: return@run
        val file = repository.downloadInvoicePdf(detail.id, detail.invoiceNumber)
        if (active()) files.save(file)
    }
}
