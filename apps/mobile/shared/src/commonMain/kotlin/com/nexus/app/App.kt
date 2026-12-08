package com.nexus.app

import androidx.compose.runtime.Composable
import androidx.compose.runtime.*
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.awaitCancellation
import androidx.compose.ui.tooling.preview.Preview
import com.nexus.app.core.components.NexusFeedback
import com.nexus.app.core.components.NexusResponsive
import com.nexus.app.core.di.appModule
import com.nexus.app.core.theme.NexusTheme
import com.nexus.app.navigation.AppNavHost
import org.koin.compose.KoinApplication

@Composable
@Preview
fun App() {
    KoinApplication(application = { modules(appModule) }) {
        val session = org.koin.compose.koinInject<com.nexus.app.core.session.SessionManager>()
        val repository = org.koin.compose.koinInject<com.nexus.app.features.profile.api.ProfileRepository>()
        val account by session.state.collectAsState()
        val lifecycle = LocalLifecycleOwner.current.lifecycle
        LaunchedEffect(account.user?.id, account.generation, lifecycle) {
            val id = account.user?.id
            val generation = account.generation
            com.nexus.app.core.config.UserPreferences.reset()
            if (id != null) lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
                try {
                    val preferences = repository.settings().preferences
                    if (session.generation == generation && session.state.value.user?.id == id)
                        com.nexus.app.core.config.UserPreferences.current = preferences
                } catch (error: CancellationException) { throw error }
                  catch (_: Exception) { /* Keep the current appearance while offline. */ }
                awaitCancellation()
            }
        }
        NexusTheme {
            CompositionLocalProvider(com.nexus.app.core.config.LocalUserPreferences provides com.nexus.app.core.config.UserPreferences.current) {
            NexusResponsive {
                NexusFeedback { AppNavHost() }
            }
            }
        }
    }
}
