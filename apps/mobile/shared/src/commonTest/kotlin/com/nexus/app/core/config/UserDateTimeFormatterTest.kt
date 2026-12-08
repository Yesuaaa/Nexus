package com.nexus.app.core.config

import com.nexus.app.features.profile.model.Preferences
import kotlin.test.*

class UserDateTimeFormatterTest {
    @AfterTest fun reset() = UserPreferences.reset()
    @Test fun datesRespectAccountZoneAndDateOnlyInvoicesKeepTheirDay() {
        val preferences = Preferences(timeZone = "America/Los_Angeles", dateFormat = "DD/MM/YYYY")
        assertEquals("07/12/2026", formatUserDate("2026-12-08T01:30:00Z", preferences))
        assertEquals("08/12/2026", formatUserDate("2026-12-08", preferences))
    }
    @Test fun midnightAndNoonRespectTheSelectedClock() {
        val preferences = Preferences(timeZone = "UTC")
        assertEquals("12:05 AM", formatUserTime("2026-12-08T00:05:00Z", preferences))
        assertEquals("12:05 PM", formatUserTime("2026-12-08T12:05:00Z", preferences))
        assertEquals("00:05", formatUserTime("2026-12-08T00:05:00Z", preferences.copy(timeFormat = "24h")))
    }
    @Test fun nonexistentDaylightSavingTimeAndPastAppointmentsAreRejected() {
        assertNull(parseFutureLocalDateTime("2030-03-10 02:30", kotlinx.datetime.TimeZone.of("America/New_York")))
        assertNull(parseFutureLocalDateTime("2000-01-01 12:00"))
    }
}
