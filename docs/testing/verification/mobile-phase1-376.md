# Mobile phase 1 verification (#376)

The candidate integrates mobile baseline `2f0ad5718b30e8ae53fac4a07ce5cb983e178162`,
development `e320f2d37f68df58f6194bc7871487e533dabb3b`, and the QA changes from
`85a7ab75c58887f3cb97baf6c546fd149b52f2e1`. The integration preserves the mobile
access controls and reconciles offline tests. Later mobile features remain on
the separate `mobile/parity-updates-376-379` branch.

- Format, lint, and web/API typecheck passed on this candidate.
- Android host tests and debug and device-test APK builds passed.
- Three focused Android device tests passed for dashboard actions, concluded
  request counts, and dropdown selection.
- The full offline API suite ran against an earlier compiled snapshot and
  reported stale parser expectations, Windows OpenSSL discovery, and two
  fixture-only proxy settings. Focused reruns passed 49 parser, 4 TLS, and 95
  catalog/proxy cases. Full-suite completion and a rerun on the corrected
  candidate remain pending; this is not a clean full-suite pass.
- iOS compilation and runtime checks are pending because no Mac is available.
  The macOS workflow is included for future verification.

The shared `development` branch has a revert of an earlier combined integration.
The eventual integration must account for that revert when bringing this branch
into development. No production deployment or live database migration was run.
