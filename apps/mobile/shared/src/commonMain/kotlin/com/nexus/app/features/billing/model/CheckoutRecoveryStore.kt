package com.nexus.app.features.billing.model

import com.russhwolf.settings.Settings
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

class CheckoutRecoveryStore(
    private val settings: Settings,
    private val json: Json = Json { ignoreUnknownKeys = true; encodeDefaults = true }
) {
    private fun key(accountId: String) = "nexus.checkout.pending.$accountId"

    fun save(accountId: String, record: PendingCheckoutRecord) {
        if (accountId.isBlank()) return
        settings.putString(key(accountId), json.encodeToString(record))
    }

    fun read(accountId: String): PendingCheckoutRecord? {
        if (accountId.isBlank()) return null
        val raw = settings.getStringOrNull(key(accountId)) ?: return null
        return runCatching { json.decodeFromString<PendingCheckoutRecord>(raw) }.getOrNull()
    }

    fun clear(accountId: String) {
        if (accountId.isBlank()) return
        settings.remove(key(accountId))
    }

    fun clearMatching(accountId: String, kind: PendingCheckoutKind, targetId: String) {
        val current = read(accountId) ?: return
        if (current.kind == kind && current.targetId == targetId) {
            clear(accountId)
        }
    }
}
