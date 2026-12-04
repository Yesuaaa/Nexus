# Conversation-centered service requests

Developed: 2026-10-30

After a department head accepts a request for consultation, its existing conversation becomes the workspace for requirements, consultation appointments, quotations, formal client decisions, agreements, payment evidence, and project activation. Booking submission, department routing, and ordinary messages retain their existing records and endpoints.

## Workflow and configuration

The backend owns the workflow state independently of the legacy request status:

`CONSULTATION → QUOTATION_PENDING → CLIENT_APPROVAL → AGREEMENT_PAYMENT_PENDING → READY_FOR_ACTIVATION → ACTIVE_PROJECT`

Revision requests return work to the head. Declined, cancelled, and on-hold states are handled explicitly. The workflow tracker and next-action text reflect persisted state. Chat text cannot approve quotations or complete payment requirements.

Service Management exposes commencement policies for consultation, payment, and internal quotation approval. Formal client quotation acceptance also confirms the service agreement, including for services with the legacy signed-agreement policy. Policies are copied when a request is accepted, so changing a catalog service does not remove mandatory requirements from an existing conversation. Fixed-price requests can use their booked pricing without negotiation; the client must still make the formal quotation decision.

The conversation tools menu contains only Attach file, Request information, Schedule consultation/meeting, Create quotation, and Project activation. Actions appear only when at least one current booking is at an eligible stage; completed projects retain attachments and meetings. Payment stays in the conversation cards. Staffing is edited in a modal, while chat details shows the assigned team and workflow controls. Approver assignments and private notes are available under Internal tools in chat details.

## Structured actions

- Requirements have requested, submitted, and completed states. Clients can submit a text response or attach 1–5 supporting files (PDF, Word, PNG, JPEG or plain text; up to 5 MB each). Files can be added in batches and removed before submission. Upload and save retries retain the draft and reuse completed uploads. Both participants can open every attachment in the submitted requirement. The head reviews submissions before mandatory requirements are satisfied.
- **Schedule consultation/meeting** opens a conversation-level invitation sheet above the chat composer. The message draft remains editable while scheduling. Meetings can be general or linked to booked services and appear once in the shared timeline. Clients may request rescheduling and heads may confirm changes or cancel before the meeting ends. Scheduled meetings complete automatically at their end time; a completed meeting satisfies the consultation requirement only for explicitly linked services. A general meeting does not change booking requirements. Existing booking-specific consultation history remains available.
- Quotations retain scope, deliverables, line items, timeline, payment terms, validity, and version history. Only the latest published, unexpired version can be accepted.

  Sent quotation cards show the associated service request's reference number inside the card for clients, department heads and assigned approvers. Older bookings without a reference display their request ID.

  The quotation editor uses the original inline draft frame above the chat composer, preserving its four-step flow, scrolling, size limit and sticky action bar. Opening a quotation leaves the chat layout and details-panel preference unchanged; toggling chat details preserves the quotation draft. Currency and time menus use the shared Radix selects. Amounts show thousands separators while typing and two decimal places on blur; submission retains plain decimal strings. Commencement payment and validity share a row. Validity fills its column beside the commencement amount and matches its field height, showing the selected date and time beside a calendar icon. It uses the same compact keyboard-accessible calendar popup as Staff Workload, with the full deadline available in its tooltip. Hour/minute/AM–PM selectors beneath the shared calendar set the local expiry time; Apply commits the deadline and Cancel discards picker edits. Past dates are disabled, and deadlines must fall within the next year.

- Formal client acceptance stores an immutable approval identifying the account, quotation version, amount, currency, and timestamp. It confirms the service agreement, prepares the payment requirement, and creates one draft project with deliverables as milestones atomically. A separate signed agreement is not part of the commencement checklist.
- The conversation payment card supports Xendit Hosted Checkout in test mode for the accepted quotation's PHP commencement amount. A webhook with a valid callback token or an authenticated payment check triggers a server-side lookup of the session and captured payment. Nexus checks the amount before advancing the booking. Billing labels these test payments and excludes them from invoice allocation.
- Manual proof submission and review are disabled. Existing submitted proof remains in the historical record, and the client can complete that booking through hosted Xendit test checkout. The local simulator is available only when explicitly enabled and hosted checkout is unavailable.

- Staffing selection records the approving head. Availability, specialties, workload, and department scope inform selection; activation rechecks eligibility. The head can update assignments on active services without creating another project workspace.
- Activation requires formal quotation acceptance, verified mandatory payment, completed information requirements, and approved staffing, then opens the project workspace with deliverables as milestones. **Project activation** is the last conversation tool when a booking is ready. Choosing its booking opens a project setup modal without changing the chat-details preference. The head selects active department employees, approves staffing, and then explicitly activates the project in the same modal. Cancel discards unsaved selections; failed saves retain them for retry. Chat details shows assigned staff and shortcuts to project setup or the staff-management modal, including for active projects. Repeated actions cannot create additional projects.

Files are stored privately with metadata and downloaded through an authenticated, request-scoped endpoint. File uploads, requirement submissions, and formal actions remain separate from ordinary message records. System cards link to the corresponding persisted records.

## Scoped access

Clients see their own conversation, public workflow events, documents, and activated project. They never receive staffing selections, internal notes, approver assignments, or unpublished proposals. Draft projects remain hidden from client-facing project APIs and listings, including cancelled drafts that never started.

The current active head of the accepted department manages the workflow. Reassigning the head revokes the former head's access. Staff members can update project milestones only when actively assigned to that project, still in its accepted department, and backed by an active Staff account.

Administrators do not gain conversation access from their role. The head explicitly assigns quotation approvers per request. Assigned active Admin or Superadmin accounts use **Workflow Approvals** to review permitted quotation records. Historical payment reviewer assignments and records remain available for audit.

The notification bell links clients and heads to the affected conversation and assigned approvers to the dedicated approval workspace. Notifications are filtered using current record access.

## Implementation and verification

### Xendit test checkout

When hosted Xendit test checkout is configured, it takes precedence over the local booking simulator. With hosted checkout disabled, set `WORKFLOW_LOCAL_PAYMENT_SIMULATOR=true` in development or test to use **Simulate payment** without contacting a provider. Production-mode local showcases also require `WORKFLOW_SHOWCASE_PAYMENT_SIMULATOR=true` and a loopback connection to `nexus_dev`. Both paths record test payments. The invoice checkout simulator uses its own `BILLING_LOCAL_SIMULATOR` flag.

1. Ensure `DIRECT_URL` points to the development database, then run `pnpm --filter @nexus/api exec prisma migrate deploy` to apply pending migrations, including `20261204010000_xendit_test_checkout`.
2. In Xendit's Test Mode, create a secret API key starting with `xnd_development_`. Set the **Payment Session – Completed** webhook URL to `https://<your-tunnel-domain>/api/webhooks/xendit` and copy the webhook verification token. The public HTTPS tunnel forwards to the API on port 3001 by default. [Xendit integration setup](https://docs.xendit.co/docs/payments-integration-setup)
3. In `apps/api/.env` when running the API directly (or the root `.env` when running the API in Docker), set `WORKFLOW_XENDIT_TEST_ENABLED=true`, `XENDIT_TEST_SECRET_KEY`, `XENDIT_TEST_WEBHOOK_TOKEN`, and `XENDIT_TEST_PUBLIC_API_ORIGIN` (the tunnel origin without a path). Set `WEB_ORIGIN` to the browser origin, such as `http://localhost:5173`. Restart the API in development or test mode. Xendit returns the browser through the tunnel to Messages on `WEB_ORIGIN`.
4. Accept a quotation with an upfront amount on a test booking, choose **Pay with Xendit**, and use a [Xendit test card](https://docs.xendit.co/docs/cards-simulate-card-scenarios). The card updates once the webhook or **Check payment** verifies the capture. An abandoned checkout can resume while its session is active.

### Workflow migrations

The migration `20261031010000_request_workflow` adds workflow records, private files, consultation schedules, versioned quotations, immutable approvals/events, action receipts, agreements, payments, project assignments, milestones, and notifications. Existing accepted requests are backfilled conservatively; existing service requests and chat history are preserved. `20261102010000_conversation_meetings` adds shared meetings and optional service links, with private conversation invalidations and RLS. `20261106010000_quotation_acceptance_agreement` confirms agreements for existing accepted quotations and releases paid bookings waiting only on the obsolete signature step; held bookings remain on hold. Run pending migrations with `pnpm --filter @nexus/api exec prisma migrate deploy` before starting the updated API.

`20261106000000_requirement_attachments` adds multiple requirement attachments and backfills existing single-file submissions. Requirement snapshots expose `fileIds`; `SUBMIT_REQUIREMENT` accepts 1–5 distinct `fileIds` belonging to the signed-in client and the same request. The legacy `fileId` input remains supported. Rejected submissions replace their attachment selection when resubmitted.

`POST /api/request-conversations/:id/meetings` accepts `clientActionId`, `startsAt`, `endsAt`, `location`, `notes`, and `bookingIds` (an empty list creates a general meeting). Only the current active department head may schedule. Invitation retries reuse their UUID. The API reports elapsed scheduled meetings as completed and counts them for linked consultation requirements immediately. A startup and 15-second maintenance sweep persists completion, clears pending reschedule requests, and increments the meeting version; after downtime it catches up on restart. The legacy `COMPLETE` action remains available to the head only after the end time. `PATCH /api/request-conversations/:id/meetings/:meetingId` also accepts `REQUEST_RESCHEDULE`, `RESCHEDULE`, `KEEP_SCHEDULE`, or `CANCEL` with `expectedVersion`; those changes cannot be applied after the meeting ends. Only the client may request rescheduling; the head manages the schedule. Closed conversations are read-only, and service links must belong to the same shared conversation.

New conversation meetings record the scheduling user's ID so the shared timeline can align the card to the sender. Existing meetings without recorded attribution remain unattributed; a later change of department head does not change the sender. Requirement cards use their original request event and quotation cards use their creator rather than the actor of a later status update.

API integration tests use offline PGlite. They verify authoritative transitions, quotation validity/versioning, idempotency, approval history, activation gates, project uniqueness, current-head scope, client data projections, and private downloads. Browser coverage includes quotation review, Xendit checkout, notifications, project handoff, milestone controls, and mobile layouts.

Workflow reads retain repeatable-read consistency with a 20-second transaction timeout and a 10-second connection wait budget. Department heads load additional staffing and approval data, which can exceed Prisma's default five-second timeout against a remote database. The selected booking uses the sidebar's workflow controller; background controllers load only the other bookings, avoiding duplicate initial reads and polling. Regression tests cover slow head workflow reads and one poll per booking.
