package com.nexus.app.core.components

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.tween
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.unit.dp

/** Slide only the cards belonging to a tab; the surrounding page stays still. */
@Composable
fun <T> NexusSlidingContent(
    targetState: T,
    tabIndex: (T) -> Int,
    modifier: Modifier = Modifier,
    content: @Composable ColumnScope.(T) -> Unit,
) {
    AnimatedContent(
        targetState = targetState,
        modifier = modifier.fillMaxWidth().clipToBounds(),
        contentKey = tabIndex,
        transitionSpec = {
            val direction = if (tabIndex(targetState) >= tabIndex(initialState)) 1 else -1
            slideInHorizontally(tween(240, easing = FastOutSlowInEasing)) { it * direction } togetherWith
                slideOutHorizontally(tween(240, easing = FastOutSlowInEasing)) { -it * direction }
        },
        label = "Tab cards",
    ) { visible ->
        Column(Modifier.fillMaxWidth().padding(3.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
            content(visible)
        }
    }
}
