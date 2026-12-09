package com.nexus.app.features.services.components

import com.nexus.app.core.components.NexusButton
import com.nexus.app.core.components.SplitHero
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import com.nexus.app.core.theme.NexusColors
import com.nexus.app.features.booking.components.BookingProgress

@Composable
fun ServicesHero(onBookedRequests: () -> Unit = {}, onDrafts: () -> Unit = {}, draftCount: Int = 0, step: Int = 1) {
    if (step == 1) {
        SplitHero("Services", "Discover digital services for your next project.") {
            BookingProgress(step)
            NexusButton("My booked requests  →", onBookedRequests, fillWidth = false)
            TextButton(onClick = onDrafts) { Text("Drafts ($draftCount)  →") }
        }
        return
    }
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        BookingProgress(step)
        Text(if (step == 2) "Choose Your Package" else "Share Your Requirements",
            style = MaterialTheme.typography.headlineMedium)
        Text(if (step == 2) "Choose a package for your project." else "Tell us what you need from your team.",
            color = NexusColors.TextSecondary)
    }
}
