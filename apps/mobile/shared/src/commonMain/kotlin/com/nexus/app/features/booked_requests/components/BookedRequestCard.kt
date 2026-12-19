package com.nexus.app.features.booked_requests.components

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.nexus.app.core.components.StatusBadge
import com.nexus.app.core.theme.NexusClientCardShape
import com.nexus.app.core.theme.NexusColors
import com.nexus.app.features.booking.model.RequestRecord

@Composable
fun BookedRequestCard(request: RequestRecord, onClick: () -> Unit, enabled: Boolean = true) {
    Card(onClick = onClick, enabled = enabled, modifier = Modifier.fillMaxWidth(),
        colors = CardDefaults.cardColors(containerColor = Color.White), shape = NexusClientCardShape,
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(request.title.ifBlank { request.service.name }, Modifier.weight(1f), fontSize = 15.sp,
                    lineHeight = 21.sp, fontWeight = FontWeight.SemiBold, color = NexusColors.HeaderDarkNavy)
                Text("View", fontSize = 13.sp, color = NexusColors.PrimaryBlue)
            }
            Text(request.service.name + " · " + (request.packageName ?: "Standard service"),
                fontSize = 13.sp, lineHeight = 19.sp, color = NexusColors.TextSecondary)
            request.referenceNumber?.let { Text(it, fontSize = 12.sp, color = NexusColors.TextSecondary) }
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                StatusBadge(request.status)
                Text(request.createdAt.take(10), fontSize = 12.sp, color = NexusColors.TextSecondary)
            }
        }
    }
}
