# Mobile Phase 3 Verification (#378)

## Scope Implemented

- **Messaging Actions (`#378`):**
  - Added reply, edit, and unsend across both request chat (`ConversationsViewModel`, `ChatScreen`) and project chat (`ProjectChatViewModel`, `ProjectChatScreen`), preserving `clientMessageId` retry identities and `replyToId` targets across retries.
  - Enforced server-aligned 15-minute edit and 2-minute unsend windows, deliverable non-editability, and current participant/`canSend` permissions via `MessageActionRules`.
  - Added edited/tombstone/reply/inbox updates and batched cached message refresh in chunks of at most 50 (`GET /:id/messages?ids=...`) when `messageHistoryVersion` advances.
- **Realtime & Typing:**
  - Added shared `ConversationSseClient` supporting generic typing indicators (no sender identity on SSE), 3-second outbound throttle, and 5-second inbound expiry.
  - Replaced 15s polling in `ProjectChatScreen` with resumed-only project SSE using bounded exponential backoff + jitter, 30-second periodic reconciliation, and immediate stop on access revocation (`401`/`403`/`404`) or session/account change.
- **Archived Hide, Cleanup & Meetings:**
  - Added archived request hide (`DELETE /api/request-conversations/:id`) and fixed archived request filtering.
  - Removed confirmed unused `ProjectConversationScreen` / `ProjectMessageItem` and unused `ConversationsViewModel` / `ClientCommunicationRepository` project-thread methods.
  - Replaced raw `"YYYY-MM-DD HH:mm"` input in `ConversationMeetingCard` with timezone-aware Material3 DatePicker + TimePicker and future-time validation; repaired corrupted `?` punctuation (`–`, `·`, `…`).

## Automated Evidence

- Mobile shared host tests (`Phase3MessagingAndRealtimeTest`, `CommunicationTest`, `CommunicationRecoveryTest`): executed via `.\gradlew.bat :shared:testAndroidHostTest --no-daemon`.
- iOS runtime/build evidence: **Blocked: Mac unavailable**.
