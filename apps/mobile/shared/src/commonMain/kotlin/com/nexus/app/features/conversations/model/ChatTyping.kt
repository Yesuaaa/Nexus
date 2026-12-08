package com.nexus.app.features.conversations.model

import kotlinx.coroutines.*
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.datetime.Clock

class ChatTyping(private val scope: CoroutineScope, private val post: suspend (String) -> Unit, private val now: () -> Long = { Clock.System.now().toEpochMilliseconds() }) {
    private val mutable = MutableStateFlow(false)
    val visible = mutable.asStateFlow()
    private var expiry: Job? = null
    private var last: Long? = null
    private var thread: String? = null
    fun received() { expiry?.cancel(); mutable.value = true; expiry = scope.launch { delay(5_000); mutable.value = false } }
    fun outbound(id: String, allowed: Boolean) {
        if(!allowed) return
        if(thread != id) { last = null; thread = id }
        val time = now()
        if(last?.let { time - it in 0 until 3_000 } == true) return
        last = time
        scope.launch { try { post(id) } catch(e: CancellationException) {throw e} catch(_: Exception) { /* Typing is best effort, never a message failure. */ } }
    }
    fun clear() { expiry?.cancel(); mutable.value = false; last = null; thread = null }
}
