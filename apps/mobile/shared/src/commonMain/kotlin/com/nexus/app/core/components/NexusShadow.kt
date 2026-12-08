package com.nexus.app.core.components

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import com.nexus.app.core.theme.NexusColors

/** Subtle elevation shadow aligned to the 8dp dropdown surface bounds without detached bars. */
internal fun Modifier.dropdownShadow(): Modifier = shadow(
    elevation = 3.dp,
    shape = RoundedCornerShape(8.dp),
    ambientColor = NexusColors.PrimaryBlue.copy(alpha = .08f),
    spotColor = Color.Black.copy(alpha = .12f),
)
