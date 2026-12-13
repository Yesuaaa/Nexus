package com.nexus.app.features.booking.model

import com.russhwolf.settings.Settings
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

@Serializable
data class SavedBookingDraft(
    val serviceName: String,
    val packageName: String,
    val draft: BookingDraft,
    val wizardStep: Int = 0
)

@Serializable
data class BookingDraftEnvelope(
    val schemaVersion: Int = CURRENT_SCHEMA_VERSION,
    val drafts: List<SavedBookingDraft> = emptyList()
) {
    companion object {
        const val CURRENT_SCHEMA_VERSION = 1
    }
}

class BookingDraftStore(private val settings: Settings, accountId: String) {
    init { require(accountId.isNotBlank()) }
    private val key = "nexus.booking.drafts.$accountId"
    // Persist generated defaults too, especially the idempotency key for a retried submission.
    private val json = Json { encodeDefaults = true; ignoreUnknownKeys = true }
    private val saved = MutableStateFlow<List<SavedBookingDraft>>(emptyList())
    val drafts = saved.asStateFlow()

    fun list(): List<SavedBookingDraft> {
        val raw = settings.getStringOrNull(key) ?: return emptyList()
        // Decode versioned envelope first; migrate legacy raw list if present; discard corrupt/incompatible versions safely.
        val envelope = runCatching { json.decodeFromString<BookingDraftEnvelope>(raw) }.getOrNull()
        if (envelope != null) {
            return if (envelope.schemaVersion == BookingDraftEnvelope.CURRENT_SCHEMA_VERSION) {
                envelope.drafts
            } else {
                settings.remove(key)
                emptyList()
            }
        }
        val legacy = runCatching { json.decodeFromString<List<SavedBookingDraft>>(raw) }.getOrNull()
        if (legacy != null) {
            writeEnvelope(legacy)
            return legacy
        }
        settings.remove(key)
        return emptyList()
    }

    fun refresh() { saved.value = list() }

    fun save(entry: SavedBookingDraft) {
        val entries = listOf(entry) + list().filterNot { it.draft.serviceId == entry.draft.serviceId }
        writeEnvelope(entries)
        refresh()
        check(entry in saved.value)
    }

    fun remove(draft: BookingDraft) {
        val entries = list()
        val remaining = entries.filterNot { it.draft.submissionKey == draft.submissionKey }
        if (remaining.size == entries.size) return
        if (remaining.isEmpty()) settings.remove(key) else writeEnvelope(remaining)
        refresh()
    }

    fun clearAll() {
        settings.remove(key)
        saved.value = emptyList()
    }

    private fun writeEnvelope(entries: List<SavedBookingDraft>) {
        settings.putString(
            key,
            json.encodeToString(BookingDraftEnvelope(BookingDraftEnvelope.CURRENT_SCHEMA_VERSION, entries))
        )
    }
}
