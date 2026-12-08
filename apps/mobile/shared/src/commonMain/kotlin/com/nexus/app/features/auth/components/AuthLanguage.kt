package com.nexus.app.features.auth.components

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue

/** Shared by login and registration so navigation retains the selected language. */
object AuthLanguage {
    var filipino by mutableStateOf(false)
    private val translations = mapOf(
        "CLIENT PORTAL" to "PORTAL NG KLIYENTE",
        "Welcome Back" to "Maligayang pagbabalik",
        "Sign in to your Converyn client account." to "Mag-sign in sa iyong Converyn account.",
        "Email address" to "Email address", "Email Address" to "Email address",
        "Password" to "Password", "Enter your password" to "Ilagay ang iyong password",
        "Email address is required." to "Kailangan ang email address.",
        "Password is required." to "Kailangan ang password.",
        "Sign In" to "Mag-sign in", "Retry" to "Subukan muli",
        "Forgot password?" to "Nakalimutan ang password?",
        "Forgot your password?" to "Nakalimutan mo ang iyong password?",
        "Please contact Converyn support for help recovering your account." to "Makipag-ugnayan sa Converyn support para mabawi ang iyong account.",
        "Email support" to "Mag-email sa support", "Close" to "Isara",
        "New to Converyn?" to "Bago sa Converyn?", "Create an account" to "Gumawa ng account",
        "Create Account" to "Gumawa ng account",
        "Create your Converyn account to get started." to "Gumawa ng Converyn account para makapagsimula.",
        "Already have an account?" to "May account ka na?", "Full Name" to "Buong pangalan",
        "Contact No." to "Numero ng telepono", "Create your password" to "Gumawa ng password",
        "Confirm Password" to "Kumpirmahin ang password", "Re-enter your password" to "Ilagay muli ang password",
        "Enter a valid full name." to "Ilagay ang wastong buong pangalan.",
        "Use an 11-digit Philippine mobile number starting with 08 or 09." to "Gumamit ng 11-digit na numero sa Pilipinas na nagsisimula sa 08 o 09.",
        "Use a valid .com or .ph email address." to "Gumamit ng wastong .com o .ph na email address.",
        "Use at least 12 characters for your password." to "Gumamit ng hindi bababa sa 12 character para sa password.",
        "Password is too long." to "Masyadong mahaba ang password.",
        "Password needs uppercase, lowercase, number, and special characters." to "Kailangan ng malaki at maliit na titik, numero, at espesyal na character sa password.",
        "Passwords do not match." to "Hindi magkatugma ang mga password.",
    )
    fun text(value: String): String = if (filipino) translations[value] ?: value else value
}
