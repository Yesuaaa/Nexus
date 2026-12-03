package com.nexus.app.core.components

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearOutSlowInEasing
import androidx.compose.animation.core.tween
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.TextUnit
import kotlin.math.roundToInt

/** Animates real totals from zero on entry and from the current value on refresh.
 * The device animation duration scale is respected; zero totals stay at zero.
 */
@Composable
fun NexusCountUp(
    count: Int,
    modifier: Modifier = Modifier,
    color: Color = Color.Unspecified,
    fontSize: TextUnit = TextUnit.Unspecified,
    fontWeight: FontWeight? = null,
    lineHeight: TextUnit = TextUnit.Unspecified,
) {
    val value = remember { Animatable(0f) }
    LaunchedEffect(count) {
        value.animateTo(count.coerceAtLeast(0).toFloat(), tween(850, easing = LinearOutSlowInEasing))
    }
    Text(
        text = value.value.roundToInt().coerceAtLeast(0).toString(),
        // Announce the actual total, rather than every intermediate animation frame.
        modifier = modifier.clearAndSetSemantics { contentDescription = count.coerceAtLeast(0).toString() },
        color = color, fontSize = fontSize, fontWeight = fontWeight, lineHeight = lineHeight,
        style = LocalTextStyle.current.copy(fontFeatureSettings = "tnum"),
    )
}
