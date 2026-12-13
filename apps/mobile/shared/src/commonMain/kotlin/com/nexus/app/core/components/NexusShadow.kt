package com.nexus.app.core.components

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import com.nexus.app.core.theme.NexusButtonShape

/** A soft outline shadow, shared by select triggers instead of a painted strip. */
internal fun Modifier.dropdownShadow(): Modifier = shadow(
    elevation = 4.dp,
    shape = NexusButtonShape,
    clip = false,
    ambientColor = Color.Black.copy(alpha = .08f),
    spotColor = Color.Black.copy(alpha = .12f),
)
