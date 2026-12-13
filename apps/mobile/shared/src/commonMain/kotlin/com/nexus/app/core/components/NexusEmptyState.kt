package com.nexus.app.core.components

import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.nexus.app.core.theme.NexusColors
import org.jetbrains.compose.resources.DrawableResource
import org.jetbrains.compose.resources.painterResource

/** Decorative artwork stays quieter than the accompanying message and action. */
@Composable
fun NexusEmptyIllustration(
    illustration: DrawableResource,
    modifier: Modifier = Modifier,
    size: Dp = 64.dp,
) {
    Image(
        painter = painterResource(illustration),
        contentDescription = null,
        modifier = modifier.size(size),
        contentScale = ContentScale.Fit,
        alpha = 0.55f,
    )
}

@Composable
fun NexusEmptyState(
    illustration: DrawableResource,
    description: String,
    modifier: Modifier = Modifier,
    title: String? = null,
    compact: Boolean = false,
) {
    Row(
        modifier = modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        NexusEmptyIllustration(illustration, size = if (compact) 48.dp else 64.dp)
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            title?.let {
                Text(it, fontSize = 14.sp, lineHeight = 20.sp,
                    fontWeight = FontWeight.SemiBold, color = NexusColors.TextPrimary)
            }
            Text(description, fontSize = 13.sp, lineHeight = 20.sp,
                color = NexusColors.TextSecondary)
        }
    }
}
