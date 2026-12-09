package com.nexus.app.features.legal.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.nexus.app.core.config.BuildInfo
import com.nexus.app.core.theme.NexusButtonShape
import com.nexus.app.core.theme.NexusCardShape

@Composable
fun AboutScreen(
    onBack: () -> Unit,
    onPrivacyPolicy: () -> Unit,
    onTermsOfUse: () -> Unit,
) {
    val uriHandler = LocalUriHandler.current
    val supportEmail = runCatching { BuildInfo.supportEmail }.getOrDefault("support@converyn.test")

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .verticalScroll(rememberScrollState())
            .padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            IconButton(onClick = onBack) {
                Icon(Icons.AutoMirrored.Outlined.ArrowBack, "Back")
            }
            Text("About Converyn", fontSize = 20.sp, fontWeight = FontWeight.SemiBold)
        }
        Surface(shape = NexusCardShape, color = MaterialTheme.colorScheme.surface) {
            Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Converyn Client Portal", fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
                Text(
                    "Manage service requests, department consultations, real-time messaging, deliverables, and Xendit invoice billing in one workspace.",
                    fontSize = 13.sp,
                    lineHeight = 20.sp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }
        Surface(shape = NexusCardShape, color = MaterialTheme.colorScheme.surface) {
            Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("Support & Legal", fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
                Text("Support contact: $supportEmail", fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                OutlinedButton(
                    onClick = { runCatching { uriHandler.openUri("mailto:$supportEmail") } },
                    modifier = Modifier.fillMaxWidth(),
                    shape = NexusButtonShape
                ) { Text("Email support") }
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(onClick = onPrivacyPolicy, modifier = Modifier.weight(1f), shape = NexusButtonShape) {
                        Text("Privacy Policy", fontSize = 12.sp)
                    }
                    OutlinedButton(onClick = onTermsOfUse, modifier = Modifier.weight(1f), shape = NexusButtonShape) {
                        Text("Terms of Use", fontSize = 12.sp)
                    }
                }
            }
        }
    }
}
