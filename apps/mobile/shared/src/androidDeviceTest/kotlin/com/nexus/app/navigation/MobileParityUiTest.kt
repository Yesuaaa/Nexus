package com.nexus.app.navigation

import androidx.compose.foundation.layout.Column
import androidx.compose.material3.*
import androidx.compose.runtime.remember
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.v2.createComposeRule
import com.nexus.app.core.config.UserPreferences
import com.nexus.app.core.theme.NexusColors
import com.nexus.app.core.theme.NexusTheme
import com.nexus.app.features.auth.components.AuthLanguage
import com.nexus.app.features.auth.screens.LoginScreen
import com.nexus.app.features.auth.viewmodel.AuthViewModel
import org.junit.After
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.Assert.assertTrue

class MobileParityUiTest {
    @get:Rule val compose = createComposeRule()
    @Before fun setup() { AuthLanguage.filipino = false; UserPreferences.reset() }
    @After fun cleanup() { AuthLanguage.filipino = false; UserPreferences.reset() }

    @Test fun appearanceRecomposesMaterialAndCustomSurfaceTokens() {
        compose.setContent {
            NexusTheme {
                Column {
                    Text(if (MaterialTheme.colorScheme.background.luminance() < 0.2f) "Dark appearance" else "Light appearance")
                    Button(onClick = { UserPreferences.current = UserPreferences.current.copy(appearance = "dark") }) { Text("Use dark") }
                }
            }
        }
        compose.onNodeWithText("Light appearance").assertIsDisplayed()
        compose.onNodeWithText("Use dark").performClick()
        compose.onNodeWithText("Dark appearance").assertIsDisplayed()
        compose.runOnIdle {
            assertTrue(NexusColors.TextPrimary.luminance() > NexusColors.Background.luminance())
            assertTrue(com.nexus.app.core.components.NexusCollectionStyle.Ink.luminance() > com.nexus.app.core.components.NexusCollectionStyle.Background.luminance())
        }
    }

    @Test fun authenticationLanguageAndPrivacyLinksWork() {
        compose.setContent {
            NexusTheme {
                com.nexus.app.core.components.NexusFeedback {
                    val viewModel = remember { AuthViewModel { _, _ -> Result.failure<com.nexus.app.features.auth.model.AuthUser>(IllegalStateException("Unused login")) } }
                    LoginScreen(onLoggedIn = {}, viewModel = viewModel)
                }
            }
        }
        compose.onNodeWithText("EN · Lumipat sa Filipino").performScrollTo().performClick()
        compose.onNodeWithText("MALIGAYANG PAGBABALIK.").assertExists()
        compose.onNodeWithText("Privacy Policy").performScrollTo().performClick()
        compose.onNodeWithText("Understand the information used by Converyn to manage your account, deliver services, and keep work connected.").assertIsDisplayed()
        compose.onNodeWithText("Close").performClick()
        compose.onNodeWithText("FIL · Switch to English").performScrollTo().performClick()
        compose.onNodeWithText("WELCOME BACK.").assertExists()
    }
}
