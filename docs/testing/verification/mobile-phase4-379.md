# Mobile Phase 4 Verification (#379)

## Scope Implemented

- **Project Workspace:** Decoded and rendered client-visible approved `notes` and safe `team` summaries (`memberCount`, `memberInitials`, `leadInitials`) in `ProjectModels.kt` and `ProjectScreens.kt`.
- **Profile, Theme & Preferences:**
  - Added 2000-character Profile About editor (`PATCH /api/auth/profile` `{ about }` separately), synced Light/Dark appearance (`PATCH /api/auth/settings` `{ appearance }` separately), `DarkColorScheme` + `AppAppearanceState` in `Theme.kt`/`App.kt`, and `revokeAll` session endpoint support.
  - Added `UserDateTimeFormatter` honoring account `timeZone`, `dateFormat`, and `timeFormat` while preserving invoice date-only semantics (`formatDateOnly`).
- **Drafts, Deep Links, Legal/Support & iOS Modernization:**
  - Upgraded `BookingDraftStore` to versioned account-scoped envelope (`schemaVersion = 1`) with legacy migration and safe corrupt-data cleanup.
  - Deferred entity/notification/payment deep links through authentication in `AppNavHost.kt` with invalid-link fallback toast.
  - Added `AuthCopy.kt` (EN/FIL), `AboutScreen.kt`, and release-validated `BuildInfo.supportEmail` (`NEXUS_SUPPORT_EMAIL`, rejecting empty/`.test` domains on release builds).
  - Modernized `IosFiles.kt` with foreground `UIWindowScene`, `PHPickerViewController` + HEIC→JPEG conversion, `UIDocumentPickerViewController(forOpeningContentTypes:asCopy:)`, `UIAdaptivePresentationControllerDelegate` cancellation, temp-file cleanup, and iPad popover anchor.

## Automated Evidence & Gates

- Shared KMP host tests: `.\gradlew.bat :shared:testAndroidHostTest --no-daemon`
- Android debug & release builds (with release `NEXUS_API_BASE_URL` and `NEXUS_SUPPORT_EMAIL` validation): `.\gradlew.bat :androidApp:assembleDebug :androidApp:assembleRelease ...`
- Workspace quality gate: `pnpm format`, `pnpm lint`, `pnpm typecheck`.
- iOS compilation and runtime evidence: **Blocked: Mac unavailable** (production readiness remains incomplete until macOS Xcode build and runtime smoke evidence are recorded).
- Excluded per scope: native push, deployment, signing credentials, live transactions, and live migrations.
