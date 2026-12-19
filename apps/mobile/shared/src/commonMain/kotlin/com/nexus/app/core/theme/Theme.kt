package com.nexus.app.core.theme

import nexusmobile.shared.generated.resources.sora_medium
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import org.jetbrains.compose.resources.Font
import nexusmobile.shared.generated.resources.Res
import nexusmobile.shared.generated.resources.inter

object AppAppearanceState {
    private val _isDark = MutableStateFlow(false)
    val isDark: StateFlow<Boolean> = _isDark.asStateFlow()

    fun setAppearance(appearance: String) {
        _isDark.value = appearance.equals("dark", ignoreCase = true)
    }

    fun reset() {
        _isDark.value = false
    }
}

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
    outlineVariant = Color(0xFFE2E8F0),
    error = NexusColors.ErrorRed
)

private val DarkColorScheme = darkColorScheme(
    primary = Color(0xFF60A5FA),
    onPrimary = Color(0xFF0B1D39),
    primaryContainer = Color(0xFF1E3A5F),
    onPrimaryContainer = Color(0xFFE0ECFF),
    secondary = NexusColors.AccentCyan,
    onSecondary = Color(0xFF06202C),
    background = Color(0xFF0B1220),
    onBackground = Color(0xFFF1F5F9),
    surface = Color(0xFF111B2E),
    onSurface = Color(0xFFF1F5F9),
    surfaceVariant = Color(0xFF1A2740),
    onSurfaceVariant = Color(0xFF94A3B8),
    outline = Color(0xFF334155),
    outlineVariant = Color(0xFF243247),
    error = Color(0xFFF87171)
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
    darkTheme: Boolean = false,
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
        colorScheme = if (darkTheme) DarkColorScheme else LightColorScheme,
        typography = typography,
        shapes = NexusShapes,
        content = content
    )
}
