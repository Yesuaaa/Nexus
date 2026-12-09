package com.nexus.app.features.auth.screens

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.nexus.app.core.theme.NexusButtonShape
import com.nexus.app.core.theme.NexusCardShape
import com.nexus.app.core.theme.NexusColors
import com.nexus.app.features.auth.components.AuthCopyright
import com.nexus.app.features.auth.components.AuthPalette
import com.nexus.app.features.auth.model.LegalDocumentKind
import com.nexus.app.features.auth.model.legalDocument
import nexusmobile.shared.generated.resources.Res
import nexusmobile.shared.generated.resources.converyn_logo_wordmark
import org.jetbrains.compose.resources.painterResource

@Composable
fun LegalScreen(
    kind: LegalDocumentKind,
    onBack: () -> Unit,
    onSignIn: () -> Unit,
    onRegister: () -> Unit,
) {
    val document = legalDocument(kind)
    Column(
        Modifier.fillMaxSize().background(AuthPalette.Background)
            .windowInsetsPadding(WindowInsets.safeDrawing),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Row(
            Modifier.widthIn(max = 640.dp).fillMaxWidth().padding(horizontal = 12.dp, vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            IconButton(onClick = onBack) {
                Icon(Icons.AutoMirrored.Outlined.ArrowBack, "Back", tint = NexusColors.PrimaryBlue)
            }
            Image(
                painterResource(Res.drawable.converyn_logo_wordmark), "Converyn",
                Modifier.weight(1f).height(24.dp).padding(end = 12.dp),
                alignment = Alignment.CenterStart,
            )
            TextButton(onClick = onSignIn, shape = NexusButtonShape) {
                Text("Sign In", fontSize = 12.sp)
            }
            Button(
                onClick = onRegister, shape = NexusButtonShape, elevation = null,
                colors = ButtonDefaults.buttonColors(containerColor = NexusColors.PrimaryBlue),
                contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
            ) { Text("Register", fontSize = 12.sp) }
        }
        HorizontalDivider(color = NexusColors.Border)
        Column(
            Modifier.widthIn(max = 640.dp).fillMaxWidth().weight(1f)
                .verticalScroll(rememberScrollState()).padding(horizontal = 20.dp, vertical = 24.dp),
            verticalArrangement = Arrangement.spacedBy(20.dp),
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(document.title, fontSize = 28.sp, lineHeight = 34.sp,
                    fontWeight = FontWeight.Bold, color = NexusColors.PrimaryBlue)
                Text(document.summary, fontSize = 14.sp, lineHeight = 22.sp,
                    color = NexusColors.TextSecondary)
            }
            Surface(shape = NexusCardShape, color = Color.White,
                border = androidx.compose.foundation.BorderStroke(1.dp, NexusColors.Border)) {
                Column(Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(24.dp)) {
                    document.sections.forEachIndexed { index, section ->
                        if (index > 0) HorizontalDivider(color = NexusColors.Border)
                        Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
                            Row(horizontalArrangement = Arrangement.spacedBy(10.dp),
                                verticalAlignment = Alignment.Top) {
                                Text((index + 1).toString().padStart(2, '0'), fontSize = 12.sp,
                                    lineHeight = 23.sp, color = NexusColors.TextSecondary)
                                Text(section.title, fontSize = 16.sp, lineHeight = 23.sp,
                                    fontWeight = FontWeight.SemiBold, color = NexusColors.PrimaryBlue)
                            }
                            section.paragraphs.forEach { paragraph ->
                                Text(paragraph, fontSize = 14.sp, lineHeight = 23.sp,
                                    color = NexusColors.TextSecondary)
                            }
                        }
                    }
                }
            }
            AuthCopyright()
        }
    }
}
