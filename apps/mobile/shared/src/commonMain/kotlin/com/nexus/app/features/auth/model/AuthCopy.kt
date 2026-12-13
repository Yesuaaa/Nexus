package com.nexus.app.features.auth.model

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

enum class AuthLanguage(val code: String, val label: String) {
    EN("en", "EN"),
    FIL("fil", "FIL")
}

object AuthLanguageState {
    private val _language = MutableStateFlow(AuthLanguage.EN)
    val language: StateFlow<AuthLanguage> = _language.asStateFlow()

    fun set(language: AuthLanguage) {
        _language.value = language
    }
}

data class AuthCopyStrings(
    val signInTitle: String,
    val signInSubtitle: String,
    val emailLabel: String,
    val passwordLabel: String,
    val signInButton: String,
    val registerTitle: String,
    val registerSubtitle: String,
    val fullNameLabel: String,
    val contactLabel: String,
    val createAccountButton: String,
    val forgotPasswordTitle: String,
    val forgotPasswordBody: String,
    val contactSupportAction: String,
    val privacyPolicyLabel: String,
    val termsOfUseLabel: String,
    val aboutLabel: String,
)

fun authCopyFor(language: AuthLanguage): AuthCopyStrings = when (language) {
    AuthLanguage.EN -> AuthCopyStrings(
        signInTitle = "Sign in to Converyn",
        signInSubtitle = "Access your booked services, messages, projects, and invoices.",
        emailLabel = "Email address",
        passwordLabel = "Password",
        signInButton = "Sign In",
        registerTitle = "Create your client account",
        registerSubtitle = "Book professional services and track delivery in one workspace.",
        fullNameLabel = "Full name",
        contactLabel = "Contact number",
        createAccountButton = "Create Account",
        forgotPasswordTitle = "Need help signing in?",
        forgotPasswordBody = "Contact Converyn support to recover access to your account.",
        contactSupportAction = "Email support",
        privacyPolicyLabel = "Privacy Policy",
        termsOfUseLabel = "Terms of Use",
        aboutLabel = "About Converyn",
    )
    AuthLanguage.FIL -> AuthCopyStrings(
        signInTitle = "Mag-sign in sa Converyn",
        signInSubtitle = "Buksan ang iyong mga serbisyo, mensahe, proyekto, at invoice.",
        emailLabel = "Email address",
        passwordLabel = "Password",
        signInButton = "Mag-sign In",
        registerTitle = "Gumawa ng client account",
        registerSubtitle = "Mag-book ng serbisyo at subaybayan ang progreso sa isang lugar.",
        fullNameLabel = "Buong pangalan",
        contactLabel = "Numero ng telepono",
        createAccountButton = "Gumawa ng Account",
        forgotPasswordTitle = "Kailangan ng tulong sa pag-sign in?",
        forgotPasswordBody = "Makipag-ugnayan sa Converyn support upang mabawi ang access sa iyong account.",
        contactSupportAction = "Mag-email sa support",
        privacyPolicyLabel = "Patakaran sa Privacy",
        termsOfUseLabel = "Mga Tuntunin ng Paggamit",
        aboutLabel = "Tungkol sa Converyn",
    )
}
