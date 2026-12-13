package com.nexus.app.features.conversations.model

import kotlin.math.min
import kotlin.math.pow
import kotlin.time.Clock
import kotlin.time.Instant

object MessageActionRules {
    const val EDIT_WINDOW_MS = 15L * 60L * 1000L
    const val UNSEND_WINDOW_MS = 2L * 60L * 1000L
    const val MAX_BATCH_REFRESH_IDS = 50
    const val TYPING_OUTBOUND_THROTTLE_MS = 3_000L
    const val TYPING_INBOUND_EXPIRY_MS = 5_000L
    const val SSE_RECONCILE_INTERVAL_MS = 30_000L
    const val SSE_BASE_BACKOFF_MS = 1_000L
    const val SSE_MAX_BACKOFF_MS = 30_000L

    val ARCHIVED_BOOKING_STATUSES = setOf("CLOSED", "CANCELLED", "CONCLUDED")

    fun canEditMessage(
        senderId: String,
        currentUserId: String,
        createdAtIso: String,
        deletedAt: String?,
        hasDeliverable: Boolean,
        canSend: Boolean,
        nowMs: Long = Clock.System.now().toEpochMilliseconds()
    ): Boolean {
        if (!canSend || hasDeliverable || deletedAt != null) return false
        if (currentUserId.isBlank() || senderId != currentUserId) return false
        val createdMs = runCatching { Instant.parse(createdAtIso).toEpochMilliseconds() }.getOrNull() ?: return false
        val elapsed = nowMs - createdMs
        return elapsed in 0L..EDIT_WINDOW_MS
    }

    fun canUnsendMessage(
        senderId: String,
        currentUserId: String,
        createdAtIso: String,
        deletedAt: String?,
        hasDeliverable: Boolean,
        canSend: Boolean,
        nowMs: Long = Clock.System.now().toEpochMilliseconds()
    ): Boolean {
        if (!canSend || hasDeliverable || deletedAt != null) return false
        if (currentUserId.isBlank() || senderId != currentUserId) return false
        val createdMs = runCatching { Instant.parse(createdAtIso).toEpochMilliseconds() }.getOrNull() ?: return false
        val elapsed = nowMs - createdMs
        return elapsed in 0L..UNSEND_WINDOW_MS
    }

    fun chunkIdsForRefresh(ids: Collection<String>, maxBatchSize: Int = MAX_BATCH_REFRESH_IDS): List<List<String>> {
        val safeBatch = maxBatchSize.coerceIn(1, MAX_BATCH_REFRESH_IDS)
        return ids.filter { it.isNotBlank() }.distinct().chunked(safeBatch)
    }

    /**
     * Bounded exponential backoff (1s..30s) with ±20% jitter.
     * [randomUnit] should be in [0.0, 1.0].
     */
    fun computeReconnectDelayMs(attempt: Int, randomUnit: Double): Long {
        val safeAttempt = attempt.coerceAtLeast(0).coerceAtMost(6)
        val raw = SSE_BASE_BACKOFF_MS * 2.0.pow(safeAttempt.toDouble())
        val capped = min(raw, SSE_MAX_BACKOFF_MS.toDouble())
        val clampedRandom = randomUnit.coerceIn(0.0, 1.0)
        val jitterFactor = 0.8 + (clampedRandom * 0.4)
        return (capped * jitterFactor).toLong().coerceIn(500L, SSE_MAX_BACKOFF_MS)
    }

    fun isConversationArchived(bookings: List<ConversationBooking>): Boolean =
        bookings.isNotEmpty() && bookings.all { it.status in ARCHIVED_BOOKING_STATUSES }
}
