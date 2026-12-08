package com.nexus.app.core.theme

import androidx.compose.ui.graphics.Color

object NexusColors {
    val isDark get() = com.nexus.app.core.config.UserPreferences.current.appearance == "dark"
    private val dark get() = isDark
    // Primary & Accent Brand Tokens (Converyn / Figma Exact)
    val ConverynBlue = Color(0xFF203F8C)
    val LinkBlue get() = if (dark) Color(0xFFAFC6FF) else ConverynBlue
    val PrimaryBlue = Color(0xFF253E92)
    val ServiceCardNavy = Color(0xFF1E3A78)
    val HeaderDarkNavy = Color(0xFF1B2A4A)
    val AccentCyan = Color(0xFF14B8A6)
    val AccentCyanLight = Color(0xFF22D3EE)

    // Surfaces & Backgrounds
    val Background get() = if (dark) Color(0xFF0F172A) else Color(0xFFFFFFFF)
    val SurfaceLight get() = if (dark) Color(0xFF172238) else Color(0xFFF8FAFC)
    val SurfaceHover get() = if (dark) Color(0xFF25344F) else Color(0xFFE9EEF7)
    val Border get() = if (dark) Color(0xFF3B4B65) else Color(0xFFE2E8F0)

    // Typography
    val TextPrimary get() = if (dark) Color(0xFFF1F5F9) else Color(0xFF1E293B)
    val TextSecondary get() = if (dark) Color(0xFFB6C2D4) else Color(0xFF64748B)
    val TextMuted get() = if (dark) Color(0xFF9DADC4) else Color(0xFF94A3B8)
    val TextWhite = Color(0xFFFFFFFF)

    // Status Badges & Pills
    val StatusPendingBg = Color(0xFFFEF3C7)
    val StatusPendingText = Color(0xFF92400E)

    val StatusReviewBg = Color(0xFFDBEAFE)
    val StatusReviewText = Color(0xFF1E40AF)

    val StatusClosedBg = Color(0xFFDCFCE7)
    val StatusClosedText = Color(0xFF166534)

    val StatusCancelledBg = Color(0xFFF1F5F9)
    val StatusCancelledText = Color(0xFF475569)

    // Alerts & Input Errors
    val ErrorRed = Color(0xFFDC2626)
    val ErrorLightBg = Color(0xFFFEE2E2)
}

