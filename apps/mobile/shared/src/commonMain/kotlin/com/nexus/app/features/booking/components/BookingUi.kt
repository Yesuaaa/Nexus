package com.nexus.app.features.booking.components

import com.nexus.app.core.theme.NexusButtonShape
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.WorkOutline
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.SubcomposeAsyncImage
import com.nexus.app.core.components.NexusDropdown
import com.nexus.app.core.components.NexusSkeletonPlaceholder
import com.nexus.app.core.network.ApiEndpoints
import com.nexus.app.core.theme.NexusColors

@Composable
fun PageHeading(title: String, description: String = "") {
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(title, fontSize = 20.sp, lineHeight = 26.sp, fontWeight = FontWeight.SemiBold,
            color = NexusColors.HeaderDarkNavy)
        if (description.isNotEmpty()) Text(description, fontSize = 13.sp, lineHeight = 20.sp,
            color = NexusColors.TextSecondary)
    }
}

@Composable
fun BookingPanel(title: String, content: @Composable ColumnScope.() -> Unit) {
    Card(Modifier.fillMaxWidth(), shape = RoundedCornerShape(18.dp),
        colors = CardDefaults.cardColors(containerColor = com.nexus.app.core.theme.NexusColors.Background),
        elevation = CardDefaults.cardElevation(defaultElevation = 3.dp)) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            if (title.isNotBlank()) Text(title, fontSize = 16.sp, fontWeight = FontWeight.SemiBold, color = NexusColors.HeaderDarkNavy)
            content()
        }
    }
}

@Composable
fun InfoLine(label: String, value: String) {
    Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
        Text(label, fontSize = 11.sp, color = NexusColors.TextSecondary)
        Text(value.ifBlank { "Not provided" }, fontSize = 14.sp, color = NexusColors.TextPrimary)
    }
}

@Composable
fun BookingProgress(step: Int, inverse: Boolean = false) {
    val currentStep = step.coerceIn(1, 4)
    val active = if (inverse) Color.White else NexusColors.PrimaryBlue
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text("STEP $currentStep OF 4", fontSize = 11.sp, fontWeight = FontWeight.Bold,
            color = active.copy(alpha = if (inverse) .78f else 1f))
        Row(Modifier.fillMaxWidth().semantics {
            progressBarRangeInfo = ProgressBarRangeInfo(currentStep / 4f, 0f..1f, 3)
        }, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
            repeat(4) { index ->
                Box(Modifier.weight(1f).height(4.dp).background(
                    if (index < currentStep) active else if (inverse) Color.White.copy(alpha = .28f) else NexusColors.Border,
                    RoundedCornerShape(2.dp)))
            }
        }
    }
}

@Composable
fun RetryNotice(message: String, onRetry: () -> Unit) {
    Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(message, fontSize = 13.sp, color = NexusColors.ErrorRed)
        OutlinedButton(shape = NexusButtonShape, onClick = onRetry) { Text("Retry") }
    }
}

@Composable
fun ServiceImage(
    url: String?,
    description: String?,
    modifier: Modifier = Modifier,
    fallbackIcon: ImageVector = Icons.Outlined.WorkOutline,
) {
    val safeUrl = resolveSafeImageUrl(url)
    Box(modifier.background(NexusColors.SurfaceHover), contentAlignment = Alignment.Center) {
        if (safeUrl == null) {
            Icon(fallbackIcon, description, tint = NexusColors.LinkBlue,
                modifier = Modifier.size(32.dp))
        } else {
            SubcomposeAsyncImage(
                model = safeUrl,
                contentDescription = description, contentScale = ContentScale.Crop,
                modifier = Modifier.fillMaxSize(),
                loading = { NexusSkeletonPlaceholder(Modifier.fillMaxSize()) },
                error = { Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    Icon(fallbackIcon, "Image unavailable", tint = NexusColors.LinkBlue,
                        modifier = Modifier.size(32.dp))
                } }
            )
        }
    }
}

internal fun resolveSafeImageUrl(raw: String?): String? {
    val trimmed = raw?.trim()?.takeIf { it.isNotEmpty() } ?: return null
    if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
        return ApiEndpoints.DEFAULT_BASE_URL + trimmed
    }
    val lower = trimmed.lowercase()
    return if (lower.startsWith("https://") || lower.startsWith("http://")) trimmed else null
}

@Composable
fun FilterMenu(label: String, options: List<Pair<String, String>>, enabled: Boolean = true, modifier: Modifier = Modifier,
    onSelect: (String) -> Unit) {
    NexusDropdown(label, options, options.firstOrNull { it.second == label }?.first, onSelect, modifier.widthIn(max = 240.dp), enabled)
}

@Composable
fun BookingContinueButton(
    onClick: () -> Unit,
    enabled: Boolean = true,
    modifier: Modifier = Modifier
) {
    Button(
        onClick = onClick,
        enabled = enabled,
        modifier = modifier.heightIn(min = 44.dp),
        shape = NexusButtonShape,
        colors = ButtonDefaults.buttonColors(
            containerColor = NexusColors.PrimaryBlue,
            contentColor = Color.White,
            disabledContainerColor = NexusColors.PrimaryBlue.copy(alpha = 0.5f),
            disabledContentColor = Color.White
        )
    ) {
        Text("Continue  \u2192", color = Color.White, fontSize = 14.sp, fontWeight = FontWeight.Bold)
    }
}
