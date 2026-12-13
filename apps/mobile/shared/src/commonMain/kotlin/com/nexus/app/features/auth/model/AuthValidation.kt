package com.nexus.app.features.auth.model

private val registrationEmail = Regex(
    "^[A-Za-z0-9]+([._+-][A-Za-z0-9]+)*@[A-Za-z0-9-]+(\\.[A-Za-z0-9-]+)*\\.(com|ph)$",
    RegexOption.IGNORE_CASE
)
private val contactNumber = Regex("^[89][0-9]{9}$")
private val namePart = Regex("^[\\p{L} ]+$")

fun validateLogin(email: String, password: String): String? = when {
    email.trim().isBlank() -> "Email address is required."
    password.isBlank() -> "Password is required."
    else -> null
}

data class PasswordRequirement(val label: String, val met: Boolean)

fun registrationPasswordRequirements(password: String): List<PasswordRequirement> = listOf(
    PasswordRequirement("At least 12 characters", password.length >= 12),
    PasswordRequirement("At least 1 uppercase letter", password.any { it in 'A'..'Z' }),
    PasswordRequirement("At least 1 lowercase letter", password.any { it in 'a'..'z' }),
    PasswordRequirement("At least 1 number", password.any { it in '0'..'9' }),
    PasswordRequirement("At least 1 special character", password.any { !it.isLetterOrDigit() && !it.isWhitespace() }),
)

fun validateRegistration(
    firstName: String,
    lastName: String,
    contact: String,
    email: String,
    password: String,
    confirmation: String
): String? = registrationFieldErrors(firstName, lastName, contact, email, password, confirmation).values.firstOrNull()

/** Ordered errors shared by the submit guard and individual form fields. */
fun registrationFieldErrors(
    firstName: String,
    lastName: String,
    contact: String,
    email: String,
    password: String,
    confirmation: String
): Map<String, String> = buildMap {
    if (firstName.isBlank() || !namePart.matches(firstName.trim()))
        put("firstName", "Enter your first name using letters and spaces only.")
    if (lastName.isBlank() || !namePart.matches(lastName.trim()))
        put("lastName", "Enter your last name using letters and spaces only.")
    if ((firstName.trim() + " " + lastName.trim()).length > 100)
        put("lastName", "Keep your first and last name within 100 characters in total.")
    if (!contactNumber.matches(contact))
        put("contactNumber", "Enter 10 digits starting with 9 or 8.")
    if (!registrationEmail.matches(email.trim()))
        put("email", "Use a valid .com or .ph email address.")
    val requirements = registrationPasswordRequirements(password)
    val passwordError = when {
        password.encodeToByteArray().size > 1024 -> "Password is too long."
        !requirements.first().met -> "Use at least 12 characters for your password."
        requirements.any { !it.met } -> "Include an uppercase letter, a lowercase letter, a number, and a special character."
        else -> null
    }
    passwordError?.let { put("password", it) }
    if (confirmation.isBlank()) put("confirmation", "Confirm your password.")
    else if (password != confirmation) put("confirmation", "Passwords do not match.")
}
