package com.nexus.app.core.components

import org.jetbrains.compose.resources.painterResource
import nexusmobile.shared.generated.resources.converyn_logo_wordmark
import nexusmobile.shared.generated.resources.Res
import androidx.compose.foundation.Image
import com.nexus.app.core.theme.NexusCardShape
import com.nexus.app.core.theme.NexusButtonShape

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.ChatBubbleOutline
import androidx.compose.material.icons.outlined.KeyboardArrowDown
import androidx.compose.material.icons.outlined.Notifications
import androidx.compose.material.icons.outlined.PersonOutline
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.material3.*
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material.icons.automirrored.outlined.ReceiptLong
import androidx.compose.material.icons.automirrored.outlined.HelpOutline
import androidx.compose.material.icons.automirrored.outlined.Logout
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.nexus.app.core.theme.NexusColors

@Composable
fun NexusTopAppBar(
    title: String,
    modifier: Modifier = Modifier,
    onNotificationClick: () -> Unit = {},
    onChatClick: () -> Unit = {},
    onProfileClick: () -> Unit = {},
    notificationUnread: Int = 0,
    chatUnread: Int = 0,
    scrolled: Boolean = false,
    accountActionsEnabled: Boolean = true,
    onSettingsClick: () -> Unit = {},
    onBillingLogsClick: () -> Unit = {},
    onHelpClick: () -> Unit = {},
    onLogoutClick: () -> Unit = {},
    accountName: String = "Your account",
    accountEmail: String = "",
    accountPageOpen: Boolean = false,
    onCloseAccountPage: () -> Unit = {},
    onAccountMenuChange: (Boolean) -> Unit = {},
    dashboardHeader: Boolean = false,
) {
    var accountMenu by remember { mutableStateOf(false) }
    LaunchedEffect(accountMenu) { onAccountMenuChange(accountMenu) }
    DisposableEffect(Unit) { onDispose { onAccountMenuChange(false) } }
    val foreground = NexusColors.ConverynBlue
    val initials = remember(accountName) {
        val words = accountName.trim().split(Regex("\\s+")).filter { it.isNotEmpty() }
        when {
            words.size > 1 -> "${words.first().first()}${words.last().first()}"
            words.size == 1 -> words.first().take(2)
            else -> "CV"
        }.uppercase()
    }
    val toggleAccount = {
        if (accountPageOpen) {
            accountMenu = false
            onCloseAccountPage()
        } else {
            accountMenu = !accountMenu
        }
    }
    val accountControl: @Composable (Modifier) -> Unit = { accountModifier ->
        Box(accountModifier) {
                IconButton(
                    onClick = toggleAccount,
                    enabled = accountActionsEnabled,
                    modifier = Modifier.size(44.dp)
                ) {
                    Box(
                        Modifier.size(32.dp).background(NexusColors.SurfaceHover, CircleShape)
                            .semantics { contentDescription = "Open account menu" },
                        contentAlignment = Alignment.Center,
                    ) {
                        Text(
                            initials,
                            color = NexusColors.PrimaryBlue,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold,
                        )
                    }
                }
            DropdownMenu(expanded = accountMenu && accountActionsEnabled, onDismissRequest = { accountMenu = false }, modifier = Modifier.width(236.dp), shape = NexusCardShape, containerColor = Color.White, tonalElevation = 0.dp, shadowElevation = 6.dp, border = androidx.compose.foundation.BorderStroke(1.dp, NexusColors.Border)) {
                Column(Modifier.padding(horizontal = 16.dp, vertical = 8.dp)) {
                    Text(accountName, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = NexusColors.TextPrimary)
                    Text(accountEmail, fontSize = 12.sp, color = NexusColors.TextSecondary)
                }
                HorizontalDivider(color = NexusColors.Border)
                DropdownMenuItem(text = { Text("Profile", fontSize = 14.sp, fontWeight = FontWeight.Normal) }, leadingIcon = { Icon(Icons.Outlined.PersonOutline, null, Modifier.size(18.dp), tint = NexusColors.PrimaryBlue) }, onClick = { accountMenu = false; onProfileClick() })
                DropdownMenuItem(text = { Text("Billing Logs", fontSize = 14.sp, fontWeight = FontWeight.Normal) }, leadingIcon = { Icon(Icons.AutoMirrored.Outlined.ReceiptLong, null, Modifier.size(18.dp), tint = NexusColors.PrimaryBlue) }, onClick = { accountMenu = false; onBillingLogsClick() })
                DropdownMenuItem(text = { Text("Settings", fontSize = 14.sp, fontWeight = FontWeight.Normal) }, leadingIcon = { Icon(Icons.Outlined.Settings, null, Modifier.size(18.dp), tint = NexusColors.PrimaryBlue) }, onClick = { accountMenu = false; onSettingsClick() })
                DropdownMenuItem(text = { Text("Help & Support", fontSize = 14.sp, fontWeight = FontWeight.Normal) }, leadingIcon = { Icon(Icons.AutoMirrored.Outlined.HelpOutline, null, Modifier.size(18.dp), tint = NexusColors.PrimaryBlue) }, onClick = { accountMenu = false; onHelpClick() })
                HorizontalDivider(color = NexusColors.Border)
                DropdownMenuItem(text = { Text("Log out", fontSize = 14.sp, color = NexusColors.ErrorRed, fontWeight = FontWeight.Normal) }, leadingIcon = { Icon(Icons.AutoMirrored.Outlined.Logout, null, Modifier.size(18.dp), tint = NexusColors.ErrorRed) }, onClick = { accountMenu = false; onLogoutClick() })
            }
        }
    }
    Surface(
        modifier = modifier.fillMaxWidth(),
        color = if (dashboardHeader) com.nexus.app.core.theme.NexusDashboardCanvas else Color.White,
        shadowElevation = if (scrolled && !dashboardHeader) 4.dp else 0.dp,
    ) {
        Column(Modifier.fillMaxWidth().statusBarsPadding()) {
            Row(
                modifier = Modifier.fillMaxWidth().heightIn(min = if (dashboardHeader) 58.dp else 63.dp)
                    .padding(start = if (dashboardHeader) LocalNexusLayout.current.gutter else 20.dp, end = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Column(Modifier.weight(1f).padding(end = 8.dp)) {
                    Image(painterResource(Res.drawable.converyn_logo_wordmark), "Converyn",
                        Modifier.width(110.dp).height(23.dp))
                    if (!dashboardHeader) Text(title, fontSize = 12.sp, lineHeight = 16.sp, color = NexusColors.TextSecondary,
                        maxLines = 1, overflow = TextOverflow.Ellipsis)
                }

                Row(verticalAlignment = Alignment.CenterVertically) {
                    IconButton(
                        onClick = onNotificationClick,
                        enabled = accountActionsEnabled,
                        modifier = Modifier.size(if (dashboardHeader) 48.dp else 44.dp)
                    ) {
                        BadgedBox(badge = {
                            if (notificationUnread > 0) Badge(
                                containerColor = if (dashboardHeader) NexusColors.ErrorRed else Color.White,
                                contentColor = if (dashboardHeader) Color.White else NexusColors.PrimaryBlue,
                            ) {
                                Text(
                                    if (notificationUnread > 99) "99+" else notificationUnread.toString(),
                                    color = if (dashboardHeader) Color.White else NexusColors.PrimaryBlue,
                                    fontSize = 11.sp,
                                )
                            }
                        }) {
                            Icon(Icons.Outlined.Notifications, contentDescription = if (notificationUnread > 0) "Notifications, $notificationUnread unread" else "Notifications", modifier = Modifier.size(24.dp), tint = foreground)
                        }
                    }
                    IconButton(onClick = onChatClick, enabled = accountActionsEnabled, modifier = Modifier.size(if (dashboardHeader) 48.dp else 44.dp)) {
                        Box(Modifier.size(24.dp)) {
                            Icon(Icons.Outlined.ChatBubbleOutline, contentDescription = if (chatUnread > 0) "Messages, unread messages" else "Messages", modifier = Modifier.size(24.dp), tint = foreground)
                            if (chatUnread > 0) Box(
                                Modifier.align(Alignment.TopEnd).offset(x = (-1).dp, y = (-1).dp)
                                    .size(10.dp).background(foreground, CircleShape)
                            )
                        }
                    }
                    accountControl(Modifier)
                }
            }
        }
    }
}
