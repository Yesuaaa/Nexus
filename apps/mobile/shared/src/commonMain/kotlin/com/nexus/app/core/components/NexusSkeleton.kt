package com.nexus.app.core.components

import androidx.compose.animation.core.*
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Surface
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.*
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.nexus.app.core.theme.NexusColors

enum class SkeletonLayout {
    DASHBOARD, SERVICES, REQUESTS, PROJECTS, CALENDAR, DETAIL, FORM,
    INBOX, CHAT, NOTIFICATIONS, BILLING, PROFILE, SPECIALISTS
}

private val LocalSkeletonAlpha = staticCompositionLocalOf { 1f }

/** For thumbnails and file previews: reserves the same bounds as the image. */
@Composable
fun NexusSkeletonPlaceholder(modifier: Modifier = Modifier) {
    val transition = rememberInfiniteTransition(label = "Image skeleton")
    val alpha by transition.animateFloat(initialValue = .45f, targetValue = .9f,
        animationSpec = infiniteRepeatable(tween(900), RepeatMode.Reverse), label = "Image opacity")
    Box(modifier.background(NexusColors.Border.copy(alpha = alpha), RoundedCornerShape(8.dp))
        .clearAndSetSemantics { contentDescription = "Loading preview" })
}

/** One animation drives all the placeholders in a page. No fake loading delay. */
@Composable
fun NexusSkeletonContent(layout: SkeletonLayout, modifier: Modifier = Modifier) {
    val transition = rememberInfiniteTransition(label = "Skeleton pulse")
    val alpha by transition.animateFloat(
        initialValue = .45f, targetValue = .9f,
        animationSpec = infiniteRepeatable(tween(900), RepeatMode.Reverse), label = "Skeleton opacity"
    )
    CompositionLocalProvider(LocalSkeletonAlpha provides alpha) {
        Column(modifier.fillMaxWidth().clearAndSetSemantics {
            contentDescription = "Loading ${layout.name.lowercase().replace('_', ' ')}"
            progressBarRangeInfo = ProgressBarRangeInfo.Indeterminate
        }, verticalArrangement = Arrangement.spacedBy(16.dp)) {
            when (layout) {
                SkeletonLayout.DASHBOARD -> {
                    SkeletonLines(title = .85f)
                    SkeletonPanel { SkeletonLines(); SkeletonActions() }
                    SkeletonPanel { SkeletonLines(); SkeletonPanel { SkeletonLines(); SkeletonBlock(120.dp, 36.dp) } }
                    repeat(2) { SkeletonLines(); repeat(2) { SkeletonPanel { SkeletonProjectRow() } } }
                    SkeletonPanel { SkeletonLines(); SkeletonActions() }
                    SkeletonPanel { SkeletonPersonRow() }
                }
                SkeletonLayout.SERVICES -> {
                    SkeletonPanel {
                        SkeletonBlock(80.dp, 12.dp)
                        Row(horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                            repeat(4) { SkeletonBlock(height = 4.dp, modifier = Modifier.weight(1f)) }
                        }
                        SkeletonLines(title = .9f)
                        SkeletonBlock(160.dp, 44.dp)
                    }
                    SkeletonBlock(height = 44.dp); SkeletonBlock(height = 44.dp)
                    repeat(3) {
                        Row(horizontalArrangement = Arrangement.spacedBy(20.dp)) {
                            repeat(2) { SkeletonPanel(Modifier.weight(1f)) {
                                SkeletonBlock(36.dp, 36.dp); Spacer(Modifier.height(32.dp)); SkeletonLines(); SkeletonBlock(height = 20.dp)
                            } }
                        }
                    }
                }
                SkeletonLayout.REQUESTS, SkeletonLayout.PROJECTS -> {
                    SkeletonLines()
                    if (layout == SkeletonLayout.REQUESTS) SkeletonBlock(height = 48.dp)
                    SkeletonPanel {
                        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                            repeat(if (layout == SkeletonLayout.REQUESTS) 4 else 3) {
                                Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally,
                                    verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                    SkeletonBlock(32.dp, 28.dp); SkeletonBlock(height = 10.dp)
                                }
                            }
                        }
                    }
                    SkeletonBlock(height = 48.dp); SkeletonBlock(height = 40.dp)
                    SkeletonActions(height = 32.dp)
                    repeat(3) { SkeletonPanel {
                        if (layout == SkeletonLayout.PROJECTS) SkeletonProjectRow() else {
                            SkeletonLines(); SkeletonActions(height = 22.dp)
                        }
                    } }
                }
                SkeletonLayout.CALENDAR -> {
                    SkeletonBlock(150.dp, 26.dp); SkeletonBlock(height = 48.dp)
                    SkeletonPanel {
                        SkeletonActions(height = 24.dp)
                        repeat(6) {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                repeat(7) { SkeletonBlock(24.dp, 28.dp) }
                            }
                        }
                        SkeletonBlock(height = 14.dp)
                    }
                    repeat(3) { SkeletonPanel { SkeletonLines(); SkeletonPersonRow() } }
                }
                SkeletonLayout.INBOX, SkeletonLayout.NOTIFICATIONS -> {
                    SkeletonLines()
                    if (layout == SkeletonLayout.INBOX) { SkeletonBlock(height = 44.dp); SkeletonActions() }
                    repeat(5) { SkeletonPanel {
                        if (layout == SkeletonLayout.INBOX) SkeletonPersonRow() else SkeletonLines()
                    } }
                }
                SkeletonLayout.SPECIALISTS -> {
                    repeat(3) { SkeletonPanel { SkeletonPersonRow(); SkeletonBlock(110.dp, 32.dp) } }
                }
                SkeletonLayout.CHAT -> {
                    SkeletonPersonRow(); SkeletonBlock(height = 1.dp)
                    repeat(5) { index ->
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = if (index % 2 == 0) Arrangement.Start else Arrangement.End) {
                            SkeletonPanel(Modifier.fillMaxWidth(.8f)) { SkeletonLines() }
                        }
                    }
                    SkeletonBlock(height = 48.dp)
                }
                SkeletonLayout.BILLING -> {
                    SkeletonLines()
                    SkeletonPanel { SkeletonLines(); SkeletonBlock(height = 60.dp); SkeletonActions() }
                    SkeletonActions(); repeat(3) { SkeletonPanel { SkeletonLines(); SkeletonActions(height = 24.dp) } }
                }
                SkeletonLayout.PROFILE -> {
                    SkeletonBlock(height = 120.dp)
                    SkeletonBlock(72.dp, 72.dp, circle = true); SkeletonLines()
                    repeat(3) { SkeletonPanel { SkeletonLines(); SkeletonPersonRow() } }
                }
                SkeletonLayout.DETAIL, SkeletonLayout.FORM -> {
                    SkeletonBlock(160.dp, 18.dp); SkeletonLines(title = .85f)
                    repeat(3) { SkeletonPanel {
                        SkeletonBlock(130.dp, 18.dp)
                        repeat(3) {
                            if (layout == SkeletonLayout.FORM) SkeletonBlock(height = 48.dp) else SkeletonLines()
                        }
                    } }
                    SkeletonActions()
                }
            }
        }
    }
}

@Composable
fun NexusSkeletonPage(layout: SkeletonLayout, modifier: Modifier = Modifier) {
    val collection = layout == SkeletonLayout.REQUESTS || layout == SkeletonLayout.PROJECTS
    NexusSkeletonContent(layout, modifier.fillMaxSize().background(if (collection)
        NexusCollectionStyle.Background else NexusColors.SurfaceLight)
        .verticalScroll(rememberScrollState())
        .padding(start = if (layout == SkeletonLayout.SERVICES) 24.dp else if (collection) 16.dp else 20.dp,
            end = if (layout == SkeletonLayout.SERVICES) 24.dp else if (collection) 16.dp else 20.dp,
            top = if (collection) 16.dp else 22.dp, bottom = 24.dp + LocalNexusBottomPadding.current))
}

@Composable
private fun SkeletonBlock(width: Dp? = null, height: Dp = 14.dp, modifier: Modifier = Modifier, circle: Boolean = false) {
    Box(modifier.then(if (width == null) Modifier.fillMaxWidth() else Modifier.width(width)).height(height)
        .background(NexusColors.Border.copy(alpha = LocalSkeletonAlpha.current),
            if (circle) CircleShape else RoundedCornerShape(6.dp)))
}

@Composable
private fun SkeletonLines(title: Float = .65f) {
    Column(verticalArrangement = Arrangement.spacedBy(9.dp)) {
        SkeletonBlock(height = 18.dp, modifier = Modifier.fillMaxWidth(title))
        SkeletonBlock(modifier = Modifier.fillMaxWidth(.85f))
        SkeletonBlock(modifier = Modifier.fillMaxWidth(.55f))
    }
}

@Composable
private fun SkeletonPanel(modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) {
    Surface(modifier.fillMaxWidth(), color = NexusColors.Background, shape = RoundedCornerShape(14.dp), border = BorderStroke(1.dp, NexusColors.Border)) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(14.dp), content = content)
    }
}

@Composable
private fun SkeletonActions(height: Dp = 44.dp) {
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { repeat(2) { SkeletonBlock(height = height, modifier = Modifier.weight(1f)) } }
}

@Composable
private fun SkeletonPersonRow() {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        SkeletonBlock(40.dp, 40.dp, circle = true)
        Box(Modifier.weight(1f)) { SkeletonLines() }
    }
}

@Composable
private fun SkeletonProjectRow() {
    SkeletonLines(); SkeletonBlock(height = 4.dp); SkeletonActions(height = 16.dp)
}
