package com.nexus.app.core.formatting

import com.nexus.app.features.profile.model.Preferences
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.datetime.Instant
import kotlinx.datetime.LocalDate
import kotlinx.datetime.TimeZone
import kotlinx.datetime.toLocalDateTime

/**
 * Shared user date/time formatter driven by the signed-in account's synced preferences
 * (timeZone, dateFormat, timeFormat). Invoice date-only values must use [formatDateOnly]
 * so calendar dates never shift across timezones.
 */
object UserDateTimeFormatter {
    private val _preferences = MutableStateFlow(Preferences())
    val preferences: StateFlow<Preferences> = _preferences.asStateFlow()

    fun update(preferences: Preferences) {
        _preferences.value = preferences
    }

    fun reset() {
        _preferences.value = Preferences()
    }

    fun activeTimeZone(prefs: Preferences = _preferences.value): TimeZone =
        runCatching { TimeZone.of(prefs.timeZone) }.getOrElse { TimeZone.of("Asia/Manila") }

    fun localDate(timestamp: String, prefs: Preferences = _preferences.value): LocalDate =
        Instant.parse(timestamp).toLocalDateTime(activeTimeZone(prefs)).date

    fun formatDate(timestamp: String?, prefs: Preferences = _preferences.value): String {
        if (timestamp.isNullOrBlank()) return "—"
        return runCatching {
            val date = localDate(timestamp, prefs)
            formatLocalDate(date, prefs.dateFormat)
        }.getOrDefault("—")
    }

    fun formatTime(timestamp: String, prefs: Preferences = _preferences.value): String =
        runCatching {
            val time = Instant.parse(timestamp).toLocalDateTime(activeTimeZone(prefs)).time
            if (prefs.timeFormat == "24h") {
                "${time.hour.toString().padStart(2, '0')}:${time.minute.toString().padStart(2, '0')}"
            } else {
                val hour12 = time.hour % 12
                "${if (hour12 == 0) 12 else hour12}:${time.minute.toString().padStart(2, '0')} ${if (time.hour < 12) "AM" else "PM"}"
            }
        }.getOrDefault(timestamp)

    fun formatDateTime(timestamp: String?, prefs: Preferences = _preferences.value): String {
        if (timestamp.isNullOrBlank()) return "—"
        return runCatching {
            "${formatDate(timestamp, prefs)} · ${formatTime(timestamp, prefs)}"
        }.getOrDefault(timestamp)
    }

    /** Preserves date-only semantics (e.g. invoice issueDate/dueDate YYYY-MM-DD) without timezone shifting. */
    fun formatDateOnly(raw: String?, dateFormat: String = _preferences.value.dateFormat): String {
        if (raw.isNullOrBlank()) return "Not specified"
        val datePrefix = raw.take(10)
        val parsed = runCatching { LocalDate.parse(datePrefix) }.getOrNull() ?: return datePrefix
        return formatLocalDate(parsed, dateFormat)
    }

    private fun formatLocalDate(date: LocalDate, pattern: String): String {
        val y = date.year.toString().padStart(4, '0')
        val m = date.monthNumber.toString().padStart(2, '0')
        val d = date.dayOfMonth.toString().padStart(2, '0')
        return when (pattern) {
            "DD/MM/YYYY" -> "$d/$m/$y"
            "YYYY-MM-DD" -> "$y-$m-$d"
            else -> "$m/$d/$y"
        }
    }
}
