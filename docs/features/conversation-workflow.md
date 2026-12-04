# Conversation-centered service requests

Developed: 2026-10-30

After a department head accepts a request for consultation, its existing conversation becomes the workspace for requirements, consultation appointments, quotations, formal client decisions, agreements, payment evidence, and project activation. Booking submission, department routing, and ordinary messages retain their existing records and endpoints.

## Workflow and configuration

The backend owns the workflow state independently of the legacy request status:

`CONSULTATION → QUOTATION_PENDING → CLIENT_APPROVAL → AGREEMENT_PAYMENT_PENDING → READY_FOR_ACTIVATION → ACTIVE_PROJECT`

Revision requests return work to the head. Declined, cancelled, and on-hold states are handled explicitly. The workflow tracker and next-action text reflect persisted state. Chat text cannot approve quotations or complete payment requirements.

Service Management exposes commencement policies for consultation, payment, and internal quotation approval. Formal client quotation acceptance also confirms the service agreement, including for services with the legacy signed-agreement policy. Policies are copied when a request is accepted, so changing a catalog service does not remove mandatory requirements from an existing conversation. Fixed-price requests can use their booked pricing without negotiation; the client must still make the formal quotation decision.

The conversation tools menu contains only Attach file, Request information, Schedule consultation/meeting, Create quotation, and Project activation. Actions appear only when at least one current booking is at an eligible stage. A file draft stays tied to the booking selected when the file was picked. Booking controls are in the Booked services tab, where the cancellation form identifies the selected service by name and reference. Ended bookings leave the selector and retain their workflow cards in the thread as history. Payment stays in the conversation cards.

## Structured actions

- Requirements have requested, submitted, and completed states. Clients can submit a text response or attach 1–5 supporting files (PDF, Word, PNG, JPEG or plain text; up to 5 MB each). Files can be added in batches and removed before submission. Upload and save retries retain the draft and reuse completed uploads. Both participants can open every attachment in the submitted requirement. The head reviews submissions before mandatory requirements are satisfied.
- **Schedule consultation/meeting** opens a conversation-level invitation sheet above the chat composer. The message draft remains editable while scheduling. Meetings can be general or linked to booked services and appear once in the shared timeline. Clients may request rescheduling and heads may confirm changes or cancel before the meeting ends. Scheduled meetings complete automatically at their end time; a completed meeting satisfies the consultation requirement only for explicitly linked services. A general meeting does not change booking requirements. Existing booking-specific consultation history remains available.
- Quotations retain scope, deliverables, line items, timeline, payment terms, validity, and version history. Only the latest published, unexpired version can be accepted.

  Sent quotation cards show the associated service request's reference number inside the card for clients, department heads and assigned approvers. Older bookings without a reference display their request ID.

  The quotation editor uses the original inline draft frame above the chat composer, preserving its four-step flow, scrolling, size limit and sticky action bar. Opening a quotation leaves the chat layout and details-panel preference unchanged; toggling chat details preserves the quotation draft. Currency and time menus use the shared Radix selects. Amounts show thousands separators while typing and two decimal places on blur; submission retains plain decimal strings. Commencement payment and validity share a row. Validity fills its column beside the commencement amount and matches its field height, showing the selected date and time beside a calendar icon. It uses the same compact keyboard-accessible calendar popup as Staff Workload, with the full deadline available in its tooltip. Hour/minute/AM–PM selectors beneath the shared calendar set the local expiry time; Apply commits the deadline and Cancel discards picker edits. Past dates are disabled, and deadlines must fall within the next year.

- Formal client acceptance stores an immutable approval identifying the account, quotation version, amount, currency, and timestamp. It confirms the service agreement, prepares the payment requirement, and creates one draft project with deliverables as milestones atomically. A separate signed agreement is not part of the commencement checklist.
- The payment card uses Xendit Hosted Checkout for mandatory PHP commencement payments. Test and live modes use separate configuration. The client can accept a payment-required quotation once checkout is configured and the quote is in PHP. A webhook with a valid callback token or an authenticated payment check triggers a server-side lookup of the session and captured payment before the booking advances. Billing labels test payments and excludes them from invoice allocation.
- A required card deposit must be within the Philippine card limits, PHP 20.00 to PHP 700,000.00. Quotation creation, acceptance and checkout enforce the same range. Billing and live checkout lock the booking and check recorded invoice payments against the agreed total. A pending live deposit reserves its share of the total. A recorded capture counts once even before invoice allocation. Previously over-collected bookings require reconciliation against the actual receipts.
- A confirmed Xendit refund records a separate adjustment against the original capture. Partial and full refunds reduce recognized collections and invoice credits. A refund reopens the payment requirement for bookings that still await activation. A fully refunded deposit by itself permits booking cancellation. The existing capture remains visible in payment history, and the booking does not open a second checkout automatically.
- Cancel booking and Decline quotation both check for positive invoice payments, submitted or verified commencement payments, and checkout sessions that remain payable. Billing rejects new invoice payment entries once the related request is closed or cancelled. Invoice payment recording, checkout creation, payment verification, and cancellation share the booking lock. A valid capture from an existing session can still be recorded after a historical cancellation without reopening the booking.
- Manual proof submission and review are disabled. Existing submitted proof remains in the historical record, and the client can complete the payment through hosted Xendit checkout. Eligible pending payments can use the local simulator when explicitly enabled and hosted checkout is unavailable.

- Staffing selection records the approving head. Availability, specialties, workload, and department scope inform selection; activation rechecks eligibility. The head can update assignments on active services without creating another project workspace.
- Activation requires formal quotation acceptance, verified mandatory payment, completed information requirements, and approved staffing, then opens the project workspace with deliverables as milestones. **Project activation** is the last conversation tool when a booking is ready. Choosing its booking opens a project setup modal without changing the chat-details preference. The head selects active department employees, approves staffing, and then explicitly activates the project in the same modal. Cancel discards unsaved selections; failed saves retain them for retry. Chat details shows assigned staff and shortcuts to project setup or the staff-management modal, including for active projects. Repeated actions cannot create additional projects.

Files are stored privately with metadata and downloaded through an authenticated, request-scoped endpoint. File uploads, requirement submissions, and formal actions remain separate from ordinary message records. System cards link to the corresponding persisted records.

## Scoped access

Clients see their own conversation, public workflow events, documents, and activated project. They never receive staffing selections, internal notes, approver assignments, or unpublished proposals. Draft projects remain hidden from client-facing project APIs and listings, including cancelled drafts that never started.

The current active head of the accepted department manages the workflow. Reassigning the head revokes the former head's access. Staff members can update project milestones only when actively assigned to that project, still in its accepted department, and backed by an active Staff account.

Administrators do not gain conversation access from their role. When a booking requires internal quotation approval and has no eligible approver, the quotation editor asks the department head to assign one before drafting the quote. The head can replace the assigned approver on the pending quotation card in their conversation. Reassignment keeps the quotation version and legacy payment verifier. Assigned active Admin or Superadmin accounts use **Workflow Approvals** to review permitted quotation records.

The notification bell links clients and heads to the affected conversation and assigned approvers to the dedicated approval workspace. Notifications are filtered using current record access.

## Implementation and verification

### Xendit test checkout

Configured Xendit hosted checkout takes precedence over the local booking simulator in both test and live modes. With hosted checkout disabled, set `WORKFLOW_LOCAL_PAYMENT_SIMULATOR=true` in development or test to use **Simulate payment** without contacting a provider. Production-mode local showcases also require `WORKFLOW_SHOWCASE_PAYMENT_SIMULATOR=true` and a loopback connection to `nexus_dev`. Local simulation and hosted test checkout record test payments. The invoice checkout simulator uses its own `BILLING_LOCAL_SIMULATOR` flag.

1. Ensure `DIRECT_URL` points to the development database, then run `pnpm --filter @nexus/api exec prisma migrate deploy` to apply pending migrations, including `20261204010000_xendit_test_checkout`.
2. In Xendit's Test Mode, create a secret API key starting with `xnd_development_`. Set the **Payment Session – Completed** webhook URL to `https://<your-tunnel-domain>/api/webhooks/xendit` and copy the webhook verification token. The public HTTPS tunnel forwards to the API on port 3001 by default. [Xendit integration setup](https://docs.xendit.co/docs/payments-integration-setup)
3. In `apps/api/.env` when running the API directly (or the root `.env` when running the API in Docker), set `WORKFLOW_XENDIT_TEST_ENABLED=true`, `XENDIT_TEST_SECRET_KEY`, `XENDIT_TEST_WEBHOOK_TOKEN`, and `XENDIT_TEST_PUBLIC_API_ORIGIN` (the tunnel origin without a path). Set `WEB_ORIGIN` to the browser origin, such as `http://localhost:5173`. Restart the API in development or test mode. Xendit returns the browser through the tunnel to Messages on `WEB_ORIGIN`.
4. Accept a quotation with an upfront amount on a test booking, choose **Pay with Xendit**, and use a [Xendit test card](https://docs.xendit.co/docs/cards-simulate-card-scenarios). The card updates once the webhook or **Check payment** verifies the capture. An abandoned checkout can resume while its session is active.

### Xendit live checkout

Enable the Cards channel in the Xendit Live Mode dashboard. Give the production API a live secret key and the live webhook token. Set `WORKFLOW_XENDIT_LIVE_ENABLED=true`, `XENDIT_LIVE_SECRET_KEY`, `XENDIT_LIVE_WEBHOOK_TOKEN`, and `XENDIT_LIVE_PUBLIC_API_ORIGIN`. The public API origin and `WEB_ORIGIN` must use HTTPS. With the production Compose file, set the browser origin in `PROD_WEB_ORIGIN`. Point the live **Payment Session – Completed** and **Unified Refunds – Refund Request Succeeded** webhooks to `/api/webhooks/xendit` on the public API origin. Apply the refund migration before enabling the refund callback. [Xendit integration setup](https://docs.xendit.co/docs/payments-integration-setup)

### Workflow migrations

The migration `20261031010000_request_workflow` adds workflow records, private files, consultation schedules, versioned quotations, immutable approvals/events, action receipts, agreements, payments, project assignments, milestones, and notifications. Existing accepted requests are backfilled conservatively; existing service requests and chat history are preserved. `20261102010000_conversation_meetings` adds shared meetings and optional service links, with private conversation invalidations and RLS. `20261106010000_quotation_acceptance_agreement` confirms agreements for existing accepted quotations and releases paid bookings waiting only on the obsolete signature step; held bookings remain on hold. Run pending migrations with `pnpm --filter @nexus/api exec prisma migrate deploy` before starting the updated API.

`20261106000000_requirement_attachments` adds multiple requirement attachments and backfills existing single-file submissions. Requirement snapshots expose `fileIds`; `SUBMIT_REQUIREMENT` accepts 1–5 distinct `fileIds` belonging to the signed-in client and the same request. The legacy `fileId` input remains supported. Rejected submissions replace their attachment selection when resubmitted.

`POST /api/request-conversations/:id/meetings` accepts `clientActionId`, `startsAt`, `endsAt`, `location`, `notes`, and `bookingIds`. The current active department head can link a meeting to one or more active bookings in the chat scheduler. Leaving the selection empty creates a general meeting. Invitation retries reuse their UUID. An elapsed linked meeting counts toward the selected bookings' consultation requirements immediately. A startup and 15-second maintenance sweep persists completion, clears pending reschedule requests, and increments the meeting version. The legacy `COMPLETE` action remains available after the end time. `PATCH /api/request-conversations/:id/meetings/:meetingId` also accepts `REQUEST_RESCHEDULE`, `RESCHEDULE`, `KEEP_SCHEDULE`, or `CANCEL` with `expectedVersion` before the meeting ends. The client can request rescheduling, and the head manages the schedule.

New conversation meetings record the scheduling user's ID so the shared timeline can align the card to the sender. Existing meetings without recorded attribution remain unattributed; a later change of department head does not change the sender. Requirement cards use their original request event and quotation cards use their creator rather than the actor of a later status update.

Exact invitation retries return the saved meeting even after the original start time passes. New invitations retain the original input fingerprint so these retries also work after rescheduling. An older invitation can be replayed against the stored schedule.

API integration tests use offline PGlite. They verify authoritative transitions, quotation validity/versioning, idempotency, approval history, activation gates, project uniqueness, current-head scope, client data projections, and private downloads. Browser coverage includes quotation review, Xendit checkout, notifications, project handoff, milestone controls, and mobile layouts.

Workflow reads retain repeatable-read consistency with a 20-second transaction timeout and a 10-second connection wait budget. Department heads load additional staffing and approval data, which can exceed Prisma's default five-second timeout against a remote database. While a conversation is open, its active bookings refresh on the live stream and the workflow polling interval. The chat loads ended workflows for history and refreshes an ended booking when its update timestamp changes, such as after a late payment confirmation. Opening the file picker captures the booking ID so later booking changes cannot redirect the upload.

The history response includes the conversation's message history version. Edits, unsends, and retention purges advance it. The browser uses that version to retain loaded older messages across ordinary polls and refresh them when their content can have changed.
