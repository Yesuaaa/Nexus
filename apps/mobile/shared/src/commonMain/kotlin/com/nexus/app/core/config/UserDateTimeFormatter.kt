package com.nexus.app.core.config

import androidx.compose.runtime.*
import com.nexus.app.features.profile.model.Preferences
import kotlinx.datetime.*

object UserPreferences {
    var current by mutableStateOf(Preferences())
    fun reset() { current = Preferences() }
}
val LocalUserPreferences = staticCompositionLocalOf { UserPreferences.current }

fun formatUserDate(value: String?, preferences: Preferences = UserPreferences.current): String = value?.let {
    runCatching {
        val date = if(it.length == 10) LocalDate.parse(it) else Instant.parse(it).toLocalDateTime(TimeZone.of(preferences.timeZone)).date
        val month = date.monthNumber.toString().padStart(2, '0')
        val day = date.dayOfMonth.toString().padStart(2, '0')
        when(preferences.dateFormat) { "DD/MM/YYYY" -> "$day/$month/${date.year}"; "YYYY-MM-DD" -> "${date.year}-$month-$day"; else -> "$month/$day/${date.year}" }
    }.getOrDefault("—")
} ?: "—"

fun formatUserTime(value: String, preferences: Preferences = UserPreferences.current): String = runCatching {
    val time = Instant.parse(value).toLocalDateTime(TimeZone.of(preferences.timeZone)).time
    val minute = time.minute.toString().padStart(2,'0')
    if(preferences.timeFormat == "24h") "${time.hour.toString().padStart(2,'0')}:$minute" else "${(time.hour % 12).takeIf { it != 0 } ?: 12}:$minute ${if(time.hour < 12) "AM" else "PM"}"
}.getOrDefault("—")

fun parseFutureLocalDateTime(value: String, zone: TimeZone = TimeZone.of(UserPreferences.current.timeZone)): Instant? = runCatching {
    val local = LocalDateTime.parse(value.trim().replace(' ', 'T'))
    val instant = local.toInstant(zone)
    require(instant.toLocalDateTime(zone) == local && instant > Clock.System.now()) { "Choose a valid future time." }
    instant
}.getOrNull()
