package com.nexus.app.core.storage

import com.russhwolf.settings.Settings
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

@Serializable data class PendingCheckout(val kind: String, val id: String)

class CheckoutRecovery(private val settings: Settings) {
    fun read(userId: String): PendingCheckout? = settings.getStringOrNull("checkout.$userId")?.let {
        runCatching { Json.decodeFromString<PendingCheckout>(it) }.getOrNull()
    }
    fun remember(userId: String, kind: String, id: String) {
        require(userId.isNotBlank() && kind in setOf("invoice", "workflow"))
        settings.putString("checkout.$userId", Json.encodeToString(PendingCheckout(kind, id)))
    }
    fun clear(userId: String) { settings.remove("checkout.$userId") }
}
