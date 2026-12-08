package com.nexus.app.features.services.components

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.nexus.app.core.theme.NexusColors
import com.nexus.app.core.theme.NexusButtonShape
import com.nexus.app.features.booking.components.BookingProgress

@Composable
fun ServicesHero(onBookedRequests: () -> Unit = {}, onDrafts: () -> Unit = {}, draftCount: Int = 0, step: Int = 1) {
    val title = when (step) {
        2 -> "Choose Your Package"
        3 -> "Project Requirements"
        4 -> "Who would you like to work with?"
        else -> "Build Your Brand with Converyn"
    }
    val description = when (step) {
        2 -> "Find the right package for your goals. We'll help bring your vision to life."
        3 -> "Share your goals, requirements, and expected timeline so we can understand your project."
        4 -> "Choose a preferred specialist or let the department match the right team member for your project."
        else -> "Discover digital services crafted to amplify your presence and turn ideas into business impact."
    }
    Surface(Modifier.fillMaxWidth(), color = NexusColors.LinkBlue, shape = RoundedCornerShape(20.dp), shadowElevation = 5.dp) {
        Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            BookingProgress(step, inverse = true)
            Column(verticalArrangement = Arrangement.spacedBy(5.dp)) {
                Text(title, fontSize = 20.sp, lineHeight = 26.sp,
                    fontWeight = FontWeight.Bold, color = Color.White)
                Text(description,
                    fontSize = 13.sp, lineHeight = 20.sp, color = Color.White.copy(alpha = .88f))
            }
            if (step == 1) {
            Button(onClick = onBookedRequests, shape = RoundedCornerShape(6.dp),
                modifier = Modifier.height(36.dp), contentPadding = PaddingValues(horizontal = 14.dp, vertical = 6.dp),
                colors = ButtonDefaults.buttonColors(containerColor = com.nexus.app.core.theme.NexusColors.Background, contentColor = NexusColors.PrimaryBlue)) {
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
