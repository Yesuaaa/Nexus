package com.nexus.app.features.booking.model

import com.russhwolf.settings.Settings
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

@Serializable data class StoredBookingDraft(val version: Int = 1, val serviceName: String = "", val step: Int = 1, val packageSelected: Boolean = false, val draft: BookingDraft, val pendingSubmission: BookingDraft? = null)

interface BookingDraftStore {
    fun read(userId: String): StoredBookingDraft?
    fun save(userId: String, value: StoredBookingDraft)
    fun clear(userId: String)
}

class BookingDraftStorage(private val settings: Settings) : BookingDraftStore {
    private val json = Json { ignoreUnknownKeys = true }
    override fun read(userId: String): StoredBookingDraft? {
        val key = "booking.draft.$userId"
        val encoded = settings.getStringOrNull(key) ?: return null
        val value = runCatching { json.decodeFromString<StoredBookingDraft>(encoded) }.getOrNull()
        if(value == null || value.version != 1 || value.step !in 1..4 || value.draft.serviceId.isBlank() ||
            (value.pendingSubmission != null && (value.pendingSubmission.serviceId != value.draft.serviceId ||
                value.pendingSubmission.submissionKey != value.draft.submissionKey))) { settings.remove(key); return null }
        return value
    }
    override fun save(userId: String, value: StoredBookingDraft) { require(userId.isNotBlank()); settings.putString("booking.draft.$userId", json.encodeToString(value)) }
    override fun clear(userId: String) { settings.remove("booking.draft.$userId") }
}
