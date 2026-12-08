package com.nexus.app.features.services.components

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.nexus.app.core.theme.NexusColors
import com.nexus.app.core.theme.NexusCardShape
import com.nexus.app.core.theme.NexusButtonShape
import com.nexus.app.features.booking.components.BookingProgress

@Composable
fun ServicesHero(onBookedRequests: () -> Unit = {}, onDrafts: () -> Unit = {}, draftCount: Int = 0, step: Int = 1) {
    val title = when (step) { 2 -> "Choose Your Package"; 3 -> "Share Your Requirements"; else -> "Build Your Brand with Converyn" }
    val description = when (step) {
        2 -> "Find the right package for your goals, with clear pricing and everything you need to get started."
        3 -> "Help us understand what you need so we can shape the right solution."
        else -> "Discover digital services crafted to amplify your presence and turn ideas into business impact."
    }
    Surface(Modifier.fillMaxWidth(), color = NexusColors.PrimaryBlue, shape = NexusCardShape, shadowElevation = 3.dp) {
        Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            if (step in 2..3) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text("SERVICES", color = Color.White.copy(alpha = .8f), fontSize = 10.sp, fontWeight = FontWeight.Bold)
                    Text("STEP $step OF 3", color = Color.White.copy(alpha = .8f), fontSize = 10.sp, fontWeight = FontWeight.Bold)
                }
                LinearProgressIndicator(progress = { step / 3f }, modifier = Modifier.fillMaxWidth().height(3.dp),
                    color = Color.White, trackColor = Color.White.copy(alpha = .25f))
            } else BookingProgress(step, inverse = true)
            Column(verticalArrangement = Arrangement.spacedBy(5.dp)) {
                Text(title, fontSize = 20.sp, lineHeight = 26.sp,
                    fontWeight = FontWeight.Bold, color = Color.White)
                Text(description,
                    fontSize = 13.sp, lineHeight = 20.sp, color = Color.White.copy(alpha = .88f))
            }
            if (step == 1) {
            Button(onClick = onBookedRequests, shape = NexusButtonShape,
                modifier = Modifier.height(36.dp), contentPadding = PaddingValues(horizontal = 14.dp, vertical = 6.dp),
                colors = ButtonDefaults.buttonColors(containerColor = Color.White, contentColor = NexusColors.PrimaryBlue)) {
                Text("My booked requests  →", fontSize = 13.sp, fontWeight = FontWeight.Medium)
            }
            TextButton(onClick = onDrafts, shape = NexusButtonShape,
                contentPadding = PaddingValues(horizontal = 4.dp, vertical = 0.dp),
                colors = ButtonDefaults.textButtonColors(contentColor = Color.White)) {
                Text("Drafts ($draftCount)  →", fontSize = 13.sp)
            }
            }
        }
    }
}
