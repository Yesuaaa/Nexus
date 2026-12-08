# Mobile parity integration repair

Current branch: `376-choremobile-sync-development-and-recover-verified-mobile-qa-fixes`
(original integration branch: `integration/mobile-client-parity`).

This records repairs to the interrupted integration, not completion of the
four-phase mobile parity plan. Tracking remains in issues #376 through #379.
The existing untracked `.claude/` directory is unrelated and remains untouched.

## Corrections

- Resolved the remaining Git conflict status for the combined booking artwork.
- Kept development's owner-scoped cancelled project visibility and the existing
  explicit active/archived conversation filters. Omitted conversation filters
  retain the mobile API's existing unfiltered behavior.
- Isolated archive/deletion test mutations so later messaging tests start with
  writable bookings rather than inheriting a closed conversation.
- Accepted only the offline runner's non-URL database sentinel or absent database
  settings in the PG-054/055/056 bootstrap guards. Real database URLs remain
  rejected, including localhost URLs. Every database fixture still uses PGlite.
- Updated stale employee/team validation fixtures and the profile About response
  projection to match development's implemented contracts.
- Fixed overview JSON validation: missing required JSON properties must be
  rejected explicitly because SQL NULL does not satisfy `<> 'string'`.
- Validated calendar days against the selected month's actual length before
  returning deadline values. Invalid leap days and month-end dates no longer
  raise PostgreSQL date-conversion errors.
- Located Git for Windows' bundled OpenSSL for the TLS rejection test without
  changing the system PATH or relaxing certificate verification.
- Removed billing's hidden dependency on a global Koin context when a ViewModel
  is supplied directly. Production navigation still injects both billing and
  issued-invoice ViewModels.
- Made the simulator device-test fixture declare its backend checkout mode.
- Prevented release configuration from using a debug default merely because an
  Android resource is missing, and preserved coroutine cancellation while
  parsing chat error responses.
- Moved the appearance selector inside the Preferences page layout.
- Kept authorization checks ahead of archived-state checks for workspace
  columns, while returning the intended conflict for authorized managers of
  archived groups.
- Corrected the deliverable rejection test to verify the unchanged approved
  sibling and normalize only the expected rejection/audit changes. A successful
  rejection cannot also leave its entire database snapshot unchanged.

## Verification

Repair logs are kept locally under `.local-testing/mobile-parity/`.

- `pnpm format`, `pnpm lint`, `pnpm typecheck`, and `pnpm build`: exit 0.
- Android host tests: 133 passed, zero failures/errors. Debug APK and device-test
  APK compilation also passed (`repair-android-final.log`).
- Focused API run: 309 passed, five reported failures representing two underlying
  issues and their parent subtests. Both issues were corrected afterward: the
  archived-column response and the rejection snapshot assertion above.
- Full API rerun: 1,376 passed, two failed, four existing skips. The only failures
  were stale expectations for owned cancelled project visibility and acceptance
  of missing required work-plan keys. Both expectations were corrected. The two
  affected suites then passed all 11 tests (`continue-api-retest.log`); the full
  1,382-test command has not been repeated after those expectation changes.
- Continued Android host run: 140 passed, zero failures/errors; debug and
  device-test APKs also built (`continue-android-verified.log`). This includes new draft
  recovery, submission identity, session boundary, timezone and DST tests.
  Chat test teardown now waits for ViewModel coroutine cancellation before
  resetting the Main dispatcher.
- Focused device checks passed all three tests: billing receipt download, reactive
  appearance, and authentication language/legal navigation
  (`continue-device-focused3.log`). Five Android invoice, checkout, project, chat,
  and notification links resolved to `MainActivity` (`continue-deep-links.log`).
- The continued complete device run executed all 182 tests: 180 passed, two failed,
  zero skipped, and no ANR. The project fixture still expected the old Notes
  placeholder; it now exercises a real shared note and team summary. The booking
  failure occurred in Espresso's global keyboard-close helper. Focused recovery
  verification is in progress.
- Final Android verification passed: 140 host tests and 182 device tests, with
  zero failures or skips; the debug APK built successfully
  (`handoff-android-latest.log`). The notification test now waits for the
  preceding operation to finish before triggering the next notification.
- Emulator suite: 52 passed before an input-dispatch ANR stopped instrumentation
  during the next billing test. The planned 173-test run is incomplete. No test
  was skipped and no timeout was increased; an isolated rerun is required.
- The tool-approval authentication failure subsequently cleared; ADB access was
  restored. The emulator was stopped while checks ran to free memory. Device
  reruns and runtime certification remain pending.
- iOS compilation and runtime verification remain pending. The user confirmed no
  Mac is available; this Windows workstation cannot execute the original plan's
  required macOS/iOS release gates. iOS source changes are not certified.

No remote push, PR creation, hosted migration, or live payment was performed.
