package com.nexus.app.features.legal

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties

data class LegalSection(val title: String, val paragraphs: List<String>)
data class LegalDocument(val title: String, val summary: String, val sections: List<LegalSection>)

@Composable
fun LegalLinks() {
    var selected by remember { mutableStateOf<LegalDocument?>(null) }
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        legalDocuments.forEach { document ->
            TextButton(onClick = { selected = document }) { Text(document.title) }
        }
    }
    selected?.let { document -> LegalScreen(document) { selected = null } }
}

@Composable
fun LegalScreen(document: LegalDocument, close: () -> Unit) {
    Dialog(onDismissRequest = close, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Surface(Modifier.fillMaxSize()) {
            Column(Modifier.windowInsetsPadding(WindowInsets.safeDrawing).padding(20.dp)) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text(document.title, Modifier.weight(1f), style = MaterialTheme.typography.titleLarge)
                    TextButton(onClick = close) { Text("Close") }
                }
                Column(Modifier.weight(1f).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(16.dp)) {
                    Text(document.summary)
                    document.sections.forEach { section ->
                        Text(section.title, style = MaterialTheme.typography.titleMedium)
                        section.paragraphs.forEach { Text(it, style = MaterialTheme.typography.bodyMedium) }
                    }
                }
            }
        }
    }
}
