# Mobile client parity execution

Tracking: [#376](https://github.com/Yesuaaa/Nexus/issues/376),
[#377](https://github.com/Yesuaaa/Nexus/issues/377),
[#378](https://github.com/Yesuaaa/Nexus/issues/378),
[#379](https://github.com/Yesuaaa/Nexus/issues/379).

## Pinned baseline

- Mobile: `2f0ad5718b30e8ae53fac4a07ce5cb983e178162`.
- Development web/API: `772d96c8d56a26d82b1a36fa006654608ada4d74`.
- Recovered QA patch: `85a7ab75c58887f3cb97baf6c546fd149b52f2e1`.
- Original integration branch: `integration/mobile-client-parity`.
- Current working branch: `376-choremobile-sync-development-and-recover-verified-mobile-qa-fixes`.
- Integration remains local; merge and QA recovery are staged for verification.

## USER parity matrix

Existing source wiring is not runtime certification. Android and iOS evidence
below starts pending and must be updated from executed checks, not assumptions.

| USER area/action                                                   | API contract                                                                | Phase | Android evidence                      | iOS evidence |
| ------------------------------------------------------------------ | --------------------------------------------------------------------------- | ----- | ------------------------------------- | ------------ |
| Register, login, refresh, logout, session restoration              | `/api/auth/*`                                                               | 1, 4  | Pending                               | Pending      |
| Authentication EN/FIL, recovery handoff, legal links               | Web auth/legal content baseline                                             | 4     | Pending                               | Pending      |
| Dashboard KPIs and outstanding actions                             | `/api/request-workflows/outstanding-actions` and existing dashboard queries | 1     | QA tests recovered; execution pending | Pending      |
| Service discovery, search, pagination, package/specialist profiles | `/api/client/services/*`                                                    | 1, 4  | Pending                               | Pending      |
| Booking wizard, retry identity, draft recovery                     | `/api/client/service-requests`                                              | 4     | Pending                               | Pending      |
| Request list/detail, filters, KPIs, cancellation                   | `/api/service-requests/*`, workflow actions                                 | 1     | Pending                               | Pending      |
| Request inbox/history, send/retry, read receipts, attachments      | `/api/request-conversations/*`, workflow files                              | 3     | Pending                               | Pending      |
| Reply, edit, unsend, typing, archived thread hide                  | Request/project message actions and events                                  | 3     | Pending                               | Pending      |
| Requirements, consultation, quotations, agreement, manual proof    | `/api/request-workflows/:id` and actions/files                              | 2, 3  | Pending                               | Pending      |
| Hosted commencement checkout, return, status recovery              | Workflow Xendit checkout/check                                              | 2     | Pending                               | Pending      |
| Billing logs, receipts and payment proof                           | Workflow client billing/files                                               | 2     | Pending                               | Pending      |
| Issued invoice list/detail/PDF, checkout and refund ledger         | `/api/request-workflows/billing/invoices/*`                                 | 2     | Pending                               | Pending      |
| Project list, detail, brief, change/cancel requests                | `/api/projects/*`                                                           | 1, 4  | Pending                               | Pending      |
| Approved visible notes and safe team summaries                     | `/api/projects/:id`                                                         | 4     | Pending                               | Pending      |
| Deliverable review and revision request                            | Existing client deliverable actions                                         | 1, 4  | Pending                               | Pending      |
| Project conversation, history, read, replies/actions, SSE          | `/api/project-conversations/*`                                              | 3     | Pending                               | Pending      |
| Calendar and meeting join/reschedule                               | Existing project/calendar and conversation meeting APIs                     | 3, 4  | Pending                               | Pending      |
| Notification list, read/all, resource routing                      | Workflow notifications and typed mobile routes                              | 2, 4  | Pending                               | Pending      |
| Profile details, About, avatar/banner and password change          | `/api/auth/profile*`, change-password                                       | 4     | Pending                               | Pending      |
| Preferences, light/dark, timezone/date/time and sessions           | `/api/auth/settings`, `/api/auth/sessions/*`                                | 4     | Pending                               | Pending      |
| Help and support                                                   | Existing help content and configured support handoff                        | 4     | Pending                               | Pending      |

## Environments and release evidence

Android resolves `-PNEXUS_API_BASE_URL` before `NEXUS_API_BASE_URL` environment.
iOS receives the same setting through its build configuration/Info.plist. Debug
defaults to `http://localhost:3001`; devices need port forwarding or an explicit
reachable origin. Relative images use the same resolved origin as API calls.
Release requires a remote HTTPS origin without credentials, path, query or
fragment and a non-placeholder `NEXUS_SUPPORT_EMAIL`. Android local cleartext
exceptions are confined to debug resources. Backend/provider secrets stay in API.

No native push, self-service reset/delete, deployment, live financial transaction,
or live database migration is part of this work. Test invoice checkout does not
settle real balances. Payment return is navigation only, never proof of payment.

macOS CI adds shared iOS tests/framework compilation and unsigned simulator app
compilation. This Windows workspace cannot certify iOS runtime behavior; the
production gate remains pending until macOS/device evidence is recorded. No push
or PR before verified diff review and explicit approval.

## Continued implementation, 2026-12-08

Appearance now updates Material and custom surface/text tokens reactively. Account
preferences load after session restoration and on resume, and reset on session
boundaries. Profile preference responses are guarded against expired generations.
Date/time formatting follows the account settings; invoice date-only values retain
their calendar day. Calendar intentionally retains its labeled Philippine schedule.

Booking drafts are versioned and account-scoped. The wizard restores fields, step,
package choice and submission identity, rechecks catalog/package/specialist
availability, freezes ambiguous submissions for exact retries, and clears drafts
after success or sign-out. A late old-session request cannot recreate a draft.

Authentication has an EN/FIL toggle and configured recovery email action. Native
legal views mirror the web privacy policy and terms. Help and Profile expose the
same views. Hosted checkout web returns offer a manual mobile handoff for older
provider sessions; opening the app never settles a payment.

iOS source now uses PHPicker for photo selection, JPEG conversion with upload size
limits, current document picker constructors, foreground scene presentation,
retained delegates, cancellation, and temporary export cleanup. macOS compilation
and device verification remain required; this is not iOS runtime certification.

Current check evidence and remaining limitations are recorded in
[the repair report](../testing/verification/mobile-parity-repair-2026-12-08.md).
