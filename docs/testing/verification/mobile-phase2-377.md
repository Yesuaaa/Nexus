# Mobile Phase 2 Verification (#377)

## Scope Implemented

- **Backend (`apps/api`):**
  - Extended `POST /api/request-workflows/billing/invoices/:id/checkout` and `POST /api/request-workflows/:id/xendit/checkout` with optional validated `returnTarget` (`"web"` default | `"mobile"`), preserving existing web clients and pending provider session reuse.
  - Updated `/api/webhooks/xendit/invoice-return/:id` and `/api/webhooks/xendit/return/:id/:result` to redirect `target=mobile` to `${webOrigin}/payments/mobile-return` while keeping default web redirects intact.
- **Web (`apps/web`):**
  - Added unauthenticated `/payments/mobile-return` bridge page with strict allowlist validation (`buildMobilePaymentReturn`), automatic `nexus://payment-return` app return, explicit **Open Converyn** action, and **Continue on web** fallback. Never trusts return params as payment settlement.
- **Mobile (`apps/mobile`):**
  - Added issued invoice list/filtering, invoice detail dialog with full itemization breakdown, payment/refund ledger, checkout attempts, authenticated PDF export, hosted Xendit checkout (`returnTarget = "mobile"`), explicit `local-simulator` gating, repeated checkout reconciliation, and account-scoped process-death recovery (`CheckoutRecoveryStore`).
  - Added workflow Xendit hosted checkout + status check, removed unconditional demo sandbox branch, removed duplicate proof card in `ConversationDesign.kt`, and fixed milestone progress presentation to use `project.progress`.
  - Wired payment-dependent deep links in `DeepLinks.kt`, `AppNavHost.kt`, Android `AndroidManifest.xml`, and iOS `Info.plist` / `Info-Debug.plist` / `iOSApp.swift`.

## Automated Evidence

- API offline PGlite tests: `pnpm --filter @nexus/api test -- tests/features/billing/invoice-checkout.test.ts` (3/3 passed).
- Web unit tests: `pnpm --filter @nexus/web test -- test/mobile-return.test.mjs` (225/225 passed).
- Mobile shared host tests: `.\gradlew.bat :shared:testAndroidHostTest --no-daemon` (see Phase 4 consolidated run).
- iOS runtime/build evidence: **Blocked: Mac unavailable** (Windows host; iOS CI job removed in `9d44b676`).
