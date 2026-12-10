# Request messaging

Internal Messages includes staff-only department team and booking project chats alongside direct messages. The database creates a team chat in the team creation transaction. Chat access requires eligible team membership and current placement in the team's department. Disbanding a team archives the chat for its final eligible roster. These rules also cover department deletion and writes from older API versions during a rollout.

The database creates a project staff chat when a started booking has at least two eligible staff after an activation or staffing transaction. A one-for-one replacement on a single-staff booking leaves it below that threshold. Access requires a project assignment and current membership in the booking's department. A team transfer within that department preserves project access. A department transfer revokes it while leaving the stored project assignment available for review. The client uses the existing client-facing Project Messages thread. Completion or cancellation moves the staff chat to Archived conversations and makes it read-only. Group messages display the sender's name.

The internal conversation list defaults to active chats and accepts `view=archived`. The migration initializes existing teams and qualifying active booking projects. API maintenance checks for eligible bookings with missing staff chats at startup and every 30 seconds. This also picks up staff reactivation. Busy projects are retried on a later pass.

Open internal and project chats clear their history when the live stream reports that access was revoked. Project messages for staff trigger live refreshes only for authorized staff. Clients receive live refreshes for messages they can see. Polling remains available when the live connection is interrupted.

Service, internal and project chats show a temporary typing bubble to other current participants. Typing signals use the private Realtime channel, are checked against current conversation access, expire after five seconds and do not affect message history or unread counts. Service typing starts after a conversation exists. Project chats use current project membership and archived projects cannot send typing signals.

An open chat marks through its newest message when the message is visible in the chat pane and the browser tab is visible. Temporary failures are retried while the message remains visible. Service, internal, and project chats send the displayed message ID so a reply that arrives during the read request stays unread. Existing read requests without a message ID still mark the conversation through its latest visible message on the server.

Participants in service, internal, project, and inquiry chats can edit their own text messages for 15 minutes and unsend them for 2 minutes after sending. Editing keeps the original deadline. Unsending removes the text for everyone and leaves a deletion notice for 30 days. Live updates and polling also refresh older messages that a participant has loaded.

In a writable chat, choose **Reply** from a message's ellipsis menu to quote it above the composer. Canceling a reply keeps the typed draft. The sent reply includes a preview that opens the original, loading earlier history when necessary. An unsent original appears as deleted and its quote is removed after permanent deletion. Shared project replies may quote client-visible messages only, and workflow-generated deliverable cards cannot be edited or unsent in chat.

Developed: 2026-10-30

Accepting a service request records its accepting department, original accepting account, and acceptance time in the same transaction as its move to **Under review**. Bookings for the same client and department share one conversation. The client and the department's current active staff head can exchange messages while at least one linked booking is current. When the last booking is closed, cancelled, or concluded, the thread moves to **Archived conversations** and becomes read-only. Accepting a new booking for the same client and department reopens the existing thread with its history.

Clients switch between **Service** and **Project** in the Messages conversation list. The list opens on Service by default. The Messages link in a client's project details opens that project's conversation with Project selected.

The shared service conversation and its inbox row do not offer **Delete for me**. The legacy authenticated endpoint still implements per-account hiding for participants when all bookings have ended. Its marker leaves the messages, booking records, and other participant's access intact. Project conversation archiving and staff editing or deleting their own individual messages are separate actions.

The inbox groups accepted service threads under the **department head's name** for clients, and under the **client's name** for department heads. Person rows show the name, service count, department when applicable and unread badge. Expand a person to choose a service thread; message previews appear only on individual threads alongside their booking reference and unread badge. Group badges add the unread counts of their loaded threads, and **Load more conversations** adds older bookings to the appropriate existing group. Repeat bookings remain separate workflow records inside the shared thread. The active thread's group opens automatically when following a booking link. Selecting an avatar in the collapsed inbox expands the list to show that person's service threads.

Staff, Admin and Superadmin accounts also have an icon-only people toggle for **Internal chats**. The internal list includes a **Client chats** return link, also accessible in the collapsed conversation rail and on mobile. It exposes active staff and administrator contacts, creates one private direct thread per pair, and lets either participant send plain-text messages. Internal threads use `InternalConversation`, `InternalConversationParticipant` and `InternalMessage`; clients never see the internal contact list or endpoints. Internal read state is per participant, and inactive or deleted accounts cannot receive new messages.

Client groups use the accepting department's ID internally so replacing its head updates the displayed name while retaining the same service threads. Head inboxes group by client ID, keeping accounts with identical names separate. Messages, quotations, approvals, payments and workflow states remain attached to each individual request.

An archived service thread explains that it closed because there are no active bookings. Participants can read messages and past workflow cards and open conversation details. The **Booked services** tab shows **No current booked services**. Sending, replying, editing, unsending, typing, and meeting actions require an active booking.

The **Service Requests** and **Request Inbox** details panels provide an **Open messages** link to the corresponding conversation; messages and the composer are no longer embedded in those panels. Existing Booked Services deep links retain that action for compatibility. Acceptance keeps its details panel open so the head can review the request before following that link. Clients, staff and administrator accounts can see the top-bar message icon; service request threads remain limited to clients and current staff department heads, while internal threads are limited to staff and administrator accounts.

Other clients, ordinary staff, heads of other linked departments, Admins and Superadmins cannot read or send **service request** messages. When a department changes heads, including a temporary handoff, the replacement gets the conversation and the former head loses access. Catalog routing changes do not remove the accepting department's conversation. Closing or cancelling a request preserves conversation history and ends booking-specific actions. Messages are also paused while the department has no active staff head.

Previously accepted requests have no reliable accepting department recorded. Their fields remain null during migration. A currently routed head can explicitly **Start conversation** in their Under review details to claim the request. Competing claims permit exactly one winner; the migration never guesses ownership.

## Realtime delivery and security

Migration `20261203150000_live_conversation_access` publishes private per-account access checks when account, session, project staff, or department assignments change. The API rechecks the affected viewer's open streams once the change commits. Migration `20261207000000_guard_conversation_access_broadcast` lets those changes commit when the database role cannot look up or send a Realtime notification. Periodic checks cover interrupted Realtime delivery.

PostgreSQL triggers publish a private Supabase Broadcast on `request-conversation:<requestId>` after message insertion or an acceptance/status change. Broadcasts contain only an empty invalidation payload. Message text remains in `ServiceRequestMessage` and is returned through authenticated Nexus API requests. Broadcast events participate in the message transaction; retrying an already saved message does not publish a duplicate event.

The API subscribes with its existing server-only Supabase secret. One Supabase client per process shares one channel among all connected viewers of a conversation. Channels are removed when their last viewer disconnects. Browser clients use a same-origin streaming `fetch` with their existing sessionStorage Bearer token. No Supabase key, extra browser token, Supabase Auth session, cookie, or public channel is introduced.

The API verifies current participation for history, writes and stream establishment. It also rechecks the session and participants before each live notification and on five-second heartbeats. Open service, internal, and project threads refresh history every five seconds while visible, including during live delivery outages. Streams rotate after 55 seconds so reconnection uses the existing access-token refresh mechanism. Both initial connection and reconnection reload persisted history to recover missed notifications. The frontend merges messages by ID, preserves drafts on send failure, and reuses a message UUID for retries. History uses stable `(createdAt, id)` cursors, 50 messages per page. Text is limited to 4000 characters and rendered as text, never HTML.

Direct `anon`/`authenticated` access to the message table is revoked and RLS is enabled without browser policies. The API's PostgreSQL connection must have its existing owner/service privileges. Supabase Broadcast uses the server's privileged connection; browser subscriptions to `realtime.messages` are unnecessary. Any project-wide public broadcast policies should not be used to expose conversation content.

Streams send an empty keepalive comment every 10 seconds independently of database validation, so slow access checks do not leave the proxy connection idle. Stream authorization queries select only the conversation ID. Changes received during an access check are queued for a further check; temporary failures send `reconnecting` and end the stream cleanly, while revoked access still closes it with `access-revoked`. Workflow refreshes run one at a time and coalesce overlapping poll, visibility and live-event triggers. History, workflow snapshots and file downloads use repeatable-read transactions with a 20-second execution limit and a 5-second acquisition limit. Read operations retry a temporary database failure once after 150 ms only if the first attempt took less than five seconds. Mutations are not automatically replayed. Persistent temporary database failures return `503` with `Retry-After: 2`; unexpected application errors remain `500`. Server error logs include the HTTP method and route without authorization headers.

This follows Supabase's [database Broadcast](https://supabase.com/docs/guides/realtime/broadcast) and [private channel authorization](https://supabase.com/docs/guides/realtime/authorization) model. The API relays invalidations to retain Nexus's existing authentication and same-origin network rules.

## Setup

1. Set `SUPABASE_URL` and server-only `SUPABASE_SECRET_KEY` in `apps/api/.env`, using the same Supabase project as `DATABASE_URL`. The existing Storage credentials work here too; `SUPABASE_SERVICE_ROLE_KEY` remains a supported fallback. Never prefix these keys with `NEXT_PUBLIC_`.
2. Deploy the pending migrations, including `20261031000000_request_conversations`, `20261101000000_archived_conversations` and `20261101010000_internal_conversations`:

   ```sh
   pnpm --filter @nexus/api exec prisma migrate deploy
   ```

3. Ensure Supabase Realtime is enabled and `realtime.send(jsonb,text,text,boolean)` exists in that project. The migration creates the triggers; adding the message table to a Postgres Changes publication is unnecessary for Broadcast.
4. Restart the API and web application. Any additional reverse proxy must allow streaming responses without buffering `/api/request-conversations/:id/events`. The endpoint sets `X-Accel-Buffering: no` and `Cache-Control: no-store, no-transform`.
5. Accept a test booking as its head. Follow **Open messages**, then open the same conversation from the client's **Messages** page in a second session and exchange messages in both directions. Disconnect/reconnect one browser and verify that saved replies appear. Repeat with an unrelated account to verify access is denied.

Ordinary PostgreSQL and PGlite can apply the same migration without Supabase schemas; triggers skip broadcasts there. History and sending remain available during a Realtime transport outage. The conversation shows **Reconnecting…**, retries with backoff and offers **Refresh messages**. A missing or disabled database Broadcast function requires fixing the Supabase setup to restore immediate updates.

## API

- `GET /api/request-conversations?view=active|archived&before=<conversationId>` lists service conversations for the current client or active department head, newest activity first. The default view is `active`. The `archived` view lists threads with no active bookings and respects per-account hiding. Results use 30-item cursor pagination and include conversation `status`, `nextCursor`, per-thread unread counts and the active inbox's global `unreadCount`.
- `GET /api/request-conversations/:id?before=<messageId>` returns safe participant metadata, `archived`, `canSend`, chronological messages and `nextCursor`. The owning client can view the waiting state before acceptance. Unknown requests, deleted archived conversations and unauthorized participants return `404`.
- `GET /api/request-conversations/:id/messages?ids=<comma-separated IDs>` refreshes up to 50 loaded messages in an authorized service conversation.
- `DELETE /api/request-conversations/:id` hides an archived conversation for the current participant only. Repeated requests are idempotent. Active or unaccepted conversations return `409` and unauthorized requests return `404`. Booking activity timestamps remain unchanged.
- `POST /api/request-conversations/:id/messages` accepts `{ body, clientMessageId, replyToId? }` in active chats. The server derives the sender and conversation and only accepts reply targets that are available in that conversation. Repeating a UUID with the same text and reply target returns the saved message while the chat is active. Archived chats and UUID reuse with different content return `409`.
- `GET /api/request-conversations/:id/events` streams `connected`, `messages-changed`, `heartbeat`, `reconnecting` and `access-revoked` SSE events. No message text or credentials are included in events or URLs.
- `GET /api/internal-conversations/contacts` lists active staff, Admin and Superadmin contacts for an authenticated internal account.
- `GET /api/internal-conversations?view=active|archived&before=<conversationId>` lists accessible direct and group threads. Active chats contribute to the unread count. `POST /api/internal-conversations` accepts `{ recipientId }` and reuses the existing direct thread when one already exists.
- `GET /api/internal-conversations/:id?before=<messageId>` returns the other participant or the group title, `canSend`, chronological messages and `nextCursor`. `PATCH /api/internal-conversations/:id/read` updates the viewer's read marker.
- `POST /api/internal-conversations/:id/messages` accepts `{ body, clientMessageId }` and derives the sender and participants server-side. Internal message triggers publish the same empty private invalidation payload on `internal-conversation:<id>`.

## Verification

Offline PGlite tests apply the complete migration chain, emulate `realtime.send` to inspect private trigger payloads, and cover acceptance, historical claims, participant isolation, forged sender input, duplicate sends, cursor pagination, closed requests, head handoffs, account/role changes, logout, live notification fanout and reconnect history. Browser tests exercise both participants, incoming streamed notifications, mobile layout, failed-send retry, history loading and reconnect behavior. Grouped inbox coverage includes service thread switching, repeat bookings, unread totals, pagination, head replacements, distinct clients with identical names and collapsed-rail navigation. Hosted Supabase delivery must be smoke-tested after deployment with the configured project; automated tests do not access the live database.

## Update — 2026-11-14: Business metadata oversight

[Phase 3D.1](superadmin-messaging-oversight.md) adds a capability-guarded **Business conversation oversight** link from Messages. Its separate administrative read endpoints expose only shared client–department and started-project business metadata. Message bodies, previews, attachments, meeting notes, private DMs and participant read state are excluded. Current service conversations remain shared client–department threads, independently of individual booking closure; project chats retain their existing archive statuses. Existing participant APIs and personal internal chats retain their authorization.
