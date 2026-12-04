# Inquiry Chat

Signed-in clients open **Messages → Inquiry Chat** to browse active services. Selecting a service opens its inquiry history or a composer for the first message. The first successful send creates a single thread for the client and service. Opening the same service always uses that thread. Messages are plain text and may contain up to 4,000 characters.

Current active Staff department heads see client inquiries for the services assigned to their department. All eligible heads share the timeline and can reply. Each account has its own unread marker. Changing a head or service assignment updates access to the full history. Prior replies keep their authors. A service without an eligible head can receive client messages while it awaits an available head. Deactivation removes a service from the picker and makes existing chats read-only. Heads can still read the history of inactive services while their assignment is current.

Inquiry Chat has its own conversation, message, and read marker records. It starts before the booking workflow and sends no service request. The administrative guest inquiry inbox stays independent.

An open inquiry marks through its newest message when the message is visible in the chat pane and the browser tab is visible. If a read update fails temporarily, the open inquiry retries it while the message remains visible.

| Authenticated endpoint                                         | Purpose                                                         |
| -------------------------------------------------------------- | --------------------------------------------------------------- |
| `GET /api/inquiry-conversations/services`                      | List active services the client has yet to inquire about.       |
| `GET /api/inquiry-conversations?before=&q=`                    | List the current account's inquiry threads and unread counts.   |
| `GET /api/inquiry-conversations/unread`                        | Get the current account's total unread count.                   |
| `GET /api/inquiry-conversations/services/:serviceId`           | Get the client's conversation or a draft for an active service. |
| `GET /api/inquiry-conversations/:id`                           | Get a visible thread with paginated history.                    |
| `POST /api/inquiry-conversations/services/:serviceId/messages` | Send as the client, creating the thread on the first send.      |
| `POST /api/inquiry-conversations/:id/messages`                 | Send in an existing visible thread.                             |
| `PATCH /api/inquiry-conversations/:id/read`                    | Mark through the supplied message ID for the current account.   |
| `GET /api/inquiry-conversations/:id/events`                    | Open an authorized stream of message invalidations.             |

The service derives the sender from the session and enforces current client ownership or department headship. The database enforces the client and service pair and message retry identifiers. Private Supabase broadcasts contain only empty invalidations. The API checks participation before relaying updates and on five-second heartbeats. Open threads also refresh history every five seconds while visible, including during live delivery outages.

While composing in an existing inquiry, a participant sends a throttled typing signal to `POST /api/inquiry-conversations/:id/typing`. The API checks current participation and broadcasts only the sender's account ID on the private inquiry channel. Other authorized viewers see a temporary typing bubble, which clears after five seconds. Typing signals are transient and do not create messages or update unread counts. Typing indicators depend on the configured Supabase Realtime connection.

The migration is `20261203120000_inquiry_conversations`. It uses the existing API Realtime configuration. The database trigger skips broadcast in offline environments without Supabase Realtime, so saved history and messaging still work there.
