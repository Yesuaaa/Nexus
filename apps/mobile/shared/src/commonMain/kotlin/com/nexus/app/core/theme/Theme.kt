package com.nexus.app.core.theme

import nexusmobile.shared.generated.resources.sora_medium
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.dp
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.font.FontFamily
import org.jetbrains.compose.resources.Font
import nexusmobile.shared.generated.resources.Res
import nexusmobile.shared.generated.resources.inter

private val LightColorScheme = lightColorScheme(
    primary = NexusColors.ConverynBlue,
    onPrimary = NexusColors.TextWhite,
    primaryContainer = NexusColors.SurfaceHover,
    onPrimaryContainer = NexusColors.PrimaryBlue,
    secondary = NexusColors.AccentCyan,
    onSecondary = NexusColors.TextWhite,
    background = NexusColors.Background,
    onBackground = NexusColors.TextPrimary,
    surface = NexusColors.Background,
    onSurface = NexusColors.TextPrimary,
    surfaceVariant = NexusColors.SurfaceLight,
    onSurfaceVariant = NexusColors.TextSecondary,
    outline = NexusColors.Border,
    error = NexusColors.ErrorRed
)

val NexusShapes = Shapes(
    extraSmall = NexusButtonShape,
    small = NexusButtonShape,
    medium = NexusCardShape,
    large = NexusCardShape,
    extraLarge = NexusCardShape,
)

@Composable
fun NexusTheme(
    content: @Composable () -> Unit
) {
    val inter = FontFamily(Font(Res.font.inter))
    val sora = FontFamily(Font(Res.font.sora_medium, FontWeight.Medium))
    val typography = NexusTypography.copy(
        headlineLarge = NexusTypography.headlineLarge.copy(fontFamily = sora, fontWeight = FontWeight.Medium),
        headlineMedium = NexusTypography.headlineMedium.copy(fontFamily = sora, fontWeight = FontWeight.Medium),
        titleLarge = NexusTypography.titleLarge.copy(fontFamily = sora, fontWeight = FontWeight.Medium),
        titleMedium = NexusTypography.titleMedium.copy(fontFamily = inter),
        titleSmall = NexusTypography.titleSmall.copy(fontFamily = inter),
        bodyLarge = NexusTypography.bodyLarge.copy(fontFamily = inter),
        bodyMedium = NexusTypography.bodyMedium.copy(fontFamily = inter),
        bodySmall = NexusTypography.bodySmall.copy(fontFamily = inter),
        labelLarge = NexusTypography.labelLarge.copy(fontFamily = inter),
        labelMedium = NexusTypography.labelMedium.copy(fontFamily = inter),
        labelSmall = NexusTypography.labelSmall.copy(fontFamily = inter)
    )
    MaterialTheme(
        colorScheme = LightColorScheme,
        typography = typography,
        shapes = NexusShapes,
        content = content
    )
}

