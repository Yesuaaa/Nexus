package com.nexus.app.core.components

import com.nexus.app.core.theme.NexusButtonShape
import com.nexus.app.core.theme.NexusButtonHeight
import com.nexus.app.core.theme.NexusCompactButtonHeight
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.nexus.app.core.theme.NexusColors

enum class NexusButtonVariant {
    PRIMARY,
    OUTLINE
}

@Composable
fun NexusButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    variant: NexusButtonVariant = NexusButtonVariant.PRIMARY,
    enabled: Boolean = true,
    loading: Boolean = false,
    compact: Boolean = false,
    fillWidth: Boolean = true,
) {
    val buttonModifier = modifier
        .then(if (fillWidth) Modifier.fillMaxWidth() else Modifier)
        .heightIn(min = if (compact && !fillWidth) NexusCompactButtonHeight else NexusButtonHeight)

    if (variant == NexusButtonVariant.PRIMARY) {
        Button(
            onClick = onClick,
            modifier = buttonModifier,
            enabled = enabled && !loading,
            shape = NexusButtonShape,
            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
            colors = ButtonDefaults.buttonColors(
                containerColor = NexusColors.ConverynBlue,
                contentColor = Color.White,
                disabledContainerColor = NexusColors.ConverynBlue.copy(alpha = 0.5f),
                disabledContentColor = Color.White.copy(alpha = 0.7f)
            )
        ) {
            ButtonContent(text = text, loading = loading, textColor = Color.White, compact = compact)
        }
    } else {
        OutlinedButton(
            onClick = onClick,
            modifier = buttonModifier,
            enabled = enabled && !loading,
            shape = NexusButtonShape,
            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
            border = BorderStroke(1.dp, NexusColors.ConverynBlue.copy(alpha = if (enabled && !loading) 1f else 0.5f)),
            colors = ButtonDefaults.outlinedButtonColors(
                contentColor = NexusColors.ConverynBlue
            )
        ) {
            ButtonContent(text = text, loading = loading, textColor = NexusColors.ConverynBlue, compact = compact)
        }
    }
}

@Composable
private fun ButtonContent(
    text: String,
    loading: Boolean,
    textColor: Color,
    compact: Boolean
) {
    Box(contentAlignment = Alignment.Center) {
        if (loading) {
            CircularProgressIndicator(
                modifier = Modifier.size(20.dp),
                color = textColor,
                strokeWidth = 2.dp
            )
        } else {
            Text(
                text = text,
                fontSize = if (compact) 14.sp else 15.sp,
                fontWeight = FontWeight.SemiBold,
                color = textColor
            )
        }
    }
}

