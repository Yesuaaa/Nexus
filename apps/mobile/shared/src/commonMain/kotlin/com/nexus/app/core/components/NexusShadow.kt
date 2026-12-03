package com.nexus.app.core.components

import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp

/** Draws only below the trigger; no platform shadow can bleed above it. */
internal fun Modifier.dropdownShadow(): Modifier = drawWithContent {
    val depth = 6.dp.toPx()
    drawRoundRect(brush = Brush.verticalGradient(listOf(Color.Black.copy(alpha = .14f), Color.Transparent),
        startY = size.height, endY = size.height + depth),
        topLeft = Offset(4.dp.toPx(), size.height - 1.dp.toPx()),
        size = Size((size.width - 8.dp.toPx()).coerceAtLeast(0f), depth + 1.dp.toPx()),
        cornerRadius = CornerRadius(4.dp.toPx()))
    drawContent()
}
