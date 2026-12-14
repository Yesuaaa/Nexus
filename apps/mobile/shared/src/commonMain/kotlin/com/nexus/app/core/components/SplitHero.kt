package com.nexus.app.core.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.nexus.app.core.theme.NexusColors
import nexusmobile.shared.generated.resources.Res
import nexusmobile.shared.generated.resources.landing_keyboard
import org.jetbrains.compose.resources.painterResource

@Composable
fun LandingIllustration(modifier: Modifier = Modifier) {
    Image(painterResource(Res.drawable.landing_keyboard), null, modifier, alignment = Alignment.BottomEnd)
}

@Composable
fun SplitHero(
    title: String,
    detail: String = "",
    compact: Boolean = false,
    actions: @Composable () -> Unit = {},
) {
    if (compact) {
        FlowRow(
            Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            itemVerticalAlignment = Alignment.CenterVertically,
            verticalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            Column(Modifier.padding(end = 8.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(title, Modifier.semantics { heading() }, color = NexusColors.HeaderDarkNavy,
                    fontSize = 22.sp, lineHeight = 28.sp, fontWeight = FontWeight.Bold)
                if (detail.isNotBlank()) {
                    Text(detail, color = NexusColors.TextSecondary, fontSize = 14.sp, lineHeight = 20.sp)
                }
            }
            actions()
        }
        return
    }
    Surface(
        modifier = Modifier.fillMaxWidth(),
        color = Color.White,
        shape = RoundedCornerShape(20.dp),
        border = BorderStroke(1.dp, NexusColors.Border),
    ) {
        Column(Modifier.padding(start = 18.dp, end = 12.dp, top = 18.dp, bottom = 6.dp)) {
            Text(title, Modifier.semantics { heading() }, style = MaterialTheme.typography.headlineLarge)
            if (detail.isNotEmpty()) {
                Spacer(Modifier.height(5.dp))
                Text(detail, fontSize = 13.sp, lineHeight = 19.sp, color = NexusColors.TextSecondary)
            }
            Spacer(Modifier.height(8.dp))
            actions()
            LandingIllustration(Modifier.align(Alignment.End).fillMaxWidth(.55f).height(81.dp))
        }
    }
}
