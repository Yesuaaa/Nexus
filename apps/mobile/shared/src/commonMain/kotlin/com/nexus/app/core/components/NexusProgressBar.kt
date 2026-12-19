package com.nexus.app.core.components

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Arrangement
import com.nexus.app.core.theme.NexusDashboardGradient
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.nexus.app.core.theme.NexusColors

@Composable
fun NexusProgressBar(
    progress: Float,
    modifier: Modifier = Modifier,
    trackColor: Color = Color(0xFF94A9CF),
    segments: Int = 1,
    segmentFill: androidx.compose.ui.graphics.Brush = NexusDashboardGradient,
) {
    val fraction = progress.coerceIn(0f, 1f)
    if (segments > 1) {
        Row(
            modifier.fillMaxWidth().height(20.dp)
                .semantics { progressBarRangeInfo = ProgressBarRangeInfo(fraction, 0f..1f) },
            horizontalArrangement = Arrangement.spacedBy(2.dp),
        ) {
            repeat(segments) { index ->
                val filled = (fraction * segments - index).coerceIn(0f, 1f)
                Box(Modifier.weight(1f).fillMaxHeight().clip(RoundedCornerShape(2.dp)).background(trackColor)) {
                    if (filled > 0f)
                        Box(Modifier.fillMaxWidth(filled).fillMaxHeight().background(segmentFill))
                }
            }
        }
        return
    }
    Box(modifier.fillMaxWidth().height(6.dp).clip(RoundedCornerShape(3.dp))
        .background(trackColor)
        .semantics { progressBarRangeInfo = ProgressBarRangeInfo(fraction, 0f..1f) }) {
        Box(Modifier.fillMaxWidth(fraction).fillMaxHeight().background(NexusColors.PrimaryBlue))
    }
}
