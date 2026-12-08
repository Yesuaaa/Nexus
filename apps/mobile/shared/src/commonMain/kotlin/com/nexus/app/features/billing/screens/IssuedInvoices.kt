package com.nexus.app.features.billing.screens

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.nexus.app.core.files.LocalPlatformFiles
import com.nexus.app.features.billing.viewmodel.InvoiceViewModel

@OptIn(ExperimentalMaterial3Api::class)
@Composable fun IssuedInvoices(viewModel: InvoiceViewModel, initialId: String?, onRefreshBilling: () -> Unit) {
    val state by viewModel.state.collectAsState()
    val files = LocalPlatformFiles.current
    val uri = LocalUriHandler.current
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    val launch: (String) -> Unit = { uri.openUri(it) }
    LaunchedEffect(initialId) { viewModel.load(initialId) }
    DisposableEffect(lifecycle, state.detail?.id, state.detail?.pending?.reference) {
        val observer = LifecycleEventObserver { _, event -> if(event == Lifecycle.Event.ON_RESUME) viewModel.resume(launch, onRefreshBilling) }
        lifecycle.addObserver(observer)
        onDispose { lifecycle.removeObserver(observer) }
    }
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text("Issued invoices", style = MaterialTheme.typography.titleMedium)
        if(state.loading) LinearProgressIndicator(Modifier.fillMaxWidth())
        if(!state.loading && state.invoices.isEmpty()) Text("No issued invoices yet.")
        state.invoices.forEach { invoice ->
            OutlinedCard(Modifier.fillMaxWidth().clickable(enabled = !state.busy) { viewModel.open(invoice.id) }) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(invoice.invoiceNumber, style = MaterialTheme.typography.titleSmall)
                    Text(invoice.description)
                    Text("${invoice.displayStatus} · ${invoice.currency} ${invoice.outstanding} outstanding")
                }
            }
        }
        if(state.selectedId == null) state.error?.let { Text(it, color = MaterialTheme.colorScheme.error); TextButton(onClick = {viewModel.load(initialId)}) {Text("Retry invoices")} }
    }
    if(state.selectedId != null) ModalBottomSheet(onDismissRequest = viewModel::close) {
        Column(Modifier.fillMaxWidth().heightIn(max = 680.dp).verticalScroll(rememberScrollState()).padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            if(state.busy) LinearProgressIndicator(Modifier.fillMaxWidth())
            state.error?.let { Text(it, color = MaterialTheme.colorScheme.error) }
            state.message?.let { Text(it) }
            state.detail?.let { detail ->
                Text(detail.invoiceNumber, style = MaterialTheme.typography.headlineSmall)
                Text(detail.clientName); Text("${detail.service} · ${detail.request}")
                Text(detail.description)
                Text("Issued ${com.nexus.app.core.config.formatUserDate(detail.issueDate)} · Due ${com.nexus.app.core.config.formatUserDate(detail.dueDate)}")
                Text(detail.paymentTerms)
                detail.itemization?.let { itemization ->
                    itemization.items.forEach { Text("${it.description} · ${it.quantity} × ${it.unitPrice} = ${it.lineTotal}") }
                    Text("Subtotal ${itemization.subtotal} · Discount ${itemization.discount} · Tax ${itemization.tax} (${itemization.taxRate}%)")
                }
                Text("Total ${detail.currency} ${detail.total}\nCollected ${detail.collected}\nOutstanding ${detail.outstanding}")
                Text("Payment history", style = MaterialTheme.typography.titleMedium)
                detail.payments.forEach { Text("${com.nexus.app.core.config.formatUserDate(it.paidAt)} · ${it.source} · ${it.amount}\n${listOfNotNull(it.method, it.reference).joinToString(" · ")}") }
                if(detail.payments.isEmpty()) Text("No payments recorded.")
                detail.matchingAttempts.firstOrNull()?.exception?.let { Text(it, color = MaterialTheme.colorScheme.error) }
                if(detail.checkoutMode == "xendit-test" || detail.simulator) Text("Test payments leave your invoice balance unchanged.")
                if(detail.canPay) Button(enabled = !state.busy, onClick = { viewModel.checkout("start", launch, onRefreshBilling) }) { Text(if(detail.hosted) "Pay with Xendit" else "Start simulated payment") }
                if(detail.hosted) OutlinedButton(enabled = !state.busy, onClick = { viewModel.checkout("check", launch, onRefreshBilling) }) { Text("Refresh payment status") }
                if(detail.simulator && detail.pending != null) {
                    Button(enabled = !state.busy, onClick = {viewModel.checkout("succeed", launch, onRefreshBilling)}) {Text("Simulate success")}
                    OutlinedButton(enabled = !state.busy, onClick = {viewModel.checkout("fail", launch, onRefreshBilling)}) {Text("Simulate failure")}
                }
                OutlinedButton(enabled = !state.busy && files != null, onClick = { files?.let(viewModel::pdf) }) { Text("Download PDF") }
            } ?: TextButton(enabled = !state.busy, onClick = {viewModel.open(state.selectedId!!)}) {Text("Retry details")}
            TextButton(enabled = !state.busy, onClick = viewModel::close) { Text("Close") }
        }
    }
}
