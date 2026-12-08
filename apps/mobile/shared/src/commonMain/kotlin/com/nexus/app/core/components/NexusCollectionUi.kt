package com.nexus.app.core.components

import androidx.compose.foundation.background
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.KeyboardArrowDown
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.nexus.app.core.theme.NexusColors

object NexusCollectionStyle {
    val Background get() = if (NexusColors.isDark) NexusColors.SurfaceLight else Color(0xFFF1F4FC)
    val Ink get() = if (NexusColors.isDark) NexusColors.TextPrimary else Color(0xFF0C234A)
    val Muted get() = if (NexusColors.isDark) NexusColors.TextSecondary else Color(0xFF64789C)
    val Divider get() = if (NexusColors.isDark) NexusColors.Border else Color(0xFFE4EAF7)
}

@Composable
fun NexusCollectionStats(items: List<Pair<Int, String>>) {
    Surface(Modifier.fillMaxWidth().shadow(8.dp, RoundedCornerShape(18.dp),
        ambientColor = NexusColors.PrimaryBlue.copy(alpha = .07f), spotColor = NexusColors.PrimaryBlue.copy(alpha = .07f)),
        shape = RoundedCornerShape(18.dp), color = NexusColors.Background) {
        Row(Modifier.height(IntrinsicSize.Min).padding(vertical = 12.dp)) {
            items.forEachIndexed { index, (count, label) ->
                if (index > 0) VerticalDivider(Modifier.fillMaxHeight(), color = NexusCollectionStyle.Divider)
                Column(Modifier.weight(1f).padding(horizontal = 4.dp, vertical = 3.dp),
                    horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(3.dp)) {
                    NexusCountUp(count, color = NexusCollectionStyle.Ink, fontSize = 28.sp, lineHeight = 34.sp, fontWeight = FontWeight.SemiBold)
                    Text(label, color = NexusCollectionStyle.Muted, fontSize = 10.sp, lineHeight = 14.sp,
                        textAlign = TextAlign.Center)
                }
            }
        }
    }
}

@Composable
fun NexusFilterTabs(options: List<Pair<String, String>>, selected: String, onSelect: (String) -> Unit) {
    Surface(Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp), color = NexusColors.SurfaceHover) {
        BoxWithConstraints(Modifier.padding(4.dp)) {
            val tabWidth = maxWidth / options.size.coerceAtLeast(1)
            val selectedIndex = options.indexOfFirst { it.first == selected }
            val offset by animateDpAsState(tabWidth * selectedIndex.coerceAtLeast(0),
                tween(240, easing = FastOutSlowInEasing), label = "Selected filter")
            if (selectedIndex >= 0) Surface(Modifier.offset(x = offset).width(tabWidth).height(36.dp),
                shape = RoundedCornerShape(9.dp), color = NexusColors.Background, shadowElevation = 2.dp) {}
            Row(Modifier.selectableGroup()) {
            options.forEach { (value, label) ->
                val active = value == selected
                Surface(Modifier.weight(1f).heightIn(min = 36.dp)
                    .selectable(active, role = Role.Tab, onClick = { if (!active) onSelect(value) }),
                    shape = RoundedCornerShape(9.dp), color = Color.Transparent) {
                    Box(Modifier.padding(horizontal = 3.dp, vertical = 9.dp), contentAlignment = Alignment.Center) {
                        Text(label, fontSize = 11.sp, lineHeight = 16.sp, textAlign = TextAlign.Center,
                            color = if (active) NexusColors.PrimaryBlue else NexusCollectionStyle.Muted,
                            fontWeight = if (active) FontWeight.SemiBold else FontWeight.Normal)
                    }
                }
            }
            }
        }
    }
}

@Composable
fun NexusCollectionMenu(options: List<Pair<String, String>>, selected: String, onSelect: (String) -> Unit,
    modifier: Modifier = Modifier, plain: Boolean = false) {
    var expanded by remember { mutableStateOf(false) }
    var anchorWidth by remember { mutableIntStateOf(0) }
    val label = options.firstOrNull { it.first == selected }?.second ?: "All statuses"
    val measurer = rememberTextMeasurer()
    val density = LocalDensity.current
    val widest = remember(options, density, measurer) {
        options.maxOfOrNull { measurer.measure(it.second, TextStyle(fontSize = 13.sp)).size.width } ?: 0
    }
    val menuWidth = with(density) { widest.toDp() } + if (plain) 24.dp else 48.dp
    Box(modifier) {
        Surface(onClick = { expanded = true }, modifier = Modifier.widthIn(max = menuWidth).onSizeChanged { anchorWidth = it.width }
            .then(if (plain) Modifier else Modifier.dropdownShadow()), color = if (plain) Color.Transparent else NexusColors.Background,
            shape = RoundedCornerShape(8.dp)) {
            Row(Modifier.heightIn(min = 40.dp).padding(horizontal = if (plain) 0.dp else 12.dp),
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(label, Modifier.weight(1f, fill = false), fontSize = if (plain) 11.sp else 12.sp, maxLines = 1,
                    overflow = TextOverflow.Ellipsis, color = if (plain) NexusCollectionStyle.Muted else NexusColors.TextPrimary)
                Icon(Icons.Outlined.KeyboardArrowDown, null, Modifier.size(if (plain) 15.dp else 17.dp),
                    tint = if (plain) NexusCollectionStyle.Muted else NexusColors.TextPrimary)
            }
        }
        DropdownMenu(expanded, { expanded = false }, modifier = Modifier.widthIn(min = with(density) { anchorWidth.toDp() }, max = 260.dp),
            containerColor = NexusColors.Background, tonalElevation = 0.dp, shape = RoundedCornerShape(8.dp)) {
            options.forEach { (value, title) -> DropdownMenuItem(text = {
                Text(title, fontSize = 13.sp, color = NexusColors.TextPrimary)
            }, onClick = { expanded = false; onSelect(value) }) }
        }
    }
}

@Composable
fun NexusCollectionEmpty(icon: ImageVector, title: String, description: String,
    action: String? = null, onAction: () -> Unit = {}) {
    Surface(Modifier.fillMaxWidth().shadow(10.dp, RoundedCornerShape(20.dp),
        ambientColor = NexusColors.PrimaryBlue.copy(alpha = .07f), spotColor = NexusColors.PrimaryBlue.copy(alpha = .07f)),
        color = NexusColors.Background, shape = RoundedCornerShape(20.dp)) {
        Column(Modifier.fillMaxWidth().heightIn(min = if (action == null) 220.dp else 285.dp).padding(horizontal = 20.dp, vertical = 28.dp),
            horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(14.dp, Alignment.CenterVertically)) {
            Box(Modifier.size(80.dp).background(NexusColors.SurfaceLight, CircleShape), contentAlignment = Alignment.Center) {
                Box(Modifier.size(62.dp).background(NexusColors.SurfaceHover, CircleShape), contentAlignment = Alignment.Center) {
                    Icon(icon, null, Modifier.size(26.dp), tint = NexusColors.PrimaryBlue)
                }
            }
            Text(title, fontSize = 17.sp, lineHeight = 23.sp, fontWeight = FontWeight.SemiBold,
                color = NexusCollectionStyle.Ink, textAlign = TextAlign.Center)
            Text(description, Modifier.padding(horizontal = 12.dp), fontSize = 13.sp, lineHeight = 20.sp,
                color = NexusCollectionStyle.Muted, textAlign = TextAlign.Center)
            if (action != null) NexusButton(action, onAction, Modifier.padding(top = 2.dp))
        }
    }
}

@Composable
fun NexusCollectionPagination(label: String, page: Int, pages: Int, enabled: Boolean, onPage: (Int) -> Unit) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Text(label, Modifier.weight(1f), fontSize = 11.sp, color = NexusCollectionStyle.Muted)
        val previous = enabled && page > 1
        val next = enabled && page < pages
        Text("Previous", Modifier.clickable(enabled = previous, role = Role.Button) { onPage(page - 1) }
            .padding(horizontal = 6.dp, vertical = 14.dp), fontSize = 11.sp,
            color = if (previous) NexusColors.LinkBlue else NexusColors.TextMuted)
        Text("$page / $pages", fontSize = 11.sp, color = NexusCollectionStyle.Muted)
        Text("Next", Modifier.clickable(enabled = next, role = Role.Button) { onPage(page + 1) }
            .padding(start = 8.dp, top = 14.dp, bottom = 14.dp), fontSize = 11.sp,
            color = if (next) NexusColors.LinkBlue else NexusColors.TextMuted)
    }
}
