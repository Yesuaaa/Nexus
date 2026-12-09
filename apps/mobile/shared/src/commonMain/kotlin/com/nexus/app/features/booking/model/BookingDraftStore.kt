package com.nexus.app.features.booking.model

import com.russhwolf.settings.Settings
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

@Serializable
data class SavedBookingDraft(val serviceName: String, val packageName: String, val draft: BookingDraft)

class BookingDraftStore(private val settings: Settings, accountId: String) {
    init { require(accountId.isNotBlank()) }
    private val key = "nexus.booking.drafts.$accountId"
    // Persist generated defaults too, especially the idempotency key for a retried submission.
    private val json = Json { encodeDefaults = true; ignoreUnknownKeys = true }
    private val saved = MutableStateFlow<List<SavedBookingDraft>>(emptyList())
    val drafts = saved.asStateFlow()

    fun list(): List<SavedBookingDraft> =
        settings.getStringOrNull(key)?.let { json.decodeFromString<List<SavedBookingDraft>>(it) }.orEmpty()

    fun refresh() { saved.value = list() }

    fun save(entry: SavedBookingDraft) {
        val entries = listOf(entry) + list().filterNot { it.draft.serviceId == entry.draft.serviceId }
        settings.putString(key, json.encodeToString(entries))
        refresh()
        check(entry in saved.value)
    }

    fun remove(draft: BookingDraft) {
        val entries = list()
        val remaining = entries.filterNot { it.draft.submissionKey == draft.submissionKey }
        if (remaining.size == entries.size) return
        if (remaining.isEmpty()) settings.remove(key) else settings.putString(key, json.encodeToString(remaining))
        refresh()
    }
}
